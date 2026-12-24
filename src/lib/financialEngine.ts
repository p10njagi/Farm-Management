import {
  todayIso,
  type BudgetItem,
  type FarmDataBundle,
  type FinancialTransaction,
  type LinkedModule,
} from '../types/farm';

export const MODULE_LABELS: Record<LinkedModule, string> = {
  crops: 'Crops & Fields',
  livestock: 'Livestock & Dairy',
  inventory: 'Resource & Inventory',
  machinery: 'Machinery & Fleet',
  labor: 'Labor & Tasks',
  general: 'Compliance & General',
};

export const MODULE_ORDER: LinkedModule[] = [
  'crops',
  'livestock',
  'inventory',
  'machinery',
  'labor',
  'general',
];

export const INCOME_CATEGORIES = [
  'Dairy Sales',
  'Grain & Cereal Sales',
  'Produce Sales',
  'Livestock & Meat Sales',
  'Egg & Poultry Sales',
  'Contract Farming',
  'Grants & Subsidies',
  'Other Income',
];

export const EXPENSE_CATEGORIES = [
  'Inputs & Seeds',
  'Fertilizer & Crop Care',
  'Feed & Supplements',
  'Veterinary & Health',
  'Fuel & Energy',
  'Repairs & Maintenance',
  'Equipment Depreciation',
  'Payroll & Wages',
  'Storage & Cold Chain',
  'Compliance & Audits',
  'Insurance & Taxes',
  'Utilities & Overhead',
];

export interface ModuleFlowRow {
  moduleId: LinkedModule | 'agtech';
  label: string;
  postedRevenue: number;
  postedExpense: number;
  operationalInputCost: number;
  operationalLabel: string;
  inputSummary: string;
  outputSummary: string;
  netPosted: number;
  assetValue: number;
}

export interface AccrualSuggestion {
  id: string;
  label: string;
  sourceLabel: string;
  linkedModule: LinkedModule;
  category: string;
  description: string;
  counterparty: string;
  operationalTotal: number;
  postedTotal: number;
  suggestedAmount: number;
}

export interface AgingBucketSummary {
  current: number;
  d1_30: number;
  d31_60: number;
  d60Plus: number;
  total: number;
  items: { tx: FinancialTransaction; daysOld: number; bucket: 'current' | 'd1_30' | 'd31_60' | 'd60Plus' }[];
}

export interface CounterpartyBalance {
  name: string;
  type: 'buyer' | 'supplier' | 'mixed';
  totalBilled: number;
  paid: number;
  outstanding: number;
  overdueCount: number;
}

export interface BudgetVarianceRow {
  budget: BudgetItem;
  actualAmount: number;
  variance: number; // positive = favorable
  utilizationPct: number;
}

export interface FinancialSnapshot {
  // Core P&L (posted transactions)
  postedRevenue: number;
  settledRevenue: number;
  postedExpense: number;
  settledExpense: number;
  netProfit: number;
  netCashFlow: number;
  profitMarginPct: number;

  // Balance Sheet Snapshot
  accountsReceivable: number;
  overdueReceivable: number;
  accountsPayable: number;
  overduePayable: number;
  inventoryAssetValue: number;
  fleetPurchaseValue: number;
  fleetBookValue: number;
  fleetDepreciation: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;

  // Operational Cross-Module Metrics
  totalAcres: number;
  totalHarvestKg: number;
  totalHarvestTons: number;
  totalActiveHead: number;
  totalMilkL: number;
  totalEggs: number;
  totalOperatingHours: number;
  totalLaborHours: number;
  accruedPayroll: number;
  dailyRationCost: number;
  dailySupplementsAndBeddingCost: number;
  dailyLivestockOpsCost: number;
  inventoryConsumedTotal: number;
  inventoryConsumedByModule: Record<'livestock' | 'crops' | 'machinery' | 'inventory', number>;
  inventoryRestockedTotal: number;
  lowStockCount: number;
  lowStockReorderEst: number;
  storageFillPct: number;
  storageAlertCount: number;
  traceableShippedKg: number;
  traceableVerifiedKg: number;
  complianceCertifiedPct: number;
  sensorActiveCount: number;
  sensorAlertCount: number;

  // Unit Cost of Production (CoP)
  copPerAcre: number;
  copPerTonCrop: number;
  copPerHead: number;
  feedCostPerLiterMilk: number;
  costPerLaborHour: number;
  costPerMachineHour: number;
  revenuePerAcre: number;
  revenuePerHead: number;

  // Structured breakdowns
  moduleFlows: ModuleFlowRow[];
  accrualSuggestions: AccrualSuggestion[];
  monthlySeries: {
    month: string;
    income: number;
    expense: number;
    net: number;
    cumulative: number;
  }[];
  expenseByCategory: { name: string; value: number }[];
  revenueByCategory: { name: string; value: number }[];
  enterpriseChart: { name: string; revenue: number; cost: number; net: number }[];
  arAging: AgingBucketSummary;
  apAging: AgingBucketSummary;
  counterparties: CounterpartyBalance[];
  budgetRows: BudgetVarianceRow[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function daysSince(dateStr: string): number {
  if (!dateStr) return 0;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 0;
  const today = new Date(`${todayIso()}T00:00:00`);
  return Math.max(0, Math.round((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

function buildAging(txs: FinancialTransaction[]): AgingBucketSummary {
  const open = txs.filter((t) => t.status !== 'paid');
  let current = 0;
  let d1_30 = 0;
  let d31_60 = 0;
  let d60Plus = 0;
  const items: AgingBucketSummary['items'] = [];

  for (const tx of open) {
    const daysOld = daysSince(tx.date);
    let bucket: 'current' | 'd1_30' | 'd31_60' | 'd60Plus';
    if (tx.status === 'pending' && daysOld <= 14) {
      bucket = 'current';
      current += tx.amount;
    } else if (daysOld <= 30) {
      bucket = 'd1_30';
      d1_30 += tx.amount;
    } else if (daysOld <= 60) {
      bucket = 'd31_60';
      d31_60 += tx.amount;
    } else {
      bucket = 'd60Plus';
      d60Plus += tx.amount;
    }
    items.push({ tx, daysOld, bucket });
  }

  items.sort((a, b) => b.daysOld - a.daysOld);
  return {
    current: round2(current),
    d1_30: round2(d1_30),
    d31_60: round2(d31_60),
    d60Plus: round2(d60Plus),
    total: round2(current + d1_30 + d31_60 + d60Plus),
    items,
  };
}

export function computeFinancialSnapshot(
  data: FarmDataBundle,
  periodStart?: string,
  periodEnd?: string
): FinancialSnapshot {
  const inRange = (dateStr: string) => {
    if (!periodStart && !periodEnd) return true;
    if (!dateStr) return false;
    if (periodStart && dateStr < periodStart) return false;
    if (periodEnd && dateStr > periodEnd) return false;
    return true;
  };

  const txs = data.transactions.filter((t) => inRange(t.date));
  const incomeTxs = txs.filter((t) => t.type === 'income');
  const expenseTxs = txs.filter((t) => t.type === 'expense');

  const postedRevenue = round2(incomeTxs.reduce((s, t) => s + t.amount, 0));
  const settledRevenue = round2(
    incomeTxs.filter((t) => t.status === 'paid').reduce((s, t) => s + t.amount, 0)
  );
  const postedExpense = round2(expenseTxs.reduce((s, t) => s + t.amount, 0));
  const settledExpense = round2(
    expenseTxs.filter((t) => t.status === 'paid').reduce((s, t) => s + t.amount, 0)
  );

  const netProfit = round2(postedRevenue - postedExpense);
  const netCashFlow = round2(settledRevenue - settledExpense);
  const profitMarginPct = postedRevenue > 0 ? Math.round((netProfit / postedRevenue) * 1000) / 10 : 0;

  // AR & AP aging always evaluate all open invoices so unpaid items are never hidden
  const allIncome = data.transactions.filter((t) => t.type === 'income');
  const allExpense = data.transactions.filter((t) => t.type === 'expense');
  const arAging = buildAging(allIncome);
  const apAging = buildAging(allExpense);

  const overdueReceivable = round2(
    allIncome.filter((t) => t.status === 'overdue').reduce((s, t) => s + t.amount, 0)
  );
  const overduePayable = round2(
    allExpense.filter((t) => t.status === 'overdue').reduce((s, t) => s + t.amount, 0)
  );

  // Inventory assets & movements
  const inventoryAssetValue = round2(
    data.inventoryItems.reduce((s, i) => s + i.quantity * i.unitCost, 0)
  );
  const lowStockItems = data.inventoryItems.filter((i) => i.quantity <= i.reorderPoint);
  const lowStockReorderEst = round2(
    lowStockItems.reduce((s, i) => {
      const target = Math.max(i.reorderPoint * 1.5, i.reorderPoint + 10);
      return s + Math.max(0, target - i.quantity) * i.unitCost;
    }, 0)
  );

  const invMovs = data.inventoryMovements.filter((m) => inRange(m.date));
  const inventoryConsumedByModule: Record<'livestock' | 'crops' | 'machinery' | 'inventory', number> = {
    livestock: 0,
    crops: 0,
    machinery: 0,
    inventory: 0,
  };
  let inventoryRestockedTotal = 0;
  for (const m of invMovs) {
    if (m.movementType === 'deduction') {
      inventoryConsumedByModule[m.sourceModule] += m.totalCost;
    } else if (m.movementType === 'reversal') {
      inventoryConsumedByModule[m.sourceModule] = Math.max(
        0,
        inventoryConsumedByModule[m.sourceModule] - m.totalCost
      );
    } else if (m.movementType === 'restock') {
      inventoryRestockedTotal += m.totalCost;
    }
  }
  const inventoryConsumedTotal = round2(
    inventoryConsumedByModule.livestock +
      inventoryConsumedByModule.crops +
      inventoryConsumedByModule.machinery +
      inventoryConsumedByModule.inventory
  );

  // Fleet & storage assets
  const fleetPurchaseValue = round2(data.machinery.reduce((s, m) => s + m.purchaseValue, 0));
  const fleetBookValue = round2(data.machinery.reduce((s, m) => s + m.currentValue, 0));
  const fleetDepreciation = round2(Math.max(0, fleetPurchaseValue - fleetBookValue));
  const totalOperatingHours = round2(data.machinery.reduce((s, m) => s + m.operatingHours, 0));
  const serviceDueCount = data.machinery.filter(
    (m) => m.status === 'maintenance' || m.operatingHours >= m.nextServiceHours
  ).length;

  const totalStorageCap = data.storageUnits.reduce((s, u) => s + u.capacity, 0);
  const totalStorageFill = data.storageUnits.reduce((s, u) => s + u.currentLevel, 0);
  const storageFillPct = totalStorageCap > 0 ? Math.round((totalStorageFill / totalStorageCap) * 100) : 0;
  const storageAlertCount = data.storageUnits.filter((u) => u.status !== 'nominal').length;

  // Balance Sheet Snapshot
  const cashBasisNetAllTime = round2(
    allIncome.filter((t) => t.status === 'paid').reduce((s, t) => s + t.amount, 0) -
      allExpense.filter((t) => t.status === 'paid').reduce((s, t) => s + t.amount, 0)
  );
  const totalAssets = round2(
    Math.max(0, cashBasisNetAllTime) + arAging.total + inventoryAssetValue + fleetBookValue
  );
  const totalLiabilities = apAging.total;
  const netWorth = round2(totalAssets - totalLiabilities);

  // Crops & Fields outputs
  const totalAcres = round2(data.fields.reduce((s, f) => s + f.acreage, 0));
  const harvests = data.harvestRecords.filter((h) => inRange(h.date));
  const totalHarvestKg = round2(harvests.reduce((s, h) => s + h.weightKg, 0));
  const totalHarvestTons = round2(totalHarvestKg / 1000);
  const scoutingTreatedCount = data.scoutingLogs.filter(
    (s) => inRange(s.date) && s.status !== 'monitoring'
  ).length;

  // Livestock & Dairy outputs & daily ops costs
  const activeAnimals = data.livestock.filter((a) => a.status !== 'sold');
  const totalActiveHead = activeAnimals.reduce((s, a) => s + a.headCount, 0);
  const prodLogs = data.productionLogs.filter((p) => inRange(p.date));
  const herdMilkL = prodLogs
    .filter((p) => p.category === 'milk')
    .reduce((s, p) => s + p.quantity, 0);
  const totalEggs = prodLogs
    .filter((p) => p.category === 'eggs')
    .reduce((s, p) => s + p.quantity, 0);

  const dailyLogs = data.dailyAnimalLogs.filter((d) => inRange(d.date));
  const dailyMilkL = dailyLogs
    .filter((d) => d.operationType === 'milking')
    .reduce((s, d) => s + d.quantity, 0);
  const totalMilkL = round2(herdMilkL > 0 ? herdMilkL : dailyMilkL);
  const dailyRationCost = round2(
    dailyLogs
      .filter((d) => d.operationType === 'ration_feeding')
      .reduce((s, d) => s + d.quantity * d.unitCost, 0)
  );
  const dailySupplementsAndBeddingCost = round2(
    dailyLogs
      .filter((d) => d.operationType === 'supplement' || d.operationType === 'cleaning_bedding')
      .reduce((s, d) => s + d.quantity * d.unitCost, 0)
  );
  const dailyLivestockOpsCost = round2(
    dailyLogs.reduce((s, d) => s + d.quantity * d.unitCost, 0)
  );
  const vetEventsCount = data.vetRecords.filter((v) => inRange(v.date)).length;

  // Labor & Tasks
  const labor = data.laborLogs.filter((l) => inRange(l.date));
  const totalLaborHours = round2(labor.reduce((s, l) => s + l.hoursWorked, 0));
  const accruedPayroll = round2(labor.reduce((s, l) => s + l.totalPay, 0));
  const pieceTotalCount = round2(labor.reduce((s, l) => s + l.pieceCount, 0));
  const completedTasks = data.tasks.filter((t) => t.status === 'completed').length;
  const openTaskHours = round2(
    data.tasks
      .filter((t) => t.status !== 'completed')
      .reduce((s, t) => s + t.estimatedHours, 0)
  );

  // Traceability & Compliance
  const lots = data.traceabilityLots;
  const traceableShippedKg = round2(
    lots.filter((l) => l.status === 'shipped').reduce((s, l) => s + l.weightKg, 0)
  );
  const traceableVerifiedKg = round2(
    lots.filter((l) => l.status === 'verified' || l.status === 'shipped').reduce((s, l) => s + l.weightKg, 0)
  );
  const certifiedCount = data.complianceLogs.filter((c) => c.status === 'certified').length;
  const complianceCertifiedPct =
    data.complianceLogs.length > 0
      ? Math.round((certifiedCount / data.complianceLogs.length) * 100)
      : 0;

  // IoT Sensors
  const sensorActiveCount = data.sensors.length;
  const sensorAlertCount = data.sensors.filter((s) => s.status !== 'nominal').length;
  const lowBatteryCount = data.sensors.filter((s) => s.batteryPct < 30).length;

  // Posted totals by linked module
  const sumTx = (mod: LinkedModule, txType: 'income' | 'expense') =>
    round2(txs.filter((t) => t.linkedModule === mod && t.type === txType).reduce((s, t) => s + t.amount, 0));

  const cropRev = sumTx('crops', 'income');
  const cropExp = sumTx('crops', 'expense');
  const livRev = sumTx('livestock', 'income');
  const livExp = sumTx('livestock', 'expense');
  const invRev = sumTx('inventory', 'income');
  const invExp = sumTx('inventory', 'expense');
  const mchRev = sumTx('machinery', 'income');
  const mchExp = sumTx('machinery', 'expense');
  const labRev = sumTx('labor', 'income');
  const labExp = sumTx('labor', 'expense');
  const genRev = sumTx('general', 'income');
  const genExp = sumTx('general', 'expense');

  // Module Flows Matrix (All 7 operational modules)
  const moduleFlows: ModuleFlowRow[] = [
    {
      moduleId: 'crops',
      label: 'Crops & Fields',
      postedRevenue: cropRev,
      postedExpense: cropExp,
      operationalInputCost: round2(inventoryConsumedByModule.crops),
      operationalLabel: 'Auto-deducted sprays & fertilizer',
      inputSummary: `${totalAcres.toLocaleString()} ac · ${scoutingTreatedCount} treated events`,
      outputSummary: `${totalHarvestTons.toFixed(1)} t harvested (${harvests.length} lots)`,
      netPosted: round2(cropRev - cropExp),
      assetValue: 0,
    },
    {
      moduleId: 'livestock',
      label: 'Livestock & Dairy',
      postedRevenue: livRev,
      postedExpense: livExp,
      operationalInputCost: round2(dailyLivestockOpsCost + inventoryConsumedByModule.livestock),
      operationalLabel: 'Daily rations, supplements & bedding',
      inputSummary: `${totalActiveHead.toLocaleString()} head · ${vetEventsCount} vet logs`,
      outputSummary: `${totalMilkL.toLocaleString()} L milk · ${totalEggs.toLocaleString()} eggs`,
      netPosted: round2(livRev - livExp),
      assetValue: 0,
    },
    {
      moduleId: 'inventory',
      label: 'Resource & Inventory',
      postedRevenue: invRev,
      postedExpense: invExp,
      operationalInputCost: round2(lowStockReorderEst),
      operationalLabel: 'Est. reorder budget needed',
      inputSummary: `${data.inventoryItems.length} SKUs · ${lowStockItems.length} low stock`,
      outputSummary: `${storageFillPct}% storage fill · ${storageAlertCount} temp alerts`,
      netPosted: round2(invRev - invExp),
      assetValue: inventoryAssetValue,
    },
    {
      moduleId: 'machinery',
      label: 'Machinery & Fleet',
      postedRevenue: mchRev,
      postedExpense: mchExp,
      operationalInputCost: round2(inventoryConsumedByModule.machinery),
      operationalLabel: 'Fuel drawn via stock sync',
      inputSummary: `${totalOperatingHours.toLocaleString()} hrs · ${serviceDueCount} service due`,
      outputSummary: `${data.machinery.length} assets · $${Math.round(fleetDepreciation).toLocaleString()} depr.`,
      netPosted: round2(mchRev - mchExp),
      assetValue: fleetBookValue,
    },
    {
      moduleId: 'labor',
      label: 'Labor & Tasks',
      postedRevenue: labRev,
      postedExpense: labExp,
      operationalInputCost: round2(
        data.payrollRuns.filter((p) => p.status !== 'paid').reduce((s, p) => s + p.grossPay, 0) +
          (data.payrollRuns.length === 0 ? accruedPayroll : 0)
      ),
      operationalLabel:
        data.payrollRuns.length > 0
          ? 'Unpaid draft/approved payroll runs'
          : 'Time & piece-rate wage accrual',
      inputSummary: `${data.workers.filter((w) => w.status === 'active').length} active crew · ${totalLaborHours.toLocaleString()} hrs · ${data.leaveRequests.filter((l) => l.status === 'pending').length} leave req.`,
      outputSummary: `${completedTasks}/${data.tasks.length} tasks done · ${data.payrollRuns.filter((p) => p.status === 'paid').length} paid payslips`,
      netPosted: round2(labRev - labExp),
      assetValue: 0,
    },
    {
      moduleId: 'general',
      label: 'Traceability & Compliance',
      postedRevenue: genRev,
      postedExpense: genExp,
      operationalInputCost: 0,
      operationalLabel: 'Audit & certification overhead',
      inputSummary: `${data.complianceLogs.length} audits · ${complianceCertifiedPct}% certified`,
      outputSummary: `${(traceableShippedKg / 1000).toFixed(1)} t shipped · ${(traceableVerifiedKg / 1000).toFixed(1)} t verified`,
      netPosted: round2(genRev - genExp),
      assetValue: 0,
    },
    {
      moduleId: 'agtech',
      label: 'IoT & Sensors',
      postedRevenue: 0,
      postedExpense: 0,
      operationalInputCost: 0,
      operationalLabel: 'Monitoring infrastructure',
      inputSummary: `${sensorActiveCount} nodes · ${lowBatteryCount} low battery`,
      outputSummary: `${sensorAlertCount} active threshold alerts`,
      netPosted: 0,
      assetValue: 0,
    },
  ];

  // One-click unposted operational accrual suggestions (avoids silent double-counting!)
  const postedDailyRation = data.transactions
    .filter((t) => t.type === 'expense' && t.linkedModule === 'livestock' && t.category === 'Feed & Supplements')
    .reduce((s, t) => s + t.amount, 0);
  const postedPayrollAll = data.transactions
    .filter((t) => t.type === 'expense' && t.linkedModule === 'labor' && (t.category === 'Payroll & Wages' || t.category === 'Payroll'))
    .reduce((s, t) => s + t.amount, 0);
  const postedDeprAll = data.transactions
    .filter((t) => t.type === 'expense' && t.linkedModule === 'machinery' && t.category === 'Equipment Depreciation')
    .reduce((s, t) => s + t.amount, 0);

  const accrualSuggestions: AccrualSuggestion[] = [];
  if (dailyLivestockOpsCost > 0) {
    const diff = round2(dailyLivestockOpsCost - postedDailyRation);
    if (diff > 1) {
      accrualSuggestions.push({
        id: 'acc_rations',
        label: 'Livestock Daily Ops & Rations',
        sourceLabel: 'Livestock → Daily Ops',
        linkedModule: 'livestock',
        category: 'Feed & Supplements',
        description: `Daily animal rations, supplements & bedding accrual (${dailyLogs.length} logs)`,
        counterparty: 'Internal Feed Allocation',
        operationalTotal: dailyLivestockOpsCost,
        postedTotal: round2(postedDailyRation),
        suggestedAmount: diff,
      });
    }
  }
  if (accruedPayroll > 0) {
    const diff = round2(accruedPayroll - postedPayrollAll);
    if (diff > 1) {
      accrualSuggestions.push({
        id: 'acc_payroll',
        label: 'Logged Crew Wages (Timesheets)',
        sourceLabel: 'Labor → Time & Piece-Rate',
        linkedModule: 'labor',
        category: 'Payroll & Wages',
        description: `Accrued hourly & piece-rate payroll (${labor.length} shifts, ${totalLaborHours} hrs)`,
        counterparty: 'Farm Crew Payroll',
        operationalTotal: accruedPayroll,
        postedTotal: round2(postedPayrollAll),
        suggestedAmount: diff,
      });
    }
  }
  if (fleetDepreciation > 0 && postedDeprAll === 0) {
    // Suggest conservative 1% monthly depreciation of total accumulated gap as an optional period entry
    const suggestedMonthlyDepr = round2(Math.max(50, fleetDepreciation / 24));
    accrualSuggestions.push({
      id: 'acc_depr',
      label: 'Fleet Depreciation Allocation',
      sourceLabel: 'Inventory → Machinery Book Value',
      linkedModule: 'machinery',
      category: 'Equipment Depreciation',
      description: `Monthly straight-line fleet depreciation (${data.machinery.length} assets)`,
      counterparty: 'Internal Fixed Asset Schedule',
      operationalTotal: fleetDepreciation,
      postedTotal: round2(postedDeprAll),
      suggestedAmount: suggestedMonthlyDepr,
    });
  }

  // Monthly cash flow & cumulative net
  const monthMap = new Map<string, { month: string; income: number; expense: number }>();
  for (const tx of txs) {
    const m = (tx.date || '').slice(0, 7) || 'Undated';
    const entry = monthMap.get(m) || { month: m, income: 0, expense: 0 };
    if (tx.type === 'income') entry.income += tx.amount;
    else entry.expense += tx.amount;
    monthMap.set(m, entry);
  }
  let running = 0;
  const monthlySeries = [...monthMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => {
      const net = round2(m.income - m.expense);
      running = round2(running + net);
      return {
        month: m.month,
        income: round2(m.income),
        expense: round2(m.expense),
        net,
        cumulative: running,
      };
    });

  // Category charts
  const expCatMap = new Map<string, number>();
  for (const t of expenseTxs) {
    expCatMap.set(t.category, round2((expCatMap.get(t.category) || 0) + t.amount));
  }
  const expenseByCategory = [...expCatMap.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const revCatMap = new Map<string, number>();
  for (const t of incomeTxs) {
    revCatMap.set(t.category, round2((revCatMap.get(t.category) || 0) + t.amount));
  }
  const revenueByCategory = [...revCatMap.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const enterpriseChart = MODULE_ORDER.map((mod) => {
    const row = moduleFlows.find((r) => r.moduleId === mod)!;
    return {
      name: MODULE_LABELS[mod].split(' & ')[0],
      revenue: row.postedRevenue,
      cost: round2(row.postedExpense + (mod === 'livestock' ? 0 : 0)),
      net: row.netPosted,
    };
  });

  // Counterparty balances
  const cpMap = new Map<string, { inSum: number; outSum: number; paid: number; outstanding: number; overdueCount: number }>();
  for (const t of data.transactions) {
    const name = t.counterparty.trim() || 'Unspecified';
    const cur = cpMap.get(name) || { inSum: 0, outSum: 0, paid: 0, outstanding: 0, overdueCount: 0 };
    if (t.type === 'income') cur.inSum += t.amount;
    else cur.outSum += t.amount;
    if (t.status === 'paid') cur.paid += t.amount;
    else {
      cur.outstanding += t.amount;
      if (t.status === 'overdue') cur.overdueCount += 1;
    }
    cpMap.set(name, cur);
  }
  const counterparties: CounterpartyBalance[] = [...cpMap.entries()]
    .map(([name, v]) => ({
      name,
      type: (v.inSum > 0 && v.outSum > 0 ? 'mixed' : v.inSum > 0 ? 'buyer' : 'supplier') as CounterpartyBalance['type'],
      totalBilled: round2(v.inSum + v.outSum),
      paid: round2(v.paid),
      outstanding: round2(v.outstanding),
      overdueCount: v.overdueCount,
    }))
    .sort((a, b) => b.outstanding - a.outstanding || b.totalBilled - a.totalBilled);

  // Unit Cost of Production (CoP)
  const totalCropCost = cropExp + invExp + inventoryConsumedByModule.crops;
  const copPerAcre = totalAcres > 0 ? round2(postedExpense / totalAcres) : 0;
  const copPerTonCrop = totalHarvestTons > 0 ? round2(totalCropCost / totalHarvestTons) : 0;
  const copPerHead = totalActiveHead > 0 ? round2((livExp + dailyLivestockOpsCost) / totalActiveHead) : 0;
  const feedCostPerLiterMilk = totalMilkL > 0 ? round2(dailyRationCost / totalMilkL) : 0;
  const costPerLaborHour = totalLaborHours > 0 ? round2(accruedPayroll / totalLaborHours) : 0;
  const costPerMachineHour = totalOperatingHours > 0 ? round2((mchExp + inventoryConsumedByModule.machinery) / totalOperatingHours) : 0;
  const revenuePerAcre = totalAcres > 0 ? round2(postedRevenue / totalAcres) : 0;
  const revenuePerHead = totalActiveHead > 0 ? round2(livRev / totalActiveHead) : 0;

  // Budget vs Actual variance
  const budgetRows: BudgetVarianceRow[] = data.budgets.map((b) => {
    const actualAmount = round2(
      data.transactions
        .filter((t) => {
          if (t.type !== b.budgetType) return false;
          if (t.linkedModule !== b.module) return false;
          // Match quarter or month prefix if period looks like YYYY-MM or YYYY
          if (b.period.match(/^\d{4}-\d{2}$/)) {
            return (t.date || '').startsWith(b.period);
          }
          if (b.period.match(/^\d{4}$/)) {
            return (t.date || '').startsWith(b.period);
          }
          return true;
        })
        .reduce((s, t) => s + t.amount, 0)
    );
    const variance =
      b.budgetType === 'income'
        ? round2(actualAmount - b.plannedAmount)
        : round2(b.plannedAmount - actualAmount);
    const utilizationPct =
      b.plannedAmount > 0 ? Math.round((actualAmount / b.plannedAmount) * 100) : 0;
    return { budget: b, actualAmount, variance, utilizationPct };
  });

  return {
    postedRevenue,
    settledRevenue,
    postedExpense,
    settledExpense,
    netProfit,
    netCashFlow,
    profitMarginPct,
    accountsReceivable: arAging.total,
    overdueReceivable,
    accountsPayable: apAging.total,
    overduePayable,
    inventoryAssetValue,
    fleetPurchaseValue,
    fleetBookValue,
    fleetDepreciation,
    totalAssets,
    totalLiabilities,
    netWorth,
    totalAcres,
    totalHarvestKg,
    totalHarvestTons,
    totalActiveHead,
    totalMilkL,
    totalEggs,
    totalOperatingHours,
    totalLaborHours,
    accruedPayroll,
    dailyRationCost,
    dailySupplementsAndBeddingCost,
    dailyLivestockOpsCost,
    inventoryConsumedTotal,
    inventoryConsumedByModule,
    inventoryRestockedTotal,
    lowStockCount: lowStockItems.length,
    lowStockReorderEst,
    storageFillPct,
    storageAlertCount,
    traceableShippedKg,
    traceableVerifiedKg,
    complianceCertifiedPct,
    sensorActiveCount,
    sensorAlertCount,
    copPerAcre,
    copPerTonCrop,
    copPerHead,
    feedCostPerLiterMilk,
    costPerLaborHour,
    costPerMachineHour,
    revenuePerAcre,
    revenuePerHead,
    moduleFlows,
    accrualSuggestions,
    monthlySeries,
    expenseByCategory,
    revenueByCategory,
    enterpriseChart,
    arAging,
    apAging,
    counterparties,
    budgetRows,
  };
}
