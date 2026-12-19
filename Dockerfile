FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

ARG APP_UID=1000
ARG APP_GID=1000

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    TZ=Asia/Shanghai \
    APP_TIMEZONE=Asia/Shanghai \
    FORWARDED_ALLOW_IPS=127.0.0.1,::1,172.16.0.0/12,10.0.0.0/8,192.168.0.0/16

COPY pyproject.toml uv.lock ./
COPY qinzi-hub-internal-platform/pyproject.toml ./qinzi-hub-internal-platform/pyproject.toml
COPY qinzi-hub-internal-platform/src ./qinzi-hub-internal-platform/src
COPY play-together-early-learning/backend/pyproject.toml ./play-together-early-learning/backend/pyproject.toml
COPY play-together-early-learning/backend/src ./play-together-early-learning/backend/src
COPY story-nest-bedtime-tales/backend/pyproject.toml ./story-nest-bedtime-tales/backend/pyproject.toml
COPY story-nest-bedtime-tales/backend/src ./story-nest-bedtime-tales/backend/src
COPY tiny-steps-growth-album/backend/pyproject.toml ./tiny-steps-growth-album/backend/pyproject.toml
COPY tiny-steps-growth-album/backend/src ./tiny-steps-growth-album/backend/src
COPY family-moments-companion/backend/pyproject.toml ./family-moments-companion/backend/pyproject.toml
COPY family-moments-companion/backend/src ./family-moments-companion/backend/src
COPY weekend-kids-family-outing/backend/pyproject.toml ./weekend-kids-family-outing/backend/pyproject.toml
COPY weekend-kids-family-outing/backend/src ./weekend-kids-family-outing/backend/src
COPY play-together-early-learning/web/dist ./play-together-early-learning/web/dist

RUN apt-get update \
    && apt-get install -y --no-install-recommends tzdata \
    && apt-get clean \
    && find /var/lib/apt/lists -type f -delete \
    && uv sync --frozen --no-dev \
    && groupadd --gid "${APP_GID}" --force appuser \
    && useradd --uid "${APP_UID}" --gid "${APP_GID}" --home-dir /app --no-create-home --shell /usr/sbin/nologin appuser \
    && mkdir -p /app/data \
    && chown -R "${APP_UID}:${APP_GID}" /app/data

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"

# Single-worker invariant: rate limiter, active mission sessions, and global budget tracker
# are in-process state on a single SQLite node; keep --workers 1 unless backed by shared storage.
CMD ["/app/.venv/bin/uvicorn", "early_learning.api.app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers"]
