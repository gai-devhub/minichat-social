# MiniChat Planetary Scaling Roadmap
**From Single-Node FastAPI to Global Billion-User Concurrency**

---

## 1. Executive Summary & Real-World Math

Targeting **half of the world's population (~4 billion registered users)** with **2/3 active concurrently (~2.7 billion simultaneous connections)** puts MiniChat in the most extreme tier of distributed systems ever built—beyond the peak concurrency of WhatsApp, Telegram, or WeChat individually.

Before designing the path, it is critical to anchor on the **raw physics of 2.7 billion concurrent users**:

| Dimension | 100k Concurrent | 10M Concurrent | 2.7B Concurrent (Planetary) |
| :--- | :--- | :--- | :--- |
| **Open Persistent Sockets** | 100,000 | 10,000,000 | 2,700,000,000 |
| **Socket RAM (at ~20 KB/conn in Go/Rust/Erlang)** | ~2 GB | ~200 GB | **~54 TB** of RAM just for idle sockets |
| **Peak Message Rate (~0.02 msg/user/sec)** | ~2,000 msg/s | ~200,000 msg/s | **~54,000,000 msg/s** |
| **Peak HTTP/RPC Rate (auth, sync, media, stories)** | ~3,000 req/s | ~300,000 req/s | **~80,000,000 req/s** |
| **Message Storage (500 B avg/msg)** | ~86 GB/day | ~8.6 TB/day | **~2.3 PB/day** (~840 PB/year) |
| **Media Storage (images, voice, video, stories)** | ~1 TB/day | ~100 TB/day | **~25+ PB/day** |
| **Edge Gateway Nodes (at 200k conns/node)** | 1–2 nodes | ~60–100 nodes | **~15,000–20,000+ nodes** globally |

**Key Engineering Takeaway:**
You **cannot** jump straight to 2.7B concurrency on day one—and you should not try. Every messaging giant (WhatsApp, Telegram, Discord, Signal, WeChat) scaled in **discrete architectural stages**, replacing only the exact subsystem that became the bottleneck at each order of magnitude.

---

## 2. Baseline: Where MiniChat Stands Today

Based on live benchmarking of the current codebase (`/Users/Gil/Desktop/code/minichat-social`):

### Measured Single-Worker Performance (`uvicorn`, local PostgreSQL)
- **Light reads** (`/api/auth/notification-settings`, `/api/contacts/discover`, `/api/contacts/match-phones`): **7–12 ms**
- **Heavy read** (`GET /api/chats`): **20–27 ms** single-user; saturates at **~191 req/s** on 1 worker (`0%` errors up to 200 concurrent in-flight requests; `p50 = 469 ms` at 100 concurrent, `901 ms` at 200 concurrent).
- **Backend RSS memory:** ~55 MB per worker.

### Scaling Foundations Already Built in MiniChat
- `GZipMiddleware` & Redis-backed `RateLimitMiddleware` enabled (`backend/app/main.py`, `backend/app/rate_limit.py`)
- **Three-tier PostgreSQL split** (`minichat_core_db`, `minichat_users_db`, `minichat_analytics_db`) with per-tier pools + read-replica routing via `DATABASE_CORE_READ_URL` / `get_core_read_db()` (`backend/app/db/`)
- Composite indexes on `messages`, `conversation_members`, `status_stories`, `reels`, `user_notes`, `user_engagement_events`, `status_views`, and `call_sessions` (`backend/app/main.py`)
- Indexed `phone_digits` & `phone_last9` + PostgreSQL `pg_trgm` GIN indexes on `users.username` and `users.full_name` (`backend/app/models/user_models.py`, `backend/app/routers/contacts.py`)
- Per-user sharded Redis WebSocket Pub/Sub (`minichat:ws:u:{key}`) in `backend/app/ws_manager.py`
- Redis distributed caching, presence helpers, rate limiting & distributed locks for background cleanup workers (`backend/app/cache.py`, automatic in-memory fallback when `REDIS_URL` is unset)
- Mobile phonebook match caching (`mobile/services/socialService.ts`)

---

## 3. Staged Architecture Evolution

```mermaid
flowchart LR
    S1["Stage 1<br/>0 → 500k Concurrent<br/>FastAPI + PgBouncer +<br/>Postgres Replicas + Redis"] --> S2["Stage 2<br/>500k → 10M Concurrent<br/>Go/Rust WS Gateway +<br/>ScyllaDB + Kafka +<br/>Hybrid Fan-out"]
    S2 --> S3["Stage 3<br/>10M → 2.7B Concurrent<br/>Global Cell Architecture +<br/>Edge PoPs + Binary/QUIC +<br/>Multi-Region Active-Active"]
```

---

## 4. Stage 1: Production Launch → 500,000 Concurrent Users
**Target:** Up to **5M registered users**, **500k concurrent online**, **~10,000 req/s peak**.  
**Goal:** Keep 95% of your current Python/FastAPI + PostgreSQL codebase while removing single-node limits.

### 4.1 Architecture

```mermaid
flowchart TD
    Clients["Mobile (iOS/Android) + Web/Desktop"] --> CDN["CloudFront / Cloudflare CDN<br/>(Media, Avatars, Static)"]
    Clients --> LB["L4/L7 Load Balancer (ALB/NLB/Envoy)<br/>TLS Termination + WebSocket Stickiness"]
    LB --> API["Stateless FastAPI Cluster<br/>10–16 Instances × 4–8 Uvicorn Workers"]
    API --> Redis["Redis Cluster<br/>1. Sharded WS Pub/Sub<br/>2. Hot-Read Cache<br/>3. Rate Limiting & Presence TTL"]
    API --> PGB["PgBouncer (Transaction Pooling)<br/>Muxes 6,000 app conns → 200 PG conns"]
    PGB --> PGPrimary["PostgreSQL Primary<br/>(Writes + Strong Reads)"]
    PGB --> PGReplicas["PostgreSQL Read Replicas (2–4×)<br/>(Chats, Discover, Stories, Feeds)"]
    API --> S3["Amazon S3 / R2 Object Storage<br/>(Direct Presigned Uploads)"]
    Clients --> TURN["TURN / SFU Cluster (LiveKit / coturn)<br/>(Voice & Video Calls)"]
```

### 4.2 Concrete Changes Required for Stage 1

1. **Multi-Process Production Server (Never `--reload` in prod)**
   - Run Gunicorn with `uvicorn.workers.UvicornWorker` and `uvloop` + `httptools`:
     ```bash
     gunicorn app.main:app \
       -k uvicorn.workers.UvicornWorker \
       -w 4 \
       --bind 0.0.0.0:8000 \
       --backlog 4096 \
       --keep-alive 30 \
       --timeout 60
     ```
   - Tune Linux kernel limits on every node:
     ```ini
     fs.file-max = 2097152
     net.core.somaxconn = 65535
     net.ipv4.ip_local_port_range = 1024 65535
     net.ipv4.tcp_tw_reuse = 1
     ```

2. **PgBouncer in Front of PostgreSQL (Mandatory)**
   - 16 instances × 4 workers × 40 pool connections = **2,560 connections**, which will crush PostgreSQL if connected directly.
   - Place **PgBouncer** in `pool_mode = transaction` mode so 5,000+ app connections multiplex onto **100–250 actual Postgres backend connections**.
   - Lower `DB_POOL_SIZE=15` and `DB_MAX_OVERFLOW=10` per worker when behind PgBouncer.

3. **Make `GET /api/chats` Lightweight + Paginated**
   - Currently `GET /api/chats` embeds full message arrays and member lists for every conversation.
   - **Upgrade:** Return only conversation metadata + **last 1 message preview** + `unread_count` + `member_count`. Lazy-load message history (`GET /api/chats/{id}/messages?before=<cursor>&limit=50`) and member lists (`GET /api/chats/{id}/members?cursor=...`) when a chat or info sheet is opened.
   - Use **cursor-based (keyset) pagination** `(created_at, id)` instead of `OFFSET`, because `OFFSET 50000` forces Postgres to scan and discard 50,000 rows.

4. **PostgreSQL Table Partitioning for `messages`**
   - Partition `messages` by monthly range on `created_at` (`messages_2026_12`, `messages_2027_01`, ...).
   - Keeps active B-tree indexes small enough to stay 100% resident in RAM (`shared_buffers`), and makes expiring/archiving old disappearing messages an instant `DROP TABLE` instead of expensive `VACUUM`.

5. **Direct-to-S3 Presigned Uploads**
   - Never proxy large images/videos/voice notes through FastAPI workers.
   - Flow: Mobile requests `POST /api/uploads/presign` (2 ms) → uploads directly to S3 → sends only the resulting S3 key/CDN URL in `POST /api/chats/{id}/messages`.
   - Serve all media through **CloudFront / Cloudflare** with immutable cache headers (`Cache-Control: public, max-age=31536000, immutable`).

6. **Redis Caching & Rate Limiting**
   - Cache hot read responses in Redis with short TTLs + explicit invalidation:
     - `user:profile:{id}` (60s TTL, invalidated on `PUT /api/auth/me`)
     - `channels:discover:public` (15s TTL, invalidated on channel create)
     - `auth:jwt:revoked:{sid}` (fast O(1) session revocation check)
   - Add sliding-window Redis rate limiting per IP and per `user_id` on `/api/auth/*`, `/api/contacts/discover`, `/api/contacts/match-phones`, and `/api/chats/*/messages`.

7. **Move Sync DB Calls to Async (`asyncpg`) or Bounded Threadpools**
   - Right now FastAPI sync endpoints (`def`) run inside Starlette's 40-thread default worker pool, while `async def` endpoints calling sync SQLAlchemy block the event loop!
   - **Critical audit:** Ensure no `async def` route executes blocking SQLAlchemy queries directly on the event loop; either migrate to `sqlalchemy.ext.asyncio` + `asyncpg` (3–4× throughput per worker) or run DB calls in `run_in_threadpool`.

### 4.3 Stage 1 Verification (k6 Load Test)
Run distributed load tests from cloud VMs (never from the same laptop hosting the DB):
- Ramp to **5,000 req/s** HTTP + **100,000 open WebSockets**
- **SLOs to pass before moving on:**
  - Message send-to-deliver `p99 < 150 ms`
  - `GET /api/chats` `p95 < 80 ms`
  - Error rate `< 0.05%`
  - Postgres CPU `< 65%`, connection pool wait `= 0 ms`

---

## 5. Stage 2: 500,000 → 10,000,000 Concurrent Users
**Target:** **100M registered users**, **10M concurrent online**, **~200,000 msg/s peak**.  
**Goal:** Break the monolith using the **Strangler Fig** pattern—extract the 3 components that Python + single-primary PostgreSQL cannot scale past 1M concurrent users.

### 5.1 Architecture

```mermaid
flowchart TD
    Clients["Clients (Mobile / Web / Desktop)"] --> Edge["Edge Load Balancers"]
    Edge --> WS["Dedicated WebSocket Gateway<br/>(Go / Rust / Elixir BEAM)<br/>100k–250k conns per node"]
    Edge --> API["Core API Services<br/>(Auth, Profiles, Contacts, Channels)"]

    WS <--> Kafka["Apache Kafka / Redpanda<br/>Topics: msg.in, msg.fanout,<br/>receipts, presence, push.notify"]
    API --> Kafka

    Kafka --> MsgSvc["Message Writer & Fan-Out Workers<br/>(Go / Rust)"]
    MsgSvc --> Scylla["ScyllaDB / Cassandra Cluster<br/>(Messages, Receipts, User Inboxes)"]
    MsgSvc --> Router["Stateful Session Registry<br/>(Redis Cluster / Consul)<br/>user_id → gateway_node_id"]
    Router --> WS

    Kafka --> PushSvc["Push Notification Workers<br/>(APNs / FCM / WebPush)"]
    Kafka --> MediaSvc["Async Media Workers<br/>(Thumbnails, HLS Video, Waveforms)"]
    API --> PG["Sharded PostgreSQL (Citus)<br/>(Users, Contacts, Groups, Billing)"]
    API --> Search["Search Cluster<br/>(OpenSearch / Meilisearch)"]
```

### 5.2 Extract 1: Dedicated WebSocket Gateway (Go, Rust, or Elixir/BEAM)
Python's memory overhead per WebSocket (~200–400 KB) and GIL limit a single Python node to ~5k–15k active WebSockets.
- **Replacement:** A dedicated stateless-logic / stateful-socket gateway in **Go (`gobwas/ws`)**, **Rust (`tokio-tungstenite`)**, or **Elixir/Erlang (BEAM)**.
  - Memory drops to **~10–25 KB per connection** → **200,000+ concurrent WebSockets per 8 GB node** (~50 nodes for 10M users).
- **Session Registry:** When `user_id` connects to `gateway-node-42`, the gateway writes `HSET ws:sess:{user_id} {device_id} gateway-node-42` (with 90s TTL refreshed by heartbeat) in Redis Cluster.
- **Direct Node-to-Node gRPC Delivery:** Instead of global Pub/Sub, the Fan-Out worker looks up `gateway-node-42` and pushes the message directly to `gateway-node-42` over a persistent **gRPC bidirectional stream**.

### 5.3 Extract 2: Move Messages to ScyllaDB / Cassandra
At 200,000 writes/sec (~17 billion messages/day), a single PostgreSQL primary cannot keep up with write amplification, WAL replication, and `VACUUM`.
- **Keep PostgreSQL (sharded with Citus)** for strongly consistent relational data: `users`, `auth_sessions`, `contacts`, `groups`, `channels`, `permissions`, `settings`.
- **Move high-volume append-only data to ScyllaDB / Cassandra:**
  - **Snowflake / ULID 64-bit time-sortable message IDs** (eliminates coordination bottlenecks and preserves chronological ordering without central sequences).
  - **Primary Messages Table:**
    ```sql
    CREATE TABLE messages_by_conversation (
        conversation_id UUID,
        bucket_month    INT,        -- e.g. 202612 (prevents unbounded wide partitions!)
        message_id      BIGINT,     -- 64-bit Snowflake ID
        sender_id       UUID,
        ciphertext      BLOB,       -- E2EE payload
        media_meta      TEXT,
        created_at      TIMESTAMP,
        PRIMARY KEY ((conversation_id, bucket_month), message_id)
    ) WITH CLUSTERING ORDER BY (message_id DESC);
    ```
  - **Why `bucket_month` matters:** Without time bucketing, a 5-year-old active group chat creates a multi-gigabyte single partition that causes hot-node crashes. Bucketing bounds every partition cleanly.

### 5.4 Extract 3: Kafka / Redpanda + Hybrid Fan-Out (Groups vs Massive Channels)
Every incoming message is published to Kafka (`msg.in`, partitioned by `conversation_id` so ordering per chat is strictly preserved).

**Crucial distinction in Fan-Out:**
1. **Direct chats & normal groups (≤ 256 members) → Fan-Out on Write:**
   - Fan-Out worker writes a pointer to each member's inbox, looks up their active gateway node(s), and pushes in real time. Offline members trigger a `push.notify` Kafka event for APNs/FCM.
2. **Large groups & public channels (> 256 to 10M+ subscribers) → Hybrid / Fan-Out on Read:**
   - **Never** write 10,000,000 inbox rows when MiniChat Updates posts an announcement!
   - Write the post **once** into `messages_by_conversation` for that channel.
   - Maintain a lightweight channel sequence number (`channel_seq`) in Redis.
   - Clients connected to the channel receive a lightweight real-time notification via **regional channel topic brokers**; offline subscribers simply compare their `last_read_seq` against `channel_seq` on reconnect.

```mermaid
sequenceDiagram
    participant Admin as Channel Admin
    participant GW as Go/Rust WS Gateway
    participant Kafka as Kafka (msg.in)
    participant Worker as Fan-Out Worker
    participant Scylla as ScyllaDB
    participant Broker as Regional Channel Broker
    participant Subs as 10M Online Subscribers

    Admin->>GW: Publish Broadcast Post
    GW->>Kafka: Append message (partitioned by channel_id)
    Kafka->>Worker: Consume broadcast event
    Worker->>Scylla: Single write to messages_by_conversation + increment channel_seq
    Worker->>Broker: Publish lightweight channel_seq notification (1 event, not 10M writes)
    Broker-->>Subs: Push post to active regional subscribers
```

### 5.5 Presence & Typing Indicators at 10M Scale
- **Never broadcast `user_online` to all users (`broadcast_all_async`)!**
- Use **Lazy Subscription Presence:**
  - Each client sends a heartbeat every 30s → sets `SETEX presence:{user_id} 45 "online"` in Redis.
  - Only when User A opens a chat with User B (or views the Chats list visible on screen) does User A subscribe to User B's presence updates.
  - Typing indicators are **ephemeral**—never written to any database, never persisted to Kafka, routed directly gateway-to-gateway with a 5s client timeout.

### 5.6 End-to-End Encryption (E2EE) at Scale
- **1-to-1 chats:** Signal Protocol (X3DH key agreement + Double Ratchet) — server only stores public PreKey bundles and routes opaque ciphertext blobs.
- **Large groups:** **MLS (Messaging Layer Security, RFC 9420)** — achieves `O(log N)` key updates instead of `O(N)` pairwise encryption.

---

## 6. Stage 3: 10,000,000 → 2,700,000,000 Concurrent Users (Planetary Scale)
**Target:** **4B registered users**, **2.7B concurrent online**, **~54M msg/s peak**.  
**Goal:** Eliminate every global single point of failure using **Geo-Distributed Cell-Based Architecture**.

### 6.1 Global Cell-Based Architecture

At billion-user scale, **no single cluster, database, or region can hold everyone**. Instead, you divide the world into **independent Cells** (each cell is a self-contained mini-MiniChat serving **2M–5M users**):

```mermaid
flowchart TB
    UserEU["Users in Europe"] --> EdgeEU["Edge PoP (Frankfurt / London)<br/>Anycast + QUIC/HTTP3"]
    UserAF["Users in Africa"] --> EdgeAF["Edge PoP (Accra / Lagos / Johannesburg)<br/>Anycast + QUIC/HTTP3"]
    UserUS["Users in Americas"] --> EdgeUS["Edge PoP (Virginia / Oregon / São Paulo)<br/>Anycast + QUIC/HTTP3"]
    UserAS["Users in Asia"] --> EdgeAS["Edge PoP (Singapore / Mumbai / Tokyo)<br/>Anycast + QUIC/HTTP3"]

    EdgeEU --> CellEU1["Cell EU-01 (5M users)<br/>WS + Scylla + Kafka + PG"]
    EdgeAF --> CellAF1["Cell AF-01 (5M users)<br/>WS + Scylla + Kafka + PG"]
    EdgeUS --> CellUS1["Cell US-01 (5M users)<br/>WS + Scylla + Kafka + PG"]
    EdgeAS --> CellAS1["Cell AS-01 (5M users)<br/>WS + Scylla + Kafka + PG"]

    CellEU1 <--> Backbone["Private Global Inter-Cell Routing Mesh<br/>(Cross-Cell Message & Call Relay)"]
    CellAF1 <--> Backbone
    CellUS1 <--> Backbone
    CellAS1 <--> Backbone
```

**Why Cell-Based Architecture is the ONLY way to reach 2.7B concurrent users:**
1. **Blast Radius Isolation:** If a bug, bad deploy, or hardware outage hits `Cell AF-04`, **99.8% of the world is completely unaffected**.
2. **Linear Horizontal Scaling:** Need 50M more users in West Africa? Stamp out 10 more identical cells using Terraform/Kubernetes—no database resharding required.
3. **Locality & Latency:** 80–90% of messages are between people in the same country/region—they stay inside the local region (`< 30 ms` round trip). Only cross-region chats traverse the private inter-cell backbone.
4. **Data Residency Compliance:** EU users' home cells live in EU regions (GDPR); regional laws are satisfied by design.

### 6.2 Wire Protocol Upgrade: Binary + QUIC / HTTP/3
At 54M messages/sec, JSON overhead (`{"type":"new_message","conversation_id":"..."}`) wastes **terabits/sec of bandwidth** and huge mobile battery/CPU.
- Replace JSON-over-WebSocket with **Protobuf / FlatBuffers** over **QUIC (HTTP/3)** or custom binary TCP framing (similar to Telegram's MTProto).
- **Benefits:**
  - **60–75% smaller payloads** (huge win on 3G/4G networks in emerging markets).
  - **0-RTT reconnection** on mobile when switching between Wi-Fi and cellular (QUIC connection migration keeps the session alive without a full TCP+TLS handshake!).
  - **No head-of-line blocking** when a single packet drops.

### 6.3 Global Directory & Contact Discovery at 4B Users
- A single `users` table cannot hold 4 billion rows.
- **Global User Directory:** Sharded by `hash(username)` (for `@handle` lookups) and `hash(phone_digits)` (for phonebook matching) across a distributed KV store (**FoundationDB / CockroachDB / DynamoDB Global Tables**), mapping `username` or `phone_hash` → `(user_id, home_cell_id)`.
- **Privacy-Preserving Contact Discovery:** Hash phone numbers with a rotating pepper / **Private Set Intersection (PSI)** or hardware enclaves (like Signal's SGX contact discovery) so the server matches contacts without storing raw address books.

### 6.4 Global Media & Voice/Video Calls at Planetary Scale
- **Content-Addressable Deduplicated Media:** Hash every uploaded file (`SHA-256` of encrypted/unencrypted blob where applicable); viral forwarded videos/images in channels are stored **once per region** and served from regional edge caches.
- **Multi-Region WebRTC SFU Mesh:** Deploy SFU/TURN nodes in 50+ global metros. Call signaling negotiates the closest edge node for each participant, and media rides private cloud backbone fiber between edges rather than the public internet.
- **Adaptive Bitrate & Low-Bandwidth Codecs:** Opus audio down to `8–16 kbps` for voice notes/calls on 2G/3G, AV1/HEVC for video, WebP/AVIF for images with progressive blurhash placeholders.

### 6.5 Multi-Region Reliability, Chaos & FinOps
- **Active-Active Cell Replicas:** Each cell replicates synchronously across 3 Availability Zones (AZs) and asynchronously to a standby region (`RPO < 1s`, `RTO < 30s`).
- **Backpressure & Graceful Degradation (Load Shedding):** Under extreme traffic spikes (e.g., New Year's Eve midnight):
  - Tier 0 (Never shed): 1-to-1 text messages, auth, emergency offline SMS.
  - Tier 1 (Throttle): Typing indicators, read receipts, online presence dots.
  - Tier 2 (Defer): Story views, media thumbnails, discovery feeds, analytics.
- **Unit Economics:** At 4B users, even **$0.01/user/month** = **$40M/month ($480M/year)** in cloud bills. Planetary-scale apps eventually transition from public cloud to **bare-metal / colocated edge hardware** (like WhatsApp and Telegram) to cut per-user infrastructure cost by 5–10×.

---

## 7. File-by-File Migration Map for MiniChat

This table maps your **exact current files** to how they evolve across stages:

| Current MiniChat File | Stage 1 (→ 500k) | Stage 2 (→ 10M) | Stage 3 (→ 2.7B) |
| :--- | :--- | :--- | :--- |
| `backend/app/main.py` | Gunicorn + Uvicorn workers; remove `--reload` (Redis rate limiting & distributed cleanup locks already built!) | Split WS endpoint out to Go/Rust gateway; keep REST API | Cell-scoped stateless API services |
| `backend/app/ws_manager.py` | Enable `REDIS_URL` (sharded `minichat:ws:u:{key}` already built!) | Replaced by Go/Rust Gateway + gRPC Session Router | Regional Edge PoP Gateways + QUIC/Binary |
| `backend/app/db/` | Add PgBouncer (`transaction` mode) + `DATABASE_CORE_READ_URL` replicas on the 3-tier DBs | Citus-sharded Postgres for metadata; ScyllaDB client for messages | Cell-local databases + Global Directory KV |
| `backend/app/cache.py` & `rate_limit.py` | Point `REDIS_URL` at managed Redis Cluster for shared cache, locks & rate limits | Add per-user token buckets & edge WAF rate limits | Regional Redis clusters per cell |
| `backend/app/routers/chats.py` | Paginate `GET /api/chats` (last msg preview only) + cursor history | Publish sends to Kafka; read history from ScyllaDB; hybrid channel fan-out | Cell-routed message pipeline + inter-cell mesh |
| `backend/app/routers/contacts.py` | Already upgraded (`phone_digits`, `phone_last9`, `pg_trgm`, `get_read_db`) | Move full-text search to OpenSearch/Meilisearch | Global sharded Directory + PSI contact matching |
| `backend/app/storage.py` | Presigned direct-to-S3 uploads + CloudFront CDN | Async media workers (thumbnails, HLS, waveforms) | Multi-region edge object caches + content dedup |
| `mobile/` & `web/` | Cursor pagination, offline SQLite cache, background sync | Binary/Protobuf framing, delta sync (`sync_cursor`), MLS E2EE | QUIC/HTTP3 transport, cell-aware endpoint discovery |

---

## 8. Immediate Next Steps (When Ready for Production Launch)

Before writing any Stage 2 or Stage 3 code, complete these **5 Stage 1 milestones** in order:
1. **Dockerize + Gunicorn/Uvicorn + PgBouncer + Redis** in a production `docker-compose.prod.yml` / Terraform stack.
2. **Slim down `GET /api/chats`** to return only the latest message preview per conversation and cursor-paginate `GET /api/chats/{id}/messages`.
3. **Audit all `async def` routes** in `backend/app/routers/` so zero blocking SQLAlchemy queries run directly on the asyncio event loop.
4. **Switch media uploads to presigned S3 URLs + CloudFront** so backend workers never buffer video/image uploads in RAM.
5. **Run a cloud k6 load test** (5k req/s + 50k–100k WebSockets) and tune based on real p99 metrics.
