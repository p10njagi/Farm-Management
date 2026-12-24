import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  ClipboardList,
  Lock,
  Map,
  Package,
  Radio,
  Receipt,
  Settings,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { FieldGisMap } from '../FieldGisMap';
import { computeFinancialSnapshot } from '../../lib/financialEngine';
import { useAccess } from '../../context/AccessContext';
import {
  EmptyState,
  MetricBlock,
  Panel,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
} from '../ui/Primitives';
import {
  formatArea,
  formatCurrency,
  todayIso,
  type FarmDataBundle,
  type FieldPlot,
  type ModuleId,
} from '../../types/farm';

type AlertItem = {
  id: string;
  title: string;
  detail: string;
  target: ModuleId;
  tone: 'warning' | 'alert';
};

export function OverviewModule({
  data,
  onNavigate,
  onLoadSample,
  seeding,
}: {
  data: FarmDataBundle;
  onNavigate: (mod: ModuleId) => void;
  onLoadSample: () => Promise<void>;
  seeding: boolean;
}) {
  const { permissions } = useAccess();
  const areaUnit = data.profile?.areaUnit || 'acres';
  const currency = data.profile?.currency || 'USD';
  const [selectedField, setSelectedField] = useState<FieldPlot | null>(null);
  const [chartMode, setChartMode] = useState<'enterprise' | 'monthly'>('enterprise');

  const fin = useMemo(() => computeFinancialSnapshot(data), [data]);

  const metrics = useMemo(() => {
    const avgNdvi =
      data.fields.length > 0
        ? data.fields.reduce((s, f) => s + f.ndvi, 0) / data.fields.length
        : 0;
    const quarantineAnimals = data.livestock.filter((a) => a.status === 'quarantine').length;
    const monitoringAnimals = data.livestock.filter((a) => a.status === 'monitoring').length;
    const openTasks = data.tasks.filter((t) => t.status !== 'completed').length;
    const activeCrew = data.workers.filter((w) => w.status === 'active').length;
    const onLeaveCrew = data.workers.filter((w) => w.status === 'on_leave').length;
    const pendingLeaves = data.leaveRequests.filter((l) => l.status === 'pending').length;
    const unpaidPayrollNet = data.payrollRuns
      .filter((p) => p.status !== 'paid')
      .reduce((s, p) => s + p.netPay, 0);
    const unpaidPayrollCount = data.payrollRuns.filter((p) => p.status !== 'paid').length;
    const unpostedPaidPayroll = data.payrollRuns.filter(
      (p) => p.status === 'paid' && !p.postedToLedger
    ).length;
    const activeBudgetPlanned = data.budgets.reduce((s, b) => s + b.plannedAmount, 0);
    const blockedAudit = data.auditLogs.filter((l) => l.action === 'access_denied').length;
    const criticalAudit = data.auditLogs.filter((l) => l.severity === 'critical').length;
    const syncDeductions = data.inventoryMovements.filter(
      (m) => m.movementType === 'deduction'
    ).length;
    const activeMembers = data.workspaceMembers.filter((m) => m.status === 'active').length;

    return {
      avgNdvi,
      quarantineAnimals,
      monitoringAnimals,
      openTasks,
      activeCrew,
      onLeaveCrew,
      pendingLeaves,
      unpaidPayrollNet,
      unpaidPayrollCount,
      unpostedPaidPayroll,
      activeBudgetPlanned,
      blockedAudit,
      criticalAudit,
      syncDeductions,
      activeMembers,
    };
  }, [data]);

  const moduleCards = useMemo<
    {
      id: ModuleId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      metric: string;
      sub: string;
      tone: 'default' | 'good' | 'warning' | 'alert';
    }[]
  >(() => {
    const scOpen = data.scoutingLogs.filter((s) => s.status !== 'resolved').length;
    return [
      {
        id: 'crops',
        label: 'Crops & Fields',
        icon: Map,
        metric: formatArea(fin.totalAcres, areaUnit),
        sub: `${data.fields.length} plots · ${scOpen} open scouting`,
        tone: scOpen > 0 ? 'warning' : 'good',
      },
      {
        id: 'livestock',
        label: 'Livestock & Dairy',
        icon: Sprout,
        metric: `${fin.totalActiveHead.toLocaleString()} head`,
        sub: `${data.dailyAnimalLogs.length} daily ops · ${fin.totalMilkL.toLocaleString()} L milk`,
        tone: metrics.quarantineAnimals > 0 ? 'alert' : 'good',
      },
      {
        id: 'inventory',
        label: 'Inventory & Fleet',
        icon: Package,
        metric: formatCurrency(fin.inventoryAssetValue, currency),
        sub: `${fin.lowStockCount} low stock · ${data.inventoryMovements.length} ledger moves`,
        tone: fin.lowStockCount > 0 || fin.storageAlertCount > 0 ? 'warning' : 'good',
      },
      {
        id: 'financials',
        label: 'Financials',
        icon: Receipt,
        metric: formatCurrency(fin.netProfit, currency),
        sub: `AR ${formatCurrency(fin.accountsReceivable, currency)} · AP ${formatCurrency(fin.accountsPayable, currency)}`,
        tone: fin.overdueReceivable > 0 || fin.overduePayable > 0 ? 'alert' : fin.netProfit >= 0 ? 'good' : 'warning',
      },
      {
        id: 'labor',
        label: 'Labor & Tasks',
        icon: ClipboardList,
        metric: `${metrics.activeCrew || data.tasks.length} ${metrics.activeCrew ? 'crew' : 'tasks'}`,
        sub: `${metrics.openTasks} open tasks · ${metrics.pendingLeaves} leave req`,
        tone: metrics.pendingLeaves > 0 || metrics.unpaidPayrollCount > 0 ? 'warning' : 'good',
      },
      {
        id: 'compliance',
        label: 'Traceability',
        icon: ShieldCheck,
        metric: `${fin.complianceCertifiedPct}%`,
        sub: `${data.traceabilityLots.length} QR lots · ${data.complianceLogs.length} checks`,
        tone: fin.complianceCertifiedPct >= 80 ? 'good' : 'warning',
      },
      {
        id: 'agtech',
        label: 'IoT & Sensors',
        icon: Radio,
        metric: `${fin.sensorActiveCount} nodes`,
        sub: `${fin.sensorAlertCount} active warning/alert`,
        tone: fin.sensorAlertCount > 0 ? 'warning' : 'good',
      },
      {
        id: 'settings',
        label: 'Settings & Access',
        icon: Settings,
        metric: `${data.workspaceRoles.length} roles`,
        sub: `${metrics.activeMembers} active users · ${data.auditLogs.length} audit logs`,
        tone: metrics.blockedAudit > 0 ? 'warning' : 'default',
      },
    ];
  }, [data, fin, metrics, areaUnit, currency]);

  const alerts = useMemo<AlertItem[]>(() => {
    const items: AlertItem[] = [];
    const today = todayIso();

    if (fin.overdueReceivable > 0) {
      items.push({
        id: 'fin_ar_overdue',
        title: `Overdue receivables: ${formatCurrency(fin.overdueReceivable, currency)}`,
        detail: 'Follow up with buyers in Financials AR Aging',
        target: 'financials',
        tone: 'alert',
      });
    }
    if (fin.overduePayable > 0) {
      items.push({
        id: 'fin_ap_overdue',
        title: `Overdue payables: ${formatCurrency(fin.overduePayable, currency)}`,
        detail: 'Settle pending supplier bills in Financials AP Aging',
        target: 'financials',
        tone: 'alert',
      });
    }
    data.livestock
      .filter((a) => a.status === 'quarantine')
      .forEach((a) => {
        items.push({
          id: `ani_q_${a.id}`,
          title: `Quarantine: ${a.name} (${a.tagId})`,
          detail: `${a.location || 'Isolation pen'} · review vet & daily care logs`,
          target: 'livestock',
          tone: 'alert',
        });
      });
    if (metrics.unpostedPaidPayroll > 0) {
      items.push({
        id: 'pay_unposted',
        title: `Unposted paid payroll (${metrics.unpostedPaidPayroll})`,
        detail: 'Sync paid payroll runs to the Financials general ledger',
        target: 'labor',
        tone: 'warning',
      });
    } else if (metrics.unpaidPayrollCount > 0) {
      items.push({
        id: 'pay_due',
        title: `Payroll pending: ${formatCurrency(metrics.unpaidPayrollNet, currency)}`,
        detail: `${metrics.unpaidPayrollCount} draft or approved payslip(s) ready`,
        target: 'labor',
        tone: 'warning',
      });
    }
    if (metrics.pendingLeaves > 0) {
      items.push({
        id: 'lv_pending',
        title: `${metrics.pendingLeaves} pending leave request(s)`,
        detail: 'Approve or reject crew leave in Labor & Tasks',
        target: 'labor',
        tone: 'warning',
      });
    }
    if (metrics.blockedAudit > 0) {
      items.push({
        id: 'aud_denied',
        title: `${metrics.blockedAudit} blocked access attempt(s)`,
        detail: 'Review role permissions and immutable Audit Log',
        target: 'settings',
        tone: 'warning',
      });
    }
    data.inventoryItems
      .filter((i) => i.quantity <= i.reorderPoint)
      .forEach((i) => {
        items.push({
          id: `inv_${i.id}`,
          title: `Low stock: ${i.name}`,
          detail: `${i.quantity} ${i.unit} left (reorder at ${i.reorderPoint})`,
          target: 'inventory',
          tone: i.quantity === 0 ? 'alert' : 'warning',
        });
      });
    data.machinery
      .filter((m) => m.status === 'maintenance' || m.operatingHours >= m.nextServiceHours)
      .forEach((m) => {
        items.push({
          id: `mch_${m.id}`,
          title: `Service due: ${m.name}`,
          detail: `${m.operatingHours} hrs logged (service at ${m.nextServiceHours} hrs)`,
          target: 'inventory',
          tone: 'alert',
        });
      });
    data.storageUnits
      .filter((s) => s.status !== 'nominal')
      .forEach((s) => {
        items.push({
          id: `sto_${s.id}`,
          title: `Storage check: ${s.name}`,
          detail: `${s.temperatureC}°C vs target ${s.targetTempC}°C`,
          target: 'inventory',
          tone: s.status === 'alert' ? 'alert' : 'warning',
        });
      });
    data.sensors
      .filter((sn) => sn.status !== 'nominal')
      .forEach((sn) => {
        items.push({
          id: `sns_${sn.id}`,
          title: sn.name,
          detail: `${sn.metricLabel}: ${sn.value}${sn.unit} (${sn.location})`,
          target: 'agtech',
          tone: sn.status === 'alert' ? 'alert' : 'warning',
        });
      });
    data.vetRecords
      .filter((v) => v.nextDueDate && v.nextDueDate <= today)
      .slice(0, 2)
      .forEach((v) => {
        items.push({
          id: `vet_${v.id}`,
          title: `Vet due: ${v.animalTag}`,
          detail: `${v.treatment} (due ${v.nextDueDate})`,
          target: 'livestock',
          tone: 'warning',
        });
      });

    return items
      .sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'alert' ? -1 : 1))
      .slice(0, 8);
  }, [data, fin, metrics, currency]);

  const approvedLeaves = useMemo(
    () => data.leaveRequests.filter((l) => l.status === 'approved'),
    [data.leaveRequests]
  );

  const upcomingTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => t.status !== 'completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 5),
    [data.tasks]
  );

  const recentMovements = useMemo(
    () =>
      [...data.inventoryMovements]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5),
    [data.inventoryMovements]
  );

  const recentAudit = useMemo(
    () => data.auditLogs.slice(0, 5),
    [data.auditLogs]
  );

  const isEmpty =
    data.fields.length === 0 &&
    data.livestock.length === 0 &&
    data.transactions.length === 0 &&
    data.tasks.length === 0 &&
    data.workers.length === 0 &&
    data.inventoryItems.length === 0 &&
    data.workspaceRoles.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-6">
        <div className="glass-panel rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 flex flex-col justify-center">
            <h2 className="text-2xl font-semibold font-display text-[#141D17] tracking-tight">
              Set up your farm ledger
            </h2>
            <p className="mt-2.5 text-sm text-[#516056] leading-relaxed max-w-lg">
              Your workspace is connected and private. Load a complete sample mixed
              farm (312 acres, GIS plots, dairy herd, auto-synced inventory, fleet,
              commercial accounting, crew &amp; payroll, QR traceability, sensors,
              and RBAC settings) or begin adding your own records inside each module.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void onLoadSample()}
                disabled={seeding || Boolean(data.profile?.sampleDataLoaded)}
                className={btnPrimaryCls}
              >
                {seeding ? 'Loading sample farm...' : 'Load sample farm data'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('crops')}
                className={btnSecondaryCls}
              >
                Add first field manually
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 min-h-[220px] bg-gradient-to-br from-[#234330] to-[#132419]">
            <img
              src="/src/assets/images/hero_farm_aerial_1798015731937.jpg"
              alt="Aerial view of modern mixed farm"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <MetricBlock
          label="Mapped Area"
          value={formatArea(fin.totalAcres, areaUnit)}
          sublabel={`${data.fields.length} plots · NDVI ${metrics.avgNdvi ? metrics.avgNdvi.toFixed(2) : '—'}`}
          tone={metrics.avgNdvi === 0 ? 'default' : metrics.avgNdvi >= 0.7 ? 'good' : metrics.avgNdvi >= 0.55 ? 'warning' : 'alert'}
        />
        <MetricBlock
          label="Livestock & Dairy"
          value={fin.totalActiveHead.toLocaleString()}
          sublabel={`${data.dailyAnimalLogs.length} daily ops · ${fin.totalMilkL.toLocaleString()} L milk`}
          tone={metrics.quarantineAnimals > 0 ? 'alert' : 'good'}
        />
        <MetricBlock
          label="Net Profit"
          value={formatCurrency(fin.netProfit, currency)}
          sublabel={`Margin ${fin.profitMarginPct.toFixed(1)}% · Rev ${formatCurrency(fin.postedRevenue, currency)}`}
          tone={fin.netProfit >= 0 ? 'good' : 'alert'}
        />
        <MetricBlock
          label="Inventory Value"
          value={formatCurrency(fin.inventoryAssetValue, currency)}
          sublabel={`${fin.lowStockCount} low stock · ${metrics.syncDeductions} sync draws`}
          tone={fin.lowStockCount > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Payroll Pending"
          value={formatCurrency(metrics.unpaidPayrollNet, currency)}
          sublabel={`${metrics.activeCrew} crew · ${metrics.pendingLeaves} leave req`}
          tone={metrics.unpaidPayrollCount > 0 || metrics.pendingLeaves > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Compliance & RBAC"
          value={`${fin.complianceCertifiedPct}%`}
          sublabel={`${data.workspaceRoles.length} roles · ${data.auditLogs.length} audit logs`}
          tone={metrics.blockedAudit > 0 ? 'warning' : fin.complianceCertifiedPct >= 80 ? 'good' : 'warning'}
        />
      </div>

      {/* Live Module Directory Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {moduleCards.map((card) => {
          const Icon = card.icon;
          const allowed = permissions.canView(card.id);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.id)}
              className="glass-card glass-card-interactive rounded-2xl p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#516056] group-hover:text-[#141D17] min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{card.label}</span>
                </div>
                {allowed ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#9AA69D] group-hover:text-[#1E5C3A] shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#B46912] shrink-0" />
                )}
              </div>
              <div>
                <div
                  className={`text-base font-semibold font-mono tabular-nums truncate ${
                    card.tone === 'alert'
                      ? 'text-[#B42318]'
                      : card.tone === 'warning'
                        ? 'text-[#B46912]'
                        : card.tone === 'good'
                          ? 'text-[#1E5C3A]'
                          : 'text-[#141D17]'
                  }`}
                >
                  {allowed ? card.metric : 'Restricted'}
                </div>
                <div className="text-[11px] text-[#516056] truncate mt-0.5">
                  {allowed ? card.sub : `Blocked for ${permissions.roleName}`}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* GIS Map + Unified Cross-Module Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 flex flex-col">
          <FieldGisMap
            fields={data.fields}
            selectedId={selectedField?.id ?? null}
            onSelect={(f) => setSelectedField(f)}
            areaUnit={areaUnit}
            compact
          />
          {selectedField ? (
            <div className="mt-3 px-4 py-3 glass-card rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold text-[#141D17]">{selectedField.name}</span>
                <span className="mx-2 text-[#9AA69D]">·</span>
                <span className="text-[#516056]">
                  {selectedField.crop} ({selectedField.variety})
                </span>
                <span className="mx-2 text-[#9AA69D]">·</span>
                <span className="font-mono tabular-nums text-[#141D17]">
                  NDVI {selectedField.ndvi.toFixed(2)} · {selectedField.moisturePct}% moisture
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('crops')}
                className="inline-flex items-center gap-1 font-medium text-[#1E5C3A] hover:underline cursor-pointer"
              >
                Open crop module
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null}
        </div>

        <Panel className="lg:col-span-4 flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Action Center
            </h3>
            <span className="text-xs font-mono tabular-nums text-[#516056]">
              {alerts.length} alert{alerts.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="divide-y divide-[#E7ECE7] flex-1 overflow-y-auto max-h-[380px]">
            {alerts.length === 0 ? (
              <div className="p-6 text-xs text-[#516056]">
                All receivables, stock levels, fleet maintenance, animal quarantine,
                leave approvals, payroll postings, sensors, and security logs are clear.
              </div>
            ) : (
              alerts.map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => onNavigate(al.target)}
                  className="w-full px-5 py-3 text-left hover:bg-[#F6F8F6] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#141D17] truncate">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          al.tone === 'alert' ? 'text-[#B42318]' : 'text-[#B46912]'
                        }`}
                      />
                      <span className="truncate">{al.title}</span>
                    </div>
                    <div className="text-xs text-[#516056] mt-0.5 truncate">
                      {al.detail}
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#7A887E] shrink-0 mt-0.5" />
                </button>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* Financial Performance & Unit Economics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Panel className="lg:col-span-7 p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                {chartMode === 'enterprise'
                  ? 'Revenue vs. Cost by Enterprise'
                  : 'Monthly Cash Flow Trend'}
              </h3>
              <p className="text-xs text-[#516056]">
                {chartMode === 'enterprise'
                  ? 'Cross-module commercial totals from posted GL transactions.'
                  : 'Period-by-period inflows and outflows across the ledger.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="glass-track inline-flex gap-1 p-1 rounded-xl text-[11px]">
                <button
                  type="button"
                  onClick={() => setChartMode('enterprise')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    chartMode === 'enterprise'
                      ? 'glass-active-pill font-semibold text-[#143F27]'
                      : 'glass-tab-idle font-medium'
                  }`}
                >
                  Modules
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('monthly')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    chartMode === 'monthly'
                      ? 'glass-active-pill font-semibold text-[#143F27]'
                      : 'glass-tab-idle font-medium'
                  }`}
                >
                  Monthly
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('financials')}
                className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
              >
                Open ledger
              </button>
            </div>
          </div>
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'enterprise' ? (
                <BarChart data={fin.enterpriseChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#516056' }}
                    axisLine={{ stroke: '#D8E0D8' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value), currency)}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #D8E0D8',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="revenue" name="Revenue" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cost" name="Cost" fill="#B46912" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart data={fin.monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#516056' }}
                    axisLine={{ stroke: '#D8E0D8' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value), currency)}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #D8E0D8',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="income" name="Income" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expense" name="Expense" fill="#B46912" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5 flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center justify-between">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Financial Position &amp; Unit Economics
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('financials')}
              className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              Statements
            </button>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between">
            <dl className="divide-y divide-[#EEF2EE] text-xs">
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Net Worth (Assets − Liabilities)</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#141D17]">
                  {formatCurrency(fin.netWorth, currency)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Accounts Receivable (Overdue)</dt>
                <dd className={`font-mono tabular-nums font-medium ${fin.overdueReceivable > 0 ? 'text-[#B42318]' : 'text-[#141D17]'}`}>
                  {formatCurrency(fin.accountsReceivable, currency)}{' '}
                  <span className="text-[11px] text-[#516056]">
                    ({formatCurrency(fin.overdueReceivable, currency)})
                  </span>
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Accounts Payable (Overdue)</dt>
                <dd className={`font-mono tabular-nums font-medium ${fin.overduePayable > 0 ? 'text-[#B42318]' : 'text-[#141D17]'}`}>
                  {formatCurrency(fin.accountsPayable, currency)}{' '}
                  <span className="text-[11px] text-[#516056]">
                    ({formatCurrency(fin.overduePayable, currency)})
                  </span>
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Fleet Book Value</dt>
                <dd className="font-mono tabular-nums text-[#141D17]">
                  {formatCurrency(fin.fleetBookValue, currency)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Cost of Production / Acre</dt>
                <dd className="font-mono tabular-nums text-[#141D17]">
                  {formatCurrency(fin.copPerAcre, currency)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Feed Cost / Liter Milk</dt>
                <dd className="font-mono tabular-nums text-[#141D17]">
                  {formatCurrency(fin.feedCostPerLiterMilk, currency)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-[#516056]">Budget Targets Loaded</dt>
                <dd className="font-mono tabular-nums text-[#141D17]">
                  {data.budgets.length} lines · {formatCurrency(metrics.activeBudgetPlanned, currency)}
                </dd>
              </div>
            </dl>
          </div>
        </Panel>
      </div>

      {/* Bottom 3-Column Operational Feed: Work Orders & Leave | Stock Auto-Sync | System Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Work Orders & Workforce */}
        <Panel className="flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Work Orders &amp; Crew
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('labor')}
              className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              Open labor
            </button>
          </div>
          {upcomingTasks.length === 0 ? (
            <div className="p-5 flex-1 flex items-center">
              <EmptyState
                title="All caught up"
                description="No open work orders assigned right now."
                actionLabel="Schedule task"
                onAction={() => onNavigate('labor')}
              />
            </div>
          ) : (
            <div className="divide-y divide-[#E7ECE7] flex-1">
              {upcomingTasks.map((task) => {
                const onApprovedLeave = approvedLeaves.some(
                  (lv) =>
                    lv.workerName.toLowerCase() === task.assignee.toLowerCase() &&
                    task.dueDate >= lv.startDate &&
                    task.dueDate <= lv.endDate
                );
                return (
                  <div
                    key={task.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F6F8F6] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#141D17] truncate">
                        {task.title}
                      </div>
                      <div className="text-[11px] text-[#516056] mt-0.5 truncate">
                        {task.assignee} · Due {task.dueDate || 'TBD'}
                        {onApprovedLeave ? (
                          <span className="ml-1.5 text-[#B42318] font-medium">
                            · On leave
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <StatusText
                      label={task.priority}
                      tone={
                        task.priority === 'high'
                          ? 'alert'
                          : task.priority === 'medium'
                            ? 'warning'
                            : 'neutral'
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
          <div className="px-5 py-2.5 border-t border-[#E7ECE7] bg-[#F9FBF9] text-[11px] text-[#516056] flex items-center justify-between">
            <span>
              {metrics.activeCrew} active · {metrics.onLeaveCrew} on leave
            </span>
            <span className="font-mono tabular-nums">
              {metrics.pendingLeaves} pending leave
            </span>
          </div>
        </Panel>

        {/* Automatic Stock Synchronization Feed */}
        <Panel className="flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Recent Stock Sync Ledger
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              Stock ledger
            </button>
          </div>
          {recentMovements.length === 0 ? (
            <div className="p-6 text-xs text-[#516056] flex-1">
              No stock movements logged yet. Deductions from livestock rations, crop
              treatments, and fleet fuel runs sync automatically here.
            </div>
          ) : (
            <div className="divide-y divide-[#E7ECE7] flex-1">
              {recentMovements.map((m) => (
                <div
                  key={m.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F6F8F6] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#141D17] truncate">
                      {m.itemName}
                    </div>
                    <div className="text-[11px] text-[#516056] mt-0.5 truncate capitalize">
                      {m.sourceModule} · {m.sourceLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-mono tabular-nums font-medium ${
                        m.deltaQty < 0 ? 'text-[#B46912]' : 'text-[#1E5C3A]'
                      }`}
                    >
                      {m.deltaQty > 0 ? '+' : ''}
                      {m.deltaQty} {m.unit}
                    </div>
                    <div className="text-[10px] font-mono text-[#7A887E]">
                      {m.date}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="px-5 py-2.5 border-t border-[#E7ECE7] bg-[#F9FBF9] text-[11px] text-[#516056] flex items-center justify-between">
            <span>Consumed: {formatCurrency(fin.inventoryConsumedTotal, currency)}</span>
            <span className="font-mono tabular-nums">
              {data.inventoryMovements.length} total moves
            </span>
          </div>
        </Panel>

        {/* System Audit Log Feed */}
        <Panel className="flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              System Audit Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
            >
              View audit
            </button>
          </div>
          {!permissions.canViewAudit ? (
            <div className="p-6 text-xs text-[#516056] flex-1 flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#B46912] shrink-0" />
              <span>
                Audit log preview is restricted for role <strong>{permissions.roleName}</strong>.
              </span>
            </div>
          ) : recentAudit.length === 0 ? (
            <div className="p-6 text-xs text-[#516056] flex-1">
              Every create, edit, delete, approval, payroll posting, and role change
              automatically appears in this immutable activity stream.
            </div>
          ) : (
            <div className="divide-y divide-[#E7ECE7] flex-1">
              {recentAudit.map((l) => (
                <div
                  key={l.id}
                  className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-[#F6F8F6] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#141D17] truncate">
                      {l.summary}
                    </div>
                    <div className="text-[11px] text-[#516056] mt-0.5 truncate">
                      {l.actorName} ({l.actorRole}) · {l.date} {l.time.slice(0, 5)}
                    </div>
                  </div>
                  <StatusText
                    label={l.severity}
                    tone={
                      l.severity === 'critical'
                        ? 'alert'
                        : l.severity === 'warning'
                          ? 'warning'
                          : 'neutral'
                    }
                  />
                </div>
              ))}
            </div>
          )}
          <div className="px-5 py-2.5 border-t border-[#E7ECE7] bg-[#F9FBF9] text-[11px] text-[#516056] flex items-center justify-between">
            <span>{metrics.criticalAudit} critical · {metrics.blockedAudit} blocked</span>
            <span className="font-mono tabular-nums">
              {data.auditLogs.length} events
            </span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
