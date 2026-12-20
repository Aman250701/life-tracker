import { useMemo, useState, type FormEvent } from 'react';
import { HeartPulse, Plus, Trash2, X } from 'lucide-react';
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
import { useData, type DecryptedHealthRecord } from '../context/DataContext';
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

const METRIC_PRESETS = [
  { code: 'weight', label: 'Weight', unitMetric: 'kg', unitImperial: 'lb', kind: 'body' as HealthRecordKind },
  { code: 'sleep_hours', label: 'Sleep', unitMetric: 'hrs', unitImperial: 'hrs', kind: 'sleep' as HealthRecordKind },
  { code: 'resting_hr', label: 'Resting HR', unitMetric: 'bpm', unitImperial: 'bpm', kind: 'vital' as HealthRecordKind },
  { code: 'blood_pressure', label: 'Blood Pressure', unitMetric: 'mmHg', unitImperial: 'mmHg', kind: 'vital' as HealthRecordKind },
  { code: 'steps', label: 'Steps', unitMetric: 'steps', unitImperial: 'steps', kind: 'workout' as HealthRecordKind },
] as const;

export function HealthPage() {
  const { profile } = useVault();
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

  const chartData = useMemo(() => {
    return healthRecords
      .filter((r) => r.payload.metricCode === chartMetric)
      .filter((r) => r.payload.value !== null && r.payload.value !== undefined || r.payload.systolic)
      .map((r) => ({
        date: r.payload.exactDate ?? r.periodKey,
        value: r.payload.value ?? r.payload.systolic ?? 0,
        diastolic: r.payload.diastolic ?? undefined,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [healthRecords, chartMetric]);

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
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(cleanDate)) {
      setError('Date must be YYYY-MM-DD, YYYY-MM, or YYYY.');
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
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
            Track · Zero-Knowledge Health
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50">
            Health & Measurements
          </h1>
          <p className="mt-0.5 text-sm text-stone-400">
            Record types, exact dates, values, labs, and medications are encrypted before storage — NeonDB sees only month buckets.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Log health record
        </button>
      </header>

      {/* Trend Chart */}
      <section className="rounded-2xl border border-stone-800 bg-stone-900/50 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold tracking-wide text-stone-300 uppercase">
            Metric Trend (Computed Client-Side)
          </h2>
          <select
            value={chartMetric}
            onChange={(e) => setChartMetric(e.target.value)}
            className="input-base max-w-[180px] text-xs"
          >
            {availableMetrics.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        {chartData.length < 2 ? (
          <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-stone-800 text-xs text-stone-500">
            Log at least 2 entries for <span className="mx-1 font-mono text-stone-300">{chartMetric}</span> to plot a trend line.
          </div>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid stroke="#292524" strokeDasharray="3 3" />
                <XAxis dataKey="date" stroke="#78716c" fontSize={11} />
                <YAxis stroke="#78716c" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1c1917',
                    border: '1px solid #44403c',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line type="monotone" dataKey="value" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                {chartMetric === 'blood_pressure' && (
                  <Line type="monotone" dataKey="diastolic" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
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
                ? 'border-emerald-500/40 bg-emerald-500/15 font-medium text-emerald-200'
                : 'border-stone-800 bg-stone-900 text-stone-400 hover:text-stone-200'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-800 bg-stone-900/30 p-10 text-center">
          <HeartPulse className="mx-auto h-7 w-7 text-stone-600" />
          <p className="mt-3 text-sm text-stone-300">No health records in this filter yet.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((rec) => (
            <li
              key={rec.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/50 px-4 py-3"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] font-medium uppercase text-stone-300">
                    {rec.payload.kind.replace('_', ' ')}
                  </span>
                  <span className="text-sm font-medium text-stone-100">
                    {rec.payload.label}
                  </span>
                  <span className="font-mono text-xs text-stone-500">
                    {rec.payload.exactDate ?? rec.periodKey}
                  </span>
                </div>
                {rec.payload.notes && (
                  <p className="text-xs text-stone-400">{rec.payload.notes}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-medium text-emerald-300">
                  {rec.payload.systolic && rec.payload.diastolic
                    ? `${rec.payload.systolic}/${rec.payload.diastolic} ${rec.payload.unit ?? 'mmHg'}`
                    : rec.payload.value !== null && rec.payload.value !== undefined
                      ? `${rec.payload.value} ${rec.payload.unit ?? ''}`
                      : ''}
                </span>
                <button
                  type="button"
                  onClick={() => openEdit(rec)}
                  className="rounded px-2 py-1 text-xs text-stone-400 hover:bg-stone-800 hover:text-stone-100"
                >
                  Edit
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-stone-800 bg-stone-900 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-stone-100">
                {editing ? 'Edit Health Record' : 'Log Health Record'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-stone-400" />
              </button>
            </div>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {METRIC_PRESETS.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => {
                    setKind(p.kind);
                    setLabel(p.label);
                    setMetricCode(p.code);
                    setUnit(profile?.units === 'imperial' ? p.unitImperial : p.unitMetric);
                  }}
                  className="rounded-md border border-stone-700 px-2 py-1 text-[11px] text-stone-300 hover:border-emerald-500/50"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Type</span>
                  <select value={kind} onChange={(e) => setKind(e.target.value as HealthRecordKind)} className="input-base">
                    {KINDS.filter((k) => k.id !== 'all').map((k) => (
                      <option key={k.id} value={k.id}>{k.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Label</span>
                  <input value={label} onChange={(e) => setLabel(e.target.value)} className="input-base" required />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Metric code</span>
                  <input value={metricCode} onChange={(e) => setMetricCode(e.target.value)} className="input-base font-mono text-xs" />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Value</span>
                  <input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} className="input-base" />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Unit</span>
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} className="input-base" />
                </label>
              </div>
              {metricCode === 'blood_pressure' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1 text-xs text-stone-300">
                    <span>Systolic</span>
                    <input type="number" value={systolic} onChange={(e) => setSystolic(e.target.value)} className="input-base" />
                  </label>
                  <label className="block space-y-1 text-xs text-stone-300">
                    <span>Diastolic</span>
                    <input type="number" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} className="input-base" />
                  </label>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Date (YYYY-MM-DD / MM / YYYY)</span>
                  <input value={exactDate} onChange={(e) => setExactDate(e.target.value)} className="input-base font-mono" required />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Precision</span>
                  <select value={datePrecision} onChange={(e) => setDatePrecision(e.target.value as DatePrecision)} className="input-base">
                    <option value="EXACT">Exact day</option>
                    <option value="MONTH">Month</option>
                    <option value="YEAR">Year</option>
                    <option value="UNKNOWN">Approximate</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Ref range (optional)</span>
                  <input value={refRange} onChange={(e) => setRefRange(e.target.value)} className="input-base" />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Provider / Lab (optional)</span>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} className="input-base" />
                </label>
              </div>
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Notes (encrypted)</span>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input-base" />
              </label>
              {error && <p className="text-xs text-rose-300">{error}</p>}
              <div className="flex items-center justify-between pt-2">
                {editing ? (
                  <button
                    type="button"
                    onClick={() => void deleteHealthRecord(editing).then(() => setModalOpen(false))}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400"
                >
                  {busy ? 'Encrypting…' : 'Save record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
