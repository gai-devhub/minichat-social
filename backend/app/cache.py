"""
Redis-backed caching, presence, distributed locking, and rate-limiting layer.

When `REDIS_URL` is configured and reachable, all operations use Redis so
state is shared across multiple FastAPI backend replicas (200k+ user scale).
When `REDIS_URL` is blank or Redis is temporarily unreachable, every helper
falls back cleanly to a bounded, thread-safe in-memory TTL store so local
development and single-node deployments never fail.
"""

from __future__ import annotations

import json
import os
import threading
import time
from typing import Any, Dict, Optional, Tuple

_REDIS_URL = os.getenv("REDIS_URL", "").strip()
_KEY_PREFIX = os.getenv("REDIS_CACHE_PREFIX", "minichat:v1:").strip() or "minichat:v1:"

_redis_client: Optional[Any] = None
_redis_retry_after: float = 0.0
_redis_lock = threading.Lock()

# Thread-safe in-memory fallback stores
_mem_lock = threading.Lock()
_mem_cache: Dict[str, Tuple[float, str]] = {}
_mem_counters: Dict[str, Tuple[float, int]] = {}
_MAX_MEM_ENTRIES = 2000


def _prefixed(key: str) -> str:
    return f"{_KEY_PREFIX}{key}"


def _get_redis() -> Optional[Any]:
    """Return a healthy Redis client if REDIS_URL is configured, else None."""
    global _redis_client, _redis_retry_after

    url = os.getenv("REDIS_URL", "").strip() or _REDIS_URL
    if not url:
        return None

    now = time.monotonic()
    if _redis_client is None and now < _redis_retry_after:
        return None

    if _redis_client is not None:
        return _redis_client

    with _redis_lock:
        if _redis_client is not None:
            return _redis_client
        if time.monotonic() < _redis_retry_after:
            return None
        try:
            import redis

            client = redis.Redis.from_url(
                url,
                decode_responses=True,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
                health_check_interval=30,
            )
            client.ping()
            _redis_client = client
            return _redis_client
        except Exception:
            # Back off 30s before retrying Redis connection
            _redis_retry_after = time.monotonic() + 30.0
            _redis_client = None
            return None


def _handle_redis_error() -> None:
    global _redis_client, _redis_retry_after
    with _redis_lock:
        _redis_client = None
        _redis_retry_after = time.monotonic() + 30.0


def _evict_mem_if_needed(store: Dict[str, Any]) -> None:
    if len(store) < _MAX_MEM_ENTRIES:
        return
    now = time.time()
    expired = [k for k, (exp, _) in store.items() if exp <= now]
    for k in expired:
        store.pop(k, None)
    if len(store) >= _MAX_MEM_ENTRIES:
        for k in list(store.keys())[: _MAX_MEM_ENTRIES // 4]:
            store.pop(k, None)


def cache_get_json(key: str) -> Optional[Any]:
    """Fetch a JSON-serialized value from Redis (or in-memory fallback)."""
    full_key = _prefixed(key)
    client = _get_redis()
    if client is not None:
        try:
            raw = client.get(full_key)
            return json.loads(raw) if raw is not None else None
        except Exception:
            _handle_redis_error()

    with _mem_lock:
        entry = _mem_cache.get(full_key)
        if not entry:
            return None
        expires_at, raw = entry
        if expires_at <= time.time():
            _mem_cache.pop(full_key, None)
            return None
        return json.loads(raw)


def cache_set_json(key: str, value: Any, ttl_seconds: int = 300) -> None:
    """Store a JSON-serializable value with a TTL in Redis (or in-memory fallback)."""
    full_key = _prefixed(key)
    raw = json.dumps(value, default=str)
    client = _get_redis()
    if client is not None:
        try:
            client.setex(full_key, max(1, int(ttl_seconds)), raw)
            return
        except Exception:
            _handle_redis_error()

    with _mem_lock:
        _evict_mem_if_needed(_mem_cache)
        _mem_cache[full_key] = (time.time() + max(1, int(ttl_seconds)), raw)


def cache_delete(*keys: str) -> None:
    """Delete one or more cache keys from Redis and the local fallback."""
    if not keys:
        return
    full_keys = [_prefixed(k) for k in keys if k]
    client = _get_redis()
    if client is not None:
        try:
            client.delete(*full_keys)
        except Exception:
            _handle_redis_error()

    with _mem_lock:
        for fk in full_keys:
            _mem_cache.pop(fk, None)


def set_user_presence(user_id: str, is_online: bool, ttl_seconds: int = 120) -> None:
    """Cache fast user online presence state."""
    key = f"presence:{user_id}"
    if is_online:
        cache_set_json(key, {"online": True, "ts": int(time.time())}, ttl_seconds=ttl_seconds)
    else:
        cache_delete(key)


def get_user_presence(user_id: str) -> Optional[bool]:
    """Return cached online status if present, else None."""
    data = cache_get_json(f"presence:{user_id}")
    if isinstance(data, dict):
        return bool(data.get("online"))
    return None


def acquire_distributed_lock(lock_name: str, ttl_seconds: int = 55) -> bool:
    """
    Acquire a short-lived distributed lock across backend replicas so scheduled
    background cleanup loops run on only one server node per interval.
    """
    full_key = _prefixed(f"lock:{lock_name}")
    client = _get_redis()
    if client is not None:
        try:
            return bool(client.set(full_key, str(os.getpid()), nx=True, ex=max(1, int(ttl_seconds))))
        except Exception:
            _handle_redis_error()
    # Single-node fallback: always allow this process to run the task
    return True


def check_rate_limit(
    scope: str,
    identifier: str,
    max_requests: int,
    window_seconds: int = 60,
) -> Tuple[bool, int, int]:
    """
    Fixed-window rate limiter backed by Redis atomic INCR + EXPIRE (with
    in-memory fallback).

    Returns:
        (allowed, remaining, retry_after_seconds)
    """
    now = int(time.time())
    window = max(1, int(window_seconds))
    bucket = now // window
    retry_after = max(1, (bucket + 1) * window - now)
    full_key = _prefixed(f"rl:{scope}:{identifier}:{bucket}")

    client = _get_redis()
    if client is not None:
        try:
            pipe = client.pipeline()
            pipe.incr(full_key)
            pipe.expire(full_key, window + 2)
            count, _ = pipe.execute()
            count_int = int(count)
            remaining = max(0, max_requests - count_int)
            return count_int <= max_requests, remaining, retry_after
        except Exception:
            _handle_redis_error()

    with _mem_lock:
        _evict_mem_if_needed(_mem_counters)
        exp, current = _mem_counters.get(full_key, (0.0, 0))
        if exp <= time.time():
            current = 0
        current += 1
        _mem_counters[full_key] = (time.time() + window + 2, current)
        remaining = max(0, max_requests - current)
        return current <= max_requests, remaining, retry_after


def get_cache_status() -> Dict[str, Any]:
    """Health/observability summary for `/health`."""
    client = _get_redis()
    return {
        "backend": "redis" if client is not None else "memory",
        "connected": client is not None,
    }
