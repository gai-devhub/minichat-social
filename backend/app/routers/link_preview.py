from __future__ import annotations

import html
import ipaddress
import re
import socket
import ssl
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional, Tuple

try:
    import certifi
except ImportError:
    certifi = None

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api", tags=["link-preview"])

# Simple in-memory TTL cache: url -> (expires_at, payload)
_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 900
_MAX_CACHE_ENTRIES = 500
_MAX_BYTES = 262_144  # 256 KB


def _is_safe_host(hostname: str) -> bool:
    if not hostname:
        return False
    lowered = hostname.lower().strip(".")
    if lowered in {"localhost", "localhost.localdomain"} or lowered.endswith(".local"):
        return False
    try:
        infos = socket.getaddrinfo(lowered, None)
    except OSError:
        return False
    for info in infos:
        ip_str = info[4][0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                return False
        except ValueError:
            return False
    return True


def _extract_meta(raw_html: str, prop_names: tuple[str, ...]) -> Optional[str]:
    for name in prop_names:
        pattern = re.compile(
            rf'<meta[^>]+(?:property|name)\s*=\s*["\']{re.escape(name)}["\'][^>]+content\s*=\s*["\']([^"\']+)["\']',
            re.IGNORECASE,
        )
        m = pattern.search(raw_html)
        if m:
            return html.unescape(m.group(1)).strip()
        pattern_rev = re.compile(
            rf'<meta[^>]+content\s*=\s*["\']([^"\']+)["\'][^>]+(?:property|name)\s*=\s*["\']{re.escape(name)}["\']',
            re.IGNORECASE,
        )
        m2 = pattern_rev.search(raw_html)
        if m2:
            return html.unescape(m2.group(1)).strip()
    return None


def _extract_title(raw_html: str) -> Optional[str]:
    m = re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.IGNORECASE | re.DOTALL)
    if not m:
        return None
    cleaned = re.sub(r"\s+", " ", html.unescape(m.group(1))).strip()
    return cleaned or None


def _extract_favicon(raw_html: str, base_url: str) -> Optional[str]:
    # Prefer high-res apple-touch-icon first, then standard icon
    for pattern in (
        r'<link[^>]+rel\s*=\s*["\'][^"\']*apple-touch-icon[^"\']*["\'][^>]+href\s*=\s*["\']([^"\']+)["\']',
        r'<link[^>]+href\s*=\s*["\']([^"\']+)["\'][^>]+rel\s*=\s*["\'][^"\']*apple-touch-icon[^"\']*["\']',
        r'<link[^>]+rel\s*=\s*["\'][^"\']*icon[^"\']*["\'][^>]+href\s*=\s*["\']([^"\']+)["\']',
        r'<link[^>]+href\s*=\s*["\']([^"\']+)["\'][^>]+rel\s*=\s*["\'][^"\']*icon[^"\']*["\']',
    ):
        m = re.search(pattern, raw_html, re.IGNORECASE)
        if m:
            return urllib.parse.urljoin(base_url, html.unescape(m.group(1)).strip())
    parsed = urllib.parse.urlparse(base_url)
    domain = (parsed.hostname or "").removeprefix("www.")
    if domain:
        return f"https://www.google.com/s2/favicons?domain={urllib.parse.quote(domain)}&sz=128"
    return f"{parsed.scheme}://{parsed.netloc}/favicon.ico"


def _build_ssl_context() -> ssl.SSLContext:
    if certifi is not None:
        return ssl.create_default_context(cafile=certifi.where())
    return ssl.create_default_context()


def _fetch_link_metadata(url: str) -> Dict[str, Any]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Invalid URL")
    if not _is_safe_host(parsed.hostname or ""):
        raise HTTPException(status_code=400, detail="URL host is not allowed")

    domain = (parsed.hostname or "").removeprefix("www.")
    high_res_icon = f"https://www.google.com/s2/favicons?domain={urllib.parse.quote(domain)}&sz=128"
    fallback = {
        "url": url,
        "domain": domain,
        "site_name": domain,
        "title": domain,
        "description": "",
        "image": None,
        "favicon": high_res_icon,
    }

    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    ssl_ctx = _build_ssl_context()
    try:
        with urllib.request.urlopen(req, timeout=5.0, context=ssl_ctx) as resp:
            content_type = (resp.headers.get("Content-Type") or "").lower()
            if "text/html" not in content_type and "application/xhtml" not in content_type:
                return fallback
            raw_bytes = resp.read(_MAX_BYTES)
            charset = resp.headers.get_content_charset() or "utf-8"
            raw_html = raw_bytes.decode(charset, errors="replace")
            final_url = resp.geturl() or url
    except Exception:
        return fallback

    title = _extract_meta(raw_html, ("og:title", "twitter:title")) or _extract_title(raw_html) or domain
    description = _extract_meta(raw_html, ("og:description", "twitter:description", "description")) or ""
    site_name = _extract_meta(raw_html, ("og:site_name", "application-name")) or domain
    image_raw = _extract_meta(
        raw_html,
        ("og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"),
    )
    image = urllib.parse.urljoin(final_url, image_raw) if image_raw else None
    favicon = _extract_favicon(raw_html, final_url) or high_res_icon

    return {
        "url": url,
        "domain": domain,
        "site_name": site_name[:80],
        "title": title[:160],
        "description": description[:280],
        "image": image,
        "favicon": favicon,
    }


@router.get("/link-preview")
def get_link_preview(url: str = Query(..., min_length=8, max_length=2048)):
    normalized = url.strip()
    now = time.time()
    cached = _CACHE.get(normalized)
    if cached and cached[0] > now:
        return cached[1]

    payload = _fetch_link_metadata(normalized)
    if len(_CACHE) >= _MAX_CACHE_ENTRIES:
        # Evict oldest quarter
        for k in list(_CACHE.keys())[: _MAX_CACHE_ENTRIES // 4]:
            _CACHE.pop(k, None)
    _CACHE[normalized] = (now + _CACHE_TTL_SECONDS, payload)
    return payload
