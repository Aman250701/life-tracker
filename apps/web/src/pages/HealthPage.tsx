import { useMemo, useState, type FormEvent } from 'react';
import { Edit3, HeartPulse, Plus } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getTodayIsoDate,
  type DatePrecision,
  type HealthRecordKind,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { ModalDialog } from '../components/ModalDialog';
import {
  adaptDateForPrecision,
  isValidPartialDate,
  PartialDateInput,
} from '../components/PartialDateInput';
import { useData, type DecryptedHealthRecord } from '../context/DataContext';
import { useTheme } from '../context/ThemeContext';
import { useVault } from '../context/VaultContext';

const KINDS: Array<{ id: HealthRecordKind | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'body', label: 'Body' },
  { id: 'vital', label: 'Vitals' },
  { id: 'lab', label: 'Labs' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'workout', label: 'Workouts' },
  { id: 'medication', label: 'Meds' },
  { id: 'medical_event', label: 'Events' },
  { id: 'appointment', label: 'Visits' },
];

const KIND_BADGE: Record<HealthRecordKind, string> = {
  body: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  vital: 'border-rose-500/30 bg-rose-500/10 text-rose-200',
  lab: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
  sleep: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200',
  workout: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  medication: 'border-purple-500/30 bg-purple-500/10 text-purple-200',
  medical_event: 'border-orange-500/30 bg-orange-500/10 text-orange-200',
  appointment: 'border-teal-500/30 bg-teal-500/10 text-teal-200',
};

const METRIC_PRESETS = [
  { code: 'weight', label: 'Weight', unitMetric: 'kg', unitImperial: 'lb', kind: 'body' as HealthRecordKind },
  { code: 'sleep_hours', label: 'Sleep', unitMetric: 'hrs', unitImperial: 'hrs', kind: 'sleep' as HealthRecordKind },
  { code: 'resting_hr', label: 'Resting HR', unitMetric: 'bpm', unitImperial: 'bpm', kind: 'vital' as HealthRecordKind },
  { code: 'blood_pressure', label: 'Blood Pressure', unitMetric: 'mmHg', unitImperial: 'mmHg', kind: 'vital' as HealthRecordKind },
  { code: 'steps', label: 'Steps', unitMetric: 'steps', unitImperial: 'steps', kind: 'workout' as HealthRecordKind },
] as const;

export function HealthPage() {
  const { profile } = useVault();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const { healthRecords, saveHealthRecord, deleteHealthRecord } = useData();
  const today = getTodayIsoDate();

  const [kindFilter, setKindFilter] = useState<HealthRecordKind | 'all'>('all');
  const [chartMetric, setChartMetric] = useState<string>('weight');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DecryptedHealthRecord | null>(null);

  const [kind, setKind] = useState<HealthRecordKind>('body');
  const [label, setLabel] = useState('Weight');
  const [metricCode, setMetricCode] = useState('weight');
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState(profile?.units === 'imperial' ? 'lb' : 'kg');
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [refRange, setRefRange] = useState('');
  const [provider, setProvider] = useState('');
  const [exactDate, setExactDate] = useState(today);
  const [datePrecision, setDatePrecision] = useState<DatePrecision>('EXACT');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      kindFilter === 'all'
        ? healthRecords
        : healthRecords.filter((r) => r.payload.kind === kindFilter),
    [healthRecords, kindFilter],
  );

  const availableMetrics = useMemo(() => {
    const set = new Set<string>(METRIC_PRESETS.map((p) => p.code));
    for (const r of healthRecords) {
      if (r.payload.metricCode) set.add(r.payload.metricCode);
    }
    return Array.from(set);
  }, [healthRecords]);

  const trackedMetricsCount = useMemo(() => {
    const set = new Set<string>();
    for (const r of healthRecords) {
      if (r.payload.metricCode) set.add(r.payload.metricCode);
    }
    return set.size;
  }, [healthRecords]);

  const chartData = useMemo(() => {
    return healthRecords
      .filter((r) => r.payload.metricCode === chartMetric)
      .filter((r) => (r.payload.value !== null && r.payload.value !== undefined) || r.payload.systolic)
      .map((r) => ({
        date: r.payload.exactDate ?? r.periodKey,
        value: r.payload.value ?? r.payload.systolic ?? 0,
        diastolic: r.payload.diastolic ?? undefined,
        unit: r.payload.unit ?? '',
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [healthRecords, chartMetric]);

  const latestPoint = chartData.length > 0 ? chartData[chartData.length - 1] : null;

  function openNew() {
    setEditing(null);
    setKind('body');
    setLabel('Weight');
    setMetricCode('weight');
    setValue('');
    setUnit(profile?.units === 'imperial' ? 'lb' : 'kg');
    setSystolic('');
    setDiastolic('');
    setRefRange('');
    setProvider('');
    setExactDate(today);
    setDatePrecision('EXACT');
    setNotes('');
    setError(null);
    setModalOpen(true);
  }

  function openEdit(record: DecryptedHealthRecord) {
    setEditing(record);
    setKind(record.payload.kind);
    setLabel(record.payload.label);
    setMetricCode(record.payload.metricCode ?? '');
    setValue(record.payload.value !== null && record.payload.value !== undefined ? String(record.payload.value) : '');
    setUnit(record.payload.unit ?? '');
    setSystolic(record.payload.systolic ? String(record.payload.systolic) : '');
    setDiastolic(record.payload.diastolic ? String(record.payload.diastolic) : '');
    setRefRange(record.payload.refRange ?? '');
    setProvider(record.payload.provider ?? '');
    setExactDate(record.payload.exactDate ?? record.periodKey);
    setDatePrecision(record.datePrecision);
    setNotes(record.payload.notes ?? '');
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const cleanDate = exactDate.trim();
    if (!isValidPartialDate(cleanDate)) {
      setError('Pick a valid date (check month/day values).');
      return;
    }
    // Coarse month bucket sent plaintext to DB (exact day stays encrypted!)
    const coarsePeriod = cleanDate.length >= 7 ? cleanDate.slice(0, 7) : cleanDate;
    const occurredYear = Number(cleanDate.slice(0, 4));

    setBusy(true);
    try {
      await saveHealthRecord({
        id: editing?.id,
        expectedVersion: editing?.version,
        periodKey: coarsePeriod,
        occurredYear,
        datePrecision,
        payload: {
          kind,
          label: label.trim(),
          metricCode: metricCode.trim() || undefined,
          value: value.trim() ? Number(value) : null,
          unit: unit.trim() || undefined,
          systolic: systolic.trim() ? Number(systolic) : null,
          diastolic: diastolic.trim() ? Number(diastolic) : null,
          refRange: refRange.trim() || undefined,
          provider: provider.trim() || undefined,
          exactDate: cleanDate,
          notes: notes.trim() || undefined,
        },
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-6xl flex-col gap-6 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Track · Zero-Knowledge Health
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Health & Measurements
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Record types, exact dates, values, labs, and medications are encrypted before storage — NeonDB sees only month buckets.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary">
          <Plus className="h-3.5 w-3.5" />
          Log health record
        </button>
      </header>

      {/* Summary strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">
            Total Records
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            {healthRecords.length}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">
            Latest ({chartMetric})
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-300">
            {latestPoint
              ? chartMetric === 'blood_pressure' && latestPoint.diastolic
                ? `${latestPoint.value}/${latestPoint.diastolic} ${latestPoint.unit}`
                : `${latestPoint.value} ${latestPoint.unit}`
              : '—'}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">
            Metrics Tracked
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-300">
            {trackedMetricsCount}
          </p>
        </div>
      </div>

      {/* Trend Chart */}
      <section className="card-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">
            Metric Trend (Computed Client-Side)
          </h2>
          <select
            aria-label="Select health metric to plot"
            value={chartMetric}
            onChange={(e) => setChartMetric(e.target.value)}
            className="input-base max-w-[190px] text-xs"
          >
            {availableMetrics.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        {chartData.length < 2 ? (
          <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-zinc-500">
            Log at least 2 entries for <span className="mx-1 font-mono text-zinc-300">{chartMetric}</span> to plot a trend line.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid stroke={isLight ? '#e2e8f0' : '#27272a'} strokeDasharray="3 3" />
                <XAxis dataKey="date" stroke={isLight ? '#64748b' : '#71717a'} fontSize={11} />
                <YAxis stroke={isLight ? '#64748b' : '#71717a'} fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isLight ? '#ffffff' : '#14171c',
                    border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: isLight ? '#18181b' : '#f4f4f5',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={chartMetric === 'blood_pressure' ? 'Systolic' : chartMetric}
                  stroke={isLight ? '#059669' : '#34d399'}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
                {chartMetric === 'blood_pressure' && (
                  <Line
                    type="monotone"
                    dataKey="diastolic"
                    name="Diastolic"
                    stroke={isLight ? '#2563eb' : '#60a5fa'}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Kind filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKindFilter(k.id)}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              kindFilter === k.id
                ? 'border-emerald-400/40 bg-emerald-500/15 font-medium text-emerald-200'
                : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <div className="card-surface border-dashed p-10 text-center">
          <HeartPulse className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-300">No health records in this filter yet.</p>
          <button type="button" onClick={openNew} className="btn-secondary mt-4">
            <Plus className="h-3.5 w-3.5" /> Log your first entry
          </button>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((rec) => (
            <li
              key={rec.id}
              className="card-surface flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:border-white/[0.14]"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${KIND_BADGE[rec.payload.kind]}`}
                  >
                    {rec.payload.kind.replace('_', ' ')}
                  </span>
                  <span className="text-sm font-medium text-zinc-100">
                    {rec.payload.label}
                  </span>
                  <span className="font-mono text-xs text-zinc-500">
                    {rec.payload.exactDate ?? rec.periodKey}
                  </span>
                  {rec.payload.provider && (
                    <span className="text-[11px] text-zinc-500">· {rec.payload.provider}</span>
                  )}
                </div>
                {rec.payload.notes && (
                  <p className="text-xs text-zinc-400">{rec.payload.notes}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-medium tabular-nums text-emerald-300">
                  {rec.payload.systolic && rec.payload.diastolic
                    ? `${rec.payload.systolic}/${rec.payload.diastolic} ${rec.payload.unit ?? 'mmHg'}`
                    : rec.payload.value !== null && rec.payload.value !== undefined
                      ? `${rec.payload.value} ${rec.payload.unit ?? ''}`
                      : ''}
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(rec)}
                  aria-label={`Edit ${rec.payload.label}`}
                  className="btn-secondary px-2.5 py-1 text-xs"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalOpen && (
        <ModalDialog
          title={editing ? 'Edit Health Record' : 'Log Health Record'}
          subtitle="NeonDB stores only coarse month buckets — exact dates and values remain encrypted."
          icon={<HeartPulse className="h-4 w-4 text-emerald-300" />}
          maxWidthClass="max-w-lg"
          onClose={() => setModalOpen(false)}
        >
          <div className="mb-4 flex flex-wrap gap-1.5">
            {METRIC_PRESETS.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => {
                  setKind(p.kind);
                  setLabel(p.label);
                  setMetricCode(p.code);
                  setUnit(profile?.units === 'imperial' ? p.unitImperial : p.unitMetric);
                  if (p.code !== 'blood_pressure') {
                    setSystolic('');
                    setDiastolic('');
                  } else {
                    setValue('');
                  }
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                  metricCode === p.code
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Type</span>
                <select value={kind} onChange={(e) => setKind(e.target.value as HealthRecordKind)} className="input-base">
                  {KINDS.filter((k) => k.id !== 'all').map((k) => (
                    <option key={k.id} value={k.id}>{k.label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Label</span>
                <input value={label} onChange={(e) => setLabel(e.target.value)} className="input-base" required />
              </label>
            </div>
            {metricCode === 'blood_pressure' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Metric code</span>
                  <input value={metricCode} onChange={(e) => setMetricCode(e.target.value)} className="input-base font-mono text-xs" />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Unit</span>
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} className="input-base" />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Systolic</span>
                  <input type="number" value={systolic} onChange={(e) => setSystolic(e.target.value)} placeholder="120" className="input-base" />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Diastolic</span>
                  <input type="number" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} placeholder="80" className="input-base" />
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Metric code</span>
                  <input value={metricCode} onChange={(e) => setMetricCode(e.target.value)} className="input-base font-mono text-xs" />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Value</span>
                  <input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} className="input-base" />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Unit</span>
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} className="input-base" />
                </label>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="health-date" className="block text-xs font-medium text-zinc-300">
                  {datePrecision === 'MONTH' ? 'Month' : datePrecision === 'YEAR' ? 'Year' : 'Date'}
                </label>
                <PartialDateInput
                  id="health-date"
                  value={exactDate}
                  precision={datePrecision}
                  onChange={setExactDate}
                  required
                />
              </div>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Precision</span>
                <select
                  value={datePrecision}
                  onChange={(e) => {
                    const next = e.target.value as DatePrecision;
                    setDatePrecision(next);
                    setExactDate((prev) => adaptDateForPrecision(prev, next, today));
                  }}
                  className="input-base"
                >
                  <option value="EXACT">Exact day</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                  <option value="UNKNOWN">Approximate</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Ref range (optional)</span>
                <input value={refRange} onChange={(e) => setRefRange(e.target.value)} className="input-base" />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Provider / Lab (optional)</span>
                <input value={provider} onChange={(e) => setProvider(e.target.value)} className="input-base" />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Notes (encrypted)</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input-base" />
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
              {editing ? (
                <ConfirmDeleteButton
                  disabled={busy}
                  ariaLabel={`Delete health record ${editing.payload.label}`}
                  onConfirm={async () => {
                    await deleteHealthRecord(editing);
                    setModalOpen(false);
                  }}
                />
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="btn-primary">
                  {busy ? 'Encrypting…' : 'Save record'}
                </button>
              </div>
            </div>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
