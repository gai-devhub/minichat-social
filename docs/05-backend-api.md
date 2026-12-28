# 5. Backend API Reference

The backend is built with **FastAPI** (`backend/app/main.py`) and exposes interactive OpenAPI docs at `/docs` (Swagger UI) and `/redoc` (ReDoc), plus a health check at `GET /health` and root greeting at `GET /`.

---

## 5.1 Router Modules (`backend/app/routers/`)

```mermaid
flowchart LR
    Client["Mobile / Web / Tauri Desktop Clients"] --> MW["FastAPI Middleware (CORS + GZip)"]
    MW --> R1["/api/auth (OTP, Login, Profile, 2FA, QR, Backup, Data)"]
    MW --> R2["/api/chats (DMs, Groups, Channels, Ephemeral, Offline, Calls)"]
    MW --> R3["/api/contacts (Contacts, Discover, Match Phones, Block)"]
    MW --> R4["/api/status (24h Stories, 24h Notes, Personalized Feed)"]
    MW --> R5["/api/reels (Vertical Reels, Likes, Comments, Saves)"]
    MW --> R6["/api/notifications (Alerts & Read State)"]
    MW --> R7["/api/upload (S3 / R2 / Local Media + Presigned Redirect)"]
    MW --> R8["/api/ai (AI Chat Assistant)"]
    MW --> R9["/api/link-preview (URL Metadata & Favicons)"]
```

| Router File | Prefix | Tag |
| --- | --- | --- |
| `auth.py` | `/api/auth` | Authentication |
| `contacts.py` | `/api/contacts` | Contacts & Social Graph |
| `chats.py` | `/api/chats` | Chats & Messaging |
| `notifications.py` | `/api/notifications` | Notifications |
| `status.py` | `/api/status` | Status Stories & Notes |
| `reels.py` | `/api/reels` | Reels |
| `upload.py` | `/api/upload` | Media Upload |
| `ai.py` | `/api/ai` | AI Assistant |
| `link_preview.py` | `/api/link-preview` | Link Previews |

---

## 5.2 Endpoint Inventory by Domain

### Authentication, OTP, Profile & Account (`/api/auth`)
- **OTP Auth**: `POST /otp/request` (generic `"Verify your email!"` greeting for new accounts), `POST /otp/verify` (creates placeholder account without premature welcome email)
- **Registration & Login**: `POST /register/request-code`, `POST /register/verify-code`, `POST /login`, `POST /login/link/request`, `POST /login/link/verify`
- **Password Reset**: `POST /forgot-password`, `POST /verify-reset-code`, `POST /reset-password`
- **Profile, Availability & Privacy**: `GET /me`, `PUT /me` (completes Profile Setup & queues Welcome email when `"MiniChat User"` transitions to real full name; broadcasts `presence_update` on `availability_status` change), `GET /privacy`, `PUT /privacy`, `GET /language`, `PUT /language`, `GET /users/{identifier}`, `GET /public/profile/{username}`
- **Two-Step Verification & Security Keys**: `GET /two-step`, `POST /two-step/setup`, `POST /two-step/change`, `POST /two-step/disable`, `POST /two-step/verify`, `/security-keys`
- **Sessions & QR Device Linking**: `GET /sessions`, `POST /sessions/sync`, `DELETE /sessions/{session_id}`, `DELETE /sessions`, `POST /qr/session`, `GET /qr/session/{session_id}`, `POST /qr/approve`, `POST /qr/regenerate`, `GET /qr/profile`, `GET /qr/devices`, `DELETE /qr/devices/{device_id}`
- **Cloud Backups**: `GET /backup/settings`, `PUT /backup/settings`, `POST /backup/run`, `POST /backup/restore`
- **Data & Account Lifecycle**: `GET /data-settings`, `PUT /data-settings`, `POST /data/export`, `POST /data/clear-cache`, `POST /data/clear-chat-media/{conversation_id}`, `DELETE /account`
- **Email Template Inspection**: `GET /email-templates`, `GET /email-preview`

### Chats, Messages, Ephemeral Media, Offline Quota & Calls (`/api/chats`)
- **Conversations, Groups & Channels**: `GET /`, `POST /`, `POST /groups`, `POST /channels`, `POST /saved`, `GET /discover?type=channel`, `POST /join/{invite_code}`, `POST /{conversation_id}/subscribe`, `POST /{conversation_id}/leave`, `DELETE /{conversation_id}`, `PATCH /{conversation_id}/settings`, `PATCH /{conversation_id}/member-state`, `PUT /{conversation_id}/policies`, `GET /search`
- **Messages**: `GET /{conversation_id}/messages`, `POST /{conversation_id}/messages`, `PATCH /{conversation_id}/messages/{message_id}`, `DELETE /{conversation_id}/messages/{message_id}`, `DELETE /{conversation_id}/messages`, `PATCH /{conversation_id}/messages/{message_id}/pin`, `PUT /{conversation_id}/messages/{message_id}/reaction`, `POST /{conversation_id}/messages/{message_id}/forward`, `POST /{conversation_id}/messages/{message_id}/poll-vote`, `POST /{conversation_id}/read`
- **View Once / View Twice & Shared Media**:
  - `POST /{conversation_id}/messages/{message_id}/open-ephemeral` — increments `ephemeral_views_used`, broadcasts `message_updated`, and schedules S3 media purge (`expires_at = now + 30m`) once all allowed views are consumed (keeping the `"Opened"` / `"Viewed"` stub in chat).
  - `GET /{conversation_id}/shared-media` — returns shared media, files, and links, explicitly **excluding** all `[[view:1]]` / `[[view:2]]` ephemeral items.
- **Offline Emergency Texts (Mobile)**: `GET /offline-quota`, `POST /offline-send` (250 texts/month).
- **Members & Blocking**: `POST /{conversation_id}/members`, `DELETE /{conversation_id}/members/{member_id}`, `POST /{conversation_id}/members/{member_id}/block`, `POST /{conversation_id}/block`, `DELETE /{conversation_id}/block`
- **Call Logs**: `GET /calls`, `POST /calls`, `PUT /calls/{call_id}`

### Contacts & Discovery (`/api/contacts`)
- `GET /`, `POST /`, `PATCH /{contact_id}`, `DELETE /{contact_id}` — Contact list & favorites
- `GET /discover?q=...` — Indexed `@username` / full-name / phone search
- `POST /match-phones` — Normalized device phonebook matching (`phone_digits` & `phone_last9`)
- `POST /block/{user_id}`, `DELETE /block/{user_id}` — User blocking

### Status Stories, Notes & Feed (`/api/status`)
- `GET /`, `POST /`, `PATCH /{status_id}`, `DELETE /{status_id}` — Active ephemeral status stories
- `POST /{status_id}/like`, `POST /{status_id}/comment`, `POST /{status_id}/view`
- `GET /notes`, `POST /notes`, `DELETE /notes` — 24-hour Notes
- `GET /feed?mode=for_you|following`, `GET /interests/me`, `PUT /interests/me` — Personalized feed (excludes `BlockedUser` entries)
- `GET /settings`, `PUT /settings` — Story lifetime & audience privacy settings

### Reels (`/api/reels`)
- `GET /`, `POST /`, `DELETE /{reel_id}` — Vertical short-form video feed & creation
- `POST /{reel_id}/like`, `GET /POST /{reel_id}/comments`, `POST /{reel_id}/repost`, `POST /{reel_id}/save`

### Notifications (`/api/notifications`)
- `GET /`, `POST /`, `PATCH /{notification_id}/read`, `POST /mark-all-read`, `DELETE /clear-read`, `DELETE /{notification_id}`

### Media Upload & Presigned Redirects (`/api/upload`)
- `POST /` — Multipart file upload to S3/R2/MinIO (or `backend/uploads/` fallback)
- `GET /media/{object_key:path}` — Issues a `302 Found` redirect to a short-lived presigned S3 URL (or local file)

### AI Assistant (`/api/ai`) & Link Previews (`/api/link-preview`)
- `GET /api/ai/messages`, `POST /api/ai/messages`, `DELETE /api/ai/messages`
- `GET /api/link-preview?url=...` — Fetches title, description, preview image, and site favicon
