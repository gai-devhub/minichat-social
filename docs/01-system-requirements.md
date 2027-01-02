# 1. System Requirements

This document defines the functional, non-functional, software, and environment requirements for **MiniChat** (Consumer Social Messaging, Groups, Channels, Stories & Reels Platform).

---

## 1.0 System Context & Boundary Diagram

```mermaid
flowchart LR
    subgraph Actors["Client Actors"]
        USR["Standard User"]
        ADM["Group / Channel Admin"]
        CRE["Story / Reel Creator"]
    end

    subgraph Clients["MiniChat Client Applications"]
        MOB["Mobile App (Expo SDK 57 / React Native 0.86)"]
        WEB["Web App (React 19 + Vite 8)"]
        DESK["Desktop App (Tauri v2 macOS / Windows)"]
    end

    subgraph Core["MiniChat Platform Boundary"]
        API["FastAPI REST API (/api/*)"]
        WS["Async WebSocket Hub (/ws/*, up to 3 devices/user)"]
        BG["3 Background Lifecycle Workers"]
    end

    subgraph External["External & Infrastructure Systems"]
        PG[("PostgreSQL 14+")]
        REDIS[("Optional Redis Pub/Sub & Cache")]
        S3["S3 / R2 / MinIO Object Storage"]
        SMTP["SMTP Email Gateway"]
        AI["AI LLM Provider (Groq / OpenAI / Claude)"]
        TURN["WebRTC STUN / TURN Relay"]
    end

    USR --> MOB
    USR --> WEB
    ADM --> DESK
    CRE --> MOB

    MOB -->|HTTPS / WSS| API
    MOB -->|WSS| WS
    WEB -->|HTTPS / WSS| API
    WEB -->|WSS| WS
    DESK -->|HTTPS / WSS| API
    DESK -->|WSS| WS

    API --> PG
    API --> REDIS
    API --> S3
    API --> SMTP
    API --> AI
    WS --> REDIS
    WS --> PG
    BG --> PG
    BG --> S3
    MOB -.->|Media Stream| TURN
    WEB -.->|Media Stream| TURN
```

---

## 1.1 Software & Runtime Prerequisites

| Component | Requirement | Notes |
| --- | --- | --- |
| **Python** | 3.10+ (tested on 3.10–3.14) | Backend FastAPI runtime |
| **PostgreSQL** | 14+ (port `5432` default) | Three-tier databases: `minichat_core_db`, `minichat_users_db`, `minichat_analytics_db` |
| **Redis** *(optional)* | 7+ (port `6379` default) | Multi-node WebSocket Pub/Sub, distributed caching, locks & rate limiting (falls back to in-memory locally) |
| **Node.js** | v18+ (CI uses Node 22) | Required for `web/` and `mobile/` |
| **npm** | v9+ | Package management |
| **Rust / Cargo + Tauri CLI** | `@tauri-apps/api ^2.13.0`, `@tauri-apps/cli ^2.13.1` | Native macOS/Windows desktop app in `web/src-tauri/` |
| **Expo / React Native** | Expo SDK `~57.0.31`, React Native `0.86.3` | Mobile client in `mobile/` |
| **Git** | Any modern version | Source control and release tagging (`v*`) |

### Backend Python Dependencies (`backend/requirements.txt`)
- `fastapi`, `uvicorn`, `websockets` — ASGI web framework, server, and WebSocket transport
- `sqlalchemy`, `psycopg2-binary` — ORM and PostgreSQL driver
- `pydantic`, `pydantic-settings`, `email-validator` — Request/response validation and settings
- `passlib[bcrypt]`, `python-jose[cryptography]`, `cryptography>=41.0.0` — Password hashing, JWT signing, and AES-256-GCM encryption
- `python-multipart` — Multipart file uploads
- `python-dotenv`, `Jinja2` — `.env` loading and HTML/text email templating
- `boto3` — S3-compatible object storage client (AWS S3, Cloudflare R2, MinIO, Wasabi)
- `redis>=5.0.0` — Redis client for WebSocket Pub/Sub, distributed caching, locks, and HTTP rate limiting

---

## 1.2 Functional Requirements

### Functional Capability & Actor Map

```mermaid
flowchart TD
    subgraph Personas["User Roles"]
        U["Standard User"]
        A["Group / Channel Admin"]
        C["Creator"]
        SYS["Background Workers"]
    end

    subgraph FR["Functional Requirements Domains"]
        FR1["FR-1: OTP / Password / QR Auth, Profile Setup & 2FA"]
        FR2["FR-2: Real-Time DMs, Groups, Channels, Saved & Offline Texts"]
        FR3["FR-3: View Once / View Twice Protected Media"]
        FR4["FR-4: WebRTC Voice & Video Calls"]
        FR5["FR-5: 24h Status Stories, 24h Notes & Vertical Reels"]
        FR6["FR-6: Contacts, Phonebook Sync & Availability Status"]
        FR7["FR-7: AI Assistant & Rich Link Previews"]
        FR8["FR-8: Encrypted Backups, Data Export & Account Lifecycle"]
    end

    U --> FR1
    U --> FR2
    U --> FR3
    U --> FR4
    U --> FR6
    U --> FR7
    U --> FR8
    A --> FR2
    C --> FR5
    SYS --> FR3
    SYS --> FR5
    SYS --> FR8
```

### FR-1: Identity, Authentication & Multi-Device Sessions
- **Passwordless OTP & Registration**: 6-digit email or phone OTP (`AuthOtpChallenge`, `/api/auth/otp/request` & `/verify`) plus email registration (`PendingEmailRegistration`). New-account OTP emails use a generic `"Verify your email!"` greeting; the Welcome email (`account_created`) fires once the user completes Profile Setup (`PUT /api/auth/me`) with their real name and chosen `@username`.
- **Login & QR Device Linking**: Password login (`POST /api/auth/login`), magic login-link codes (`/api/auth/login/link/request` & `/verify`), and QR code desktop linking (`POST /api/auth/qr/session`, `/approve`).
- **Two-Step Verification & App Lock**: Optional 2FA PIN (`two_step_verification`, `two_step_pin_hash`), recovery email, passkeys/security keys (`UserSecurityKey`), and local mobile biometric/PIN lock (`expo-local-authentication`).
- **Multi-Device Sessions**: Up to **3 concurrent active WebSocket sessions** (`MAX_ACTIVE_SESSIONS = 3`) across mobile, web, and desktop, tracked via `ActiveSession` with individual or bulk revocation.

### FR-2: Real-Time Messaging, Groups, Channels & Offline Texts
- **Conversation Types**: Direct messages (`direct`), multi-user groups (`group`), broadcast channels (`channel`), and private self-chat (`saved` / "Me").
- **Rich Message Payloads**: Text, images, videos, documents, voice notes (`audio_waveform`, `audio_duration`), GIFs, polls (`poll_data`), shared locations (`location_data`), link previews with favicons (`/api/link-preview`), and quoted reply snapshots (`ReplyPreviewBar`).
- **Message Actions**: Edit (`is_edited`), full-width top pinned messages (`PinnedMessageBar` with jump/cycle/unpin), emoji reactions (`MessageReaction`), soft delete (`is_deleted`), hide-for-self (`MessageHiddenForUser`), customizable tick styles, read receipts, and disappearing message timers (`disappearing_seconds` / `expires_at`).
- **Offline Emergency Texts (Mobile)**: Up to 250 offline texts/month (`UserOfflineQuota`) on mobile with a draggable, position-persistent floating side badge (`OfflineModeFloatingBadge`). Web receives offline messages normally (sending disabled on web).

### FR-3: View Once / View Twice Protected Media
- Messages tagged with `[[view:1]]` or `[[view:2]]` track recipient opens via `Message.ephemeral_views_used` (`POST /api/chats/{id}/messages/{msg_id}/open-ephemeral`).
- Sender sees `"Opened"` and recipient sees `"Viewed"` only when views are actually consumed (decoupled from chat read receipts).
- Ephemeral items are excluded from **Shared Media** (`GET /api/chats/{id}/shared-media` and mobile local fallback).
- **30-Minute S3 Media Auto-Purge**: Once `ephemeral_views_used >= max_views`, the backend schedules `expires_at = now + 30 minutes`. When elapsed, `cleanup_expired_messages_loop` deletes the file from S3 (`storage.delete_file`) and clears `media_url = NULL` while preserving the `"Opened"` / `"Viewed"` message bubble in chat.

### FR-4: Voice & Video Calling
- **Signaling**: Real-time WebRTC signaling (`call_offer`, `call_answer`, `ice_candidate`, `call_end`, `call_decline`) over WebSockets (`/ws/signaling/{user_id}` / `/ws/chat/{user_id}`).
- **Call Logging**: Persistent `CallSession` records and call-log messages for 1:1 and multi-party (3+) calls.

### FR-5: Status Stories, 24h Notes & Vertical Reels
- **Status Stories**: Ephemeral text, photo, video, and voice stories (`StatusStory`) with configurable lifetimes (1h–24h), views (`StatusView`), likes (`StatusLike`), comments (`StatusComment`), and privacy settings (`UserStatusSetting`).
- **24-Hour Notes**: Short status notes (`UserNote`, max 120 chars) displayed above Stories.
- **Reels**: Dedicated vertical short-form video feed (`/api/reels`, `Reel`, `ReelLike`, `ReelComment`, `ReelRepost`, `ReelSave`) with topic tagging and interest-based discovery (`UserInterestProfile`, `UserEngagementEvent`).

### FR-6: Contacts, Discovery & Availability Status
- **Contacts & Phonebook Sync**: Indexed `@username`/name discovery (`GET /api/contacts/discover`) and device phonebook matching (`POST /api/contacts/match-phones`), favorites, and user blocking (`BlockedUser`).
- **Availability Status**: `Show Active`, `Do Not Disturb`, `Away`, `Busy`, and `Appear Offline`. `Appear Offline` is enforced across REST, WebSocket connect/reconnect, and peer presence snapshots; `Do Not Disturb` suppresses both push notifications and in-app/desktop sounds.

### FR-7: AI Assistant & Link Previews
- **AI Chat**: Persisted per-user AI conversations (`AiConversation`, `/api/ai`).
- **Link Previews**: Server-side metadata + favicon extraction (`GET /api/link-preview?url=...`).

### FR-8: Notifications, Encrypted Backups & Data Controls
- **Notifications**: Persisted encrypted notifications (`Notification`) with read/unread tracking.
- **Cloud Chat Backups**: User-configured encrypted cloud backup metadata (`UserBackupSetting`).
- **Data & Storage Controls**: Auto-download rules, low-data mode, media quality (`UserDataSetting`), JSON data export (`POST /api/auth/data/export`), immediate account deletion (`DELETE /api/auth/account`), and inactivity auto-purge (`delete_account_away_for`).

---

## 1.3 Non-Functional Requirements

| Category | Requirement | Implementation in Codebase |
| --- | --- | --- |
| **Confidentiality at Rest** | Message text, reply snapshots, and notifications encrypted at rest | AES-256-GCM (`backend/app/crypto.py`, `EncryptedText` SQLAlchemy `TypeDecorator`) |
| **Authentication Security** | Stateless signed tokens & salted password hashes | `python-jose` HS256 JWT (`ACCESS_TOKEN_EXPIRE_MINUTES=43200`) + `passlib[bcrypt]` |
| **Desktop Security** | Native Rust/WebView isolation with explicit capability permissions | Tauri v2 (`web/src-tauri/tauri.conf.json`, `capabilities/default.json`) |
| **Real-Time Latency** | Sub-second message, typing, presence, and call signaling delivery | Persistent async WebSocket hub (`ws_manager.py`) + optional sharded Redis Pub/Sub |
| **Storage Resilience** | Cloud object storage with presigned media redirects & local fallback | S3/R2/MinIO via `boto3` (`/api/upload/media/...` 302 redirects), falling back to `backend/uploads/` |
| **Automated Housekeeping** | Continuous cleanup of expired stories, disappearing messages, ephemeral S3 media, and inactive accounts | 3 asyncio background loops in `backend/app/main.py` lifespan |

---

## 1.4 Environment Configuration (`backend/.env.example`)

| Variable | Purpose | Default / Example |
| --- | --- | --- |
| `DATABASE_CORE_URL` | Tier 1 Core Master DB URI (messaging, stories, reels, notifications) | `postgresql://postgres:password@localhost:5432/minichat_core_db` |
| `DATABASE_CORE_READ_URL` | Optional PostgreSQL read replica URI for Core reads | Empty = uses `DATABASE_CORE_URL` |
| `DATABASE_USERS_URL` | Tier 2 App / Users DB URI (users, auth, sessions, contacts, settings) | `postgresql://postgres:password@localhost:5432/minichat_users_db` |
| `DATABASE_ANALYTICS_URL` | Tier 3 Analytics / Logs DB URI (engagement events, interest profiles, story views, calls) | `postgresql://postgres:password@localhost:5432/minichat_analytics_db` |
| `DATABASE_URL` | Optional legacy single-DB fallback URI | Used only if a tier URL above is blank |
| `REDIS_URL` | Optional Redis URL for multi-node WS Pub/Sub, caching, distributed locks & rate limiting | Empty = single-node in-memory fallback |
| `REDIS_WS_CHANNEL` / `REDIS_CACHE_PREFIX` | Redis channel & key prefix | `minichat:ws:fanout` / `minichat:v1:` |
| `RATE_LIMIT_ENABLED`, `RATE_LIMIT_AUTH_PER_MIN`, `RATE_LIMIT_UPLOAD_PER_MIN`, `RATE_LIMIT_API_PER_MIN` | HTTP rate-limiting middleware controls | `true`, `30`, `60`, `300` |
| `SERVER_BASE_URL` | Public base URL for local upload links | `http://127.0.0.1:8000` |
| `SECRET_KEY` | JWT signing secret (also HKDF fallback for AES) | *Required in production* |
| `ALGORITHM` | JWT signing algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime in minutes | `43200` (30 days) |
| `AES_ENCRYPTION_KEY` | 64-char hex (256-bit) key for AES-256-GCM | *Recommended in production* |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_S3_ENDPOINT` | Optional S3 / R2 / MinIO object storage | Empty = local `backend/uploads/` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`, `SMTP_USE_SSL`, `SMTP_USE_TLS` | Optional SMTP server for OTP, welcome, reset, and login-link emails | `smtp.gmail.com:465` (SSL) |
| `GROQ_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Optional AI provider key for `/api/ai` | Optional |
