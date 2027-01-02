# 4. Database Schema & Persistence

Mini Chat uses a **Three-Tier PostgreSQL 14+ Architecture** accessed through **SQLAlchemy 2.0** (`backend/app/db/` and `backend/app/models/`), with per-tier initialization scripts in `backend/sql/`:

1. **Tier 1 — Core Master DB (`minichat_core_db`, `CoreBase`):** 17 tables in `backend/app/models/core_models.py` (conversations, messages, reactions, notifications, AI chats, stories, notes, highlights, reels) + optional read replica (`DATABASE_CORE_READ_URL`).
2. **Tier 2 — App / Users DB (`minichat_users_db`, `UsersBase`):** 15 tables in `backend/app/models/user_models.py` (users, contacts, blocks, sessions, security keys, OTP/QR auth, preferences, settings, offline quotas).
3. **Tier 3 — Analytics / Logs DB (`minichat_analytics_db`, `AnalyticsBase`):** 4 tables in `backend/app/models/analytics_models.py` (engagement events, interest profiles, story views, call sessions).

---

## 4.1 Database Initialization & Migrations

- **Connections**: Configured via `DATABASE_CORE_URL`, `DATABASE_USERS_URL`, and `DATABASE_ANALYTICS_URL` (with optional `DATABASE_CORE_READ_URL` read replica, and automatic fallback to legacy `DATABASE_URL` when a tier URL is omitted). Multi-bind `SessionLocal` automatically routes every ORM model to its tier's engine, and dedicated dependencies (`get_core_db`, `get_core_read_db`, `get_users_db`, `get_analytics_db`) target individual tiers directly.
- **SQL Init Scripts**: `backend/sql/00_init_core.sql`, `backend/sql/01_init_users.sql`, and `backend/sql/02_init_analytics.sql` enable required PostgreSQL extensions (`uuid-ossp`, `pg_trgm`) per tier.
- **Fresh Setup / Reset**: `python3 backend/init_db.py` drops and recreates `public` across all three tier databases, re-enables extensions, runs `create_all_tables()`, and seeds `@minichat`.
- **Single-DB to Three-Tier Migration**: `python3 backend/scripts/migrate_to_three_tier_db.py` idempotently copies data from a legacy single database into the three tier databases using `ON CONFLICT DO NOTHING`.
- **Startup Schema Guards**: `lifespan` in `backend/app/main.py` runs `create_all_tables()` and executes idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` and composite/GIN index statements on each tier's engine (`core_engine`, `users_engine`, `analytics_engine`).
- **Legacy Encryption Migration**: `backend/scripts/migrate_encrypt_messages.py` encrypts existing plaintext `Message.text`, `reply_snapshot`, and `Notification` fields on `minichat_core_db` using AES-256-GCM.

### Schema Initialization & Startup Migration Pipeline

```drawio
<mxfile>
  <diagram id="okC699Gy3_fR39KWFwBV" name="Page-1">
    <mxGraphModel dx="911" dy="1253" grid="1" gridSize="10" guides="1" tooltips="0" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="850" pageHeight="1100" math="0" shadow="0">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
        <UserObject label="" mermaidData="{&#xa;  &quot;data&quot;: &quot;flowchart TD\n    Start[\&quot;Backend Boot (lifespan)\&quot;] --&gt; CreateAll[\&quot;Base.metadata.create_all(engine)\&quot;]\n    CreateAll --&gt; Alter[\&quot;Idempotent ALTER TABLE ADD COLUMN IF NOT EXISTS\&quot;]\n    Alter --&gt; Backfill[\&quot;Backfill users.phone_digits &amp; users.phone_last9\&quot;]\n    Backfill --&gt; BTree[\&quot;Create Composite &amp; Phone B-Tree Indexes\&quot;]\n    BTree --&gt; Trgm{\&quot;pg_trgm Extension Available?\&quot;}\n    Trgm --&gt;|Yes| GinIdx[\&quot;Create GIN Trigram Indexes on username &amp; full_name\&quot;]\n    Trgm --&gt;|No| SkipTrgm[\&quot;Log Info &amp; Continue\&quot;]\n    GinIdx --&gt; Seed[\&quot;Ensure Official @minichat Updates Channel Exists\&quot;]\n    SkipTrgm --&gt; Seed\n    Seed --&gt; Ready[\&quot;Database Ready for Traffic\&quot;]&quot;,&#xa;  &quot;config&quot;: null&#xa;}" id="22">
          <mxCell connectable="0" parent="1" style="group;transparentBounds=1;editIcon=1;lockedGroup=0;groupPadding=10;" vertex="1">
            <mxGeometry as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Backend Boot (lifespan)" mermaidId="n:Start" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Backend Boot (lifespan)" id="2">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="230" x="304" y="10" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Base.metadata.create_all(engine)" mermaidId="n:CreateAll" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Base.metadata.create_all(engine)" id="3">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="305" x="267" y="114" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Idempotent ALTER TABLE ADD COLUMN IF NOT EXISTS" mermaidId="n:Alter" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Idempotent ALTER TABLE ADD COLUMN IF NOT EXISTS" id="4">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="440" x="199" y="218" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Backfill users.phone_digits &amp; users.phone_last9" mermaidId="n:Backfill" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Backfill users.phone_digits &amp; users.phone_last9" id="5">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="402" x="218" y="322" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Create Composite &amp; Phone B-Tree Indexes" mermaidId="n:BTree" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Create Composite &amp; Phone B-Tree Indexes" id="6">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="362" x="238" y="426" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="pg_trgm Extension Available?" mermaidId="n:Trgm" mermaidBaseStyle="rhombus;html=1;strokeWidth=1;whiteSpace=wrap;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="pg_trgm Extension Available?" id="7">
          <mxCell parent="22" style="rhombus;html=1;strokeWidth=1;whiteSpace=wrap;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="347" width="347" x="246" y="530" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Create GIN Trigram Indexes on username &amp; full_name" mermaidId="n:GinIdx" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Create GIN Trigram Indexes on username &amp; full_name" id="8">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="445" x="10" y="946" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Log Info &amp; Continue" mermaidId="n:SkipTrgm" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Log Info &amp; Continue" id="9">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="202" x="505" y="946" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Ensure Official @minichat Updates Channel Exists" mermaidId="n:Seed" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Ensure Official @minichat Updates Channel Exists" id="10">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="416" x="211" y="1050" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="Database Ready for Traffic" mermaidId="n:Ready" mermaidBaseStyle="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" mermaidBaseValue="Database Ready for Traffic" id="11">
          <mxCell parent="22" style="html=1;whiteSpace=wrap;strokeWidth=1;fillColor=light-dark(#ECECFF,#1f2020);strokeColor=light-dark(#9370DB,#cccccc);fontColor=light-dark(#333333,#cccccc);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontSize=16;" vertex="1">
            <mxGeometry height="54" width="249" x="295" y="1154" as="geometry" />
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:Start-&gt;CreateAll#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="" id="12">
          <mxCell edge="1" parent="22" source="2" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" target="3">
            <mxGeometry relative="1" as="geometry">
              <Array as="points" />
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:CreateAll-&gt;Alter#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="" id="13">
          <mxCell edge="1" parent="22" source="3" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" target="4">
            <mxGeometry relative="1" as="geometry">
              <Array as="points" />
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:Alter-&gt;Backfill#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="" id="14">
          <mxCell edge="1" parent="22" source="4" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" target="5">
            <mxGeometry relative="1" as="geometry">
              <Array as="points" />
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:Backfill-&gt;BTree#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="" id="15">
          <mxCell edge="1" parent="22" source="5" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" target="6">
            <mxGeometry relative="1" as="geometry">
              <Array as="points" />
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:BTree-&gt;Trgm#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="" id="16">
          <mxCell edge="1" parent="22" source="6" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" target="7">
            <mxGeometry relative="1" as="geometry">
              <Array as="points" />
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="Yes" mermaidId="e:Trgm-&gt;GinIdx#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);html=1;fontSize=16;labelBackgroundColor=light-dark(#E8E8E88D,#2a2a2a8D);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontColor=light-dark(#333333,#cccccc);exitX=0.05;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="Yes" id="17">
          <mxCell edge="1" parent="22" source="7" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);html=1;fontSize=16;labelBackgroundColor=light-dark(#E8E8E88D,#2a2a2a8D);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontColor=light-dark(#333333,#cccccc);exitX=0.05;exitY=1;entryX=0.5;entryY=0;" target="8">
            <mxGeometry relative="1" as="geometry">
              <Array as="points">
                <mxPoint x="233" y="912" />
              </Array>
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="No" mermaidId="e:Trgm-&gt;SkipTrgm#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);html=1;fontSize=16;labelBackgroundColor=light-dark(#E8E8E88D,#2a2a2a8D);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontColor=light-dark(#333333,#cccccc);exitX=0.95;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="No" id="18">
          <mxCell edge="1" parent="22" source="7" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);html=1;fontSize=16;labelBackgroundColor=light-dark(#E8E8E88D,#2a2a2a8D);fontFamily=Trebuchet MS,Verdana,Arial,sans-serif;fontColor=light-dark(#333333,#cccccc);exitX=0.95;exitY=1;entryX=0.5;entryY=0;" target="9">
            <mxGeometry relative="1" as="geometry">
              <Array as="points">
                <mxPoint x="606" y="912" />
              </Array>
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:GinIdx-&gt;Seed#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.27;entryY=0;" mermaidBaseValue="" id="19">
          <mxCell edge="1" parent="22" source="8" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.27;entryY=0;" target="10">
            <mxGeometry relative="1" as="geometry">
              <Array as="points">
                <mxPoint x="233" y="1025" />
              </Array>
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:SkipTrgm-&gt;Seed#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.73;entryY=0;" mermaidBaseValue="" id="20">
          <mxCell edge="1" parent="22" source="9" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.73;entryY=0;" target="10">
            <mxGeometry relative="1" as="geometry">
              <Array as="points">
                <mxPoint x="606" y="1025" />
              </Array>
            </mxGeometry>
          </mxCell>
        </UserObject>
        <UserObject label="" mermaidId="e:Seed-&gt;Ready#0" mermaidBaseStyle="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" mermaidBaseValue="" id="21">
          <mxCell edge="1" parent="22" source="10" style="curved=1;startArrow=none;endArrow=block;endSize=7;strokeColor=light-dark(#333333,#cccccc);exitX=0.5;exitY=1;entryX=0.5;entryY=0;" target="11">
            <mxGeometry relative="1" as="geometry">
              <Array as="points" />
            </mxGeometry>
          </mxCell>
        </UserObject>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>

```

---

## 4.2 Entity-Relationship Overview

```mermaid
erDiagram
    Company ||--o{ Department : has
    UserAccount ||--o{ Contact : connects
    UserAccount ||--o{ BlockedUser : blocks
    UserAccount ||--o{ ActiveSession : owns
    UserAccount ||--o{ UserSecurityKey : has
    UserAccount ||--o| UserPreference : configures
    UserAccount ||--o| UserStatusSetting : configures
    UserAccount ||--o| UserDataSetting : configures
    UserAccount ||--o| UserBackupSetting : configures
    UserAccount ||--o{ UserOfflineQuota : tracks

    Conversation ||--o{ ConversationMember : includes
    Conversation ||--o{ Message : contains
    Conversation ||--o{ CallSession : logs

    Message ||--o{ MessageReaction : receives
    Message ||--o{ MessageHiddenForUser : hidden_by

    UserAccount ||--o{ StatusStory : posts
    UserAccount ||--o{ UserNote : shares
    StatusStory ||--o{ StatusLike : receives
    StatusStory ||--o{ StatusComment : has
    StatusStory ||--o{ StatusView : tracked_by

    UserAccount ||--o{ Reel : publishes
    Reel ||--o{ ReelLike : receives
    Reel ||--o{ ReelComment : has
    Reel ||--o{ ReelRepost : reposted_by
    Reel ||--o{ ReelSave : saved_by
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

## 4.3 Complete Table / Model Inventory (36 Models in `backend/app/models/`)

### Users, Social Graph & Security
| Model | Table | Purpose & Key Fields |
| --- | --- | --- |
| `UserAccount` | `users` | Core user profile & auth state (`id`, `username`, `email`, `phone`, `phone_digits`, `phone_last9`, `password_hash`, `full_name`, `avatar_url`, `cover_url`, `bio`, `location`, `is_online`, `availability_status`, `last_seen_at`, `two_step_verification`, `two_step_pin_hash`, `recovery_email`, `delete_account_away_for`, `qr_code`, `social_links`, `education`, `interests`) |
| `Contact` | `contacts` | Social contact relationships (`user_id`, `contact_user_id`, `nickname`, `is_favorite`) |
| `BlockedUser` | `blocked_users` | User-to-user block relationships (`blocker_id`, `blocked_id`) |
| `UserSecurityKey` | `user_security_keys` | Passkeys / hardware security key credentials |
| `ActiveSession` | `active_sessions` | Tracked login sessions & linked devices (`user_id`, `device_name`, `platform`, `last_active_at`) |

### Authentication Flows
| Model | Table | Purpose |
| --- | --- | --- |
| `AuthOtpChallenge` | `auth_otp_challenges` | 6-digit email/phone OTP login & signup challenges (hashed code, attempts, expiry) |
| `PendingEmailRegistration` | `pending_email_registrations` | Pre-registration email verification codes |
| `PasswordResetCode` | `password_reset_codes` | 6-digit password reset codes with `expires_at` and `is_used` |
| `QRLoginSession` | `qr_login_sessions` | Ephemeral QR login challenge & approval state for desktop/web linking |
| `LoginLinkCode` | `login_link_codes` | Passwordless magic login-link codes |

### Messaging, Ephemeral Media, Calls & Offline Quota
| Model | Table | Purpose & Key Fields |
| --- | --- | --- |
| `Conversation` | `conversations` | DM (`direct`), group (`group`), broadcast channel (`channel`), or Saved Messages (`saved`) with `handle`, `invite_code`, `is_public`, `disappearing_seconds`, `allow_comments`, policies |
| `ConversationMember` | `conversation_members` | Membership & per-user state (`role`, `is_muted`, `is_pinned`, `is_archived`, `is_request`, `folder`, `unread_count`, `last_read_at`) |
| `Message` | `messages` | Encrypted chat message (`text` via `EncryptedText`, `reply_snapshot`, `media_url`, `media_type`, `audio_waveform`, `audio_duration`, `poll_data`, `location_data`, `is_edited`, `is_pinned`, `is_deleted`, `ephemeral_views_used`, `expires_at`) |
| `MessageReaction` | `message_reactions` | Emoji reactions on messages |
| `MessageHiddenForUser` | `message_hidden_for_users` | Per-user "delete for me" visibility |
| `CallSession` | `call_sessions` | Voice/video call metadata, status & duration |
| `UserOfflineQuota` | `user_offline_quotas` | Monthly offline emergency text quota tracking (`250/month` on mobile) |

### Status Stories, Notes & Discovery
| Model | Table | Purpose |
| --- | --- | --- |
| `StatusStory` | `status_stories` | Ephemeral text, photo, video, or audio story with typography/color metadata and `expires_at` |
| `StatusLike` | `status_likes` | Story likes |
| `StatusComment` | `status_comments` | Story comments |
| `StatusView` | `status_views` | Story view tracking |
| `UserNote` | `user_notes` | 24-hour short status notes (up to 120 chars) |
| `StoryHighlight` | `story_highlights` | Saved profile story highlights |
| `UserInterestProfile` | `user_interest_profiles` | User topic/interest weights for feed ranking |
| `UserEngagementEvent` | `user_engagement_events` | Implicit engagement signals for personalized discovery |

### Reels (Vertical Short-Form Video)
| Model | Table | Purpose |
| --- | --- | --- |
| `Reel` | `reels` | Short-form vertical video posts with caption, topic tags, audio/video metadata & counters |
| `ReelLike` | `reel_likes` | Reel likes |
| `ReelComment` | `reel_comments` | Reel comments |
| `ReelRepost` | `reel_reposts` | Reel reposts |
| `ReelSave` | `reel_saves` | Saved/bookmarked reels |

### AI, Notifications, Backups & User Preferences
| Model | Table | Purpose |
| --- | --- | --- |
| `AiConversation` | `ai_conversations` | Persisted AI assistant chat history per user |
| `Notification` | `notifications` | Encrypted-at-rest user notifications with `is_read` |
| `UserPreference` | `user_preferences` | UI/app preferences (theme, language, etc.) |
| `UserStatusSetting` | `user_status_settings` | Story lifetime, audience privacy & interaction settings |
| `UserDataSetting` | `user_data_settings` | Auto-download rules, `low_data_mode`, `media_upload_quality`, `keep_media_period` |
| `UserBackupSetting` | `user_backup_settings` | Encrypted cloud backup provider, frequency & E2E secret metadata |
