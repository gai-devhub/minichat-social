"""
FastAPI / Starlette HTTP rate-limiting middleware backed by Redis (`app.cache`).

Protects authentication, upload, and general API endpoints against brute-force,
OTP spam, and traffic spikes while remaining configurable via environment variables.
"""

from __future__ import annotations

import os
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from .cache import check_rate_limit

RATE_LIMIT_ENABLED = os.getenv("RATE_LIMIT_ENABLED", "true").strip().lower() not in {"0", "false", "no", "off"}
RATE_LIMIT_AUTH_PER_MIN = int(os.getenv("RATE_LIMIT_AUTH_PER_MIN", "30"))
RATE_LIMIT_UPLOAD_PER_MIN = int(os.getenv("RATE_LIMIT_UPLOAD_PER_MIN", "60"))
RATE_LIMIT_API_PER_MIN = int(os.getenv("RATE_LIMIT_API_PER_MIN", "300"))

_AUTH_STRICT_PREFIXES = (
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/otp",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/auth/verify",
    "/api/auth/qr",
)

_SKIP_PREFIXES = (
    "/health",
    "/docs",
    "/redoc",
    "/openapi.json",
    "/uploads",
    "/ws",
)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip
    return request.client.host if request.client else "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if not RATE_LIMIT_ENABLED or request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if path == "/" or any(path.startswith(p) for p in _SKIP_PREFIXES):
            return await call_next(request)

        if any(path.startswith(p) for p in _AUTH_STRICT_PREFIXES):
            scope = "auth"
            limit = RATE_LIMIT_AUTH_PER_MIN
        elif path.startswith("/api/upload"):
            scope = "upload"
            limit = RATE_LIMIT_UPLOAD_PER_MIN
        elif path.startswith("/api/"):
            scope = "api"
            limit = RATE_LIMIT_API_PER_MIN
        else:
            return await call_next(request)

        identifier = _client_ip(request)
        allowed, remaining, retry_after = check_rate_limit(
            scope=scope,
            identifier=identifier,
            max_requests=limit,
            window_seconds=60,
        )

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Too many requests. Please slow down and try again shortly.",
                    "scope": scope,
                    "retry_after": retry_after,
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                },
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response
