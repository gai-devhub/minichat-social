# MiniChat — Social Messaging, Groups, Channels, Stories & Reels

A real-time consumer social messaging platform inspired by **WhatsApp**, **Telegram**, and **Instagram**, built with **FastAPI** (Python), **PostgreSQL**, **React / Vite / Tauri v2** (Web & macOS/Windows/Linux Desktop), and **React Native / Expo** (iOS & Android).

---

## Features

- **Real-Time Direct Messaging**: Instant WebSocket delivery (up to 3 concurrent devices per account), reply threading (`ReplyPreviewBar`), full-width top pinned messages (`PinnedMessageBar`), emoji reactions, voice notes with waveforms, photo/video/document sharing, link previews with favicons, message forwarding, disappearing messages, edit/delete, and customizable read/delivered tick styles (`classic`, `minimal`, `eye`, `circle`, `double`).
- **View Once / View Twice Protected Media**: Ephemeral photo/video/file messages tracked via `ephemeral_views_used` (`Opened` for sender, `Viewed` for recipient), excluded from Shared Media, with automatic S3 media file purge 30 minutes after all views are consumed while keeping the `"Opened"` / `"Viewed"` stub in chat.
- **Offline Emergency Texts (Mobile)**: Monthly quota-tracked (`250/month`) offline text delivery on mobile with a draggable, position-persistent floating side badge (`OfflineModeFloatingBadge`). Web receives offline messages normally.
- **Groups & Broadcast Channels**: Multi-user groups with owner/admin roles, member policies, `@handle` discovery, shareable invite links (`/api/chats/join/{invite_code}`), in-chat polls, and one-to-many public/private broadcast channels.
- **24-Hour Stories, Notes & Reels**: Separate ephemeral Status Stories (text, photo, video, voice) with custom lifetimes (1h–24h), 24-hour Notes, and a dedicated vertical **Reels** feed with likes, comments, reposts, saves, and topic personalization.
- **Contacts & Social Graph**: Add friends by `@username`, phonebook matching (`POST /api/contacts/match-phones`), or QR code; favorite contacts; block/unblock users; and granular privacy & availability controls (`Show Active`, `Do Not Disturb`, `Away`, `Busy`, `Appear Offline`).
- **Voice & Video Calls**: Real-time WebRTC signaling and call history.
- **AI Assistant**: Built-in AI chat assistant (`/api/ai`) powered by Groq, OpenAI, or Claude.
- **Personalization & i18n**: 26 custom & seasonal App Icons (with native iOS/Android switching via `expo-alternate-app-icons`), 58-language live UI translation, custom chat wallpapers/doodles, seasonal ambient animations, and Compact UI mode.
- **Security & Multi-Device**: AES-256-GCM encrypted message storage, OTP email/phone auth (generic greeting for new accounts, Welcome email delivered after Profile Setup), Two-Step Verification, passkeys/security keys, QR desktop linking, active sessions management, encrypted cloud chat backups, and inactivity auto-deletion.

---

## Tech Stack

- **Backend**: FastAPI, SQLAlchemy 2.0, **Three-Tier PostgreSQL 14+** (`minichat_core_db`, `minichat_users_db`, `minichat_analytics_db`), Uvicorn, WebSockets, PyJWT / `python-jose`, Passlib (bcrypt), AES-256-GCM (`cryptography`), `boto3` (S3/R2/MinIO), Jinja2 SMTP mailer, Redis (Pub/Sub, distributed caching, locks & rate limiting with automatic in-memory fallback).
- **Web & Desktop**: React 19, TypeScript 6, Vite 8, **Tauri v2** (`@tauri-apps/api`, `@tauri-apps/cli`).
- **Mobile**: React Native `0.86.3`, Expo SDK `~57.0.31`, Expo Router `~57.0.29`, TypeScript.

---

## Quick Start

### 1. Three-Tier Database Setup (PostgreSQL)

```bash
createdb minichat_core_db && psql -d minichat_core_db -f backend/sql/00_init_core.sql
createdb minichat_users_db && psql -d minichat_users_db -f backend/sql/01_init_users.sql
createdb minichat_analytics_db && psql -d minichat_analytics_db -f backend/sql/02_init_analytics.sql
```

Connection strings in `backend/.env`:
```text
DATABASE_CORE_URL=postgresql://postgres:password@localhost:5432/minichat_core_db
DATABASE_USERS_URL=postgresql://postgres:password@localhost:5432/minichat_users_db
DATABASE_ANALYTICS_URL=postgresql://postgres:password@localhost:5432/minichat_analytics_db
# Optional: REDIS_URL=redis://127.0.0.1:6379/0
```

### 2. Backend Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 init_db.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

API docs: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### 3. Web & Desktop Setup (Vite + Tauri v2)

```bash
cd web
npm install

# Browser dev server (http://127.0.0.1:1234)
npm run dev

# Tauri desktop dev mode
npm run tauri:dev

# Build macOS .app & .dmg (run on macOS — outputs to web/src-tauri/target/release/bundle/)
npm run tauri:build

# Build Windows .exe (NSIS) & .msi installers (run on Windows — outputs to web/src-tauri/target/release/bundle/)
npm run tauri:build -- --bundles nsis,msi

# Build Linux .AppImage, .deb & .rpm packages (run on Linux — outputs to web/src-tauri/target/release/bundle/)
npm run tauri:build -- --bundles appimage,deb,rpm
```

### 4. Mobile App Setup (Expo)

```bash
cd mobile
npm install

# Start Expo Metro bundler
npx expo start

# Prebuild & run native iOS build (includes all 26 alternate app icons)
npx expo prebuild --platform ios --clean
npx expo run:ios
```

---

## Key Social API Endpoints

- **Auth & OTP**: `POST /api/auth/otp/request`, `POST /api/auth/otp/verify`, `PUT /api/auth/me` (completes Profile Setup & triggers Welcome email), `POST /api/auth/qr/session`, `POST /api/auth/qr/approve`
- **Contacts & Discovery**: `GET/POST/PATCH/DELETE /api/contacts`, `GET /api/contacts/discover`, `POST /api/contacts/match-phones`, `POST/DELETE /api/contacts/block/{user_id}`
- **Messaging & Ephemeral**: `GET/POST /api/chats`, `POST /api/chats/{id}/messages`, `POST /api/chats/{id}/messages/{msg_id}/open-ephemeral`, `GET /api/chats/{id}/shared-media`, `GET /api/chats/offline-quota`, `POST /api/chats/offline-send`
- **Groups & Channels**: `POST /api/chats/groups`, `POST /api/chats/channels`, `GET /api/chats/discover?type=channel`, `POST /api/chats/join/{invite_code}`, `POST /api/chats/{id}/subscribe`
- **Stories, Notes & Reels**: `GET/POST /api/status`, `GET /api/status/notes`, `GET /api/status/feed`, `GET/POST /api/reels`
- **AI & Link Previews**: `GET/POST /api/ai/messages`, `GET /api/link-preview?url=...`

See [docs/](docs/) for complete architecture, schema, API, real-time, security, client, and scaling documentation.
