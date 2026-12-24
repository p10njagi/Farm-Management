import React, { useState } from 'react';
import { Plus, QrCode } from 'lucide-react';
import { QrCodeModal } from '../QrCodeModal';
import {
  DeleteButton,
  EmptyState,
  FieldLabel,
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
  makeId,
  safeDate,
  todayIso,
  type ComplianceStandard,
  type ComplianceStatus,
  type FarmDataBundle,
  type TraceabilityLot,
  type TraceGrade,
  type TraceStatus,
} from '../../types/farm';

type CompTab = 'lots' | 'audits';

interface Props {
  data: FarmDataBundle;
  createItem: (
    col: 'traceabilityLots' | 'complianceLogs',
    id: string,
    payload: never
  ) => Promise<boolean | undefined>;
  updateItem: (
    col: 'traceabilityLots' | 'complianceLogs',
    id: string,
    patch: never
  ) => Promise<boolean | undefined>;
  deleteItem: (
    col: 'traceabilityLots' | 'complianceLogs',
    id: string
  ) => Promise<boolean | undefined>;
}

export function ComplianceModule({ data, createItem, updateItem, deleteItem }: Props) {
  const [tab, setTab] = useState<CompTab>('lots');
  const [qrLot, setQrLot] = useState<TraceabilityLot | null>(null);

  // Lot modal
  const [lotOpen, setLotOpen] = useState(false);
  const [lCode, setLCode] = useState('');
  const [lCrop, setLCrop] = useState('');
  const [lField, setLField] = useState('');
  const [lDate, setLDate] = useState(todayIso());
  const [lWeight, setLWeight] = useState('');
  const [lGrade, setLGrade] = useState<TraceGrade>('Organic');
  const [lTreat, setLTreat] = useState('');
  const [lBuyer, setLBuyer] = useState('');

  // Compliance modal
  const [cmpOpen, setCmpOpen] = useState(false);
  const [cStd, setCStd] = useState<ComplianceStandard>('GlobalG.A.P.');
  const [cReq, setCReq] = useState('');
  const [cCat, setCCat] = useState('Food Safety');
  const [cDue, setCDue] = useState('');
  const [cAuditor, setCAuditor] = useState('');
  const [cNote, setCNote] = useState('');

  const saveLot = async (e: React.FormEvent) => {
    e.preventDefault();
    await createItem(
      'traceabilityLots',
      makeId('lot'),
      {
        lotCode: clampStr(lCode, 48),
        crop: clampStr(lCrop, 80),
        fieldName: clampStr(lField, 80),
        harvestDate: safeDate(lDate),
        weightKg: clampNum(Number(lWeight), 0, 10000000),
        grade: lGrade,
        treatmentSummary: clampStr(lTreat, 240),
        buyer: clampStr(lBuyer, 100),
        status: 'packed' as TraceStatus,
      } as never
    );
    setLotOpen(false);
    setLCode('');
    setLCrop('');
  };

  const saveCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    await createItem(
      'complianceLogs',
      makeId('cmp'),
      {
        standard: cStd,
        requirement: clampStr(cReq, 160),
        category: clampStr(cCat, 60),
        dueDate: safeDate(cDue),
        auditor: clampStr(cAuditor, 80),
        status: 'pending' as ComplianceStatus,
        evidenceNote: clampStr(cNote, 300),
      } as never
    );
    setCmpOpen(false);
    setCReq('');
    setCNote('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabBar
          tabs={[
            { id: 'lots', label: 'QR Traceability Lots', count: data.traceabilityLots.length },
            { id: 'audits', label: 'Certification Audits', count: data.complianceLogs.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'lots' ? (
          <button
            type="button"
            onClick={() => {
              setLCode(`LOT-${todayIso().replace(/-/g, '').slice(2)}-01`);
              setLField(data.fields[0]?.name || '');
              setLCrop(data.fields[0]?.crop || '');
              setLotOpen(true);
            }}
            className={btnPrimaryCls}
          >
            <Plus className="w-3.5 h-3.5" />
            Create QR lot
          </button>
        ) : (
          <button type="button" onClick={() => setCmpOpen(true)} className={btnPrimaryCls}>
            <Plus className="w-3.5 h-3.5" />
            Add audit item
          </button>
        )}
      </div>

      {tab === 'lots' ? (
        data.traceabilityLots.length === 0 ? (
          <EmptyState
            title="No traceability lots created"
            description="Assign lot codes and scannable QR codes linking produce shipments back to the exact origin field."
            actionLabel="Create QR lot"
            onAction={() => setLotOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.traceabilityLots.map((lot) => (
              <Panel key={lot.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1E5C3A]">
                      {lot.lotCode}
                    </span>
                    <StatusText
                      label={lot.status}
                      tone={lot.status === 'shipped' ? 'good' : lot.status === 'verified' ? 'water' : 'neutral'}
                    />
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold font-display text-[#141D17]">
                    {lot.crop}
                  </h3>
                  <div className="mt-0.5 text-xs text-[#516056]">
                    {lot.fieldName} · {lot.harvestDate}
                  </div>

                  <dl className="mt-4 pt-3 border-t border-[#E7ECE7] space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-[#516056]">Batch Weight</dt>
                      <dd className="font-mono tabular-nums text-[#141D17]">
                        {lot.weightKg.toLocaleString()} kg · {lot.grade}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#516056]">Buyer</dt>
                      <dd className="text-[#141D17] truncate ml-2">{lot.buyer || '—'}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-xs text-[#516056] line-clamp-2 leading-relaxed">
                    {lot.treatmentSummary || 'No chemical treatments recorded.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E7ECE7] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setQrLot(lot)}
                    className={btnSecondaryCls}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    View QR label
                  </button>
                  <div className="flex items-center gap-2">
                    {lot.status !== 'shipped' ? (
                      <button
                        type="button"
                        onClick={() =>
                          void updateItem(
                            'traceabilityLots',
                            lot.id,
                            {
                              status: lot.status === 'packed' ? 'verified' : 'shipped',
                            } as never
                          )
                        }
                        className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {lot.status === 'packed' ? 'Verify' : 'Ship'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#7A887E]">Dispatched</span>
                    )}
                    <DeleteButton onClick={() => void deleteItem('traceabilityLots', lot.id)} />
                  </div>
                </div>
              </Panel>
            ))}
          </div>
        )
      ) : (
        <Panel className="overflow-hidden">
          {data.complianceLogs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No compliance items tracked"
                description="Track regulatory requirements for GlobalG.A.P., Organic, Fair Trade, and ESG water reporting."
                actionLabel="Add audit item"
                onAction={() => setCmpOpen(true)}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Standard</th>
                    <th className="py-2.5 px-4 font-medium">Requirement</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">Auditor</th>
                    <th className="py-2.5 px-4 font-medium">Due Date</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {data.complianceLogs.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F6F8F6]">
                      <td className="py-2.5 px-4 font-semibold text-[#141D17] whitespace-nowrap">
                        {c.standard}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-[#141D17] font-medium">{c.requirement}</div>
                        <div className="text-[11px] text-[#516056]">{c.evidenceNote || '—'}</div>
                      </td>
                      <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{c.category}</td>
                      <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{c.auditor || '—'}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{c.dueDate || '—'}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText
                          label={c.status}
                          tone={c.status === 'certified' ? 'good' : c.status === 'in_review' ? 'water' : 'warning'}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {c.status !== 'certified' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void updateItem(
                                  'complianceLogs',
                                  c.id,
                                  {
                                    status: c.status === 'pending' ? 'in_review' : 'certified',
                                  } as never
                                )
                              }
                              className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                            >
                              {c.status === 'pending' ? 'Submit' : 'Certify'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#7A887E]">Audit locked</span>
                          )}
                          <DeleteButton onClick={() => void deleteItem('complianceLogs', c.id)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      <QrCodeModal
        lot={qrLot}
        farmName={data.profile?.farmName || 'Fieldledger Farm'}
        onClose={() => setQrLot(null)}
      />

      {/* Lot Modal */}
      <Modal open={lotOpen} title="Create Traceability Lot" onClose={() => setLotOpen(false)}>
        <form onSubmit={saveLot} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Lot Code">
              <input required maxLength={48} value={lCode} onChange={(e) => setLCode(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Harvest Date">
              <input required type="date" value={lDate} onChange={(e) => setLDate(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Crop / Produce">
              <input required maxLength={80} value={lCrop} onChange={(e) => setLCrop(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Origin Field">
              <input required maxLength={80} value={lField} onChange={(e) => setLField(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Weight (kg)">
              <input required type="number" min="0" value={lWeight} onChange={(e) => setLWeight(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Grade">
              <select value={lGrade} onChange={(e) => setLGrade(e.target.value as TraceGrade)} className={inputCls}>
                <option value="Organic">Organic</option>
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
                <option value="Fair Trade">Fair Trade</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Buyer">
              <input maxLength={100} value={lBuyer} onChange={(e) => setLBuyer(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Treatment & PHI Clearance Summary">
            <textarea rows={2} maxLength={240} value={lTreat} onChange={(e) => setLTreat(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLotOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>Create lot</button>
          </div>
        </form>
      </Modal>

      {/* Compliance Modal */}
      <Modal open={cmpOpen} title="Add Certification Requirement" onClose={() => setCmpOpen(false)}>
        <form onSubmit={saveCompliance} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Standard">
              <select value={cStd} onChange={(e) => setCStd(e.target.value as ComplianceStandard)} className={inputCls}>
                <option value="GlobalG.A.P.">GlobalG.A.P.</option>
                <option value="Organic">Organic</option>
                <option value="Fair Trade">Fair Trade</option>
                <option value="ESG Water">ESG Water</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Category">
              <input maxLength={60} value={cCat} onChange={(e) => setCCat(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Audit Requirement">
            <input required maxLength={160} value={cReq} onChange={(e) => setCReq(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Certifying Body / Auditor">
              <input maxLength={80} value={cAuditor} onChange={(e) => setCAuditor(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Target Due Date">
              <input type="date" value={cDue} onChange={(e) => setCDue(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Evidence Notes">
            <textarea rows={2} maxLength={300} value={cNote} onChange={(e) => setCNote(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCmpOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>Save audit item</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
