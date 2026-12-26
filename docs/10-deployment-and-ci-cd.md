# 10. Local Setup, Deployment & CI/CD

This guide covers local development commands, database seeding, Electron desktop builds, and automated GitHub Actions releases.

---

## 10.1 Local Development Setup

### Local Multi-Service Development Topology

```mermaid
flowchart LR
    Dev["Developer Machine (macOS / Linux / Windows)"] --> PG[("PostgreSQL :5432")]
    Dev --> API["FastAPI + Uvicorn :8000 (--reload)"]
    Dev --> Vite["Web Vite Dev Server :1234"]
    Dev --> Metro["Expo Metro Bundler :8081"]

    API --> PG
    Vite -->|REST + WSS| API
    Electron["Electron Dev Window"] --> Vite
    Sim["iOS Simulator / Android Emulator"] --> Metro
    Sim -->|REST + WSS| API
```

### 1. PostgreSQL & Backend (`backend/`)
```bash
createdb minichat
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Configure DATABASE_URL, SECRET_KEY, AES_ENCRYPTION_KEY, optional S3/SMTP
python3 init_db.py     # Drops/recreates public schema and seeds JI Holdings org + default user
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Health check: `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Web & Electron (`web/`)
```bash
cd web
npm install

# Browser dev server (http://127.0.0.1:1234)
npm run dev

# Build and refresh ~/Applications/Mini Chat.app on macOS
npm run electron:refresh:mac

# Build distributable macOS DMG & ZIP into web/release/
npm run electron:build:mac
```

### 3. Mobile (`mobile/`)
```bash
cd mobile
npm install

# Start Expo Metro bundler
npm start

# iOS Simulator (macOS)
npx expo run:ios

# Android Emulator
npx expo run:android

# TypeScript check
npm run typecheck
```

---

## 10.2 Automated Desktop CI/CD (`.github/workflows/desktop-release.yml`)

Desktop installers are built and published automatically whenever a version tag matching `v*` (e.g., `v1.0.1`) is pushed:

```bash
# 1. Bump "version" in web/package.json, commit & push
# 2. Tag and push:
git tag v1.0.1
git push origin v1.0.1
```

### Workflow Pipeline

```mermaid
flowchart LR
    Tag["git push origin v1.x.x"] --> GHA["GitHub Actions Trigger (desktop-release.yml)"]
    GHA --> MacJob["macos-latest (Node 22)<br/>npm ci -> npm run build -> electron-builder --mac dmg --arm64"]
    GHA --> WinJob["windows-latest (Node 22)<br/>npm ci -> npm run build -> electron-builder --win nsis --x64"]

    MacJob --> ArtMac["Artifact: MiniChat-macOS-arm64.dmg"]
    WinJob --> ArtWin["Artifact: MiniChat-Windows-x64.exe"]

    ArtMac --> Pub["ubuntu-latest: publish job (softprops/action-gh-release@v2)"]
    ArtWin --> Pub
    Pub --> Rel["GitHub Release: MiniChat Beta (Latest + Release Notes)"]
```

1. **`macos` job (`macos-latest`, Node 22)**:
   - Runs `npm ci` and `npm run build` in `web/`.
   - Runs `npx electron-builder --mac dmg --arm64`.
   - Renames the output DMG to `web/release-assets/MiniChat-macOS-arm64.dmg` and uploads it as an artifact.
2. **`windows` job (`windows-latest`, Node 22)**:
   - Runs `npm ci` and `npm run build` in `web/`.
   - Runs `npx electron-builder --win nsis --x64`.
   - Renames the NSIS installer to `web/release-assets/MiniChat-Windows-x64.exe` and uploads it as an artifact.
3. **`publish` job (`ubuntu-latest`, depends on `macos` and `windows`)**:
   - Downloads both artifacts and publishes a GitHub Release (`MiniChat Beta <tag>`) with `make_latest: true` and auto-generated release notes via `softprops/action-gh-release@v2`.

---

## 10.3 Operational Notes

- **Build Artifacts**: `web/release/` and `web/dist/` are ignored in `.gitignore` so local Electron builds are not committed to Git.
- **Legacy Message Encryption**: If upgrading an existing database with unencrypted messages, run `python3 backend/migrate_encrypt_messages.py` after setting `AES_ENCRYPTION_KEY`.
- **SMTP & S3 Optionality**: Without SMTP credentials, email codes are not sent externally; without S3 credentials, uploads are stored in `backend/uploads/` and served from `/uploads`.

### Recommended Cloud Production Deployment Topology

```mermaid
flowchart TD
    Users["Global Mobile, Web & Desktop Users"] --> CF["Cloudflare / CloudFront Edge (WAF + DDoS + CDN)"]
    CF -->|Static & Media| S3["Amazon S3 / Cloudflare R2"]
    CF -->|API & WSS| ALB["Application Load Balancer (TLS 1.3 + Sticky WSS)"]

    subgraph VPC["Private Cloud VPC"]
        ALB --> ASG["Auto-Scaling FastAPI Cluster (Gunicorn + Uvicorn Workers)"]
        ASG --> Redis["Managed Redis Cluster (Pub/Sub + Cache + Rate Limit)"]
        ASG --> PGB["PgBouncer Pooler (Transaction Mode)"]
        PGB --> RDSPrimary[("Managed PostgreSQL Primary (Multi-AZ)")]
        PGB --> RDSReplica[("PostgreSQL Read Replicas")]
        RDSPrimary -.->|Replication| RDSReplica
    end

    Users -.->|WebRTC Media| TURN["Multi-Region STUN / TURN / SFU Cluster"]
```

### Zero-Downtime Release & Database Migration Sequence

```mermaid
sequenceDiagram
    participant Dev as Release Engineer
    participant CI as CI/CD Pipeline
    participant DB as PostgreSQL (Expand-Only Migration)
    participant Canary as Canary Backend Nodes (10%)
    participant Fleet as Production Fleet (100%)

    Dev->>CI: Merge to main / Push release tag
    CI->>CI: Run typecheck, unit tests & Docker image build
    CI->>DB: Apply backward-compatible expand migrations (ADD COLUMN / CONCURRENT INDEX)
    CI->>Canary: Deploy new container revision to 10% traffic
    Canary->>CI: Verify /health, p95 latency & 0% 5xx error rate
    alt Healthy
        CI->>Fleet: Rolling deploy to 100% of nodes
        Fleet-->>Dev: Release Complete
    else Anomaly Detected
        CI->>Canary: Automatic rollback to previous image
    end
```
