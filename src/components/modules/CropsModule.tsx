import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileText,
  FlaskConical,
  Plus,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import { FieldGisMap } from '../FieldGisMap';
import { FieldReportModal } from '../FieldReportModal';
import { CropsAnalyticsTab, CropsGuideTab } from './CropsAnalyticsAndGuide';
import { useAccess } from '../../context/AccessContext';
import { exportToCsv } from '../../lib/csv';
import {
  ACTIVITY_TYPE_META,
  ACTIVITY_TYPE_ORDER,
  FIELD_STAGES,
  STAGE_LABELS,
  STAGE_PROGRESS,
  addDaysIso,
  classifySoilPh,
  daysUntilDate,
  getFieldPhiStatus,
  nextFieldStage,
  suggestNextRotation,
} from '../../lib/cropMeta';
import { getPrimaryLinkedStock, roundMoney, roundQty, type StockSyncLink } from '../../lib/stockSync';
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
  formatArea,
  formatCurrency,
  makeId,
  safeDate,
  todayIso,
  type CropActivity,
  type CropActivityStatus,
  type CropActivityType,
  type CurrencyCode,
  type FarmDataBundle,
  type FieldPlot,
  type FieldStage,
  type HarvestGrade,
  type HarvestRecord,
  type ScoutingLog,
  type ScoutingSeverity,
  type ScoutingStatus,
  type SoilTest,
  type SoilTestStatus,
  type TraceGrade,
} from '../../types/farm';

type CropsTab =
  | 'fields'
  | 'activities'
  | 'scouting'
  | 'soil'
  | 'harvest'
  | 'analytics'
  | 'guide';

type CropCol =
  | 'fields'
  | 'scoutingLogs'
  | 'harvestRecords'
  | 'cropActivities'
  | 'soilTests'
  | 'traceabilityLots';

interface CropsProps {
  data: FarmDataBundle;
  seeding: boolean;
  onLoadSampleCrops: () => Promise<void>;
  createItem: (col: CropCol, id: string, payload: never) => Promise<boolean | undefined>;
  updateItem: (col: CropCol, id: string, patch: never) => Promise<boolean | undefined>;
  deleteItem: (col: CropCol, id: string) => Promise<boolean | undefined>;
  createWithInventorySync: (
    col: 'scoutingLogs' | 'cropActivities',
    id: string,
    payload: never,
    stockLink?: StockSyncLink | null
  ) => Promise<boolean | undefined>;
  updateWithInventorySync: (
    col: 'scoutingLogs' | 'cropActivities',
    id: string,
    patch: never,
    stockLink?: StockSyncLink | null
  ) => Promise<boolean | undefined>;
  deleteWithInventoryReversal: (
    col: 'scoutingLogs' | 'cropActivities',
    id: string
  ) => Promise<boolean | undefined>;
}

const DEFAULT_POLYGONS = [
  '40,36 300,28 318,170 52,182',
  '316,28 560,40 546,184 334,172',
  '576,42 758,56 742,216 562,190',
  '54,198 320,186 336,392 48,376',
  '338,188 548,200 562,388 352,394',
  '568,208 746,232 720,388 578,382',
];

export function CropsModule({
  data,
  seeding,
  onLoadSampleCrops,
  createItem,
  updateItem,
  deleteItem,
  createWithInventorySync,
  updateWithInventorySync,
  deleteWithInventoryReversal,
}: CropsProps) {
  const { permissions } = useAccess();
  const canCreate = permissions.canCreate('crops');
  const canEdit = permissions.canEdit('crops');
  const canCreateCompliance = permissions.canCreate('compliance');
  const areaUnit = data.profile?.areaUnit || 'acres';
  const currency: CurrencyCode = data.profile?.currency || 'USD';

  const [tab, setTab] = useState<CropsTab>('fields');
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [reportFieldId, setReportFieldId] = useState<string | null>(null);

  const selectedField = useMemo(
    () => data.fields.find((f) => f.id === selectedFieldId) ?? null,
    [data.fields, selectedFieldId]
  );
  const reportField = useMemo(
    () => data.fields.find((f) => f.id === reportFieldId) ?? null,
    [data.fields, reportFieldId]
  );
  const setSelectedField = (f: FieldPlot | null) => setSelectedFieldId(f?.id ?? null);

  // Filters
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | FieldStage>('all');
  const [actFieldFilter, setActFieldFilter] = useState('all');
  const [actTypeFilter, setActTypeFilter] = useState<'all' | CropActivityType>('all');
  const [scoutStatusFilter, setScoutStatusFilter] = useState<'all' | ScoutingStatus>('all');
  const [scoutSeverityFilter, setScoutSeverityFilter] = useState<'all' | ScoutingSeverity>('all');

  // Field modal
  const [fieldModalOpen, setFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<FieldPlot | null>(null);
  const [fName, setFName] = useState('');
  const [fCode, setFCode] = useState('');
  const [fAcreage, setFAcreage] = useState('45');
  const [fSoil, setFSoil] = useState('Silt Loam');
  const [fCrop, setFCrop] = useState('');
  const [fVariety, setFVariety] = useState('');
  const [fStage, setFStage] = useState<FieldStage>('vegetative');
  const [fPlantDate, setFPlantDate] = useState(todayIso());
  const [fHarvestDate, setFHarvestDate] = useState('');
  const [fNdvi, setFNdvi] = useState('0.74');
  const [fMoisture, setFMoisture] = useState('52');
  const [fIrrigation, setFIrrigation] = useState('Center Pivot');
  const [fNotes, setFNotes] = useState('');

  // Field Operation modal
  const [actModalOpen, setActModalOpen] = useState(false);
  const [editingAct, setEditingAct] = useState<CropActivity | null>(null);
  const [aFieldId, setAFieldId] = useState('');
  const [aDate, setADate] = useState(todayIso());
  const [aType, setAType] = useState<CropActivityType>('fertilization');
  const [aProduct, setAProduct] = useState('');
  const [aRate, setARate] = useState('');
  const [aArea, setAArea] = useState('');
  const [aQty, setAQty] = useState('');
  const [aUnit, setAUnit] = useState('kg');
  const [aUnitCost, setAUnitCost] = useState('0');
  const [aOperator, setAOperator] = useState('');
  const [aMachinery, setAMachinery] = useState('');
  const [aPhi, setAPhi] = useState('0');
  const [aRei, setARei] = useState('0');
  const [aStatus, setAStatus] = useState<CropActivityStatus>('completed');
  const [aNotes, setANotes] = useState('');
  const [aInvItemId, setAInvItemId] = useState('');

  // Scouting modal
  const [scoutOpen, setScoutOpen] = useState(false);
  const [editingScout, setEditingScout] = useState<ScoutingLog | null>(null);
  const [sFieldId, setSFieldId] = useState('');
  const [sDate, setSDate] = useState(todayIso());
  const [sIssue, setSIssue] = useState('');
  const [sSeverity, setSSeverity] = useState<ScoutingSeverity>('low');
  const [sTreatment, setSTreatment] = useState('');
  const [sEfficacy, setSEfficacy] = useState('0');
  const [sStatus, setSStatus] = useState<ScoutingStatus>('monitoring');
  const [sInvItemId, setSInvItemId] = useState('');
  const [sInvQty, setSInvQty] = useState('');

  // Soil Test modal
  const [soilOpen, setSoilOpen] = useState(false);
  const [editingSoil, setEditingSoil] = useState<SoilTest | null>(null);
  const [tFieldId, setTFieldId] = useState('');
  const [tDate, setTDate] = useState(todayIso());
  const [tLab, setTLab] = useState('');
  const [tDepth, setTDepth] = useState('20');
  const [tPh, setTPh] = useState('6.5');
  const [tOm, setTOm] = useState('3.2');
  const [tN, setTN] = useState('35');
  const [tP, setTP] = useState('30');
  const [tK, setTK] = useState('165');
  const [tCec, setTCec] = useState('16');
  const [tMoisture, setTMoisture] = useState('50');
  const [tEc, setTEc] = useState('0.6');
  const [tStatus, setTStatus] = useState<SoilTestStatus>('optimal');
  const [tRec, setTRec] = useState('');
  const [tNotes, setTNotes] = useState('');

  // Harvest modal
  const [harvestOpen, setHarvestOpen] = useState(false);
  const [hFieldId, setHFieldId] = useState('');
  const [hDate, setHDate] = useState(todayIso());
  const [hWeight, setHWeight] = useState('');
  const [hGrade, setHGrade] = useState<HarvestGrade>('Grade A');
  const [hStorage, setHStorage] = useState('');
  const [hLotCode, setHLotCode] = useState('');

  // ---- Derived KPIs ----
  const kpis = useMemo(() => {
    const totalAcres = data.fields.reduce((s, f) => s + f.acreage, 0);
    const avgNdvi =
      data.fields.length > 0
        ? data.fields.reduce((s, f) => s + f.ndvi, 0) / data.fields.length
        : 0;
    const avgMoisture =
      data.fields.length > 0
        ? Math.round(data.fields.reduce((s, f) => s + f.moisturePct, 0) / data.fields.length)
        : 0;
    const openScout = data.scoutingLogs.filter((s) => s.status !== 'resolved').length;
    const highScout = data.scoutingLogs.filter(
      (s) => s.status !== 'resolved' && s.severity === 'high'
    ).length;
    const totalOpsCost = data.cropActivities.reduce((s, a) => s + a.totalCost, 0);
    const totalHarvestKg = data.harvestRecords.reduce((s, h) => s + h.weightKg, 0);
    const avgPh =
      data.soilTests.length > 0
        ? data.soilTests.reduce((s, t) => s + t.ph, 0) / data.soilTests.length
        : null;
    const phiLocks = data.fields.filter((f) =>
      getFieldPhiStatus(data.cropActivities.filter((a) => a.fieldId === f.id)).locked
    ).length;

    return {
      totalAcres,
      avgNdvi,
      avgMoisture,
      openScout,
      highScout,
      totalOpsCost,
      totalHarvestKg,
      avgPh,
      phiLocks,
    };
  }, [data]);

  const sortedInventoryForCrops = useMemo(() => {
    const rank = (cat: string) =>
      cat === 'pesticide' || cat === 'fertilizer' ? 0 : cat === 'seed' ? 1 : 2;
    return [...data.inventoryItems].sort(
      (a, b) => rank(a.category) - rank(b.category) || a.name.localeCompare(b.name)
    );
  }, [data.inventoryItems]);

  const scoutStockPreview = useMemo(() => {
    if (!sInvItemId) return null;
    const item = data.inventoryItems.find((i) => i.id === sInvItemId);
    if (!item) return null;
    const qtyNum = Number(sInvQty) > 0 ? roundQty(Number(sInvQty)) : 0;
    const existingDeducted = editingScout
      ? getPrimaryLinkedStock(data.inventoryMovements, editingScout.id)
      : null;
    const prevBack = existingDeducted?.itemId === item.id ? existingDeducted.deductedQty : 0;
    const effectiveAvail = roundQty(item.quantity + prevBack);
    const projected = Math.max(0, roundQty(effectiveAvail - qtyNum));
    return {
      item,
      qtyNum,
      projected,
      exceedsAvailable: qtyNum > effectiveAvail,
      hitsReorder: projected <= item.reorderPoint,
    };
  }, [sInvItemId, sInvQty, data.inventoryItems, data.inventoryMovements, editingScout]);

  const actStockPreview = useMemo(() => {
    if (!aInvItemId) return null;
    const item = data.inventoryItems.find((i) => i.id === aInvItemId);
    if (!item) return null;
    const qtyNum = Number(aQty) > 0 ? roundQty(Number(aQty)) : 0;
    const existingDeducted = editingAct
      ? getPrimaryLinkedStock(data.inventoryMovements, editingAct.id)
      : null;
    const prevBack = existingDeducted?.itemId === item.id ? existingDeducted.deductedQty : 0;
    const effectiveAvail = roundQty(item.quantity + prevBack);
    const projected = Math.max(0, roundQty(effectiveAvail - qtyNum));
    return {
      item,
      qtyNum,
      projected,
      exceedsAvailable: qtyNum > effectiveAvail,
      hitsReorder: projected <= item.reorderPoint,
    };
  }, [aInvItemId, aQty, data.inventoryItems, data.inventoryMovements, editingAct]);

  const harvestPhiWarning = useMemo(() => {
    const f = data.fields.find((x) => x.id === hFieldId);
    if (!f) return null;
    const status = getFieldPhiStatus(data.cropActivities.filter((a) => a.fieldId === f.id));
    if (!status.safeHarvestDate || !hDate) return null;
    if (hDate < status.safeHarvestDate) {
      return {
        safeDate: status.safeHarvestDate,
        product: status.sourceActivity?.productName || 'spray application',
        phiDays: status.sourceActivity?.phiDays || 0,
      };
    }
    return null;
  }, [hFieldId, hDate, data.fields, data.cropActivities]);

  // Filtered lists
  const filteredFields = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.fields.filter((f) => {
      if (stageFilter !== 'all' && f.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.crop.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.soilType.toLowerCase().includes(q)
      );
    });
  }, [data.fields, search, stageFilter]);

  const filteredActivities = useMemo(() => {
    return [...data.cropActivities]
      .filter((a) => {
        if (actFieldFilter !== 'all' && a.fieldId !== actFieldFilter) return false;
        if (actTypeFilter !== 'all' && a.activityType !== actTypeFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.cropActivities, actFieldFilter, actTypeFilter]);

  const filteredScouting = useMemo(() => {
    return [...data.scoutingLogs]
      .filter((s) => {
        if (scoutStatusFilter !== 'all' && s.status !== scoutStatusFilter) return false;
        if (scoutSeverityFilter !== 'all' && s.severity !== scoutSeverityFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.scoutingLogs, scoutStatusFilter, scoutSeverityFilter]);

  const sortedSoilTests = useMemo(
    () => [...data.soilTests].sort((a, b) => b.sampleDate.localeCompare(a.sampleDate)),
    [data.soilTests]
  );

  const sortedHarvests = useMemo(
    () => [...data.harvestRecords].sort((a, b) => b.date.localeCompare(a.date)),
    [data.harvestRecords]
  );

  const traceabilityLotCodes = useMemo(
    () => new Set(data.traceabilityLots.map((l) => l.lotCode)),
    [data.traceabilityLots]
  );

  const selectedFieldMeta = useMemo(() => {
    if (!selectedField) return null;
    const acts = data.cropActivities.filter((a) => a.fieldId === selectedField.id);
    const openScout = data.scoutingLogs.filter(
      (s) => s.fieldId === selectedField.id && s.status !== 'resolved'
    ).length;
    const latestSoil = data.soilTests
      .filter((t) => t.fieldId === selectedField.id)
      .sort((a, b) => b.sampleDate.localeCompare(a.sampleDate))[0];
    const harvestKg = data.harvestRecords
      .filter((h) => h.fieldId === selectedField.id)
      .reduce((s, h) => s + h.weightKg, 0);
    const opsCost = acts.reduce((s, a) => s + a.totalCost, 0);
    const phi = getFieldPhiStatus(acts);
    const nextStage = nextFieldStage(selectedField.stage);
    const dth = selectedField.expectedHarvest ? daysUntilDate(selectedField.expectedHarvest) : null;
    const rotation = suggestNextRotation(selectedField.crop);
    return { actsCount: acts.length, openScout, latestSoil, harvestKg, opsCost, phi, nextStage, dth, rotation };
  }, [selectedField, data]);

  // ---- Modal Openers ----
  const openAddField = () => {
    setEditingField(null);
    setFName('');
    setFCode(`BLK-${String.fromCharCode(65 + (data.fields.length % 26))}`);
    setFAcreage('40');
    setFSoil('Silt Loam');
    setFCrop('');
    setFVariety('');
    setFStage('planting');
    setFPlantDate(todayIso());
    setFHarvestDate('');
    setFNdvi('0.68');
    setFMoisture('50');
    setFIrrigation('Center Pivot');
    setFNotes('');
    setFieldModalOpen(true);
  };

  const openEditField = (f: FieldPlot) => {
    setEditingField(f);
    setFName(f.name);
    setFCode(f.code);
    setFAcreage(String(f.acreage));
    setFSoil(f.soilType);
    setFCrop(f.crop);
    setFVariety(f.variety);
    setFStage(f.stage);
    setFPlantDate(f.plantingDate);
    setFHarvestDate(f.expectedHarvest);
    setFNdvi(String(f.ndvi));
    setFMoisture(String(f.moisturePct));
    setFIrrigation(f.irrigationType);
    setFNotes(f.notes);
    setFieldModalOpen(true);
  };

  const openAddActivity = (presetFieldId?: string) => {
    const fId = presetFieldId || selectedField?.id || data.fields[0]?.id || '';
    const f = data.fields.find((x) => x.id === fId);
    setEditingAct(null);
    setAFieldId(fId);
    setADate(todayIso());
    setAType('fertilization');
    setAProduct('');
    setARate('');
    setAArea(f ? String(f.acreage) : '0');
    setAQty('');
    setAUnit('kg');
    setAUnitCost('0');
    setAOperator(data.workers.find((w) => w.status === 'active')?.fullName || '');
    setAMachinery(data.machinery[0]?.name || '');
    setAPhi('0');
    setARei('0');
    setAStatus('completed');
    setANotes('');
    setAInvItemId('');
    setActModalOpen(true);
  };

  const openEditActivity = (act: CropActivity) => {
    const linked = getPrimaryLinkedStock(data.inventoryMovements, act.id);
    setEditingAct(act);
    setAFieldId(act.fieldId);
    setADate(act.date);
    setAType(act.activityType);
    setAProduct(act.productName);
    setARate(act.applicationRate);
    setAArea(String(act.areaCovered));
    setAQty(String(act.quantityUsed));
    setAUnit(act.unit);
    setAUnitCost(String(act.unitCost));
    setAOperator(act.operator);
    setAMachinery(act.machineryUsed);
    setAPhi(String(act.phiDays));
    setARei(String(act.reiHours));
    setAStatus(act.status);
    setANotes(act.notes);
    setAInvItemId(linked?.itemId || '');
    setActModalOpen(true);
  };

  const openAddScouting = (presetFieldId?: string) => {
    setEditingScout(null);
    setSFieldId(presetFieldId || selectedField?.id || data.fields[0]?.id || '');
    setSDate(todayIso());
    setSIssue('');
    setSSeverity('low');
    setSTreatment('');
    setSEfficacy('0');
    setSStatus('monitoring');
    setSInvItemId('');
    setSInvQty('');
    setScoutOpen(true);
  };

  const openEditScouting = (s: ScoutingLog) => {
    const linked = getPrimaryLinkedStock(data.inventoryMovements, s.id);
    setEditingScout(s);
    setSFieldId(s.fieldId);
    setSDate(s.date);
    setSIssue(s.issue);
    setSSeverity(s.severity);
    setSTreatment(s.treatment);
    setSEfficacy(String(s.efficacyPct));
    setSStatus(s.status);
    setSInvItemId(linked?.itemId || '');
    setSInvQty(linked ? String(linked.deductedQty) : '');
    setScoutOpen(true);
  };

  const openAddSoilTest = (presetFieldId?: string) => {
    setEditingSoil(null);
    setTFieldId(presetFieldId || selectedField?.id || data.fields[0]?.id || '');
    setTDate(todayIso());
    setTLab('');
    setTDepth('20');
    setTPh('6.5');
    setTOm('3.4');
    setTN('35');
    setTP('30');
    setTK('165');
    setTCec('17');
    setTMoisture('50');
    setTEc('0.6');
    setTStatus('optimal');
    setTRec('');
    setTNotes('');
    setSoilOpen(true);
  };

  const openEditSoilTest = (t: SoilTest) => {
    setEditingSoil(t);
    setTFieldId(t.fieldId);
    setTDate(t.sampleDate);
    setTLab(t.labName);
    setTDepth(String(t.depthCm));
    setTPh(String(t.ph));
    setTOm(String(t.organicMatterPct));
    setTN(String(t.nitrogenPpm));
    setTP(String(t.phosphorusPpm));
    setTK(String(t.potassiumPpm));
    setTCec(String(t.cec));
    setTMoisture(String(t.moisturePct));
    setTEc(String(t.ecDsM));
    setTStatus(t.status);
    setTRec(t.recommendation);
    setTNotes(t.notes);
    setSoilOpen(true);
  };

  const openAddHarvest = (presetFieldId?: string) => {
    setHFieldId(presetFieldId || selectedField?.id || data.fields[0]?.id || '');
    setHDate(todayIso());
    setHWeight('');
    setHGrade('Grade A');
    setHStorage(data.storageUnits[0]?.name || '');
    setHLotCode(`LOT-${todayIso().replace(/-/g, '').slice(2)}-${Math.floor(10 + Math.random() * 89)}`);
    setHarvestOpen(true);
  };

  // ---- Save Handlers ----
  const saveField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingField) {
      await updateItem(
        'fields',
        editingField.id,
        {
          name: clampStr(fName, 80),
          code: clampStr(fCode, 24),
          acreage: clampNum(Number(fAcreage), 0.1, 100000),
          soilType: clampStr(fSoil, 60),
          crop: clampStr(fCrop, 80),
          variety: clampStr(fVariety, 80),
          stage: fStage,
          plantingDate: safeDate(fPlantDate),
          expectedHarvest: safeDate(fHarvestDate),
          irrigationType: clampStr(fIrrigation, 40),
          notes: clampStr(fNotes, 500),
        } as never
      );
      if (
        Number(fNdvi) !== editingField.ndvi ||
        Number(fMoisture) !== editingField.moisturePct
      ) {
        await updateItem(
          'fields',
          editingField.id,
          {
            ndvi: clampNum(Number(fNdvi), 0, 1),
            moisturePct: clampNum(Number(fMoisture), 0, 100),
          } as never
        );
      }
    } else {
      const poly = DEFAULT_POLYGONS[data.fields.length % DEFAULT_POLYGONS.length];
      await createItem(
        'fields',
        makeId('fld'),
        {
          name: clampStr(fName, 80),
          code: clampStr(fCode, 24),
          acreage: clampNum(Number(fAcreage), 0.1, 100000),
          soilType: clampStr(fSoil, 60),
          crop: clampStr(fCrop, 80),
          variety: clampStr(fVariety, 80),
          stage: fStage,
          plantingDate: safeDate(fPlantDate),
          expectedHarvest: safeDate(fHarvestDate),
          ndvi: clampNum(Number(fNdvi), 0, 1),
          moisturePct: clampNum(Number(fMoisture), 0, 100),
          polygonPoints: poly,
          irrigationType: clampStr(fIrrigation, 40),
          notes: clampStr(fNotes, 500),
        } as never
      );
    }
    setFieldModalOpen(false);
  };

  const saveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    const field = data.fields.find((f) => f.id === aFieldId) || data.fields[0];
    if (!field) return;
    const cleanDate = safeDate(aDate) || todayIso();
    const qtyNum = clampNum(roundQty(Number(aQty) || 0), 0, 1000000);
    const linkedSku = aInvItemId ? data.inventoryItems.find((i) => i.id === aInvItemId) : undefined;
    const unitCost = clampNum(
      Number(aUnitCost) > 0 ? Number(aUnitCost) : linkedSku?.unitCost || 0,
      0,
      1000000
    );
    const unit = clampStr(aUnit || linkedSku?.unit || ACTIVITY_TYPE_META[aType].defaultUnit, 24);
    const totalCost = clampNum(roundMoney(qtyNum * unitCost), 0, 100000000);
    const productName = clampStr(aProduct || linkedSku?.name || ACTIVITY_TYPE_META[aType].label, 100);

    const stockLink: StockSyncLink | null =
      linkedSku && qtyNum > 0
        ? {
            itemId: linkedSku.id,
            qty: qtyNum,
            sourceModule: 'crops',
            sourceLabel: `${field.code} · ${ACTIVITY_TYPE_META[aType].label}`,
            date: cleanDate,
            notes: `${productName}${aRate ? ` (${aRate})` : ''}`,
          }
        : null;

    if (editingAct) {
      await updateWithInventorySync(
        'cropActivities',
        editingAct.id,
        {
          date: cleanDate,
          activityType: aType,
          productName,
          applicationRate: clampStr(aRate, 48),
          areaCovered: clampNum(Number(aArea), 0, 100000),
          quantityUsed: qtyNum,
          unit,
          unitCost,
          totalCost,
          operator: clampStr(aOperator, 80),
          machineryUsed: clampStr(aMachinery, 80),
          phiDays: clampNum(Math.round(Number(aPhi)), 0, 365),
          reiHours: clampNum(Math.round(Number(aRei)), 0, 720),
          status: aStatus,
          notes: clampStr(aNotes, 300),
        } as never,
        stockLink
      );
    } else {
      await createWithInventorySync(
        'cropActivities',
        makeId('act'),
        {
          fieldId: field.id,
          fieldName: clampStr(field.name, 80),
          date: cleanDate,
          activityType: aType,
          productName,
          applicationRate: clampStr(aRate, 48),
          areaCovered: clampNum(Number(aArea), 0, 100000),
          quantityUsed: qtyNum,
          unit,
          unitCost,
          totalCost,
          operator: clampStr(aOperator, 80),
          machineryUsed: clampStr(aMachinery, 80),
          phiDays: clampNum(Math.round(Number(aPhi)), 0, 365),
          reiHours: clampNum(Math.round(Number(aRei)), 0, 720),
          status: aStatus,
          notes: clampStr(aNotes, 300),
        } as never,
        stockLink
      );
    }
    setActModalOpen(false);
  };

  const saveScouting = async (e: React.FormEvent) => {
    e.preventDefault();
    const field = data.fields.find((f) => f.id === sFieldId) || data.fields[0];
    if (!field) return;
    const cleanDate = safeDate(sDate);
    const invQtyNum = Number(sInvQty) > 0 ? roundQty(Number(sInvQty)) : 0;
    const linkedSku = sInvItemId ? data.inventoryItems.find((i) => i.id === sInvItemId) : undefined;
    const treatmentText =
      sTreatment.trim() ||
      (linkedSku && invQtyNum > 0 ? `${linkedSku.name} (${invQtyNum} ${linkedSku.unit})` : '');

    const stockLink: StockSyncLink | null =
      linkedSku && invQtyNum > 0
        ? {
            itemId: linkedSku.id,
            qty: invQtyNum,
            sourceModule: 'crops',
            sourceLabel: `${field.code} · ${clampStr(sIssue, 60)}`,
            date: cleanDate || todayIso(),
            notes: treatmentText,
          }
        : null;

    if (editingScout) {
      await updateWithInventorySync(
        'scoutingLogs',
        editingScout.id,
        {
          severity: sSeverity,
          treatment: clampStr(treatmentText, 160),
          efficacyPct: clampNum(Number(sEfficacy), 0, 100),
          status: sStatus,
        } as never,
        stockLink
      );
    } else {
      await createWithInventorySync(
        'scoutingLogs',
        makeId('sct'),
        {
          fieldId: field.id,
          fieldName: clampStr(field.name, 80),
          date: cleanDate,
          issue: clampStr(sIssue, 120),
          severity: sSeverity,
          treatment: clampStr(treatmentText, 160),
          efficacyPct: clampNum(Number(sEfficacy), 0, 100),
          status: sStatus,
        } as never,
        stockLink
      );
    }
    setScoutOpen(false);
    setEditingScout(null);
  };

  const saveSoilTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const field = data.fields.find((f) => f.id === tFieldId) || data.fields[0];
    if (!field) return;
    const payload = {
      sampleDate: safeDate(tDate),
      labName: clampStr(tLab, 80),
      depthCm: clampNum(Number(tDepth), 0, 200),
      ph: clampNum(Number(tPh), 0, 14),
      organicMatterPct: clampNum(Number(tOm), 0, 100),
      nitrogenPpm: clampNum(Number(tN), 0, 10000),
      phosphorusPpm: clampNum(Number(tP), 0, 10000),
      potassiumPpm: clampNum(Number(tK), 0, 10000),
      cec: clampNum(Number(tCec), 0, 200),
      moisturePct: clampNum(Number(tMoisture), 0, 100),
      ecDsM: clampNum(Number(tEc), 0, 50),
      status: tStatus,
      recommendation: clampStr(tRec, 240),
      notes: clampStr(tNotes, 300),
    };
    if (editingSoil) {
      await updateItem('soilTests', editingSoil.id, payload as never);
    } else {
      await createItem(
        'soilTests',
        makeId('soil'),
        {
          fieldId: field.id,
          fieldName: clampStr(field.name, 80),
          ...payload,
        } as never
      );
    }
    setSoilOpen(false);
  };

  const saveHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    const field = data.fields.find((f) => f.id === hFieldId) || data.fields[0];
    if (!field) return;
    await createItem(
      'harvestRecords',
      makeId('hrv'),
      {
        fieldId: field.id,
        fieldName: clampStr(field.name, 80),
        crop: clampStr(field.crop, 80),
        date: safeDate(hDate),
        weightKg: clampNum(Number(hWeight), 0, 10000000),
        grade: hGrade,
        storageLocation: clampStr(hStorage, 80),
        lotCode: clampStr(hLotCode || `LOT-${todayIso().replace(/-/g, '').slice(2)}`, 48),
      } as never
    );
    setHarvestOpen(false);
  };

  const promoteToTraceability = async (h: HarvestRecord) => {
    const grade: TraceGrade =
      h.grade === 'Organic'
        ? 'Organic'
        : h.grade === 'Grade B'
          ? 'Grade B'
          : 'Grade A';
    const spraySummary = data.cropActivities
      .filter((a) => a.fieldId === h.fieldId && a.activityType === 'spraying')
      .slice(0, 2)
      .map((a) => a.productName)
      .join('; ');
    await createItem(
      'traceabilityLots',
      makeId('lot'),
      {
        lotCode: clampStr(h.lotCode, 48),
        crop: clampStr(h.crop, 80),
        fieldName: clampStr(h.fieldName, 80),
        harvestDate: safeDate(h.date),
        weightKg: clampNum(h.weightKg, 0, 10000000),
        grade,
        treatmentSummary: clampStr(
          spraySummary || `Harvested into ${h.storageLocation || 'on-farm storage'}`,
          240
        ),
        buyer: '',
        status: 'packed',
      } as never
    );
  };

  const exportCurrentCsv = () => {
    if (tab === 'fields') {
      exportToCsv('farm-fields', data.fields as unknown as Record<string, unknown>[], [
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Field Name' },
        { key: 'crop', label: 'Crop' },
        { key: 'variety', label: 'Variety' },
        { key: 'acreage', label: 'Acres' },
        { key: 'soilType', label: 'Soil' },
        { key: 'stage', label: 'Stage' },
        { key: 'ndvi', label: 'NDVI' },
        { key: 'moisturePct', label: 'Moisture %' },
      ]);
    } else if (tab === 'activities') {
      exportToCsv('field-operations', data.cropActivities as unknown as Record<string, unknown>[], [
        { key: 'date', label: 'Date' },
        { key: 'fieldName', label: 'Field' },
        { key: 'activityType', label: 'Operation' },
        { key: 'productName', label: 'Product' },
        { key: 'applicationRate', label: 'Rate' },
        { key: 'areaCovered', label: 'Area' },
        { key: 'quantityUsed', label: 'Qty' },
        { key: 'unit', label: 'Unit' },
        { key: 'totalCost', label: 'Total Cost' },
        { key: 'operator', label: 'Operator' },
        { key: 'phiDays', label: 'PHI Days' },
        { key: 'status', label: 'Status' },
      ]);
    } else if (tab === 'soil') {
      exportToCsv('soil-tests', data.soilTests as unknown as Record<string, unknown>[], [
        { key: 'sampleDate', label: 'Date' },
        { key: 'fieldName', label: 'Field' },
        { key: 'labName', label: 'Lab' },
        { key: 'ph', label: 'pH' },
        { key: 'organicMatterPct', label: 'OM %' },
        { key: 'nitrogenPpm', label: 'N ppm' },
        { key: 'phosphorusPpm', label: 'P ppm' },
        { key: 'potassiumPpm', label: 'K ppm' },
        { key: 'cec', label: 'CEC' },
        { key: 'ecDsM', label: 'EC dS/m' },
        { key: 'status', label: 'Status' },
      ]);
    } else if (tab === 'harvest') {
      exportToCsv('harvest-records', data.harvestRecords as unknown as Record<string, unknown>[], [
        { key: 'lotCode', label: 'Lot Code' },
        { key: 'fieldName', label: 'Field' },
        { key: 'crop', label: 'Crop' },
        { key: 'date', label: 'Date' },
        { key: 'weightKg', label: 'Weight (kg)' },
        { key: 'grade', label: 'Grade' },
        { key: 'storageLocation', label: 'Storage' },
      ]);
    } else {
      exportToCsv('scouting-logs', data.scoutingLogs as unknown as Record<string, unknown>[], [
        { key: 'date', label: 'Date' },
        { key: 'fieldName', label: 'Field' },
        { key: 'issue', label: 'Issue' },
        { key: 'severity', label: 'Severity' },
        { key: 'treatment', label: 'Treatment' },
        { key: 'efficacyPct', label: 'Efficacy %' },
        { key: 'status', label: 'Status' },
      ]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Crop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <MetricBlock
          label="Mapped Area"
          value={formatArea(kpis.totalAcres, areaUnit)}
          sublabel={`${data.fields.length} active plots`}
        />
        <MetricBlock
          label="Avg NDVI / Moisture"
          value={data.fields.length > 0 ? kpis.avgNdvi.toFixed(2) : '—'}
          sublabel={`${kpis.avgMoisture}% avg moisture`}
          tone={kpis.avgNdvi >= 0.7 ? 'good' : kpis.avgNdvi >= 0.55 ? 'warning' : 'default'}
        />
        <MetricBlock
          label="Field Ops Spend"
          value={formatCurrency(kpis.totalOpsCost, currency)}
          sublabel={`${data.cropActivities.length} operations logged`}
        />
        <MetricBlock
          label="Open IPM Issues"
          value={String(kpis.openScout)}
          sublabel={kpis.highScout > 0 ? `${kpis.highScout} high severity` : `${kpis.phiLocks} PHI locked`}
          tone={kpis.highScout > 0 ? 'alert' : kpis.openScout > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Avg Soil pH"
          value={kpis.avgPh !== null ? kpis.avgPh.toFixed(1) : '—'}
          sublabel={`${data.soilTests.length} lab tests`}
          tone={kpis.avgPh !== null ? classifySoilPh(kpis.avgPh).tone : 'default'}
        />
        <MetricBlock
          label="Harvested Volume"
          value={`${(kpis.totalHarvestKg / 1000).toFixed(1)} t`}
          sublabel={`${data.harvestRecords.length} harvest batches`}
          tone="good"
        />
      </div>

      {/* Sub-navigation & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabBar
          tabs={[
            { id: 'fields', label: 'Fields & GIS', count: data.fields.length },
            { id: 'activities', label: 'Operations & Inputs', count: data.cropActivities.length },
            { id: 'scouting', label: 'Scouting & IPM', count: data.scoutingLogs.length },
            { id: 'soil', label: 'Soil Tests', count: data.soilTests.length },
            { id: 'harvest', label: 'Harvests', count: data.harvestRecords.length },
            { id: 'analytics', label: 'Analytics & Rotation' },
            { id: 'guide', label: 'Working Guide' },
          ]}
          active={tab}
          onChange={setTab}
        />

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (data.cropActivities.length === 0 || data.soilTests.length === 0) ? (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onLoadSampleCrops()}
              className={btnSecondaryCls}
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Loading...' : 'Load sample data'}
            </button>
          ) : null}

          {tab !== 'analytics' && tab !== 'guide' ? (
            <button type="button" onClick={exportCurrentCsv} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          ) : null}

          {canCreate && tab === 'fields' ? (
            <button type="button" onClick={openAddField} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Add field
            </button>
          ) : canCreate && tab === 'activities' ? (
            <button
              type="button"
              disabled={data.fields.length === 0}
              onClick={() => openAddActivity()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log operation
            </button>
          ) : canCreate && tab === 'scouting' ? (
            <button
              type="button"
              disabled={data.fields.length === 0}
              onClick={() => openAddScouting()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log scouting
            </button>
          ) : canCreate && tab === 'soil' ? (
            <button
              type="button"
              disabled={data.fields.length === 0}
              onClick={() => openAddSoilTest()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Add soil test
            </button>
          ) : canCreate && tab === 'harvest' ? (
            <button
              type="button"
              disabled={data.fields.length === 0}
              onClick={() => openAddHarvest()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log harvest
            </button>
          ) : null}
        </div>
      </div>

      {/* ---- TAB 1: FIELDS & GIS ---- */}
      {tab === 'fields' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <FieldGisMap
                fields={data.fields}
                selectedId={selectedField?.id ?? null}
                onSelect={setSelectedField}
                areaUnit={areaUnit}
              />
            </div>

            <Panel className="lg:col-span-4 p-5">
              {selectedField && selectedFieldMeta ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-[#516056]">
                        {selectedField.code}
                      </div>
                      <h3 className="text-base font-semibold font-display text-[#141D17] mt-0.5">
                        {selectedField.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReportFieldId(selectedField.id)}
                        className={btnSecondaryCls}
                        title="Open printable Field Agronomy Dossier"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Report
                      </button>
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => openEditField(selectedField)}
                          className={btnSecondaryCls}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* PHI Safety Alert */}
                  {selectedFieldMeta.phi.locked ? (
                    <div className="flex items-start gap-2 rounded-lg border border-[#FEDF89] bg-[#FFFBEB] px-3 py-2 text-xs text-[#B46912]">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>PHI Active:</strong> Wait {selectedFieldMeta.phi.daysRemaining}d before harvest (safe {selectedFieldMeta.phi.safeHarvestDate}).
                      </div>
                    </div>
                  ) : null}

                  {/* Growth stage progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#516056]">Growth Stage</span>
                      <StatusText label={STAGE_LABELS[selectedField.stage]} tone="good" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E7ECE7] overflow-hidden">
                      <div
                        className="h-full bg-[#1E5C3A] rounded-full transition-all"
                        style={{ width: `${STAGE_PROGRESS[selectedField.stage]}%` }}
                      />
                    </div>
                    {canEdit && selectedFieldMeta.nextStage ? (
                      <button
                        type="button"
                        onClick={() =>
                          void updateItem('fields', selectedField.id, {
                            stage: selectedFieldMeta.nextStage,
                          } as never)
                        }
                        className="text-[11px] font-medium text-[#1E5C3A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        Advance to {STAGE_LABELS[selectedFieldMeta.nextStage]}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ) : null}
                  </div>

                  <dl className="divide-y divide-[#E7ECE7] text-xs">
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#516056]">Crop & Variety</dt>
                      <dd className="font-medium text-[#141D17] text-right">
                        {selectedField.crop} · {selectedField.variety || '—'}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#516056]">Area / Soil</dt>
                      <dd className="font-mono tabular-nums text-[#141D17] text-right">
                        {formatArea(selectedField.acreage, areaUnit)} · {selectedField.soilType}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#516056]">NDVI / Moisture</dt>
                      <dd className="font-mono tabular-nums font-medium text-[#141D17]">
                        {selectedField.ndvi.toFixed(2)} / {selectedField.moisturePct}%
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#516056]">Latest Soil pH</dt>
                      <dd className="font-mono tabular-nums text-[#141D17]">
                        {selectedFieldMeta.latestSoil
                          ? `${selectedFieldMeta.latestSoil.ph.toFixed(1)} (${classifySoilPh(selectedFieldMeta.latestSoil.ph).label})`
                          : 'Untested'}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#516056]">Ops Spend / Harvest</dt>
                      <dd className="font-mono tabular-nums text-[#141D17]">
                        {formatCurrency(selectedFieldMeta.opsCost, currency)} / {selectedFieldMeta.harvestKg.toLocaleString()} kg
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#516056]">Next Rotation Hint</dt>
                      <dd className="font-medium text-[#1E5C3A] text-right">
                        {selectedFieldMeta.rotation.suggestion}
                      </dd>
                    </div>
                  </dl>

                  {canCreate ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAddActivity(selectedField.id)}
                        className={btnSecondaryCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Log Operation
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddScouting(selectedField.id)}
                        className={btnSecondaryCls}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Scout Plot
                      </button>
                    </div>
                  ) : null}

                  {selectedField.notes ? (
                    <p className="text-xs text-[#516056] bg-[#F6F8F6] rounded-lg p-3 leading-relaxed">
                      {selectedField.notes}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="py-8 text-center">
                  <h3 className="text-sm font-semibold text-[#141D17]">No plot selected</h3>
                  <p className="mt-1 text-xs text-[#516056]">
                    Click a polygon on the GIS map or select a row below to inspect soil, PHI safety, operations, and generate a printable dossier.
                  </p>
                </div>
              )}
            </Panel>
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Field Registry & Lifecycle
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value as 'all' | FieldStage)}
                  className="px-2.5 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All stages</option>
                  {FIELD_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {STAGE_LABELS[st]}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  placeholder="Filter by plot, code, crop, soil..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full sm:w-64 px-3 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>
            </div>

            {filteredFields.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No fields found"
                  description="Map your first plot or load sample crop records to track lifecycles, operations, soil health, and yields."
                  actionLabel={canCreate ? 'Add field' : undefined}
                  onAction={openAddField}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Plot</th>
                      <th className="py-2.5 px-4 font-medium">Crop & Variety</th>
                      <th className="py-2.5 px-4 font-medium">Soil / Irrigation</th>
                      <th className="py-2.5 px-4 font-medium">Stage</th>
                      <th className="py-2.5 px-4 font-medium text-right">Area</th>
                      <th className="py-2.5 px-4 font-medium text-right">NDVI</th>
                      <th className="py-2.5 px-4 font-medium text-right">Moisture</th>
                      <th className="py-2.5 px-4 font-medium text-right">Harvest Window</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredFields.map((f) => {
                      const dth = f.expectedHarvest ? daysUntilDate(f.expectedHarvest) : null;
                      const phi = getFieldPhiStatus(
                        data.cropActivities.filter((a) => a.fieldId === f.id)
                      );
                      return (
                        <tr
                          key={f.id}
                          onClick={() => setSelectedField(f)}
                          className={`hover:bg-[#F6F8F6] transition-colors cursor-pointer ${
                            selectedField?.id === f.id ? 'bg-[#EEF5F0]' : ''
                          }`}
                        >
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-medium text-[#141D17] flex items-center gap-1.5">
                              {f.name}
                              {phi.locked ? (
                                <span title={`PHI wait ${phi.daysRemaining}d`}>
                                  <ShieldAlert className="w-3.5 h-3.5 text-[#B46912]" />
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] font-mono text-[#516056]">{f.code}</div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="text-[#141D17]">{f.crop}</div>
                            <div className="text-[11px] text-[#516056]">{f.variety || '—'}</div>
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                            <div>{f.soilType}</div>
                            <div className="text-[11px]">{f.irrigationType}</div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText
                              label={STAGE_LABELS[f.stage]}
                              tone={f.stage === 'harvested' ? 'good' : f.stage === 'fallow' ? 'neutral' : 'water'}
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatArea(f.acreage, areaUnit)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className={f.ndvi >= 0.7 ? 'text-[#1E5C3A] font-medium' : f.ndvi >= 0.55 ? 'text-[#B46912] font-medium' : 'text-[#B42318] font-medium'}>
                              {f.ndvi.toFixed(2)}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {f.moisturePct}%
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            <div>{f.expectedHarvest || '—'}</div>
                            {dth !== null ? (
                              <div className={`text-[11px] ${dth < 0 ? 'text-[#B42318]' : dth <= 14 ? 'text-[#B46912]' : 'text-[#516056]'}`}>
                                {dth > 0 ? `${dth}d left` : dth === 0 ? 'Due today' : `${Math.abs(dth)}d past`}
                              </div>
                            ) : null}
                          </td>
                          <td
                            className="py-2.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setReportFieldId(f.id)}
                                className="p-1.5 text-[#516056] hover:text-[#1E5C3A] rounded-md hover:bg-[#EEF2EE] cursor-pointer"
                                aria-label={`Report for ${f.name}`}
                                title="Printable Field Dossier"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                              {canEdit ? (
                                <button
                                  type="button"
                                  onClick={() => openEditField(f)}
                                  className="p-1.5 text-[#516056] hover:text-[#141D17] rounded-md hover:bg-[#EEF2EE] cursor-pointer"
                                  aria-label={`Edit ${f.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              ) : null}
                              <DeleteButton
                                onClick={() => {
                                  if (selectedField?.id === f.id) setSelectedField(null);
                                  void deleteItem('fields', f.id);
                                }}
                                label={`Delete ${f.name}`}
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

      {/* ---- TAB 2: FIELD OPERATIONS & INPUTS ---- */}
      {tab === 'activities' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Field Operations & Automatic Stock Sync Ledger
              </h3>
              <p className="text-xs text-[#516056]">
                Log planting, tillage, fertilizing, irrigation, and sprays with PHI/REI safety and automatic Inventory SKU deductions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={actFieldFilter}
                onChange={(e) => setActFieldFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg"
              >
                <option value="all">All fields</option>
                {data.fields.map((f) => (
                  <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
                ))}
              </select>
              <select
                value={actTypeFilter}
                onChange={(e) => setActTypeFilter(e.target.value as 'all' | CropActivityType)}
                className="px-2.5 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg"
              >
                <option value="all">All operations</option>
                {ACTIVITY_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>{ACTIVITY_TYPE_META[t].label}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No field operations logged"
                description="Track every pass across your plots—from seeding and irrigation to fertilizer and spray applications—with automatic inventory deductions."
                actionLabel={data.fields.length > 0 && canCreate ? 'Log operation' : undefined}
                onAction={() => openAddActivity()}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Field</th>
                    <th className="py-2.5 px-4 font-medium">Operation & Product</th>
                    <th className="py-2.5 px-4 font-medium">Operator / Rig</th>
                    <th className="py-2.5 px-4 font-medium text-right">Qty / Area</th>
                    <th className="py-2.5 px-4 font-medium">PHI / REI</th>
                    <th className="py-2.5 px-4 font-medium text-right">Cost</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {filteredActivities.map((a) => {
                    const linked = getPrimaryLinkedStock(data.inventoryMovements, a.id);
                    const safeDate = a.phiDays > 0 ? addDaysIso(a.date, a.phiDays) : '';
                    const phiActive = safeDate && safeDate > todayIso();
                    return (
                      <tr key={a.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{a.date}</td>
                        <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">{a.fieldName}</td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#141D17]">
                            {ACTIVITY_TYPE_META[a.activityType]?.label || a.activityType}
                          </div>
                          <div className="text-[11px] text-[#516056]">
                            {a.productName || '—'} {a.applicationRate ? `· ${a.applicationRate}` : ''}
                          </div>
                          {linked ? (
                            <div className="text-[11px] text-[#1E5C3A] font-medium">
                              Stock synced (-{linked.deductedQty} {a.unit})
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                          <div>{a.operator || '—'}</div>
                          <div className="text-[11px]">{a.machineryUsed || '—'}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div>{a.quantityUsed.toLocaleString()} {a.unit}</div>
                          <div className="text-[11px] text-[#516056]">{a.areaCovered} ac</div>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {a.phiDays > 0 || a.reiHours > 0 ? (
                            <div className={`text-[11px] font-mono ${phiActive ? 'text-[#B46912] font-medium' : 'text-[#516056]'}`}>
                              {a.phiDays > 0 ? `PHI ${a.phiDays}d` : ''}
                              {a.phiDays > 0 && a.reiHours > 0 ? ' · ' : ''}
                              {a.reiHours > 0 ? `REI ${a.reiHours}h` : ''}
                              {safeDate ? <div className="text-[10px]">Safe {safeDate}</div> : null}
                            </div>
                          ) : (
                            <span className="text-[#7A887E]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                          {formatCurrency(a.totalCost, currency)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={a.status.replace('_', ' ')}
                            tone={a.status === 'completed' ? 'good' : a.status === 'in_progress' ? 'water' : 'warning'}
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => openEditActivity(a)}
                                className="p-1.5 text-[#516056] hover:text-[#141D17] rounded-md hover:bg-[#EEF2EE] cursor-pointer"
                                aria-label="Edit operation"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            ) : null}
                            <DeleteButton onClick={() => void deleteWithInventoryReversal('cropActivities', a.id)} />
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
      ) : null}

      {/* ---- TAB 3: SCOUTING & IPM ---- */}
      {tab === 'scouting' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Pest, Disease & Weed Scouting (IPM)
              </h3>
              <p className="text-xs text-[#516056]">
                Link chemical or biological treatments to inventory SKUs; resolved observations lock for audit compliance.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={scoutSeverityFilter}
                onChange={(e) => setScoutSeverityFilter(e.target.value as 'all' | ScoutingSeverity)}
                className="px-2.5 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg"
              >
                <option value="all">All severities</option>
                <option value="high">High</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </select>
              <select
                value={scoutStatusFilter}
                onChange={(e) => setScoutStatusFilter(e.target.value as 'all' | ScoutingStatus)}
                className="px-2.5 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg"
              >
                <option value="all">All statuses</option>
                <option value="monitoring">Monitoring</option>
                <option value="treated">Treated</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {filteredScouting.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No scouting observations"
                description="Log pest sightings, disease outbreaks, chemical applications, and treatment efficacy per plot."
                actionLabel={data.fields.length > 0 && canCreate ? 'Log scouting' : undefined}
                onAction={() => openAddScouting()}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Field</th>
                    <th className="py-2.5 px-4 font-medium">Issue Observed</th>
                    <th className="py-2.5 px-4 font-medium">Severity</th>
                    <th className="py-2.5 px-4 font-medium">Treatment Applied</th>
                    <th className="py-2.5 px-4 font-medium text-right">Efficacy</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {filteredScouting.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F6F8F6]">
                      <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{s.date}</td>
                      <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">{s.fieldName}</td>
                      <td className="py-2.5 px-4 text-[#141D17]">{s.issue}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText
                          label={s.severity}
                          tone={s.severity === 'high' ? 'alert' : s.severity === 'moderate' ? 'warning' : 'neutral'}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-[#516056]">
                        <div>{s.treatment || '—'}</div>
                        {(() => {
                          const linked = getPrimaryLinkedStock(data.inventoryMovements, s.id);
                          if (!linked) return null;
                          return (
                            <div className="text-[11px] text-[#1E5C3A] font-medium">
                              Stock synced (-{linked.deductedQty})
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">{s.efficacyPct}%</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText
                          label={s.status}
                          tone={s.status === 'resolved' ? 'good' : s.status === 'treated' ? 'water' : 'warning'}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {s.status !== 'resolved' ? (
                            <>
                              {canEdit ? (
                                <button
                                  type="button"
                                  onClick={() => openEditScouting(s)}
                                  className="p-1.5 text-[#516056] hover:text-[#141D17] rounded-md hover:bg-[#EEF2EE] cursor-pointer"
                                  aria-label="Edit scouting log"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              ) : null}
                              {canEdit ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateItem(
                                      'scoutingLogs',
                                      s.id,
                                      { status: 'resolved', efficacyPct: Math.max(s.efficacyPct, 90) } as never
                                    )
                                  }
                                  className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                                >
                                  Resolve
                                </button>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-[11px] text-[#7A887E]">Locked</span>
                          )}
                          <DeleteButton onClick={() => void deleteWithInventoryReversal('scoutingLogs', s.id)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {/* ---- TAB 4: SOIL TESTS & FERTILITY ---- */}
      {tab === 'soil' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold font-display text-[#141D17] flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#1E5C3A]" />
                Laboratory Soil Tests & Fertility Profiles
              </h3>
              <p className="text-xs text-[#516056]">
                Track pH, Organic Matter, N-P-K (ppm), CEC, moisture, salinity, and agronomic recommendations per plot.
              </p>
            </div>
          </div>

          {sortedSoilTests.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No soil tests recorded"
                description="Log laboratory soil sample reports to guide liming, fertilization, and organic matter management."
                actionLabel={data.fields.length > 0 && canCreate ? 'Add soil test' : undefined}
                onAction={() => openAddSoilTest()}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Sample Date</th>
                    <th className="py-2.5 px-4 font-medium">Field & Lab</th>
                    <th className="py-2.5 px-4 font-medium text-right">pH</th>
                    <th className="py-2.5 px-4 font-medium text-right">OM %</th>
                    <th className="py-2.5 px-4 font-medium text-right">N / P / K (ppm)</th>
                    <th className="py-2.5 px-4 font-medium text-right">CEC / EC</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Recommendation</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {sortedSoilTests.map((t) => {
                    const phMeta = classifySoilPh(t.ph);
                    return (
                      <tr key={t.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{t.sampleDate}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#141D17]">{t.fieldName}</div>
                          <div className="text-[11px] text-[#516056]">{t.labName || 'Lab'} · {t.depthCm} cm</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={phMeta.tone === 'good' ? 'text-[#1E5C3A] font-semibold' : phMeta.tone === 'warning' ? 'text-[#B46912] font-semibold' : 'text-[#B42318] font-semibold'}>
                            {t.ph.toFixed(1)}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {t.organicMatterPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {t.nitrogenPpm} / {t.phosphorusPpm} / {t.potassiumPpm}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[#516056]">
                          {t.cec} / {t.ecDsM}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={t.status}
                            tone={t.status === 'optimal' ? 'good' : t.status === 'attention' ? 'warning' : 'alert'}
                          />
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] max-w-xs">
                          <div className="truncate" title={t.recommendation}>{t.recommendation || '—'}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => openEditSoilTest(t)}
                                className="p-1.5 text-[#516056] hover:text-[#141D17] rounded-md hover:bg-[#EEF2EE] cursor-pointer"
                                aria-label="Edit soil test"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            ) : null}
                            <DeleteButton onClick={() => void deleteItem('soilTests', t.id)} />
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
      ) : null}

      {/* ---- TAB 5: HARVEST YIELDS ---- */}
      {tab === 'harvest' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7]">
            <h3 className="text-sm font-semibold font-display text-[#141D17]">
              Harvest Yield Ledger & Traceability Lot Handoff
            </h3>
            <p className="text-xs text-[#516056]">
              Record weights, quality grades, and destination silos. Promote any batch directly into a scannable Traceability Lot.
            </p>
          </div>
          {sortedHarvests.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No harvests recorded"
                description="Record harvest weights, quality grades, lot codes, and destination silos."
                actionLabel={data.fields.length > 0 && canCreate ? 'Log harvest' : undefined}
                onAction={() => openAddHarvest()}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Lot Code</th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Source Field</th>
                    <th className="py-2.5 px-4 font-medium">Crop</th>
                    <th className="py-2.5 px-4 font-medium">Grade</th>
                    <th className="py-2.5 px-4 font-medium">Storage</th>
                    <th className="py-2.5 px-4 font-medium text-right">Weight (kg)</th>
                    <th className="py-2.5 px-4 font-medium">Traceability</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {sortedHarvests.map((h) => {
                    const hasLot = traceabilityLotCodes.has(h.lotCode);
                    const field = data.fields.find((f) => f.id === h.fieldId);
                    const yieldAc = field && field.acreage > 0 ? Math.round(h.weightKg / field.acreage) : null;
                    return (
                      <tr key={h.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono font-medium text-[#141D17] whitespace-nowrap">{h.lotCode}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{h.date}</td>
                        <td className="py-2.5 px-4 text-[#141D17] whitespace-nowrap">{h.fieldName}</td>
                        <td className="py-2.5 px-4 text-[#141D17] whitespace-nowrap">{h.crop}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap"><StatusText label={h.grade} tone="good" /></td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{h.storageLocation || '—'}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div>{h.weightKg.toLocaleString()} kg</div>
                          {yieldAc !== null ? (
                            <div className="text-[11px] text-[#516056]">{yieldAc.toLocaleString()} kg/ac</div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {hasLot ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E5C3A]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              QR Lot Ready
                            </span>
                          ) : canCreateCompliance ? (
                            <button
                              type="button"
                              onClick={() => void promoteToTraceability(h)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D5B79] hover:underline cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              Create QR Lot
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#7A887E]">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <DeleteButton onClick={() => void deleteItem('harvestRecords', h.id)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {/* ---- TAB 6: ANALYTICS & ROTATION ---- */}
      {tab === 'analytics' ? <CropsAnalyticsTab data={data} /> : null}

      {/* ---- TAB 7: WORKING GUIDE & SOPs ---- */}
      {tab === 'guide' ? (
        <CropsGuideTab
          onLoadSampleCrops={onLoadSampleCrops}
          seeding={seeding}
          canCreate={canCreate}
        />
      ) : null}

      {/* ---- MODALS ---- */}

      {/* Printable Field Dossier */}
      <FieldReportModal
        field={reportField}
        data={data}
        onClose={() => setReportFieldId(null)}
      />

      {/* Add / Edit Field Modal */}
      <Modal
        open={fieldModalOpen}
        title={editingField ? `Edit ${editingField.name}` : 'Add Field Plot'}
        onClose={() => setFieldModalOpen(false)}
      >
        <form onSubmit={saveField} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel label="Field Name">
                <input required maxLength={80} value={fName} onChange={(e) => setFName(e.target.value)} className={inputCls} placeholder="West Meadow Block F" />
              </FieldLabel>
            </div>
            <FieldLabel label="Code">
              <input required maxLength={24} value={fCode} onChange={(e) => setFCode(e.target.value)} className={inputCls} placeholder="BLK-F" />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Crop">
              <input required maxLength={80} value={fCrop} onChange={(e) => setFCrop(e.target.value)} className={inputCls} placeholder="Winter Barley" />
            </FieldLabel>
            <FieldLabel label="Variety">
              <input maxLength={80} value={fVariety} onChange={(e) => setFVariety(e.target.value)} className={inputCls} placeholder="Alba" />
            </FieldLabel>
            <FieldLabel label="Area (Acres)">
              <input required type="number" step="0.1" min="0.1" value={fAcreage} onChange={(e) => setFAcreage(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Soil Type">
              <input maxLength={60} value={fSoil} onChange={(e) => setFSoil(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Irrigation">
              <input maxLength={40} value={fIrrigation} onChange={(e) => setFIrrigation(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Growth Stage">
              <select value={fStage} onChange={(e) => setFStage(e.target.value as FieldStage)} className={inputCls}>
                {FIELD_STAGES.map((st) => (
                  <option key={st} value={st}>{STAGE_LABELS[st]}</option>
                ))}
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <FieldLabel label="Planting Date">
              <input type="date" value={fPlantDate} onChange={(e) => setFPlantDate(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Expected Harvest">
              <input type="date" value={fHarvestDate} onChange={(e) => setFHarvestDate(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="NDVI (0–1)">
              <input type="number" step="0.01" min="0" max="1" value={fNdvi} onChange={(e) => setFNdvi(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Moisture %">
              <input type="number" step="1" min="0" max="100" value={fMoisture} onChange={(e) => setFMoisture(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Agronomy Notes">
            <textarea maxLength={500} rows={2} value={fNotes} onChange={(e) => setFNotes(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFieldModalOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingField ? 'Save changes' : 'Create field'}</button>
          </div>
        </form>
      </Modal>

      {/* Field Operation Modal */}
      <Modal
        open={actModalOpen}
        title={editingAct ? 'Edit Field Operation' : 'Log Field Operation & Inputs'}
        onClose={() => setActModalOpen(false)}
      >
        <form onSubmit={saveActivity} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Field Plot">
              <select
                disabled={Boolean(editingAct)}
                value={aFieldId}
                onChange={(e) => {
                  setAFieldId(e.target.value);
                  const fl = data.fields.find((x) => x.id === e.target.value);
                  if (fl && !editingAct) setAArea(String(fl.acreage));
                }}
                className={inputCls}
              >
                {data.fields.map((f) => (
                  <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Operation Type">
              <select
                value={aType}
                onChange={(e) => {
                  const next = e.target.value as CropActivityType;
                  setAType(next);
                  const meta = ACTIVITY_TYPE_META[next];
                  if (!aInvItemId) setAUnit(meta.defaultUnit);
                  if (!editingAct) {
                    setAPhi(String(meta.defaultPhi));
                    setARei(String(meta.defaultRei));
                  }
                }}
                className={inputCls}
              >
                {ACTIVITY_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>{ACTIVITY_TYPE_META[t].label}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Date">
              <input required type="date" value={aDate} onChange={(e) => setADate(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Link Inventory SKU (auto-deduct)">
              <select
                value={aInvItemId}
                onChange={(e) => {
                  const skuId = e.target.value;
                  setAInvItemId(skuId);
                  const sku = data.inventoryItems.find((i) => i.id === skuId);
                  if (sku) {
                    setAUnit(sku.unit);
                    setAUnitCost(String(sku.unitCost));
                    if (!aProduct.trim()) setAProduct(sku.name);
                  }
                }}
                className={inputCls}
              >
                <option value="">None (log operation only)</option>
                {sortedInventoryForCrops.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.quantity.toLocaleString()} {i.unit} · {formatCurrency(i.unitCost, currency)})
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Product / Practice Name">
              <input required maxLength={100} value={aProduct} onChange={(e) => setAProduct(e.target.value)} className={inputCls} placeholder="Urea 46-0-0 or Subsoiling pass" />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <FieldLabel label="Qty Used">
              <input type="number" step="0.1" min="0" value={aQty} onChange={(e) => setAQty(e.target.value)} className={inputCls} placeholder="0" />
            </FieldLabel>
            <FieldLabel label="Unit">
              <input maxLength={24} value={aUnit} onChange={(e) => setAUnit(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label={`Unit Cost (${currency})`}>
              <input type="number" step="0.01" min="0" value={aUnitCost} onChange={(e) => setAUnitCost(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Area Covered (ac)">
              <input type="number" step="0.1" min="0" value={aArea} onChange={(e) => setAArea(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          {actStockPreview && actStockPreview.qtyNum > 0 ? (
            <div
              className={`text-xs rounded-lg px-3.5 py-2.5 border space-y-1 ${
                actStockPreview.exceedsAvailable || actStockPreview.hitsReorder
                  ? 'bg-[#FFFBEB] border-[#FEDF89] text-[#B46912]'
                  : 'bg-[#EEF5F0] border-[#CDE0D3] text-[#1E5C3A]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Stock sync: <strong>{actStockPreview.item.name}</strong>
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {actStockPreview.item.quantity.toLocaleString()} → {actStockPreview.projected.toLocaleString()} {actStockPreview.item.unit}
                </span>
              </div>
              {actStockPreview.exceedsAvailable ? (
                <div>Quantity exceeds available stock; balance will floor at 0 {actStockPreview.item.unit}.</div>
              ) : actStockPreview.hitsReorder ? (
                <div>Will reach or drop below reorder point ({actStockPreview.item.reorderPoint.toLocaleString()} {actStockPreview.item.unit}).</div>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Application Rate">
              <input maxLength={48} value={aRate} onChange={(e) => setARate(e.target.value)} className={inputCls} placeholder="65 kg/ac" />
            </FieldLabel>
            <FieldLabel label="Operator">
              <input list="crop-workers-list" maxLength={80} value={aOperator} onChange={(e) => setAOperator(e.target.value)} className={inputCls} placeholder="Crew member" />
              <datalist id="crop-workers-list">
                {data.workers.map((w) => (
                  <option key={w.id} value={w.fullName} />
                ))}
              </datalist>
            </FieldLabel>
            <FieldLabel label="Machinery / Rig">
              <input list="crop-machinery-list" maxLength={80} value={aMachinery} onChange={(e) => setAMachinery(e.target.value)} className={inputCls} placeholder="Tractor / Sprayer" />
              <datalist id="crop-machinery-list">
                {data.machinery.map((m) => (
                  <option key={m.id} value={m.name} />
                ))}
              </datalist>
            </FieldLabel>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <FieldLabel label="PHI (days)">
              <input type="number" min="0" max="365" value={aPhi} onChange={(e) => setAPhi(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="REI (hours)">
              <input type="number" min="0" max="720" value={aRei} onChange={(e) => setARei(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Status">
              <select value={aStatus} onChange={(e) => setAStatus(e.target.value as CropActivityStatus)} className={inputCls}>
                <option value="planned">Planned</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </FieldLabel>
          </div>

          <FieldLabel label="Notes">
            <textarea maxLength={300} rows={2} value={aNotes} onChange={(e) => setANotes(e.target.value)} className={inputCls} placeholder="Weather conditions, wind speed, nozzle tips, calibration notes..." />
          </FieldLabel>
          <div className="flex items-center justify-between pt-2">
            <div className="text-xs font-mono text-[#516056]">
              Est. Cost: <strong className="text-[#141D17]">{formatCurrency(roundMoney((Number(aQty) || 0) * (Number(aUnitCost) || 0)), currency)}</strong>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setActModalOpen(false)} className={btnSecondaryCls}>Cancel</button>
              <button type="submit" className={btnPrimaryCls}>{editingAct ? 'Save changes' : 'Save operation'}</button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Scouting Modal */}
      <Modal
        open={scoutOpen}
        title={editingScout ? 'Edit Scouting Observation' : 'Log Scouting & Pest Observation'}
        onClose={() => {
          setScoutOpen(false);
          setEditingScout(null);
        }}
      >
        <form onSubmit={saveScouting} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Field Plot">
              <select disabled={Boolean(editingScout)} value={sFieldId} onChange={(e) => setSFieldId(e.target.value)} className={inputCls}>
                {data.fields.map((f) => (
                  <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Date">
              <input disabled={Boolean(editingScout)} required type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Pest / Disease / Weed Issue">
            <input disabled={Boolean(editingScout)} required maxLength={120} value={sIssue} onChange={(e) => setSIssue(e.target.value)} className={inputCls} placeholder="Fall armyworm larvae" />
          </FieldLabel>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Severity">
              <select value={sSeverity} onChange={(e) => setSSeverity(e.target.value as ScoutingSeverity)} className={inputCls}>
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Efficacy %">
              <input type="number" min="0" max="100" value={sEfficacy} onChange={(e) => setSEfficacy(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Status">
              <select value={sStatus} onChange={(e) => setSStatus(e.target.value as ScoutingStatus)} className={inputCls}>
                <option value="monitoring">Monitoring</option>
                <option value="treated">Treated</option>
                <option value="resolved">Resolved</option>
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <FieldLabel label="Deduct Input from Inventory (optional)">
                <select
                  value={sInvItemId}
                  onChange={(e) => {
                    setSInvItemId(e.target.value);
                    if (!e.target.value) setSInvQty('');
                  }}
                  className={inputCls}
                >
                  <option value="">None (log observation only)</option>
                  {sortedInventoryForCrops.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.quantity.toLocaleString()} {i.unit} · {i.category})
                    </option>
                  ))}
                </select>
              </FieldLabel>
            </div>
            <FieldLabel label={scoutStockPreview ? `Qty (${scoutStockPreview.item.unit})` : 'Qty Used'}>
              <input
                type="number"
                step="0.1"
                min="0"
                disabled={!sInvItemId}
                value={sInvQty}
                onChange={(e) => setSInvQty(e.target.value)}
                placeholder="0"
                className={`${inputCls} ${!sInvItemId ? 'bg-[#F6F8F6] text-[#7A887E]' : ''}`}
              />
            </FieldLabel>
          </div>
          {scoutStockPreview && scoutStockPreview.qtyNum > 0 ? (
            <div
              className={`text-xs rounded-lg px-3.5 py-2.5 border space-y-1 ${
                scoutStockPreview.exceedsAvailable || scoutStockPreview.hitsReorder
                  ? 'bg-[#FFFBEB] border-[#FEDF89] text-[#B46912]'
                  : 'bg-[#EEF5F0] border-[#CDE0D3] text-[#1E5C3A]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>Stock sync: <strong>{scoutStockPreview.item.name}</strong></span>
                <span className="font-mono tabular-nums font-medium">
                  {scoutStockPreview.item.quantity.toLocaleString()} → {scoutStockPreview.projected.toLocaleString()} {scoutStockPreview.item.unit}
                </span>
              </div>
              {scoutStockPreview.exceedsAvailable ? (
                <div>Requested quantity exceeds on-hand stock; balance will stop at 0 {scoutStockPreview.item.unit}.</div>
              ) : scoutStockPreview.hitsReorder ? (
                <div>At or below reorder threshold ({scoutStockPreview.item.reorderPoint.toLocaleString()} {scoutStockPreview.item.unit}).</div>
              ) : null}
            </div>
          ) : null}
          <FieldLabel label="Chemical / Bio Treatment Applied">
            <input maxLength={160} value={sTreatment} onChange={(e) => setSTreatment(e.target.value)} className={inputCls} placeholder="Spinosad organic foliar spray (0.8 L/ac)" />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setScoutOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingScout ? 'Save changes' : 'Save observation'}</button>
          </div>
        </form>
      </Modal>

      {/* Soil Test Modal */}
      <Modal
        open={soilOpen}
        title={editingSoil ? `Edit Soil Test — ${editingSoil.fieldName}` : 'Add Laboratory Soil Test'}
        onClose={() => setSoilOpen(false)}
      >
        <form onSubmit={saveSoilTest} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Field Plot">
              <select disabled={Boolean(editingSoil)} value={tFieldId} onChange={(e) => setTFieldId(e.target.value)} className={inputCls}>
                {data.fields.map((f) => (
                  <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Sample Date">
              <input required type="date" value={tDate} onChange={(e) => setTDate(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Lab Name">
              <input maxLength={80} value={tLab} onChange={(e) => setTLab(e.target.value)} className={inputCls} placeholder="Willamette AgriLab" />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <FieldLabel label="Depth (cm)">
              <input type="number" min="0" max="200" value={tDepth} onChange={(e) => setTDepth(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Soil pH">
              <input required type="number" step="0.1" min="0" max="14" value={tPh} onChange={(e) => setTPh(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Organic Matter (%)">
              <input type="number" step="0.1" min="0" max="100" value={tOm} onChange={(e) => setTOm(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Status">
              <select value={tStatus} onChange={(e) => setTStatus(e.target.value as SoilTestStatus)} className={inputCls}>
                <option value="optimal">Optimal</option>
                <option value="attention">Attention</option>
                <option value="deficient">Deficient</option>
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            <FieldLabel label="N (ppm)">
              <input type="number" min="0" value={tN} onChange={(e) => setTN(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="P (ppm)">
              <input type="number" min="0" value={tP} onChange={(e) => setTP(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="K (ppm)">
              <input type="number" min="0" value={tK} onChange={(e) => setTK(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="CEC">
              <input type="number" step="0.1" min="0" value={tCec} onChange={(e) => setTCec(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Moist %">
              <input type="number" min="0" max="100" value={tMoisture} onChange={(e) => setTMoisture(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="EC dS/m">
              <input type="number" step="0.1" min="0" value={tEc} onChange={(e) => setTEc(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Agronomy Recommendation">
            <input maxLength={240} value={tRec} onChange={(e) => setTRec(e.target.value)} className={inputCls} placeholder="Apply 0.8 tons/ac dolomitic lime before planting" />
          </FieldLabel>
          <FieldLabel label="Notes">
            <textarea maxLength={300} rows={2} value={tNotes} onChange={(e) => setTNotes(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSoilOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingSoil ? 'Save changes' : 'Save soil test'}</button>
          </div>
        </form>
      </Modal>

      {/* Harvest Modal */}
      <Modal open={harvestOpen} title="Log Harvest Yield" onClose={() => setHarvestOpen(false)}>
        <form onSubmit={saveHarvest} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Source Field">
              <select value={hFieldId} onChange={(e) => setHFieldId(e.target.value)} className={inputCls}>
                {data.fields.map((f) => (
                  <option key={f.id} value={f.id}>{f.code} — {f.crop}</option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Harvest Date">
              <input required type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          {harvestPhiWarning ? (
            <div className="flex items-start gap-2 rounded-lg border border-[#FEDF89] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#B46912]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>PHI Withdrawal Warning:</strong> {harvestPhiWarning.product} has a {harvestPhiWarning.phiDays}-day Pre-Harvest Interval. Earliest safe harvest date is <strong className="font-mono">{harvestPhiWarning.safeDate}</strong>.
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Weight (kg)">
              <input required type="number" min="0" step="1" value={hWeight} onChange={(e) => setHWeight(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Quality Grade">
              <select value={hGrade} onChange={(e) => setHGrade(e.target.value as HarvestGrade)} className={inputCls}>
                <option value="Grade A">Grade A</option>
                <option value="Grade B">Grade B</option>
                <option value="Organic">Organic</option>
                <option value="Feed">Feed</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Lot Code">
              <input required maxLength={48} value={hLotCode} onChange={(e) => setHLotCode(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Destination Storage Unit">
            <input list="crop-storage-list" maxLength={80} value={hStorage} onChange={(e) => setHStorage(e.target.value)} className={inputCls} placeholder="Silo 1 — Grain" />
            <datalist id="crop-storage-list">
              {data.storageUnits.map((u) => (
                <option key={u.id} value={u.name} />
              ))}
            </datalist>
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setHarvestOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>Save harvest</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
