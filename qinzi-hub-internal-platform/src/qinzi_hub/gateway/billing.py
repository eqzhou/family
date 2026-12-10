"""Invocation-local billing receipts, isolated across threads and async contexts."""

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass


@dataclass
class UsageReceipt:
    cost_usd: float = 0.0
    billed: bool = False


_receipt: ContextVar[UsageReceipt | None] = ContextVar("ai_usage_receipt", default=None)


@contextmanager
def capture_usage() -> Iterator[UsageReceipt]:
    receipt = UsageReceipt()
    token = _receipt.set(receipt)
    try:
        yield receipt
    finally:
        _receipt.reset(token)


def record_charge(cost_usd: float) -> None:
    receipt = _receipt.get()
    if receipt is not None:
        receipt.cost_usd += cost_usd
        receipt.billed = True


class MeteredGateway:
    """Marker for gateways emitting request-local charge receipts."""

    usage_receipts = True
