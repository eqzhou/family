"""Re-export shared ASGI body size limit middleware from qinzi_hub."""

from qinzi_hub.safety.body_limit import (
    DEFAULT_MAX_BODY_BYTES,
    DEFAULT_PATH_BODY_LIMITS,
    MaxBodySizeMiddleware,
)

__all__ = [
    "DEFAULT_MAX_BODY_BYTES",
    "DEFAULT_PATH_BODY_LIMITS",
    "MaxBodySizeMiddleware",
]
