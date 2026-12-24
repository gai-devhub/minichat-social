# 5. Backend API Reference

The backend is built with **FastAPI** (`backend/app/main.py`) and exposes interactive OpenAPI docs at `/docs` (Swagger UI) and `/redoc` (ReDoc), plus a health check at `GET /health` and root greeting at `GET /`.

---

## 5.1 Router Modules (`backend/app/routers/`)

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
