# Classifier service (phase 3)

FastAPI + ONNX Runtime on CPU, in a Cloudflare container bound to the hardened Worker.
Models: `protectai/deberta-v3-base-prompt-injection-v2` (English) and
`meta-llama/Llama-Prompt-Guard-2-86M` (Swedish). Weights are downloaded at build time,
pinned by hash, and never committed.
