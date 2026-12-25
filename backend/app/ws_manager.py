import asyncio
import json
import os
import uuid
from typing import Dict, Iterable, List, Optional, Set, Tuple
from fastapi import WebSocket

# Real-time WebSocket connection manager for Chat Messages, WebRTC Calls & Status updates
# Maps user identifier (str(user_id) and username.lower()) -> Set[WebSocket]
connected_clients: Dict[str, Set[WebSocket]] = {}
socket_devices: Dict[WebSocket, str] = {}
socket_client_ids: Dict[WebSocket, str] = {}

_SEND_TIMEOUT_SEC = 2.0
_MAX_FANOUT_CONCURRENCY = 256
_NODE_ID = uuid.uuid4().hex
_REDIS_CHANNEL = os.getenv("REDIS_WS_CHANNEL", "minichat:ws:fanout")
_REDIS_USER_PREFIX = os.getenv("REDIS_WS_USER_PREFIX", "minichat:ws:u:")
_REDIS_URL = os.getenv("REDIS_URL", "").strip()

_redis_pub: Optional[object] = None
_redis_pubsub: Optional[object] = None
_redis_sub_task: Optional[asyncio.Task] = None


def _prune_dead_socket(ws: WebSocket) -> None:
    """Remove a closed/unresponsive socket from in-memory maps to prevent memory leaks."""
    socket_devices.pop(ws, None)
    socket_client_ids.pop(ws, None)
    empty_keys: List[str] = []
    for key, ws_set in list(connected_clients.items()):
        if ws in ws_set:
            ws_set.discard(ws)
            if not ws_set:
                empty_keys.append(key)
    for key in empty_keys:
        connected_clients.pop(key, None)


async def _send_json_safe(ws: WebSocket, payload: dict) -> None:
    try:
        await asyncio.wait_for(ws.send_json(payload), timeout=_SEND_TIMEOUT_SEC)
    except Exception:
        _prune_dead_socket(ws)


async def send_many_concurrent(
    deliveries: List[Tuple[WebSocket, dict]],
    max_concurrency: int = _MAX_FANOUT_CONCURRENCY,
) -> None:
    """
    Concurrently deliver (WebSocket, payload) pairs with bounded concurrency and
    per-socket timeout so a single slow client never stalls the event loop.
    """
    if not deliveries:
        return
    sem = asyncio.Semaphore(max(1, max_concurrency))

    async def _bounded_send(ws: WebSocket, payload: dict) -> None:
        async with sem:
            await _send_json_safe(ws, payload)

    await asyncio.gather(
        *(_bounded_send(ws, payload) for ws, payload in deliveries),
        return_exceptions=True,
    )


async def subscribe_redis_keys(keys: Iterable[str]) -> None:
    """Dynamically subscribe this node to per-user Redis channels for locally connected users."""
    if not _redis_pubsub:
        return
    channels = [f"{_REDIS_USER_PREFIX}{str(k).lower()}" for k in keys if k]
    if not channels:
        return
    try:
        await _redis_pubsub.subscribe(*channels)  # type: ignore[attr-defined]
    except Exception:
        pass


async def unsubscribe_redis_keys(keys: Iterable[str]) -> None:
    """Unsubscribe this node from per-user Redis channels when no local sockets remain."""
    if not _redis_pubsub:
        return
    channels = [f"{_REDIS_USER_PREFIX}{str(k).lower()}" for k in keys if k]
    if not channels:
        return
    try:
        await _redis_pubsub.unsubscribe(*channels)  # type: ignore[attr-defined]
    except Exception:
        pass


async def _publish_redis_fanout(user_keys: Optional[List[str]], data: dict) -> None:
    """
    Publish a fan-out event to peer backend nodes via Redis Pub/Sub when REDIS_URL is configured.
    Targeted user events publish to per-user sharded channels so peer nodes only wake up for
    users actually connected to them (essential for 200k+ concurrent WebSockets).
    """
    if not _redis_pub:
        return
    try:
        envelope = json.dumps(
            {"node": _NODE_ID, "user_keys": user_keys, "data": data},
            separators=(",", ":"),
        )
        if user_keys is None:
            await _redis_pub.publish(_REDIS_CHANNEL, envelope)  # type: ignore[attr-defined]
        else:
            unique_channels = list({f"{_REDIS_USER_PREFIX}{str(k).lower()}" for k in user_keys if k})
            if len(unique_channels) == 1:
                await _redis_pub.publish(unique_channels[0], envelope)  # type: ignore[attr-defined]
            elif unique_channels:
                pipe = _redis_pub.pipeline(transaction=False)  # type: ignore[attr-defined]
                for ch in unique_channels:
                    pipe.publish(ch, envelope)
                await pipe.execute()
    except Exception:
        pass


async def start_redis_pubsub() -> None:
    """
    Start cross-node Redis Pub/Sub listener if REDIS_URL is configured and `redis.asyncio` is installed.
    Enables horizontal scaling across 20+ stateless FastAPI WebSocket nodes with per-user channel sharding.
    """
    global _redis_pub, _redis_pubsub, _redis_sub_task
    if not _REDIS_URL:
        return
    try:
        import redis.asyncio as aioredis  # type: ignore[import-not-found]
    except Exception:
        print("[WS Manager] REDIS_URL set but `redis` package not installed; running single-node mode.")
        return

    try:
        _redis_pub = aioredis.from_url(_REDIS_URL, decode_responses=True)
        sub_client = aioredis.from_url(_REDIS_URL, decode_responses=True)
        pubsub = sub_client.pubsub()
        _redis_pubsub = pubsub
        await pubsub.subscribe(_REDIS_CHANNEL)
        if connected_clients:
            await subscribe_redis_keys(list(connected_clients.keys()))

        async def _listen() -> None:
            try:
                async for msg in pubsub.listen():
                    if msg.get("type") != "message":
                        continue
                    try:
                        parsed = json.loads(msg["data"])
                        if parsed.get("node") == _NODE_ID:
                            continue
                        keys = parsed.get("user_keys")
                        payload = parsed.get("data")
                        if not isinstance(payload, dict):
                            continue
                        if keys is None:
                            await _local_broadcast_all(payload)
                        else:
                            await _local_broadcast_to_users(keys, payload)
                    except Exception:
                        pass
            except asyncio.CancelledError:
                pass
            finally:
                try:
                    await pubsub.unsubscribe()
                    await sub_client.aclose()
                except Exception:
                    pass

        _redis_sub_task = asyncio.create_task(_listen())
        print(f"[WS Manager] Redis Pub/Sub sharded cross-node bridge active (node {_NODE_ID[:8]}).")
    except Exception as err:
        print(f"[WS Manager] Redis Pub/Sub unavailable ({err}); running single-node mode.")
        _redis_pub = None
        _redis_pubsub = None


async def stop_redis_pubsub() -> None:
    global _redis_pub, _redis_pubsub, _redis_sub_task
    if _redis_sub_task:
        _redis_sub_task.cancel()
        try:
            await _redis_sub_task
        except asyncio.CancelledError:
            pass
        _redis_sub_task = None
    _redis_pubsub = None
    if _redis_pub:
        try:
            await _redis_pub.aclose()  # type: ignore[attr-defined]
        except Exception:
            pass
        _redis_pub = None


async def _local_broadcast_to_users(
    user_keys: Iterable[str],
    data: dict,
    exclude: Optional[WebSocket] = None,
) -> None:
    target_sockets: Set[WebSocket] = set()
    for raw_key in user_keys:
        if not raw_key:
            continue
        sockets = connected_clients.get(str(raw_key))
        if sockets:
            target_sockets.update(sockets)
        lower_key = str(raw_key).lower()
        if lower_key != str(raw_key):
            sockets_lower = connected_clients.get(lower_key)
            if sockets_lower:
                target_sockets.update(sockets_lower)

    if exclude is not None:
        target_sockets.discard(exclude)

    if not target_sockets:
        return

    await send_many_concurrent([(ws, data) for ws in target_sockets])


async def _local_broadcast_all(data: dict, exclude: Optional[WebSocket] = None) -> None:
    all_sockets: Set[WebSocket] = set()
    for ws_set in list(connected_clients.values()):
        all_sockets.update(ws_set)
    if exclude is not None:
        all_sockets.discard(exclude)
    if not all_sockets:
        return
    await send_many_concurrent([(ws, data) for ws in all_sockets])


async def broadcast_to_users_async(
    user_keys: Iterable[str],
    data: dict,
    exclude: Optional[WebSocket] = None,
) -> None:
    """
    Targeted concurrent broadcast to a specific set of user IDs / usernames only,
    plus cross-node Redis Pub/Sub relay when horizontally scaled.
    """
    keys_list = [str(k) for k in user_keys if k]
    await asyncio.gather(
        _local_broadcast_to_users(keys_list, data, exclude=exclude),
        _publish_redis_fanout(keys_list, data),
        return_exceptions=True,
    )


async def broadcast_all_async(data: dict, exclude: Optional[WebSocket] = None):
    """
    Concurrent broadcast to connected WebSocket clients with bounded concurrency,
    dead-socket pruning, and optional cross-node Redis Pub/Sub relay.
    """
    await asyncio.gather(
        _local_broadcast_all(data, exclude=exclude),
        _publish_redis_fanout(None, data),
        return_exceptions=True,
    )


def schedule_targeted_broadcast(
    user_keys: Iterable[str],
    data: dict,
    exclude: Optional[WebSocket] = None,
) -> None:
    """Fire-and-forget targeted broadcast without blocking the HTTP response."""
    keys_snapshot = list(user_keys)
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(broadcast_to_users_async(keys_snapshot, data, exclude=exclude))
    except RuntimeError:
        pass


def broadcast_all(data: dict, exclude: Optional[WebSocket] = None):
    """
    Sync helper to schedule a non-blocking broadcast from sync endpoints.
    """
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(broadcast_all_async(data, exclude))
    except RuntimeError:
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            loop.run_until_complete(broadcast_all_async(data, exclude))
            loop.close()
        except Exception as e:
            print(f"Error in broadcast_all: {e}")
