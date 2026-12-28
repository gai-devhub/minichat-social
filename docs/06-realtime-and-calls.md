# 6. Real-Time Messaging, Presence & Call Signaling

Real-time communication in MiniChat is powered by FastAPI's async WebSocket hub (`backend/app/main.py` and `backend/app/ws_manager.py`).

---

## 6.1 WebSocket Endpoints & Multi-Device Session Lifecycle

All three routes bind to `websocket_endpoint(websocket, user_id)` in `backend/app/main.py`:
- `/ws/chat/{user_id}?device=mobile|web|desktop`
- `/ws/signaling/{user_id}?device=mobile|web|desktop`
- `/ws/{user_id}?device=mobile|web|desktop`

### Identity Registration & 3-Device Concurrency Cap
1. On connection, the server resolves `user_id` by UUID or `@username` against `UserAccount`.
2. **Multi-Device Limit (`MAX_ACTIVE_SESSIONS = 3`)**: Each user may hold up to **3 concurrent WebSocket sessions** across mobile, web, and desktop. If a 4th connection attempts to join, the server sends `session_limit_reached` and closes the socket with code `4003`.
3. Sockets are registered under alias keys (`user_id`, lowercase username, `@username`) inside `connected_clients: Dict[str, Set[WebSocket]]` (`ws_manager.py`), and subscribed to per-user Redis channels when `REDIS_URL` is configured.
4. **Availability-Aware Presence**:
   - On connect, the backend checks `connected_user.availability_status`. If set to **`Appear Offline`**, `is_online` stays `False` and peers receive `online: false` — never leaking online status on reconnect.
   - Otherwise `is_online = True` and `broadcast_presence` sends `{ type: "presence_update", user_id, username, online, availability_status }` to all conversation peers.
   - `send_peer_presence_snapshot` sends each peer's `online` state (respecting `Appear Offline`) and `availability_status` to the newly connected client.
   - When `PUT /api/auth/me` updates `availability_status`, a live `presence_update` is immediately broadcast to all peers.
5. **Do Not Disturb**: When a user's `availability_status` is `Do Not Disturb`, backend push notifications, mobile in-app chat tones, and web audio/desktop notifications are all suppressed.
6. On disconnect, the socket is removed; if no sockets remain for that user, `is_online = False`, `last_seen_at` is updated, and `presence_update` (`online: false`) is broadcast cleanly (checking `WebSocketState.CONNECTED` to avoid shutdown noise).

### WebSocket Connection & Multi-Device State Machine

```mermaid
stateDiagram-v2
    [*] --> Connecting : Client opens /ws/chat/{user_id}?device=...
    Connecting --> ResolvingIdentity : Lookup UserAccount by UUID or @username
    ResolvingIdentity --> Rejected : Unknown identity
    ResolvingIdentity --> CheckingCap : Check len(active_sockets) < MAX_ACTIVE_SESSIONS (3)
    CheckingCap --> RejectedCap : >= 3 devices (send session_limit_reached, close 4003)
    CheckingCap --> Registering : Register socket keys + subscribe_redis_keys
    Registering --> Active : Broadcast presence_update (respecting Appear Offline) + peer snapshot
    Active --> Active : Send/Receive messages, ephemeral updates, typing, presence & calls
    Active --> Disconnected : Client closes or 2s send timeout prunes socket
    Disconnected --> Cleanup : Remove socket; if 0 left, set is_online=false & broadcast
    Cleanup --> [*]
    Rejected --> [*]
    RejectedCap --> [*]
```

---

## 6.2 Supported WebSocket Events

| Direction | Event `type` | Purpose |
| --- | --- | --- |
| Server -> Client | `presence_update` | Live peer state (`user_id`, `username`, `online`, `availability_status`) |
| Client <-> Server | `typing_start`, `typing_stop` -> `typing` | Relays typing state (`is_typing`) to non-blocked members of `conversation_id` |
| Client -> Server | `chat_message` | Sends a real-time message; persists encrypted text, checks blocks, broadcasts `new_message` or returns `message_rejected` |
| Server -> Client | `new_message` | Delivers newly created or REST-posted messages to conversation members |
| Server -> Client | `message_updated` | Live updates for edits, pins, `ephemeral_views_used`, 30-min S3 media purge (`media_url: null`), and deletions |
| Server -> Client | `message_reactions_updated` | Live emoji reaction counts & states |
| Server -> Client | `messages_read` | Real-time read receipts (`conversation_id`, `reader_id`) |
| Server -> Client | `session_limit_reached` | Emitted before closing with `4003` when 3 concurrent sessions are already active |
| Client -> Server | `call_log` | Persists a call summary message into the conversation and broadcasts `new_message` |
| Client <-> Server | `call_offer`, `incoming_call`, `call_answer`, `call_accepted`, `ice_candidate`, `call_end`, `call_ended`, `call_decline` | WebRTC call signaling tracked via `active_calls` |
| Server -> Client | `call_rejected` | Sent when a call target has blocked the caller or cannot receive the call |
| Server -> Client | `call_participant_left` | Emitted when a participant leaves a 3+ member group call |
| Client <-> Server | `status_*` | Real-time status story events (views, likes, comments, updates) |

---

## 6.3 Broadcasting Helpers & Sharded Redis Fan-Out (`ws_manager.py`)

- `schedule_targeted_broadcast(user_keys, payload)`: Targets only the specific conversation members' sockets (and publishes to sharded `minichat:ws:u:{user_key}` channels when `REDIS_URL` is configured).
- `send_many_concurrent(sockets, payload)`: Sends concurrently with bounded semaphore (`256`) and 2-second timeout pruning dead sockets.

```mermaid
flowchart LR
    subgraph NodeA["FastAPI Node A"]
        Sender["Sender Socket / REST Write"]
        Pub["ws_manager._publish_redis_fanout()"]
    end

    subgraph Redis["Optional Redis Pub/Sub"]
        UserCh["Sharded Channels: minichat:ws:u:{user_key}"]
        GlobalCh["Global Channel: minichat:ws:fanout"]
    end

    subgraph NodeB["FastAPI Node B"]
        Sub["Dynamic Per-User Subscriber"]
        Sem["send_many_concurrent (Semaphore 256, 2s Timeout)"]
        Recip["Recipient WebSockets"]
    end

    Sender --> Pub
    Pub -->|Targeted Events| UserCh
    Pub -->|Global Broadcast| GlobalCh
    UserCh -->|Only locally connected users| Sub
    GlobalCh --> Sub
    Sub --> Sem
    Sem --> Recip
```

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
