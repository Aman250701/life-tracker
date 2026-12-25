import { useState, type ChangeEvent } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';
import { apiRecordAudit } from '../lib/api';
import {
  createEncryptedBackupArchive,
  decryptEncryptedBackupArchive,
  toCsv,
  triggerFileDownload,
  verifyVaultPassphrase,
  type PlaintextArchiveSnapshot,
} from '../lib/backup';
import { PasswordInput } from './PasswordInput';

export function BackupExportPanel() {
  const { me } = useAuth();
  const { profile } = useVault();
  const data = useData();

  const [backupPw, setBackupPw] = useState('');
  const [restorePw, setRestorePw] = useState('');
  const [restoreRaw, setRestoreRaw] = useState<string | null>(null);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [previewSnapshot, setPreviewSnapshot] =
    useState<PlaintextArchiveSnapshot | null>(null);
  const [plaintextPw, setPlaintextPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  function buildSnapshot(): PlaintextArchiveSnapshot {
    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      profile,
      eras: data.eras,
      milestones: data.milestones,
      journalEntries: data.journalEntries,
      goals: data.goals,
      goalCheckIns: data.goalCheckIns,
      habits: data.habits,
      habitLogs: data.habitLogs,
      healthRecords: data.healthRecords,
      financeAccounts: data.financeAccounts,
      financeCategories: data.financeCategories,
      financeTransactions: data.financeTransactions,
      financeBudgets: data.financeBudgets,
      financeNetWorth: data.financeNetWorth,
      trips: data.trips,
      tripStops: data.tripStops,
      mediaItems: data.mediaItems,
      mediaSessions: data.mediaSessions,
      retrospectives: data.retrospectives,
    };
  }

  async function handleEncryptedExport() {
    setMsg(null);
    setErr(null);
    if (backupPw.length < 12) {
      setErr('Backup passphrase must be at least 12 characters.');
      return;
    }
    setBusy(true);
    try {
      const archive = await createEncryptedBackupArchive(buildSnapshot(), backupPw);
      const stamp = new Date().toISOString().slice(0, 10);
      triggerFileDownload(
        `life-tracker-backup-${stamp}.ltbak.json`,
        JSON.stringify(archive, null, 2),
        'application/json;charset=utf-8',
      );
      await apiRecordAudit('ENCRYPTED_EXPORT_CREATED').catch(() => undefined);
      setBackupPw('');
      setMsg('Encrypted portable backup downloaded (.ltbak.json).');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create encrypted backup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    setMsg(null);
    setErr(null);
    setPreviewSnapshot(null);
    const file = event.target.files?.[0];
    if (!file) return;
    setRestoreFileName(file.name);
    setRestoreRaw(await file.text());
  }

  async function handleDecryptPreview() {
    setMsg(null);
    setErr(null);
    if (!restoreRaw) {
      setErr('Choose a .ltbak.json backup file first.');
      return;
    }
    if (!restorePw) {
      setErr('Enter the backup passphrase.');
      return;
    }
    setBusy(true);
    try {
      const snap = await decryptEncryptedBackupArchive(restoreRaw, restorePw);
      setPreviewSnapshot(snap);
      setMsg('Backup decrypted in browser memory. Review counts below before restoring.');
    } catch {
      setErr('Incorrect backup passphrase or corrupted archive.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreSnapshot() {
    if (!previewSnapshot) return;
    setMsg(null);
    setErr(null);
    setBusy(true);
    let restored = 0;
    try {
      for (const era of previewSnapshot.eras as typeof data.eras) {
        await data.saveEra({
          sortOrder: era.sortOrder,
          datePrecision: era.datePrecision,
          payload: era.payload,
        });
        restored += 1;
      }
      for (const ms of previewSnapshot.milestones as typeof data.milestones) {
        await data.saveMilestone({
          periodKey: ms.periodKey,
          occurredYear: ms.occurredYear,
          datePrecision: ms.datePrecision,
          payload: ms.payload,
        });
        restored += 1;
      }
      for (const j of previewSnapshot.journalEntries as typeof data.journalEntries) {
        if (j.periodType !== 'WEEKLY') continue;
        await data.saveWeeklyJournal({
          periodKey: j.periodKey,
          datePrecision: j.datePrecision,
          isBackfilled: j.isBackfilled,
          payload: j.payload,
        });
        restored += 1;
      }
      for (const g of previewSnapshot.goals as typeof data.goals) {
        await data.saveGoal({
          parentGoalId: null,
          granularity: g.granularity,
          periodKey: g.periodKey,
          occurredYear: g.occurredYear,
          sortOrder: g.sortOrder,
          payload: g.payload,
        });
        restored += 1;
      }
      for (const h of previewSnapshot.habits as typeof data.habits) {
        await data.saveHabit({
          sortOrder: h.sortOrder,
          isArchived: h.isArchived,
          payload: h.payload,
        });
        restored += 1;
      }
      for (const hr of previewSnapshot.healthRecords as typeof data.healthRecords) {
        await data.saveHealthRecord({
          periodKey: hr.periodKey,
          occurredYear: hr.occurredYear,
          datePrecision: hr.datePrecision,
          payload: hr.payload,
        });
        restored += 1;
      }
      for (const acc of previewSnapshot.financeAccounts as typeof data.financeAccounts) {
        await data.createFinanceAccount(acc.payload);
        restored += 1;
      }
      for (const cat of previewSnapshot.financeCategories as typeof data.financeCategories) {
        await data.createFinanceCategory(cat.payload);
        restored += 1;
      }
      for (const tx of previewSnapshot.financeTransactions as typeof data.financeTransactions) {
        await data.saveFinanceTransaction({
          periodKey: tx.periodKey,
          occurredYear: tx.occurredYear,
          datePrecision: tx.datePrecision,
          payload: { ...tx.payload, accountId: null, toAccountId: null, categoryId: null },
        });
        restored += 1;
      }
      for (const b of previewSnapshot.financeBudgets as typeof data.financeBudgets) {
        await data.createFinanceBudget({
          periodKey: b.periodKey,
          occurredYear: b.occurredYear,
          payload: { ...b.payload, categoryId: null },
        });
        restored += 1;
      }
      for (const nw of previewSnapshot.financeNetWorth as typeof data.financeNetWorth) {
        await data.upsertFinanceNetWorth({
          periodKey: nw.periodKey,
          payload: nw.payload,
        });
        restored += 1;
      }
      for (const t of previewSnapshot.trips as typeof data.trips) {
        const savedTrip = await data.saveTrip({
          periodKey: t.periodKey,
          occurredYear: t.occurredYear,
          datePrecision: t.datePrecision,
          payload: t.payload,
        });
        restored += 1;
        const stops = (previewSnapshot.tripStops as typeof data.tripStops).filter(
          (s) => s.tripId === t.id,
        );
        for (const s of stops) {
          await data.saveTripStop({
            tripId: savedTrip.id,
            stopOrder: s.stopOrder,
            occurredYear: s.occurredYear,
            datePrecision: s.datePrecision,
            payload: s.payload,
          });
          restored += 1;
        }
      }
      for (const m of previewSnapshot.mediaItems as typeof data.mediaItems) {
        const savedItem = await data.saveMediaItem({
          occurredYear: m.occurredYear,
          datePrecision: m.datePrecision,
          payload: m.payload,
        });
        restored += 1;
        const sessions = (previewSnapshot.mediaSessions as typeof data.mediaSessions).filter(
          (s) => s.mediaItemId === m.id,
        );
        for (const s of sessions) {
          await data.addMediaSession({
            mediaItemId: savedItem.id,
            periodKey: s.periodKey,
            occurredYear: s.occurredYear,
            payload: s.payload,
          });
          restored += 1;
        }
      }
      for (const r of previewSnapshot.retrospectives as typeof data.retrospectives) {
        await data.saveRetrospective({
          periodType: r.periodType,
          periodKey: r.periodKey,
          payload: r.payload,
        });
        restored += 1;
      }
      setPreviewSnapshot(null);
      setRestoreRaw(null);
      setRestorePw('');
      setRestoreFileName('');
      setMsg(`Restored ${restored} encrypted record(s) into your vault.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : `Restore stopped after ${restored} records.`);
    } finally {
      setBusy(false);
    }
  }

  async function handlePlaintextExport(kind: 'json' | 'journal-csv' | 'finance-csv') {
    setMsg(null);
    setErr(null);
    if (!me || !plaintextPw) {
      setErr('Enter your current Vault Passphrase to unlock plaintext export.');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyVaultPassphrase(me.userId, plaintextPw);
      if (!ok) {
        setErr('Current Vault Passphrase was incorrect.');
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      if (kind === 'json') {
        triggerFileDownload(
          `life-tracker-plaintext-${stamp}.json`,
          JSON.stringify(buildSnapshot(), null, 2),
          'application/json;charset=utf-8',
        );
      } else if (kind === 'journal-csv') {
        const csv = toCsv(
          ['periodKey', 'title', 'mood', 'energy', 'location', 'tags', 'bodyMarkdown'],
          data.journalEntries.map((j) => [
            j.periodKey,
            j.payload.title,
            j.payload.moodScore,
            j.payload.energyScore,
            j.payload.location ?? '',
            j.payload.tags.join(';'),
            j.payload.bodyMarkdown,
          ]),
        );
        triggerFileDownload(`life-tracker-journal-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
      } else {
        const csv = toCsv(
          ['date', 'periodKey', 'type', 'amountMinor', 'currency', 'merchant', 'description'],
          data.financeTransactions.map((t) => [
            t.payload.exactDate ?? '',
            t.periodKey,
            t.payload.type,
            t.payload.amountMinor,
            t.payload.currency,
            t.payload.merchant ?? '',
            t.payload.description ?? '',
          ]),
        );
        triggerFileDownload(`life-tracker-finance-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
      }
      await apiRecordAudit('PLAINTEXT_EXPORT_CONFIRMED').catch(() => undefined);
      setPlaintextPw('');
      setMsg('Plaintext export generated locally in browser memory.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-surface space-y-6 p-6">
      <div className="border-b border-white/[0.06] pb-3.5">
        <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-zinc-200 uppercase">
          <ShieldCheck className="h-4 w-4 text-emerald-300" />
          Data Backup &amp; Export
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Create portable Argon2id-encrypted backups (safe to keep offline or restore to a new account), or export plaintext after re-verifying your Vault Passphrase.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Encrypted Export */}
        <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#0b0c0e]/70 p-4">
          <h3 className="text-xs font-semibold text-zinc-200">1. Encrypted Archive Backup</h3>
          <p className="text-[11px] text-zinc-400">
            Encrypts all unlocked domains with a portable passphrase (12+ chars) into{' '}
            <code className="font-mono text-zinc-200">.ltbak.json</code>.
          </p>
          <PasswordInput
            aria-label="Backup passphrase"
            value={backupPw}
            onChange={(e) => setBackupPw(e.target.value)}
            placeholder="Backup passphrase (min 12 chars)"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEncryptedExport()}
            className="btn-primary w-full"
          >
            <Download className="h-3.5 w-3.5" />
            Download Encrypted Backup
          </button>
        </div>

        {/* Encrypted Restore */}
        <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#0b0c0e]/70 p-4">
          <h3 className="text-xs font-semibold text-zinc-200">2. Restore Encrypted Backup</h3>
          <label className="btn-secondary w-full cursor-pointer justify-center text-xs">
            <Upload className="h-3.5 w-3.5" />
            {restoreFileName || 'Choose .ltbak.json file'}
            <input
              type="file"
              accept=".json,.ltbak.json"
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
            />
          </label>
          <PasswordInput
            aria-label="Restore backup passphrase"
            value={restorePw}
            onChange={(e) => setRestorePw(e.target.value)}
            placeholder="Enter archive passphrase"
          />
          {!previewSnapshot ? (
            <button
              type="button"
              disabled={busy || !restoreRaw}
              onClick={() => void handleDecryptPreview()}
              className="btn-secondary w-full"
            >
              Decrypt &amp; Preview Backup
            </button>
          ) : (
            <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-100">
              <p className="font-medium">Ready to restore into @{me?.username}:</p>
              <p className="text-emerald-200/80">
                {previewSnapshot.eras.length} eras · {previewSnapshot.milestones.length} milestones ·{' '}
                {previewSnapshot.journalEntries.length} journal weeks · {previewSnapshot.goals.length} goals ·{' '}
                {previewSnapshot.healthRecords.length} health · {previewSnapshot.habits.length} habits ·{' '}
                {previewSnapshot.financeTransactions.length} txns · {previewSnapshot.trips.length} trips ·{' '}
                {previewSnapshot.mediaItems.length} library · {previewSnapshot.retrospectives.length} reviews
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestoreSnapshot()}
                className="btn-primary w-full text-xs"
              >
                {busy ? 'Re-encrypting & restoring…' : 'Confirm Restore'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Plaintext Export */}
      <div className="space-y-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
        <div className="flex items-start gap-2 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Plaintext Export (Passphrase-Gated):</strong> Downloaded JSON/CSV files are unencrypted on your device. Re-enter your current Vault Passphrase to confirm.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PasswordInput
            aria-label="Current Vault Passphrase for plaintext export"
            value={plaintextPw}
            onChange={(e) => setPlaintextPw(e.target.value)}
            placeholder="Current Vault Passphrase"
            className="min-w-[220px] flex-1"
          />
          <button type="button" disabled={busy} onClick={() => void handlePlaintextExport('json')} className="btn-secondary">
            <FileJson className="h-3.5 w-3.5" /> Full JSON
          </button>
          <button type="button" disabled={busy} onClick={() => void handlePlaintextExport('journal-csv')} className="btn-secondary">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Journal CSV
          </button>
          <button type="button" disabled={busy} onClick={() => void handlePlaintextExport('finance-csv')} className="btn-secondary">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Finance CSV
          </button>
        </div>
      </div>

      {msg && (
        <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {err}
        </p>
      )}
    </section>
  );
}
