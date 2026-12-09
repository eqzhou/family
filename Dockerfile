FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

COPY pyproject.toml uv.lock ./
COPY qinzi-hub-internal-platform/pyproject.toml ./qinzi-hub-internal-platform/pyproject.toml
COPY qinzi-hub-internal-platform/src ./qinzi-hub-internal-platform/src
COPY play-together-early-learning/backend/pyproject.toml ./play-together-early-learning/backend/pyproject.toml
COPY play-together-early-learning/backend/src ./play-together-early-learning/backend/src
COPY play-together-early-learning/web/dist ./play-together-early-learning/web/dist

RUN uv sync --frozen --no-dev && mkdir -p /app/data

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"

CMD ["uv", "run", "--no-dev", "uvicorn", "early_learning.api.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips=*"]
