"""Proxy-aware client IP extraction with right-to-left untrusted hop resolution."""

from __future__ import annotations

from collections.abc import Iterable
from ipaddress import IPv4Address, IPv4Network, IPv6Address, IPv6Network, ip_address, ip_network

_IPNetwork = IPv4Network | IPv6Network
_IPAddress = IPv4Address | IPv6Address

_DEFAULT_LOCAL_PROXY_NETWORKS: tuple[_IPNetwork, ...] = (
    ip_network("127.0.0.0/8"),
    ip_network("::1/128"),
    ip_network("10.0.0.0/8"),
    ip_network("172.16.0.0/12"),
    ip_network("192.168.0.0/16"),
    ip_network("fc00::/7"),
)


def _parse_trusted_networks(entries: Iterable[str]) -> tuple[_IPNetwork, ...]:
    networks: list[_IPNetwork] = []
    for raw in entries:
        cleaned = raw.strip()
        if not cleaned:
            continue
        try:
            networks.append(ip_network(cleaned, strict=False))
        except ValueError:
            continue
    return tuple(networks)


def _parse_ip(raw: str) -> _IPAddress | None:
    cleaned = raw.strip()
    if not cleaned:
        return None
    if cleaned.startswith("[") and "]" in cleaned:
        cleaned = cleaned[1 : cleaned.index("]")]
    elif cleaned.count(":") == 1 and "." in cleaned:
        cleaned = cleaned.split(":", 1)[0]
    try:
        return ip_address(cleaned)
    except ValueError:
        return None


def _in_networks(addr: _IPAddress, networks: tuple[_IPNetwork, ...]) -> bool:
    return any(addr in net for net in networks)


def _is_trusted_direct_peer(peer: str, extra_trusted: tuple[_IPNetwork, ...]) -> bool:
    """Return True when the connecting peer is a local/private/configured proxy (or TestClient)."""
    if not peer or peer == "testclient":
        return True
    addr = _parse_ip(peer)
    if addr is None:
        return False
    return _in_networks(addr, _DEFAULT_LOCAL_PROXY_NETWORKS) or _in_networks(addr, extra_trusted)


def _is_trusted_xff_hop(hop: str, extra_trusted: tuple[_IPNetwork, ...]) -> bool:
    """Skip loopback hops and explicitly configured upstream proxy CIDRs when scanning XFF."""
    addr = _parse_ip(hop)
    if addr is None:
        return False
    return addr.is_loopback or _in_networks(addr, extra_trusted)


def extract_client_ip(
    client_host: str | None,
    x_forwarded_for: str | None = None,
    *,
    trusted_proxies: Iterable[str] = (),
) -> str:
    """Resolve real client IP by walking X-Forwarded-For right-to-left past trusted proxies.

    - Behind a single reverse proxy (e.g. Caddy on Docker bridge), XFF's rightmost non-loopback
      hop is the real client IP, preventing left-side header spoofing.
    - Behind multi-hop proxies (e.g. CDN -> Caddy), listing CDN CIDRs in ``trusted_proxies``
      skips those proxy hops right-to-left to recover the first untrusted client IP.
    - On direct public connections (peer is neither loopback/private nor in ``trusted_proxies``),
      incoming X-Forwarded-For headers are ignored to prevent spoofing.
    """
    peer = (client_host or "").strip()
    extra_trusted = _parse_trusted_networks(trusted_proxies)
    if x_forwarded_for and _is_trusted_direct_peer(peer, extra_trusted):
        hops = [hop.strip() for hop in x_forwarded_for.split(",") if hop.strip()]
        if hops:
            for hop in reversed(hops):
                if not _is_trusted_xff_hop(hop, extra_trusted):
                    return hop
            return hops[-1]
    return peer or "unknown"
