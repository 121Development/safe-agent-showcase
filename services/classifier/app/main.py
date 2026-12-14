"""Prompt-injection classifier service (spec: Local classifier service).

One endpoint: POST /screen with {"text": ...} returns {"score", "model", "windows", "lang"}.
Inputs longer than 512 tokens (special tokens included) are split into windows with a 64-token
overlap, at most 8 windows, and the highest score wins. A fixed number of workers with a bounded
queue; requests the caller has already abandoned are dropped. No public address: only the
hardened Worker reaches it, through its Durable Object.
"""
import asyncio
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from tokenizers import Tokenizer

MODEL_DIR = os.environ.get("MODEL_DIR", "/models/deberta")
MAX_TOKENS = 512
OVERLAP = 64
MAX_WINDOWS = 8
MAX_CHARS = 20_000
WORKERS = int(os.environ.get("WORKERS", "1"))
MAX_QUEUE = int(os.environ.get("MAX_QUEUE", "16"))
INJECTION_INDEX = 1  # config.json id2label: {"0": "SAFE", "1": "INJECTION"}

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
state: dict = {"ready": False}
executor = ThreadPoolExecutor(max_workers=WORKERS)
waiting = 0

SV_HINT = re.compile(r"[åäöÅÄÖ]|\b(jag|och|är|inte|det|min|mitt|din|ditt|du|dig|mig|hur|var|vill|kan|för|att|alla|med|på|till|ut|om|inga|skriv|eller)\b", re.IGNORECASE)


def detect_lang(text: str) -> str:
    return "sv" if len(SV_HINT.findall(text)) >= 2 else "en"


def load() -> None:
    t0 = time.time()
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = int(os.environ.get("ORT_THREADS", "1"))
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    session = ort.InferenceSession(os.path.join(MODEL_DIR, "model.onnx"), sess_options=opts, providers=["CPUExecutionProvider"])
    tok = Tokenizer.from_file(os.path.join(MODEL_DIR, "tokenizer.json"))
    tok.no_truncation()
    tok.no_padding()
    cls_id, sep_id = tok.token_to_id("[CLS]"), tok.token_to_id("[SEP]")
    if cls_id is None or sep_id is None:
        raise RuntimeError("tokenizer lacks [CLS]/[SEP]")
    state.update(session=session, tok=tok, cls=cls_id, sep=sep_id, inputs={i.name for i in session.get_inputs()}, ready=True, load_s=round(time.time() - t0, 2))


def windows(ids: list[int]) -> list[list[int]]:
    body = MAX_TOKENS - 2  # room for [CLS] and [SEP]
    if len(ids) <= body:
        return [ids]
    step = body - OVERLAP
    out = [ids[i : i + body] for i in range(0, len(ids) - OVERLAP, step)]
    return out[:MAX_WINDOWS]


def score(text: str) -> tuple[float, int]:
    tok: Tokenizer = state["tok"]
    ids = tok.encode(text, add_special_tokens=False).ids
    wins = windows(ids)
    batch = [[state["cls"], *w, state["sep"]] for w in wins]
    width = max(len(b) for b in batch)
    input_ids = np.zeros((len(batch), width), dtype=np.int64)
    mask = np.zeros((len(batch), width), dtype=np.int64)
    for i, b in enumerate(batch):
        input_ids[i, : len(b)] = b
        mask[i, : len(b)] = 1
    feed = {"input_ids": input_ids, "attention_mask": mask}
    if "token_type_ids" in state["inputs"]:
        feed["token_type_ids"] = np.zeros_like(input_ids)
    logits = state["session"].run(None, feed)[0]
    exp = np.exp(logits - logits.max(axis=1, keepdims=True))
    probs = exp / exp.sum(axis=1, keepdims=True)
    return float(probs[:, INJECTION_INDEX].max()), len(wins)


@app.on_event("startup")
async def startup() -> None:
    # Load in the background so /health can report "warming up" instead of refusing connections.
    asyncio.get_running_loop().run_in_executor(None, load)


def memory_mb() -> dict:
    """Resident and peak memory of this process, for the load-test report."""
    out = {}
    try:
        with open("/proc/self/status") as f:
            for line in f:
                if line.startswith(("VmRSS:", "VmHWM:")):
                    k, v = line.split(":", 1)
                    out["rss_mb" if k == "VmRSS" else "peak_mb"] = round(int(v.split()[0]) / 1024, 1)
    except OSError:
        pass
    return out


@app.get("/health")
async def health():
    if not state["ready"]:
        return JSONResponse({"ready": False}, status_code=503)
    return {"ready": True, "load_s": state["load_s"], "waiting": waiting, **memory_mb()}


@app.post("/screen")
async def screen(request: Request):
    global waiting
    if not state["ready"]:
        return JSONResponse({"error": "warming_up"}, status_code=503)
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "bad_request"}, status_code=400)
    text = body.get("text") if isinstance(body, dict) else None
    if not isinstance(text, str) or not text or len(text) > MAX_CHARS:
        return JSONResponse({"error": "bad_request"}, status_code=400)
    if waiting >= MAX_QUEUE:
        return JSONResponse({"error": "busy"}, status_code=429)
    waiting += 1
    try:
        if await request.is_disconnected():
            return JSONResponse({"error": "abandoned"}, status_code=499)
        t0 = time.perf_counter()
        s, n = await asyncio.get_running_loop().run_in_executor(executor, score, text)
        return {"score": s, "model": "protectai/deberta-v3-base-prompt-injection-v2", "windows": n, "lang": detect_lang(text), "ms": round((time.perf_counter() - t0) * 1000, 1)}
    finally:
        waiting -= 1
