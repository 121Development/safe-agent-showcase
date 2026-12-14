# Classifier service (spec: Local classifier service). Built by wrangler on deploy, linux/amd64.
# Base images are pinned by digest in scripts; see DECISIONS for the update procedure.
FROM python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /srv
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY models.lock fetch-models.sh ./
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/* \
 && ./fetch-models.sh /models

FROM python:3.12-slim
RUN useradd --system --uid 10001 app
WORKDIR /srv
COPY --from=build /srv/.venv /srv/.venv
COPY --from=build /models /models
COPY app ./app
ENV PATH="/srv/.venv/bin:$PATH" MODEL_DIR=/models/deberta WORKERS=1 ORT_THREADS=1 MAX_QUEUE=16 PYTHONUNBUFFERED=1
USER app
EXPOSE 8080
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1", "--no-access-log"]
