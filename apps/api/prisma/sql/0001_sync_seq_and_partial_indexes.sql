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
