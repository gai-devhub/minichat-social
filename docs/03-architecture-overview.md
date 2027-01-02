# 3. Architecture Overview

**MiniChat Social** is a multi-platform, real-time consumer messaging and social media suite structured as a monorepo containing a Python FastAPI backend, a React 19 + Vite 8 + **Tauri v2** web/desktop client, and a React Native 0.86 + Expo SDK 57 mobile client.

---

## 3.1 Repository Layout

```text
minichat-social/
├── .github/
│   └── workflows/
│       └── desktop-release.yml   # Tag-triggered macOS & Windows desktop CI/CD
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI app, lifespan, 3 locked background workers, WebSocket hub
│   │   ├── db/                   # Three-tier SQLAlchemy 2.0 package (engines.py, bases.py, sessions.py)
│   │   ├── models/               # 36 ORM models split into core_models.py, user_models.py, analytics_models.py
│   │   ├── cache.py              # Redis caching, presence, distributed locks & rate-limit counters (in-memory fallback)
│   │   ├── rate_limit.py         # HTTP RateLimitMiddleware for auth, upload & API routes
│   │   ├── security.py           # XSS sanitizer, anti-phishing URL guard & OWASP SecurityMiddleware
│   │   ├── schemas.py            # Pydantic v2 request/response schemas
│   │   ├── auth.py               # JWT & bcrypt password hashing helpers
│   │   ├── crypto.py             # AES-256-GCM encryption + EncryptedText TypeDecorator
│   │   ├── storage.py            # S3/R2/MinIO presigned URLs + local uploads fallback & auto-delete hooks
│   │   ├── ws_manager.py         # Connected WebSocket registry, multi-device tracking & Redis Pub/Sub fan-out
│   │   └── routers/              # 9 modular API routers (auth, contacts, chats, notifications, status, reels, upload, ai, link_preview)
│   ├── mails/                    # SMTP mailer & Jinja2 HTML/TXT templates (OTP, welcome, reset, login link)
│   ├── sql/                      # Three-tier PostgreSQL init SQL (00_init_core.sql, 01_init_users.sql, 02_init_analytics.sql)
│   ├── init_db.py                # Three-tier schema reset, extensions & baseline setup
│   ├── scripts/
│   │   ├── migrate_to_three_tier_db.py  # Idempotent migration from single DB into the 3 tiers
│   │   └── migrate_encrypt_messages.py  # One-time migration to encrypt legacy plaintext rows
│   └── requirements.txt
├── web/
│   ├── src-tauri/                # Tauri v2 Rust desktop shell (macOS .app/.dmg & Windows)
│   ├── src/
│   │   ├── AppRoot.tsx           # Root router & authenticated shell
│   │   ├── pages/                # 7 pages (Chat, Story, ManageStories, Profile, PublicProfile, Settings, VerifyLink)
│   │   ├── components/           # Modular UI components (auth, chat, common, profile, settings, status)
│   │   ├── services/             # 12 typed HTTP, WebSocket & media preload services
│   │   └── lib/                  # Contexts (Auth, Theme, Call, SocialStore), i18n, router, audio, occasions
│   └── package.json              # Vite 8, React 19, TypeScript 6, Tauri v2
├── mobile/
│   ├── app/                      # Expo Router screens: (tabs)/, account/, auth/, chat/, settings/, reels, calls, ai-chat
│   ├── components/               # Native & shared UI components (chat/, common/, stories/, call/, legal/)
│   ├── context/                  # Auth, Chat, Call, Passcode, Theme providers
│   ├── services/                 # API URL, mediaPreload, upload, offlineMessaging, dataSettings, tones
│   └── package.json              # Expo ~57.0.31, React Native 0.86.3, expo-alternate-app-icons
└── docs/                         # System & codebase documentation
```

---

## 3.2 High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients
        M["Mobile App (Expo SDK 57 / RN 0.86)"]
        W["Web App (React 19 + Vite 8)"]
        D["Desktop App (Tauri v2 macOS / Windows)"]
    end

    subgraph Backend["Backend (FastAPI + Uvicorn)"]
        API["9 REST Routers (/api/*)"]
        WS["WebSocket Hub (/ws/*, max 3 devices/user)"]
        BG["3 Asyncio Background Workers"]
        SEC["Auth (JWT/bcrypt) & Crypto (AES-256-GCM)"]
    end

    subgraph Data["Data & External Services"]
        PG[("PostgreSQL 14+")]
        REDIS[("Optional Redis Pub/Sub")]
        S3["S3 / R2 / MinIO or local uploads/"]
        SMTP["SMTP Server (Gmail / Custom)"]
        LLM["AI Provider (Groq / OpenAI / Claude)"]
    end

    M -->|HTTPS + WSS| API
    M -->|WSS| WS
    W -->|HTTPS + WSS| API
    W -->|WSS| WS
    D -->|HTTPS + WSS (127.0.0.1:8000 / API)| API
    D -->|WSS| WS

    API --> SEC
    API --> PG
    API --> S3
    API --> SMTP
    API --> LLM
    WS --> PG
    WS --> REDIS
    BG --> PG
    BG --> S3
```

---

## 3.3 Architectural Patterns

### 1. Unified REST + Multi-Device WebSocket Backend
- **REST (`/api/*`)** handles auth/OTP, contacts, CRUD, file uploads, presigned S3 media redirects (`/api/upload/media/{key}`), link previews, AI chat, and settings.
- **WebSocket (`/ws/chat/{user_id}`, `/ws/signaling/{user_id}`, `/ws/{user_id}`)** handles low-latency push events: `new_message`, `message_updated`, `message_reactions_updated`, `messages_read`, `typing`, `presence_update` (with `availability_status`), `status_*`, and WebRTC call signaling.
- **Multi-Device Concurrent Sessions**: Up to **3 concurrent WebSocket connections** per user (`MAX_ACTIVE_SESSIONS = 3`, tracking `mobile`, `web`, `desktop`). A 4th connection is rejected with `session_limit_reached` and close code `4003`.

### 2. Transparent Encryption at Rest
- `backend/app/crypto.py` implements `EncryptedText` (`TypeDecorator`) and `encrypt_snapshot` / `decrypt_snapshot` using `AESGCM` (AES-256-GCM, 96-bit random nonces, `aes-gcm:v1:` prefix).
- Keys come from `AES_ENCRYPTION_KEY` (64-char hex) or are derived from `SECRET_KEY` via HKDF-SHA256.

### 3. Hybrid Media Storage & Automatic S3 Cleanup
- `backend/app/storage.py` uploads media to S3 / R2 / MinIO via `boto3` when configured, falling back to `backend/uploads/` served at `/uploads`.
- Private S3 media is served via `GET /api/upload/media/{key}` returning a short-lived `302 Found` presigned URL; mobile caches local `file://` copies (`mediaPreload.ts`) for smooth image/video playback.
- SQLAlchemy `after_delete` listeners in `storage.py` automatically purge S3/local files when messages, status stories, users, or conversations are deleted.

### 4. Background Lifecycle Workers

```mermaid
flowchart LR
    Lifespan["FastAPI Lifespan Startup"] --> L1["cleanup_inactive_accounts_loop (Every 6h)"]
    Lifespan --> L2["cleanup_expired_messages_loop (Every 60s)"]
    Lifespan --> L3["cleanup_expired_statuses_loop (Every 30s)"]

    L1 --> PG[("PostgreSQL")]
    L2 --> PG
    L2 --> S3["Storage delete_file() (30m ephemeral S3 purge + disappearing msgs)"]
    L3 --> PG
    L3 --> S3
```

Started in FastAPI's `lifespan` context manager (`backend/app/main.py`):
1. `cleanup_inactive_accounts_loop` — every 6 hours, deletes accounts exceeding their `delete_account_away_for` threshold.
2. `cleanup_expired_messages_loop` — every 60 seconds:
   - For exhausted **View Once / View Twice** (`[[view:1]]` / `[[view:2]]`) messages past `expires_at` (30 minutes after viewed): deletes **only the S3 media file**, sets `media_url = NULL` and `expires_at = NULL`, and broadcasts `message_updated` so the `"Opened"` / `"Viewed"` stub remains in chat.
   - For regular **disappearing messages** (24h / 7d): deletes the message row (triggering S3 file cleanup) and broadcasts `is_deleted: true`.
3. `cleanup_expired_statuses_loop` — every 30 seconds, removes expired status stories and purges their S3/local media.
