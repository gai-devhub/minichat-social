# 3. Architecture Overview

**Mini Chat** is a multi-platform, real-time collaboration suite structured as a monorepo containing a Python FastAPI backend, a React + Vite + Electron desktop/web client, and a React Native + Expo mobile client.

---

## 3.1 Repository Layout

```text
mini-chat/
├── .github/
│   └── workflows/
│       └── desktop-release.yml   # Tag-triggered macOS DMG & Windows NSIS CI/CD
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI app, lifespan, background workers, WebSocket hub
│   │   ├── database.py           # SQLAlchemy engine & SessionLocal
│   │   ├── models.py             # 34 ORM models mapped to PostgreSQL
│   │   ├── schemas.py            # Pydantic request/response schemas
│   │   ├── auth.py               # JWT & password hashing helpers
│   │   ├── crypto.py             # AES-256-GCM encryption + EncryptedText TypeDecorator
│   │   ├── storage.py            # S3/R2/MinIO + local uploads storage abstraction
│   │   ├── ws_manager.py         # Connected WebSocket registry & broadcast helpers
│   │   ├── coffee_matching.py    # Weekly coffee-break pairing algorithm
│   │   └── routers/              # 9 modular API routers
│   ├── mails/                    # SMTP mailer & Jinja2 HTML/TXT templates
│   ├── 001_chat.sql              # Reference SQL schema
│   ├── init_db.py                # Schema reset, creation & org/default user seeding
│   ├── migrate_encrypt_messages.py # One-time migration to encrypt legacy plaintext rows
│   └── requirements.txt
├── web/
│   ├── electron/
│   │   ├── main.cjs              # Electron BrowserWindow & security configuration
│   │   └── refresh-mac.sh        # Local macOS build & ~/Applications installer
│   ├── src/
│   │   ├── AppRoot.tsx           # Root router & authenticated shell
│   │   ├── pages/                # 10 top-level pages (Chat, Story, Agenda, Break, etc.)
│   │   ├── components/           # Modular UI components by domain
│   │   ├── services/             # Typed HTTP & WebSocket client modules
│   │   └── lib/                  # Contexts, theme, router, audio feedback, types
│   └── package.json              # Vite 8, React 19, Electron 33, electron-builder 25
├── mobile/
│   ├── app/                      # Expo Router file-based screens & (tabs) layout
│   ├── components/               # Native & shared UI components
│   ├── context/                  # Auth, Chat, Call, Passcode, Theme providers
│   ├── services/                 # API URL, media cache, upload, coffee, tones
│   └── package.json              # Expo ~57, React Native 0.86, Reanimated 4.5
└── docs/                         # System & codebase documentation
```

---

## 3.2 High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients
        M["Mobile App (Expo / React Native)"]
        W["Web App (React + Vite)"]
        E["Desktop App (Electron 33)"]
    end

    subgraph Backend["Backend (FastAPI + Uvicorn)"]
        API["REST Routers (/api/*)"]
        WS["WebSocket Hub (/ws/*)"]
        BG["5 Asyncio Background Workers"]
        SEC["Auth (JWT/bcrypt) & Crypto (AES-256-GCM)"]
    end

    subgraph Data["Data & External Services"]
        PG[("PostgreSQL 14+")]
        S3["S3 / R2 / MinIO or local uploads/"]
        SMTP["SMTP Server (Gmail / Custom)"]
    end

    M -->|HTTPS + WSS| API
    M -->|WSS| WS
    W -->|HTTPS + WSS| API
    W -->|WSS| WS
    E -->|Loads Vite bundle| W

    API --> SEC
    API --> PG
    API --> S3
    API --> SMTP
    WS --> PG
    BG --> PG
    BG --> S3
    BG --> SMTP
```

---

## 3.3 Architectural Patterns

### 1. Unified REST + WebSocket Backend

```mermaid
flowchart TD
    Req["Incoming HTTP / WS Request"] --> GZip["GZipMiddleware & CORS"]
    GZip --> Route{"Transport Type?"}
    Route -->|REST /api/*| Auth["JWT Bearer Dependency (auth.py)"]
    Route -->|WebSocket /ws/*| WSAuth["Identity Resolver & Session Registry"]

    Auth --> Schema["Pydantic v2 Request Validation"]
    Schema --> Router["Domain Router (chats, contacts, status, etc.)"]
    Router --> Crypto["AES-256-GCM Encryption Layer"]
    Router --> DB["SQLAlchemy Session (Primary / Read Replica)"]
    Router --> Storage["Hybrid Media Storage (S3 / Local)"]
    Router --> Fanout["schedule_targeted_broadcast (ws_manager.py)"]

    WSAuth --> Hub["connected_clients + Redis Pub/Sub Bridge"]
    Fanout --> Hub
```

- **REST (`/api/*`)** handles CRUD, authentication, file uploads, historical message fetches, and settings.
- **WebSocket (`/ws/chat/{user_id}`, `/ws/signaling/{user_id}`, `/ws/{user_id}`)** handles low-latency push events: incoming messages, typing indicators, online presence snapshots, status story updates, and WebRTC call signaling.
- **Single Active Socket per Account**: On WebSocket connect, `main.py` supersedes older sockets for the same user identity with close code `4001` (`Replaced by a newer session`) to prevent duplicate delivery.

### 2. Transparent Encryption at Rest
- `backend/app/crypto.py` implements `EncryptedText` (a SQLAlchemy `TypeDecorator`) and `encrypt_snapshot` / `decrypt_snapshot` helpers using `AESGCM` (AES-256-GCM with 96-bit random nonces and `aes-gcm:v1:` prefix).
- Encryption keys come from `AES_ENCRYPTION_KEY` (64-char hex) or are derived from `SECRET_KEY` via HKDF-SHA256.
- Legacy unencrypted rows remain readable for backwards compatibility and can be migrated with `migrate_encrypt_messages.py`.

### 3. Hybrid Media Storage

```mermaid
flowchart TD
    Upload["Client POST /api/upload (Multipart File)"] --> Validate["Validate File Type, Size & Generate UUID Key"]
    Validate --> CheckS3{"AWS_S3_BUCKET & Creds Configured?"}
    CheckS3 -->|Yes| PutS3["boto3 put_object to S3 / R2 / MinIO"]
    PutS3 --> S3OK{"Upload Succeeded?"}
    S3OK -->|Yes| ReturnCDN["Return Public S3 / Custom Endpoint URL"]
    S3OK -->|No| FallbackLocal["Log Warning & Write to backend/uploads/"]
    CheckS3 -->|No| FallbackLocal
    FallbackLocal --> ReturnLocal["Return SERVER_BASE_URL/uploads/{key}"]
```

- `backend/app/storage.py` checks for `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_S3_BUCKET`.
- When configured, media is uploaded to S3 (or a custom `AWS_S3_ENDPOINT` like Cloudflare R2 or MinIO).
- When unconfigured (or on S3 upload error), it falls back to `backend/uploads/` served via FastAPI `StaticFiles` at `/uploads`.

### 4. Background Lifecycle Workers

```mermaid
flowchart LR
    Lifespan["FastAPI Lifespan Startup"] --> L1["cleanup_inactive_accounts_loop (Every 6h)"]
    Lifespan --> L2["cleanup_expired_messages_loop (Every 60s)"]
    Lifespan --> L3["cleanup_expired_statuses_loop (Every 30s)"]
    Lifespan --> L4["cleanup_expired_announcements_loop (Every 60s)"]
    Lifespan --> L5["weekly_coffee_matching_loop (Wed 09:00 Accra)"]

    L1 --> PG[("PostgreSQL")]
    L2 --> PG
    L3 --> PG
    L3 --> S3["Storage delete_file()"]
    L4 --> PG
    L4 --> S3
    L5 --> PG
    L5 --> SMTP["SMTP Mailer"]
```

Started in FastAPI's `lifespan` context manager (`backend/app/main.py`):
1. `cleanup_inactive_accounts_loop` — every 6 hours, deletes accounts exceeding their `delete_account_away_for` policy.
2. `cleanup_expired_messages_loop` — every 60 seconds, removes disappearing messages past `expires_at`.
3. `cleanup_expired_statuses_loop` — every 30 seconds, removes expired 24h status stories and deletes their media.
4. `cleanup_expired_announcements_loop` — every 60 seconds, removes expired management announcements and attachments.
5. `weekly_coffee_matching_loop` — sleeps until Wednesday 09:00 `Africa/Accra` and runs `run_weekly_coffee_matching`.
