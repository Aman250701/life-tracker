# Life Tracker — Architecture & Implementation Plan

> [!NOTE]
> **Status: Approved — Starting Milestone M0.** Updated to use **NeonDB Postgres Free + Self-Managed NestJS Auth** (eliminates Supabase's 7-day inactivity pause), **npm workspaces**, **INR / metric** defaults, **`birthday_52`** default grid mode, **RAM-only** vault key default, bundled **Natural Earth GeoJSON + optional MapLibre tiles** for travel maps, and **`C:\dev\PersonalLifeTracker`** as the clean local working directory.

---

## 1. System Architecture

### 1.1 High-Level Component Topology

```mermaid
flowchart LR
  subgraph Browser["Browser Client (Trusted While Unlocked)"]
    UI["React + Vite + TypeScript UI"]
    Crypto["Crypto Engine (Web Crypto + Argon2id WASM)"]
    Store["In-Memory Decrypted Store + Search Index"]
    Cache["IndexedDB (Ciphertext-Only Cache)"]
    UI <--> Store
    Store <--> Crypto
    Crypto <--> Cache
  end

  subgraph Vercel["Vercel (Static Hosting)"]
    SPA["Built SPA Bundle + Strict CSP Headers"]
  end

  subgraph Render["Render (API Hosting)"]
    API["NestJS REST API (/api/v1)"]
    Guard["JWT Access Guard + Rotating Refresh Sessions"]
    Val["Strict DTO Validation (Reject Unknown Fields)"]
    API --- Guard
    API --- Val
  end

  subgraph Neon["NeonDB Serverless Postgres (Free Tier)"]
    PG["PostgreSQL 16/17 (Prisma ORM, Ciphertext Only)"]
    Pooler["Neon Pooler (-pooler runtime / direct migrate)"]
    PG --- Pooler
  end

  subgraph MapTiles["Map Layer (Privacy-First)"]
    Geo["Bundled Natural Earth GeoJSON (Default World View)"]
    Tiles["Optional MapLibre Vector/Raster Tiles (City Zoom)"]
  end

  SPA -->|"HTTPS (Initial Load)"| Browser
  UI -->|"HTTPS + Bearer JWT (Ciphertext Payloads)"| API
  API -->|"Prisma Parameterized Queries"| Pooler
  UI -->|"Local Read (Zero Leakage)"| Geo
  UI -.->|"Opt-In Tile Fetch (See Threat Model T10)"| Tiles
```

### 1.2 Core Architectural Principles

1. **Zero-Knowledge Boundary**: Authentication (**Account Login Password / future OAuth**) and Encryption (**Vault Passphrase**) are completely decoupled. The Vault Passphrase, Recovery Key, Vault Master Key (VMK), and plaintext sensitive payloads never leave the browser.
2. **All Life Periods Supported Equally**: Every era and week from **birth to the configurable future horizon** supports full journaling, milestones, health, finance, habits, travel, media, goals, and retrospectives. Periods like "B.Tech" are simply user-defined `LifeEra` entries — nothing in the schema or UI restricts historical records to a specific era.
3. **Client-Side Aggregation & Search**: A single person's entire 80-year dataset is tiny:
   - 80 years ≈ 4,174 weeks (~8–10 MB if every single week has a rich journal entry).
   - 10,000 finance transactions ≈ 3 MB; 5,000 health metrics ≈ 1.3 MB; 2,000 media/travel items ≈ 1 MB.
   - Total lifetime dataset ≈ **5–20 MB** raw (~1–4 MB gzipped). This makes **client-side decryption, in-memory search (MiniSearch/FlexSearch), Recharts analytics, retrospective roll-ups, and map pin clustering** instantaneous while preserving true zero-knowledge encryption.
4. **Coarse Indexing + Ciphertext-Only Delta Sync**: Records keep only minimal structural columns plaintext (`id`, `user_id`, `period_key`, `occurred_year`, `sync_seq`, `version`, `deleted_at`) so the server supports windowed loading, delta sync, optimistic concurrency, and tombstones without inspecting content.
5. **Client-Generated UUIDs (v7 or v4)**: Clients generate record IDs *before* encrypting so `recordId` is cryptographically bound into AES-256-GCM **AAD (Additional Authenticated Data)** on the very first `POST`/`PUT`.
6. **Strict User Isolation**: Every Prisma query is scoped by verified `req.user.id`, enforced via service helpers and automated cross-user e2e tests; `userId` is also bound into every record's client-side AES-GCM AAD.

### 1.3 Proposed Monorepo Layout

```text
PersonalLifeTracker/
├── apps/
│   ├── web/                    # React + Vite + TypeScript + Tailwind + shadcn/ui
│   └── api/                    # Node.js + NestJS + TypeScript + Prisma
├── packages/
│   ├── crypto/                 # Pure TS E2EE library (Argon2id, HKDF, AES-GCM, AAD, Envelope v1)
│   ├── contracts/              # Shared Zod schemas, API DTO types, Life-in-Weeks math helpers
│   └── config/                 # Shared tsconfig, eslint presets
├── prisma/                     # Or inside apps/api/prisma/ (schema, migrations, RLS SQL)
├── docker-compose.yml          # Local PostgreSQL 16 for development & integration tests
└── package.json                # npm workspaces
```

> [!NOTE]
> **Windows / OneDrive Tip:** Your target path is inside `OneDrive\Desktop\...`. Syncing `node_modules` and build caches via OneDrive frequently causes slow installs, file-lock errors (`EPERM`), and wasted bandwidth. If you keep the repo there, consider moving the project folder outside OneDrive (e.g., `C:\dev\PersonalLifeTracker`) or configuring OneDrive/build output exclusions before running package installs.

### 1.4 Deployment Topology & Platform Notes

| Layer | Host (Free Tier) | Key Operational Notes |
| --- | --- | --- |
| **Frontend** | Vercel Hobby | Static Vite SPA build; configure strict `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and SPA fallback rewrites in `vercel.json`. |
| **Backend** | Render Free Web Service | NestJS Node 22 LTS. Spins down when idle (30–50s cold start on first request — show graceful "Waking API..." banner while cached ciphertext remains readable). |
| **Database** | **NeonDB Postgres Free** *(Selected — zero 7-day pauses)* | **1 GB DB**, **100 CU-hrs/month**, 10 branches, scales to zero after 5 min idle and **auto-wakes in ~1s** on the next query. Use pooled URL (`-pooler`) for runtime `DATABASE_URL` and direct URL for `DIRECT_URL` (`prisma migrate deploy`). |
| **Auth** | **Self-Managed Auth inside NestJS** *(Backed by NeonDB)* | Zero external auth dependency and zero 7-day pauses. Argon2id password hashes, short-lived JWT access tokens (15m), rotating SHA-256-hashed opaque refresh tokens with reuse detection, and `oauth_accounts` table ready for Google/GitHub OAuth2 PKCE linking. *(Alternative noted: Neon also offers Managed Better Auth if you ever prefer hosted OAuth UI.)* |

#### Supabase Free vs. NeonDB Free — Decision

| Criterion | Supabase Free | NeonDB Postgres Free |
| --- | --- | --- |
| **DB Storage** | **500 MB** / project | **1 GB** / project (2× larger; 100 projects) |
| **Inactivity Behavior** | **Pauses after 7 days** of low activity (manual dashboard click to restore) | **Scales to zero after 5 min**, **auto-wakes in ~1s** (never requires manual unpause) |
| **DB Branching** | No (free tier) | **Yes** (10 branches / project for safe migration testing) |
| **Built-in Auth** | 50k MAU (also pauses after 7 days) | Managed Better Auth available, or self-managed NestJS auth inside Postgres (chosen) |

**Final Decision: NeonDB Postgres Free + Self-Managed NestJS Auth.**
Using NeonDB for the DB while keeping Supabase Auth would still pause Auth after 7 days. Moving Auth into NestJS + NeonDB eliminates every manual pause, removes the synthetic-email hack needed for username logins, keeps local Docker Postgres tests 100% identical to production, and keeps zero vendor lock-in.

#### Username + Password Now, OAuth Later (NestJS Auth Design)

- Native lowercase unique `username` + **Argon2id** password hash (`auth_credentials`) — zero synthetic emails, zero external auth pauses.
- **Sessions**:
  - `POST /api/v1/auth/signup` and `POST /api/v1/auth/login` (strictly rate-limited, no request-body logging, identical generic `401 Invalid username or password` on miss).
  - Returns short-lived signed JWT `accessToken` (**15 min**, held in RAM) + opaque CSPRNG `refreshToken` (stored SHA-256-hashed in `auth_sessions` with `familyId`).
  - `POST /api/v1/auth/refresh` rotates the refresh token atomically. If a **previously rotated** token is ever replayed, the entire `familyId` is immediately revoked (theft/reuse detection).
  - Why Bearer + JSON rotation instead of cross-site cookies? Because `*.vercel.app` and `*.onrender.com` are different eTLD+1 sites, modern browsers block third-party cookies, and Vercel rewrites can time out during Render free-tier cold starts. Calling Render directly with strict CSP + short-lived access tokens + rotating refresh tokens works reliably across all browsers.
- **Adding OAuth later (zero data loss, same `user_id`):**
  - `oauth_accounts` (`user_id`, `provider`, `provider_subject`, unique `(provider, provider_subject)`) is modeled from day 1.
  - Later, add standard OAuth 2.0 + PKCE endpoints (`/auth/oauth/:provider/start`, `/callback`, and authenticated `/auth/oauth/:provider/link`). Linking attaches the Google/GitHub subject directly to the existing `user_id`, unlocking the exact same encrypted vault.
  - **Note on separation:** Only the *login* password transits NestJS during signup/login; the **Vault Passphrase** and **VMK** still never leave the browser.

### 1.5 Zero-Knowledge Cryptographic Architecture

```mermaid
flowchart TD
  PW["Vault Passphrase (Memorized, Never Leaves Browser)"] -->|"Argon2id (m=64MiB, t=3, p=1 + random 32B kdf_salt)"| KEK["KEK (256-bit AES-GCM)"]
  RK["Recovery Key (256-bit Random, Shown Once Offline)"] -->|"HKDF-SHA256 (recovery_kdf_salt)"| RKEK["Recovery KEK (256-bit AES-GCM)"]

  VMK["Vault Master Key / VMK (Random 256-bit Key)"]
  KEK -->|"Wraps with random 12B IV + AAD"| EVMK["encrypted_vmk (Stored in DB)"]
  RKEK -->|"Wraps with random 12B IV + AAD"| REVMK["recovery_encrypted_vmk (Stored in DB)"]

  VMK -->|"HKDF-SHA256 (salt=16B random per write, info='lt-v1:table:userId')"| REK["Per-Record Encryption Key"]
  REK -->|"AES-256-GCM (random 12B IV, AAD)"| CT["Ciphertext Envelope JSONB (Stored in DB)"]
```

- **Ciphertext Envelope (versioned JSONB)**:
  ```json
  {
    "v": 1,
    "alg": "A256GCM",
    "kdf": "HKDF-SHA256",
    "kv": 1,
    "salt": "<base64url 16 bytes>",
    "iv": "<base64url 12 bytes>",
    "ct": "<base64url ciphertext + 16-byte GCM auth tag>"
  }
  ```
- **AAD (Additional Authenticated Data)** — canonical UTF-8 byte sequence bound into every AES-GCM tag:
  ```text
  lt-aad-v1|{userId}|{tableName}|{recordId}|{fieldName}|kv={keyVersion}
  ```
  This prevents a compromised server from swapping a ciphertext from one record, field, table, or user into another without GCM authentication failing immediately in the browser.
- **VMK Storage in Browser**: Held in memory only by default (`extractable: false` `CryptoKey` after unwrap). Automatically cleared on manual Lock, inactivity timeout (configurable, default 15 min), and tab close/reload. *Optional opt-in tradeoff (off by default)*: persisting a non-extractable `CryptoKey` in IndexedDB survives page reloads (still vulnerable to XSS, so explicitly flagged to the user).
- **Passphrase Change vs. Full Re-Keying**:
  - *Passphrase Change*: Only re-wraps `VMK` under the new `KEK` (instant, zero record re-encryption).
  - *Recovery Key Rotation*: Only re-wraps `VMK` under the new `Recovery KEK`.
  - *Full VMK Compromise Rotation*: Increment `key_version`, decrypt & re-encrypt records in batched transactions client-side, upload via `/vault/rekey/batch`.
- **Argon2id Implementation**: Web Crypto API does not natively expose Argon2id, so `packages/crypto` uses a pinned, audited WASM implementation (`hash-wasm` or equivalent) with KDF parameters stored per user in `user_key_envelopes` so parameters can be upgraded over time.
- **Life-in-Weeks Math Contract**:
  - Pure utility in `packages/contracts`:
    - Supports two display modes from the same encrypted `birthDate` + `horizonYears` (e.g., 85 or 90):
      1. **`birthday_52` (default visual grid)**: 1 row = 1 exact year of age (`age = 0..horizon`), 52 columns (week 52 absorbs the extra 1–2 calendar days so every row starts on the user's birthday).
      2. **`iso_calendar` (calendar alignment)**: ISO-8601 week rows (handles 53-week years explicitly).
    - Canonical storage key for weekly journals, goals, and retrospectives is **ISO calendar week** (`YYYY-Www`, e.g. `2019-W32`), with deterministic client-side mapping onto grid cells. `birthDate` is **encrypted** inside `user_profiles.encrypted_profile` so the database never stores your birth date or exact age.

---

## 2. Database Schema (PostgreSQL + Prisma)

### 2.1 Data Classification (Plaintext vs. Encrypted)

| Classification | Fields | Rationale |
| --- | --- | --- |
| **Plaintext Structural** | `id` (UUID), `user_id` (UUID), `sync_seq` (BigInt), `version` (Int), `period_key` (coarse: `2026`, `2026-12`, `2026-W51`, `2026-12-20`), `occurred_year` (SmallInt), `date_precision`, `sort_order`, `is_archived`, `deleted_at`, `created_at`, `updated_at` | Required for indexing, delta sync, range queries, optimistic locking, and soft-delete tombstones. |
| **Always Encrypted (`JSONB`)** | Birth date, display name, horizon, life era titles/descriptions, milestone details, journal titles/bodies/moods/tags, goal titles/progress/status/descriptions, health `kind`/values/units/labs/medications/notes, finance account names/amounts/currencies/merchants/categories/budgets/net-worth, habit names/targets/check-in values & notes, trip names/cities/countries/`lat`/`lng`, media titles/authors/reviews/ratings/status, retrospective summaries/snapshots, cross-entity links | Zero plaintext exposure on server, database backups, logs, or Supabase dashboards. |
| **No Server-Side `entity_links` Table** | Links live inside `encrypted_payload.links[]` | Prevents leaking sensitive correlations (e.g., linking a journal entry UUID to a medical record UUID). |

### 2.2 Entity-Relationship Diagram

```mermaid
erDiagram
  USER_PROFILES ||--|| USER_KEY_ENVELOPES : "has vault"
  USER_PROFILES ||--o{ AUTH_SESSIONS : "holds refresh sessions"
  USER_PROFILES ||--o{ OAUTH_ACCOUNTS : "links OAuth (future)"
  USER_PROFILES ||--o{ ENCRYPTION_AUDIT_EVENTS : "logs"
  USER_PROFILES ||--o{ DOMAIN_CONFIGS : "configures"
  USER_PROFILES ||--o{ LIFE_ERAS : "defines"
  USER_PROFILES ||--o{ LIFE_MILESTONES : "marks"
  USER_PROFILES ||--o{ JOURNAL_ENTRIES : "writes"
  USER_PROFILES ||--o{ GOALS : "sets"
  GOALS ||--o{ GOALS : "parent_goal_id"
  GOALS ||--o{ GOAL_CHECK_INS : "tracks"
  USER_PROFILES ||--o{ HEALTH_RECORDS : "logs"
  USER_PROFILES ||--o{ FINANCE_ACCOUNTS : "owns"
  USER_PROFILES ||--o{ FINANCE_CATEGORIES : "defines"
  USER_PROFILES ||--o{ FINANCE_TRANSACTIONS : "records"
  USER_PROFILES ||--o{ FINANCE_BUDGETS : "plans"
  USER_PROFILES ||--o{ FINANCE_NET_WORTH_SNAPSHOTS : "snapshots"
  USER_PROFILES ||--o{ HABITS : "tracks"
  HABITS ||--o{ HABIT_LOGS : "logs"
  USER_PROFILES ||--o{ TRIPS : "takes"
  TRIPS ||--o{ TRIP_STOPS : "contains"
  USER_PROFILES ||--o{ MEDIA_ITEMS : "catalogs"
  MEDIA_ITEMS ||--o{ MEDIA_SESSIONS : "logs"
  USER_PROFILES ||--o{ RETROSPECTIVES : "writes"
  USER_PROFILES ||--o{ ENCRYPTED_ATTACHMENTS : "stores (M10)"
```

### 2.3 Prisma Schema Blueprint

> Uses a Postgres sequence (`sync_seq`) populated via DB trigger or `nextval('sync_seq')` inside Prisma transactions so delta sync (`sync_seq > cursor`) never drops concurrent same-millisecond writes.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

enum DatePrecision {
  EXACT
  MONTH
  YEAR
  DECADE
  UNKNOWN
}

enum JournalPeriodType {
  WEEKLY
  DAILY
  AD_HOC
}

enum GoalGranularity {
  YEARLY
  MONTHLY
  WEEKLY
  DAILY
}

enum RetrospectivePeriodType {
  MONTHLY
  YEARLY
}

enum AuditEventType {
  VAULT_CREATED
  PASSPHRASE_ROTATED
  RECOVERY_KEY_ROTATED
  RECOVERY_USED
  VMK_REKEY_COMPLETED
  ENCRYPTED_EXPORT_CREATED
  PLAINTEXT_EXPORT_CONFIRMED
  ACCOUNT_DELETE_REQUESTED
}

// ---------------------------------------------------------------------------
// Identity, Vault & Configuration
// ---------------------------------------------------------------------------

model UserProfile {
  id               String   @id @default(uuid()) @db.Uuid
  username         String   @unique @db.VarChar(40) // Lowercase normalized (login identifier)
  passwordHash     String?  @map("password_hash")   // Argon2id hash (nullable for OAuth-only users later)
  // Encrypted: { displayName, birthDate, horizonYears, timezone, weekStartDay,
  //              gridMode, baseCurrency, units, autoLockMinutes }
  encryptedProfile Json?    @map("encrypted_profile")
  keyVersion       Int      @default(1) @map("key_version")
  version          Int      @default(1)
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")

  keyEnvelope   UserKeyEnvelope?
  sessions      AuthSession[]
  oauthAccounts OAuthAccount[]

  @@map("user_profiles")
}

model AuthSession {
  id               String    @id @default(uuid()) @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  familyId         String    @map("family_id") @db.Uuid // Reuse detection revokes entire family
  refreshTokenHash String    @unique @map("refresh_token_hash") @db.VarChar(128) // SHA-256 hex
  expiresAt        DateTime  @map("expires_at")
  rotatedAt        DateTime? @map("rotated_at")
  revokedAt        DateTime? @map("revoked_at")
  userAgent        String?   @map("user_agent") @db.VarChar(256)
  createdAt        DateTime  @default(now()) @map("created_at")

  user UserProfile @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, revokedAt])
  @@index([familyId])
  @@map("auth_sessions")
}

model OAuthAccount {
  id              String   @id @default(uuid()) @db.Uuid
  userId          String   @map("user_id") @db.Uuid
  provider        String   @db.VarChar(32) // 'google' | 'github' (reserved for future OAuth)
  providerSubject String   @map("provider_subject") @db.VarChar(255)
  createdAt       DateTime @default(now()) @map("created_at")

  user UserProfile @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerSubject])
  @@index([userId])
  @@map("oauth_accounts")
}

model UserKeyEnvelope {
  id                   String    @id @default(uuid()) @db.Uuid
  userId               String    @unique @map("user_id") @db.Uuid
  keyVersion           Int       @default(1) @map("key_version")
  kdfAlgorithm         String    @default("ARGON2ID") @map("kdf_algorithm")
  kdfParams            Json      @map("kdf_params") // { m: 65536, t: 3, p: 1, outLen: 32 }
  kdfSalt              String    @map("kdf_salt")   // base64url (32B)
  encryptedVmk         Json      @map("encrypted_vmk")
  recoveryKdfSalt      String?   @map("recovery_kdf_salt")
  recoveryEncryptedVmk Json?     @map("recovery_encrypted_vmk")
  recoveryEnabled      Boolean   @default(false) @map("recovery_enabled")
  recoveryVerifiedAt   DateTime? @map("recovery_verified_at")
  rotatedAt            DateTime? @map("rotated_at")
  createdAt            DateTime  @default(now()) @map("created_at")
  updatedAt            DateTime  @updatedAt @map("updated_at")

  user UserProfile @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("user_key_envelopes")
}

model EncryptionAuditEvent {
  id        String         @id @default(uuid()) @db.Uuid
  userId    String         @map("user_id") @db.Uuid
  eventType AuditEventType @map("event_type")
  metadata  Json?          // Strictly non-sensitive (e.g. { newKeyVersion: 2 })
  createdAt DateTime       @default(now()) @map("created_at")

  @@index([userId, createdAt(sort: Desc)])
  @@map("encryption_audit_events")
}

model DomainConfig {
  id               String   @id @db.Uuid // Client-generated UUID
  userId           String   @map("user_id") @db.Uuid
  namespace        String   @db.VarChar(64) // HEALTH_METRICS | LIFE_DOMAINS | UI_PREFS | JOURNAL_TEMPLATES
  encryptedPayload Json     @map("encrypted_payload")
  keyVersion       Int      @default(1) @map("key_version")
  version          Int      @default(1)
  syncSeq          BigInt   @default(0) @map("sync_seq")
  updatedAt        DateTime @updatedAt @map("updated_at")

  @@unique([userId, namespace])
  @@index([userId, syncSeq])
  @@map("domain_configs")
}

// ---------------------------------------------------------------------------
// 1. Life-in-Weeks Grid: Eras & Milestones
// ---------------------------------------------------------------------------

model LifeEra {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  startYear        Int           @map("start_year") @db.SmallInt
  endYear          Int?          @map("end_year") @db.SmallInt
  datePrecision    DatePrecision @default(MONTH) @map("date_precision")
  sortOrder        Int           @default(0) @map("sort_order")
  // Encrypted: { title, description, color, startDate, endDate, location, tags[] }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@index([userId, startYear])
  @@map("life_eras")
}

model LifeMilestone {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  periodKey        String        @map("period_key") @db.VarChar(16) // 2019-W32 | 2019-08 | 2019
  occurredYear     Int           @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision @default(EXACT) @map("date_precision")
  // Encrypted: { title, description, exactDate, category, importance, color, icon, tags[], links[] }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@index([userId, occurredYear, periodKey])
  @@map("life_milestones")
}

// ---------------------------------------------------------------------------
// 2. Historical Weekly Journal
// ---------------------------------------------------------------------------

model JournalEntry {
  id               String            @id @db.Uuid
  userId           String            @map("user_id") @db.Uuid
  periodType       JournalPeriodType @default(WEEKLY) @map("period_type")
  periodKey        String            @map("period_key") @db.VarChar(16) // 2026-W51 (unique per WEEKLY)
  occurredYear     Int               @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision     @default(EXACT) @map("date_precision")
  isBackfilled     Boolean           @default(false) @map("is_backfilled")
  // Encrypted: { title, bodyMarkdown, moodScore, energyScore, highlights[], lowlights[],
  //              gratitude[], location, tags[], wordCount, weekStartDate, weekEndDate, links[] }
  encryptedPayload Json              @map("encrypted_payload")
  keyVersion       Int               @default(1) @map("key_version")
  version          Int               @default(1)
  syncSeq          BigInt            @default(0) @map("sync_seq")
  deletedAt        DateTime?         @map("deleted_at")
  createdAt        DateTime          @default(now()) @map("created_at")
  updatedAt        DateTime          @updatedAt @map("updated_at")

  @@unique([userId, periodType, periodKey]) // Note: AD_HOC uses unique suffix or partial SQL index
  @@index([userId, syncSeq])
  @@index([userId, occurredYear, periodKey])
  @@map("journal_entries")
}

// ---------------------------------------------------------------------------
// 3. Cascading Goals (Yearly -> Monthly -> Weekly -> Daily)
// ---------------------------------------------------------------------------

model Goal {
  id               String          @id @db.Uuid
  userId           String          @map("user_id") @db.Uuid
  parentGoalId     String?         @map("parent_goal_id") @db.Uuid
  granularity      GoalGranularity
  periodKey        String          @map("period_key") @db.VarChar(16) // 2026 | 2026-12 | 2026-W51 | 2026-12-20
  occurredYear     Int             @map("occurred_year") @db.SmallInt
  sortOrder        Int             @default(0) @map("sort_order")
  // Encrypted: { title, description, status, progressPct, targetValue, currentValue, unit,
  //              lifeArea, priority, dueDate, completedAt, tags[], links[] }
  encryptedPayload Json            @map("encrypted_payload")
  keyVersion       Int             @default(1) @map("key_version")
  version          Int             @default(1)
  syncSeq          BigInt          @default(0) @map("sync_seq")
  deletedAt        DateTime?       @map("deleted_at")
  createdAt        DateTime        @default(now()) @map("created_at")
  updatedAt        DateTime        @updatedAt @map("updated_at")

  parent   Goal?         @relation("GoalHierarchy", fields: [parentGoalId], references: [id], onDelete: SetNull)
  children Goal[]        @relation("GoalHierarchy")
  checkIns GoalCheckIn[]

  @@index([userId, syncSeq])
  @@index([userId, granularity, periodKey])
  @@index([userId, parentGoalId])
  @@map("goals")
}

model GoalCheckIn {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  goalId           String    @map("goal_id") @db.Uuid
  periodKey        String    @map("period_key") @db.VarChar(16)
  occurredYear     Int       @map("occurred_year") @db.SmallInt
  // Encrypted: { value, statusDelta, note, recordedAt }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  goal Goal @relation(fields: [goalId], references: [id], onDelete: Cascade)

  @@index([userId, syncSeq])
  @@index([userId, goalId, periodKey])
  @@map("goal_check_ins")
}

// ---------------------------------------------------------------------------
// 4. Health Records & Measurements
// ---------------------------------------------------------------------------

model HealthRecord {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  // Coarse month bucket reduces exact-day metadata inference
  periodKey        String        @map("period_key") @db.VarChar(16) // 2026-12 or 2026
  occurredYear     Int           @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision @default(EXACT) @map("date_precision")
  // Encrypted: { kind: vital|body|lab|workout|sleep|medical_event|medication|appointment,
  //              metricCode, value, unit, systolic, diastolic, refRange, labName,
  //              provider, symptoms[], notes, exactDate, tags[], links[] }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@index([userId, occurredYear, periodKey])
  @@map("health_records")
}

// ---------------------------------------------------------------------------
// 5. Personal Finance (Integer Minor Units Inside Encrypted Payload)
// ---------------------------------------------------------------------------

model FinanceAccount {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  isArchived       Boolean   @default(false) @map("is_archived")
  // Encrypted: { name, institution, type, currency, openingBalanceMinor, color, notes }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@map("finance_accounts")
}

model FinanceCategory {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  isArchived       Boolean   @default(false) @map("is_archived")
  // Encrypted: { name, kind: income|expense|transfer, parentCategoryId?, color, icon }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@map("finance_categories")
}

model FinanceTransaction {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  periodKey        String        @map("period_key") @db.VarChar(7) // YYYY-MM (hides exact day)
  occurredYear     Int           @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision @default(EXACT) @map("date_precision")
  // Encrypted: { accountId, toAccountId?, type, amountMinor, currency, fxRateToBase?,
  //              categoryId, merchant, description, exactDate, tags[], recurringGroupId? }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@index([userId, occurredYear, periodKey])
  @@map("finance_transactions")
}

model FinanceBudget {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  periodKey        String    @map("period_key") @db.VarChar(7) // YYYY-MM or YYYY
  occurredYear     Int       @map("occurred_year") @db.SmallInt
  // Encrypted: { categoryId, limitMinor, currency, notes }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  @@index([userId, syncSeq])
  @@index([userId, periodKey])
  @@map("finance_budgets")
}

model FinanceNetWorthSnapshot {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  periodKey        String    @map("period_key") @db.VarChar(7) // YYYY-MM
  occurredYear     Int       @map("occurred_year") @db.SmallInt
  // Encrypted: { totalAssetsMinor, totalLiabilitiesMinor, netWorthMinor, currency, breakdown[], notes }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  @@unique([userId, periodKey])
  @@index([userId, syncSeq])
  @@map("finance_net_worth_snapshots")
}

// ---------------------------------------------------------------------------
// 6. Habit Tracking
// ---------------------------------------------------------------------------

model Habit {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  sortOrder        Int       @default(0) @map("sort_order")
  isArchived       Boolean   @default(false) @map("is_archived")
  // Encrypted: { name, description, frequencyType, targetCount, targetDays[],
  //              unit, color, icon, lifeArea, startDate, endDate }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  logs HabitLog[]

  @@index([userId, syncSeq])
  @@map("habits")
}

model HabitLog {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  habitId          String    @map("habit_id") @db.Uuid
  periodKey        String    @map("period_key") @db.VarChar(10) // YYYY-MM-DD (daily row avoids month-level conflicts)
  occurredYear     Int       @map("occurred_year") @db.SmallInt
  // Encrypted: { status: done|partial|skipped|missed, value, note }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  habit Habit @relation(fields: [habitId], references: [id], onDelete: Cascade)

  @@unique([userId, habitId, periodKey])
  @@index([userId, syncSeq])
  @@index([userId, occurredYear, periodKey])
  @@map("habit_logs")
}

// ---------------------------------------------------------------------------
// 7. Travel History
// ---------------------------------------------------------------------------

model Trip {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  periodKey        String        @map("period_key") @db.VarChar(7) // YYYY-MM
  occurredYear     Int           @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision @default(EXACT) @map("date_precision")
  // Encrypted: { title, summary, tripType, startDate, endDate, companions[],
  //              totalCostMinor?, currency?, rating?, transportModes[], tags[], links[] }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  stops TripStop[]

  @@index([userId, syncSeq])
  @@index([userId, occurredYear])
  @@map("trips")
}

model TripStop {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  tripId           String        @map("trip_id") @db.Uuid
  stopOrder        Int           @default(0) @map("stop_order")
  occurredYear     Int           @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision @default(EXACT) @map("date_precision")
  // Encrypted: { placeName, city, region, countryCode, lat, lng, arrivalDate,
  //              departureDate, notes, highlights[] }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  trip Trip @relation(fields: [tripId], references: [id], onDelete: Cascade)

  @@index([userId, syncSeq])
  @@index([userId, tripId, stopOrder])
  @@map("trip_stops")
}

// ---------------------------------------------------------------------------
// 8. Books, Movies, Learning & Personal Experiences
// ---------------------------------------------------------------------------

model MediaItem {
  id               String        @id @db.Uuid
  userId           String        @map("user_id") @db.Uuid
  occurredYear     Int?          @map("occurred_year") @db.SmallInt
  datePrecision    DatePrecision @default(MONTH) @map("date_precision")
  // Encrypted: { itemType: book|movie|series|course|experience|article|podcast,
  //              status: planned|in_progress|completed|abandoned, title, creator,
  //              releaseYear, startedDate, finishedDate, rating, progressPct,
  //              totalUnits, completedUnits, format, url, reviewMarkdown,
  //              takeaways[], quotes[], location, companions[], tags[], links[] }
  encryptedPayload Json          @map("encrypted_payload")
  keyVersion       Int           @default(1) @map("key_version")
  version          Int           @default(1)
  syncSeq          BigInt        @default(0) @map("sync_seq")
  deletedAt        DateTime?     @map("deleted_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  sessions MediaSession[]

  @@index([userId, syncSeq])
  @@index([userId, occurredYear])
  @@map("media_items")
}

model MediaSession {
  id               String    @id @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  mediaItemId      String    @map("media_item_id") @db.Uuid
  periodKey        String    @map("period_key") @db.VarChar(10)
  occurredYear     Int       @map("occurred_year") @db.SmallInt
  // Encrypted: { unitsDelta, progressPct, notes, sessionDate, rating }
  encryptedPayload Json      @map("encrypted_payload")
  keyVersion       Int       @default(1) @map("key_version")
  version          Int       @default(1)
  syncSeq          BigInt    @default(0) @map("sync_seq")
  deletedAt        DateTime? @map("deleted_at")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")

  mediaItem MediaItem @relation(fields: [mediaItemId], references: [id], onDelete: Cascade)

  @@index([userId, syncSeq])
  @@index([userId, mediaItemId])
  @@map("media_sessions")
}

// ---------------------------------------------------------------------------
// 9. Monthly & Yearly Retrospectives
// ---------------------------------------------------------------------------

model Retrospective {
  id               String                  @id @db.Uuid
  userId           String                  @map("user_id") @db.Uuid
  periodType       RetrospectivePeriodType @map("period_type")
  periodKey        String                  @map("period_key") @db.VarChar(7) // YYYY or YYYY-MM
  occurredYear     Int                     @map("occurred_year") @db.SmallInt
  // Encrypted: { themeWord, summaryMarkdown, wins[], challenges[], lessonsLearned[],
  //              metricsSnapshot, ratingsByDomain, nextPeriodIntentions[], tags[], links[] }
  encryptedPayload Json                    @map("encrypted_payload")
  keyVersion       Int                     @default(1) @map("key_version")
  version          Int                     @default(1)
  syncSeq          BigInt                  @default(0) @map("sync_seq")
  deletedAt        DateTime?               @map("deleted_at")
  createdAt        DateTime                @default(now()) @map("created_at")
  updatedAt        DateTime                @updatedAt @map("updated_at")

  @@unique([userId, periodType, periodKey])
  @@index([userId, syncSeq])
  @@map("retrospectives")
}

// ---------------------------------------------------------------------------
// Reserved for Milestone M10 (Not Implemented in v1)
// ---------------------------------------------------------------------------

model EncryptedAttachment {
  id            String    @id @db.Uuid
  userId        String    @map("user_id") @db.Uuid
  storageKey    String    @unique @map("storage_key")
  sizeBytes     BigInt    @map("size_bytes")
  ciphertextSha String    @map("ciphertext_sha256")
  // Encrypted: { filename, mimeType, ownerTable, ownerId, caption }
  encryptedMeta Json      @map("encrypted_meta")
  keyVersion    Int       @default(1) @map("key_version")
  deletedAt     DateTime? @map("deleted_at")
  createdAt     DateTime  @default(now()) @map("created_at")

  @@index([userId])
  @@map("encrypted_attachments")
}
```

> [!NOTE]
> **Schema Details Verified:**
> - For `AD_HOC` journal entries, replace the blanket `@@unique([userId, periodType, periodKey])` with a raw SQL **partial unique index** `ON journal_entries (user_id, period_key) WHERE period_type = 'WEEKLY' AND deleted_at IS NULL` so multiple ad-hoc notes can share a week and soft-deleted slots can be recreated cleanly. Same pattern for `retrospectives`, `habit_logs`, and `finance_net_worth_snapshots` (filter `WHERE deleted_at IS NULL` or upsert on existing row and clear `deleted_at`).
> - A PostgreSQL `BEFORE INSERT OR UPDATE` trigger increments `sync_seq = nextval('global_sync_seq')` so every change — including soft deletes — advances monotonically.
> - Enable RLS or restrict database role grants appropriately as defense-in-depth; ensure `DATABASE_URL` uses Neon's `-pooler` endpoint and `DIRECT_URL` uses Neon's direct endpoint for `prisma migrate deploy`.

---

## 3. API Contracts (`/api/v1`)

### 3.1 Cross-Cutting Conventions

- **Auth**: `Authorization: Bearer <jwt_access_token>` required on all endpoints except `GET /health`, `POST /auth/signup`, `POST /auth/login`, and `POST /auth/refresh`.
- **Strict Payload Whitelisting**: Global NestJS `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` rejects *any* unexpected plaintext field (`title`, `amount`, `notes`, `body`, `lat`, `lng`, etc.) with `400 Bad Request`.
- **Optimistic Concurrency**: Every mutable `PUT`/`PATCH`/`DELETE` requires `expectedVersion` (or `If-Match: "<version>"`). Mismatches return `409 Conflict` containing the server's current ciphertext record so the browser can decrypt both and let the user resolve.
- **No Request Body Logging**: Logger interceptor logs only `{ requestId, method, route, status, durationMs, userIdHash }` — never request/response bodies or headers.
- **Standard Error Shape**:
  ```json
  {
    "error": {
      "code": "VERSION_CONFLICT",
      "message": "Record was modified in another session.",
      "requestId": "req_01J...",
      "details": { "currentVersion": 4 }
    }
  }
  ```
- **Standard Encrypted Write Envelope**:
  ```json
  {
    "id": "0193f1d0-...",
    "periodKey": "2026-W51",
    "occurredYear": 2026,
    "datePrecision": "EXACT",
    "keyVersion": 1,
    "expectedVersion": 2,
    "encryptedPayload": {
      "v": 1,
      "alg": "A256GCM",
      "kdf": "HKDF-SHA256",
      "kv": 1,
      "salt": "...",
      "iv": "...",
      "ct": "..."
    }
  }
  ```

### 3.2 Endpoint Catalog

#### Health, Auth & Vault
| Method | Path | Purpose | Key Params / Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Liveness + DB ping | — | `200 { status, db, version }` |
| `POST` | `/auth/signup` | Username + password signup (rate-limited; Argon2id hash) | `{ username, password }` | `201 { userId, username, accessToken, refreshToken, expiresIn }` |
| `POST` | `/auth/login` | Username + password login (rate-limited; generic `401` on miss) | `{ username, password }` | `200 { userId, username, accessToken, refreshToken, expiresIn }` |
| `POST` | `/auth/refresh` | Rotate refresh token (reuse revokes session family) | `{ refreshToken }` | `200 { accessToken, refreshToken, expiresIn }` |
| `POST` | `/auth/logout` | Revoke current refresh session | `{ refreshToken }` | `204` |
| `GET` | `/me` | Profile + vault status + linked OAuth providers | — | `200 { userId, username, profile, vaultConfigured, keyVersion, linkedProviders }` |
| `PUT` | `/me/profile` | Update encrypted profile | `{ encryptedProfile, keyVersion, expectedVersion? }` | `200` updated profile |
| `GET` | `/vault/envelope` | Fetch KDF params & wrapped VMK | — | `200 { keyVersion, kdfAlgorithm, kdfParams, kdfSalt, encryptedVmk, recoveryKdfSalt?, recoveryEncryptedVmk?, recoveryEnabled }` |
| `POST` | `/vault/setup` | Initialize vault (one-time) | `{ kdfParams, kdfSalt, encryptedVmk, recoveryKdfSalt?, recoveryEncryptedVmk?, encryptedProfile }` | `201` (409 if already configured) |
| `PUT` | `/vault/rotate-passphrase` | Re-wrap VMK with new KEK | `{ kdfParams, kdfSalt, encryptedVmk }` | `200` |
| `PUT` | `/vault/rotate-recovery-key` | Set/rotate recovery wrap | `{ recoveryKdfSalt, recoveryEncryptedVmk }` | `200` |
| `POST` | `/vault/rekey/batch` | Atomic batch re-encrypt for VMK rotation | `{ targetKeyVersion, items: [{ table, id, expectedVersion, encryptedPayload }] }` | `200` |
| `POST` | `/vault/audit` | Record non-sensitive client security event | `{ eventType }` (allowlisted enum) | `201` |
| `DELETE` | `/account` | Cascade delete all user data + auth cleanup | `{ confirm: "DELETE_MY_LIFE_DATA" }` | `204` |

#### Domain Configs & Life Grid
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/configs` | List encrypted domain configs (`?namespace=...`) |
| `PUT` | `/configs/:namespace` | Upsert encrypted config for namespace |
| `GET` | `/eras` / `POST` `/eras` / `PUT` `/eras/:id` / `DELETE` `/eras/:id` | CRUD for historical life eras (B.Tech, etc.) |
| `GET` | `/milestones` / `POST` `/milestones` / `PUT` `/milestones/:id` / `DELETE` `/milestones/:id` | Query by `?fromYear=&toYear=`, CRUD |

#### Weekly Journal, Goals & Habits
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/journal` | Windowed list (`?fromPeriod=&toPeriod=&year=&periodType=&includeDeleted=`) |
| `GET` | `/journal/period/:periodKey` | Fetch specific weekly entry |
| `PUT` | `/journal/period/:periodKey` | Idempotent upsert (client-generated `id` on create) |
| `DELETE` | `/journal/:id` | Soft delete (`?expectedVersion=`) |
| `GET` | `/goals` / `POST` `/goals` / `PUT` `/goals/:id` / `DELETE` `/goals/:id` | Filter by `?granularity=&periodKey=&year=&parentGoalId=` |
| `GET` | `/goals/:id/check-ins` / `POST` `/goals/:id/check-ins` / `DELETE` `/goal-check-ins/:id` | Progress check-in history |
| `GET` | `/habits` / `POST` `/habits` / `PUT` `/habits/:id` / `DELETE` `/habits/:id` | Habit definitions |
| `GET` | `/habit-logs` | Range query (`?fromPeriod=&toPeriod=&habitId=`) |
| `PUT` | `/habits/:id/logs/:periodKey` | Idempotent daily check-in upsert |
| `POST` | `/habit-logs/batch` | Multi-habit quick check-in (atomic transaction) |

#### Health, Finance, Travel, Media & Retrospectives
| Method | Path | Purpose |
| --- | --- | --- |
| `GET/POST/PUT/DELETE` | `/health-records` (`/:id`) | Filter by `?fromPeriod=&toPeriod=&year=` |
| `GET/POST/PUT/DELETE` | `/finance/accounts` (`/:id`) | Account definitions |
| `GET/POST/PUT/DELETE` | `/finance/categories` (`/:id`) | Encrypted category tree |
| `GET/POST/PUT/DELETE` | `/finance/transactions` (`/:id`) | Filter by `?fromPeriod=&toPeriod=&year=` |
| `GET/POST/PUT/DELETE` | `/finance/budgets` (`/:id`) | Filter by `?periodKey=&year=` |
| `GET/PUT/DELETE` | `/finance/net-worth/:periodKey` | Monthly net-worth snapshot upsert |
| `GET/POST/PUT/DELETE` | `/trips` (`/:id`) | Filter by `?fromYear=&toYear=` |
| `GET/POST/PUT/DELETE` | `/trips/:id/stops` (`/:stopId`) | Stop CRUD; plus `PUT /trips/:id/stops/reorder` |
| `GET/POST/PUT/DELETE` | `/media` (`/:id`) | Unified Books / Movies / Learning / Experiences |
| `GET/POST/DELETE` | `/media/:id/sessions` (`/:sessionId`) | Re-reads, re-watches, course module logs |
| `GET` | `/retrospectives` | List by `?periodType=&year=` |
| `GET/PUT/DELETE` | `/retrospectives/:periodType/:periodKey` | Idempotent monthly/yearly review upsert |

#### Delta Sync & Backup
| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/sync` | `?cursor=<syncSeq>&limit=500&entities=journal_entries,goals,...` → returns `{ changes: { <table>: [...] }, nextCursor, hasMore }` including tombstones (`deletedAt != null`) |
| `GET` | `/export/encrypted` | Streams raw ciphertext archive (`application/x-ndjson` + manifest + KDF envelope). Server never decrypts anything. |
| `POST` | `/import/encrypted` | Future-ready (M9): validates envelope + inserts ciphertext batches idempotently |

---

## 4. Application Navigation & Screen Map

### 4.1 Route States

```mermaid
flowchart TD
  Entry["App Load"] --> AuthCheck{"Supabase Session?"}
  AuthCheck -->|"No"| AuthScreens["/login, /signup"]
  AuthCheck -->|"Yes"| VaultCheck{"Vault Configured?"}
  VaultCheck -->|"No"| VaultSetup["/vault/setup (Passphrase + Recovery Key Confirm)"]
  VaultCheck -->|"Yes"| UnlockCheck{"VMK in RAM?"}
  UnlockCheck -->|"No"| VaultUnlock["/vault/unlock (Passphrase or Recovery Key)"]
  UnlockCheck -->|"Yes"| Shell["Main App Shell (Sidebar + Topbar + Cmd+K)"]
```

### 4.2 Main Shell Layout

- **Desktop**: Collapsible left rail sidebar (grouped cleanly), slim top header (current life week badge, sync status indicator, `Cmd+K` search trigger, **Lock Vault** button).
- **Mobile**: Bottom tab bar (5 slots: `Today`, `Life Grid`, `Journal`, `Habits`, `More` drawer for Finance/Health/Goals/Travel/Library/Retrospectives/Settings).
- **Global Command Palette (`Cmd/Ctrl+K`)**: Queries the in-memory decrypted search index across all domains + instant actions (`Jump to week...`, `Log expense`, `Add health record`, `Lock vault`).

### 4.3 Navigation Structure

| Group | Route | Screen | Core Capabilities |
| --- | --- | --- | --- |
| **Core** | `/today` | Today Hub | Today's habits quick-check, daily goals, quick-add actions, current life week card, recent journal prompt. |
| **Core** | `/life-grid` | Life-in-Weeks Grid | Full birth-to-horizon interactive grid, user-defined era color bands (e.g., School, College/B.Tech, Career), zoom (`Life` / `Decade` / `Year`), density overlays (`Journal` / `Mood` / `Milestones` / `Travel`), click any cell → **Week Inspector Drawer**. |
| **Core** | `/journal` & `/journal/:periodKey` | Weekly Journal | Timeline + backfill progress bar (across any chosen era or full birth-to-present range), split Markdown editor with sanitized preview, mood/energy tags, date precision, linked records. |
| **Plan** | `/goals` | Goals | Zoom tabs (`Yearly` / `Monthly` / `Weekly` / `Daily`) + cascading roll-up tree + progress check-ins. |
| **Plan** | `/habits` | Habit Tracker | Monthly/yearly heatmap matrix, streak stats, quick daily check-in, archive/schedule manager. |
| **Track** | `/health` | Health & Measurements | Vital/body/lab trend charts, medications & medical events timeline, workout/sleep log, custom metric configs. |
| **Track** | `/finance` | Personal Finance | Overview (cashflow, savings rate, net worth), transactions ledger (instant client-side filter), accounts, monthly budgets, categories. |
| **Explore** | `/travel` | Travel & Maps | Interactive world/country map (pins, routes, countries visited counter, era filter), trip cards, ordered stop itinerary editor. |
| **Explore** | `/library` | Books, Movies & Learning | Unified shelf / board / table with tabs (`All`, `Books`, `Movies & Series`, `Learning`, `Experiences`), status lanes, ratings, notes & quotes. |
| **Reflect** | `/retrospectives` & `/:type/:key` | Retrospectives | Monthly & yearly guided templates with auto-computed client-side stats snapshot aggregated from all domains. |
| **System** | `/settings` | Settings & Vault | Profile & birth date / horizon / grid mode, Life Eras editor, currency & units, vault passphrase/recovery-key rotation, auto-lock timer, encrypted export, passphrase-gated plaintext export, account deletion. |

---

## 5. Security Threat Model

### 5.1 Assets & Trust Boundaries

- **Protected Assets**: Vault passphrase, Recovery Key, VMK, decrypted plaintext records, Supabase auth/refresh tokens, privacy of structural metadata (health diagnoses, financial state, exact location history).
- **Trust Boundaries**:
  - **Trusted**: User browser runtime *while unlocked* (subject to XSS/extension limits).
  - **Semi-Trusted**: Vercel static host (delivers JS bundle — supply-chain integrity matters!).
  - **Untrusted for Plaintext**: Render NestJS API, NeonDB PostgreSQL database, automated DB backups/branches, third-party map tile hosts.

### 5.2 Threat Analysis (STRIDE)

| ID | Threat / Attack Vector | Impact | Mitigation | Residual Risk |
| --- | --- | --- | --- | --- |
| **T1** | DB dump, backup leak, or compromised NeonDB project | High | All sensitive content AES-256-GCM encrypted in browser; `birthDate`, `lat/lng`, `amount`, health `kind`, and links never stored plaintext. | Structural metadata (record counts, `occurred_year`, coarse `period_key`) remains visible. |
| **T2** | Compromised Render API inspects/logs request bodies or responses | High | Zero sensitive record plaintext or vault secrets ever sent (only the separate account *login* password transits `/auth/login` & `/auth/signup` once over TLS). NestJS disables body logging and enforces DTO whitelisting (`forbidNonWhitelisted`). | Login credentials transit API during auth; metadata & request timing visible to API host. |
| **T3** | Ciphertext tampering, replay, or cross-record/cross-user swap | High | AES-256-GCM authenticated tag + per-write HKDF salt + bound AAD (`userId\|table\|recordId\|field\|kv`) + optimistic concurrency `version`. | Full rollback of entire DB state by server could serve older snapshots (mitigated partially by local `sync_seq` high-water mark check). |
| **T4** | Offline brute-force of leaked `encrypted_vmk` | High | Argon2id KDF (`m=64MiB, t=3, p=1`, tuned params persisted per user), strong passphrase guidance + zxcvbn meter, separate from Supabase password, rate-limiting on `/vault/envelope`. | Weak user-chosen passphrase remains brute-forceable offline. |
| **T5** | Compromised Vercel / malicious JS bundle pushed on future load | Critical | Classic web E2EE limitation: server-served JS can theoretically exfiltrate VMK on next login. Mitigate with strict CSP, pinned lockfile, Dependabot/audit, branch protection, 2FA on GitHub/Vercel, minimal deps. | Cannot cryptographically prevent a malicious origin serving modified JS; high-assurance option is local/desktop build (M10). |
| **T6** | XSS steals VMK or decrypted plaintext from RAM | Critical | Strict CSP (`script-src 'self'`), zero `dangerouslySetInnerHTML`, Markdown rendered via `react-markdown` + `rehype-sanitize` (no raw HTML), zero third-party analytics/session-replay SDKs. | Browser extensions with broad permissions can read unlocked DOM. |
| **T7** | IDOR / cross-user access or refresh token theft | High | NestJS verifies signed 15m JWTs with pinned algorithm, scopes every Prisma query by `req.user.id`, hashes opaque refresh tokens (SHA-256) with single-use rotation & family reuse revocation, and binds `userId` into AES-GCM AAD. | Bugs in future endpoints must be caught by automated cross-user e2e tests. |
| **T8** | Unlocked laptop / shoulder-surfing / local disk forensics | Medium | VMK held in RAM only (default, never `localStorage`/`sessionStorage`), inactivity auto-lock (default 15m), manual Lock button, IndexedDB stores ciphertext only. | OS swap/hibernation may capture RAM while unlocked. |
| **T9** | Metadata inference (e.g., logging 12 medical records in a week, exact spending dates) | Medium | Month-level `period_key` for finance & health; `kind` encrypted inside payload; no server-side entity-link graph; optional ciphertext padding for journals if desired. | Total volume per table and write timestamps remain observable. |
| **T10** | Map tile provider learns user's travel locations | Medium | Default world/countries view uses **bundled Natural Earth GeoJSON** (zero network requests). Opt-in street/city zoom uses MapLibre tiles with an explicit privacy note; never send exact coordinates to third-party geocoding APIs automatically. | When city-zoom tile layer is opted in, bounding tiles are visible to the tile host. |
| **T11** | User loses both vault passphrase and recovery key | Critical (Availability) | Mandatory recovery-key backup confirmation step during `/vault/setup`, printable offline recovery sheet, encrypted archive export reminder, clear warning that support cannot reset encrypted data. | Inherent to zero-knowledge encryption: unrecoverable if both lost. |
| **T12** | Accidental plaintext leak via dev tools / telemetry / error reporter | Medium | Do not integrate DOM-capturing telemetry (Hotjar/PostHog autocapture); redact network logs; plaintext export requires explicit passphrase re-entry & confirmation warning. | Browser extensions/user screenshots outside app scope. |
| **T13** | Username enumeration or credential stuffing on `/auth/login` & `/auth/signup` | Medium | IP + username rate limiting (`@nestjs/throttler`), Argon2id password hashing, dummy-hash compare on missing username, identical generic `401 Invalid username or password` error message, encourage strong password distinct from Vault Passphrase; add optional OAuth later. | Public signup endpoints require monitoring if opened beyond personal use. |

### 5.3 Non-Goals for v1
- Multi-user sharing, collaborative editing, or public profile links.
- Server-side email reminders containing sensitive record titles (only generic reminders if ever added).
- Cryptographic protection against a compromised client OS or keylogger.

---

## 6. Independently Testable Milestones

Each milestone delivers a working, deployable vertical slice with its own automated verification before the next milestone starts.

| # | Milestone | Key Deliverables | Exit Criteria / Tests |
| --- | --- | --- | --- |
| **M0** | **Foundation & CI/CD** | Monorepo skeleton (`apps/web`, `apps/api`, `packages/crypto`, `packages/contracts`), strict TS/ESLint, local Docker Postgres, Prisma init, `/health` endpoint, Render + Vercel skeleton deploy with CSP headers. | Local build/lint/test green; Vercel loads SPA calling Render `/health` connected to NeonDB. |
| **M1** | **Crypto Core, Auth & Vault Lifecycle** | `packages/crypto` (Argon2id WASM, HKDF, AES-256-GCM, AAD, envelope v1), self-managed NestJS auth (`auth_sessions` rotating refresh tokens with reuse detection, Argon2id password hashes, `oauth_accounts` schema ready for future OAuth2 PKCE linking), rate-limited `/auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `ValidationPipe` rejecting unknown plaintext fields, no-body-logging interceptor, `/vault/setup`, `/vault/unlock`, recovery key confirm flow, passphrase rotation, auto-lock. | Unit tests + tampered-ciphertext / swapped-AAD rejection tests; refresh-token reuse revocation test; generic `401` / rate-limit tests; cross-user `403/404` tests; Postgres inspection confirms zero plaintext or raw keys. |
| **M2** | **App Shell, Sync Engine & Life-in-Weeks Grid** | Responsive shell + mobile nav + Lock badge, encrypted Profile (`birthDate`, `horizonYears`, `gridMode`), `sync_seq` trigger + `GET /sync` + ciphertext-only IndexedDB cache, `life_eras` + `life_milestones`, interactive Life-in-Weeks canvas supporting any user-defined era + Week Inspector drawer. | Birth-to-horizon math tests (leap years, 53-week ISO years, birthday-52 mode); smooth grid render (4,500+ cells); delta sync + optimistic conflict (`409`) e2e test. |
| **M3** | **Historical Weekly Journal** | Week-keyed CRUD + idempotent upsert for any period from birth onward, flexible backfill tracker (filterable by any era or year range), split Markdown editor with `rehype-sanitize`, mood/energy/tags, date precision, initial client-side search index, Life Grid overlays (`Journaled`, `Mood`). | XSS sanitization tests (`<script>`, `onerror=` stripped); DB check verifies body/title/mood encrypted; reload + unlock restores backfill state. |
| **M4** | **Cascading Goals & Habits** | `YEARLY → MONTHLY → WEEKLY → DAILY` goals + parent roll-up tree + check-ins, habits CRUD + daily logs + batch check-in + heatmap/streak visuals, `/today` hub dashboard. | Goal rollup tests; batch habit toggle atomicity test; concurrent edit `409` handling verified. |
| **M5** | **Health Records & Measurements** | Encrypted `health_records` (vitals, body metrics, labs, workouts, sleep, medications, events), Recharts trend charts, timeline view, custom metric config namespace. | DB verifies `kind`, metric values & notes absent in plaintext; chart filters & date precision work purely client-side. |
| **M6** | **Personal Finance Tracking** | Accounts, categories, integer minor-unit transactions, multi-currency FX snapshot, monthly budgets, net worth snapshots, cashflow & savings-rate charts. | Minor-unit rounding tests (no floating-point drift); transfers don't double-count income/expense; DB contains zero amounts/merchants/account names. |
| **M7** | **Travel History & Interactive Maps** | Trips & ordered stops CRUD/reorder, interactive map (pins, routes, visited country stats, year/era filter), tile-privacy setup per approved choice. | Reorder persistence test; DB verifies `lat`, `lng`, `city`, `countryCode` encrypted; map clusters & filters smoothly. |
| **M8** | **Books, Movies, Learning & Experiences + Search** | Unified `/library` (shelf/board/table, status lanes, ratings, takeaways, quotes, sessions), full `Cmd/Ctrl+K` encrypted search across all domains. | Search latency test (<50ms on 10k synthetic records); full domain jump navigation verified. |
| **M9** | **Retrospectives, Backup & Hardening** | Monthly & yearly retrospectives with auto-computed client-side stats snapshot, encrypted archive export/import, passphrase-gated plaintext JSON/CSV export, CSP verification, accessibility/mobile audit, Playwright e2e smoke suite. | Round-trip encrypted export → fresh account/restore test matches byte-for-byte; security regression checklist signed off. |
| **M10** | *(Optional Future)* **Attachments, Offline Queue & High-Assurance Mode** | Client-side encrypted file uploads (lab PDFs, trip photos) to Supabase Storage, offline write queue via service worker, optional desktop wrapper (Tauri) eliminating origin-served JS trust risk. | Encrypted blob round-trip + offline reconnect sync conflict test. |

---

## 7. All Decisions Locked

- **Era scope:** All dates/weeks from birth onward supported equally (no hardcoded B.Tech restriction).
- **Database + Auth (free tier, zero 7-day pauses):** **NeonDB Postgres Free** + **Self-Managed NestJS Auth** (Argon2id + 15m JWT + rotating hashed refresh tokens with reuse detection + `oauth_accounts` table for future OAuth2 PKCE linking).
- **Life-in-Weeks grid default:** `birthday_52` (with `iso_calendar` toggle in Settings; canonical storage key = ISO week `YYYY-Www`).
- **Defaults:** Currency `INR`, units `metric` (`kg`/`cm`/`km`), package manager **`npm`** (npm workspaces).
- **Travel map tiles:** Bundled Natural Earth GeoJSON for zero-leakage default world view + opt-in MapLibre tile layer for street/city zoom.
- **Vault unlock UX:** Strictly RAM-only non-extractable `CryptoKey` by default (15-min auto-lock, clears on reload/close).
- **Local working directory:** `C:\dev\PersonalLifeTracker` (copied with `.git` and `origin` intact from `C:\Users\Aman2\OneDrive\Desktop\tem\PersonalLifeTracker`).
