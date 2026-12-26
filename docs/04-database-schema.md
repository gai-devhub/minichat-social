# 4. Database Schema & Persistence

Mini Chat uses **PostgreSQL 14+** accessed through **SQLAlchemy 2.0** (`backend/app/database.py` and `backend/app/models.py`), with a reference DDL in `backend/001_chat.sql`.

---

## 4.1 Database Initialization & Migrations

- **Connection**: Configured via `DATABASE_URL` (defaults to `postgresql://postgres:postgres@localhost:5432/minichat` in `README.md` / `database.py`).
- **Fresh Setup / Reset**: `python3 backend/init_db.py` drops and recreates the `public` schema, runs `Base.metadata.create_all`, and seeds baseline organization data (**JI Holdings**, **JI Tech**, **JI Tour**, **JI Aid**, departments) plus the default user account.
- **Startup Schema Guards**: `lifespan` in `backend/app/main.py` runs `Base.metadata.create_all(bind=engine)` and executes idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS` statements for incremental columns (`two_step_pin_hash`, `qr_code`, `disappearing_seconds`, `expires_at`, `audio_waveform`, etc.).
- **Legacy Encryption Migration**: `backend/migrate_encrypt_messages.py` encrypts existing plaintext `Message.text`, `reply_snapshot`, and `Notification` fields using AES-256-GCM.

### Schema Initialization & Startup Migration Pipeline

```mermaid
flowchart TD
    Start["Backend Boot (lifespan)"] --> CreateAll["Base.metadata.create_all(engine)"]
    CreateAll --> Alter["Idempotent ALTER TABLE ADD COLUMN IF NOT EXISTS"]
    Alter --> Backfill["Backfill users.phone_digits & users.phone_last9"]
    Backfill --> BTree["Create Composite & Phone B-Tree Indexes"]
    BTree --> Trgm{"pg_trgm Extension Available?"}
    Trgm -->|Yes| GinIdx["Create GIN Trigram Indexes on username & full_name"]
    Trgm -->|No| SkipTrgm["Log Info & Continue"]
    GinIdx --> Seed["Ensure Official @minichat Updates Channel Exists"]
    SkipTrgm --> Seed
    Seed --> Ready["Database Ready for Traffic"]
```

---

## 4.2 Entity-Relationship Overview

```mermaid
erDiagram
    Company ||--o{ Department : has
    Company ||--o{ UserAccount : employs
    Department ||--o{ UserAccount : groups

    UserAccount ||--o{ ActiveSession : owns
    UserAccount ||--o{ UserSecurityKey : has
    UserAccount ||--o| UserPreference : configures
    UserAccount ||--o| UserStatusSetting : configures
    UserAccount ||--o| UserDataSetting : configures

    Conversation ||--o{ ConversationMember : includes
    Conversation ||--o{ Message : contains
    Conversation ||--o{ CallSession : logs
    Conversation ||--o{ AgendaItem : links

    Message ||--o{ MessageReaction : receives
    Message ||--o{ MessageHiddenForUser : hidden_by

    UserAccount ||--o{ StatusStory : posts
    StatusStory ||--o{ StatusLike : receives
    StatusStory ||--o{ StatusComment : has
    StatusStory ||--o{ StatusView : tracked_by

    CoffeeMatchRun ||--o{ CoffeeMatchGroup : creates
    CoffeeMatchGroup ||--o{ CoffeeMatchParticipant : assigns
    CoffeeMatchGroup ||--o{ CoffeeMatchFeedback : collects
```

### Messaging, Contacts & Moderation Detail ER Diagram

```mermaid
erDiagram
    UserAccount {
        uuid id PK
        string username UK
        string phone_digits
        string phone_last9
        bool is_online
    }
    Contact {
        uuid id PK
        uuid user_id FK
        uuid contact_user_id FK
        string nickname
    }
    BlockedUser {
        uuid id PK
        uuid blocker_id FK
        uuid blocked_id FK
    }
    Conversation {
        uuid id PK
        string conversation_type
        string handle UK
        bool is_public
        string invite_code
        int disappearing_seconds
    }
    ConversationMember {
        uuid id PK
        uuid conversation_id FK
        uuid user_id FK
        string role
        bool is_muted
        datetime last_read_at
    }
    Message {
        uuid id PK
        uuid conversation_id FK
        uuid sender_id FK
        text text_encrypted
        jsonb reply_snapshot
        string media_url
        datetime expires_at
    }

    UserAccount ||--o{ Contact : owns
    UserAccount ||--o{ BlockedUser : blocks
    UserAccount ||--o{ ConversationMember : joins
    Conversation ||--o{ ConversationMember : has
    Conversation ||--o{ Message : stores
    UserAccount ||--o{ Message : sends
```

### Read / Write Database Routing & Connection Pooling

```mermaid
flowchart LR
    API["FastAPI Request Handlers"] --> Op{"Operation Type?"}
    Op -->|"Writes & Strong Reads (get_db)"| WritePool["Primary Pool (pool_size=40, max_overflow=60)"]
    Op -->|"Feeds & Discovery (get_read_db)"| ReadCheck{"DATABASE_READ_URL Set?"}
    ReadCheck -->|Yes| ReadPool["Read Replica Pool"]
    ReadCheck -->|No| WritePool

    WritePool --> PGB["PgBouncer (Production Transaction Pool)"]
    ReadPool --> PGB
    PGB --> Primary[("PostgreSQL Primary")]
    PGB --> Replicas[("PostgreSQL Read Replicas")]
    Primary -.->|Async Streaming Replication| Replicas
```

---

## 4.3 Complete Table / Model Inventory (`backend/app/models.py`)

### Organization & Users
| Model | Purpose | Key Fields |
| --- | --- | --- |
| `Company` | Operating companies under JI Holdings | `id`, `name`, `parent_company`, etc. |
| `Department` | Organizational departments | `id`, `company_id`, `name` |
| `UserAccount` | Core user profile & auth state | `id` (UUID), `username`, `email`, `password_hash`, `full_name`, `avatar_url`, `is_online`, `last_seen_at`, `two_step_verification`, `two_step_pin_hash`, `recovery_email`, `delete_account_away_for`, `coffee_matching_gender`, `qr_code` |
| `UserSecurityKey` | User security keys / E2EE metadata | `user_id`, key material |
| `ActiveSession` | Tracked login sessions & linked devices | `user_id`, `device_name`, `token`, `last_active_at` |
| `BlockedUser` | User-to-user block relationships | `blocker_id`, `blocked_id` |

### Authentication Flows
| Model | Purpose |
| --- | --- |
| `PasswordResetCode` | 6-digit password reset codes with `expires_at` and `is_used` |
| `PendingEmailRegistration` | Pre-registration email verification codes |
| `QRLoginSession` | Ephemeral QR login challenge & approval state for desktop linking |
| `LoginLinkCode` | Passwordless magic login-link codes |

### Messaging & Calls
| Model | Purpose | Key Fields |
| --- | --- | --- |
| `Conversation` | DM, group, AI, or coffee-break chat | `id`, `type`, `title`, `disappearing_seconds`, policies |
| `ConversationMember` | Membership & read-state per user | `conversation_id`, `user_id`, `role`, `last_read_at` |
| `Message` | Encrypted chat message | `id`, `conversation_id`, `sender_id`, `text` (`EncryptedText`), `reply_snapshot` (JSONB), `media_url`, `audio_waveform` (JSONB), `audio_duration`, `is_edited`, `is_pinned`, `is_deleted`, `expires_at` |
| `MessageReaction` | Emoji reactions on messages | `message_id`, `user_id`, `emoji` |
| `MessageHiddenForUser` | Per-user "delete for me" visibility | `message_id`, `user_id` |
| `CallSession` | Voice/video call metadata & duration | `conversation_id`, `caller_id`, `call_type`, `status`, timestamps |

### Status Stories
| Model | Purpose |
| --- | --- |
| `StatusStory` | 24-hour text, image, video, or audio story with typography/color metadata and `expires_at` |
| `StatusLike` | Story likes |
| `StatusComment` | Story comments |
| `StatusView` | Story view tracking |

### Management Announcements
| Model | Purpose |
| --- | --- |
| `ManagementAnnouncement` | Company/team announcements (`heading`, `context`, `audience`, `likes_count`, `views_count`, `expires_at`) |
| `ManagementAnnouncementLike` | Announcement likes |
| `ManagementAnnouncementView` | Unique view tracking (`uq_management_announcement_view`) |
| `ManagementAnnouncementFile` | Attached files (`url`, filename/metadata) |

### Agenda & Coffee Breaks
| Model | Purpose |
| --- | --- |
| `AgendaItem` | Scheduled meetings/events, optionally linked to `conversation_id` |
| `CoffeeBreak` | Coffee break scheduling records |
| `CoffeeMatchRun` | Weekly matching execution record |
| `CoffeeMatchGroup` | Matched pair or trio linked to a temporary group conversation |
| `CoffeeMatchParticipant` | Participant RSVP/acceptance state |
| `CoffeeMatchFeedback` | Post-match rating, comments, and meet-again preference |
| `CoffeeFeedback` | General coffee feedback |

### Notifications & User Preferences
| Model | Purpose |
| --- | --- |
| `Notification` | Encrypted-at-rest user notifications with `is_read` |
| `UserPreference` | UI/app preferences (theme, language, etc.) |
| `UserStatusSetting` | Story privacy & visibility settings |
| `UserDataSetting` | Auto-download rules, `low_data_mode`, `media_upload_quality`, `max_cache_size_mb`, `keep_media_period` |
