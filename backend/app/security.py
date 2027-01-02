"""
Centralized input sanitization, XSS/phishing protection, and HTTP security
headers for MiniChat Social (protects Mobile, Web, and Tauri Desktop uniformly).

Defense-in-depth layers:
  1. `sanitize_text()` — strips NUL/control characters, `<script>`/`<iframe>`
     tags, inline JS event handlers, and `javascript:`/`vbscript:`/`data:text/html`
     schemes before any text is encrypted or saved to PostgreSQL.
  2. `detect_phishing_or_xss_url()` — rejects credential-spoofing phishing links
     (`https://brand.com@evil.com`), dangerous URI schemes, and punycode/IDN
     homograph spoofing.
  3. `SecurityMiddleware` — sanitizes incoming JSON request bodies automatically
     (skipping passwords/tokens/hashes) and attaches OWASP security headers to
     every HTTP response.
"""

from __future__ import annotations

import json
import re
from typing import Any, Optional
from urllib.parse import urlparse

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

# Fields that must never be altered by text sanitization (passwords, secrets, tokens)
_SENSITIVE_SKIP_KEYS = frozenset({
    "password",
    "current_password",
    "new_password",
    "confirm_password",
    "password_hash",
    "pin",
    "two_step_pin",
    "e2e_secret",
    "token",
    "access_token",
    "refresh_token",
    "push_token",
    "public_key",
    "code",
    "otp",
    "ciphertext",
})

# Regex patterns for XSS & dangerous payload stripping
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_SCRIPT_BLOCK_RE = re.compile(r"<\s*(script|iframe|object|embed|style)\b[^>]*>.*?<\s*/\s*\1\s*>", re.IGNORECASE | re.DOTALL)
_DANGEROUS_TAG_RE = re.compile(r"<\s*/?\s*(script|iframe|object|embed|applet|meta|link|base)\b[^>]*>", re.IGNORECASE)
_EVENT_HANDLER_RE = re.compile(r"\bon(?:error|load|click|mouseover|focus|blur|submit|input|change|keydown|keyup)\s*=", re.IGNORECASE)
_DANGEROUS_SCHEME_RE = re.compile(r"(?:javascript|vbscript)\s*:|data\s*:\s*text/html", re.IGNORECASE)
_URL_EXTRACT_RE = re.compile(r"https?://[^\s<>\"']+", re.IGNORECASE)
_URL_FIELD_HINTS = ("url", "website", "link", "href")


def sanitize_text(value: Optional[str]) -> Optional[str]:
    """
    Sanitize user-supplied text to prevent stored XSS and control-char injection
    while preserving normal chat text, emojis, newlines, and safe https:// URLs.
    """
    if value is None or not isinstance(value, str):
        return value
    if not value:
        return value

    cleaned = _CONTROL_CHARS_RE.sub("", value)
    cleaned = _SCRIPT_BLOCK_RE.sub("", cleaned)
    cleaned = _DANGEROUS_TAG_RE.sub("", cleaned)
    cleaned = _EVENT_HANDLER_RE.sub("", cleaned)
    cleaned = _DANGEROUS_SCHEME_RE.sub("", cleaned)
    return cleaned


def detect_phishing_or_xss_url(text: str, is_url_field: bool = False) -> Optional[str]:
    """
    Inspect a URL or free-text message for high-confidence phishing or XSS link
    patterns. Returns a human-readable rejection reason if malicious, else None.
    """
    if not text or not isinstance(text, str):
        return None

    stripped = text.strip()
    if is_url_field:
        lowered = stripped.lower()
        if lowered.startswith(("javascript:", "vbscript:", "data:text/html", "file:")):
            return "Unsafe URL scheme is not allowed."
        candidates = [stripped] if "://" in stripped else []
    else:
        candidates = _URL_EXTRACT_RE.findall(stripped)

    for raw_url in candidates:
        try:
            parsed = urlparse(raw_url)
        except Exception:
            continue

        # 1. Credential-in-URL spoofing: e.g. https://minichat.com@evil.site/login
        if parsed.username or parsed.password or "@" in (parsed.netloc or ""):
            return "Potential phishing URL detected (embedded credentials / host spoofing)."

        host = (parsed.hostname or "").lower()
        if not host:
            continue

        # 2. Punycode / IDN homograph spoofing (xn--...)
        if any(label.startswith("xn--") for label in host.split(".")):
            return "Suspicious punycode / lookalike domain link blocked for security."

    return None


def _sanitize_payload(obj: Any, parent_key: str = "") -> tuple[Any, Optional[str]]:
    """Recursively sanitize a parsed JSON payload; returns (sanitized_obj, error_reason)."""
    key_lower = parent_key.lower()
    if key_lower in _SENSITIVE_SKIP_KEYS:
        return obj, None

    if isinstance(obj, str):
        is_url_field = any(hint in key_lower for hint in _URL_FIELD_HINTS)
        reason = detect_phishing_or_xss_url(obj, is_url_field=is_url_field)
        if reason:
            return obj, reason
        return sanitize_text(obj), None

    if isinstance(obj, list):
        out = []
        for item in obj:
            cleaned_item, err = _sanitize_payload(item, parent_key=parent_key)
            if err:
                return obj, err
            out.append(cleaned_item)
        return out, None

    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            cleaned_v, err = _sanitize_payload(v, parent_key=str(k))
            if err:
                return obj, err
            out[k] = cleaned_v
        return out, None

    return obj, None


class SecurityMiddleware(BaseHTTPMiddleware):
    """
    1. Sanitizes JSON request bodies and blocks phishing/XSS URLs before routing.
    2. Applies OWASP HTTP security headers to all API responses.
    """

    async def dispatch(self, request: Request, call_next):
        if request.method in {"POST", "PUT", "PATCH"}:
            content_type = (request.headers.get("content-type") or "").lower()
            if "application/json" in content_type:
                raw_body = await request.body()
                if raw_body:
                    try:
                        parsed = json.loads(raw_body)
                    except Exception:
                        parsed = None
                    if parsed is not None:
                        sanitized, error_reason = _sanitize_payload(parsed)
                        if error_reason:
                            return JSONResponse(
                                status_code=400,
                                content={"detail": error_reason},
                            )
                        new_body = json.dumps(sanitized).encode("utf-8")

                        async def _receive():
                            return {"type": "http.request", "body": new_body, "more_body": False}

                        request._receive = _receive  # type: ignore[attr-defined]
                        request._body = new_body  # type: ignore[attr-defined]

        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("X-XSS-Protection", "0")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(self), microphone=(self), geolocation=(self)",
        )
        return response
