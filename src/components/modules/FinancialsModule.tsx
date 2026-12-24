import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import { exportToCsv } from '../../lib/csv';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  MODULE_LABELS,
  MODULE_ORDER,
  computeFinancialSnapshot,
  type AccrualSuggestion,
} from '../../lib/financialEngine';
import {
  DeleteButton,
  EmptyState,
  FieldLabel,
  MetricBlock,
  Modal,
  Panel,
  StatusText,
  SubTabBar,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../ui/Primitives';
import {
  clampNum,
  clampStr,
  formatCurrency,
  makeId,
  safeDate,
  todayIso,
  type BudgetItem,
  type FarmDataBundle,
  type FinancialTransaction,
  type LinkedModule,
  type TransactionStatus,
  type TransactionType,
} from '../../types/farm';

type FinTab = 'overview' | 'ledger' | 'flows' | 'statements' | 'aging' | 'budgets' | 'guide';
type DatePreset = 'all' | '30d' | '90d' | '2026' | 'custom';

interface Props {
  data: FarmDataBundle;
  seeding: boolean;
  onLoadSampleFinancials: () => Promise<void>;
  createItem: (
    col: 'transactions' | 'budgets',
    id: string,
    payload: never
  ) => Promise<boolean | undefined>;
  updateItem: (
    col: 'transactions' | 'budgets',
    id: string,
    patch: never
  ) => Promise<boolean | undefined>;
  deleteItem: (
    col: 'transactions' | 'budgets',
    id: string
  ) => Promise<boolean | undefined>;
}

function shiftDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function FinancialsModule({
  data,
  seeding,
  onLoadSampleFinancials,
  createItem,
  updateItem,
  deleteItem,
}: Props) {
  const currency = data.profile?.currency || 'USD';
  const farmName = data.profile?.farmName || 'Fieldledger Farm';
  const today = todayIso();

  const [tab, setTab] = useState<FinTab>('overview');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customStart, setCustomStart] = useState('2026-09-01');
  const [customEnd, setCustomEnd] = useState(today);

  // Ledger filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [moduleFilter, setModuleFilter] = useState<'all' | LinkedModule>('all');

  // Aging view switch
  const [agingSide, setAgingSide] = useState<'receivables' | 'payables'>('receivables');

  // Transaction creation modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txCategory, setTxCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [txDescription, setTxDescription] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(today);
  const [txCounterparty, setTxCounterparty] = useState('');
  const [txStatus, setTxStatus] = useState<TransactionStatus>('pending');
  const [txModule, setTxModule] = useState<LinkedModule>('crops');
  const [txSaving, setTxSaving] = useState(false);

  // Invoice / Voucher preview modal
  const [previewTx, setPreviewTx] = useState<FinancialTransaction | null>(null);

  // Accrual posting state
  const [postingId, setPostingId] = useState<string | null>(null);

  // Budget modal
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [bgPeriod, setBgPeriod] = useState('2026');
  const [bgModule, setBgModule] = useState<LinkedModule>('crops');
  const [bgType, setBgType] = useState<TransactionType>('expense');
  const [bgCategory, setBgCategory] = useState('Fertilizer & Crop Care');
  const [bgPlanned, setBgPlanned] = useState('');
  const [bgNotes, setBgNotes] = useState('');
  const [bgSaving, setBgSaving] = useState(false);

  // Date bounds
  const { periodStart, periodEnd, periodLabel } = useMemo(() => {
    if (datePreset === '30d') {
      return { periodStart: shiftDays(today, -30), periodEnd: today, periodLabel: 'Last 30 days' };
    }
    if (datePreset === '90d') {
      return { periodStart: shiftDays(today, -90), periodEnd: today, periodLabel: 'Last 90 days' };
    }
    if (datePreset === '2026') {
      return { periodStart: '2026-01-01', periodEnd: '2026-12-31', periodLabel: 'FY 2026' };
    }
    if (datePreset === 'custom') {
      return {
        periodStart: customStart || undefined,
        periodEnd: customEnd || undefined,
        periodLabel: `${customStart || 'Start'} – ${customEnd || 'End'}`,
      };
    }
    return { periodStart: undefined, periodEnd: undefined, periodLabel: 'All time' };
  }, [datePreset, customStart, customEnd, today]);

  const snap = useMemo(
    () => computeFinancialSnapshot(data, periodStart, periodEnd),
    [data, periodStart, periodEnd]
  );

  // Filtered ledger list
  const filteredLedger = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.transactions
      .filter((t) => {
        if (periodStart && t.date < periodStart) return false;
        if (periodEnd && t.date > periodEnd) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (moduleFilter !== 'all' && t.linkedModule !== moduleFilter) return false;
        if (needle) {
          const hay = `${t.description} ${t.category} ${t.counterparty} ${t.linkedModule} ${t.date}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.transactions, periodStart, periodEnd, typeFilter, statusFilter, moduleFilter, search]);

  const activeAging = agingSide === 'receivables' ? snap.arAging : snap.apAging;

  const openCount = snap.arAging.items.length + snap.apAging.items.length;
  const overdueTotalCount =
    data.transactions.filter((t) => t.status === 'overdue').length;
  const pendingAuditsCount = data.complianceLogs.filter((c) => c.status !== 'certified').length;

  const budgetChartData = useMemo(() => {
    return snap.budgetRows.map((row) => ({
      name: `${MODULE_LABELS[row.budget.module].split(' & ')[0]} (${row.budget.budgetType === 'income' ? 'Rev' : 'Exp'})`,
      planned: row.budget.plannedAmount,
      actual: row.actualAmount,
    }));
  }, [snap.budgetRows]);

  // Handlers
  const openNewTxModal = (preset?: {
    type?: TransactionType;
    module?: LinkedModule;
    category?: string;
    description?: string;
    amount?: number;
    counterparty?: string;
  }) => {
    const nextType = preset?.type || 'expense';
    setTxType(nextType);
    const cats = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    setTxCategory(preset?.category || cats[0]);
    setTxModule(preset?.module || 'crops');
    setTxDescription(preset?.description || '');
    setTxAmount(preset?.amount ? String(preset.amount) : '');
    setTxCounterparty(preset?.counterparty || '');
    setTxDate(today);
    setTxStatus('pending');
    setTxModalOpen(true);
  };

  const handleTxTypeChange = (next: TransactionType) => {
    setTxType(next);
    const cats = next === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!cats.includes(txCategory)) {
      setTxCategory(cats[0]);
    }
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (txSaving) return;
    setTxSaving(true);
    try {
      const ok = await createItem(
        'transactions',
        makeId('tx'),
        {
          type: txType,
          category: clampStr(txCategory, 60),
          description: clampStr(txDescription, 160),
          amount: clampNum(Number(txAmount), 0.01, 100000000),
          date: safeDate(txDate),
          counterparty: clampStr(txCounterparty, 100),
          status: txStatus,
          linkedModule: txModule,
        } as never
      );
      if (ok) {
        setTxModalOpen(false);
        setTxDescription('');
        setTxAmount('');
        setTxCounterparty('');
      }
    } finally {
      setTxSaving(false);
    }
  };

  const handlePostAccrual = async (acc: AccrualSuggestion, status: TransactionStatus = 'pending') => {
    if (postingId) return;
    setPostingId(acc.id);
    try {
      await createItem(
        'transactions',
        makeId('tx'),
        {
          type: 'expense',
          category: clampStr(acc.category, 60),
          description: clampStr(acc.description, 160),
          amount: clampNum(acc.suggestedAmount, 0.01, 100000000),
          date: today,
          counterparty: clampStr(acc.counterparty, 100),
          status,
          linkedModule: acc.linkedModule,
        } as never
      );
    } finally {
      setPostingId(null);
    }
  };

  const openNewBudgetModal = () => {
    setEditingBudget(null);
    setBgPeriod('2026');
    setBgModule('crops');
    setBgType('expense');
    setBgCategory('Fertilizer & Crop Care');
    setBgPlanned('');
    setBgNotes('');
    setBudgetModalOpen(true);
  };

  const openEditBudgetModal = (b: BudgetItem) => {
    setEditingBudget(b);
    setBgPeriod(b.period);
    setBgModule(b.module);
    setBgType(b.budgetType);
    setBgCategory(b.category);
    setBgPlanned(String(b.plannedAmount));
    setBgNotes(b.notes || '');
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bgSaving) return;
    setBgSaving(true);
    try {
      if (editingBudget) {
        // Strictly send only mutable fields allowed by firestore.rules
        const ok = await updateItem(
          'budgets',
          editingBudget.id,
          {
            period: clampStr(bgPeriod, 20),
            category: clampStr(bgCategory, 60),
            plannedAmount: clampNum(Number(bgPlanned), 0, 100000000),
            notes: clampStr(bgNotes, 300),
          } as never
        );
        if (ok) setBudgetModalOpen(false);
      } else {
        const ok = await createItem(
          'budgets',
          makeId('bgt'),
          {
            period: clampStr(bgPeriod, 20),
            module: bgModule,
            category: clampStr(bgCategory, 60),
            budgetType: bgType,
            plannedAmount: clampNum(Number(bgPlanned), 0, 100000000),
            notes: clampStr(bgNotes, 300),
          } as never
        );
        if (ok) setBudgetModalOpen(false);
      }
    } finally {
      setBgSaving(false);
    }
  };

  const handleExportContextCsv = () => {
    if (tab === 'flows') {
      exportToCsv(
        'farm-cross-module-flows',
        snap.moduleFlows.map((r) => ({
          module: r.label,
          inputs: r.inputSummary,
          operationalCost: r.operationalInputCost,
          postedExpense: r.postedExpense,
          outputs: r.outputSummary,
          postedRevenue: r.postedRevenue,
          netPosted: r.netPosted,
          assetValue: r.assetValue,
        })) as Record<string, unknown>[],
        [
          { key: 'module', label: 'Module' },
          { key: 'inputs', label: 'Physical/Operational Inputs' },
          { key: 'operationalCost', label: 'Operational Cost / Accrual' },
          { key: 'postedExpense', label: 'Posted Expense' },
          { key: 'outputs', label: 'Physical/Operational Outputs' },
          { key: 'postedRevenue', label: 'Posted Revenue' },
          { key: 'netPosted', label: 'Net Posted' },
          { key: 'assetValue', label: 'Asset Value' },
        ]
      );
      return;
    }

    if (tab === 'budgets') {
      exportToCsv(
        'farm-budgets-variance',
        snap.budgetRows.map((r) => ({
          period: r.budget.period,
          module: MODULE_LABELS[r.budget.module],
          type: r.budget.budgetType,
          category: r.budget.category,
          planned: r.budget.plannedAmount,
          actual: r.actualAmount,
          variance: r.variance,
          utilizationPct: r.utilizationPct,
          notes: r.budget.notes,
        })) as Record<string, unknown>[],
        [
          { key: 'period', label: 'Period' },
          { key: 'module', label: 'Module' },
          { key: 'type', label: 'Type' },
          { key: 'category', label: 'Category' },
          { key: 'planned', label: 'Planned' },
          { key: 'actual', label: 'Actual' },
          { key: 'variance', label: 'Variance' },
          { key: 'utilizationPct', label: 'Utilization %' },
          { key: 'notes', label: 'Notes' },
        ]
      );
      return;
    }

    if (tab === 'aging') {
      exportToCsv(
        `farm-${agingSide}-aging`,
        activeAging.items.map((it) => ({
          date: it.tx.date,
          daysOld: it.daysOld,
          bucket: it.bucket,
          counterparty: it.tx.counterparty,
          description: it.tx.description,
          module: it.tx.linkedModule,
          amount: it.tx.amount,
          status: it.tx.status,
        })) as Record<string, unknown>[],
        [
          { key: 'date', label: 'Invoice Date' },
          { key: 'daysOld', label: 'Days Old' },
          { key: 'bucket', label: 'Aging Bucket' },
          { key: 'counterparty', label: 'Counterparty' },
          { key: 'description', label: 'Description' },
          { key: 'module', label: 'Module' },
          { key: 'amount', label: 'Amount' },
          { key: 'status', label: 'Status' },
        ]
      );
      return;
    }

    if (tab === 'statements') {
      const rows = [
        { section: 'Income Statement', lineItem: 'Total Revenue (Posted)', amount: snap.postedRevenue },
        ...snap.revenueByCategory.map((c) => ({ section: 'Revenue Stream', lineItem: c.name, amount: c.value })),
        { section: 'Income Statement', lineItem: 'Total Operating Expenses (Posted)', amount: snap.postedExpense },
        ...snap.expenseByCategory.map((c) => ({ section: 'Operating Expense', lineItem: c.name, amount: c.value })),
        { section: 'Income Statement', lineItem: 'Net Operating Income', amount: snap.netProfit },
        { section: 'Balance Sheet', lineItem: 'Accounts Receivable (AR)', amount: snap.accountsReceivable },
        { section: 'Balance Sheet', lineItem: 'On-Hand Inventory Assets', amount: snap.inventoryAssetValue },
        { section: 'Balance Sheet', lineItem: 'Machinery Fleet Book Value', amount: snap.fleetBookValue },
        { section: 'Balance Sheet', lineItem: 'Total Assets (Estimated)', amount: snap.totalAssets },
        { section: 'Balance Sheet', lineItem: 'Accounts Payable (AP)', amount: snap.accountsPayable },
        { section: 'Balance Sheet', lineItem: 'Estimated Net Worth / Equity', amount: snap.netWorth },
        { section: 'Unit CoP', lineItem: 'Cost per Acre', amount: snap.copPerAcre },
        { section: 'Unit CoP', lineItem: 'Cost per Metric Ton Crop', amount: snap.copPerTonCrop },
        { section: 'Unit CoP', lineItem: 'Cost per Active Head', amount: snap.copPerHead },
        { section: 'Unit CoP', lineItem: 'Feed Cost per Liter Milk', amount: snap.feedCostPerLiterMilk },
        { section: 'Unit CoP', lineItem: 'Cost per Labor Hour', amount: snap.costPerLaborHour },
        { section: 'Unit CoP', lineItem: 'Cost per Machine Hour', amount: snap.costPerMachineHour },
      ];
      exportToCsv('farm-financial-statements', rows as Record<string, unknown>[], [
        { key: 'section', label: 'Section' },
        { key: 'lineItem', label: 'Line Item' },
        { key: 'amount', label: `Amount (${currency})` },
      ]);
      return;
    }

    exportToCsv(
      'farm-general-ledger',
      filteredLedger as unknown as Record<string, unknown>[],
      [
        { key: 'date', label: 'Date' },
        { key: 'type', label: 'Type' },
        { key: 'category', label: 'Category' },
        { key: 'description', label: 'Description' },
        { key: 'counterparty', label: 'Counterparty' },
        { key: 'linkedModule', label: 'Module' },
        { key: 'amount', label: 'Amount' },
        { key: 'status', label: 'Status' },
      ]
    );
  };

  return (
    <div className="space-y-6">
      {/* Global Period & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 p-1.5 glass-track rounded-xl">
            {(
              [
                { id: 'all', label: 'All time' },
                { id: '30d', label: '30d' },
                { id: '90d', label: '90d' },
                { id: '2026', label: 'FY 2026' },
                { id: 'custom', label: 'Custom' },
              ] as { id: DatePreset; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDatePreset(p.id)}
                className={`px-2.5 py-1 text-xs rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  datePreset === p.id
                    ? 'glass-active-pill font-semibold text-[#143F27]'
                    : 'glass-tab-idle font-medium'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Period start date"
                className="px-2 py-1 text-xs glass-input rounded-lg text-[#141D17]"
              />
              <span className="text-xs text-[#516056]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Period end date"
                className="px-2 py-1 text-xs glass-input rounded-lg text-[#141D17]"
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onLoadSampleFinancials()}
            className={btnSecondaryCls}
          >
            <Database className="w-3.5 h-3.5" />
            {seeding ? 'Loading...' : 'Load sample financials'}
          </button>
          <button type="button" onClick={handleExportContextCsv} className={btnSecondaryCls}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button type="button" onClick={() => openNewTxModal()} className={btnPrimaryCls}>
            <Plus className="w-3.5 h-3.5" />
            Record entry
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="overflow-x-auto pb-1">
        <SubTabBar<FinTab>
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'ledger', label: 'General Ledger', count: data.transactions.length },
            { id: 'flows', label: 'Cross-Module Flow', count: snap.accrualSuggestions.length },
            { id: 'statements', label: 'Statements & CoP' },
            { id: 'aging', label: 'AR / AP Aging', count: openCount },
            { id: 'budgets', label: 'Budgets & Variance', count: data.budgets.length },
            { id: 'guide', label: 'Working Instructions' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <MetricBlock
              label="Total Revenue"
              value={formatCurrency(snap.postedRevenue, currency)}
              sublabel={`${formatCurrency(snap.settledRevenue, currency)} collected`}
              tone="good"
            />
            <MetricBlock
              label="Operating Costs"
              value={formatCurrency(snap.postedExpense, currency)}
              sublabel={`${formatCurrency(snap.settledExpense, currency)} paid`}
            />
            <MetricBlock
              label="Net Profit"
              value={formatCurrency(snap.netProfit, currency)}
              sublabel={snap.postedRevenue > 0 ? `${snap.profitMarginPct}% margin` : '—'}
              tone={snap.netProfit >= 0 ? 'good' : 'alert'}
            />
            <MetricBlock
              label="Net Cash Flow"
              value={formatCurrency(snap.netCashFlow, currency)}
              sublabel="Settled cash basis"
              tone={snap.netCashFlow >= 0 ? 'good' : 'warning'}
            />
            <MetricBlock
              label="Receivables (AR)"
              value={formatCurrency(snap.accountsReceivable, currency)}
              sublabel={
                snap.overdueReceivable > 0
                  ? `${formatCurrency(snap.overdueReceivable, currency)} overdue`
                  : 'All current'
              }
              tone={snap.overdueReceivable > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="Payables (AP)"
              value={formatCurrency(snap.accountsPayable, currency)}
              sublabel={
                snap.overduePayable > 0
                  ? `${formatCurrency(snap.overduePayable, currency)} overdue`
                  : 'No overdue bills'
              }
              tone={snap.overduePayable > 0 ? 'alert' : 'default'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Panel className="p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold font-display text-[#141D17]">
                    Monthly Cash Flow & Cumulative Net
                  </h3>
                  <p className="text-xs text-[#516056]">
                    Posted income vs operating expense with cumulative net trend ({periodLabel}).
                  </p>
                </div>
              </div>
              {snap.monthlySeries.length === 0 ? (
                <div className="py-14 text-center text-xs text-[#516056]">
                  Load sample financials or record entries to plot cash flow trends.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={snap.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                        width={62}
                      />
                      <Tooltip
                        formatter={(v) => formatCurrency(Number(v ?? 0), currency)}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #D8E0D8',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="income" name="Revenue" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" name="Expense" fill="#B46912" radius={[4, 4, 0, 0]} />
                      <Line
                        type="monotone"
                        dataKey="cumulative"
                        name="Cumulative Net"
                        stroke="#1D5B79"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel className="p-5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Expenses by Category
              </h3>
              <p className="text-xs text-[#516056] mb-4">
                Top posted cost drivers ({periodLabel}).
              </p>
              {snap.expenseByCategory.length === 0 ? (
                <div className="py-14 text-center text-xs text-[#516056]">
                  No expense entries in this period.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={snap.expenseByCategory.slice(0, 6)}
                      layout="vertical"
                      margin={{ left: 4, right: 12 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 10, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={116}
                        tick={{ fontSize: 10, fill: '#516056' }}
                      />
                      <Tooltip
                        formatter={(v) => formatCurrency(Number(v ?? 0), currency)}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #D8E0D8',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="value" name="Spend" fill="#B46912" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>
          </div>

          {/* Actionable Cross-Module Attention Panel */}
          <Panel className="p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Accounting Attention & Cross-Module Signals
                </h3>
                <p className="text-xs text-[#516056]">
                  Live operational triggers from Livestock, Inventory, Labor, Compliance, and AR/AP.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setTab('aging')}
                className="text-left p-4 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#B42318]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  Overdue Invoices & Bills
                </div>
                <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#141D17]">
                  {overdueTotalCount}
                </div>
                <div className="mt-0.5 text-[11px] text-[#516056]">
                  AR {formatCurrency(snap.overdueReceivable, currency)} · AP {formatCurrency(snap.overduePayable, currency)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('flows')}
                className="text-left p-4 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#1D5B79]">
                  <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                  Unposted Accrual Suggestions
                </div>
                <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#141D17]">
                  {snap.accrualSuggestions.length}
                </div>
                <div className="mt-0.5 text-[11px] text-[#516056]">
                  Review rations, payroll & fleet depr.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('flows')}
                className="text-left p-4 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#B46912]">
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  Low-Stock Reorder Budget
                </div>
                <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#141D17]">
                  {formatCurrency(snap.lowStockReorderEst, currency)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#516056]">
                  {snap.lowStockCount} SKU{snap.lowStockCount === 1 ? '' : 's'} at or below reorder point
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('statements')}
                className="text-left p-4 rounded-lg border border-[#E7ECE7] hover:bg-[#F6F8F6] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#1E5C3A]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Estimated Farm Net Worth
                </div>
                <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#141D17]">
                  {formatCurrency(snap.netWorth, currency)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#516056]">
                  {pendingAuditsCount} compliance audit{pendingAuditsCount === 1 ? '' : 's'} pending
                </div>
              </button>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* ==================== TAB 2: GENERAL LEDGER ==================== */}
      {tab === 'ledger' ? (
        <div className="space-y-4">
          <Panel className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-[#6D7A71] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search description, counterparty, category..."
                  className={`${inputCls} pl-8 py-1.5 text-xs`}
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
                className={`${inputCls} py-1.5 text-xs`}
                aria-label="Filter by entry type"
              >
                <option value="all">All types</option>
                <option value="income">Income / Sales</option>
                <option value="expense">Operating Expense</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)}
                className={`${inputCls} py-1.5 text-xs`}
                aria-label="Filter by settlement status"
              >
                <option value="all">All statuses</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
              </select>
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value as 'all' | LinkedModule)}
                className={`${inputCls} py-1.5 text-xs`}
                aria-label="Filter by module"
              >
                <option value="all">All modules</option>
                {MODULE_ORDER.map((m) => (
                  <option key={m} value={m}>
                    {MODULE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            {filteredLedger.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No matching ledger entries"
                  description="Adjust your filters, load sample commercial financials, or record a new invoice or expense."
                  actionLabel="Record entry"
                  onAction={() => openNewTxModal()}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Description</th>
                      <th className="py-2.5 px-4 font-medium">Category</th>
                      <th className="py-2.5 px-4 font-medium">Counterparty</th>
                      <th className="py-2.5 px-4 font-medium">Module</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredLedger.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#141D17] min-w-[200px]">
                          <button
                            type="button"
                            onClick={() => setPreviewTx(tx)}
                            className="text-left hover:text-[#1E5C3A] hover:underline cursor-pointer"
                          >
                            {tx.description}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                          {tx.counterparty || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                          {MODULE_LABELS[tx.linkedModule]}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            tx.type === 'income' ? 'text-[#1E5C3A]' : 'text-[#141D17]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatCurrency(tx.amount, currency)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={tx.status}
                            tone={
                              tx.status === 'paid'
                                ? 'good'
                                : tx.status === 'overdue'
                                  ? 'alert'
                                  : 'warning'
                            }
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2.5">
                            {tx.status !== 'paid' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateItem('transactions', tx.id, { status: 'paid' } as never)
                                  }
                                  className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                                >
                                  Mark paid
                                </button>
                                {tx.status === 'pending' ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateItem(
                                        'transactions',
                                        tx.id,
                                        { status: 'overdue' } as never
                                      )
                                    }
                                    className="text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
                                  >
                                    Overdue
                                  </button>
                                ) : null}
                              </>
                            ) : (
                              <span className="text-[11px] text-[#7A887E]">Settled</span>
                            )}
                            <DeleteButton onClick={() => void deleteItem('transactions', tx.id)} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== TAB 3: CROSS-MODULE FLOW ==================== */}
      {tab === 'flows' ? (
        <div className="space-y-6">
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Enterprise Revenue vs Operating Cost by Module
                </h3>
                <p className="text-xs text-[#516056]">
                  Posted General Ledger totals across every farm enterprise ({periodLabel}).
                </p>
              </div>
            </div>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={snap.enterpriseChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#516056' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                    width={62}
                  />
                  <Tooltip
                    formatter={(v) => formatCurrency(Number(v ?? 0), currency)}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #D8E0D8',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="revenue" name="Posted Revenue" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cost" name="Posted Expense" fill="#B46912" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          {/* 7-Module Inputs & Outputs Matrix */}
          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7ECE7]">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                All-Module Inputs & Outputs Matrix
              </h3>
              <p className="text-xs text-[#516056] mt-0.5">
                Live operational inputs (stock deductions, daily rations, crew hours, fleet wear) paired with outputs and posted ledger totals.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Module</th>
                    <th className="py-2.5 px-4 font-medium">Operational Inputs</th>
                    <th className="py-2.5 px-4 font-medium text-right">Operational Cost</th>
                    <th className="py-2.5 px-4 font-medium text-right">Posted Expense</th>
                    <th className="py-2.5 px-4 font-medium">Operational Outputs</th>
                    <th className="py-2.5 px-4 font-medium text-right">Posted Revenue</th>
                    <th className="py-2.5 px-4 font-medium text-right">Net Posted</th>
                    <th className="py-2.5 px-4 font-medium text-right">Asset Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {snap.moduleFlows.map((row) => (
                    <tr key={row.moduleId} className="hover:bg-[#F6F8F6]">
                      <td className="py-3 px-4 font-semibold text-[#141D17] whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-3 px-4 text-[#516056] min-w-[165px]">
                        <div className="text-[#141D17]">{row.inputSummary}</div>
                        <div className="text-[11px] text-[#6D7A71]">{row.operationalLabel}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B46912] whitespace-nowrap">
                        {row.operationalInputCost > 0
                          ? formatCurrency(row.operationalInputCost, currency)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#141D17] whitespace-nowrap">
                        {row.postedExpense > 0
                          ? formatCurrency(row.postedExpense, currency)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-[#516056] min-w-[170px]">
                        {row.outputSummary}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1E5C3A] whitespace-nowrap">
                        {row.postedRevenue > 0
                          ? formatCurrency(row.postedRevenue, currency)
                          : '—'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          row.netPosted > 0
                            ? 'text-[#1E5C3A]'
                            : row.netPosted < 0
                              ? 'text-[#B42318]'
                              : 'text-[#6D7A71]'
                        }`}
                      >
                        {row.netPosted === 0 ? '—' : formatCurrency(row.netPosted, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1D5B79] whitespace-nowrap">
                        {row.assetValue > 0 ? formatCurrency(row.assetValue, currency) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* One-Click Accrual Reconciliation */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Unposted Operational Accruals (No Double-Counting)
              </h3>
              <p className="text-xs text-[#516056]">
                Official P&L statements only count posted ledger entries. Post remaining operational costs below in one click when closing your period.
              </p>
            </div>

            {snap.accrualSuggestions.length === 0 ? (
              <Panel className="p-6 text-center text-xs text-[#516056]">
                All live operational costs from daily rations, crew timesheets, and fleet depreciation are reconciled with the General Ledger.
              </Panel>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {snap.accrualSuggestions.map((acc) => (
                  <Panel key={acc.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-[#1D5B79]">{acc.sourceLabel}</div>
                      <h4 className="text-sm font-semibold text-[#141D17]">{acc.label}</h4>
                      <p className="text-xs text-[#516056]">{acc.description}</p>
                      <div className="pt-2 space-y-1 text-xs border-t border-[#E7ECE7]">
                        <div className="flex justify-between">
                          <span className="text-[#516056]">Operational total</span>
                          <span className="font-mono tabular-nums text-[#141D17]">
                            {formatCurrency(acc.operationalTotal, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#516056]">Already posted</span>
                          <span className="font-mono tabular-nums text-[#516056]">
                            {formatCurrency(acc.postedTotal, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between font-semibold">
                          <span className="text-[#141D17]">Suggested posting</span>
                          <span className="font-mono tabular-nums text-[#B46912]">
                            {formatCurrency(acc.suggestedAmount, currency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={postingId === acc.id}
                        onClick={() => void handlePostAccrual(acc, 'pending')}
                        className={`${btnPrimaryCls} flex-1`}
                      >
                        {postingId === acc.id ? 'Posting...' : 'Post pending'}
                      </button>
                      <button
                        type="button"
                        disabled={postingId === acc.id}
                        onClick={() => void handlePostAccrual(acc, 'paid')}
                        className={btnSecondaryCls}
                      >
                        Post paid
                      </button>
                    </div>
                  </Panel>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* ==================== TAB 4: STATEMENTS & CoP ==================== */}
      {tab === 'statements' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#516056]">
              Reporting period: <span className="font-medium text-[#141D17]">{periodLabel}</span> · Currency:{' '}
              <span className="font-mono font-medium text-[#141D17]">{currency}</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className={btnPrimaryCls}
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>

          <div id="financial-report-printable" className="space-y-6">
            <Panel className="p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7ECE7] pb-4">
                <div>
                  <h2 className="text-xl font-bold font-display text-[#141D17]">
                    {farmName} — Financial Statements
                  </h2>
                  <p className="text-xs text-[#516056] mt-0.5">
                    Commercial Income Statement (P&L), Balance Sheet Snapshot & Unit Cost of Production · {periodLabel}
                  </p>
                </div>
                <div className="text-right text-xs text-[#516056] font-mono tabular-nums">
                  <div>Generated: {today}</div>
                  <div>Basis: Posted Ledger + Live Assets</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Income Statement (P&L) */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold font-display text-[#141D17]">
                    Income Statement (Profit & Loss)
                  </h3>
                  <div className="divide-y divide-black/[0.06] border border-white/70 bg-white/30 backdrop-blur-sm rounded-xl overflow-hidden text-xs">
                    <div className="px-4 py-2 bg-white/45 font-semibold text-[#141D17]">
                      Revenue Streams
                    </div>
                    {snap.revenueByCategory.length === 0 ? (
                      <div className="px-4 py-2.5 text-[#6D7A71]">No posted revenue.</div>
                    ) : (
                      snap.revenueByCategory.map((c) => (
                        <div key={c.name} className="px-4 py-2 flex justify-between gap-4">
                          <span className="text-[#516056]">{c.name}</span>
                          <span className="font-mono tabular-nums text-[#141D17]">
                            {formatCurrency(c.value, currency)}
                          </span>
                        </div>
                      ))
                    )}
                    <div className="px-4 py-2.5 flex justify-between font-semibold bg-[#1E5C3A]/10 text-[#1E5C3A]">
                      <span>Total Revenue</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(snap.postedRevenue, currency)}
                      </span>
                    </div>

                    <div className="px-4 py-2 bg-white/45 font-semibold text-[#141D17]">
                      Operating Expenses
                    </div>
                    {snap.expenseByCategory.length === 0 ? (
                      <div className="px-4 py-2.5 text-[#6D7A71]">No posted expenses.</div>
                    ) : (
                      snap.expenseByCategory.map((c) => (
                        <div key={c.name} className="px-4 py-2 flex justify-between gap-4">
                          <span className="text-[#516056]">{c.name}</span>
                          <span className="font-mono tabular-nums text-[#141D17]">
                            {formatCurrency(c.value, currency)}
                          </span>
                        </div>
                      ))
                    )}
                    <div className="px-4 py-2.5 flex justify-between font-semibold bg-white/45 text-[#141D17]">
                      <span>Total Operating Expenses</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(snap.postedExpense, currency)}
                      </span>
                    </div>

                    <div
                      className={`px-4 py-3 flex justify-between font-bold text-sm ${
                        snap.netProfit >= 0
                          ? 'bg-[#1E5C3A]/12 text-[#1E5C3A]'
                          : 'bg-[#B42318]/12 text-[#B42318]'
                      }`}
                    >
                      <span>Net Operating Income ({snap.profitMarginPct}%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(snap.netProfit, currency)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Farm Balance Sheet Snapshot */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold font-display text-[#141D17]">
                    Balance Sheet Snapshot (Estimated)
                  </h3>
                  <div className="divide-y divide-black/[0.06] border border-white/70 bg-white/30 backdrop-blur-sm rounded-xl overflow-hidden text-xs">
                    <div className="px-4 py-2 bg-white/45 font-semibold text-[#141D17]">
                      Current & Fixed Assets
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-4">
                      <span className="text-[#516056]">Cash-basis Net (All-time settled)</span>
                      <span className="font-mono tabular-nums text-[#141D17]">
                        {formatCurrency(
                          Math.max(0, snap.totalAssets - snap.accountsReceivable - snap.inventoryAssetValue - snap.fleetBookValue),
                          currency
                        )}
                      </span>
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-4">
                      <span className="text-[#516056]">Accounts Receivable (Open sales)</span>
                      <span className="font-mono tabular-nums text-[#141D17]">
                        {formatCurrency(snap.accountsReceivable, currency)}
                      </span>
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-4">
                      <span className="text-[#516056]">On-Hand Input Inventory ({data.inventoryItems.length} SKUs)</span>
                      <span className="font-mono tabular-nums text-[#141D17]">
                        {formatCurrency(snap.inventoryAssetValue, currency)}
                      </span>
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-4">
                      <div>
                        <div className="text-[#516056]">Machinery Fleet (Book Value)</div>
                        <div className="text-[11px] text-[#7A887E]">
                          Cost {formatCurrency(snap.fleetPurchaseValue, currency)} · Accum. depr. {formatCurrency(snap.fleetDepreciation, currency)}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-[#141D17] whitespace-nowrap">
                        {formatCurrency(snap.fleetBookValue, currency)}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between font-semibold bg-white/45 text-[#141D17]">
                      <span>Total Assets</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(snap.totalAssets, currency)}
                      </span>
                    </div>

                    <div className="px-4 py-2 bg-white/45 font-semibold text-[#141D17]">
                      Current Liabilities
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-4">
                      <span className="text-[#516056]">Accounts Payable (Open bills)</span>
                      <span className="font-mono tabular-nums text-[#B42318]">
                        {formatCurrency(snap.accountsPayable, currency)}
                      </span>
                    </div>

                    <div className="px-4 py-3 flex justify-between font-bold text-sm bg-[#1E5C3A]/12 text-[#1E5C3A]">
                      <span>Owner&apos;s Equity / Net Worth</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(snap.netWorth, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Unit Cost of Production (CoP) */}
              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Unit Cost of Production (CoP) Benchmarks
                </h3>
                <div className="overflow-x-auto border border-[#E7ECE7] rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Metric</th>
                        <th className="py-2.5 px-4 font-medium">Source Basis</th>
                        <th className="py-2.5 px-4 font-medium text-right">Volume</th>
                        <th className="py-2.5 px-4 font-medium text-right">Unit Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7ECE7]">
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Operating Cost per Acre</td>
                        <td className="py-2.5 px-4 text-[#516056]">Posted expenses ÷ mapped field acreage</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalAcres.toLocaleString()} ac
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141D17]">
                          {formatCurrency(snap.copPerAcre, currency)} / ac
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Revenue per Acre</td>
                        <td className="py-2.5 px-4 text-[#516056]">Posted revenue ÷ mapped field acreage</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalAcres.toLocaleString()} ac
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#1E5C3A]">
                          {formatCurrency(snap.revenuePerAcre, currency)} / ac
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Crop Cost per Metric Ton</td>
                        <td className="py-2.5 px-4 text-[#516056]">Crop + inventory + field stock sync ÷ harvests</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalHarvestTons.toFixed(1)} t
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141D17]">
                          {formatCurrency(snap.copPerTonCrop, currency)} / t
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Livestock Cost per Head</td>
                        <td className="py-2.5 px-4 text-[#516056]">Posted livestock expense + daily ops ÷ active head</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalActiveHead.toLocaleString()} head
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141D17]">
                          {formatCurrency(snap.copPerHead, currency)} / hd
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Feed Ration Cost per Liter Milk</td>
                        <td className="py-2.5 px-4 text-[#516056]">Daily animal ration logs ÷ milk yield</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalMilkL.toLocaleString()} L
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141D17]">
                          {formatCurrency(snap.feedCostPerLiterMilk, currency)} / L
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Labor Cost per Hour</td>
                        <td className="py-2.5 px-4 text-[#516056]">Accrued timesheet payroll ÷ logged hours</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalLaborHours.toLocaleString()} hrs
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141D17]">
                          {formatCurrency(snap.costPerLaborHour, currency)} / hr
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-medium text-[#141D17]">Machinery Cost per Hour</td>
                        <td className="py-2.5 px-4 text-[#516056]">Fleet expenses + fuel deductions ÷ operating hrs</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056]">
                          {snap.totalOperatingHours.toLocaleString()} hrs
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#141D17]">
                          {formatCurrency(snap.costPerMachineHour, currency)} / hr
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      ) : null}

      {/* ==================== TAB 5: AR / AP AGING ==================== */}
      {tab === 'aging' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SubTabBar<'receivables' | 'payables'>
              tabs={[
                {
                  id: 'receivables',
                  label: 'Accounts Receivable (Sales)',
                  count: snap.arAging.items.length,
                },
                {
                  id: 'payables',
                  label: 'Accounts Payable (Bills)',
                  count: snap.apAging.items.length,
                },
              ]}
              active={agingSide}
              onChange={setAgingSide}
            />
            <span className="text-xs text-[#516056]">
              Aging evaluates all open invoices & bills regardless of date filter.
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Current (0–14 days)"
              value={formatCurrency(activeAging.current, currency)}
              tone="good"
            />
            <MetricBlock
              label="1–30 Days"
              value={formatCurrency(activeAging.d1_30, currency)}
              tone={activeAging.d1_30 > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="31–60 Days"
              value={formatCurrency(activeAging.d31_60, currency)}
              tone={activeAging.d31_60 > 0 ? 'warning' : 'default'}
            />
            <MetricBlock
              label="60+ Days"
              value={formatCurrency(activeAging.d60Plus, currency)}
              tone={activeAging.d60Plus > 0 ? 'alert' : 'default'}
            />
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7ECE7]">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                {agingSide === 'receivables' ? 'Open Buyer Invoices' : 'Open Supplier Bills'}
              </h3>
            </div>
            {activeAging.items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#516056]">
                Zero open {agingSide === 'receivables' ? 'sales invoices' : 'supplier bills'}. Everything is settled.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Invoice Date</th>
                      <th className="py-2.5 px-4 font-medium">Counterparty</th>
                      <th className="py-2.5 px-4 font-medium">Description</th>
                      <th className="py-2.5 px-4 font-medium text-right">Days Old</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {activeAging.items.map(({ tx, daysOld }) => (
                      <tr key={tx.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                          {tx.counterparty || 'Unspecified'}
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] min-w-[200px]">
                          {tx.description}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#141D17]">
                          {daysOld}d
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#141D17]">
                          {formatCurrency(tx.amount, currency)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={tx.status}
                            tone={tx.status === 'overdue' ? 'alert' : 'warning'}
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                void updateItem('transactions', tx.id, { status: 'paid' } as never)
                              }
                              className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                            >
                              Mark paid
                            </button>
                            {tx.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateItem(
                                    'transactions',
                                    tx.id,
                                    { status: 'overdue' } as never
                                  )
                                }
                                className="text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
                              >
                                Mark overdue
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {/* Counterparty Exposure */}
          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7ECE7]">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Counterparty Balances (Buyers & Suppliers)
              </h3>
            </div>
            {snap.counterparties.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#516056]">
                No buyer or supplier balances recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Buyer / Supplier</th>
                      <th className="py-2.5 px-4 font-medium">Role</th>
                      <th className="py-2.5 px-4 font-medium text-right">Total Billed</th>
                      <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                      <th className="py-2.5 px-4 font-medium text-right">Outstanding</th>
                      <th className="py-2.5 px-4 font-medium text-right">Overdue Items</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {snap.counterparties.map((cp) => (
                      <tr key={cp.name} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                          {cp.name}
                        </td>
                        <td className="py-2.5 px-4 capitalize text-[#516056]">{cp.type}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#141D17]">
                          {formatCurrency(cp.totalBilled, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1E5C3A]">
                          {formatCurrency(cp.paid, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#141D17]">
                          {formatCurrency(cp.outstanding, currency)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                            cp.overdueCount > 0 ? 'text-[#B42318] font-semibold' : 'text-[#516056]'
                          }`}
                        >
                          {cp.overdueCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== TAB 6: BUDGETS & VARIANCE ==================== */}
      {tab === 'budgets' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#516056]">
              Seasonal budgets compare planned targets against posted General Ledger entries per module and period.
            </p>
            <button type="button" onClick={openNewBudgetModal} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Add budget line
            </button>
          </div>

          {budgetChartData.length > 0 ? (
            <Panel className="p-5">
              <h3 className="text-sm font-semibold font-display text-[#141D17] mb-4">
                Planned Budget vs Posted Actuals
              </h3>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={budgetChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#516056' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                      width={62}
                    />
                    <Tooltip
                      formatter={(v) => formatCurrency(Number(v ?? 0), currency)}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #D8E0D8',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="planned" name="Planned" fill="#9AA69D" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" name="Actual" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          ) : null}

          <Panel className="overflow-hidden">
            {snap.budgetRows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No budgets configured"
                  description="Set annual or monthly revenue targets and operating cost limits for each farm enterprise, or load sample commercial financials."
                  actionLabel="Add budget line"
                  onAction={openNewBudgetModal}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Period</th>
                      <th className="py-2.5 px-4 font-medium">Module</th>
                      <th className="py-2.5 px-4 font-medium">Label / Scope</th>
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium text-right">Planned</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actual</th>
                      <th className="py-2.5 px-4 font-medium text-right">Variance</th>
                      <th className="py-2.5 px-4 font-medium">Utilization</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {snap.budgetRows.map((row) => {
                      const favorable = row.variance >= 0;
                      const barPct = Math.min(100, Math.max(0, row.utilizationPct));
                      const barColor =
                        row.budget.budgetType === 'expense' && row.utilizationPct > 100
                          ? 'bg-[#B42318]'
                          : row.budget.budgetType === 'expense' && row.utilizationPct > 85
                            ? 'bg-[#B46912]'
                            : 'bg-[#1E5C3A]';
                      return (
                        <tr key={row.budget.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                            {row.budget.period}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                            {MODULE_LABELS[row.budget.module]}
                          </td>
                          <td className="py-2.5 px-4 text-[#516056]">
                            <div className="text-[#141D17]">{row.budget.category}</div>
                            {row.budget.notes ? (
                              <div className="text-[11px] text-[#7A887E] truncate max-w-[220px]">
                                {row.budget.notes}
                              </div>
                            ) : null}
                          </td>
                          <td className="py-2.5 px-4 capitalize text-[#516056]">
                            {row.budget.budgetType}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#141D17]">
                            {formatCurrency(row.budget.plannedAmount, currency)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#141D17]">
                            {formatCurrency(row.actualAmount, currency)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              favorable ? 'text-[#1E5C3A]' : 'text-[#B42318]'
                            }`}
                          >
                            {favorable ? '+' : ''}
                            {formatCurrency(row.variance, currency)}
                          </td>
                          <td className="py-2.5 px-4 min-w-[120px]">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 bg-[#EEF2EE] rounded-full overflow-hidden">
                                <div className={`h-full ${barColor}`} style={{ width: `${barPct}%` }} />
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-[#516056] w-9 text-right">
                                {row.utilizationPct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditBudgetModal(row.budget)}
                                aria-label="Edit budget line"
                                className="p-1.5 text-[#6D7A71] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <DeleteButton
                                onClick={() => void deleteItem('budgets', row.budget.id)}
                                label="Delete budget line"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {/* ==================== TAB 7: WORKING INSTRUCTIONS ==================== */}
      {tab === 'guide' ? (
        <div className="space-y-6">
          <Panel className="overflow-hidden">
            <div className="relative h-44 sm:h-52 w-full">
              <img
                src="/src/assets/images/hero_farm_aerial_1798015731937.jpg"
                alt="Aerial view of commercial farm operations"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#141D17]/80 via-[#141D17]/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/85 mb-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    Commercial Farm Accounting Guide
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold font-display text-white">
                    Operating Procedures & Chart of Accounts
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void onLoadSampleFinancials()}
                    className="px-3.5 py-2 text-xs font-medium bg-white/80 backdrop-blur-md border border-white/60 text-[#141D17] rounded-lg hover:bg-white/95 cursor-pointer transition-colors"
                  >
                    {seeding ? 'Loading...' : 'Load sample financials'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('ledger')}
                    className="px-3.5 py-2 text-xs font-medium bg-[#1E5C3A] text-white rounded-lg hover:bg-[#17492E] cursor-pointer"
                  >
                    Open General Ledger
                  </button>
                </div>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                num: '01',
                title: 'Cash vs Accrual Entry & Invoices',
                body: 'Record every buyer sales contract, milk settlement, supplier bill, or overhead receipt in the General Ledger using the commercial Chart of Accounts. Use Pending when invoiced on credit, Overdue when past due, and mark Paid once cash settles. Paid records lock automatically to preserve audit integrity.',
              },
              {
                num: '02',
                title: 'Cross-Module Inputs & Outputs Reconciliation',
                body: 'Open Cross-Module Flow to see real-time physical inputs (sprays, fertilizers, daily animal rations, fuel deductions, labor hours) alongside outputs (tons harvested, liters of milk, eggs, certified lots). To prevent silent double-counting, operational costs remain separate until you click Post pending or Post paid.',
              },
              {
                num: '03',
                title: 'AR / AP Aging & Collections Workflow',
                body: 'Review AR / AP Aging weekly to track open sales invoices and supplier bills across 0–14, 1–30, 31–60, and 60+ day buckets. Prioritize buyers with overdue balances from the Counterparty Exposure table and mark bills paid immediately after bank transfer.',
              },
              {
                num: '04',
                title: 'Seasonal Budgets & Cost of Production',
                body: 'Create annual (2026) or monthly (2026-12) budgets for every enterprise module. Track variance and utilization bars in Budgets & Variance, then benchmark real unit economics in Statements & CoP (cost per acre, per metric ton, per active head, feed cost per liter milk, labor hour, and machine hour).',
              },
              {
                num: '05',
                title: 'Month-End Close & Printable Statements',
                body: 'At month-end, reconcile unposted operational accruals in Cross-Module Flow, verify all overdue statuses, filter to your reporting period (FY 2026, 30d, 90d, or Custom), and open Statements & CoP. Click Print / Save PDF for board packs, lenders, or accountants, or export CSV from any tab.',
              },
            ].map((step) => (
              <Panel key={step.num} className="p-5 space-y-2">
                <div className="font-mono text-xs font-semibold text-[#1E5C3A]">SOP {step.num}</div>
                <h3 className="text-sm font-semibold font-display text-[#141D17]">{step.title}</h3>
                <p className="text-xs leading-relaxed text-[#516056]">{step.body}</p>
              </Panel>
            ))}
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7ECE7]">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Commercial Farm Chart of Accounts Reference
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E7ECE7]">
              <div className="p-5 space-y-2.5">
                <div className="text-xs font-semibold text-[#1E5C3A]">Revenue Accounts (Income)</div>
                <ul className="space-y-1.5 text-xs text-[#516056]">
                  {INCOME_CATEGORIES.map((c) => (
                    <li key={c} className="flex items-center justify-between border-b border-[#F1F5F1] pb-1">
                      <span>{c}</span>
                      <span className="font-mono text-[10px] text-[#7A887E]">INC</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-5 space-y-2.5">
                <div className="text-xs font-semibold text-[#B46912]">Operating Expense Accounts</div>
                <ul className="space-y-1.5 text-xs text-[#516056]">
                  {EXPENSE_CATEGORIES.map((c) => (
                    <li key={c} className="flex items-center justify-between border-b border-[#F1F5F1] pb-1">
                      <span>{c}</span>
                      <span className="font-mono text-[10px] text-[#7A887E]">EXP</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* ==================== MODALS ==================== */}

      {/* Record Transaction Modal */}
      <Modal
        open={txModalOpen}
        title="Record Financial Entry"
        subtitle="Commercial General Ledger entry allocated to an operational farm module."
        onClose={() => setTxModalOpen(false)}
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Entry Type">
              <select
                value={txType}
                onChange={(e) => handleTxTypeChange(e.target.value as TransactionType)}
                className={inputCls}
              >
                <option value="income">Income / Sale Invoice</option>
                <option value="expense">Operating Expense / Bill</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Module Allocation">
              <select
                value={txModule}
                onChange={(e) => setTxModule(e.target.value as LinkedModule)}
                className={inputCls}
              >
                {MODULE_ORDER.map((m) => (
                  <option key={m} value={m}>
                    {MODULE_LABELS[m]}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          <FieldLabel label="Account Category (Chart of Accounts)">
            <select
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
              className={inputCls}
            >
              {(txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </FieldLabel>

          <FieldLabel label="Description / Reference">
            <input
              required
              maxLength={160}
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              className={inputCls}
              placeholder="e.g., Grade-A Milk Contract Settlement or Invoice #520"
            />
          </FieldLabel>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label={`Amount (${currency})`}>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Date">
              <input
                required
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Settlement Status">
              <select
                value={txStatus}
                onChange={(e) => setTxStatus(e.target.value as TransactionStatus)}
                className={inputCls}
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid (locks record)</option>
                <option value="overdue">Overdue</option>
              </select>
            </FieldLabel>
          </div>

          <FieldLabel label="Buyer / Supplier (Counterparty)">
            <input
              maxLength={100}
              value={txCounterparty}
              onChange={(e) => setTxCounterparty(e.target.value)}
              className={inputCls}
              placeholder="e.g., Cascade Creamery or Valley Agri Supply"
            />
          </FieldLabel>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className={btnSecondaryCls}
            >
              Cancel
            </button>
            <button type="submit" disabled={txSaving} className={btnPrimaryCls}>
              {txSaving ? 'Saving...' : 'Save entry'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invoice / Voucher Preview Modal */}
      <Modal
        open={Boolean(previewTx)}
        title={previewTx?.type === 'income' ? 'Sales Invoice Voucher' : 'Expense Receipt Voucher'}
        subtitle={previewTx ? `Ref ID: ${previewTx.id}` : undefined}
        onClose={() => setPreviewTx(null)}
        maxWidth="max-w-lg"
      >
        {previewTx ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7ECE7] pb-3">
              <div>
                <div className="font-semibold text-sm text-[#141D17]">{farmName}</div>
                <div className="text-[#516056]">{previewTx.counterparty || 'General Counterparty'}</div>
              </div>
              <StatusText
                label={previewTx.status}
                tone={
                  previewTx.status === 'paid'
                    ? 'good'
                    : previewTx.status === 'overdue'
                      ? 'alert'
                      : 'warning'
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[#7A887E]">Posting Date</div>
                <div className="font-mono text-[#141D17] mt-0.5">{previewTx.date}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Module Allocation</div>
                <div className="text-[#141D17] mt-0.5">{MODULE_LABELS[previewTx.linkedModule]}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Account Category</div>
                <div className="text-[#141D17] mt-0.5">{previewTx.category}</div>
              </div>
              <div>
                <div className="text-[#7A887E]">Entry Type</div>
                <div className="capitalize text-[#141D17] mt-0.5">{previewTx.type}</div>
              </div>
            </div>

            <div className="p-3 glass-subtle rounded-xl">
              <div className="text-[#7A887E]">Description</div>
              <div className="font-medium text-[#141D17] mt-0.5">{previewTx.description}</div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E7ECE7]">
              <span className="text-sm font-semibold text-[#141D17]">Total Amount</span>
              <span
                className={`text-lg font-bold font-mono tabular-nums ${
                  previewTx.type === 'income' ? 'text-[#1E5C3A]' : 'text-[#141D17]'
                }`}
              >
                {formatCurrency(previewTx.amount, currency)}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {previewTx.status !== 'paid' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await updateItem('transactions', previewTx.id, { status: 'paid' } as never);
                    setPreviewTx(null);
                  }}
                  className={btnPrimaryCls}
                >
                  Mark as paid
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPreviewTx(null)}
                className={btnSecondaryCls}
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Budget Create / Edit Modal */}
      <Modal
        open={budgetModalOpen}
        title={editingBudget ? 'Edit Budget Line' : 'Add Budget Line'}
        subtitle={
          editingBudget
            ? 'Module and budget type are locked after creation to keep variance history consistent.'
            : 'Track planned revenue targets or cost limits per module and period.'
        }
        onClose={() => setBudgetModalOpen(false)}
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Period (YYYY or YYYY-MM)">
              <input
                required
                maxLength={20}
                value={bgPeriod}
                onChange={(e) => setBgPeriod(e.target.value)}
                className={inputCls}
                placeholder="2026 or 2026-12"
              />
            </FieldLabel>
            <FieldLabel label={`Planned Amount (${currency})`}>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={bgPlanned}
                onChange={(e) => setBgPlanned(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Enterprise Module">
              <select
                value={bgModule}
                disabled={Boolean(editingBudget)}
                onChange={(e) => setBgModule(e.target.value as LinkedModule)}
                className={`${inputCls} disabled:bg-[#F1F5F1] disabled:text-[#6D7A71]`}
              >
                {MODULE_ORDER.map((m) => (
                  <option key={m} value={m}>
                    {MODULE_LABELS[m]}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Budget Type">
              <select
                value={bgType}
                disabled={Boolean(editingBudget)}
                onChange={(e) => setBgType(e.target.value as TransactionType)}
                className={`${inputCls} disabled:bg-[#F1F5F1] disabled:text-[#6D7A71]`}
              >
                <option value="expense">Expense Limit</option>
                <option value="income">Revenue Target</option>
              </select>
            </FieldLabel>
          </div>

          <FieldLabel label="Label / Category Scope">
            <input
              required
              maxLength={60}
              value={bgCategory}
              onChange={(e) => setBgCategory(e.target.value)}
              className={inputCls}
              placeholder="e.g., Feed, Ration & Vet Care"
            />
          </FieldLabel>

          <FieldLabel label="Notes (optional)">
            <textarea
              rows={2}
              maxLength={300}
              value={bgNotes}
              onChange={(e) => setBgNotes(e.target.value)}
              className={inputCls}
              placeholder="Assumptions, contract pricing, or seasonal notes"
            />
          </FieldLabel>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBudgetModalOpen(false)}
              className={btnSecondaryCls}
            >
              Cancel
            </button>
            <button type="submit" disabled={bgSaving} className={btnPrimaryCls}>
              {bgSaving ? 'Saving...' : editingBudget ? 'Save changes' : 'Create budget'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
