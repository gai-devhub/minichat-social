# 7. Security, Encryption & Authentication

This document covers how Mini Chat protects user identities, sessions, stored messages, uploaded media, and desktop runtime boundaries.

---

## 7.1 Authentication & Token Architecture

- **Password Hashing**: Uses `passlib[bcrypt]` (`backend/app/auth.py`).
- **JWT Tokens**: Signed with `python-jose[cryptography]` using `ALGORITHM` (default `HS256`) and `SECRET_KEY`, expiring after `ACCESS_TOKEN_EXPIRE_MINUTES` (default `43200` minutes / 30 days).
- **Multi-Modal Login**:
  1. **Standard Credentials**: `POST /api/auth/login` (username/email + password).
  2. **Email Verification Registration**: `POST /api/auth/register/request-code` sends a 6-digit code stored in `PendingEmailRegistration`; `POST /api/auth/register/verify-code` completes account creation.
  3. **Magic Login Link Code**: `POST /api/auth/login/link/request` & `/verify` using `LoginLinkCode` and `backend/mails/templates/login_link_code.{html,txt}`.
  4. **QR Device Linking**: Desktop creates a `QRLoginSession` (`POST /api/auth/qr/session`) and polls `GET /api/auth/qr/session/{session_id}`. Authenticated mobile clients scan the QR code and approve via `POST /api/auth/qr/approve`. Linked devices can be listed (`GET /api/auth/qr/devices`) and revoked (`DELETE /api/auth/qr/devices/{device_id}`).
- **Two-Step Verification (2FA)**: Users can set a PIN (`two_step_pin_hash`), recovery email (`recovery_email`), and toggle `two_step_verification` via `/api/auth/two-step/*`.
- **Active Session Tracking**: `ActiveSession` records active sessions; users can inspect (`/api/auth/sessions`) or revoke individual or all sessions.
- **Mobile Biometric / Passcode Lock**: Handled locally on mobile via `mobile/context/passcode-context.tsx` and `expo-local-authentication`.

### Multi-Modal Authentication Decision Flow

```mermaid
flowchart TD
    Entry["User Sign-In Entry"] --> Mode{"Auth Method?"}
    Mode -->|Password| Creds["POST /api/auth/login (bcrypt verify)"]
    Mode -->|New Account| Reg["6-Digit Email Code -> PendingEmailRegistration"]
    Mode -->|Magic Link| Magic["POST /api/auth/login/link/request & verify"]
    Mode -->|QR Code| QR["Desktop QR Session -> Mobile Scan & Approve"]

    Creds --> TwoFA{"2FA Enabled?"}
    Reg --> IssueJWT["Sign HS256 JWT + Create ActiveSession"]
    Magic --> TwoFA
    QR --> IssueJWT

    TwoFA -->|Yes| Pin["POST /api/auth/two-step/verify (PIN Hash)"]
    TwoFA -->|No| IssueJWT
    Pin -->|Valid| IssueJWT
    Pin -->|Invalid| Deny["401 Unauthorized"]

    IssueJWT --> Bio{"Mobile App Lock Enabled?"}
    Bio -->|Yes| LocalAuth["expo-local-authentication (FaceID / TouchID / PIN)"]
    Bio -->|No| App["Enter Authenticated Workspace"]
    LocalAuth --> App
```

### Session Tracking & Remote Revocation Sequence

```mermaid
sequenceDiagram
    participant User as User (Active Sessions Screen)
    participant API as /api/auth/sessions
    participant DB as PostgreSQL (ActiveSession)
    participant Other as Revoked Device

    User->>API: GET /api/auth/sessions
    API->>DB: Query active sessions for current_user
    API-->>User: List of devices, IPs, locations & timestamps
    User->>API: DELETE /api/auth/sessions/{session_id}
    API->>DB: Delete / deactivate target ActiveSession
    API-->>User: 200 OK (Session Revoked)
    Other->>API: Subsequent API call with revoked session
    API-->>Other: 401 Unauthorized (Force re-login)
```

---

## 7.2 AES-256-GCM Encryption at Rest (`backend/app/crypto.py`)

Mini Chat encrypts sensitive text fields before persisting them to PostgreSQL:
- **Algorithm**: `AESGCM` (AES-256-GCM) with a random 12-byte (`96-bit`) nonce per encryption call and a 16-byte authentication tag.
- **Wire / Storage Format**:
  ```text
  aes-gcm:v1:<base64(12-byte nonce + ciphertext + 16-byte auth tag)>
  ```
- **Key Resolution (`get_aes_key`)**:
  1. Reads `AES_ENCRYPTION_KEY` (or `CHAT_ENCRYPTION_KEY`) from environment. A 64-character hex string is decoded directly to 32 bytes; any other value is derived to 32 bytes via **HKDF-SHA256** (`salt=b"minichat-aes-gcm-key-salt"`, `info=b"minichat-message-encryption"`).
  2. Falls back to deriving a 32-byte key from `SECRET_KEY` via HKDF-SHA256 if no dedicated AES key is set.
- **ORM Integration**:
  - `EncryptedText` (`TypeDecorator` on `Text`) transparently encrypts on bind (`process_bind_param`) and decrypts on load (`process_result_value`).
  - `encrypt_snapshot` / `decrypt_snapshot` encrypt/decrypt the `text` field inside JSONB `reply_snapshot` objects.
  - Legacy plaintext rows (without the `aes-gcm:v1:` prefix) are returned as-is for backwards compatibility, and `backend/migrate_encrypt_messages.py` can encrypt all legacy rows in place.

### AES-256-GCM Key Derivation & Encryption Pipeline

```mermaid
flowchart LR
    Env["Environment Variables"] --> Check{"AES_ENCRYPTION_KEY 64-hex?"}
    Check -->|Yes| RawKey["Decode 32-Byte AES-256 Key"]
    Check -->|No| HKDF["HKDF-SHA256 Derivation (SECRET_KEY + Salt + Info)"]
    RawKey --> Cipher["AESGCM Cipher Engine"]
    HKDF --> Cipher

    Plain["Plaintext Message / Notification"] --> Nonce["Generate Random 96-bit Nonce"]
    Nonce --> Encrypt["AES-256-GCM Encrypt -> Ciphertext + 16B Auth Tag"]
    Cipher --> Encrypt
    Encrypt --> Wire["Format: aes-gcm:v1:base64(nonce+ct+tag)"]
    Wire --> PG[("PostgreSQL EncryptedText Column")]
```

---

## 7.3 Media Storage & Cleanup (`backend/app/storage.py`)

- **Cloud Object Storage**: Uses `boto3` when `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_S3_BUCKET` are configured. Supports custom `AWS_S3_ENDPOINT` for Cloudflare R2, MinIO, or Wasabi.
- **Local Fallback**: Saves files to `backend/uploads/` and serves them at `/uploads` via FastAPI `StaticFiles` using `SERVER_BASE_URL`.
- **Automatic Media Deletion**: Deleting a status story, announcement, or account invokes `storage.delete_file(url)`, which removes the object from S3 or `backend/uploads/`.

---

## 7.4 Email Delivery (`backend/mails/`)

- `backend/mails/mailer.py` renders Jinja2 templates (`reset_code.{html,txt}`, `login_link_code.{html,txt}`) and sends them via SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USE_SSL`, `SMTP_USE_TLS`).
- Static email assets are stored in `backend/mails/static/`.

---

## 7.5 Electron Desktop Security (`web/electron/main.cjs`)

The Electron `BrowserWindow` enforces hardened web preferences:
- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- External links opened via `window.open` are intercepted with `setWindowOpenHandler`, opened in the OS browser via `shell.openExternal(url)`, and denied inside Electron.

### Electron Process Isolation & Security Boundary

```mermaid
flowchart TD
    subgraph Main["Electron Main Process (Node.js Privileges)"]
        Win["BrowserWindow Controller"]
        OpenHandler["setWindowOpenHandler Interceptor"]
        Shell["OS shell.openExternal()"]
    end

    subgraph Renderer["Sandboxed Renderer Process (No Node.js Access)"]
        React["React + Vite Web Bundle"]
        Flags["contextIsolation=true | nodeIntegration=false | sandbox=true"]
    end

    Win --> Renderer
    React -->|window.open(external_url)| OpenHandler
    OpenHandler -->|Deny in-app window| React
    OpenHandler -->|Open safely in OS browser| Shell
```
