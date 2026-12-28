# 2. Use Cases & Core Workflows

This document describes the primary user personas and end-to-end operational workflows in **MiniChat Social**.

---

## 2.1 User Personas

```mermaid
flowchart LR
    subgraph Actors["Actors"]
        New["New User"]
        Usr["MiniChat Member"]
        Adm["Group / Channel Admin"]
        Cre["Story & Reel Creator"]
        Bg["Background Workers"]
    end

    subgraph UseCases["MiniChat System Boundary"]
        UC1(("UC-1: OTP Signup, Profile Setup & QR Link"))
        UC2(("UC-2: Real-Time DMs, Groups & Channels"))
        UC3(("UC-3: View Once / Twice Media & 30m S3 Purge"))
        UC4(("UC-4: Voice & Video Calls"))
        UC5(("UC-5: Stories, 24h Notes & Vertical Reels"))
        UC6(("UC-6: Offline Emergency Texts (Mobile)"))
        UC7(("UC-7: Availability, Backups & Data Controls"))
    end

    New --> UC1
    Usr --> UC1
    Usr --> UC2
    Usr --> UC3
    Usr --> UC4
    Usr --> UC6
    Usr --> UC7
    Adm --> UC2
    Cre --> UC5
    Bg --> UC3
    Bg --> UC5
    Bg --> UC7
```

1. **New User**: Signs up with email or phone 6-digit OTP, completes Profile Setup (full name, `@username`, avatar, bio, location), receives the personalized Welcome email, and optionally links desktop via QR code.
2. **MiniChat Member**: Uses mobile (iOS/Android), web, and macOS/Windows desktop (Tauri v2) for real-time 1:1/group chats, View Once/Twice protected media, voice/video calls, AI chat, and availability status management.
3. **Group / Channel Admin**: Creates public or private groups and broadcast channels, manages member roles/policies, and shares invite links.
4. **Story & Reel Creator**: Posts 1h–24h Status Stories, 24h Notes, and vertical Reels with topics and engagement tracking.

---

## 2.2 Core Use Cases

### UC-1: OTP Onboarding, Profile Setup & Multi-Device QR Linking
- **Flow**:
  1. User enters email or phone and requests a 6-digit OTP (`POST /api/auth/otp/request`). For new accounts, the email greets generically (`"Verify your email!"`) without exposing the raw email prefix.
  2. User verifies the code (`POST /api/auth/otp/verify`). For a new account, the backend creates a placeholder record (`full_name="MiniChat User"`) and issues a JWT — **without** sending the Welcome email yet.
  3. User completes **Profile Setup** (`PUT /api/auth/me`) with their real `full_name` and chosen `@username`. When `full_name` transitions from `"MiniChat User"` to a real name, the backend queues the **Welcome email** (`account_created`) greeting them by their real name and `@username`.
  4. To link Desktop/Web without a password, desktop displays a QR session (`POST /api/auth/qr/session`), mobile scans and approves it (`POST /api/auth/qr/approve`), and desktop receives its JWT (up to 3 concurrent devices per account).

```mermaid
sequenceDiagram
    participant User as New User (Mobile / Web)
    participant API as FastAPI Auth Service
    participant DB as PostgreSQL
    participant Mail as SMTP Mailer

    User->>API: POST /api/auth/otp/request (email)
    API->>DB: Save AuthOtpChallenge (hashed 6-digit code)
    API->>Mail: Send "Verify your email!" (generic greeting)
    API-->>User: 200 OK

    User->>API: POST /api/auth/otp/verify (code)
    API->>DB: Create placeholder UserAccount (full_name="MiniChat User")
    API-->>User: JWT + is_new_user=true (No Welcome email yet)

    User->>API: PUT /api/auth/me (full_name="Gilbert Asare", username="g.asare")
    API->>DB: Update UserAccount
    API->>Mail: Queue Welcome Email ("Welcome to MiniChat, Gilbert Asare!", "@g.asare")
    API-->>User: 200 OK (Profile complete)
```

### UC-2: Real-Time Direct, Group & Channel Messaging
- **Flow**:
  1. Client connects to `/ws/chat/{user_id}?device=mobile|web|desktop` (max 3 concurrent devices; 4th receives close code `4003`).
  2. Typing indicators (`typing_start` / `typing_stop`) relay to non-blocked members.
  3. Messages sent via `POST /api/chats/{id}/messages` or WebSocket `chat_message` are checked against `BlockedUser`, encrypted at rest with AES-256-GCM (`crypto.py`), persisted, and broadcast as `new_message`.
  4. Users can reply (`ReplyPreviewBar`), pin messages to the full-width top `PinnedMessageBar` (with tap-to-jump and unpin), react with emojis, edit, forward, vote in polls, or set disappearing timers (`disappearing_seconds`).

### UC-3: View Once / View Twice Protected Media & 30-Minute S3 Purge
- **Flow**:
  1. Sender attaches a photo, video, or document with View Once (`[[view:1]]`) or View Twice (`[[view:2]]`).
  2. The message is automatically **excluded from Shared Media** (`GET /api/chats/{id}/shared-media` and mobile local fallback).
  3. Opening the chat does **not** mark the media as opened. Only when the recipient taps the protected pill does the client call `POST /api/chats/{id}/messages/{msg_id}/open-ephemeral`.
  4. Backend increments `ephemeral_views_used` and broadcasts `message_updated` (sender pill flips to `Opened`; recipient pill flips to `Viewed` once exhausted).
  5. Once `ephemeral_views_used >= max_views`, backend sets `expires_at = now + 30 minutes`. After 30 minutes, `cleanup_expired_messages_loop` deletes **only the S3 media file** (`storage.delete_file`) and clears `media_url = NULL`, keeping the `"Opened"` / `"Viewed"` bubble permanently in the chat history.

```mermaid
sequenceDiagram
    participant Sender
    participant API as FastAPI / Chats Router
    participant DB as PostgreSQL
    participant Worker as 60s Cleanup Worker
    participant S3 as AWS S3 / Storage
    participant Recip as Recipient

    Sender->>API: POST /api/chats/{id}/messages ([[view:1]] + media_url)
    API->>DB: Save Message (ephemeral_views_used=0, excluded from Shared Media)
    API-->>Recip: Deliver View Once pill

    Recip->>API: POST /api/chats/{id}/messages/{msg_id}/open-ephemeral
    API->>DB: ephemeral_views_used=1, expires_at = now + 30m
    API-->>Sender: message_updated -> "Opened"
    API-->>Recip: Protected viewer -> "Viewed"

    Note over Worker,S3: 30 minutes later
    Worker->>S3: storage.delete_file(media_url)
    Worker->>DB: Set media_url=NULL, expires_at=NULL (keep "Opened"/"Viewed" bubble)
```

### UC-4: Voice & Video Calling
- Caller creates a `CallSession` (`POST /api/chats/calls`) and exchanges `call_offer`, `call_answer`, `ice_candidate`, and `call_end` / `call_decline` over `/ws/signaling/{user_id}` or `/ws/chat/{user_id}`.
- On hangup, `CallSession` is finalized (`PUT /api/chats/calls/{call_id}`) and a `call_log` message is posted to the chat timeline. Multi-party (3+) departures emit `call_participant_left`.

### UC-5: Status Stories, 24h Notes & Vertical Reels
- **Stories**: Users create text, photo, video, or voice stories (`POST /api/status`) with configurable lifetimes (1h–24h). Contacts view, like, and comment; `cleanup_expired_statuses_loop` purges expired stories and their S3 media every 30 seconds.
- **24h Notes**: Short status notes (`POST /api/status/notes`, up to 120 chars) appear above Stories.
- **Reels**: Dedicated vertical video feed (`POST /api/reels`, `GET /api/reels`) with topics, likes, comments, reposts, and saves.

### UC-6: Offline Emergency Texts (Mobile)
- Mobile users can enable **Offline Mode** (250 texts/month via `UserOfflineQuota`, `/api/chats/offline-quota`, `/api/chats/offline-send`) to send emergency texts without coming online.
- A draggable, position-persistent icon-only `OfflineModeFloatingBadge` docks to the left or right edge on **Messages** and **Chat**; tapping it displays **Spent**, **Left**, a usage bar, and **Go Online**.
- Web receives offline messages sent from mobile normally, while offline sending is disabled on web.

### UC-7: Availability Status, Encrypted Backups & Data Lifecycle
- **Availability Status**: `Show Active`, `Do Not Disturb`, `Away`, `Busy`, and `Appear Offline` broadcast live via `presence_update`. `Appear Offline` suppresses online state across REST and WebSocket reconnects; `Do Not Disturb` silences push notifications, in-app tones, and desktop alerts.
- **Data Export & Auto-Deletion**: Users can export their archive (`POST /api/auth/data/export`), delete their account immediately (`DELETE /api/auth/account`), or configure `delete_account_away_for` (`1 month`, `6 months`, `1 year`) enforced every 6 hours by `cleanup_inactive_accounts_loop`.
