import React, { useMemo } from 'react';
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
  BookOpen,
  CheckCircle2,
  Database,
  Layers,
  ShieldAlert,
  Sprout,
} from 'lucide-react';
import {
  ACTIVITY_TYPE_META,
  STAGE_LABELS,
  classifySoilPh,
  daysUntilDate,
  getFieldPhiStatus,
  soilFamilyLabel,
  suggestNextRotation,
} from '../../lib/cropMeta';
import { Panel, StatusText, btnPrimaryCls } from '../ui/Primitives';
import {
  formatArea,
  formatCurrency,
  type AreaUnit,
  type CurrencyCode,
  type FarmDataBundle,
} from '../../types/farm';

export function CropsAnalyticsTab({ data }: { data: FarmDataBundle }) {
  const areaUnit: AreaUnit = data.profile?.areaUnit || 'acres';
  const currency: CurrencyCode = data.profile?.currency || 'USD';

  const fieldHealthData = useMemo(
    () =>
      data.fields.map((f) => ({
        name: f.code,
        ndviPct: Math.round(f.ndvi * 100),
        moisturePct: Math.round(f.moisturePct),
      })),
    [data.fields]
  );

  const cropAreaData = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of data.fields) {
      map.set(f.crop, (map.get(f.crop) || 0) + f.acreage);
    }
    return Array.from(map.entries())
      .map(([crop, acres]) => ({
        crop: crop.length > 16 ? `${crop.slice(0, 15)}…` : crop,
        value: areaUnit === 'hectares' ? Number((acres * 0.404686).toFixed(1)) : Number(acres.toFixed(1)),
      }))
      .sort((a, b) => b.value - a.value);
  }, [data.fields, areaUnit]);

  const spendByActivityData = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of data.cropActivities) {
      const label = ACTIVITY_TYPE_META[a.activityType]?.label || a.activityType;
      map.set(label, (map.get(label) || 0) + a.totalCost);
    }
    return Array.from(map.entries())
      .map(([type, cost]) => ({ type, cost: Math.round(cost) }))
      .sort((a, b) => b.cost - a.cost);
  }, [data.cropActivities]);

  const fieldUnitEconomics = useMemo(() => {
    return data.fields.map((f) => {
      const acts = data.cropActivities.filter((a) => a.fieldId === f.id);
      const opsCost = acts.reduce((s, a) => s + a.totalCost, 0);
      const harvestKg = data.harvestRecords
        .filter((h) => h.fieldId === f.id)
        .reduce((s, h) => s + h.weightKg, 0);
      const openIssues = data.scoutingLogs.filter(
        (s) => s.fieldId === f.id && s.status !== 'resolved'
      ).length;
      const latestSoil = data.soilTests
        .filter((t) => t.fieldId === f.id)
        .sort((a, b) => b.sampleDate.localeCompare(a.sampleDate))[0];
      const phi = getFieldPhiStatus(acts);
      const rotation = suggestNextRotation(f.crop);
      const dth = f.expectedHarvest ? daysUntilDate(f.expectedHarvest) : null;
      return {
        field: f,
        opsCost,
        costPerAcre: f.acreage > 0 ? opsCost / f.acreage : 0,
        harvestKg,
        yieldPerAcre: f.acreage > 0 ? harvestKg / f.acreage : 0,
        openIssues,
        latestSoil,
        phi,
        rotation,
        dth,
      };
    });
  }, [data]);

  const syncedCropSpend = useMemo(
    () =>
      data.inventoryMovements
        .filter((m) => m.sourceModule === 'crops' && m.movementType === 'deduction')
        .reduce((s, m) => s + m.totalCost, 0),
    [data.inventoryMovements]
  );

  const totalOpsSpend = useMemo(
    () => data.cropActivities.reduce((s, a) => s + a.totalCost, 0),
    [data.cropActivities]
  );

  return (
    <div className="space-y-6">
      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel className="p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Canopy Vigor (NDVI %) vs Soil Moisture (%)
            </h3>
            <p className="text-xs text-[#516056]">
              Compare plot health and moisture side-by-side to prioritize irrigation and scouting.
            </p>
          </div>
          {fieldHealthData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-[#7A887E]">
              Add field plots to visualize NDVI and soil moisture.
            </div>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fieldHealthData} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#516056' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#516056' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DCE3DC',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="ndviPct" name="NDVI (%)" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="moisturePct" name="Moisture (%)" fill="#1D5B79" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel className="p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Crop Area Allocation ({areaUnit === 'hectares' ? 'ha' : 'ac'})
            </h3>
            <p className="text-xs text-[#516056]">
              Total planted footprint grouped by active crop type across all plots.
            </p>
          </div>
          {cropAreaData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-[#7A887E]">
              Add field plots to view crop allocation.
            </div>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cropAreaData} margin={{ top: 4, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                  <XAxis dataKey="crop" tick={{ fontSize: 11, fill: '#516056' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#516056' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DCE3DC',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="value" name={areaUnit === 'hectares' ? 'Hectares' : 'Acres'} fill="#3A824D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      {/* Cost breakdown + summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel className="lg:col-span-8 p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Input & Operation Cost by Activity ({currency})
            </h3>
            <p className="text-xs text-[#516056]">
              Aggregated cost of logged field passes (planting, fertilization, spraying, tillage, irrigation).
            </p>
          </div>
          {spendByActivityData.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-[#7A887E]">
              Log field operations to track cost breakdown by activity.
            </div>
          ) : (
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={spendByActivityData} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                  <XAxis dataKey="type" tick={{ fontSize: 10, fill: '#516056' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#516056' }} />
                  <Tooltip
                    formatter={(v) => formatCurrency(Number(v || 0), currency)}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DCE3DC',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="cost" name="Spend" fill="#B46912" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-4 p-5 space-y-4">
          <h3 className="text-sm font-semibold font-display text-[#141D17]">
            Field Cost Summary
          </h3>
          <dl className="divide-y divide-[#E7ECE7] text-xs">
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#516056]">Total Logged Ops Spend</dt>
              <dd className="font-mono font-semibold text-[#141D17]">
                {formatCurrency(totalOpsSpend, currency)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#516056]">Auto-Synced Stock Deductions</dt>
              <dd className="font-mono font-semibold text-[#1E5C3A]">
                {formatCurrency(syncedCropSpend, currency)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#516056]">Avg Ops Cost / Acre</dt>
              <dd className="font-mono text-[#141D17]">
                {(() => {
                  const totalAc = data.fields.reduce((s, f) => s + f.acreage, 0);
                  return totalAc > 0 ? formatCurrency(totalOpsSpend / totalAc, currency) : '—';
                })()}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#516056]">Active PHI Locks</dt>
              <dd className="font-mono font-medium text-[#B46912]">
                {fieldUnitEconomics.filter((x) => x.phi.locked).length} plots
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-[#516056]">Plots Tested (Soil Lab)</dt>
              <dd className="font-mono text-[#141D17]">
                {fieldUnitEconomics.filter((x) => x.latestSoil).length} / {data.fields.length}
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      {/* Crop Rotation & Field Performance Matrix */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E7ECE7]">
          <h3 className="text-sm font-semibold font-display text-[#141D17]">
            Field Performance & Next-Season Rotation Matrix
          </h3>
          <p className="text-xs text-[#516056]">
            Combines soil status, PHI harvest safety, ops cost per acre, harvest yields, and recommended crop rotation family.
          </p>
        </div>
        {fieldUnitEconomics.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#7A887E]">
            No fields mapped yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Plot</th>
                  <th className="py-2.5 px-4 font-medium">Current Crop & Stage</th>
                  <th className="py-2.5 px-4 font-medium">Soil Profile</th>
                  <th className="py-2.5 px-4 font-medium">PHI Safety</th>
                  <th className="py-2.5 px-4 font-medium text-right">Ops / Acre</th>
                  <th className="py-2.5 px-4 font-medium text-right">Harvest Yield</th>
                  <th className="py-2.5 px-4 font-medium">Recommended Next Crop</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7ECE7]">
                {fieldUnitEconomics.map((row) => {
                  const phTone = row.latestSoil ? classifySoilPh(row.latestSoil.ph) : null;
                  return (
                    <tr key={row.field.id} className="hover:bg-[#F6F8F6]">
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-[#141D17]">{row.field.name}</div>
                        <div className="text-[11px] font-mono text-[#516056]">
                          {row.field.code} · {formatArea(row.field.acreage, areaUnit)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="text-[#141D17] font-medium">{row.field.crop}</div>
                        <div className="text-[11px] text-[#516056]">
                          {STAGE_LABELS[row.field.stage]}
                          {row.dth !== null ? ` · ${row.dth >= 0 ? `${row.dth}d left` : `${Math.abs(row.dth)}d past`}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="text-[#141D17]">{row.field.soilType}</div>
                        <div className="text-[11px] text-[#516056]">
                          {row.latestSoil
                            ? `pH ${row.latestSoil.ph.toFixed(1)} (${phTone?.label})`
                            : soilFamilyLabel(row.field.soilType)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {row.phi.locked ? (
                          <StatusText label={`Wait ${row.phi.daysRemaining}d`} tone="warning" />
                        ) : (
                          <StatusText label="Clear" tone="good" />
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatCurrency(row.costPerAcre, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div>{row.harvestKg > 0 ? `${row.harvestKg.toLocaleString()} kg` : '—'}</div>
                        {row.yieldPerAcre > 0 ? (
                          <div className="text-[11px] text-[#516056]">
                            {Math.round(row.yieldPerAcre).toLocaleString()} kg/ac
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#1E5C3A]">{row.rotation.suggestion}</div>
                        <div className="text-[11px] text-[#516056]">{row.rotation.rationale}</div>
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
  );
}

export function CropsGuideTab({
  onLoadSampleCrops,
  seeding,
  canCreate,
}: {
  onLoadSampleCrops: () => Promise<void>;
  seeding: boolean;
  canCreate: boolean;
}) {
  return (
    <div className="space-y-6">
      <Panel className="p-6 flex flex-wrap items-start justify-between gap-4 bg-[#EEF5F0] border-[#CDE0D3]">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5C3A]">
            <BookOpen className="w-4 h-4" />
            Crop & Field Management — Commercial Operating Manual
          </div>
          <h3 className="text-base font-semibold font-display text-[#141D17]">
            End-to-End Agronomy, Stock Sync, Soil Fertility & Compliance Workflow
          </h3>
          <p className="text-xs text-[#516056] leading-relaxed">
            Follow this workflow to manage every plot from pre-season soil testing and planting through pest scouting, automatic input deduction, PHI-safe harvest, traceability lot creation, and crop rotation planning.
          </p>
        </div>
        {canCreate ? (
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onLoadSampleCrops()}
            className={btnPrimaryCls}
          >
            <Database className="w-3.5 h-3.5" />
            {seeding ? 'Loading...' : 'Load sample crop data'}
          </button>
        ) : null}
      </Panel>

      {/* Step-by-step lifecycle */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            step: '1',
            title: 'Map Fields & Assign Crops',
            body: 'Open Fields & GIS to register each plot with code, acreage/hectares, soil type, irrigation system, variety, planting date, and expected harvest. Use the NDVI and Moisture map layers to spot stressed blocks early, and advance growth stages in one click.',
          },
          {
            step: '2',
            title: 'Log Lab Soil Tests',
            body: 'Record laboratory results (pH, Organic Matter %, N, P, K, CEC, EC) under Soil Tests. The module classifies pH bands and highlights deficient plots so lime, compost, or split-nitrogen passes can be scheduled accurately.',
          },
          {
            step: '3',
            title: 'Execute Operations & Sync Stock',
            body: 'Log tillage, planting, fertilization, irrigation, spraying, and weeding under Operations & Inputs. Selecting an Inventory SKU deducts exact stock atomically into the Resource & Inventory ledger and reverses automatically if edited or deleted.',
          },
          {
            step: '4',
            title: 'Scout Pests & Manage IPM',
            body: 'Capture pest, disease, or weed observations in Scouting & IPM with severity ratings. Link bio-fungicides or pesticides directly to inventory to keep stock accurate, record efficacy %, and close resolved issues.',
          },
          {
            step: '5',
            title: 'Enforce PHI Safety & Harvest',
            body: 'Every spray operation with a Pre-Harvest Interval (PHI days) calculates a safe-harvest date. Logging a harvest checks for active PHI locks, records weight/grade/silo, and supports one-click handoff to a Traceability QR Lot.',
          },
          {
            step: '6',
            title: 'Review Analytics & Plan Rotation',
            body: 'Use Analytics & Rotation to compare canopy vigor vs moisture, track cost per acre across activities, print full Field Agronomy Dossiers, and plan next-season rotations to protect soil nitrogen and break pest cycles.',
          },
        ].map((item) => (
          <Panel key={item.step} className="p-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#EEF5F0] text-[#1E5C3A] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                {item.step}
              </span>
              <h4 className="text-sm font-semibold text-[#141D17]">{item.title}</h4>
            </div>
            <p className="text-xs text-[#516056] leading-relaxed">{item.body}</p>
          </Panel>
        ))}
      </div>

      {/* Reference thresholds */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center gap-2">
          <Sprout className="w-4 h-4 text-[#1E5C3A]" />
          <h3 className="text-sm font-semibold font-display text-[#141D17]">
            Agronomy Thresholds & Interpretation Reference
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Indicator</th>
                <th className="py-2.5 px-4 font-medium">Optimal Band</th>
                <th className="py-2.5 px-4 font-medium">Watch / Attention</th>
                <th className="py-2.5 px-4 font-medium">Action Trigger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7ECE7]">
              <tr>
                <td className="py-2.5 px-4 font-medium text-[#141D17]">NDVI Canopy Index</td>
                <td className="py-2.5 px-4 font-mono text-[#1E5C3A]">0.70 – 0.90</td>
                <td className="py-2.5 px-4 font-mono text-[#B46912]">0.45 – 0.69</td>
                <td className="py-2.5 px-4 text-[#516056]">&lt; 0.45: Inspect immediately for drought, root stress, or blight.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-[#141D17]">Soil Moisture (%)</td>
                <td className="py-2.5 px-4 font-mono text-[#1E5C3A]">48% – 65%</td>
                <td className="py-2.5 px-4 font-mono text-[#B46912]">36% – 47%</td>
                <td className="py-2.5 px-4 text-[#516056]">&lt; 36%: Trigger irrigation pass before flowering/ear-fill stress.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-[#141D17]">Soil pH</td>
                <td className="py-2.5 px-4 font-mono text-[#1E5C3A]">6.0 – 7.2</td>
                <td className="py-2.5 px-4 font-mono text-[#B46912]">5.5–5.9 or 7.3–7.8</td>
                <td className="py-2.5 px-4 text-[#516056]">&lt; 5.5: Apply agricultural/dolomitic lime; &gt; 7.8: apply elemental sulfur.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-[#141D17]">Organic Matter (OM%)</td>
                <td className="py-2.5 px-4 font-mono text-[#1E5C3A]">3.0% – 6.0%</td>
                <td className="py-2.5 px-4 font-mono text-[#B46912]">2.0% – 2.9%</td>
                <td className="py-2.5 px-4 text-[#516056]">&lt; 2.0%: Add compost, cover crops, or reduced tillage residue.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-[#141D17]">Available N / P / K</td>
                <td className="py-2.5 px-4 font-mono text-[#1E5C3A]">N&ge;30 · P&ge;25 · K&ge;150 ppm</td>
                <td className="py-2.5 px-4 font-mono text-[#B46912]">Moderate drop</td>
                <td className="py-2.5 px-4 text-[#516056]">Split-apply deficit nutrients to reduce leaching and cost.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-medium text-[#141D17]">Salinity (EC dS/m)</td>
                <td className="py-2.5 px-4 font-mono text-[#1E5C3A]">&lt; 1.0 dS/m</td>
                <td className="py-2.5 px-4 font-mono text-[#B46912]">1.0 – 2.0 dS/m</td>
                <td className="py-2.5 px-4 text-[#516056]">&gt; 2.0 dS/m: Check drainage and flush root zone with clean water.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Cross-module & compliance notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel className="p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold font-display text-[#141D17]">
            <Layers className="w-4 h-4 text-[#1D5B79]" />
            Automatic Cross-Module Integrations
          </div>
          <ul className="space-y-2 text-xs text-[#516056]">
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E5C3A] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Inventory & Stock Sync:</strong> Linking an SKU in Field Operations or Scouting deducts stock immediately, logs a movement entry tagged <code className="font-mono">crops</code>, alerts below reorder points, and restores stock on edit/delete.</span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E5C3A] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Traceability & QR Lots:</strong> Harvest records can be promoted directly to Traceability Lots with one click, preserving source plot, lot code, grade, weight, and crop history.</span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E5C3A] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Financials & Overview:</strong> Acreage, NDVI, open scouting alerts, synced input spend, and harvest tons flow automatically into Unit Economics and the Operations Overview.</span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E5C3A] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Labor & Fleet:</strong> Operation modals pull active operators from your HR Worker Directory and implements from Machinery Assets.</span>
            </li>
          </ul>
        </Panel>

        <Panel className="p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold font-display text-[#141D17]">
            <ShieldAlert className="w-4 h-4 text-[#B46912]" />
            Safety, PHI/REI Compliance & Access Control
          </div>
          <ul className="space-y-2 text-xs text-[#516056]">
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#B46912] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Pre-Harvest Interval (PHI):</strong> Always record label PHI days on pesticide/fungicide passes. The Field Inspector, Harvest Modal, and printable Field Dossier flag active withdrawal windows automatically.</span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#B46912] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Re-Entry Interval (REI):</strong> Record REI hours for worker safety scheduling during spraying and crop care passes.</span>
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#B46912] shrink-0 mt-0.5" />
              <span><strong className="text-[#141D17]">Terminal Locks & Audit Log:</strong> Resolved scouting logs stay locked for audit integrity. All field creates, edits, deletes, and stock syncs are recorded in the immutable System Audit Log under Settings.</span>
            </li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
