import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import {
  ACTIVITY_TYPE_META,
  STAGE_LABELS,
  classifySoilPh,
  daysUntilDate,
  getFieldPhiStatus,
  suggestNextRotation,
} from '../lib/cropMeta';
import { btnPrimaryCls, btnSecondaryCls, StatusText } from './ui/Primitives';
import {
  formatArea,
  formatCurrency,
  todayIso,
  type AreaUnit,
  type CurrencyCode,
  type FarmDataBundle,
  type FieldPlot,
} from '../types/farm';

export function FieldReportModal({
  field,
  data,
  onClose,
}: {
  field: FieldPlot | null;
  data: FarmDataBundle;
  onClose: () => void;
}) {
  const areaUnit: AreaUnit = data.profile?.areaUnit || 'acres';
  const currency: CurrencyCode = data.profile?.currency || 'USD';

  const summary = useMemo(() => {
    if (!field) return null;
    const activities = data.cropActivities
      .filter((a) => a.fieldId === field.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const scouting = data.scoutingLogs
      .filter((s) => s.fieldId === field.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const soil = data.soilTests
      .filter((t) => t.fieldId === field.id)
      .sort((a, b) => b.sampleDate.localeCompare(a.sampleDate));
    const harvests = data.harvestRecords
      .filter((h) => h.fieldId === field.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const tasks = data.tasks.filter(
      (t) =>
        t.module === 'crops' &&
        (t.targetRef.toLowerCase().includes(field.code.toLowerCase()) ||
          t.targetRef.toLowerCase().includes(field.name.toLowerCase()))
    );

    const totalOpsCost = activities.reduce((s, a) => s + a.totalCost, 0);
    const totalHarvestKg = harvests.reduce((s, h) => s + h.weightKg, 0);
    const yieldPerAcreKg = field.acreage > 0 ? totalHarvestKg / field.acreage : 0;
    const phi = getFieldPhiStatus(activities);
    const rotation = suggestNextRotation(field.crop);
    const daysToHarvest = field.expectedHarvest ? daysUntilDate(field.expectedHarvest) : null;
    const latestSoil = soil[0] || null;
    const phStatus = latestSoil ? classifySoilPh(latestSoil.ph) : null;

    return {
      activities,
      scouting,
      soil,
      latestSoil,
      phStatus,
      harvests,
      tasks,
      totalOpsCost,
      totalHarvestKg,
      yieldPerAcreKg,
      phi,
      rotation,
      daysToHarvest,
    };
  }, [field, data]);

  if (!field || !summary) return null;

  return (
    <div
      className="fixed inset-0 z-50 glass-scrim flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className="glass-modal rounded-2xl w-full max-w-4xl my-6 overflow-hidden print:border-none print:shadow-none print:my-0 print:max-w-none print:bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-black/[0.07] flex items-center justify-between gap-3 bg-white/45 backdrop-blur-md print:hidden">
          <div>
            <h2 className="text-base font-semibold font-display text-[#141D17]">
              Field Agronomy Dossier — {field.code}
            </h2>
            <p className="text-xs text-[#516056]">
              Print-ready season report generated {todayIso()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className={btnPrimaryCls}
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close report"
              className={btnSecondaryCls}
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 text-xs text-[#141D17]">
          {/* Header Block */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7ECE7] pb-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#516056]">
                {data.profile?.farmName || 'Fieldledger Farm'} · Plot Dossier
              </div>
              <h1 className="text-xl font-bold font-display text-[#141D17] mt-0.5">
                {field.name} ({field.code})
              </h1>
              <p className="text-xs text-[#516056] mt-1">
                {field.crop} {field.variety ? `· ${field.variety}` : ''} · {field.soilType} · {field.irrigationType}
              </p>
            </div>
            <div className="text-right space-y-1">
              <div className="font-mono text-sm font-semibold">
                {formatArea(field.acreage, areaUnit)}
              </div>
              <StatusText label={STAGE_LABELS[field.stage]} tone={field.stage === 'harvested' ? 'good' : 'water'} />
              <div className="text-[11px] text-[#516056] font-mono">
                Generated {todayIso()}
              </div>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-subtle rounded-xl p-3">
              <div className="text-[11px] text-[#516056]">NDVI / Moisture</div>
              <div className="text-base font-semibold font-mono mt-0.5">
                {field.ndvi.toFixed(2)} / {field.moisturePct}%
              </div>
            </div>
            <div className="glass-subtle rounded-xl p-3">
              <div className="text-[11px] text-[#516056]">Operations Spend</div>
              <div className="text-base font-semibold font-mono mt-0.5">
                {formatCurrency(summary.totalOpsCost, currency)}
              </div>
              <div className="text-[11px] text-[#516056] font-mono">
                {field.acreage > 0 ? `${formatCurrency(summary.totalOpsCost / field.acreage, currency)}/ac` : '—'}
              </div>
            </div>
            <div className="glass-subtle rounded-xl p-3">
              <div className="text-[11px] text-[#516056]">Harvested Yield</div>
              <div className="text-base font-semibold font-mono mt-0.5">
                {summary.totalHarvestKg.toLocaleString()} kg
              </div>
              <div className="text-[11px] text-[#516056] font-mono">
                {summary.yieldPerAcreKg > 0 ? `${Math.round(summary.yieldPerAcreKg).toLocaleString()} kg/ac` : 'Pending'}
              </div>
            </div>
            <div className={`border rounded-xl p-3 backdrop-blur-md ${summary.phi.locked ? 'bg-[#FFFBEB]/70 border-[#FEDF89]/80' : 'bg-[#1E5C3A]/10 border-[#1E5C3A]/20'}`}>
              <div className="text-[11px] text-[#516056]">PHI Harvest Safety</div>
              <div className={`text-sm font-semibold mt-0.5 ${summary.phi.locked ? 'text-[#B46912]' : 'text-[#1E5C3A]'}`}>
                {summary.phi.locked ? `Wait ${summary.phi.daysRemaining}d` : 'Clear to Harvest'}
              </div>
              <div className="text-[11px] text-[#516056] font-mono">
                {summary.phi.safeHarvestDate ? `Safe: ${summary.phi.safeHarvestDate}` : 'No active spray PHI'}
              </div>
            </div>
          </div>

          {/* Season Timeline & Rotation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-[#E7ECE7] rounded-lg p-3.5 space-y-1.5">
              <h3 className="font-semibold text-[#141D17]">Season Window</h3>
              <div className="flex justify-between">
                <span className="text-[#516056]">Planting Date</span>
                <span className="font-mono">{field.plantingDate || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#516056]">Expected Harvest</span>
                <span className="font-mono">{field.expectedHarvest || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#516056]">Countdown</span>
                <span className="font-mono">
                  {summary.daysToHarvest === null
                    ? '—'
                    : summary.daysToHarvest > 0
                      ? `${summary.daysToHarvest} days remaining`
                      : summary.daysToHarvest === 0
                        ? 'Due today'
                        : `${Math.abs(summary.daysToHarvest)} days past target`}
                </span>
              </div>
            </div>
            <div className="border border-[#E7ECE7] rounded-lg p-3.5 space-y-1">
              <h3 className="font-semibold text-[#141D17]">Rotation Recommendation</h3>
              <div className="text-[#516056]">Current family: <span className="text-[#141D17] font-medium">{summary.rotation.family}</span></div>
              <div className="text-[#1E5C3A] font-medium">Next crop: {summary.rotation.suggestion}</div>
              <div className="text-[#516056] leading-relaxed">{summary.rotation.rationale}</div>
            </div>
          </div>

          {/* Latest Soil Lab */}
          <div>
            <h3 className="font-semibold text-sm font-display text-[#141D17] mb-2">
              Latest Soil Test & Fertility Profile
            </h3>
            {summary.latestSoil ? (
              <div className="border border-[#E7ECE7] rounded-lg p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    Sampled {summary.latestSoil.sampleDate} · {summary.latestSoil.labName || 'Lab'} ({summary.latestSoil.depthCm} cm)
                  </span>
                  <StatusText
                    label={summary.latestSoil.status}
                    tone={summary.latestSoil.status === 'optimal' ? 'good' : summary.latestSoil.status === 'attention' ? 'warning' : 'alert'}
                  />
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono text-[11px]">
                  <div className="glass-subtle rounded-lg p-2">
                    <div className="text-[#516056]">pH</div>
                    <div className="font-semibold">{summary.latestSoil.ph.toFixed(1)} {summary.phStatus ? `(${summary.phStatus.label})` : ''}</div>
                  </div>
                  <div className="glass-subtle rounded-lg p-2">
                    <div className="text-[#516056]">OM %</div>
                    <div className="font-semibold">{summary.latestSoil.organicMatterPct.toFixed(1)}%</div>
                  </div>
                  <div className="glass-subtle rounded-lg p-2">
                    <div className="text-[#516056]">N (ppm)</div>
                    <div className="font-semibold">{summary.latestSoil.nitrogenPpm}</div>
                  </div>
                  <div className="glass-subtle rounded-lg p-2">
                    <div className="text-[#516056]">P (ppm)</div>
                    <div className="font-semibold">{summary.latestSoil.phosphorusPpm}</div>
                  </div>
                  <div className="glass-subtle rounded-lg p-2">
                    <div className="text-[#516056]">K (ppm)</div>
                    <div className="font-semibold">{summary.latestSoil.potassiumPpm}</div>
                  </div>
                  <div className="glass-subtle rounded-lg p-2">
                    <div className="text-[#516056]">CEC / EC</div>
                    <div className="font-semibold">{summary.latestSoil.cec} / {summary.latestSoil.ecDsM}</div>
                  </div>
                </div>
                {summary.latestSoil.recommendation ? (
                  <p className="text-[#516056]">
                    <strong className="text-[#141D17]">Recommendation:</strong> {summary.latestSoil.recommendation}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-[#516056] bg-white/40 rounded-xl p-3 border border-white/60">No lab soil test logged for this plot yet.</p>
            )}
          </div>

          {/* Field Operations Table */}
          <div>
            <h3 className="font-semibold text-sm font-display text-[#141D17] mb-2">
              Field Operations & Input Applications ({summary.activities.length})
            </h3>
            {summary.activities.length === 0 ? (
              <p className="text-[#516056] bg-white/40 rounded-xl p-3 border border-white/60">No operations logged for this field yet.</p>
            ) : (
              <table className="w-full text-[11px] border border-[#E7ECE7] rounded-lg overflow-hidden">
                <thead className="bg-white/45 text-[#516056]">
                  <tr>
                    <th className="py-2 px-3 text-left font-medium">Date</th>
                    <th className="py-2 px-3 text-left font-medium">Operation</th>
                    <th className="py-2 px-3 text-left font-medium">Product / Rate</th>
                    <th className="py-2 px-3 text-left font-medium">Operator</th>
                    <th className="py-2 px-3 text-right font-medium">Qty</th>
                    <th className="py-2 px-3 text-right font-medium">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {summary.activities.map((a) => (
                    <tr key={a.id}>
                      <td className="py-1.5 px-3 font-mono whitespace-nowrap">{a.date}</td>
                      <td className="py-1.5 px-3 font-medium whitespace-nowrap">{ACTIVITY_TYPE_META[a.activityType]?.label || a.activityType}</td>
                      <td className="py-1.5 px-3">{a.productName || '—'} {a.applicationRate ? `(${a.applicationRate})` : ''}</td>
                      <td className="py-1.5 px-3 text-[#516056] whitespace-nowrap">{a.operator || '—'}</td>
                      <td className="py-1.5 px-3 text-right font-mono whitespace-nowrap">{a.quantityUsed} {a.unit}</td>
                      <td className="py-1.5 px-3 text-right font-mono whitespace-nowrap">{formatCurrency(a.totalCost, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Scouting & Harvest side by side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-semibold text-sm font-display text-[#141D17] mb-2">
                Scouting & IPM History ({summary.scouting.length})
              </h3>
              {summary.scouting.length === 0 ? (
                <p className="text-[#516056] bg-white/40 rounded-xl p-3 border border-white/60">No scouting observations recorded.</p>
              ) : (
                <div className="border border-[#E7ECE7] rounded-lg divide-y divide-[#E7ECE7]">
                  {summary.scouting.map((s) => (
                    <div key={s.id} className="p-2.5 flex justify-between gap-2">
                      <div>
                        <div className="font-medium">{s.issue}</div>
                        <div className="text-[11px] text-[#516056]">{s.date} · {s.treatment || 'Monitoring'}</div>
                      </div>
                      <StatusText label={s.status} tone={s.status === 'resolved' ? 'good' : 'warning'} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-semibold text-sm font-display text-[#141D17] mb-2">
                Harvest Records ({summary.harvests.length})
              </h3>
              {summary.harvests.length === 0 ? (
                <p className="text-[#516056] bg-white/40 rounded-xl p-3 border border-white/60">No harvests logged for this plot yet.</p>
              ) : (
                <div className="border border-[#E7ECE7] rounded-lg divide-y divide-[#E7ECE7]">
                  {summary.harvests.map((h) => (
                    <div key={h.id} className="p-2.5 flex justify-between gap-2">
                      <div>
                        <div className="font-mono font-medium">{h.lotCode}</div>
                        <div className="text-[11px] text-[#516056]">{h.date} · {h.storageLocation || 'Storage'} · {h.grade}</div>
                      </div>
                      <div className="font-mono font-semibold">{h.weightKg.toLocaleString()} kg</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {field.notes ? (
            <div className="glass-subtle rounded-xl p-3">
              <div className="font-semibold text-[#141D17] mb-1">Agronomist Notes</div>
              <p className="text-[#516056] leading-relaxed">{field.notes}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
