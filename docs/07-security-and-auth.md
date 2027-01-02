# 7. Security, Encryption & Authentication

This document covers how MiniChat protects user identities, sessions, stored messages, View Once/Twice media, uploaded files, and desktop runtime boundaries.

---

## 7.1 Authentication & Token Architecture

- **Password Hashing**: Uses `passlib[bcrypt]` (`backend/app/auth.py`).
- **JWT Tokens**: Signed with `python-jose[cryptography]` using `ALGORITHM` (default `HS256`) and `SECRET_KEY`, expiring after `ACCESS_TOKEN_EXPIRE_MINUTES` (default `43200` minutes / 30 days).
- **Multi-Modal Login & Signup**:
  1. **Email / Phone OTP (`AuthOtpChallenge`)**: `POST /api/auth/otp/request` sends a 6-digit code with a generic `"Verify your email!"` greeting when no completed account exists yet; `POST /api/auth/otp/verify` verifies the code and creates a placeholder account (`full_name="MiniChat User"`). The **Welcome email** (`account_created`) is sent only once the user finishes Profile Setup via `PUT /api/auth/me` with their real name and chosen `@username`.
  2. **Standard Credentials**: `POST /api/auth/login` (username/email + password).
  3. **Magic Login Link Code**: `POST /api/auth/login/link/request` & `/verify` using `LoginLinkCode`.
  4. **QR Device Linking**: Desktop creates a `QRLoginSession` (`POST /api/auth/qr/session`) and polls `GET /api/auth/qr/session/{session_id}`. Authenticated mobile clients scan and approve via `POST /api/auth/qr/approve`. Linked devices can be listed (`GET /api/auth/qr/devices`) and revoked (`DELETE /api/auth/qr/devices/{device_id}`).
- **Two-Step Verification (2FA) & Passkeys**: Users can configure a 2FA PIN (`two_step_pin_hash`), recovery email (`recovery_email`), and security keys (`UserSecurityKey`).
- **Multi-Device Session Tracking**: `ActiveSession` tracks active devices (up to 3 concurrent WebSocket sessions per user); users can inspect (`/api/auth/sessions`) or revoke individual/all sessions.
- **Mobile Biometric / Passcode Lock**: Handled locally via `mobile/context/passcode-context.tsx` and `expo-local-authentication`.

```mermaid
flowchart TD
    Entry["User Sign-In / Sign-Up Entry"] --> Mode{"Auth Method?"}
    Mode -->|Email / Phone OTP| OTP["POST /api/auth/otp/request -> Generic Verify Email"]
    Mode -->|Password| Creds["POST /api/auth/login (bcrypt verify)"]
    Mode -->|Magic Link| Magic["POST /api/auth/login/link/request & verify"]
    Mode -->|QR Code| QR["Desktop QR Session -> Mobile Scan & Approve"]

    OTP --> VerifyOTP["POST /api/auth/otp/verify"]
    VerifyOTP --> NewCheck{"New Account?"}
    NewCheck -->|Yes| ProfileSetup["Profile Setup (PUT /api/auth/me) -> Send Welcome Email"]
    NewCheck -->|No| TwoFA{"2FA Enabled?"}

    Creds --> TwoFA
    Magic --> TwoFA
    QR --> IssueJWT["Sign HS256 JWT + ActiveSession (Max 3 Devices)"]
    ProfileSetup --> IssueJWT

    TwoFA -->|Yes| Pin["POST /api/auth/two-step/verify"]
    TwoFA -->|No| IssueJWT
    Pin -->|Valid| IssueJWT
    Pin -->|Invalid| Deny["401 Unauthorized"]
```

---

## 7.2 AES-256-GCM Encryption at Rest & Input Sanitization (`backend/app/crypto.py`, `backend/app/security.py`)

MiniChat sanitizes and encrypts all user-generated text fields before persisting them to PostgreSQL:
- **Algorithm**: `AESGCM` (AES-256-GCM) with a random 12-byte (`96-bit`) nonce per encryption call and a 16-byte authentication tag.
- **Wire / Storage Format**:
  ```text
  aes-gcm:v1:<base64(12-byte nonce + ciphertext + 16-byte auth tag)>
  ```
- **Encrypted Columns**:
  - **Core DB (`minichat_core_db`)**: `messages.text`, `messages.reply_target_snapshot`, `notifications.title`, `notifications.body`, `status_stories.text`, `status_comments.text`, `status_comments.reply_to_text`, `user_notes.text`, `ai_conversations.messages_json`, `reels.caption`, `reel_comments.text`, `reel_comments.reply_to_text`.
  - **Users DB (`minichat_users_db`)**: `users.bio`, `contacts.nickname`, `blocked_users.reason`.
  - Searchable lookup identifiers (`users.username`, `users.email`, `users.phone_digits`, `conversations.handle`) remain indexed for fast queries.
- **Key Resolution (`get_aes_key`)**:
  1. Reads `AES_ENCRYPTION_KEY` (or `CHAT_ENCRYPTION_KEY`) from environment. A 64-character hex string is decoded directly to 32 bytes; any other value is derived to 32 bytes via **HKDF-SHA256**.
  2. Falls back to deriving a 32-byte key from `SECRET_KEY` via HKDF-SHA256 if no dedicated AES key is set.
- **ORM Integration**: `EncryptedText` transparently sanitizes & encrypts on write and decrypts back to normal readable text on read (so contacts/audiences view messages, stories, reels, and comments normally over HTTPS); `EncryptedJSONB` protects `reply_target_snapshot` text.
- **XSS, Anti-Phishing & Security Headers (`SecurityMiddleware`)**:
  - Automatically sanitizes JSON request bodies (stripping `<script>`, `<iframe>`, inline JS event handlers, control chars, and `javascript:` / `vbscript:` / `data:text/html` payloads) while skipping password/token/hash fields.
  - Blocks credential-spoofing phishing URLs (`https://brand.com@evil.com`) and punycode/IDN homograph spoofing (`xn--`) with `400 Bad Request` across Mobile, Web, and Desktop.
  - Attaches OWASP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) on every response.

---

## 7.3 Media Storage, Ephemeral Protection & Cleanup (`backend/app/storage.py`)

- **Cloud Object Storage**: Uses `boto3` when `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_S3_BUCKET` are configured (supports AWS S3, Cloudflare R2, MinIO, Wasabi). Private media is served via short-lived `302 Found` presigned redirects at `GET /api/upload/media/{key}`.
- **Local Fallback**: Saves files to `backend/uploads/` served at `/uploads`.
- **View Once / View Twice Protection**: Ephemeral messages (`[[view:1]]`, `[[view:2]]`) are excluded from Shared Media, tracked via `ephemeral_views_used`, and automatically have their S3 media files deleted 30 minutes after all views are exhausted (`media_url = NULL`, keeping only the `"Opened"` / `"Viewed"` stub).
- **Automatic Deletion Hooks**: SQLAlchemy `after_delete` listeners invoke `storage.delete_file(url)` whenever messages, status stories, users, or conversations are deleted.

---

## 7.4 Email Delivery (`backend/mails/`)

- `backend/mails/mailer.py` renders Jinja2 templates (`otp_verification`, `account_created`, `reset_code`, `login_link_code`, `password_reset_success` in `.html` and `.txt`) and delivers them via SMTP.
- `otp_verification` uses a generic greeting when `name` is empty (new signup); `account_created` greets with the user's real `full_name` and displays `@username`.

---

## 7.5 Tauri v2 Desktop Security (`web/src-tauri/`)

The macOS/Windows desktop app runs inside **Tauri v2** (native Rust core + OS WebView):
- Explicit capability permissions declared in `web/src-tauri/capabilities/default.json`.
- No Node.js runtime exposed to the web frontend; frontend communicates with the backend strictly over HTTPS/WSS (`http://127.0.0.1:8000/api` in local desktop builds when `VITE_API_URL` is unset).
