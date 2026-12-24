import asyncio
from typing import Dict, Set, Optional
from fastapi import WebSocket

# Real-time WebSocket connection manager for Chat Messages, WebRTC Calls & Status updates
# Maps user identifier -> Set[WebSocket]
connected_clients: Dict[str, Set[WebSocket]] = {}
socket_devices: Dict[WebSocket, str] = {}
socket_client_ids: Dict[WebSocket, str] = {}


async def broadcast_all_async(data: dict, exclude: Optional[WebSocket] = None):
    """
    Broadcast a JSON payload to all connected WebSocket clients across the entire app.
    """
    all_sockets = set()
    for ws_set in list(connected_clients.values()):
        all_sockets.update(ws_set)

    for ws in list(all_sockets):
        if ws != exclude:
            try:
                await ws.send_json(data)
            except Exception:
                # Silently catch disconnected or closed sockets
                pass


def broadcast_all(data: dict, exclude: Optional[WebSocket] = None):
    """
    Sync helper to broadcast to all connected clients from sync endpoints.
    """
    try:
        loop = asyncio.get_running_loop()
        asyncio.create_task(broadcast_all_async(data, exclude))
    except RuntimeError:
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            loop.run_until_complete(broadcast_all_async(data, exclude))
            loop.close()
        except Exception as e:
            print(f"Error in broadcast_all: {e}")
