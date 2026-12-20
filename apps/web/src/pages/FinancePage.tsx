import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2, Wallet, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  parseMajorToMinor,
  summarizeCashflow,
  type FinanceAccountType,
} from '@life-tracker/contracts';
import { COLOR_PALETTE, resolvePalette } from '../components/color-palette';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';

type Tab = 'overview' | 'transactions' | 'accounts' | 'budgets' | 'net-worth';

export function FinancePage() {
  const { profile } = useVault();
  const {
    financeAccounts,
    financeCategories,
    financeTransactions,
    financeBudgets,
    financeNetWorth,
    createFinanceAccount,
    deleteFinanceAccount,
    createFinanceCategory,
    saveFinanceTransaction,
    deleteFinanceTransaction,
    createFinanceBudget,
    deleteFinanceBudget,
    upsertFinanceNetWorth,
  } = useData();

  const currency = profile?.baseCurrency ?? 'INR';
  const today = getTodayIsoDate();
  const currentMonth = today.slice(0, 7);

  const [tab, setTab] = useState<Tab>('overview');
  const [monthFilter, setMonthFilter] = useState(currentMonth);
  const [search, setSearch] = useState('');

  // Quick modals
  const [txOpen, setTxOpen] = useState(false);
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
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<'income' | 'expense'>('expense');
  const [budgetLabel, setBudgetLabel] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [nwAssets, setNwAssets] = useState('');
  const [nwLiab, setNwLiab] = useState('');
  const [nwMonth, setNwMonth] = useState(currentMonth);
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

  const netWorthChart = useMemo(
    () =>
      financeNetWorth.map((s) => ({
        month: s.periodKey,
        netWorth: s.payload.netWorthMinor / 100,
      })),
    [financeNetWorth],
  );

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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate)) {
      setTxError('Use YYYY-MM-DD date format');
      return;
    }
    setBusy(true);
    try {
      await saveFinanceTransaction({
        periodKey: txDate.slice(0, 7),
        occurredYear: Number(txDate.slice(0, 4)),
        datePrecision: 'EXACT',
        payload: {
          type: txType,
          amountMinor,
          currency,
          accountId: txAccountId || null,
          toAccountId: txType === 'transfer' ? txToAccountId || null : null,
          categoryId: txCategoryId || null,
          merchant: txMerchant.trim() || undefined,
          description: txDesc.trim() || undefined,
          exactDate: txDate,
        },
      });
      setTxOpen(false);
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
    if (!accName.trim()) return;
    setBusy(true);
    try {
      await createFinanceAccount({
        name: accName.trim(),
        type: accType,
        currency,
        openingBalanceMinor: parseMajorToMinor(accOpening || '0'),
        color: COLOR_PALETTE[financeAccounts.length % COLOR_PALETTE.length]!.hex,
      });
      setAccName('');
      setAccOpening('0');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      await createFinanceCategory({
        name: catName.trim(),
        kind: catKind,
        color: COLOR_PALETTE[financeCategories.length % COLOR_PALETTE.length]!.hex,
      });
      setCatName('');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddBudget(e: FormEvent) {
    e.preventDefault();
    if (!budgetLabel.trim() || !budgetLimit.trim()) return;
    setBusy(true);
    try {
      await createFinanceBudget({
        periodKey: monthFilter,
        occurredYear: Number(monthFilter.slice(0, 4)),
        payload: {
          label: budgetLabel.trim(),
          limitMinor: parseMajorToMinor(budgetLimit),
          currency,
        },
      });
      setBudgetLabel('');
      setBudgetLimit('');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNetWorth(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const assets = parseMajorToMinor(nwAssets || '0');
      const liab = parseMajorToMinor(nwLiab || '0');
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
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
            Track · Zero-Knowledge Finance ({currency})
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50">
            Personal Finance
          </h1>
          <p className="mt-0.5 text-sm text-stone-400">
            Stored in integer minor units (paise/cents) inside encrypted envelopes. Exact dates, amounts, and merchants never touch Postgres in plaintext.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="input-base max-w-[155px] text-xs"
          />
          <button
            type="button"
            onClick={() => setTxOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Add transaction
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-1 rounded-lg border border-stone-800 bg-stone-900 p-0.5 text-xs w-fit">
        {(['overview', 'transactions', 'accounts', 'budgets', 'net-worth'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 capitalize transition ${
              tab === t
                ? 'bg-emerald-500/20 font-medium text-emerald-200'
                : 'text-stone-400 hover:text-stone-200'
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
            <KpiCard label="Net Cashflow" value={formatMinor(monthSummary.netMinor, currency)} tone="text-stone-100" />
            <KpiCard label="Savings Rate" value={`${monthSummary.savingsRatePct}%`} tone="text-sky-300" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-stone-800 bg-stone-900/50 p-5">
              <h2 className="mb-3 text-xs font-semibold tracking-wide text-stone-300 uppercase">
                Monthly Cashflow
              </h2>
              {monthlyChart.length === 0 ? (
                <div className="flex h-48 items-center justify-center text-xs text-stone-500">
                  Add transactions to chart cashflow.
                </div>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChart}>
                      <CartesianGrid stroke="#292524" strokeDasharray="3 3" />
                      <XAxis dataKey="month" stroke="#78716c" fontSize={11} />
                      <YAxis stroke="#78716c" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#1c1917', border: '1px solid #44403c', borderRadius: '8px', fontSize: '12px' }} />
                      <Bar dataKey="income" fill="#34d399" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="expense" fill="#fb7185" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-stone-800 bg-stone-900/50 p-5">
              <h2 className="mb-3 text-xs font-semibold tracking-wide text-stone-300 uppercase">
                Net Worth Trend
              </h2>
              {netWorthChart.length === 0 ? (
                <div className="flex h-48 items-center justify-center text-xs text-stone-500">
                  Log a monthly snapshot in Net Worth tab.
                </div>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={netWorthChart}>
                      <CartesianGrid stroke="#292524" strokeDasharray="3 3" />
                      <XAxis dataKey="month" stroke="#78716c" fontSize={11} />
                      <YAxis stroke="#78716c" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#1c1917', border: '1px solid #44403c', borderRadius: '8px', fontSize: '12px' }} />
                      <Line type="monotone" dataKey="netWorth" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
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
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search decrypted merchants, notes, categories…"
            className="input-base max-w-md text-xs"
          />
          {filteredTxns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-800 p-10 text-center text-sm text-stone-500">
              No transactions for {monthFilter}.
            </div>
          ) : (
            <ul className="divide-y divide-stone-800 rounded-xl border border-stone-800 bg-stone-900/50">
              {filteredTxns.map((tx) => (
                <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-stone-100">
                        {tx.payload.merchant || tx.payload.description || tx.payload.type}
                      </span>
                      <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[10px] uppercase text-stone-400">
                        {tx.payload.type}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-stone-500">
                      {tx.payload.exactDate ?? tx.periodKey}
                      {tx.payload.accountId ? ` · ${accById.get(tx.payload.accountId)?.payload.name ?? ''}` : ''}
                      {tx.payload.categoryId ? ` · ${catById.get(tx.payload.categoryId)?.payload.name ?? ''}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono font-medium ${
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
                      onClick={() => void deleteFinanceTransaction(tx)}
                      aria-label="Delete transaction"
                      className="rounded p-1 text-stone-500 hover:bg-stone-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'accounts' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/50 p-5">
            <h2 className="text-xs font-semibold tracking-wide text-stone-300 uppercase">Accounts</h2>
            <form onSubmit={(e) => void handleAddAccount(e)} className="grid gap-2 sm:grid-cols-4">
              <input value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Account name" className="input-base sm:col-span-2 text-xs" required />
              <select aria-label="Account type" value={accType} onChange={(e) => setAccType(e.target.value as FinanceAccountType)} className="input-base text-xs">
                <option value="savings">Savings</option>
                <option value="checking">Checking</option>
                <option value="credit">Credit</option>
                <option value="cash">Cash</option>
                <option value="investment">Investment</option>
                <option value="loan">Loan</option>
              </select>
              <input value={accOpening} onChange={(e) => setAccOpening(e.target.value)} placeholder="Opening" className="input-base text-xs" />
              <button type="submit" disabled={busy} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-stone-950 sm:col-span-4">
                Add account
              </button>
            </form>
            <ul className="space-y-2">
              {financeAccounts.map((a) => {
                const p = resolvePalette(a.payload.color);
                return (
                  <li key={a.id} className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-950 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${p.dotClass}`} />
                      {a.payload.name} <span className="text-xs text-stone-500">({a.payload.type})</span>
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-stone-200">
                        {formatMinor(accountBalances.get(a.id) ?? a.payload.openingBalanceMinor, a.payload.currency)}
                      </span>
                      <button type="button" onClick={() => void deleteFinanceAccount(a)} className="text-stone-500 hover:text-rose-300">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/50 p-5">
            <h2 className="text-xs font-semibold tracking-wide text-stone-300 uppercase">Categories</h2>
            <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
              <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="e.g. Groceries, Salary" className="input-base text-xs" required />
              <select aria-label="Category type" value={catKind} onChange={(e) => setCatKind(e.target.value as 'income' | 'expense')} className="input-base max-w-[110px] text-xs">
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
              <button type="submit" disabled={busy} className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-stone-950">Add</button>
            </form>
            <div className="flex flex-wrap gap-2">
              {financeCategories.map((c) => (
                <span key={c.id} className="rounded-full border border-stone-700 bg-stone-950 px-3 py-1 text-xs text-stone-200">
                  {c.payload.name} <span className="text-stone-500">({c.payload.kind})</span>
                </span>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'budgets' && (
        <section className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/50 p-5">
          <h2 className="text-xs font-semibold tracking-wide text-stone-300 uppercase">Budgets for {monthFilter}</h2>
          <form onSubmit={(e) => void handleAddBudget(e)} className="flex flex-wrap gap-2">
            <input value={budgetLabel} onChange={(e) => setBudgetLabel(e.target.value)} placeholder="Label (e.g. Food & Dining)" className="input-base max-w-xs text-xs" required />
            <input value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} placeholder="Monthly limit" className="input-base max-w-[150px] text-xs" required />
            <button type="submit" disabled={busy} className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-stone-950">Add budget</button>
          </form>
          <ul className="space-y-2">
            {financeBudgets.filter((b) => b.periodKey === monthFilter).map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-lg border border-stone-800 bg-stone-950 px-4 py-2.5 text-sm">
                <span>{b.payload.label}</span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-emerald-300">
                    Limit {formatMinor(b.payload.limitMinor, b.payload.currency)}
                  </span>
                  <button type="button" onClick={() => void deleteFinanceBudget(b)} className="text-stone-500 hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'net-worth' && (
        <section className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/50 p-5">
          <h2 className="text-xs font-semibold tracking-wide text-stone-300 uppercase">Net Worth Snapshot</h2>
          <form onSubmit={(e) => void handleSaveNetWorth(e)} className="flex flex-wrap gap-2">
            <input type="month" value={nwMonth} onChange={(e) => setNwMonth(e.target.value)} className="input-base max-w-[155px] text-xs" required />
            <input value={nwAssets} onChange={(e) => setNwAssets(e.target.value)} placeholder="Total assets" className="input-base max-w-[160px] text-xs" required />
            <input value={nwLiab} onChange={(e) => setNwLiab(e.target.value)} placeholder="Total liabilities" className="input-base max-w-[160px] text-xs" required />
            <button type="submit" disabled={busy} className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-stone-950">Save snapshot</button>
          </form>
          <ul className="space-y-2">
            {financeNetWorth.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-800 bg-stone-950 px-4 py-2.5 text-sm">
                <span className="font-mono text-xs text-stone-300">{s.periodKey}</span>
                <span className="font-mono text-xs text-stone-400">
                  Assets {formatMinor(s.payload.totalAssetsMinor, s.payload.currency)} · Debt {formatMinor(s.payload.totalLiabilitiesMinor, s.payload.currency)}
                </span>
                <span className="font-mono font-medium text-sky-300">
                  {formatMinor(s.payload.netWorthMinor, s.payload.currency)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {txOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-900 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-base font-semibold text-stone-100">
                <Wallet className="h-4 w-4 text-emerald-300" />
                Add Transaction
              </h2>
              <button type="button" onClick={() => setTxOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-stone-400" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveTx(e)} className="space-y-3">
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-stone-800 bg-stone-950 p-0.5 text-xs">
                {(['expense', 'income', 'transfer'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTxType(t)}
                    className={`rounded-md py-1.5 capitalize ${txType === t ? 'bg-emerald-500/20 text-emerald-200' : 'text-stone-400'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Amount ({currency})</span>
                  <input value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="499.00" className="input-base font-mono" required />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Date</span>
                  <input type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} className="input-base" required />
                </label>
              </div>
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Merchant / Title</span>
                <input value={txMerchant} onChange={(e) => setTxMerchant(e.target.value)} placeholder="e.g. Grocery Store" className="input-base" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>{txType === 'transfer' ? 'From account' : 'Account'}</span>
                  <select value={txAccountId} onChange={(e) => setTxAccountId(e.target.value)} className="input-base text-xs">
                    <option value="">None</option>
                    {financeAccounts.map((a) => <option key={a.id} value={a.id}>{a.payload.name}</option>)}
                  </select>
                </label>
                {txType === 'transfer' ? (
                  <label className="block space-y-1 text-xs text-stone-300">
                    <span>To account</span>
                    <select value={txToAccountId} onChange={(e) => setTxToAccountId(e.target.value)} className="input-base text-xs">
                      <option value="">None</option>
                      {financeAccounts.map((a) => <option key={a.id} value={a.id}>{a.payload.name}</option>)}
                    </select>
                  </label>
                ) : (
                  <label className="block space-y-1 text-xs text-stone-300">
                    <span>Category</span>
                    <select value={txCategoryId} onChange={(e) => setTxCategoryId(e.target.value)} className="input-base text-xs">
                      <option value="">None</option>
                      {financeCategories.map((c) => <option key={c.id} value={c.id}>{c.payload.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Notes</span>
                <input value={txDesc} onChange={(e) => setTxDesc(e.target.value)} className="input-base text-xs" />
              </label>
              {txError && <p className="text-xs text-rose-300">{txError}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-emerald-500 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400">
                {busy ? 'Encrypting…' : 'Save transaction'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-stone-800 bg-stone-900/50 p-4">
      <p className="text-xs uppercase text-stone-500">{label}</p>
      <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
