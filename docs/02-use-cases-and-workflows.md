# 2. Use Cases & Core Workflows

This document describes the primary user personas, business use cases, and end-to-end operational workflows supported by **Mini Chat**.

---

## 2.1 User Personas

1. **Organization Employee**: Uses desktop (Web/Electron) and mobile (iOS/Android) clients for daily 1:1 and team messaging, voice/video calls, status stories, and weekly coffee breaks.
2. **Department / Team Lead**: Coordinates meetings via the shared Agenda, manages team chat membership/policies, and tracks team presence.
3. **Executive / Management**: Publishes organization-wide or company-specific `ManagementAnnouncement` posts with file attachments and monitors view/like engagement.
4. **New Hire / Onboarding User**: Registers with company email verification, selects an operating company (**JI Tech**, **JI Tour**, **JI Aid** under **JI Holdings**) and department, sets up an avatar, and links desktop/mobile devices via QR code.

---

## 2.2 Core Use Cases

### UC-1: Account Onboarding & Multi-Device Linking
- **Trigger**: New user opens the web, Electron, or mobile app.
- **Flow**:
  1. User requests a 6-digit email verification code (`POST /api/auth/register/request-code`).
  2. Backend stores a `PendingEmailRegistration` record and dispatches an email via `backend/mails/mailer.py` (when SMTP is configured).
  3. User submits the code, password, full name, username, company, and department (`POST /api/auth/register/verify-code`).
  4. User receives a JWT access token and can optionally enable 2-step verification PIN (`/api/auth/two-step/setup`).
  5. To sign in on desktop without typing a password, the user displays a QR session on desktop (`POST /api/auth/qr/session`), scans it on mobile (`mobile/app/settings/scan-qr.tsx`), and approves it (`POST /api/auth/qr/approve`), which issues a token to the polling desktop client.

### UC-2: Real-Time Direct & Team Messaging
- **Trigger**: User sends a message in a 1:1 or group conversation.
- **Flow**:
  1. Client opens a WebSocket connection to `/ws/chat/{user_id}` (or `/ws/{user_id}`).
  2. As the user types, `typing_start` / `typing_stop` events are relayed to conversation members.
  3. User sends a message via `POST /api/chats/{conversation_id}/messages` or WebSocket `chat_message`.
  4. Backend checks for `BlockedUser` relationships; if blocked, it rejects or marks the message `blocked`.
  5. Otherwise, `Message.text` and `reply_snapshot.text` are encrypted with AES-256-GCM (`crypto.py`), persisted to PostgreSQL, and broadcast as `new_message` to all online members.
  6. If the conversation has `disappearing_seconds > 0`, `expires_at` is set and the background loop deletes expired messages every 60 seconds.

### UC-3: Voice & Video Calling
- **Trigger**: User initiates an audio or video call from a chat.
- **Flow**:
  1. Caller creates a `CallSession` (`POST /api/chats/calls`) and sends `call_offer` / `incoming_call` over `/ws/signaling/{user_id}`.
  2. Backend checks block status and tracks the active call in `active_calls` (`main.py`).
  3. Callee receives the incoming call modal and responds with `call_answer` / `call_accepted` or `call_decline`.
  4. ICE candidates (`ice_candidate`) are forwarded between peers to establish WebRTC media streams.
  5. On hangup (`call_end` / `call_ended`), `CallSession` is updated (`PUT /api/chats/calls/{call_id}`), and a `call_log` message is posted into the chat timeline. In 3+ member calls, leaving emits `call_participant_left` to remaining participants.

### UC-4: Ephemeral Status Stories
- **Trigger**: User shares a 24-hour status update.
- **Flow**:
  1. User opens the Status composer (`web/src/pages/StoryPage.tsx` or `mobile/components/status/CreateStatusModal.tsx`) and chooses text (with custom Google Font and background palette), photo, video, or voice audio.
  2. Media files are uploaded via `POST /api/upload` (stored in S3 or `backend/uploads/`).
  3. Story is created via `POST /api/status`.
  4. Contacts view (`POST /api/status/{id}/view`), like (`POST /api/status/{id}/like`), or comment (`POST /api/status/{id}/comment`).
  5. Background worker `cleanup_expired_statuses_loop` runs every 30 seconds to delete expired stories and their managed media files.

### UC-5: Weekly Automated Coffee Matching
- **Trigger**: Weekly scheduler fires every **Wednesday at 9:00 AM `Africa/Accra`**.
- **Flow**:
  1. Eligible users (opted in via `coffee_matching_gender` in their profile) are grouped within their organization into mixed male/female pairs or same-category trios (`backend/app/coffee_matching.py`), avoiding repeat matches where possible.
  2. A `CoffeeMatchRun`, `CoffeeMatchGroup`, `CoffeeMatchParticipant`, and a temporary group `Conversation` are created for a 4-hour break window.
  3. Participants receive in-app notifications and optional SMTP invitation emails.
  4. Users accept/decline (`POST /api/coffee/matches/{match_id}/response`), chat/meet during the break, and submit ratings, comments, and meet-again preferences (`POST /api/coffee/matches/{match_id}/feedback`).

### UC-6: Calendar Agenda & Management Announcements
- **Agenda**: Users create meetings (`POST /api/agenda`) with title, time, category color, participants, and meeting link, optionally bound to a `conversation_id`.
- **Management Announcements**: Authorized/management users publish announcements (`POST /api/management/announcements`) with optional file attachments. Employees view and like announcements; expired announcements are cleaned up every 60 seconds.

### UC-7: Privacy, Data Export & Account Lifecycle
- **Data Export**: Users can export their account data (`POST /api/auth/data/export`).
- **Auto-Deletion**: Users configure `delete_account_away_for` (`1 month`, `6 months`, or `1 year`). Every 6 hours, `cleanup_inactive_accounts_loop` removes accounts whose `last_seen_at` exceeds their configured threshold.
