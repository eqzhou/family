#!/usr/bin/env python3
"""Verify frontend TypeScript /api/... calls match backend FastAPI OpenAPI routes."""

from __future__ import annotations

import re
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

from early_learning.api.app import create_app
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter

_CONST_API_RE = re.compile(r"""const\s+([A-Za-z_]\w*)\s*=\s*["'](/api/[^"']+)["']""")
_PARAM_RE = re.compile(r"\{[^}]+\}")
_HTTP_METHODS = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE"})


@dataclass(frozen=True)
class FrontendRef:
    file: str
    line: int
    raw: str
    normalized_path: str
    method: str | None


def _normalize_openapi_path(path: str) -> str:
    return _PARAM_RE.sub("{}", path.rstrip("/") or "/")


def _collect_backend_routes() -> tuple[dict[str, set[str]], int]:
    """Build FastAPI app offline against a temp DB and extract normalized OpenAPI paths."""
    with tempfile.TemporaryDirectory(prefix="family-openapi-check-") as tmp:
        app = create_app(
            db_path=Path(tmp) / "contract.db",
            gateway=DeterministicMockAdapter(),
        )
        schema = app.openapi()
    routes: dict[str, set[str]] = {}
    total_ops = 0
    for raw_path, operations in schema.get("paths", {}).items():
        if not isinstance(operations, dict):
            continue
        norm = _normalize_openapi_path(str(raw_path))
        methods = routes.setdefault(norm, set())
        for method in operations:
            upper = str(method).upper()
            if upper in _HTTP_METHODS:
                methods.add(upper)
                total_ops += 1
    return routes, total_ops


def _extract_string_literals(text: str) -> list[tuple[int, int, str]]:
    """Extract (start_idx, line_no, content) for ', ", and brace-balanced ` template strings."""
    results: list[tuple[int, int, str]] = []
    n = len(text)
    i = 0
    line = 1
    while i < n:
        ch = text[i]
        if ch == "\n":
            line += 1
            i += 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "/":
            nl = text.find("\n", i)
            i = n if nl == -1 else nl
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            if end == -1:
                break
            line += text.count("\n", i, end + 2)
            i = end + 2
            continue
        if ch in ("'", '"'):
            start_i, start_line = i, line
            quote = ch
            i += 1
            buf: list[str] = []
            while i < n and text[i] != quote:
                if text[i] == "\\" and i + 1 < n:
                    buf.append(text[i + 1])
                    i += 2
                    continue
                if text[i] == "\n":
                    line += 1
                buf.append(text[i])
                i += 1
            results.append((start_i, start_line, "".join(buf)))
            i += 1
            continue
        if ch == "`":
            start_i, start_line = i, line
            i += 1
            buf = []
            brace_depth = 0
            while i < n:
                c = text[i]
                if c == "\\" and i + 1 < n:
                    buf.append(text[i + 1])
                    i += 2
                    continue
                if c == "\n":
                    line += 1
                if c == "`" and brace_depth == 0:
                    i += 1
                    break
                if c == "$" and i + 1 < n and text[i + 1] == "{":
                    brace_depth += 1
                    buf.append("${")
                    i += 2
                    continue
                if c == "{" and brace_depth > 0:
                    brace_depth += 1
                elif c == "}" and brace_depth > 0:
                    brace_depth -= 1
                buf.append(c)
                i += 1
            results.append((start_i, start_line, "".join(buf)))
            continue
        i += 1
    return results


def _normalize_frontend_path(raw: str, const_map: dict[str, str]) -> str | None:
    """Resolve `const` API prefixes, strip query strings, and replace ${...} with {}."""
    expanded = raw.strip()
    for name, value in const_map.items():
        expanded = expanded.replace(f"${{{name}}}", value)
    if not expanded.startswith("/api/"):
        return None
    # Prefix checks such as `url.includes("/api/auth/")` end with "/" and are not endpoint URLs.
    if expanded.endswith("/"):
        return None
    # Walk template expressions with brace balancing: drop query-string interpolations
    # (e.g. `${qs}`, `${query}`, `${qs ? `?${qs}` : ""}`) and replace path params with `{}`.
    out: list[str] = []
    i = 0
    n = len(expanded)
    while i < n:
        if expanded[i] == "?":
            break
        if expanded[i] == "$" and i + 1 < n and expanded[i + 1] == "{":
            depth = 1
            j = i + 2
            while j < n and depth > 0:
                if expanded[j] == "{":
                    depth += 1
                elif expanded[j] == "}":
                    depth -= 1
                j += 1
            expr = expanded[i + 2 : j - 1].strip()
            is_query_expr = j == n and (
                "?" in expr or re.match(r"^(?:qs|query|params)\b", expr) is not None
            )
            if not is_query_expr:
                out.append("{}")
            i = j
        else:
            out.append(expanded[i])
            i += 1
    normalized = "".join(out).rstrip("/") or "/"
    return re.sub(r"(\{\}){2,}", "{}", normalized)


def _infer_method(text: str, literal_pos: int) -> str | None:
    """Inspect only the enclosing function call arguments after the URL literal."""
    depth = 1
    i = literal_pos
    n = len(text)
    end = min(n, literal_pos + 320)
    while i < end and depth > 0:
        if text[i] == "(":
            depth += 1
        elif text[i] == ")":
            depth -= 1
            if depth == 0:
                break
        i += 1
    window = text[literal_pos:i]
    m = re.search(r"""method\s*:\s*["'](GET|POST|PUT|PATCH|DELETE)["']""", window)
    return m.group(1) if m else None


def scan_frontend_services(services_dir: Path) -> list[FrontendRef]:
    refs: list[FrontendRef] = []
    for ts_file in sorted(services_dir.glob("*.ts")):
        text = ts_file.read_text(encoding="utf-8")
        const_map = dict(_CONST_API_RE.findall(text))
        for start_idx, line_no, literal in _extract_string_literals(text):
            # Skip prefix constant declarations themselves when they are also referenced via ${const}.
            norm = _normalize_frontend_path(literal, const_map)
            if norm is None:
                continue
            method = _infer_method(text, start_idx)
            refs.append(FrontendRef(ts_file.name, line_no, literal, norm, method))
    return refs


def main() -> int:
    repo_root = Path(__file__).resolve().parents[1]
    services_dir = repo_root / "play-together-early-learning" / "web" / "src" / "services"
    if not services_dir.is_dir():
        print(f"FAIL: services directory not found: {services_dir}", file=sys.stderr)
        return 1

    backend_routes, backend_ops = _collect_backend_routes()
    frontend_refs = scan_frontend_services(services_dir)

    mismatches: list[str] = []
    for ref in frontend_refs:
        allowed_methods = backend_routes.get(ref.normalized_path)
        if allowed_methods is None:
            mismatches.append(
                f"  MISSING PATH   {ref.file}:{ref.line} -> {ref.normalized_path} (raw={ref.raw!r})"
            )
        elif ref.method is not None and ref.method not in allowed_methods:
            mismatches.append(
                f"  METHOD DRIFT   {ref.file}:{ref.line} -> {ref.method} {ref.normalized_path} "
                f"(backend allows {sorted(allowed_methods)})"
            )

    if mismatches:
        print(
            f"FAIL: {len(mismatches)} frontend/backend API contract mismatch(es) found "
            f"(backend_paths={len(backend_routes)}, frontend_refs={len(frontend_refs)}):",
            file=sys.stderr,
        )
        for line in mismatches:
            print(line, file=sys.stderr)
        return 1

    print(
        f"OK: API contract verified "
        f"(backend_paths={len(backend_routes)}, backend_ops={backend_ops}, "
        f"frontend_refs={len(frontend_refs)}, mismatches=0)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
