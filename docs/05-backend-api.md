# 5. Backend API Reference

The backend is built with **FastAPI** (`backend/app/main.py`) and exposes interactive OpenAPI docs at `/docs` (Swagger UI) and `/redoc` (ReDoc), plus a health check at `GET /health` and root greeting at `GET /`.

---

## 5.1 Router Modules (`backend/app/routers/`)

### API Gateway & Modular Router Topology

```mermaid
flowchart LR
    Client["Mobile / Web / Desktop Clients"] --> MW["FastAPI Middleware (CORS + GZip)"]
    MW --> R1["/api/auth (Identity, 2FA, QR, Settings)"]
    MW --> R2["/api/chats (DMs, Groups, Channels, Calls)"]
    MW --> R3["/api/contacts (Contacts, Discover, Match Phones)"]
    MW --> R4["/api/status (24h Ephemeral Stories)"]
    MW --> R5["/api/agenda (Calendar & Meetings)"]
    MW --> R6["/api/coffee (Weekly Coffee Matching)"]
    MW --> R7["/api/notifications (Alerts & Read State)"]
    MW --> R8["/api/org & /api/management (Directory & Announcements)"]
    MW --> R9["/api/upload (S3 / R2 / Local Media)"]
```

| Router File | Prefix | Tag |
| --- | --- | --- |
| `auth.py` | `/api/auth` | Authentication |
| `chats.py` | `/api/chats` | Chats & Messaging |
| `status.py` | `/api/status` | Status Stories |
| `agenda.py` | `/api/agenda` | Agenda & Meetings |
| `coffee.py` | `/api/coffee` | Coffee Breaks |
| `notifications.py` | `/api/notifications` | Notifications |
| `organization.py` | `/api/org` | Organization & Companies |
| `management.py` | `/api/management/announcements` | Management Announcements |
| `upload.py` | `/api/upload` | Media Upload |
| `contacts.py` | `/api/contacts` | Contacts & Social Graph |

### Standard Authenticated REST Request Lifecycle

```mermaid
sequenceDiagram
    participant Client
    participant MW as GZip / CORS Middleware
    participant Auth as get_current_user (JWT)
    participant Router as Domain Router
    participant DB as SQLAlchemy (Primary / Read Replica)
    participant WS as ws_manager (Redis Pub/Sub)

    Client->>MW: HTTP Request + Bearer JWT
    MW->>Auth: Decode & verify HS256 token (uid / sub)
    alt Invalid or expired JWT
        Auth-->>Client: 401 Unauthorized
    else Valid JWT
        Auth->>DB: Load UserAccount
        Auth->>Router: Inject current_user + validated Pydantic payload
        Router->>DB: Execute indexed query / write transaction
        opt Real-time event needed
            Router->>WS: schedule_targeted_broadcast(member_keys, event)
        end
        Router-->>MW: Pydantic response model
        MW-->>Client: Compressed JSON (200 / 201)
    end
```

---

## 5.2 Endpoint Inventory by Domain

### Authentication & Account (`/api/auth`)
- **Registration**: `POST /register/request-code`, `POST /register/verify-code`
- **Login**: `POST /login`, `POST /login/link/request`, `POST /login/link/verify`
- **Password Reset**: `POST /forgot-password`, `POST /verify-reset-code`, `POST /reset-password`
- **Profile & Privacy**: `GET /me`, `PUT /me`, `GET /privacy`, `PUT /privacy`, `GET /users/{identifier}`, `GET /public/profile/{username}`
- **Two-Step Verification**: `GET /two-step`, `POST /two-step/setup`, `POST /two-step/change`, `POST /two-step/disable`, `POST /two-step/verify`
- **Sessions & QR Device Linking**: `GET /sessions`, `POST /sessions/sync`, `DELETE /sessions/{session_id}`, `DELETE /sessions`, `POST /qr/session`, `GET /qr/session/{session_id}`, `POST /qr/approve`, `POST /qr/regenerate`, `GET /qr/profile`, `GET /qr/devices`, `DELETE /qr/devices/{device_id}`
- **Data & Account Lifecycle**: `GET /data-settings`, `PUT /data-settings`, `POST /data/export`, `POST /data/clear-cache`, `POST /data/clear-chat-media/{conversation_id}`, `DELETE /account`
- **Email Template Inspection**: `GET /email-templates`, `GET /email-preview`

### Chats, Messages & Calls (`/api/chats`)
- **Conversations**: `GET /`, `POST /`, `DELETE /{conversation_id}`, `PATCH /{conversation_id}/settings`, `PUT /{conversation_id}/policies`, `GET /weekly-activity`
- **Messages**: `GET /{conversation_id}/messages`, `POST /{conversation_id}/messages`, `PATCH /{conversation_id}/messages/{message_id}`, `DELETE /{conversation_id}/messages/{message_id}`, `DELETE /{conversation_id}/messages`, `PATCH /{conversation_id}/messages/{message_id}/pin`, `PUT /{conversation_id}/messages/{message_id}/reaction`, `POST /{conversation_id}/read`, `GET /{conversation_id}/shared-media`
- **Members & Blocking**: `POST /{conversation_id}/members`, `DELETE /{conversation_id}/members/{member_id}`, `POST /{conversation_id}/members/{member_id}/block`, `POST /{conversation_id}/block`, `DELETE /{conversation_id}/block`
- **Call Logs**: `POST /calls`, `PUT /calls/{call_id}`

### Channel Discovery, Visibility & Invite Flow

```mermaid
flowchart TD
    Req["GET /api/chats/discover"] --> Filter{"Channel Visibility?"}
    Filter -->|Public Channel| ShowAll["Visible to All Users (Unjoined Ranked First)"]
    Filter -->|Private Channel| CheckMem{"Is Current User a Member?"}
    CheckMem -->|Yes| ShowMember["Included in User's List"]
    CheckMem -->|No| Hide["Hidden from Public Discover"]

    Admin["Channel / Group Admin"] --> Gen["POST /api/chats/{id}/invite"]
    Gen --> Code["Generate / Rotate invite_code"]
    Code --> Share["Members Copy or Share https://minichat.app/join/{code}"]
    Share --> Join["New User Joins via Code -> Broadcast channel_membership_updated"]
```

### Status Stories (`/api/status`)
- `GET /` — Active (non-expired) status feed
- `POST /` — Create text, photo, video, or audio story
- `PATCH /{status_id}` — Update story
- `DELETE /{status_id}` — Delete story and associated media
- `POST /{status_id}/like`, `POST /{status_id}/comment`, `POST /{status_id}/view`
- `GET /settings`, `PUT /settings` — Story privacy settings

### Agenda (`/api/agenda`)
- `GET /`, `POST /`, `PUT /{item_id}`, `DELETE /{item_id}` — Manage calendar/agenda items and conversation-linked meetings.

### Coffee Breaks (`/api/coffee`)
- `GET /matches` — List user's coffee matches
- `GET /matches/{match_id}` — Fetch match details
- `POST /matches/{match_id}/response` — Accept or decline a match
- `POST /matches/{match_id}/feedback` — Submit post-break rating, comments, and meet-again preference

### Management Announcements (`/api/management/announcements`)
- `GET /`, `POST /`, `GET /{announcement_id}`, `POST /{announcement_id}/likes`, `DELETE /{announcement_id}`

### Notifications (`/api/notifications`)
- `GET /`, `POST /`, `PATCH /{notification_id}/read`, `POST /mark-all-read`, `DELETE /clear-read`, `DELETE /{notification_id}`

### Organization (`/api/org`)
- `GET /companies` — List companies (**JI Holdings**, **JI Tech**, **JI Tour**, **JI Aid**)
- `GET /directory` — Searchable employee directory

### Media Upload (`/api/upload`)
- `POST /` — Multipart file upload returning a public S3 or `/uploads/...` URL.

### Indexed Contact Discovery & Phonebook Sync Sequence

```mermaid
sequenceDiagram
    participant Mobile as Mobile Client (5-min Cache)
    participant API as /api/contacts
    participant DB as PostgreSQL (phone_digits & pg_trgm)

    Mobile->>API: POST /api/contacts/match-phones (device phone numbers)
    API->>API: Normalize digits & extract last 9 digits
    API->>DB: SELECT users WHERE phone_digits IN (...) OR phone_last9 IN (...)
    DB-->>API: Matched MiniChat accounts (O(1) B-Tree lookup)
    API->>DB: Auto-insert missing Contact rows & update people_connected_count
    API-->>Mobile: { matches, contacts_count }

    Mobile->>API: GET /api/contacts/discover?q=@g.asare (Read Replica)
    API->>DB: GIN pg_trgm search on username/full_name + indexed phone_digits
    DB-->>API: Matching PublicProfileOut list
    API-->>Mobile: 200 OK (7-12 ms)
```
