"""Refuse public deployment without an explicit bootstrap secret; never disclose values."""

import shlex
import sys
from pathlib import Path


def has_bootstrap_secret(content: str) -> bool:
    values: dict[str, str] = {}
    for line in content.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        key, sep, value = stripped.removeprefix("export ").partition("=")
        key = key.strip()
        if sep and key in ("REGISTRATION_INVITE_CODE", "FAMILY_ACCESS_CODE"):
            try:
                tokens = shlex.split(value, comments=True)
            except ValueError:
                values[key] = ""
            else:
                values[key] = " ".join(tokens).strip() if "$" not in value else ""
    return any(values.get(key) for key in ("REGISTRATION_INVITE_CODE", "FAMILY_ACCESS_CODE"))


if __name__ == "__main__":
    if not has_bootstrap_secret(Path(sys.argv[1]).read_text()):
        raise SystemExit("Public deployment blocked: configure REGISTRATION_INVITE_CODE in .env")
