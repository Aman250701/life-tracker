import { useMemo, useState, type FormEvent } from 'react';
import { Edit3, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatMinor,
  getTodayIsoDate,
  parseIsoDate,
  parseMajorToMinor,
  summarizeCashflow,
  type FinanceAccountType,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { ModalDialog } from '../components/ModalDialog';
import { COLOR_PALETTE, resolvePalette } from '../components/color-palette';
import { useData, type DecryptedFinanceTransaction } from '../context/DataContext';
import { useTheme } from '../context/ThemeContext';
import { useVault } from '../context/VaultContext';

type Tab = 'overview' | 'transactions' | 'accounts' | 'budgets' | 'net-worth';

export function FinancePage() {
  const { profile } = useVault();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const chartGridStroke = isLight ? '#e2e8f0' : '#27272a';
  const chartAxisStroke = isLight ? '#64748b' : '#71717a';
  const chartTooltipStyle = {
    backgroundColor: isLight ? '#ffffff' : '#14171c',
    border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(255,255,255,0.12)',
    borderRadius: '10px',
    fontSize: '12px',
    color: isLight ? '#18181b' : '#f4f4f5',
  };
  const chartLegendColor = isLight ? '#52525b' : '#a1a1aa';
  const {
    financeAccounts,
    financeCategories,
    financeTransactions,
    financeBudgets,
    financeNetWorth,
    createFinanceAccount,
    deleteFinanceAccount,
    createFinanceCategory,
    deleteFinanceCategory,
    saveFinanceTransaction,
    deleteFinanceTransaction,
    createFinanceBudget,
    deleteFinanceBudget,
    upsertFinanceNetWorth,
    deleteFinanceNetWorth,
  } = useData();

  const currency = profile?.baseCurrency ?? 'INR';
  const today = getTodayIsoDate();
  const currentMonth = today.slice(0, 7);

  const [tab, setTab] = useState<Tab>('overview');
  const [monthFilter, setMonthFilter] = useState(currentMonth);
  const [search, setSearch] = useState('');

  // Quick modal state
  const [txOpen, setTxOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<DecryptedFinanceTransaction | null>(null);
  const [txType, setTxType] = useState<'income' | 'expense' | 'transfer'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(today);
  const [txMerchant, setTxMerchant] = useState('');
  const [txDesc, setTxDesc] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txToAccountId, setTxToAccountId] = useState('');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txError, setTxError] = useState<string | null>(null);

  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<FinanceAccountType>('savings');
  const [accOpening, setAccOpening] = useState('0');
  const [accError, setAccError] = useState<string | null>(null);

  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<'income' | 'expense'>('expense');
  const [catError, setCatError] = useState<string | null>(null);

  const [budgetLabel, setBudgetLabel] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [budgetCategoryId, setBudgetCategoryId] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const [nwAssets, setNwAssets] = useState('');
  const [nwLiab, setNwLiab] = useState('');
  const [nwMonth, setNwMonth] = useState(currentMonth);
  const [nwError, setNwError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const catById = useMemo(() => new Map(financeCategories.map((c) => [c.id, c])), [financeCategories]);
  const accById = useMemo(() => new Map(financeAccounts.map((a) => [a.id, a])), [financeAccounts]);

  const monthTxns = useMemo(
    () => financeTransactions.filter((t) => t.periodKey === monthFilter),
    [financeTransactions, monthFilter],
  );

  const monthSummary = useMemo(
    () => summarizeCashflow(monthTxns.map((t) => t.payload)),
    [monthTxns],
  );

  const expenseByCategoryId = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of monthTxns) {
      if (t.payload.type !== 'expense' || !t.payload.categoryId) continue;
      map.set(t.payload.categoryId, (map.get(t.payload.categoryId) ?? 0) + t.payload.amountMinor);
    }
    return map;
  }, [monthTxns]);

  const monthlyChart = useMemo(() => {
    const map = new Map<string, { month: string; income: number; expense: number }>();
    for (const t of financeTransactions) {
      if (t.payload.type === 'transfer') continue;
      const entry = map.get(t.periodKey) ?? { month: t.periodKey, income: 0, expense: 0 };
      if (t.payload.type === 'income') entry.income += t.payload.amountMinor / 100;
      else entry.expense += t.payload.amountMinor / 100;
      map.set(t.periodKey, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  }, [financeTransactions]);

  const sortedNetWorth = useMemo(
    () => [...financeNetWorth].sort((a, b) => a.periodKey.localeCompare(b.periodKey)),
    [financeNetWorth],
  );

  const netWorthChart = useMemo(
    () =>
      sortedNetWorth.map((s) => ({
        month: s.periodKey,
        netWorth: s.payload.netWorthMinor / 100,
      })),
    [sortedNetWorth],
  );

  const netWorthDeltaById = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 1; i < sortedNetWorth.length; i++) {
      const prev = sortedNetWorth[i - 1]!;
      const cur = sortedNetWorth[i]!;
      map.set(cur.id, cur.payload.netWorthMinor - prev.payload.netWorthMinor);
    }
    return map;
  }, [sortedNetWorth]);

  const accountBalances = useMemo(() => {
    const bal = new Map<string, number>();
    for (const a of financeAccounts) bal.set(a.id, a.payload.openingBalanceMinor);
    for (const t of financeTransactions) {
      const { accountId, toAccountId, type, amountMinor } = t.payload;
      if (accountId && bal.has(accountId)) {
        const cur = bal.get(accountId)!;
        bal.set(accountId, type === 'income' ? cur + amountMinor : cur - amountMinor);
      }
      if (type === 'transfer' && toAccountId && bal.has(toAccountId)) {
        bal.set(toAccountId, bal.get(toAccountId)! + amountMinor);
      }
    }
    return bal;
  }, [financeAccounts, financeTransactions]);

  const filteredTxns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthTxns.filter((t) => {
      if (!q) return true;
      const hay = [
        t.payload.merchant ?? '',
        t.payload.description ?? '',
        t.payload.categoryId ? catById.get(t.payload.categoryId)?.payload.name ?? '' : '',
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [monthTxns, search, catById]);

  function openNewTx() {
    setEditingTx(null);
    setTxType('expense');
    setTxAmount('');
    setTxDate(today);
    setTxMerchant('');
    setTxDesc('');
    setTxAccountId('');
    setTxToAccountId('');
    setTxCategoryId('');
    setTxError(null);
    setTxOpen(true);
  }

  function openEditTx(tx: DecryptedFinanceTransaction) {
    setEditingTx(tx);
    setTxType(tx.payload.type);
    setTxAmount((tx.payload.amountMinor / 100).toFixed(2));
    setTxDate(tx.payload.exactDate ?? `${tx.periodKey}-01`);
    setTxMerchant(tx.payload.merchant ?? '');
    setTxDesc(tx.payload.description ?? '');
    setTxAccountId(tx.payload.accountId ?? '');
    setTxToAccountId(tx.payload.toAccountId ?? '');
    setTxCategoryId(tx.payload.categoryId ?? '');
    setTxError(null);
    setTxOpen(true);
  }

  async function handleSaveTx(e: FormEvent) {
    e.preventDefault();
    setTxError(null);
    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(txAmount);
      if (amountMinor <= 0) throw new Error('Amount must be positive');
    } catch (err) {
      setTxError(err instanceof Error ? err.message : 'Invalid amount');
      return;
    }
    try {
      parseIsoDate(txDate);
    } catch {
      setTxError('Pick a valid transaction date.');
      return;
    }
    if (txType === 'transfer' && txAccountId && txAccountId === txToAccountId) {
      setTxError('Source and destination accounts must be different.');
      return;
    }
    setBusy(true);
    try {
      await saveFinanceTransaction({
        id: editingTx?.id,
        expectedVersion: editingTx?.version,
        periodKey: txDate.slice(0, 7),
        occurredYear: Number(txDate.slice(0, 4)),
        datePrecision: 'EXACT',
        payload: {
          type: txType,
          amountMinor,
          currency: editingTx?.payload.currency ?? currency,
          accountId: txAccountId || null,
          toAccountId: txType === 'transfer' ? txToAccountId || null : null,
          categoryId: txType === 'transfer' ? null : txCategoryId || null,
          merchant: txMerchant.trim() || undefined,
          description: txDesc.trim() || undefined,
          exactDate: txDate,
        },
      });
      setTxOpen(false);
      setEditingTx(null);
      setTxAmount('');
      setTxMerchant('');
      setTxDesc('');
    } catch (err) {
      setTxError(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault();
    setAccError(null);
    if (!accName.trim()) return;
    let openingBalanceMinor: number;
    try {
      openingBalanceMinor = parseMajorToMinor(accOpening || '0');
    } catch (err) {
      setAccError(err instanceof Error ? err.message : 'Invalid opening balance');
      return;
    }
    setBusy(true);
    try {
      await createFinanceAccount({
        name: accName.trim(),
        type: accType,
        currency,
        openingBalanceMinor,
        color: COLOR_PALETTE[financeAccounts.length % COLOR_PALETTE.length]!.hex,
      });
      setAccName('');
      setAccOpening('0');
    } catch (err) {
      setAccError(err instanceof Error ? err.message : 'Failed to create account');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    setCatError(null);
    if (!catName.trim()) return;
    setBusy(true);
    try {
      await createFinanceCategory({
        name: catName.trim(),
        kind: catKind,
        color: COLOR_PALETTE[financeCategories.length % COLOR_PALETTE.length]!.hex,
      });
      setCatName('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddBudget(e: FormEvent) {
    e.preventDefault();
    setBudgetError(null);
    if (!budgetLabel.trim() || !budgetLimit.trim()) return;
    let limitMinor: number;
    try {
      limitMinor = parseMajorToMinor(budgetLimit);
      if (limitMinor <= 0) throw new Error('Budget limit must be positive');
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : 'Invalid limit amount');
      return;
    }
    setBusy(true);
    try {
      await createFinanceBudget({
        periodKey: monthFilter,
        occurredYear: Number(monthFilter.slice(0, 4)),
        payload: {
          label: budgetLabel.trim(),
          categoryId: budgetCategoryId || null,
          limitMinor,
          currency,
        },
      });
      setBudgetLabel('');
      setBudgetLimit('');
      setBudgetCategoryId('');
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : 'Failed to add budget');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNetWorth(e: FormEvent) {
    e.preventDefault();
    setNwError(null);
    let assets: number;
    let liab: number;
    try {
      assets = parseMajorToMinor(nwAssets || '0');
      liab = parseMajorToMinor(nwLiab || '0');
    } catch (err) {
      setNwError(err instanceof Error ? err.message : 'Invalid amount');
      return;
    }
    setBusy(true);
    try {
      const existing = financeNetWorth.find((s) => s.periodKey === nwMonth) ?? null;
      await upsertFinanceNetWorth({
        periodKey: nwMonth,
        existing,
        payload: {
          totalAssetsMinor: Math.max(0, assets),
          totalLiabilitiesMinor: Math.max(0, liab),
          netWorthMinor: assets - liab,
          currency,
        },
      });
      setNwAssets('');
      setNwLiab('');
    } catch (err) {
      setNwError(err instanceof Error ? err.message : 'Failed to save snapshot');
    } finally {
      setBusy(false);
    }
  }

  const latestNetWorth = sortedNetWorth.length > 0 ? sortedNetWorth[sortedNetWorth.length - 1]! : null;
  const latestNetWorthDelta = latestNetWorth ? netWorthDeltaById.get(latestNetWorth.id) ?? null : null;

  return (
    <div className="animate-fade-in mx-auto flex max-w-6xl flex-col gap-6 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Track · Zero-Knowledge Finance ({currency})
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Personal Finance
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Stored in integer minor units (paise/cents) inside encrypted envelopes. Exact dates, amounts, and merchants never touch Postgres in plaintext.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            aria-label="Filter month"
            type="month"
            value={monthFilter}
            onChange={(e) => {
              if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonthFilter(e.target.value);
            }}
            className="input-base max-w-[180px] text-xs"
          />
          <button type="button" onClick={openNewTx} className="btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Add transaction
          </button>
        </div>
      </header>

      <div className="segmented-track w-fit flex-wrap text-xs">
        {(['overview', 'transactions', 'accounts', 'budgets', 'net-worth'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 capitalize transition ${
              tab === t
                ? 'bg-emerald-500/20 font-medium text-emerald-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.replace('-', ' ')}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Income" value={formatMinor(monthSummary.incomeMinor, currency)} tone="text-emerald-300" />
            <KpiCard label="Expenses" value={formatMinor(monthSummary.expenseMinor, currency)} tone="text-rose-300" />
            <KpiCard label="Net Cashflow" value={formatMinor(monthSummary.netMinor, currency)} tone="text-zinc-100" />
            <KpiCard label="Savings Rate" value={`${monthSummary.savingsRatePct}%`} tone="text-sky-300" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card-surface p-5">
              <h2 className="mb-3 text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">
                Monthly Cashflow
              </h2>
              {monthlyChart.length === 0 ? (
                <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-zinc-500">
                  Add transactions to chart cashflow.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChart}>
                      <CartesianGrid stroke={chartGridStroke} strokeDasharray="3 3" />
                      <XAxis dataKey="month" stroke={chartAxisStroke} fontSize={11} />
                      <YAxis stroke={chartAxisStroke} fontSize={11} />
                      <Tooltip contentStyle={chartTooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '11px', color: chartLegendColor }} />
                      <Bar dataKey="income" name="Income" fill={isLight ? '#059669' : '#34d399'} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="expense" name="Expenses" fill={isLight ? '#e11d48' : '#fb7185'} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="card-surface p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">
                  Net Worth Trend
                </h2>
                {latestNetWorthDelta !== null && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                      latestNetWorthDelta >= 0
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    {latestNetWorthDelta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {latestNetWorthDelta >= 0 ? '+' : ''}
                    {formatMinor(latestNetWorthDelta, currency)}
                  </span>
                )}
              </div>
              {netWorthChart.length === 0 ? (
                <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-zinc-500">
                  Log a monthly snapshot in Net Worth tab.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={netWorthChart}>
                      <CartesianGrid stroke={chartGridStroke} strokeDasharray="3 3" />
                      <XAxis dataKey="month" stroke={chartAxisStroke} fontSize={11} />
                      <YAxis stroke={chartAxisStroke} fontSize={11} />
                      <Tooltip contentStyle={chartTooltipStyle} />
                      <Line type="monotone" dataKey="netWorth" name="Net Worth" stroke={isLight ? '#2563eb' : '#60a5fa'} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="space-y-4">
          <input
            aria-label="Search decrypted transactions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search decrypted merchants, notes, categories…"
            className="input-base max-w-md text-xs"
          />
          {filteredTxns.length === 0 ? (
            <div className="card-surface border-dashed p-10 text-center text-sm text-zinc-500">
              No transactions for {monthFilter}.
            </div>
          ) : (
            <ul className="card-surface divide-y divide-white/[0.06] overflow-hidden">
              {filteredTxns.map((tx) => (
                <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm transition hover:bg-white/[0.02]">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-zinc-100">
                        {tx.payload.merchant || tx.payload.description || tx.payload.type}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-400">
                        {tx.payload.type}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-zinc-500">
                      {tx.payload.exactDate ?? tx.periodKey}
                      {tx.payload.accountId ? ` · ${accById.get(tx.payload.accountId)?.payload.name ?? ''}` : ''}
                      {tx.payload.categoryId ? ` · ${catById.get(tx.payload.categoryId)?.payload.name ?? ''}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono font-medium tabular-nums ${
                        tx.payload.type === 'income'
                          ? 'text-emerald-300'
                          : tx.payload.type === 'expense'
                            ? 'text-rose-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {tx.payload.type === 'income' ? '+' : tx.payload.type === 'expense' ? '-' : ''}
                      {formatMinor(tx.payload.amountMinor, tx.payload.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditTx(tx)}
                      aria-label={`Edit transaction ${tx.payload.merchant || tx.payload.description || tx.payload.type}`}
                      className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <ConfirmDeleteButton
                      compact
                      ariaLabel="Delete transaction"
                      onConfirm={() => deleteFinanceTransaction(tx)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'accounts' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card-surface space-y-4 p-5">
            <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">Accounts</h2>
            <form onSubmit={(e) => void handleAddAccount(e)} className="grid gap-2 sm:grid-cols-4">
              <input aria-label="Account name" value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Account name" className="input-base text-xs sm:col-span-2" required />
              <select aria-label="Account type" value={accType} onChange={(e) => setAccType(e.target.value as FinanceAccountType)} className="input-base text-xs">
                <option value="savings">Savings</option>
                <option value="checking">Checking</option>
                <option value="credit">Credit</option>
                <option value="cash">Cash</option>
                <option value="investment">Investment</option>
                <option value="loan">Loan</option>
              </select>
              <input aria-label="Opening balance" value={accOpening} onChange={(e) => setAccOpening(e.target.value)} placeholder="Opening bal." className="input-base text-xs" />
              {accError && <p role="alert" className="text-xs text-rose-300 sm:col-span-4">{accError}</p>}
              <button type="submit" disabled={busy} className="btn-primary sm:col-span-4">
                Add account
              </button>
            </form>
            <ul className="space-y-2">
              {financeAccounts.map((a) => {
                const p = resolvePalette(a.payload.color);
                return (
                  <li key={a.id} className="surface-inset flex items-center justify-between rounded-xl border border-white/[0.08] px-3.5 py-2.5 text-sm">
                    <span className="flex items-center gap-2 text-zinc-100">
                      <span className={`h-2.5 w-2.5 rounded-full ${p.dotClass}`} />
                      {a.payload.name} <span className="text-xs text-zinc-500">({a.payload.type})</span>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs tabular-nums text-zinc-200">
                        {formatMinor(accountBalances.get(a.id) ?? a.payload.openingBalanceMinor, a.payload.currency)}
                      </span>
                      <ConfirmDeleteButton
                        compact
                        ariaLabel={`Delete account ${a.payload.name}`}
                        onConfirm={() => deleteFinanceAccount(a)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card-surface space-y-4 p-5">
            <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">Categories</h2>
            <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
              <input aria-label="Category name" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="e.g. Groceries, Salary" className="input-base text-xs" required />
              <select aria-label="Category type" value={catKind} onChange={(e) => setCatKind(e.target.value as 'income' | 'expense')} className="input-base max-w-[115px] text-xs">
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
              <button type="submit" disabled={busy} className="btn-primary">Add</button>
            </form>
            {catError && <p role="alert" className="text-xs text-rose-300">{catError}</p>}
            <div className="flex flex-wrap gap-2">
              {financeCategories.map((c) => (
                <span key={c.id} className="surface-inset inline-flex items-center gap-1.5 rounded-full border border-white/10 py-1 pl-3 pr-1.5 text-xs text-zinc-200">
                  <span>{c.payload.name}</span>
                  <span className="text-zinc-500">({c.payload.kind})</span>
                  <ConfirmDeleteButton
                    compact
                    ariaLabel={`Delete category ${c.payload.name}`}
                    onConfirm={() => deleteFinanceCategory(c)}
                  />
                </span>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'budgets' && (
        <section className="card-surface space-y-4 p-5">
          <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">
            Budgets for {monthFilter}
          </h2>
          <form onSubmit={(e) => void handleAddBudget(e)} className="flex flex-wrap gap-2">
            <input value={budgetLabel} onChange={(e) => setBudgetLabel(e.target.value)} placeholder="Label (e.g. Food & Dining)" className="input-base max-w-xs text-xs" required />
            <select
              aria-label="Budget category"
              value={budgetCategoryId}
              onChange={(e) => setBudgetCategoryId(e.target.value)}
              className="input-base max-w-[190px] text-xs"
            >
              <option value="">All / Unlinked category</option>
              {financeCategories
                .filter((c) => c.payload.kind === 'expense')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.payload.name}
                  </option>
                ))}
            </select>
            <input value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} placeholder="Monthly limit" className="input-base max-w-[150px] text-xs" required />
            <button type="submit" disabled={busy} className="btn-primary">Add budget</button>
          </form>
          {budgetError && <p role="alert" className="text-xs text-rose-300">{budgetError}</p>}
          <ul className="space-y-3">
            {financeBudgets.filter((b) => b.periodKey === monthFilter).length === 0 ? (
              <li className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
                No budgets set for {monthFilter}.
              </li>
            ) : (
              financeBudgets
                .filter((b) => b.periodKey === monthFilter)
                .map((b) => {
                  const cat = b.payload.categoryId ? catById.get(b.payload.categoryId) : null;
                  const spentMinor = b.payload.categoryId
                    ? expenseByCategoryId.get(b.payload.categoryId) ?? 0
                    : null;
                  const pct =
                    spentMinor !== null
                      ? Math.min(100, Math.round((spentMinor / b.payload.limitMinor) * 100))
                      : null;
                  const over = spentMinor !== null && spentMinor > b.payload.limitMinor;

                  return (
                    <li
                      key={b.id}
                      className="surface-inset space-y-2 rounded-xl border border-white/[0.08] px-4 py-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-zinc-100">{b.payload.label}</span>
                          {cat && (
                            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                              {cat.payload.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              over ? 'text-rose-300' : 'text-emerald-300'
                            }`}
                          >
                            {spentMinor !== null
                              ? `${formatMinor(spentMinor, b.payload.currency)} / ${formatMinor(b.payload.limitMinor, b.payload.currency)}`
                              : `Limit ${formatMinor(b.payload.limitMinor, b.payload.currency)}`}
                          </span>
                          <ConfirmDeleteButton
                            compact
                            ariaLabel={`Delete budget ${b.payload.label}`}
                            onConfirm={() => deleteFinanceBudget(b)}
                          />
                        </div>
                      </div>
                      {pct !== null ? (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              over
                                ? 'bg-rose-400'
                                : pct >= 80
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      ) : (
                        <p className="text-[11px] text-zinc-500">
                          Link an expense category to track spent vs limit automatically.
                        </p>
                      )}
                    </li>
                  );
                })
            )}
          </ul>
        </section>
      )}

      {tab === 'net-worth' && (
        <section className="card-surface space-y-4 p-5">
          <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-300 uppercase">Net Worth Snapshot</h2>
          <form onSubmit={(e) => void handleSaveNetWorth(e)} className="flex flex-wrap gap-2">
            <input aria-label="Snapshot month" type="month" value={nwMonth} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) setNwMonth(e.target.value); }} className="input-base max-w-[180px] text-xs" required />
            <input value={nwAssets} onChange={(e) => setNwAssets(e.target.value)} placeholder="Total assets" className="input-base max-w-[160px] text-xs" required />
            <input value={nwLiab} onChange={(e) => setNwLiab(e.target.value)} placeholder="Total liabilities" className="input-base max-w-[160px] text-xs" required />
            <button type="submit" disabled={busy} className="btn-primary">Save snapshot</button>
          </form>
          {nwError && <p role="alert" className="text-xs text-rose-300">{nwError}</p>}
          <ul className="space-y-2">
            {sortedNetWorth.length === 0 ? (
              <li className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
                No net worth snapshots recorded yet.
              </li>
            ) : (
              [...sortedNetWorth].reverse().map((s) => {
                const delta = netWorthDeltaById.get(s.id);
                return (
                  <li key={s.id} className="surface-inset flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] px-4 py-2.5 text-sm">
                    <span className="font-mono text-xs text-zinc-300">{s.periodKey}</span>
                    <span className="font-mono text-xs tabular-nums text-zinc-400">
                      Assets {formatMinor(s.payload.totalAssetsMinor, s.payload.currency)} · Debt {formatMinor(s.payload.totalLiabilitiesMinor, s.payload.currency)}
                    </span>
                    <div className="flex items-center gap-2.5">
                      {delta !== undefined && (
                        <span className={`font-mono text-[11px] tabular-nums ${delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {delta >= 0 ? '+' : ''}
                          {formatMinor(delta, s.payload.currency)}
                        </span>
                      )}
                      <span className="font-mono font-medium tabular-nums text-sky-300">
                        {formatMinor(s.payload.netWorthMinor, s.payload.currency)}
                      </span>
                      <ConfirmDeleteButton
                        compact
                        ariaLabel={`Delete net worth snapshot ${s.periodKey}`}
                        onConfirm={() => deleteFinanceNetWorth(s)}
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>
      )}

      {txOpen && (
        <ModalDialog
          title={editingTx ? 'Edit Transaction' : 'Add Transaction'}
          subtitle="Amounts are encrypted as integer minor units in the browser."
          icon={<Wallet className="h-4 w-4 text-emerald-300" />}
          onClose={() => {
            setTxOpen(false);
            setEditingTx(null);
          }}
        >
          <form onSubmit={(e) => void handleSaveTx(e)} className="space-y-3.5">
            <div className="segmented-track grid w-full grid-cols-3 text-xs">
              {(['expense', 'income', 'transfer'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    setTxCategoryId('');
                  }}
                  className={`rounded-md py-1.5 capitalize transition ${
                    txType === t
                      ? 'bg-emerald-500/20 font-medium text-emerald-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Amount ({currency})</span>
                <input value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="499.00" className="input-base font-mono" required />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Date</span>
                <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="input-base" required />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Merchant / Title</span>
              <input value={txMerchant} onChange={(e) => setTxMerchant(e.target.value)} placeholder="e.g. Grocery Store" className="input-base" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>{txType === 'transfer' ? 'From account' : 'Account'}</span>
                <select value={txAccountId} onChange={(e) => setTxAccountId(e.target.value)} className="input-base text-xs">
                  <option value="">None</option>
                  {financeAccounts.map((a) => <option key={a.id} value={a.id}>{a.payload.name}</option>)}
                </select>
              </label>
              {txType === 'transfer' ? (
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>To account</span>
                  <select value={txToAccountId} onChange={(e) => setTxToAccountId(e.target.value)} className="input-base text-xs">
                    <option value="">None</option>
                    {financeAccounts.map((a) => <option key={a.id} value={a.id}>{a.payload.name}</option>)}
                  </select>
                </label>
              ) : (
                <label className="block space-y-1 text-xs font-medium text-zinc-300">
                  <span>Category</span>
                  <select value={txCategoryId} onChange={(e) => setTxCategoryId(e.target.value)} className="input-base text-xs">
                    <option value="">None</option>
                    {financeCategories
                      .filter((c) => c.payload.kind === txType)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.payload.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Notes</span>
              <input value={txDesc} onChange={(e) => setTxDesc(e.target.value)} className="input-base text-xs" />
            </label>
            {txError && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {txError}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full py-2">
              {busy ? 'Encrypting…' : editingTx ? 'Update transaction' : 'Save transaction'}
            </button>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="card-surface p-4">
      <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">{label}</p>
      <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
