import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Printer, X } from 'lucide-react';
import { exportToCsv } from '../lib/csv';
import {
  OPERATION_TYPE_META,
  PRODUCTION_SESSION_LABELS,
  SESSION_LABELS,
  computeAgeLabel,
  daysFromToday,
  formatProductionCategory,
  formatSaleType,
} from '../lib/livestockMeta';
import { StatusText, btnPrimaryCls, btnSecondaryCls } from './ui/Primitives';
import {
  formatCurrency,
  todayIso,
  type CurrencyCode,
  type FarmDataBundle,
  type LivestockAnimal,
} from '../types/farm';

type RangePreset = 'all' | '7d' | '30d' | 'custom';

interface Props {
  animal: LivestockAnimal | null;
  data: FarmDataBundle;
  disableEscape?: boolean;
  onClose: () => void;
  onLogDailyOp: (animalId: string) => void;
}

function shiftDaysBack(days: number): string {
  const d = new Date(`${todayIso()}T00:00:00`);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function AnimalReportModal({
  animal,
  data,
  disableEscape = false,
  onClose,
  onLogDailyOp,
}: Props) {
  const [rangePreset, setRangePreset] = useState<RangePreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    if (!animal || disableEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [animal, disableEscape, onClose]);

  const currency: CurrencyCode = data.profile?.currency || 'USD';
  const farmName = data.profile?.farmName || 'Fieldledger Farm';

  const dateBounds = useMemo(() => {
    if (rangePreset === '7d') return { from: shiftDaysBack(7), to: todayIso() };
    if (rangePreset === '30d') return { from: shiftDaysBack(30), to: todayIso() };
    if (rangePreset === 'custom') return { from: fromDate, to: toDate };
    return { from: '', to: '' };
  }, [rangePreset, fromDate, toDate]);

  const inRange = (dateStr: string) => {
    if (!dateStr) return true;
    if (dateBounds.from && dateStr < dateBounds.from) return false;
    if (dateBounds.to && dateStr > dateBounds.to) return false;
    return true;
  };

  const report = useMemo(() => {
    if (!animal) return null;

    const dailyLogs = data.dailyAnimalLogs
      .filter((d) => d.animalId === animal.id && inRange(d.date))
      .sort((a, b) => b.date.localeCompare(a.date) || a.session.localeCompare(b.session));

    const vetLogs = data.vetRecords
      .filter((v) => v.animalId === animal.id && inRange(v.date))
      .sort((a, b) => b.date.localeCompare(a.date));

    const breedingLogs = data.breedingLogs
      .filter((b) => b.animalId === animal.id && inRange(b.eventDate))
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));

    const productionLogs = data.productionLogs
      .filter(
        (p) =>
          (p.animalId === animal.id || (!p.animalId && p.animalTag === animal.tagId)) &&
          inRange(p.date)
      )
      .sort((a, b) => b.date.localeCompare(a.date));

    const saleLogs = data.animalSales
      .filter((s) => s.animalId === animal.id && inRange(s.saleDate))
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));

    const totalProductionValue = productionLogs.reduce(
      (s, p) => s + (p.totalValue ?? p.quantity * (p.unitPrice || 0)),
      0
    );
    const totalSaleRevenue = saleLogs.reduce((s, r) => s + r.totalAmount, 0);
    const totalHeadSold = saleLogs.reduce((s, r) => s + r.headSold, 0);

    const rationLogs = dailyLogs.filter((d) => d.operationType === 'ration_feeding');
    const milkingLogs = dailyLogs.filter((d) => d.operationType === 'milking');

    const totalRationQty = rationLogs.reduce((s, d) => s + d.quantity, 0);
    const totalFeedCost = rationLogs.reduce((s, d) => s + d.quantity * d.unitCost, 0);
    const totalMilkLiters = milkingLogs.reduce((s, d) => s + d.quantity, 0);
    const totalOpsCost = dailyLogs.reduce((s, d) => s + d.quantity * d.unitCost, 0);
    const milkDays = new Set(milkingLogs.map((d) => d.date)).size;
    const avgMilkPerDay = milkDays > 0 ? totalMilkLiters / milkDays : 0;
    const milkPerKgRation =
      totalRationQty > 0 && totalMilkLiters > 0 ? totalMilkLiters / totalRationQty : 0;
    const feedCostPerLiter =
      totalMilkLiters > 0 && totalFeedCost > 0 ? totalFeedCost / totalMilkLiters : 0;

    const upcomingVet = vetLogs.filter((v) => {
      const due = daysFromToday(v.nextDueDate);
      return due !== null && due <= 30;
    }).length;

    const activeBreeding = breedingLogs.find(
      (b) =>
        b.status !== 'completed' &&
        (b.eventType === 'confirmed_pregnant' || b.eventType === 'insemination')
    );

    // Ration summary grouped by itemName
    const rationMap = new Map<
      string,
      { itemName: string; unit: string; count: number; totalQty: number; totalCost: number }
    >();
    for (const r of rationLogs) {
      const key = `${r.itemName}__${r.unit}`;
      const existing = rationMap.get(key) ?? {
        itemName: r.itemName,
        unit: r.unit,
        count: 0,
        totalQty: 0,
        totalCost: 0,
      };
      existing.count += 1;
      existing.totalQty += r.quantity;
      existing.totalCost += r.quantity * r.unitCost;
      rationMap.set(key, existing);
    }
    const rationSummary = Array.from(rationMap.values()).sort(
      (a, b) => b.totalCost - a.totalCost || b.totalQty - a.totalQty
    );

    // Daily trend chart (milk liters vs ration fed kg)
    const dayMap = new Map<string, { date: string; milkL: number; rationKg: number; cost: number }>();
    for (const d of dailyLogs) {
      const entry = dayMap.get(d.date) ?? { date: d.date, milkL: 0, rationKg: 0, cost: 0 };
      if (d.operationType === 'milking') entry.milkL += d.quantity;
      if (d.operationType === 'ration_feeding') entry.rationKg += d.quantity;
      entry.cost += d.quantity * d.unitCost;
      dayMap.set(d.date, entry);
    }
    const dailyTrend = Array.from(dayMap.values())
      .map((x) => ({
        ...x,
        milkL: Math.round(x.milkL * 10) / 10,
        rationKg: Math.round(x.rationKg * 10) / 10,
        cost: Math.round(x.cost * 100) / 100,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Cost by operation type
    const costMap = new Map<string, { label: string; cost: number }>();
    for (const d of dailyLogs) {
      const c = d.quantity * d.unitCost;
      if (c <= 0) continue;
      const lbl = OPERATION_TYPE_META[d.operationType].label;
      const prev = costMap.get(lbl) ?? { label: lbl, cost: 0 };
      prev.cost += c;
      costMap.set(lbl, prev);
    }
    const costBreakdown = Array.from(costMap.values())
      .map((x) => ({ ...x, cost: Math.round(x.cost * 100) / 100 }))
      .sort((a, b) => b.cost - a.cost);

    return {
      dailyLogs,
      vetLogs,
      breedingLogs,
      productionLogs,
      saleLogs,
      rationSummary,
      dailyTrend,
      costBreakdown,
      totalRationQty,
      totalFeedCost,
      totalMilkLiters,
      totalOpsCost,
      totalProductionValue,
      totalSaleRevenue,
      totalHeadSold,
      milkDays,
      avgMilkPerDay,
      milkPerKgRation,
      feedCostPerLiter,
      upcomingVet,
      activeBreeding,
    };
  }, [
    animal,
    data.dailyAnimalLogs,
    data.vetRecords,
    data.breedingLogs,
    data.productionLogs,
    data.animalSales,
    dateBounds,
  ]);

  if (!animal || !report) return null;

  const handleExportCsv = () => {
    const rows: Record<string, unknown>[] = [];
    for (const d of report.dailyLogs) {
      rows.push({
        section: 'Daily Operation',
        date: d.date,
        session: SESSION_LABELS[d.session],
        category: OPERATION_TYPE_META[d.operationType].label,
        item: d.itemName,
        quantity: d.quantity,
        unit: d.unit,
        unitCost: d.unitCost,
        totalCost: (d.quantity * d.unitCost).toFixed(2),
        actor: d.operator,
        notes: d.notes,
      });
    }
    for (const v of report.vetLogs) {
      rows.push({
        section: 'Veterinary',
        date: v.date,
        session: '',
        category: v.recordType,
        item: v.treatment,
        quantity: '',
        unit: '',
        unitCost: '',
        totalCost: '',
        actor: v.vetName,
        notes: v.nextDueDate ? `Next due ${v.nextDueDate}. ${v.notes}` : v.notes,
      });
    }
    for (const b of report.breedingLogs) {
      rows.push({
        section: 'Breeding',
        date: b.eventDate,
        session: '',
        category: b.eventType.replace(/_/g, ' '),
        item: b.sire ? `Sire: ${b.sire}` : 'Breeding event',
        quantity: '',
        unit: '',
        unitCost: '',
        totalCost: '',
        actor: b.status,
        notes: b.expectedDueDate ? `Expected due ${b.expectedDueDate}. ${b.notes}` : b.notes,
      });
    }
    for (const p of report.productionLogs) {
      const val = p.totalValue ?? p.quantity * (p.unitPrice || 0);
      rows.push({
        section: 'Production',
        date: p.date,
        session: p.session ? PRODUCTION_SESSION_LABELS[p.session] : '',
        category: formatProductionCategory(p.category),
        item: p.cycleLabel || p.animalGroup,
        quantity: p.quantity,
        unit: p.unit,
        unitCost: p.unitPrice ?? '',
        totalCost: val > 0 ? val.toFixed(2) : '',
        actor: p.animalTag || '',
        notes: p.notes,
      });
    }
    for (const s of report.saleLogs) {
      rows.push({
        section: 'Animal Sale',
        date: s.saleDate,
        session: s.postedToLedger ? 'Posted GL' : 'Unposted',
        category: formatSaleType(s.saleType),
        item: `${s.headSold} head · live ${s.liveWeightKg} kg${s.carcassWeightKg > 0 ? ` / carcass ${s.carcassWeightKg} kg (${s.dressingPct.toFixed(1)}%)` : ''}`,
        quantity: s.headSold,
        unit: 'head',
        unitCost: s.pricePerKg,
        totalCost: s.totalAmount.toFixed(2),
        actor: `${s.buyer || 'Buyer'} (${s.paymentStatus})`,
        notes: s.notes,
      });
    }
    exportToCsv(`${animal.tagId.toLowerCase()}-report-${todayIso()}`, rows, [
      { key: 'section', label: 'Section' },
      { key: 'date', label: 'Date' },
      { key: 'session', label: 'Session' },
      { key: 'category', label: 'Category / Type' },
      { key: 'item', label: 'Item / Treatment / Sire' },
      { key: 'quantity', label: 'Quantity' },
      { key: 'unit', label: 'Unit' },
      { key: 'unitCost', label: 'Unit Cost' },
      { key: 'totalCost', label: 'Total Cost' },
      { key: 'actor', label: 'Operator / Vet / Status' },
      { key: 'notes', label: 'Notes' },
    ]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 glass-scrim"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Animal report for ${animal.name}`}
    >
      <div
        className="w-full max-w-5xl glass-modal rounded-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar (hidden when printing) */}
        <div className="no-print px-6 py-4 border-b border-black/[0.07] bg-white/45 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#516056]">Report range:</span>
            <select
              aria-label="Select report date range"
              value={rangePreset}
              onChange={(e) => setRangePreset(e.target.value as RangePreset)}
              className="px-2.5 py-1.5 text-xs glass-input rounded-lg focus:outline-none focus:border-[#1E5C3A]"
            >
              <option value="all">All recorded history</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="custom">Custom dates</option>
            </select>
            {rangePreset === 'custom' ? (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  aria-label="Report start date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-2 py-1 glass-input rounded-md"
                />
                <span className="text-[#516056]">to</span>
                <input
                  type="date"
                  aria-label="Report end date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-2 py-1 glass-input rounded-md"
                />
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onLogDailyOp(animal.id)}
              className={btnSecondaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log daily op
            </button>
            <button type="button" onClick={handleExportCsv} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className={btnPrimaryCls}>
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report"
              className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#E7ECE7] rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Report Sheet */}
        <div id="animal-report-printable" className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6 bg-white/55 print:bg-white">
          {/* Report Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-black/[0.08]">
            <div>
              <div className="text-xs text-[#516056]">
                {farmName} · Individual Animal & Dairy Operations Report
              </div>
              <h2 className="mt-1 text-2xl font-semibold font-display text-[#141D17]">
                {animal.name}
                <span className="ml-2.5 text-lg font-mono font-medium text-[#1E5C3A]">
                  {animal.tagId}
                </span>
              </h2>
              <p className="mt-1 text-xs text-[#516056] capitalize">
                {animal.species} · {animal.breed || 'Unlisted breed'} · Age{' '}
                {computeAgeLabel(animal.birthDate)} · {animal.location || 'No location assigned'}
              </p>
            </div>
            <div className="text-left sm:text-right text-xs space-y-1">
              <div>
                <StatusText
                  label={animal.status}
                  tone={
                    animal.status === 'quarantine'
                      ? 'alert'
                      : animal.status === 'monitoring'
                        ? 'warning'
                        : 'good'
                  }
                />
              </div>
              <div className="font-mono tabular-nums text-[#516056]">
                Generated {todayIso()}
              </div>
              <div className="text-[#516056]">
                {dateBounds.from || dateBounds.to
                  ? `Range: ${dateBounds.from || 'start'} to ${dateBounds.to || 'today'}`
                  : 'Range: Complete history'}
              </div>
            </div>
          </div>

          {/* Identity Snapshot */}
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs pb-5 border-b border-[#E7ECE7]">
            <div>
              <dt className="text-[#516056]">Head Count</dt>
              <dd className="mt-0.5 font-mono tabular-nums font-semibold text-[#141D17]">
                {animal.headCount}
              </dd>
            </div>
            <div>
              <dt className="text-[#516056]">Avg Weight</dt>
              <dd className="mt-0.5 font-mono tabular-nums font-semibold text-[#141D17]">
                {animal.weightKg} kg
              </dd>
            </div>
            <div>
              <dt className="text-[#516056]">Birth / Hatch</dt>
              <dd className="mt-0.5 font-mono tabular-nums font-semibold text-[#141D17]">
                {animal.birthDate || '—'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[#516056]">Pedigree / Group Notes</dt>
              <dd className="mt-0.5 font-medium text-[#141D17]">{animal.pedigree || '—'}</dd>
            </div>
          </dl>

          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="glass-subtle rounded-xl px-3.5 py-3">
              <div className="text-[11px] text-[#516056]">Milk Logged</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#1D5B79]">
                {report.totalMilkLiters > 0 ? `${report.totalMilkLiters.toFixed(1)} L` : '—'}
              </div>
              <div className="text-[11px] text-[#516056] mt-0.5">
                {report.milkDays > 0 ? `${report.avgMilkPerDay.toFixed(1)} L/day` : 'No milk logs'}
              </div>
            </div>

            <div className="glass-subtle rounded-xl px-3.5 py-3">
              <div className="text-[11px] text-[#516056]">Ration Fed</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#1E5C3A]">
                {report.totalRationQty > 0 ? `${report.totalRationQty.toFixed(1)} kg` : '—'}
              </div>
              <div className="text-[11px] text-[#516056] mt-0.5">
                {formatCurrency(report.totalFeedCost, currency)} feed cost
              </div>
            </div>

            <div className="glass-subtle rounded-xl px-3.5 py-3">
              <div className="text-[11px] text-[#516056]">Feed Efficiency</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#141D17]">
                {report.milkPerKgRation > 0 ? `${report.milkPerKgRation.toFixed(2)}` : '—'}
              </div>
              <div className="text-[11px] text-[#516056] mt-0.5">
                {report.feedCostPerLiter > 0
                  ? `${formatCurrency(report.feedCostPerLiter, currency)} / L milk`
                  : 'L milk per kg ration'}
              </div>
            </div>

            <div className="glass-subtle rounded-xl px-3.5 py-3">
              <div className="text-[11px] text-[#516056]">Total Ops Cost</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#141D17]">
                {formatCurrency(report.totalOpsCost, currency)}
              </div>
              <div className="text-[11px] text-[#516056] mt-0.5">
                {report.dailyLogs.length} daily entries
              </div>
            </div>

            <div className="glass-subtle rounded-xl px-3.5 py-3">
              <div className="text-[11px] text-[#516056]">Vet History</div>
              <div
                className={`mt-1 text-lg font-semibold font-mono tabular-nums ${
                  report.upcomingVet > 0 ? 'text-[#B46912]' : 'text-[#141D17]'
                }`}
              >
                {report.vetLogs.length}
              </div>
              <div className="text-[11px] text-[#516056] mt-0.5">
                {report.upcomingVet > 0 ? `${report.upcomingVet} due within 30d` : 'None due soon'}
              </div>
            </div>

            <div className="glass-subtle rounded-xl px-3.5 py-3">
              <div className="text-[11px] text-[#516056]">Breeding</div>
              <div className="mt-1 text-sm font-semibold font-mono tabular-nums text-[#141D17] truncate">
                {report.activeBreeding?.expectedDueDate || `${report.breedingLogs.length} logs`}
              </div>
              <div className="text-[11px] text-[#516056] mt-0.5 truncate">
                {report.activeBreeding
                  ? report.activeBreeding.eventType.replace(/_/g, ' ')
                  : 'No active gestation'}
              </div>
            </div>

            {report.totalProductionValue > 0 || report.totalSaleRevenue > 0 ? (
              <>
                <div className="glass-subtle rounded-xl px-3.5 py-3 sm:col-span-2 lg:col-span-3">
                  <div className="text-[11px] text-[#516056]">Production Output Value</div>
                  <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#1E5C3A]">
                    {report.totalProductionValue > 0
                      ? formatCurrency(report.totalProductionValue, currency)
                      : '—'}
                  </div>
                  <div className="text-[11px] text-[#516056] mt-0.5">
                    {report.productionLogs.length} linked daily & periodic production records
                  </div>
                </div>
                <div className="rounded-xl px-3.5 py-3 sm:col-span-1 lg:col-span-3 bg-[#1E5C3A]/10 border border-[#1E5C3A]/20 backdrop-blur-md">
                  <div className="text-[11px] text-[#516056]">Animal Sale Revenue</div>
                  <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#1E5C3A]">
                    {report.totalSaleRevenue > 0
                      ? formatCurrency(report.totalSaleRevenue, currency)
                      : '—'}
                  </div>
                  <div className="text-[11px] text-[#516056] mt-0.5">
                    {report.totalHeadSold > 0
                      ? `${report.totalHeadSold} head sold across ${report.saleLogs.length} sales`
                      : 'No sales in selected range'}
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Charts */}
          {report.dailyTrend.length > 0 || report.costBreakdown.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 glass-subtle rounded-xl p-4">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Daily Milk Yield (L) vs. Ration Fed (kg)
                </h3>
                <p className="text-[11px] text-[#516056] mb-3">
                  Compare feed volume and daily milk output over the selected period.
                </p>
                {report.dailyTrend.length > 0 ? (
                  <div className="h-[190px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={report.dailyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#516056', fontFamily: 'IBM Plex Mono' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#516056', fontFamily: 'IBM Plex Mono' }} width={40} />
                        <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid rgba(255,255,255,0.85)', fontSize: '11px' }} />
                        <Bar dataKey="rationKg" name="Ration (kg)" fill="#1E5C3A" fillOpacity={0.78} radius={[4, 4, 0, 0]} />
                        <Line type="monotone" dataKey="milkL" name="Milk (L)" stroke="#1D5B79" strokeWidth={2} dot={{ r: 3 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-[#516056] py-10 text-center">No daily ration or milk logs in range.</p>
                )}
              </div>

              <div className="lg:col-span-5 glass-subtle rounded-xl p-4">
                <h3 className="text-xs font-semibold text-[#141D17]">
                  Cost by Operation ({currency})
                </h3>
                <p className="text-[11px] text-[#516056] mb-3">
                  Feed, supplements, and hygiene cost breakdown.
                </p>
                {report.costBreakdown.length > 0 ? (
                  <div className="h-[190px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.costBreakdown} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 10, fill: '#516056', fontFamily: 'IBM Plex Mono' }} />
                        <YAxis dataKey="label" type="category" width={115} tick={{ fontSize: 10, fill: '#516056' }} />
                        <Tooltip
                          formatter={(val: unknown) => formatCurrency(Number(val), currency)}
                          contentStyle={{ borderRadius: '8px', border: '1px solid #D8E0D8', fontSize: '11px' }}
                        />
                        <Bar dataKey="cost" name="Total Cost" fill="#B46912" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-[#516056] py-10 text-center">No priced operations logged in range.</p>
                )}
              </div>
            </div>
          ) : null}

          {/* Section 1: Dairy Ration & Feeding Summary */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              01. Dairy Ration & Feeding Summary
            </h3>
            {report.rationSummary.length === 0 ? (
              <p className="text-xs text-[#516056] border border-[#E7ECE7] rounded-lg px-4 py-3">
                No dairy ration or feeding logs recorded for this period.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E7ECE7] rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-white/45 text-[#516056] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-2 px-3.5 font-medium">Ration / Feed Formula</th>
                      <th className="py-2 px-3.5 font-medium text-right">Feedings</th>
                      <th className="py-2 px-3.5 font-medium text-right">Total Quantity</th>
                      <th className="py-2 px-3.5 font-medium text-right">Avg Unit Cost</th>
                      <th className="py-2 px-3.5 font-medium text-right">Total Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {report.rationSummary.map((r) => (
                      <tr key={`${r.itemName}_${r.unit}`}>
                        <td className="py-2 px-3.5 font-medium text-[#141D17]">{r.itemName}</td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums">{r.count}</td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums">
                          {r.totalQty.toFixed(1)} {r.unit}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#516056]">
                          {r.totalQty > 0
                            ? formatCurrency(r.totalCost / r.totalQty, currency)
                            : '—'}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums font-medium">
                          {formatCurrency(r.totalCost, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 2: Complete Daily Operations Ledger */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              02. Daily Operations Log ({report.dailyLogs.length})
            </h3>
            {report.dailyLogs.length === 0 ? (
              <p className="text-xs text-[#516056] border border-[#E7ECE7] rounded-lg px-4 py-3">
                No daily operations recorded for this period.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E7ECE7] rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-white/45 text-[#516056] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Session</th>
                      <th className="py-2 px-3 font-medium">Operation</th>
                      <th className="py-2 px-3 font-medium">Item / Details</th>
                      <th className="py-2 px-3 font-medium text-right">Qty</th>
                      <th className="py-2 px-3 font-medium text-right">Cost</th>
                      <th className="py-2 px-3 font-medium">Operator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {report.dailyLogs.map((d) => {
                      const meta = OPERATION_TYPE_META[d.operationType];
                      const rowCost = d.quantity * d.unitCost;
                      return (
                        <tr key={d.id}>
                          <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">{d.date}</td>
                          <td className="py-2 px-3 whitespace-nowrap text-[#516056]">{SESSION_LABELS[d.session]}</td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <StatusText label={meta.label} tone={meta.tone} />
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-[#141D17]">{d.itemName}</div>
                            {d.notes ? (
                              <div className="text-[11px] text-[#516056]">{d.notes}</div>
                            ) : null}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {d.quantity} {d.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {rowCost > 0 ? formatCurrency(rowCost, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 text-[#516056] whitespace-nowrap">{d.operator || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 3 & 4: Vet + Breeding Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="space-y-2">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                03. Veterinary & Health History ({report.vetLogs.length})
              </h3>
              {report.vetLogs.length === 0 ? (
                <p className="text-xs text-[#516056] border border-[#E7ECE7] rounded-lg px-4 py-3">
                  No veterinary records in this period.
                </p>
              ) : (
                <div className="divide-y divide-[#E7ECE7] border border-[#E7ECE7] rounded-lg">
                  {report.vetLogs.map((v) => (
                    <div key={v.id} className="px-3.5 py-2.5 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-medium text-[#141D17] capitalize">
                          {v.recordType} — {v.treatment}
                        </div>
                        <div className="text-[11px] text-[#516056] mt-0.5">
                          {v.vetName || 'Unassigned'} · {v.notes || 'No notes'}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-[#516056] shrink-0">
                        <div>{v.date}</div>
                        {v.nextDueDate ? <div>Due {v.nextDueDate}</div> : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                04. Breeding & Reproduction ({report.breedingLogs.length})
              </h3>
              {report.breedingLogs.length === 0 ? (
                <p className="text-xs text-[#516056] border border-[#E7ECE7] rounded-lg px-4 py-3">
                  No breeding records in this period.
                </p>
              ) : (
                <div className="divide-y divide-[#E7ECE7] border border-[#E7ECE7] rounded-lg">
                  {report.breedingLogs.map((b) => (
                    <div key={b.id} className="px-3.5 py-2.5 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-medium text-[#141D17] capitalize">
                          {b.eventType.replace(/_/g, ' ')} · Sire: {b.sire || '—'}
                        </div>
                        <div className="text-[11px] text-[#516056] mt-0.5">{b.notes || 'No notes'}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <StatusText label={b.status} tone={b.status === 'completed' ? 'good' : 'warning'} />
                        <div className="text-[#516056] mt-0.5">{b.expectedDueDate || b.eventDate}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Section 5: Production & Periodic Outputs */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              05. Production & Periodic Outputs ({report.productionLogs.length})
            </h3>
            {report.productionLogs.length === 0 ? (
              <p className="text-xs text-[#516056] border border-[#E7ECE7] rounded-lg px-4 py-3">
                No linked production or periodic batch outputs recorded for this period.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E7ECE7] rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-white/45 text-[#516056] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Category</th>
                      <th className="py-2 px-3 font-medium">Session / Cycle</th>
                      <th className="py-2 px-3 font-medium text-right">Quantity</th>
                      <th className="py-2 px-3 font-medium text-right">Unit Price</th>
                      <th className="py-2 px-3 font-medium text-right">Value</th>
                      <th className="py-2 px-3 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {report.productionLogs.map((p) => {
                      const val = p.totalValue ?? p.quantity * (p.unitPrice || 0);
                      return (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">{p.date}</td>
                          <td className="py-2 px-3 font-medium text-[#141D17] whitespace-nowrap">
                            {formatProductionCategory(p.category)}
                          </td>
                          <td className="py-2 px-3 text-[#516056] whitespace-nowrap">
                            {p.cycleLabel || (p.session ? PRODUCTION_SESSION_LABELS[p.session] : 'Daily')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {p.quantity.toLocaleString()} {p.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#516056]">
                            {(p.unitPrice || 0) > 0 ? formatCurrency(p.unitPrice || 0, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                            {val > 0 ? formatCurrency(val, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 text-[#516056]">{p.notes || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Section 6: Sales & Disposal History */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              06. Animal Sales & Disposal History ({report.saleLogs.length})
            </h3>
            {report.saleLogs.length === 0 ? (
              <p className="text-xs text-[#516056] border border-[#E7ECE7] rounded-lg px-4 py-3">
                No sales or disposals recorded for this animal/group in this period.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[#E7ECE7] rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-white/45 text-[#516056] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-2 px-3 font-medium">Sale Date</th>
                      <th className="py-2 px-3 font-medium">Type</th>
                      <th className="py-2 px-3 font-medium text-right">Head</th>
                      <th className="py-2 px-3 font-medium text-right">Live / Carcass</th>
                      <th className="py-2 px-3 font-medium text-right">Price/kg</th>
                      <th className="py-2 px-3 font-medium text-right">Total</th>
                      <th className="py-2 px-3 font-medium">Buyer</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {report.saleLogs.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">{s.saleDate}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{formatSaleType(s.saleType)}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{s.headSold}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {s.liveWeightKg > 0 ? `${s.liveWeightKg} kg` : '—'}
                          {s.carcassWeightKg > 0
                            ? ` / ${s.carcassWeightKg} kg (${s.dressingPct.toFixed(1)}%)`
                            : ''}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#516056]">
                          {s.pricePerKg > 0 ? formatCurrency(s.pricePerKg, currency) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-[#1E5C3A] whitespace-nowrap">
                          {formatCurrency(s.totalAmount, currency)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">{s.buyer || '—'}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <StatusText
                            label={`${s.paymentStatus}${s.postedToLedger ? ' · GL' : ''}`}
                            tone={
                              s.paymentStatus === 'paid'
                                ? 'good'
                                : s.paymentStatus === 'overdue'
                                  ? 'alert'
                                  : 'warning'
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="pt-4 border-t border-[#E7ECE7] flex flex-wrap justify-between gap-2 text-[11px] text-[#516056]">
            <span>{farmName} · Animal Tag {animal.tagId}</span>
            <span>End of report · Exported {todayIso()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
