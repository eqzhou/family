"""Pure ASGI request body size guard enforcing per-path byte limits without buffering."""

from __future__ import annotations

import json
from collections.abc import Mapping

from starlette.types import ASGIApp, Message, Receive, Scope, Send

DEFAULT_MAX_BODY_BYTES = 1 * 1024 * 1024  # 1 MiB for normal JSON endpoints
DEFAULT_PATH_BODY_LIMITS: dict[str, int] = {
    "/api/magic-canvas": 8 * 1024 * 1024,  # 5 MiB PNG sketch + base64 & JSON overhead
    "/api/magic-canvas/save-sketch": 8 * 1024 * 1024,  # 5 MiB PNG raw sketch + overhead
    "/api/magic-canvas/lineart": 2 * 1024 * 1024,
    "/api/media/upload": 12 * 1024 * 1024,  # 10 MiB audio / 5 MiB image + multipart framing
    "/api/speech/stt": 12 * 1024 * 1024,  # 10 MiB audio + multipart framing overhead
}

_PAYLOAD_TOO_LARGE_BODY = json.dumps(
    {"detail": "请求内容过大，请精简后再试"},
    ensure_ascii=False,
).encode("utf-8")


class _BodyTooLargeError(Exception):
    """Internal control-flow error raised when streamed request bytes exceed the cap."""


async def _send_413(send: Send) -> None:
    await send(
        {
            "type": "http.response.start",
            "status": 413,
            "headers": [
                (b"content-type", b"application/json; charset=utf-8"),
                (b"content-length", str(len(_PAYLOAD_TOO_LARGE_BODY)).encode("ascii")),
                (b"cache-control", b"private, no-store"),
            ],
        }
    )
    await send(
        {
            "type": "http.response.body",
            "body": _PAYLOAD_TOO_LARGE_BODY,
            "more_body": False,
        }
    )


class MaxBodySizeMiddleware:
    """Enforce hard HTTP request body limits on both Content-Length and chunked streams."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        default_limit_bytes: int = DEFAULT_MAX_BODY_BYTES,
        path_limits: Mapping[str, int] | None = None,
    ) -> None:
        self._app = app
        self._default_limit = max(1024, default_limit_bytes)
        self._path_limits = dict(
            DEFAULT_PATH_BODY_LIMITS if path_limits is None else path_limits
        )

    def _limit_for_path(self, path: str) -> int:
        return self._path_limits.get(path, self._default_limit)

    @staticmethod
    def _parse_content_length(scope: Scope) -> int | None:
        for name, value in scope.get("headers", ()):
            if name.lower() == b"content-length":
                try:
                    parsed = int(value.decode("ascii").strip())
                except (UnicodeDecodeError, ValueError):
                    return None
                return parsed if parsed >= 0 else None
        return None

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return

        limit = self._limit_for_path(str(scope.get("path", "")))
        declared = self._parse_content_length(scope)
        if declared is not None and declared > limit:
            await _send_413(send)
            return

        received_bytes = 0
        response_started = False
        exceeded = False

        async def bounded_receive() -> Message:
            nonlocal received_bytes, exceeded
            message = await receive()
            if message["type"] == "http.request":
                chunk = message.get("body", b"")
                received_bytes += len(chunk)
                if received_bytes > limit:
                    exceeded = True
                    raise _BodyTooLargeError
            return message

        async def tracked_send(message: Message) -> None:
            nonlocal response_started
            if exceeded:
                return
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self._app(scope, bounded_receive, tracked_send)
        except _BodyTooLargeError:
            if not response_started:
                response_started = True
                await _send_413(send)
        except BaseExceptionGroup as exc_group:
            matched, rest = exc_group.split(_BodyTooLargeError)
            if matched is not None or exceeded:
                if not response_started:
                    response_started = True
                    await _send_413(send)
                if rest is not None and not exceeded:
                    raise rest from exc_group
            else:
                raise
        if exceeded and not response_started:
            response_started = True
            await _send_413(send)


__all__ = [
    "DEFAULT_MAX_BODY_BYTES",
    "DEFAULT_PATH_BODY_LIMITS",
    "MaxBodySizeMiddleware",
]
