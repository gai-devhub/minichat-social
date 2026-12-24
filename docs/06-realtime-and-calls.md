# 6. Real-Time Messaging & Call Signaling

Real-time communication in Mini Chat is powered by FastAPI's async WebSocket hub (`backend/app/main.py` and `backend/app/ws_manager.py`).

---

## 6.1 WebSocket Endpoints & Connection Lifecycle

All three routes bind to `websocket_endpoint(websocket, user_id)` in `backend/app/main.py`:
- `/ws/chat/{user_id}`
- `/ws/signaling/{user_id}`
- `/ws/{user_id}`

### Identity Registration & Single-Session Enforcement
1. On connection, the server resolves `user_id` by UUID or `@username` against `UserAccount`.
2. It registers the socket under alias keys (`user_id`, lowercase username, `@username`, and `full_name`) inside `connected_clients: Dict[str, Set[WebSocket]]` (`ws_manager.py`).
3. **Session Replacement**: To keep one active socket per account, any older sockets registered to the same identity are removed from `connected_clients` and closed with WebSocket code `4001` (`Replaced by a newer session`).
4. `UserAccount.is_online` is set to `True`, a `presence_update` is broadcast to all conversation peers, and the newly connected client receives an initial presence snapshot (`send_peer_presence_snapshot`).
5. On disconnect, the socket is removed; if no sockets remain for that user, `is_online` is updated and `presence_update` (`online: false`) is broadcast.

---

## 6.2 Supported WebSocket Events

| Direction | Event `type` | Purpose |
| --- | --- | --- |
| Server -> Client | `presence_update` | Online/offline status for conversation peers (`user_id`, `username`, `online`) |
| Client <-> Server | `typing_start`, `typing_stop` -> `typing` | Relays typing state (`is_typing`) to non-blocked members of `conversation_id` |
| Client -> Server | `chat_message` | Sends a real-time message; persists encrypted text, checks blocks, broadcasts `new_message` or returns `message_rejected` |
| Server -> Client | `new_message` | Delivers newly created or REST-posted messages to conversation members |
| Client -> Server | `call_log` | Persists a call summary message into the conversation and broadcasts `new_message` |
| Client <-> Server | `call_offer`, `incoming_call`, `call_answer`, `call_accepted`, `ice_candidate`, `call_end`, `call_ended`, `call_decline` | WebRTC call signaling and state tracking via `active_calls` |
| Server -> Client | `call_rejected` | Sent when a call target has blocked the caller or cannot receive the call |
| Server -> Client | `call_participant_left` | Emitted when a participant leaves a 3+ member group call without ending it for everyone |
| Client <-> Server | `status_*` | Real-time status story events (views, likes, comments, updates) |

---

## 6.3 Broadcasting Helpers (`ws_manager.py`)

- `broadcast_all_async(data, exclude=None)`: Deduplicates sockets across `connected_clients` and sends JSON payloads, silently ignoring closed sockets.
- `broadcast_all(data, exclude=None)`: Synchronous wrapper that schedules `broadcast_all_async` on the running event loop (or creates a temporary loop if called outside an async context), allowing sync REST endpoints to push real-time updates.

---

## 6.4 Call Signaling Flow

```mermaid
sequenceDiagram
    participant Caller
    participant WS as Backend WebSocket Hub
    participant Callee

    Caller->>WS: POST /api/chats/calls (create CallSession)
    Caller->>WS: call_offer / incoming_call
    WS->>WS: Check BlockedUser & update active_calls
    WS->>Callee: incoming_call
    Callee->>WS: call_answer / call_accepted
    WS->>Caller: call_accepted
    Caller<<->>Callee: ice_candidate exchange via WS
    Caller->>WS: call_end
    WS->>Callee: call_ended (or call_participant_left if 3+ members)
    Caller->>WS: PUT /api/chats/calls/{call_id} + call_log
```
