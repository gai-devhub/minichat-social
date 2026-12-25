# MiniChat — Social Messaging, Groups & Channels

A real-time consumer social messaging platform inspired by **WhatsApp** and **Telegram**, built with **FastAPI** (Python), **PostgreSQL**, **React / Vite / Electron** (Web & Desktop), and **React Native / Expo** (iOS & Android).

---

## Features

- **Real-Time Direct Messaging**: Instant WebSocket delivery, reply threading, emoji reactions, voice notes with waveforms, photo/video/document sharing, message forwarding, disappearing messages, pinned messages, edit/delete, and read/delivered receipts.
- **Groups**: Multi-user group chats with owner/admin roles, member permissions (`members_can_message`, `media_sharing`, `require_admin_approval`), public `@handle` discovery, shareable invite links (`/api/chats/join/{invite_code}`), and in-chat polls.
- **Broadcast Channels**: Telegram/WhatsApp-style one-to-many public or private broadcast channels with `@handle`, subscriber counts, admin-only posting, reactions, comments toggle, and an Explore Channels directory.
- **Contacts & Social Graph**: Add friends by `@username`, phone number, or QR code; favorite contacts; block/unblock users; message requests; and privacy controls for phone number, last seen, profile photo, bio, calls, and group/channel invites.
- **Saved Messages**: Built-in private self-chat for cloud notes, links, and forwarded messages.
- **24-Hour Stories**: Ephemeral text, photo, video, and audio stories with views, likes, comments, and audience privacy controls.
- **Voice & Video Calls**: Real-time call signaling and call history.
- **AI Assistant**: Built-in AI chat assistant powered by Groq, OpenAI, or Claude.
- **Security & Multi-Device**: AES-256-GCM encrypted message storage, Two-Step Verification, passkeys/security keys, QR code desktop linking, active sessions management, and inactivity auto-deletion.

---

## Tech Stack

- **Backend**: FastAPI, SQLAlchemy 2.0, PostgreSQL, Uvicorn, WebSockets, PyJWT, Passlib (bcrypt), AES-256-GCM (`cryptography`).
- **Web & Desktop**: React, TypeScript, Vite, Electron.
- **Mobile**: React Native, Expo Router, TypeScript.

---

## Quick Start

### 1. Database Setup (PostgreSQL)

```bash
createdb minichatDB
```

Default connection string (`DATABASE_URL`):
```
postgresql://postgres:postgres@localhost:5432/minichatDB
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

### 3. Web & Desktop Setup

```bash
cd web
npm install
npm run dev
```

For macOS Electron desktop packaging:
```bash
npm run electron:refresh:mac
```

### 4. Mobile App Setup (Expo)

```bash
cd mobile
npm install
npx expo start
```

---

## Key Social API Endpoints

- **Contacts & Discovery**: `GET/POST/PATCH/DELETE /api/contacts`, `GET /api/contacts/discover`, `POST/DELETE /api/contacts/block/{user_id}`
- **Groups**: `POST /api/chats/groups`, `POST /api/chats/join/{invite_code}`, `POST /api/chats/{id}/invite-link/reset`, `POST /api/chats/{id}/leave`
- **Channels**: `POST /api/chats/channels`, `GET /api/chats/discover?type=channel`, `POST /api/chats/{id}/subscribe`
- **Social Messaging**: `POST /api/chats/saved`, `PATCH /api/chats/{id}/member-state` (pin/archive/mute/folder/request), `POST /api/chats/{id}/messages/{msg_id}/forward`, `POST /api/chats/{id}/messages/{msg_id}/poll-vote`, `GET /api/chats/search`
