# 10. Local Setup, Deployment & CI/CD

This guide covers local development commands, database initialization, Tauri v2 desktop builds, Expo iOS/Android native builds, and CI/CD releases.

---

## 10.1 Local Development Setup

```mermaid
flowchart LR
    Dev["Developer Machine (macOS / Linux / Windows)"] --> PG[("PostgreSQL :5432")]
    Dev --> API["FastAPI + Uvicorn :8000 (--reload)"]
    Dev --> Vite["Web Vite Dev Server :1234"]
    Dev --> Metro["Expo Metro Bundler :8081"]

    API --> PG
    Vite -->|REST + WSS| API
    Tauri["Tauri v2 Desktop App (/Applications/MiniChat.app)"] -->|http://127.0.0.1:8000| API
    Sim["iOS Simulator / Android Emulator"] --> Metro
    Sim -->|REST + WSS| API
```

### 1. Three-Tier PostgreSQL, Redis & Backend (`backend/`)
```bash
createdb minichat_core_db && psql -d minichat_core_db -f backend/sql/00_init_core.sql
createdb minichat_users_db && psql -d minichat_users_db -f backend/sql/01_init_users.sql
createdb minichat_analytics_db && psql -d minichat_analytics_db -f backend/sql/02_init_analytics.sql
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Configure DATABASE_CORE_URL, DATABASE_USERS_URL, DATABASE_ANALYTICS_URL, REDIS_URL, SECRET_KEY, AES_ENCRYPTION_KEY
python3 init_db.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Health check (includes 3-tier DB + Redis/cache status): `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Web & Tauri v2 Desktop (`web/`)
```bash
cd web
npm install

# Browser dev server (http://127.0.0.1:1234)
npm run dev

# Production web build (web/dist/)
npm run build

# Tauri desktop dev mode
npm run tauri:dev

# Build macOS .app & .dmg (web/src-tauri/target/release/bundle/)
npm run tauri:build

# Reinstall /Applications/MiniChat.app on macOS
rm -rf /Applications/MiniChat.app && cp -R src-tauri/target/release/bundle/macos/MiniChat.app /Applications/MiniChat.app
```

### 3. Mobile (`mobile/`)
```bash
cd mobile
npm install

# Start Expo Metro bundler
npx expo start

# Fresh native iOS prebuild + CocoaPods + simulator build (compiles all 26 alternate app icons)
npx expo prebuild --platform ios --clean --no-install
cd ios && LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install && cd ..
npx expo run:ios

# Android Emulator
npx expo run:android

# TypeScript check
npm run typecheck
```

---

## 10.2 Automated Desktop CI/CD (`.github/workflows/desktop-release.yml`)

Desktop installers are built and published automatically when a version tag matching `v*` (e.g., `v1.0.1`) is pushed:

```bash
# 1. Bump "version" in web/package.json & web/src-tauri/tauri.conf.json, commit & push
# 2. Tag and push:
git tag v1.0.1
git push origin v1.0.1
```

---

## 10.3 Operational Notes

- **Build Artifacts & Cache Clearing**: `web/dist/`, `web/src-tauri/target/`, and `mobile/ios/` are gitignored. Clear local caches via `rm -rf web/node_modules/.vite web/dist mobile/.expo`.
- **Legacy Message Encryption**: If upgrading an existing database with unencrypted messages, run `python3 backend/scripts/migrate_encrypt_messages.py` after setting `AES_ENCRYPTION_KEY`.
- **SMTP & S3 Optionality**: Without SMTP credentials, OTP/welcome/reset emails are not sent externally; without S3 credentials, uploads fall back to `backend/uploads/` served from `/uploads`.
- **Startup Schema Migrations**: `backend/app/main.py` automatically applies idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements (such as `ephemeral_views_used`, `phone_digits`, `phone_last9`) on server restart.
