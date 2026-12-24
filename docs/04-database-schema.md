# 4. Database Schema & Persistence

Mini Chat uses **PostgreSQL 14+** accessed through **SQLAlchemy 2.0** (`backend/app/database.py` and `backend/app/models.py`), with a reference DDL in `backend/001_chat.sql`.

---

## 4.1 Database Initialization & Migrations

- **Connection**: Configured via `DATABASE_URL` (defaults to `postgresql://postgres:postgres@localhost:5432/minichat` in `README.md` / `database.py`).
- **Fresh Setup / Reset**: `python3 backend/init_db.py` drops and recreates the `public` schema, runs `Base.metadata.create_all`, and seeds baseline organization data (**JI Holdings**, **JI Tech**, **JI Tour**, **JI Aid**, departments) plus the default user account.
- **Startup Schema Guards**: `lifespan` in `backend/app/main.py` runs `Base.metadata.create_all(bind=engine)` and executes idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS` statements for incremental columns (`two_step_pin_hash`, `qr_code`, `disappearing_seconds`, `expires_at`, `audio_waveform`, etc.).
- **Legacy Encryption Migration**: `backend/migrate_encrypt_messages.py` encrypts existing plaintext `Message.text`, `reply_snapshot`, and `Notification` fields using AES-256-GCM.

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
