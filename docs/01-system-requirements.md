# 1. System Requirements

This document defines the functional, non-functional, hardware, software, and environment requirements for **Mini Chat** (JI Holdings Workspace & Real-Time Collaboration Platform).

---

## 1.0 System Context & Boundary Diagram

```mermaid
flowchart LR
    subgraph Actors["Client Actors"]
        EMP["Employee / User"]
        LEAD["Team Lead"]
        EXEC["Executive / Admin"]
    end

    subgraph Clients["MiniChat Client Applications"]
        MOB["Mobile App (Expo / React Native)"]
        WEB["Web App (React + Vite)"]
        DESK["Desktop App (Electron)"]
    end

    subgraph Core["MiniChat Platform Boundary"]
        API["FastAPI REST API (/api/*)"]
        WS["Async WebSocket Hub (/ws/*)"]
        BG["Background Lifecycle Workers"]
    end

    subgraph External["External & Infrastructure Systems"]
        PG[("PostgreSQL 14+")]
        REDIS[("Redis Pub/Sub & Cache")]
        S3["S3 / R2 / MinIO Object Storage"]
        SMTP["SMTP Email Gateway"]
        TURN["WebRTC STUN / TURN Relay"]
    end

    EMP --> MOB
    EMP --> WEB
    LEAD --> DESK
    EXEC --> WEB

    MOB -->|HTTPS / WSS| API
    MOB -->|WSS| WS
    WEB -->|HTTPS / WSS| API
    WEB -->|WSS| WS
    DESK -->|HTTPS / WSS| API

    API --> PG
    API --> REDIS
    API --> S3
    API --> SMTP
    WS --> REDIS
    WS --> PG
    BG --> PG
    BG --> S3
    BG --> SMTP
    MOB -.->|Media Stream| TURN
    WEB -.->|Media Stream| TURN
```

---

## 1.1 Software & Runtime Prerequisites

| Component | Requirement | Notes |
| --- | --- | --- |
| **Python** | 3.10+ (3.10, 3.11, 3.12, or 3.14) | Backend FastAPI runtime |
| **PostgreSQL** | 14+ (port `5432` default) | Primary relational database (`minichat`) |
| **Node.js** | v18+ (CI uses Node 22) | Required for `web/` and `mobile/` |
| **npm** | v9+ | Package management |
| **Electron** | `^33.2.0` (`electron-builder ^25.1.8`) | Desktop wrapper in `web/` |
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

---

## 1.2 Functional Requirements

### Functional Capability & Actor Map

```mermaid
flowchart TD
    subgraph Personas["User Roles"]
        U["Standard User"]
        A["Group / Channel Admin"]
        M["Management / Executive"]
        SYS["System Scheduler"]
    end

    subgraph FR["Functional Requirements Domains"]
        FR1["FR-1: Identity, Auth, 2FA & QR Sessions"]
        FR2["FR-2: Real-Time DMs, Groups & Channels"]
        FR3["FR-3: WebRTC Voice & Video Calls"]
        FR4["FR-4: 24h Ephemeral Status Stories"]
        FR5["FR-5: Calendar & Shared Agenda"]
        FR6["FR-6: Weekly Coffee Matching"]
        FR7["FR-7: Org Directory & Announcements"]
        FR8["FR-8: Notifications, Data Export & Deletion"]
    end

    U --> FR1
    U --> FR2
    U --> FR3
    U --> FR4
    U --> FR5
    U --> FR8
    A --> FR2
    A --> FR5
    M --> FR7
    SYS --> FR4
    SYS --> FR6
    SYS --> FR7
    SYS --> FR8
```

### FR-1: Identity, Authentication & Session Management
- **Registration**: Email-verified registration with 6-digit verification codes (`PendingEmailRegistration`), username uniqueness, company/department assignment, and optional avatar upload.
- **Login**: Password login (`POST /api/auth/login`), magic login-link code (`POST /api/auth/login/link/request` & `/verify`), and QR code device linking (`POST /api/auth/qr/session`, `/approve`).
- **Two-Step Verification & Passcode**: Optional 2FA PIN (`UserAccount.two_step_verification`, `two_step_pin_hash`), recovery email, and local biometric/passcode lock on mobile (`expo-local-authentication`).
- **Active Sessions & Devices**: Track active sessions (`ActiveSession`) and linked QR devices, supporting individual or bulk session revocation.
- **Password Recovery**: 6-digit reset codes (`PasswordResetCode`) delivered via SMTP email.

### FR-2: Real-Time Messaging & Channels
- **Conversation Types**: Direct messages (1:1), team/group chats, AI chat, and auto-created weekly coffee-break groups.
- **Rich Message Payloads**: Text, images, videos, documents, voice notes (with `audio_waveform` and `audio_duration`), GIFs, and quoted reply snapshots.
- **Message Actions**: Edit (`is_edited`), pin (`is_pinned`), emoji reactions (`MessageReaction`), soft delete (`is_deleted`), hide-for-self (`MessageHiddenForUser`), read receipts, and disappearing message timers (`disappearing_seconds` / `expires_at`).
- **Moderation & Privacy**: User blocking (`BlockedUser`), group member management (add/remove/block), and group policy controls.

### FR-3: Voice & Video Calling
- **Signaling**: Real-time WebRTC signaling (`call_offer`, `call_answer`, `ice_candidate`, `call_end`, `call_decline`) over WebSockets (`/ws/signaling/{user_id}` / `/ws/{user_id}`).
- **Call Logging**: Persistent `CallSession` records and chat call-log messages for 1:1 and multi-party (3+) calls.

### FR-4: Status Stories (24-Hour Ephemeral Feed)
- **Creation**: Text stories with custom typography/fonts and color palettes, photo presets, gallery images, videos, and voice audio clips.
- **Engagement**: Views (`StatusView`), likes (`StatusLike`), and comment threads (`StatusComment`).
- **Privacy & Lifecycle**: Per-user status visibility settings (`UserStatusSetting`) and automatic background expiration cleanup.

### FR-5: Calendar & Agenda
- **Scheduling**: Create, update, and delete `AgendaItem` entries linked to users or conversations (`conversation_id`) with category color-coding, participant lists, and meeting links.

### FR-6: Weekly Coffee Matching
- **Automated Matching**: Scheduled every **Wednesday at 9:00 AM `Africa/Accra`** (`weekly_coffee_matching_loop` in `backend/app/main.py`).
- **Grouping Logic**: Pairs eligible opted-in members within the same organization into mixed male/female pairs or same-category trios while avoiding recent repeat pairings.
- **Lifecycle & Feedback**: 4-hour break window, in-app invitations + SMTP emails, temporary group conversation, and post-break ratings/feedback (`CoffeeMatchFeedback` / `CoffeeFeedback`).

### FR-7: Organization Directory & Management Announcements
- **Multi-Company Hierarchy**: Supports **JI Holdings** with operating companies (**JI Tech**, **JI Tour**, **JI Aid**) and departments.
- **Management Announcements**: Company-wide or targeted announcements (`ManagementAnnouncement`) with file attachments (`ManagementAnnouncementFile`), views, likes, and automatic expiration cleanup.

### FR-8: Notifications & Data Controls
- **Notifications**: Real-time and persisted notifications (`Notification`) with read/unread tracking, mark-all-read, and clear-read actions.
- **Data & Storage Settings**: Per-user auto-download preferences, low-data mode, media quality, cache limits (`UserDataSetting`), GDPR-style data export (`POST /api/auth/data/export`), and account deletion (`DELETE /api/auth/account`).

---

## 1.3 Non-Functional Requirements

### Non-Functional Quality & SLA Architecture

```mermaid
flowchart LR
    subgraph Security["Security & Confidentiality"]
        AES["AES-256-GCM at Rest (crypto.py)"]
        JWT["HS256 JWT + bcrypt Hashing"]
        SAND["Electron Sandbox + Context Isolation"]
    end

    subgraph Performance["Performance & Real-Time"]
        GZIP["GZip Compression Middleware"]
        POOL["SQLAlchemy Pool + Read Replicas"]
        IDX["Composite + pg_trgm + phone_digits Indexes"]
        WSHUB["Async WebSocket + Sharded Redis Fan-Out"]
    end

    subgraph Reliability["Resilience & Lifecycle"]
        STOR["S3/R2 Primary + Local uploads Fallback"]
        LOOPS["5 Automated Cleanup & Scheduler Loops"]
        GDPR["Data Export + Inactive Account Purge"]
    end

    Security --> CoreApp["MiniChat Production Runtime"]
    Performance --> CoreApp
    Reliability --> CoreApp
```

| Category | Requirement | Implementation in Codebase |
| --- | --- | --- |
| **Confidentiality at Rest** | Message text, reply snapshots, and notifications encrypted at rest | AES-256-GCM (`backend/app/crypto.py`, `EncryptedText` SQLAlchemy `TypeDecorator`) |
| **Authentication Security** | Stateless signed tokens & salted password hashes | PyJWT / `python-jose` HS256 tokens (`ACCESS_TOKEN_EXPIRE_MINUTES=43200`) + `passlib[bcrypt]` |
| **Desktop Sandbox** | Electron renderer isolated from Node.js | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` in `web/electron/main.cjs` |
| **Real-Time Latency** | Sub-second message, typing, presence, and call signaling delivery | Persistent async WebSocket connections (`connected_clients` in `ws_manager.py`) |
| **Storage Resilience** | Cloud object storage with local fallback | S3/R2/MinIO via `boto3`, falling back to `backend/uploads/` (`storage.py`) |
| **Automated Housekeeping** | Continuous cleanup of expired data and inactive accounts | 5 asyncio background loops in `main.py` lifespan |

---

## 1.4 Environment Configuration (`backend/.env.example`)

| Variable | Purpose | Default / Example |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection URI | `postgresql://postgres:password@localhost:5432/minichat` |
| `SERVER_BASE_URL` | Public base URL for local upload links | `http://127.0.0.1:8000` |
| `SECRET_KEY` | JWT signing secret (also HKDF fallback for AES) | *Required in production* |
| `ALGORITHM` | JWT signing algorithm | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime in minutes | `43200` (30 days) |
| `AES_ENCRYPTION_KEY` | 64-char hex (256-bit) key for AES-256-GCM | *Recommended in production* |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_S3_ENDPOINT` | Optional S3 / R2 / MinIO object storage | Empty = local `backend/uploads/` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`, `SMTP_USE_SSL`, `SMTP_USE_TLS` | Optional SMTP server for verification, reset, and coffee emails | `smtp.gmail.com:465` (SSL) |

### Startup Environment Resolution Flow

```mermaid
flowchart TD
    Boot["Backend Startup (uvicorn app.main:app)"] --> Env["Load .env Variables"]
    Env --> DBCheck{"DATABASE_READ_URL set?"}
    DBCheck -->|Yes| DualDB["Primary Engine + Read Replica Engine"]
    DBCheck -->|No| SingleDB["Primary Engine for Reads & Writes"]

    Env --> KeyCheck{"AES_ENCRYPTION_KEY set?"}
    KeyCheck -->|Yes| DirectKey["Use Dedicated 256-bit AES Key"]
    KeyCheck -->|No| HKDFKey["Derive 256-bit Key from SECRET_KEY via HKDF-SHA256"]

    Env --> S3Check{"AWS_S3_BUCKET & Creds set?"}
    S3Check -->|Yes| CloudS3["Route Media to S3 / R2 / MinIO"]
    S3Check -->|No| LocalFS["Fallback to backend/uploads/ StaticFiles"]

    Env --> RedisCheck{"REDIS_URL set?"}
    RedisCheck -->|Yes| ShardedRedis["Start Sharded Cross-Node Redis Pub/Sub"]
    RedisCheck -->|No| SingleNodeWS["Run Single-Node In-Memory WebSocket Hub"]
```
