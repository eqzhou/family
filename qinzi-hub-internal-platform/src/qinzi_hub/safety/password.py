"""Standard-library scrypt password hashing and account credential validation."""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import re
import secrets

from qinzi_hub.domain.auth import LEGACY_USER_ID

SCRYPT_PREFIX = "scrypt"
DEFAULT_SCRYPT_N = 1 << 14  # 16384 (~16 MB RAM at r=8, p=1)
DEFAULT_SCRYPT_R = 8
DEFAULT_SCRYPT_P = 1
SCRYPT_SALT_BYTES = 16
SCRYPT_DKLEN = 32
_MIN_SCRYPT_N = 1 << 10
_MAX_SCRYPT_N = 1 << 20
_MAX_SCRYPT_MEM = 128 * 1024 * 1024

USERNAME_MIN_LENGTH = 3
USERNAME_MAX_LENGTH = 32
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128
DISPLAY_NAME_MAX_LENGTH = 40

_USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9_.-]{2,31}$")
_RESERVED_USERNAMES = frozenset({LEGACY_USER_ID, "system", "anonymous", "guest"})


def _is_power_of_two(value: int) -> bool:
    return value > 0 and (value & (value - 1)) == 0


def _required_scrypt_maxmem(n: int, r: int) -> int:
    # OpenSSL scrypt memory formula: 128 * N * r (+ small overhead margin).
    estimated = 128 * n * r + (2 * 1024 * 1024)
    return min(max(estimated, 32 * 1024 * 1024), _MAX_SCRYPT_MEM)


def normalize_username(username: str) -> str:
    """Return canonical lowercase trimmed username."""
    return username.strip().lower()


def validate_username(username: str) -> str:
    """Validate and normalize a registration username; raise ValueError if invalid."""
    normalized = normalize_username(username)
    if not (USERNAME_MIN_LENGTH <= len(normalized) <= USERNAME_MAX_LENGTH):
        raise ValueError(f"用户名长度需为 {USERNAME_MIN_LENGTH}～{USERNAME_MAX_LENGTH} 位")
    if not _USERNAME_RE.match(normalized):
        raise ValueError("用户名仅支持小写字母、数字及 _ . -，且需以字母或数字开头")
    if normalized in _RESERVED_USERNAMES:
        raise ValueError("该用户名为系统保留名称，请更换其他用户名")
    return normalized


def validate_password(password: str) -> None:
    """Validate plaintext password strength and bounds before hashing."""
    if not isinstance(password, str) or "\x00" in password:
        raise ValueError("密码包含非法字符")
    if not (PASSWORD_MIN_LENGTH <= len(password) <= PASSWORD_MAX_LENGTH):
        raise ValueError(f"密码长度需为 {PASSWORD_MIN_LENGTH}～{PASSWORD_MAX_LENGTH} 位")
    if not password.strip():
        raise ValueError("密码不能全为空格")


def validate_display_name(display_name: str, *, fallback: str = "") -> str:
    """Validate and sanitize optional user display name."""
    cleaned = display_name.strip() or fallback.strip()
    if not cleaned:
        raise ValueError("显示名称不能为空")
    if len(cleaned) > DISPLAY_NAME_MAX_LENGTH:
        raise ValueError(f"显示名称长度不能超过 {DISPLAY_NAME_MAX_LENGTH} 个字符")
    return cleaned


def hash_password(
    password: str,
    *,
    n: int = DEFAULT_SCRYPT_N,
    r: int = DEFAULT_SCRYPT_R,
    p: int = DEFAULT_SCRYPT_P,
) -> str:
    """Hash a password with stdlib hashlib.scrypt and a 16-byte random salt.

    Output format: ``scrypt$<n>$<r>$<p>$<base64_salt>$<base64_dk>``.
    """
    if not password or "\x00" in password:
        raise ValueError("密码不能为空或包含空字节")
    if not (_is_power_of_two(n) and _MIN_SCRYPT_N <= n <= _MAX_SCRYPT_N):
        raise ValueError("scrypt cost parameter n out of safe bounds")
    if not (1 <= r <= 32 and 1 <= p <= 16):
        raise ValueError("scrypt r/p parameters out of safe bounds")

    salt = secrets.token_bytes(SCRYPT_SALT_BYTES)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=n,
        r=r,
        p=p,
        maxmem=_required_scrypt_maxmem(n, r),
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    dk_b64 = base64.b64encode(derived).decode("ascii")
    return f"{SCRYPT_PREFIX}${n}${r}${p}${salt_b64}${dk_b64}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored ``scrypt$...`` hash in constant time."""
    if not password or not stored_hash or "\x00" in password:
        return False
    parts = stored_hash.strip().split("$")
    if len(parts) != 6 or parts[0] != SCRYPT_PREFIX:
        return False
    try:
        n = int(parts[1])
        r = int(parts[2])
        p = int(parts[3])
        salt = base64.b64decode(parts[4].encode("ascii"), validate=True)
        expected_dk = base64.b64decode(parts[5].encode("ascii"), validate=True)
    except (ValueError, binascii.Error, UnicodeEncodeError):
        return False

    if not (_is_power_of_two(n) and _MIN_SCRYPT_N <= n <= _MAX_SCRYPT_N):
        return False
    if not (1 <= r <= 32 and 1 <= p <= 16):
        return False
    if len(salt) < 8 or not (16 <= len(expected_dk) <= 64):
        return False
    if 128 * n * r > _MAX_SCRYPT_MEM:
        return False

    try:
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=n,
            r=r,
            p=p,
            maxmem=_required_scrypt_maxmem(n, r),
            dklen=len(expected_dk),
        )
    except ValueError:
        return False
    return hmac.compare_digest(derived, expected_dk)
