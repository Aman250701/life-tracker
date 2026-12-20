-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "DatePrecision" AS ENUM ('EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "JournalPeriodType" AS ENUM ('WEEKLY', 'DAILY', 'AD_HOC');

-- CreateEnum
CREATE TYPE "GoalGranularity" AS ENUM ('YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY');

-- CreateEnum
CREATE TYPE "RetrospectivePeriodType" AS ENUM ('MONTHLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "AuditEventType" AS ENUM ('VAULT_CREATED', 'PASSPHRASE_ROTATED', 'RECOVERY_KEY_ROTATED', 'RECOVERY_USED', 'VMK_REKEY_COMPLETED', 'ENCRYPTED_EXPORT_CREATED', 'PLAINTEXT_EXPORT_CONFIRMED', 'ACCOUNT_DELETE_REQUESTED');

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" UUID NOT NULL,
    "username" VARCHAR(40) NOT NULL,
    "password_hash" TEXT,
    "encrypted_profile" JSONB,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "rotated_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "user_agent" VARCHAR(256),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "provider_subject" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_key_envelopes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "kdf_algorithm" TEXT NOT NULL DEFAULT 'ARGON2ID',
    "kdf_params" JSONB NOT NULL,
    "kdf_salt" TEXT NOT NULL,
    "encrypted_vmk" JSONB NOT NULL,
    "recovery_kdf_salt" TEXT,
    "recovery_encrypted_vmk" JSONB,
    "recovery_enabled" BOOLEAN NOT NULL DEFAULT false,
    "recovery_verified_at" TIMESTAMP(3),
    "rotated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_key_envelopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encryption_audit_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_type" "AuditEventType" NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encryption_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "domain_configs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "namespace" VARCHAR(64) NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "domain_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_eras" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "start_year" SMALLINT NOT NULL,
    "end_year" SMALLINT,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'MONTH',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_eras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "life_milestones" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(16) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'EXACT',
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "life_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_type" "JournalPeriodType" NOT NULL DEFAULT 'WEEKLY',
    "period_key" VARCHAR(16) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'EXACT',
    "is_backfilled" BOOLEAN NOT NULL DEFAULT false,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "parent_goal_id" UUID,
    "granularity" "GoalGranularity" NOT NULL,
    "period_key" VARCHAR(16) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_check_ins" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "period_key" VARCHAR(16) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goal_check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(16) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'EXACT',
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_categories" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(7) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'EXACT',
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_budgets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(7) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_net_worth_snapshots" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(7) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_net_worth_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "habits" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "habits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "habit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "habit_id" UUID NOT NULL,
    "period_key" VARCHAR(10) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "habit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(7) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'EXACT',
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_stops" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "stop_order" INTEGER NOT NULL DEFAULT 0,
    "occurred_year" SMALLINT NOT NULL,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'EXACT',
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trip_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "occurred_year" SMALLINT,
    "date_precision" "DatePrecision" NOT NULL DEFAULT 'MONTH',
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "media_item_id" UUID NOT NULL,
    "period_key" VARCHAR(10) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retrospectives" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_type" "RetrospectivePeriodType" NOT NULL,
    "period_key" VARCHAR(7) NOT NULL,
    "occurred_year" SMALLINT NOT NULL,
    "encrypted_payload" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sync_seq" BIGINT NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retrospectives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encrypted_attachments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "ciphertext_sha256" TEXT NOT NULL,
    "encrypted_meta" JSONB NOT NULL,
    "key_version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encrypted_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_username_key" ON "user_profiles"("username");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refresh_token_hash_key" ON "auth_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_revoked_at_idx" ON "auth_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "auth_sessions_family_id_idx" ON "auth_sessions"("family_id");

-- CreateIndex
CREATE INDEX "oauth_accounts_user_id_idx" ON "oauth_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_accounts_provider_provider_subject_key" ON "oauth_accounts"("provider", "provider_subject");

-- CreateIndex
CREATE UNIQUE INDEX "user_key_envelopes_user_id_key" ON "user_key_envelopes"("user_id");

-- CreateIndex
CREATE INDEX "encryption_audit_events_user_id_created_at_idx" ON "encryption_audit_events"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "domain_configs_user_id_sync_seq_idx" ON "domain_configs"("user_id", "sync_seq");

-- CreateIndex
CREATE UNIQUE INDEX "domain_configs_user_id_namespace_key" ON "domain_configs"("user_id", "namespace");

-- CreateIndex
CREATE INDEX "life_eras_user_id_sync_seq_idx" ON "life_eras"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "life_eras_user_id_start_year_idx" ON "life_eras"("user_id", "start_year");

-- CreateIndex
CREATE INDEX "life_milestones_user_id_sync_seq_idx" ON "life_milestones"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "life_milestones_user_id_occurred_year_period_key_idx" ON "life_milestones"("user_id", "occurred_year", "period_key");

-- CreateIndex
CREATE INDEX "journal_entries_user_id_sync_seq_idx" ON "journal_entries"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "journal_entries_user_id_occurred_year_period_key_idx" ON "journal_entries"("user_id", "occurred_year", "period_key");

-- CreateIndex
CREATE INDEX "journal_entries_user_id_period_type_period_key_idx" ON "journal_entries"("user_id", "period_type", "period_key");

-- CreateIndex
CREATE INDEX "goals_user_id_sync_seq_idx" ON "goals"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "goals_user_id_granularity_period_key_idx" ON "goals"("user_id", "granularity", "period_key");

-- CreateIndex
CREATE INDEX "goals_user_id_parent_goal_id_idx" ON "goals"("user_id", "parent_goal_id");

-- CreateIndex
CREATE INDEX "goal_check_ins_user_id_sync_seq_idx" ON "goal_check_ins"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "goal_check_ins_user_id_goal_id_period_key_idx" ON "goal_check_ins"("user_id", "goal_id", "period_key");

-- CreateIndex
CREATE INDEX "health_records_user_id_sync_seq_idx" ON "health_records"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "health_records_user_id_occurred_year_period_key_idx" ON "health_records"("user_id", "occurred_year", "period_key");

-- CreateIndex
CREATE INDEX "finance_accounts_user_id_sync_seq_idx" ON "finance_accounts"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "finance_categories_user_id_sync_seq_idx" ON "finance_categories"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "finance_transactions_user_id_sync_seq_idx" ON "finance_transactions"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "finance_transactions_user_id_occurred_year_period_key_idx" ON "finance_transactions"("user_id", "occurred_year", "period_key");

-- CreateIndex
CREATE INDEX "finance_budgets_user_id_sync_seq_idx" ON "finance_budgets"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "finance_budgets_user_id_period_key_idx" ON "finance_budgets"("user_id", "period_key");

-- CreateIndex
CREATE INDEX "finance_net_worth_snapshots_user_id_sync_seq_idx" ON "finance_net_worth_snapshots"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "finance_net_worth_snapshots_user_id_period_key_idx" ON "finance_net_worth_snapshots"("user_id", "period_key");

-- CreateIndex
CREATE INDEX "habits_user_id_sync_seq_idx" ON "habits"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "habit_logs_user_id_sync_seq_idx" ON "habit_logs"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "habit_logs_user_id_habit_id_period_key_idx" ON "habit_logs"("user_id", "habit_id", "period_key");

-- CreateIndex
CREATE INDEX "habit_logs_user_id_occurred_year_period_key_idx" ON "habit_logs"("user_id", "occurred_year", "period_key");

-- CreateIndex
CREATE INDEX "trips_user_id_sync_seq_idx" ON "trips"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "trips_user_id_occurred_year_idx" ON "trips"("user_id", "occurred_year");

-- CreateIndex
CREATE INDEX "trip_stops_user_id_sync_seq_idx" ON "trip_stops"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "trip_stops_user_id_trip_id_stop_order_idx" ON "trip_stops"("user_id", "trip_id", "stop_order");

-- CreateIndex
CREATE INDEX "media_items_user_id_sync_seq_idx" ON "media_items"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "media_items_user_id_occurred_year_idx" ON "media_items"("user_id", "occurred_year");

-- CreateIndex
CREATE INDEX "media_sessions_user_id_sync_seq_idx" ON "media_sessions"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "media_sessions_user_id_media_item_id_idx" ON "media_sessions"("user_id", "media_item_id");

-- CreateIndex
CREATE INDEX "retrospectives_user_id_sync_seq_idx" ON "retrospectives"("user_id", "sync_seq");

-- CreateIndex
CREATE INDEX "retrospectives_user_id_period_type_period_key_idx" ON "retrospectives"("user_id", "period_type", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "encrypted_attachments_storage_key_key" ON "encrypted_attachments"("storage_key");

-- CreateIndex
CREATE INDEX "encrypted_attachments_user_id_idx" ON "encrypted_attachments"("user_id");

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_key_envelopes" ADD CONSTRAINT "user_key_envelopes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_parent_goal_id_fkey" FOREIGN KEY ("parent_goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_check_ins" ADD CONSTRAINT "goal_check_ins_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_logs" ADD CONSTRAINT "habit_logs_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_sessions" ADD CONSTRAINT "media_sessions_media_item_id_fkey" FOREIGN KEY ("media_item_id") REFERENCES "media_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Companion SQL applied during Milestone M1 initial NeonDB migration.
-- Provides monotonic sync_seq progression and partial unique indexes that
-- Prisma schema syntax cannot express directly.

CREATE SEQUENCE IF NOT EXISTS global_sync_seq START 1;

CREATE OR REPLACE FUNCTION assign_sync_seq()
RETURNS TRIGGER AS $$
BEGIN
  NEW.sync_seq := nextval('global_sync_seq');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach assign_sync_seq trigger to every delta-synced table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'domain_configs',
    'life_eras',
    'life_milestones',
    'journal_entries',
    'goals',
    'goal_check_ins',
    'health_records',
    'finance_accounts',
    'finance_categories',
    'finance_transactions',
    'finance_budgets',
    'finance_net_worth_snapshots',
    'habits',
    'habit_logs',
    'trips',
    'trip_stops',
    'media_items',
    'media_sessions',
    'retrospectives'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_sync_seq ON %I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_sync_seq BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION assign_sync_seq();',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- Partial unique indexes so soft-deleted rows can be recreated cleanly and
-- multiple AD_HOC journal entries can share the same week.
CREATE UNIQUE INDEX IF NOT EXISTS uq_journal_weekly_active
  ON journal_entries (user_id, period_key)
  WHERE period_type = 'WEEKLY' AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_finance_nw_active
  ON finance_net_worth_snapshots (user_id, period_key)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_habit_log_active
  ON habit_logs (user_id, habit_id, period_key)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_retrospective_active
  ON retrospectives (user_id, period_type, period_key)
  WHERE deleted_at IS NULL;
