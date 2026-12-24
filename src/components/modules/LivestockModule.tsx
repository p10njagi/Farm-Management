import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Banknote,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Plus,
  Search,
} from 'lucide-react';
import { exportToCsv } from '../../lib/csv';
import {
  GESTATION_DAYS,
  OPERATION_TYPE_META,
  OPERATION_TYPE_ORDER,
  PRODUCTION_CATEGORY_META,
  PRODUCTION_CATEGORY_ORDER,
  PRODUCTION_SESSION_LABELS,
  SALE_TYPE_LABELS,
  SESSION_LABELS,
  addDaysIso,
  computeAgeLabel,
  daysFromToday,
  formatProductionCategory,
  formatSaleType,
} from '../../lib/livestockMeta';
import { getPrimaryLinkedStock, roundMoney, roundQty, type StockSyncLink } from '../../lib/stockSync';
import { AnimalReportModal } from '../AnimalReportModal';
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
  type AnimalSale,
  type AnimalSalePaymentStatus,
  type AnimalSaleType,
  type BreedingEventType,
  type BreedingLog,
  type BreedingStatus,
  type CurrencyCode,
  type DailyAnimalLog,
  type DailyOperationType,
  type DailySession,
  type FarmDataBundle,
  type LivestockAnimal,
  type LivestockSpecies,
  type LivestockStatus,
  type ProductionCategory,
  type ProductionLog,
  type ProductionSession,
  type VetRecord,
  type VetRecordType,
} from '../../types/farm';

type LivestockTab = 'registry' | 'daily' | 'health' | 'breeding' | 'production' | 'sales' | 'guide';

const PASTURE_IMG = '/src/assets/images/dairy_livestock_pasture_1798015732490.jpg';

type LivestockCol =
  | 'livestock'
  | 'vetRecords'
  | 'breedingLogs'
  | 'productionLogs'
  | 'animalSales'
  | 'dailyAnimalLogs';

interface Props {
  data: FarmDataBundle;
  seeding: boolean;
  onLoadSampleLivestock: () => Promise<void>;
  createItem: (col: LivestockCol, id: string, payload: never) => Promise<boolean | undefined>;
  updateItem: (col: LivestockCol, id: string, patch: never) => Promise<boolean | undefined>;
  deleteItem: (col: LivestockCol, id: string) => Promise<boolean | undefined>;
  createWithInventorySync: (
    col: LivestockCol,
    id: string,
    payload: never,
    stockLink?: StockSyncLink | null
  ) => Promise<boolean | undefined>;
  updateWithInventorySync: (
    col: LivestockCol,
    id: string,
    patch: never,
    stockLink?: StockSyncLink | null
  ) => Promise<boolean | undefined>;
  deleteWithInventoryReversal: (col: LivestockCol, id: string) => Promise<boolean | undefined>;
  recordAnimalSale: (args: {
    sale: Omit<AnimalSale, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'postedToLedger'>;
    animal: LivestockAnimal;
    markSold: boolean;
    postToLedger: boolean;
  }) => Promise<boolean | undefined>;
  postAnimalSaleToLedger: (sale: AnimalSale) => Promise<boolean | undefined>;
}

export function LivestockModule({
  data,
  seeding,
  onLoadSampleLivestock,
  createItem,
  updateItem,
  deleteItem,
  createWithInventorySync,
  updateWithInventorySync,
  deleteWithInventoryReversal,
  recordAnimalSale,
  postAnimalSaleToLedger,
}: Props) {
  const [tab, setTab] = useState<LivestockTab>('registry');
  const currency: CurrencyCode = data.profile?.currency || 'USD';

  // Filters
  const [search, setSearch] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState<'all' | LivestockSpecies>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LivestockStatus>('all');
  const [vetFilter, setVetFilter] = useState<'all' | VetRecordType>('all');
  const [prodFilter, setProdFilter] = useState<'all' | ProductionCategory>('all');
  const [prodAnimalFilter, setProdAnimalFilter] = useState<string>('all');
  const [saleSearch, setSaleSearch] = useState('');
  const [saleTypeFilter, setSaleTypeFilter] = useState<'all' | AnimalSaleType>('all');
  const [saleStatusFilter, setSaleStatusFilter] = useState<'all' | AnimalSalePaymentStatus>('all');
  const [dailySearch, setDailySearch] = useState('');
  const [dailyAnimalFilter, setDailyAnimalFilter] = useState<string>('all');
  const [dailyOpFilter, setDailyOpFilter] = useState<'all' | DailyOperationType>('all');
  const [dailySessionFilter, setDailySessionFilter] = useState<'all' | DailySession>('all');

  // Detail inspector & full report
  const [detailAnimalId, setDetailAnimalId] = useState<string | null>(null);
  const [reportAnimalId, setReportAnimalId] = useState<string | null>(null);
  const detailAnimal = useMemo(
    () => data.livestock.find((a) => a.id === detailAnimalId) ?? null,
    [data.livestock, detailAnimalId]
  );
  const reportAnimal = useMemo(
    () => data.livestock.find((a) => a.id === reportAnimalId) ?? null,
    [data.livestock, reportAnimalId]
  );

  // Modals
  const [animalOpen, setAnimalOpen] = useState(false);
  const [editingAnimal, setEditingAnimal] = useState<LivestockAnimal | null>(null);
  const [vetOpen, setVetOpen] = useState(false);
  const [editingVet, setEditingVet] = useState<VetRecord | null>(null);
  const [breedOpen, setBreedOpen] = useState(false);
  const [editingBreed, setEditingBreed] = useState<BreedingLog | null>(null);
  const [prodOpen, setProdOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<ProductionLog | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<AnimalSale | null>(null);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [editingDaily, setEditingDaily] = useState<DailyAnimalLog | null>(null);

  // Animal form
  const [tagId, setTagId] = useState('');
  const [aName, setAName] = useState('');
  const [species, setSpecies] = useState<LivestockSpecies>('cattle');
  const [breed, setBreed] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [weightKg, setWeightKg] = useState('550');
  const [pedigree, setPedigree] = useState('');
  const [location, setLocation] = useState('');
  const [headCount, setHeadCount] = useState('1');
  const [aStatus, setAStatus] = useState<LivestockStatus>('healthy');

  // Vet form
  const [vAnimalId, setVAnimalId] = useState('');
  const [vType, setVType] = useState<VetRecordType>('vaccination');
  const [vTreatment, setVTreatment] = useState('');
  const [vDate, setVDate] = useState(todayIso());
  const [vNextDate, setVNextDate] = useState('');
  const [vVet, setVVet] = useState('');
  const [vNotes, setVNotes] = useState('');
  const [vAutoQuarantine, setVAutoQuarantine] = useState(true);

  // Breeding form
  const [bAnimalId, setBAnimalId] = useState('');
  const [bEvent, setBEvent] = useState<BreedingEventType>('insemination');
  const [bDate, setBDate] = useState(todayIso());
  const [bSire, setBSire] = useState('');
  const [bDue, setBDue] = useState('');
  const [bStatus, setBStatus] = useState<BreedingStatus>('monitoring');
  const [bNotes, setBNotes] = useState('');

  // Production form
  const [pCat, setPCat] = useState<ProductionCategory>('milk');
  const [pDate, setPDate] = useState(todayIso());
  const [pQty, setPQty] = useState('');
  const [pUnit, setPUnit] = useState('L');
  const [pGroup, setPGroup] = useState('Milking Herd Group A');
  const [pAnimalId, setPAnimalId] = useState('');
  const [pCycleLabel, setPCycleLabel] = useState('');
  const [pSession, setPSession] = useState<ProductionSession>('full_day');
  const [pUnitPrice, setPUnitPrice] = useState('0');
  const [pNotes, setPNotes] = useState('');

  // Animal sale form
  const [sAnimalId, setSAnimalId] = useState('');
  const [sDate, setSDate] = useState(todayIso());
  const [sType, setSType] = useState<AnimalSaleType>('live_weight');
  const [sHeadSold, setSHeadSold] = useState('1');
  const [sLiveKg, setSLiveKg] = useState('');
  const [sCarcassKg, setSCarcassKg] = useState('');
  const [sPricePerKg, setSPricePerKg] = useState('');
  const [sPriceMode, setSPriceMode] = useState<'live' | 'carcass' | 'flat'>('live');
  const [sTotalManual, setSTotalManual] = useState('');
  const [sBuyer, setSBuyer] = useState('');
  const [sPayStatus, setSPayStatus] = useState<AnimalSalePaymentStatus>('paid');
  const [sMarkSold, setSMarkSold] = useState(true);
  const [sPostToGl, setSPostToGl] = useState(true);
  const [sNotes, setSNotes] = useState('');

  // Daily ops / dairy ration form
  const [dAnimalId, setDAnimalId] = useState('');
  const [dDate, setDDate] = useState(todayIso());
  const [dOpType, setDOpType] = useState<DailyOperationType>('ration_feeding');
  const [dSession, setDSession] = useState<DailySession>('morning');
  const [dItemName, setDItemName] = useState('High-Yield Dairy TMR');
  const [dQty, setDQty] = useState('');
  const [dUnit, setDUnit] = useState('kg');
  const [dUnitCost, setDUnitCost] = useState('0.58');
  const [dOperator, setDOperator] = useState('');
  const [dNotes, setDNotes] = useState('');
  const [dInvItemId, setDInvItemId] = useState('');

  const sortedInventoryForDaily = useMemo(() => {
    const rank = (cat: string) => (cat === 'feed' ? 0 : cat === 'pesticide' ? 2 : 1);
    return [...data.inventoryItems].sort((a, b) => rank(a.category) - rank(b.category) || a.name.localeCompare(b.name));
  }, [data.inventoryItems]);

  const dailyLinkedPreview = useMemo(() => {
    if (!dInvItemId) return null;
    const item = data.inventoryItems.find((i) => i.id === dInvItemId);
    if (!item) return null;
    const qtyNum = Number(dQty) > 0 ? roundQty(Number(dQty)) : 0;
    const prevLink = editingDaily ? getPrimaryLinkedStock(data.inventoryMovements, editingDaily.id) : null;
    const prevForSameItem = prevLink && prevLink.itemId === dInvItemId ? prevLink.deductedQty : 0;
    const netChange = roundQty(prevForSameItem - qtyNum); // negative = additional deduction
    const projected = Math.max(0, roundQty(item.quantity + netChange));
    const exceedsAvailable = item.quantity + netChange < 0;
    const hitsReorder = projected <= item.reorderPoint;
    return { item, qtyNum, netChange, projected, exceedsAvailable, hitsReorder };
  }, [dInvItemId, dQty, editingDaily, data.inventoryItems, data.inventoryMovements]);

  // KPI calculations
  const kpis = useMemo(() => {
    const activeAnimals = data.livestock.filter((a) => a.status !== 'sold');
    const totalHead = activeAnimals.reduce((s, a) => s + a.headCount, 0);
    const speciesCount = new Set(activeAnimals.map((a) => a.species)).size;
    const watchlist = activeAnimals.filter(
      (a) => a.status === 'quarantine' || a.status === 'monitoring'
    ).length;
    const quarantineCount = activeAnimals.filter((a) => a.status === 'quarantine').length;
    const dueSoonVet = data.vetRecords.filter((v) => {
      const d = daysFromToday(v.nextDueDate);
      return d !== null && d <= 30;
    }).length;
    const activePregnancies = data.breedingLogs.filter(
      (b) =>
        b.status !== 'completed' &&
        (b.eventType === 'confirmed_pregnant' || b.eventType === 'insemination')
    ).length;

    const milkLogs = data.productionLogs.filter((p) => p.category === 'milk');
    const avgMilk =
      milkLogs.length > 0
        ? milkLogs.reduce((s, p) => s + p.quantity, 0) / milkLogs.length
        : 0;
    const eggLogs = data.productionLogs.filter((p) => p.category === 'eggs');
    const avgEggs =
      eggLogs.length > 0
        ? eggLogs.reduce((s, p) => s + p.quantity, 0) / eggLogs.length
        : 0;
    const layerHead = activeAnimals
      .filter((a) => a.species === 'poultry')
      .reduce((s, a) => s + a.headCount, 0);
    const layRate = layerHead > 0 && avgEggs > 0 ? Math.round((avgEggs / layerHead) * 1000) / 10 : 0;

    return {
      totalHead,
      speciesCount,
      watchlist,
      quarantineCount,
      dueSoonVet,
      activePregnancies,
      avgMilk,
      avgEggs,
      layRate,
    };
  }, [data]);

  const filteredAnimals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.livestock.filter((a) => {
      if (speciesFilter !== 'all' && a.species !== speciesFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.tagId.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.breed.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q) ||
        a.pedigree.toLowerCase().includes(q)
      );
    });
  }, [data.livestock, search, speciesFilter, statusFilter]);

  const filteredVet = useMemo(() => {
    return [...data.vetRecords]
      .filter((v) => (vetFilter === 'all' ? true : v.recordType === vetFilter))
      .sort((a, b) => (a.nextDueDate || '9999').localeCompare(b.nextDueDate || '9999'));
  }, [data.vetRecords, vetFilter]);

  const sortedBreeding = useMemo(() => {
    return [...data.breedingLogs].sort((a, b) =>
      (a.expectedDueDate || a.eventDate).localeCompare(b.expectedDueDate || b.eventDate)
    );
  }, [data.breedingLogs]);

  const filteredProd = useMemo(() => {
    return [...data.productionLogs]
      .filter((p) => (prodFilter === 'all' ? true : p.category === prodFilter))
      .filter((p) => {
        if (prodAnimalFilter === 'all') return true;
        if (prodAnimalFilter === 'unlinked') return !p.animalId;
        return p.animalId === prodAnimalFilter;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.productionLogs, prodFilter, prodAnimalFilter]);

  const prodSummary = useMemo(() => {
    const totalValue = filteredProd.reduce(
      (sum, p) => sum + (p.totalValue ?? p.quantity * (p.unitPrice || 0)),
      0
    );
    const periodicCount = filteredProd.filter(
      (p) => PRODUCTION_CATEGORY_META[p.category]?.isPeriodic || p.session === 'periodic'
    ).length;
    const beefKg = filteredProd
      .filter((p) => p.category === 'beef_meat')
      .reduce((sum, p) => sum + p.quantity, 0);
    const woolKg = filteredProd
      .filter((p) => p.category === 'wool')
      .reduce((sum, p) => sum + p.quantity, 0);
    return { totalValue, periodicCount, beefKg, woolKg };
  }, [filteredProd]);

  const filteredSales = useMemo(() => {
    const q = saleSearch.trim().toLowerCase();
    return [...data.animalSales]
      .filter((s) => (saleTypeFilter === 'all' ? true : s.saleType === saleTypeFilter))
      .filter((s) => (saleStatusFilter === 'all' ? true : s.paymentStatus === saleStatusFilter))
      .filter((s) =>
        !q
          ? true
          : `${s.animalTag} ${s.animalName} ${s.buyer} ${s.notes}`.toLowerCase().includes(q)
      )
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  }, [data.animalSales, saleSearch, saleTypeFilter, saleStatusFilter]);

  const salesKpis = useMemo(() => {
    const headSold = filteredSales.reduce((s, r) => s + r.headSold, 0);
    const totalLiveKg = filteredSales.reduce((s, r) => s + r.liveWeightKg, 0);
    const totalCarcassKg = filteredSales.reduce((s, r) => s + r.carcassWeightKg, 0);
    const totalRevenue = filteredSales.reduce((s, r) => s + r.totalAmount, 0);
    const carcassRows = filteredSales.filter((r) => r.liveWeightKg > 0 && r.carcassWeightKg > 0);
    const avgDressing =
      carcassRows.length > 0
        ? carcassRows.reduce((s, r) => s + r.dressingPct, 0) / carcassRows.length
        : 0;
    const unpostedCount = filteredSales.filter((r) => !r.postedToLedger).length;
    const unpostedValue = filteredSales
      .filter((r) => !r.postedToLedger)
      .reduce((s, r) => s + r.totalAmount, 0);
    const avgPriceKg =
      totalCarcassKg > 0 && totalLiveKg === 0
        ? totalRevenue / totalCarcassKg
        : totalLiveKg > 0
          ? totalRevenue / totalLiveKg
          : 0;
    return {
      headSold,
      totalLiveKg,
      totalCarcassKg,
      totalRevenue,
      avgDressing,
      avgPriceKg,
      unpostedCount,
      unpostedValue,
    };
  }, [filteredSales]);

  const saleCalc = useMemo(() => {
    const live = Number(sLiveKg) || 0;
    const carcass = Number(sCarcassKg) || 0;
    const price = Number(sPricePerKg) || 0;
    const dressingPct = live > 0 && carcass > 0 ? Math.round((carcass / live) * 1000) / 10 : 0;
    const totalAmount =
      sPriceMode === 'flat'
        ? Number(sTotalManual) || 0
        : sPriceMode === 'carcass'
          ? roundMoney(carcass * price)
          : roundMoney(live * price);
    const effectivePricePerKg =
      sPriceMode === 'flat'
        ? carcass > 0
          ? roundMoney(totalAmount / carcass)
          : live > 0
            ? roundMoney(totalAmount / live)
            : 0
        : roundMoney(price);
    return { live, carcass, dressingPct, totalAmount, effectivePricePerKg };
  }, [sLiveKg, sCarcassKg, sPricePerKg, sPriceMode, sTotalManual]);

  const milkChart = useMemo(
    () =>
      [...data.productionLogs]
        .filter((p) => p.category === 'milk')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.productionLogs]
  );

  const eggChart = useMemo(
    () =>
      [...data.productionLogs]
        .filter((p) => p.category === 'eggs')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.productionLogs]
  );

  const detailVet = useMemo(
    () =>
      detailAnimal
        ? data.vetRecords
            .filter((v) => v.animalId === detailAnimal.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [data.vetRecords, detailAnimal]
  );

  const detailBreeding = useMemo(
    () =>
      detailAnimal
        ? data.breedingLogs
            .filter((b) => b.animalId === detailAnimal.id)
            .sort((a, b) => b.eventDate.localeCompare(a.eventDate))
        : [],
    [data.breedingLogs, detailAnimal]
  );

  const detailDailyLogs = useMemo(
    () =>
      detailAnimal
        ? data.dailyAnimalLogs
            .filter((d) => d.animalId === detailAnimal.id)
            .sort((a, b) => b.date.localeCompare(a.date) || a.session.localeCompare(b.session))
        : [],
    [data.dailyAnimalLogs, detailAnimal]
  );

  const animalById = useMemo(() => {
    const map = new Map<string, LivestockAnimal>();
    for (const a of data.livestock) map.set(a.id, a);
    return map;
  }, [data.livestock]);

  const filteredDaily = useMemo(() => {
    const q = dailySearch.trim().toLowerCase();
    return [...data.dailyAnimalLogs]
      .filter((d) => {
        if (dailyAnimalFilter !== 'all' && d.animalId !== dailyAnimalFilter) return false;
        if (dailyOpFilter !== 'all' && d.operationType !== dailyOpFilter) return false;
        if (dailySessionFilter !== 'all' && d.session !== dailySessionFilter) return false;
        if (!q) return true;
        const aniName = animalById.get(d.animalId)?.name?.toLowerCase() || '';
        return (
          d.animalTag.toLowerCase().includes(q) ||
          aniName.includes(q) ||
          d.itemName.toLowerCase().includes(q) ||
          d.operator.toLowerCase().includes(q) ||
          d.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.session.localeCompare(b.session));
  }, [data.dailyAnimalLogs, dailyAnimalFilter, dailyOpFilter, dailySessionFilter, dailySearch, animalById]);

  const dailySummary = useMemo(() => {
    const rationKg = filteredDaily
      .filter((d) => d.operationType === 'ration_feeding')
      .reduce((s, d) => s + d.quantity, 0);
    const milkL = filteredDaily
      .filter((d) => d.operationType === 'milking')
      .reduce((s, d) => s + d.quantity, 0);
    const totalCost = filteredDaily.reduce((s, d) => s + d.quantity * d.unitCost, 0);
    const uniqueAnimals = new Set(filteredDaily.map((d) => d.animalId)).size;

    const byAnimal = new Map<string, { label: string; milkL: number; rationKg: number; cost: number }>();
    for (const d of filteredDaily) {
      const ani = animalById.get(d.animalId);
      const label = ani ? ani.name : d.animalTag;
      const entry = byAnimal.get(d.animalId) ?? { label, milkL: 0, rationKg: 0, cost: 0 };
      if (d.operationType === 'milking') entry.milkL += d.quantity;
      if (d.operationType === 'ration_feeding') entry.rationKg += d.quantity;
      entry.cost += d.quantity * d.unitCost;
      byAnimal.set(d.animalId, entry);
    }

    const comparisonChart = Array.from(byAnimal.values())
      .filter((x) => x.milkL > 0 || (x.rationKg > 0 && x.rationKg < 250))
      .map((x) => ({
        ...x,
        milkL: Math.round(x.milkL * 10) / 10,
        rationKg: Math.round(x.rationKg * 10) / 10,
        cost: Math.round(x.cost * 100) / 100,
      }))
      .slice(0, 8);

    return { rationKg, milkL, totalCost, uniqueAnimals, comparisonChart };
  }, [filteredDaily, animalById]);

  // Open modal helpers
  const openAddAnimal = () => {
    setEditingAnimal(null);
    setTagId('');
    setAName('');
    setSpecies('cattle');
    setBreed('');
    setBirthDate('');
    setWeightKg('550');
    setPedigree('');
    setLocation('');
    setHeadCount('1');
    setAStatus('healthy');
    setAnimalOpen(true);
  };

  const openEditAnimal = (a: LivestockAnimal) => {
    setEditingAnimal(a);
    setTagId(a.tagId);
    setAName(a.name);
    setSpecies(a.species);
    setBreed(a.breed);
    setBirthDate(a.birthDate);
    setWeightKg(String(a.weightKg));
    setPedigree(a.pedigree);
    setLocation(a.location);
    setHeadCount(String(a.headCount));
    setAStatus(a.status);
    setAnimalOpen(true);
  };

  const openAddVet = (animalId?: string) => {
    setEditingVet(null);
    setVAnimalId(animalId || data.livestock[0]?.id || '');
    setVType('vaccination');
    setVTreatment('');
    setVDate(todayIso());
    setVNextDate('');
    setVVet('');
    setVNotes('');
    setVAutoQuarantine(true);
    setVetOpen(true);
  };

  const openEditVet = (v: VetRecord) => {
    setEditingVet(v);
    setVAnimalId(v.animalId);
    setVType(v.recordType);
    setVTreatment(v.treatment);
    setVDate(v.date);
    setVNextDate(v.nextDueDate);
    setVVet(v.vetName);
    setVNotes(v.notes);
    setVetOpen(true);
  };

  const openAddBreed = (animalId?: string) => {
    const id = animalId || data.livestock[0]?.id || '';
    const ani = data.livestock.find((a) => a.id === id);
    const evDate = todayIso();
    setEditingBreed(null);
    setBAnimalId(id);
    setBEvent('insemination');
    setBDate(evDate);
    setBSire('');
    setBDue(ani ? addDaysIso(evDate, GESTATION_DAYS[ani.species]) : '');
    setBStatus('scheduled');
    setBNotes('');
    setBreedOpen(true);
  };

  const openEditBreed = (b: BreedingLog) => {
    setEditingBreed(b);
    setBAnimalId(b.animalId);
    setBEvent(b.eventType);
    setBDate(b.eventDate);
    setBSire(b.sire);
    setBDue(b.expectedDueDate);
    setBStatus(b.status);
    setBNotes(b.notes);
    setBreedOpen(true);
  };

  const openAddProd = (animalId?: string) => {
    const ani = animalId ? data.livestock.find((a) => a.id === animalId) : undefined;
    setEditingProd(null);
    setPCat('milk');
    setPDate(todayIso());
    setPQty('');
    setPUnit('L');
    setPAnimalId(ani?.id || '');
    setPGroup(ani?.name || data.livestock.find((a) => a.species === 'cattle')?.name || 'Milking Herd');
    setPCycleLabel('');
    setPSession('full_day');
    setPUnitPrice('0');
    setPNotes('');
    setProdOpen(true);
  };

  const openEditProd = (p: ProductionLog) => {
    setEditingProd(p);
    setPCat(p.category);
    setPDate(p.date);
    setPQty(String(p.quantity));
    setPUnit(p.unit);
    setPAnimalId(p.animalId || '');
    setPGroup(p.animalGroup);
    setPCycleLabel(p.cycleLabel || '');
    setPSession(p.session || PRODUCTION_CATEGORY_META[p.category]?.defaultSession || 'full_day');
    setPUnitPrice(String(p.unitPrice ?? 0));
    setPNotes(p.notes);
    setProdOpen(true);
  };

  const openAddSale = (animalId?: string) => {
    const candidates = data.livestock.filter((a) => a.status !== 'sold');
    const ani =
      (animalId ? data.livestock.find((a) => a.id === animalId) : undefined) ||
      candidates[0] ||
      data.livestock[0];
    setEditingSale(null);
    setSAnimalId(ani?.id || '');
    setSDate(todayIso());
    setSType('live_weight');
    setSHeadSold('1');
    setSLiveKg(ani ? String(ani.weightKg || '') : '');
    setSCarcassKg('');
    setSPricePerKg('');
    setSPriceMode('live');
    setSTotalManual('');
    setSBuyer('');
    setSPayStatus('paid');
    setSMarkSold(true);
    setSPostToGl(true);
    setSNotes('');
    setSaleOpen(true);
  };

  const openEditSale = (s: AnimalSale) => {
    setEditingSale(s);
    setSAnimalId(s.animalId);
    setSDate(s.saleDate);
    setSType(s.saleType);
    setSHeadSold(String(s.headSold));
    setSLiveKg(String(s.liveWeightKg || ''));
    setSCarcassKg(String(s.carcassWeightKg || ''));
    setSPricePerKg(String(s.pricePerKg || ''));
    setSPriceMode(s.carcassWeightKg > 0 ? 'carcass' : s.liveWeightKg > 0 ? 'live' : 'flat');
    setSTotalManual(String(s.totalAmount || ''));
    setSBuyer(s.buyer);
    setSPayStatus(s.paymentStatus);
    setSMarkSold(false);
    setSPostToGl(s.postedToLedger);
    setSNotes(s.notes);
    setSaleOpen(true);
  };

  const openAddDaily = (animalId?: string) => {
    setEditingDaily(null);
    setDAnimalId(animalId || (dailyAnimalFilter !== 'all' ? dailyAnimalFilter : '') || data.livestock[0]?.id || '');
    setDDate(todayIso());
    setDOpType('ration_feeding');
    setDSession('morning');
    setDItemName(OPERATION_TYPE_META.ration_feeding.defaultItem);
    setDQty('');
    setDUnit(OPERATION_TYPE_META.ration_feeding.defaultUnit);
    setDUnitCost('0.58');
    setDOperator(data.profile?.displayName || '');
    setDNotes('');
    setDInvItemId('');
    setDailyOpen(true);
  };

  const openEditDaily = (d: DailyAnimalLog) => {
    setEditingDaily(d);
    setDAnimalId(d.animalId);
    setDDate(d.date);
    setDOpType(d.operationType);
    setDSession(d.session);
    setDItemName(d.itemName);
    setDQty(String(d.quantity));
    setDUnit(d.unit);
    setDUnitCost(String(d.unitCost));
    setDOperator(d.operator);
    setDNotes(d.notes);
    const linked = getPrimaryLinkedStock(data.inventoryMovements, d.id);
    setDInvItemId(linked?.itemId || '');
    setDailyOpen(true);
  };

  // Save handlers
  const saveAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAnimal) {
      await updateItem(
        'livestock',
        editingAnimal.id,
        {
          name: clampStr(aName, 80),
          breed: clampStr(breed, 80),
          weightKg: clampNum(Number(weightKg), 0, 5000),
          pedigree: clampStr(pedigree, 120),
          location: clampStr(location, 80),
          headCount: clampNum(Number(headCount), 1, 100000),
        } as never
      );
      if (aStatus !== editingAnimal.status) {
        await updateItem('livestock', editingAnimal.id, { status: aStatus } as never);
      }
    } else {
      await createItem(
        'livestock',
        makeId('ani'),
        {
          tagId: clampStr(tagId, 48),
          name: clampStr(aName, 80),
          species,
          breed: clampStr(breed, 80),
          birthDate: safeDate(birthDate),
          weightKg: clampNum(Number(weightKg), 0, 5000),
          pedigree: clampStr(pedigree, 120),
          location: clampStr(location, 80),
          status: aStatus,
          headCount: clampNum(Number(headCount), 1, 100000),
        } as never
      );
    }
    setAnimalOpen(false);
  };

  const saveVet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingVet) {
      await updateItem(
        'vetRecords',
        editingVet.id,
        {
          nextDueDate: safeDate(vNextDate),
          vetName: clampStr(vVet, 80),
          notes: clampStr(vNotes, 300),
        } as never
      );
    } else {
      const animal = data.livestock.find((a) => a.id === vAnimalId) || data.livestock[0];
      if (!animal) return;
      await createItem(
        'vetRecords',
        makeId('vet'),
        {
          animalId: animal.id,
          animalTag: clampStr(animal.tagId, 48),
          recordType: vType,
          treatment: clampStr(vTreatment, 140),
          date: safeDate(vDate),
          nextDueDate: safeDate(vNextDate),
          vetName: clampStr(vVet, 80),
          notes: clampStr(vNotes, 300),
        } as never
      );
      if (vType === 'quarantine' && vAutoQuarantine && animal.status !== 'quarantine') {
        await updateItem('livestock', animal.id, { status: 'quarantine' } as never);
      }
    }
    setVetOpen(false);
  };

  const saveBreeding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingBreed) {
      await updateItem(
        'breedingLogs',
        editingBreed.id,
        {
          status: bStatus,
          expectedDueDate: safeDate(bDue),
          notes: clampStr(bNotes, 300),
        } as never
      );
    } else {
      const animal = data.livestock.find((a) => a.id === bAnimalId) || data.livestock[0];
      if (!animal) return;
      await createItem(
        'breedingLogs',
        makeId('brd'),
        {
          animalId: animal.id,
          animalTag: clampStr(animal.tagId, 48),
          eventType: bEvent,
          eventDate: safeDate(bDate),
          sire: clampStr(bSire, 80),
          expectedDueDate: safeDate(bDue),
          status: bStatus,
          notes: clampStr(bNotes, 300),
        } as never
      );
    }
    setBreedOpen(false);
  };

  const saveProduction = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = clampNum(Number(pQty), 0, 1000000);
    const priceNum = clampNum(roundMoney(Number(pUnitPrice) || 0), 0, 1000000);
    const valNum = clampNum(roundMoney(qtyNum * priceNum), 0, 100000000);
    if (editingProd) {
      await updateItem(
        'productionLogs',
        editingProd.id,
        {
          quantity: qtyNum,
          unitPrice: priceNum,
          totalValue: valNum,
          cycleLabel: clampStr(pCycleLabel, 80),
          session: pSession,
          notes: clampStr(pNotes, 300),
        } as never
      );
    } else {
      const linkedAnimal = pAnimalId ? data.livestock.find((a) => a.id === pAnimalId) : undefined;
      await createItem(
        'productionLogs',
        makeId('prd'),
        {
          category: pCat,
          date: safeDate(pDate) || todayIso(),
          quantity: qtyNum,
          unit: clampStr(pUnit || PRODUCTION_CATEGORY_META[pCat].defaultUnit, 24),
          animalGroup: clampStr(pGroup || linkedAnimal?.name || 'Herd', 80),
          animalId: linkedAnimal?.id || '',
          animalTag: clampStr(linkedAnimal?.tagId || '', 48),
          cycleLabel: clampStr(pCycleLabel, 80),
          session: pSession,
          unitPrice: priceNum,
          totalValue: valNum,
          notes: clampStr(pNotes, 300),
        } as never
      );
    }
    setProdOpen(false);
  };

  const saveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saleCalc.totalAmount <= 0) return;
    if (editingSale) {
      if (editingSale.postedToLedger) {
        await updateItem(
          'animalSales',
          editingSale.id,
          {
            paymentStatus: sPayStatus,
            notes: clampStr(sNotes, 300),
          } as never
        );
      } else {
        await updateItem(
          'animalSales',
          editingSale.id,
          {
            saleDate: safeDate(sDate) || todayIso(),
            saleType: sType,
            headSold: Math.max(1, Math.round(clampNum(Number(sHeadSold) || 1, 1, 100000))),
            liveWeightKg: clampNum(roundQty(saleCalc.live), 0, 1000000),
            carcassWeightKg: clampNum(roundQty(saleCalc.carcass), 0, 1000000),
            dressingPct: clampNum(saleCalc.dressingPct, 0, 100),
            pricePerKg: clampNum(saleCalc.effectivePricePerKg, 0, 1000000),
            totalAmount: clampNum(roundMoney(saleCalc.totalAmount), 0.01, 100000000),
            buyer: clampStr(sBuyer, 100),
            paymentStatus: sPayStatus,
            postedToLedger: false,
            notes: clampStr(sNotes, 300),
          } as never
        );
      }
      setSaleOpen(false);
      return;
    }

    const animal = data.livestock.find((a) => a.id === sAnimalId);
    if (!animal) return;
    const ok = await recordAnimalSale({
      animal,
      markSold: sMarkSold,
      postToLedger: sPostToGl,
      sale: {
        animalId: animal.id,
        animalTag: animal.tagId,
        animalName: animal.name,
        species: animal.species,
        saleDate: safeDate(sDate) || todayIso(),
        saleType: sType,
        headSold: Math.max(1, Math.round(clampNum(Number(sHeadSold) || 1, 1, 100000))),
        liveWeightKg: saleCalc.live,
        carcassWeightKg: saleCalc.carcass,
        dressingPct: saleCalc.dressingPct,
        pricePerKg: saleCalc.effectivePricePerKg,
        totalAmount: saleCalc.totalAmount,
        buyer: sBuyer,
        paymentStatus: sPayStatus,
        notes: sNotes,
      },
    });
    if (ok) setSaleOpen(false);
  };

  const saveDailyLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = clampNum(Number(dQty), 0, 100000);
    const cleanDate = safeDate(dDate) || editingDaily?.date || todayIso();
    const opLabel = OPERATION_TYPE_META[dOpType].label;

    if (editingDaily) {
      const ani = data.livestock.find((a) => a.id === editingDaily.animalId);
      const stockLink: StockSyncLink | null =
        dInvItemId && qtyNum > 0
          ? {
              itemId: dInvItemId,
              qty: qtyNum,
              sourceModule: 'livestock',
              sourceLabel: `${editingDaily.animalTag} · ${ani?.name || editingDaily.animalTag} (${opLabel})`,
              date: cleanDate,
              notes: clampStr(dNotes, 300),
            }
          : null;
      await updateWithInventorySync(
        'dailyAnimalLogs',
        editingDaily.id,
        {
          date: cleanDate,
          operationType: dOpType,
          session: dSession,
          itemName: clampStr(dItemName, 100),
          quantity: qtyNum,
          unit: clampStr(dUnit, 24),
          unitCost: clampNum(Number(dUnitCost), 0, 10000),
          operator: clampStr(dOperator, 80),
          notes: clampStr(dNotes, 300),
        } as never,
        stockLink
      );
    } else {
      const animal = data.livestock.find((a) => a.id === dAnimalId) || data.livestock[0];
      if (!animal) return;
      const newId = makeId('dal');
      const stockLink: StockSyncLink | null =
        dInvItemId && qtyNum > 0
          ? {
              itemId: dInvItemId,
              qty: qtyNum,
              sourceModule: 'livestock',
              sourceLabel: `${animal.tagId} · ${animal.name} (${opLabel})`,
              date: cleanDate,
              notes: clampStr(dNotes, 300),
            }
          : null;
      await createWithInventorySync(
        'dailyAnimalLogs',
        newId,
        {
          animalId: animal.id,
          animalTag: clampStr(animal.tagId, 48),
          date: cleanDate,
          operationType: dOpType,
          session: dSession,
          itemName: clampStr(dItemName, 100),
          quantity: qtyNum,
          unit: clampStr(dUnit, 24),
          unitCost: clampNum(Number(dUnitCost), 0, 10000),
          operator: clampStr(dOperator, 80),
          notes: clampStr(dNotes, 300),
        } as never,
        stockLink
      );
    }
    setDailyOpen(false);
  };

  const handleAutoCalcDueDate = () => {
    const ani = data.livestock.find((a) => a.id === bAnimalId);
    if (!ani || !bDate) return;
    setBDue(addDaysIso(bDate, GESTATION_DAYS[ani.species]));
  };

  const exportCurrentCsv = () => {
    if (tab === 'registry') {
      exportToCsv('livestock-registry', filteredAnimals as unknown as Record<string, unknown>[], [
        { key: 'tagId', label: 'Tag ID' },
        { key: 'name', label: 'Name / Group' },
        { key: 'species', label: 'Species' },
        { key: 'breed', label: 'Breed' },
        { key: 'headCount', label: 'Head Count' },
        { key: 'weightKg', label: 'Avg Weight (kg)' },
        { key: 'birthDate', label: 'Birth Date' },
        { key: 'location', label: 'Location' },
        { key: 'status', label: 'Status' },
        { key: 'pedigree', label: 'Pedigree' },
      ]);
    } else if (tab === 'health') {
      exportToCsv('veterinary-records', filteredVet as unknown as Record<string, unknown>[], [
        { key: 'animalTag', label: 'Tag ID' },
        { key: 'recordType', label: 'Type' },
        { key: 'treatment', label: 'Treatment' },
        { key: 'date', label: 'Date' },
        { key: 'nextDueDate', label: 'Next Due' },
        { key: 'vetName', label: 'Veterinarian' },
        { key: 'notes', label: 'Notes' },
      ]);
    } else if (tab === 'breeding') {
      exportToCsv('breeding-logs', sortedBreeding as unknown as Record<string, unknown>[], [
        { key: 'animalTag', label: 'Tag ID' },
        { key: 'eventType', label: 'Event' },
        { key: 'eventDate', label: 'Event Date' },
        { key: 'sire', label: 'Sire' },
        { key: 'expectedDueDate', label: 'Expected Due Date' },
        { key: 'status', label: 'Status' },
        { key: 'notes', label: 'Notes' },
      ]);
    } else if (tab === 'daily') {
      exportToCsv(
        'daily-animal-operations',
        filteredDaily.map((d) => ({
          ...d,
          animalName: animalById.get(d.animalId)?.name || '',
          operationLabel: OPERATION_TYPE_META[d.operationType].label,
          sessionLabel: SESSION_LABELS[d.session],
          totalCost: (d.quantity * d.unitCost).toFixed(2),
        })) as unknown as Record<string, unknown>[],
        [
          { key: 'date', label: 'Date' },
          { key: 'sessionLabel', label: 'Session' },
          { key: 'animalTag', label: 'Tag ID' },
          { key: 'animalName', label: 'Animal' },
          { key: 'operationLabel', label: 'Operation' },
          { key: 'itemName', label: 'Item / Ration' },
          { key: 'quantity', label: 'Quantity' },
          { key: 'unit', label: 'Unit' },
          { key: 'unitCost', label: 'Unit Cost' },
          { key: 'totalCost', label: 'Total Cost' },
          { key: 'operator', label: 'Operator' },
          { key: 'notes', label: 'Notes' },
        ]
      );
    } else if (tab === 'production') {
      exportToCsv(
        'livestock-production',
        filteredProd.map((p) => ({
          ...p,
          categoryLabel: formatProductionCategory(p.category),
          sessionLabel: p.session ? PRODUCTION_SESSION_LABELS[p.session] : '—',
          unitPriceVal: p.unitPrice ?? 0,
          totalValueVal: roundMoney(p.totalValue ?? p.quantity * (p.unitPrice || 0)),
        })) as unknown as Record<string, unknown>[],
        [
          { key: 'date', label: 'Date' },
          { key: 'categoryLabel', label: 'Category' },
          { key: 'animalTag', label: 'Animal Tag' },
          { key: 'animalGroup', label: 'Animal / Group' },
          { key: 'sessionLabel', label: 'Session' },
          { key: 'cycleLabel', label: 'Cycle / Batch' },
          { key: 'quantity', label: 'Quantity' },
          { key: 'unit', label: 'Unit' },
          { key: 'unitPriceVal', label: 'Unit Price' },
          { key: 'totalValueVal', label: 'Total Value' },
          { key: 'notes', label: 'Notes' },
        ]
      );
    } else if (tab === 'sales') {
      exportToCsv(
        'livestock-sales',
        filteredSales.map((s) => ({
          ...s,
          saleTypeLabel: formatSaleType(s.saleType),
          postedLabel: s.postedToLedger ? 'Yes' : 'No',
        })) as unknown as Record<string, unknown>[],
        [
          { key: 'saleDate', label: 'Sale Date' },
          { key: 'animalTag', label: 'Tag ID' },
          { key: 'animalName', label: 'Animal / Group' },
          { key: 'species', label: 'Species' },
          { key: 'saleTypeLabel', label: 'Sale Type' },
          { key: 'headSold', label: 'Head Sold' },
          { key: 'liveWeightKg', label: 'Live Weight (kg)' },
          { key: 'carcassWeightKg', label: 'Carcass Weight (kg)' },
          { key: 'dressingPct', label: 'Dressing %' },
          { key: 'pricePerKg', label: 'Price per kg' },
          { key: 'totalAmount', label: 'Total Amount' },
          { key: 'buyer', label: 'Buyer' },
          { key: 'paymentStatus', label: 'Payment Status' },
          { key: 'postedLabel', label: 'Posted to GL' },
          { key: 'notes', label: 'Notes' },
        ]
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <MetricBlock
          label="Active Head"
          value={kpis.totalHead.toLocaleString()}
          sublabel={`${kpis.speciesCount} species · ${data.livestock.length} tags`}
        />
        <MetricBlock
          label="Health Watchlist"
          value={String(kpis.watchlist)}
          sublabel={`${kpis.quarantineCount} in quarantine`}
          tone={kpis.quarantineCount > 0 ? 'alert' : kpis.watchlist > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Vet Due (30d)"
          value={String(kpis.dueSoonVet)}
          sublabel="Vaccines, checks & boosters"
          tone={kpis.dueSoonVet > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Active Gestation"
          value={String(kpis.activePregnancies)}
          sublabel="Inseminated or pregnant"
        />
        <MetricBlock
          label="Avg Daily Milk"
          value={kpis.avgMilk > 0 ? `${Math.round(kpis.avgMilk)} L` : '—'}
          sublabel="Across logged parlor days"
          tone={kpis.avgMilk > 0 ? 'good' : 'default'}
        />
        <MetricBlock
          label="Avg Daily Eggs"
          value={kpis.avgEggs > 0 ? `${Math.round(kpis.avgEggs)}` : '—'}
          sublabel={kpis.layRate > 0 ? `${kpis.layRate}% laying rate` : 'Add egg logs'}
        />
      </div>

      {/* Sub-navigation & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabBar
          tabs={[
            { id: 'registry', label: 'Registry', count: data.livestock.length },
            { id: 'daily', label: 'Daily Ops & Rations', count: data.dailyAnimalLogs.length },
            { id: 'health', label: 'Health & Vet', count: data.vetRecords.length },
            { id: 'breeding', label: 'Breeding', count: data.breedingLogs.length },
            { id: 'production', label: 'Production', count: data.productionLogs.length },
            { id: 'sales', label: 'Sales & Disposal', count: data.animalSales.length },
            { id: 'guide', label: 'Working Instructions' },
          ]}
          active={tab}
          onChange={setTab}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onLoadSampleLivestock()}
            disabled={seeding}
            className={btnSecondaryCls}
          >
            {seeding ? 'Loading...' : 'Load sample livestock'}
          </button>

          {tab !== 'guide' ? (
            <button type="button" onClick={exportCurrentCsv} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          ) : null}

          {tab === 'registry' ? (
            <button type="button" onClick={openAddAnimal} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Add animal / group
            </button>
          ) : tab === 'daily' ? (
            <button
              type="button"
              disabled={data.livestock.length === 0}
              onClick={() => openAddDaily()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log daily op / ration
            </button>
          ) : tab === 'health' ? (
            <button
              type="button"
              disabled={data.livestock.length === 0}
              onClick={() => openAddVet()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log vet record
            </button>
          ) : tab === 'breeding' ? (
            <button
              type="button"
              disabled={data.livestock.length === 0}
              onClick={() => openAddBreed()}
              className={btnPrimaryCls}
            >
              <Plus className="w-3.5 h-3.5" />
              Log breeding event
            </button>
          ) : tab === 'production' ? (
            <button type="button" onClick={() => openAddProd()} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Log production
            </button>
          ) : tab === 'sales' ? (
            <button
              type="button"
              disabled={data.livestock.length === 0}
              onClick={() => openAddSale()}
              className={btnPrimaryCls}
            >
              <Banknote className="w-3.5 h-3.5" />
              Record animal sale
            </button>
          ) : (
            <button type="button" onClick={() => setTab('registry')} className={btnPrimaryCls}>
              <BookOpen className="w-3.5 h-3.5" />
              Open registry
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ANIMAL & HERD REGISTRY */}
      {tab === 'registry' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tag, name, breed, pedigree..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by species"
                value={speciesFilter}
                onChange={(e) => setSpeciesFilter(e.target.value as 'all' | LivestockSpecies)}
                className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
              >
                <option value="all">All species</option>
                <option value="cattle">Cattle</option>
                <option value="sheep">Sheep</option>
                <option value="goat">Goat</option>
                <option value="swine">Swine</option>
                <option value="poultry">Poultry</option>
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | LivestockStatus)}
                className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
              >
                <option value="all">All statuses</option>
                <option value="healthy">Healthy</option>
                <option value="monitoring">Monitoring</option>
                <option value="quarantine">Quarantine</option>
                <option value="dry">Dry</option>
                <option value="sold">Sold</option>
              </select>
            </div>
          </div>

          {filteredAnimals.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={data.livestock.length === 0 ? 'No livestock registered yet' : 'No matching records'}
                description={
                  data.livestock.length === 0
                    ? 'Load the multi-species sample herd (cattle, sheep, goats, swine, and poultry with full vet, breeding, and yield logs) or add your first animal.'
                    : 'Clear or adjust your search and species/status filters.'
                }
                actionLabel={data.livestock.length === 0 ? 'Load sample livestock' : 'Clear filters'}
                onAction={() => {
                  if (data.livestock.length === 0) {
                    void onLoadSampleLivestock();
                  } else {
                    setSearch('');
                    setSpeciesFilter('all');
                    setStatusFilter('all');
                  }
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Tag / ID</th>
                    <th className="py-2.5 px-4 font-medium">Name / Group</th>
                    <th className="py-2.5 px-4 font-medium">Species & Breed</th>
                    <th className="py-2.5 px-4 font-medium">Age</th>
                    <th className="py-2.5 px-4 font-medium">Location</th>
                    <th className="py-2.5 px-4 font-medium text-right">Head</th>
                    <th className="py-2.5 px-4 font-medium text-right">Avg Weight</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {filteredAnimals.map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => setDetailAnimalId(a.id)}
                      className="hover:bg-[#F6F8F6] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-[#1E5C3A] font-medium whitespace-nowrap">
                        {a.tagId}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#141D17]">{a.name}</div>
                        <div className="text-[11px] text-[#516056] truncate max-w-[230px]">
                          {a.pedigree || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 capitalize whitespace-nowrap">
                        {a.species} · {a.breed || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#516056] whitespace-nowrap">
                        {computeAgeLabel(a.birthDate)}
                      </td>
                      <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                        {a.location || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {a.headCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {a.weightKg} kg
                      </td>
                      <td
                        className="py-2.5 px-4 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Status for ${a.name}`}
                          value={a.status}
                          onChange={(e) =>
                            void updateItem(
                              'livestock',
                              a.id,
                              { status: e.target.value as LivestockStatus } as never
                            )
                          }
                          className={`text-xs bg-white border rounded-md px-2 py-1 focus:outline-none focus:border-[#1E5C3A] ${
                            a.status === 'quarantine'
                              ? 'border-[#FECDCA] text-[#B42318]'
                              : a.status === 'monitoring'
                                ? 'border-[#FEDF89] text-[#B46912]'
                                : 'border-[#D8E0D8] text-[#141D17]'
                          }`}
                        >
                          <option value="healthy">Healthy</option>
                          <option value="monitoring">Monitoring</option>
                          <option value="quarantine">Quarantine</option>
                          <option value="dry">Dry</option>
                          <option value="sold">Sold</option>
                        </select>
                      </td>
                      <td
                        className="py-2.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {a.status !== 'sold' ? (
                            <button
                              type="button"
                              onClick={() => openAddSale(a.id)}
                              aria-label={`Record sale for ${a.name}`}
                              title="Record animal sale"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B46912] hover:bg-[#FEF6E8] rounded-md cursor-pointer"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              Sell
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setReportAnimalId(a.id)}
                            aria-label={`View report for ${a.name}`}
                            title="View animal report"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1E5C3A] hover:bg-[#EEF5F0] rounded-md cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Report
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditAnimal(a)}
                            aria-label={`Edit ${a.name}`}
                            className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <DeleteButton
                            onClick={() => {
                              if (detailAnimalId === a.id) setDetailAnimalId(null);
                              if (reportAnimalId === a.id) setReportAnimalId(null);
                              void deleteItem('livestock', a.id);
                            }}
                            label={`Delete ${a.name}`}
                          />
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

      {/* TAB 1B: DAILY OPERATIONS & DAIRY RATIONS */}
      {tab === 'daily' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Total Ration Fed"
              value={dailySummary.rationKg > 0 ? `${dailySummary.rationKg.toFixed(1)} kg` : '—'}
              sublabel="Across filtered feeding logs"
              tone={dailySummary.rationKg > 0 ? 'good' : 'default'}
            />
            <MetricBlock
              label="Animal Milk Logged"
              value={dailySummary.milkL > 0 ? `${dailySummary.milkL.toFixed(1)} L` : '—'}
              sublabel="Individual parlor entries"
            />
            <MetricBlock
              label="Daily Ops Spend"
              value={formatCurrency(dailySummary.totalCost, currency)}
              sublabel="Rations, supplements & bedding"
            />
            <MetricBlock
              label="Animals Tracked"
              value={String(dailySummary.uniqueAnimals)}
              sublabel={`${filteredDaily.length} matching entries`}
            />
          </div>

          {dailySummary.comparisonChart.length > 0 ? (
            <Panel className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold font-display text-[#141D17]">
                    Per-Animal Milk Yield vs. Ration Fed
                  </h3>
                  <p className="text-xs text-[#516056]">
                    Individual animals with logged milk (L) or daily dairy rations (kg). Large herd bulk TMR entries are excluded from the scale.
                  </p>
                </div>
              </div>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySummary.comparisonChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#516056' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} width={44} />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #D8E0D8', fontSize: '12px' }} />
                    <Bar dataKey="rationKg" name="Ration Fed (kg)" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="milkL" name="Milk Yield (L)" fill="#1D5B79" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          ) : null}

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={dailySearch}
                  onChange={(e) => setDailySearch(e.target.value)}
                  placeholder="Search ration, tag, operator..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by animal"
                  value={dailyAnimalFilter}
                  onChange={(e) => setDailyAnimalFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All animals & groups</option>
                  {data.livestock.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.tagId} — {a.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by operation type"
                  value={dailyOpFilter}
                  onChange={(e) => setDailyOpFilter(e.target.value as 'all' | DailyOperationType)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All operations</option>
                  {OPERATION_TYPE_ORDER.map((op) => (
                    <option key={op} value={op}>
                      {OPERATION_TYPE_META[op].label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by session"
                  value={dailySessionFilter}
                  onChange={(e) => setDailySessionFilter(e.target.value as 'all' | DailySession)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All sessions</option>
                  <option value="morning">Morning</option>
                  <option value="midday">Midday</option>
                  <option value="evening">Evening</option>
                  <option value="full_day">Full day</option>
                </select>
              </div>
            </div>

            {filteredDaily.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={
                    data.dailyAnimalLogs.length === 0
                      ? 'No daily operations or rations logged yet'
                      : 'No matching daily entries'
                  }
                  description={
                    data.dailyAnimalLogs.length === 0
                      ? 'Track dairy rations, individual milking yields, water intake, supplements, grazing moves, sanitation, and daily health checks per animal.'
                      : 'Adjust your animal, operation, session, or search filters.'
                  }
                  actionLabel={
                    data.livestock.length === 0
                      ? 'Load sample livestock'
                      : data.dailyAnimalLogs.length === 0
                        ? 'Log daily op / ration'
                        : 'Clear filters'
                  }
                  onAction={() => {
                    if (data.livestock.length === 0) void onLoadSampleLivestock();
                    else if (data.dailyAnimalLogs.length === 0) openAddDaily();
                    else {
                      setDailySearch('');
                      setDailyAnimalFilter('all');
                      setDailyOpFilter('all');
                      setDailySessionFilter('all');
                    }
                  }}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Session</th>
                      <th className="py-2.5 px-4 font-medium">Animal / Tag</th>
                      <th className="py-2.5 px-4 font-medium">Operation</th>
                      <th className="py-2.5 px-4 font-medium">Item / Ration Formula</th>
                      <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                      <th className="py-2.5 px-4 font-medium text-right">Cost</th>
                      <th className="py-2.5 px-4 font-medium">Operator</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredDaily.map((d) => {
                      const ani = animalById.get(d.animalId);
                      const meta = OPERATION_TYPE_META[d.operationType];
                      const totalCost = d.quantity * d.unitCost;
                      return (
                        <tr key={d.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{d.date}</td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{SESSION_LABELS[d.session]}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setReportAnimalId(d.animalId)}
                              className="text-left hover:underline cursor-pointer"
                            >
                              <div className="font-medium text-[#141D17]">{ani?.name || d.animalTag}</div>
                              <div className="text-[11px] font-mono text-[#1E5C3A]">{d.animalTag}</div>
                            </button>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText label={meta.label} tone={meta.tone} />
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-[#141D17]">{d.itemName}</div>
                            {(() => {
                              const linked = getPrimaryLinkedStock(data.inventoryMovements, d.id);
                              if (!d.notes && !linked) return null;
                              return (
                                <div className="text-[11px] text-[#516056] max-w-[280px] truncate">
                                  {linked ? (
                                    <span className="text-[#1E5C3A] font-medium">
                                      Stock synced (-{linked.deductedQty})
                                    </span>
                                  ) : null}
                                  {linked && d.notes ? ' · ' : ''}
                                  {d.notes}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {d.quantity} {d.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {totalCost > 0 ? formatCurrency(totalCost, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{d.operator || '—'}</td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setReportAnimalId(d.animalId)}
                                aria-label={`Open report for ${ani?.name || d.animalTag}`}
                                title="View animal report"
                                className="p-1.5 text-[#1E5C3A] hover:bg-[#EEF5F0] rounded-md cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditDaily(d)}
                                aria-label="Edit daily operation"
                                className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <DeleteButton
                                onClick={() => void deleteWithInventoryReversal('dailyAnimalLogs', d.id)}
                                label="Delete daily operation"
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

      {/* TAB 2: HEALTH & VETERINARY */}
      {tab === 'health' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#516056]">
              Sorted by next due date. Logging a quarantine record can automatically place the animal in quarantine status.
            </div>
            <select
              aria-label="Filter vet record type"
              value={vetFilter}
              onChange={(e) => setVetFilter(e.target.value as 'all' | VetRecordType)}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
            >
              <option value="all">All event types</option>
              <option value="vaccination">Vaccinations</option>
              <option value="deworming">Deworming</option>
              <option value="treatment">Treatments</option>
              <option value="quarantine">Quarantine</option>
              <option value="checkup">Checkups</option>
            </select>
          </div>

          {filteredVet.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No veterinary records"
                description="Track vaccinations, deworming schedules, clinical treatments, and quarantine logs linked to individual RFID tags or herds."
                actionLabel={data.livestock.length > 0 ? 'Log vet record' : 'Load sample livestock'}
                onAction={() => {
                  if (data.livestock.length > 0) openAddVet();
                  else void onLoadSampleLivestock();
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Tag</th>
                    <th className="py-2.5 px-4 font-medium">Type</th>
                    <th className="py-2.5 px-4 font-medium">Treatment & Notes</th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Next Due</th>
                    <th className="py-2.5 px-4 font-medium">Vet</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {filteredVet.map((v) => {
                    const dueIn = daysFromToday(v.nextDueDate);
                    const dueTone =
                      dueIn !== null && dueIn < 0
                        ? 'text-[#B42318] font-medium'
                        : dueIn !== null && dueIn <= 14
                          ? 'text-[#B46912] font-medium'
                          : 'text-[#516056]';
                    return (
                      <tr key={v.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">{v.animalTag}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={v.recordType}
                            tone={v.recordType === 'quarantine' ? 'alert' : v.recordType === 'treatment' ? 'warning' : 'water'}
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-[#141D17]">{v.treatment}</div>
                          <div className="text-[11px] text-[#516056]">{v.notes || '—'}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{v.date}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          <div className={dueTone}>
                            {v.nextDueDate || '—'}
                            {dueIn !== null && dueIn <= 30 ? (
                              <span className="ml-1.5 text-[11px]">
                                ({dueIn < 0 ? `${Math.abs(dueIn)}d overdue` : dueIn === 0 ? 'today' : `in ${dueIn}d`})
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{v.vetName || '—'}</td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditVet(v)}
                              aria-label="Edit vet record"
                              className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <DeleteButton onClick={() => void deleteItem('vetRecords', v.id)} />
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

      {/* TAB 3: BREEDING & REPRODUCTION */}
      {tab === 'breeding' ? (
        <Panel className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7ECE7] text-xs text-[#516056]">
            Standard gestation windows auto-calculate expected due dates: Cattle 283d · Sheep 150d · Goat 150d · Swine 114d · Poultry 21d.
          </div>

          {sortedBreeding.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No breeding events logged"
                description="Track heat cycles, artificial insemination dates, gestation monitoring, and calving/farrowing outcomes."
                actionLabel={data.livestock.length > 0 ? 'Log breeding event' : 'Load sample livestock'}
                onAction={() => {
                  if (data.livestock.length > 0) openAddBreed();
                  else void onLoadSampleLivestock();
                }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Tag</th>
                    <th className="py-2.5 px-4 font-medium">Event & Notes</th>
                    <th className="py-2.5 px-4 font-medium">Sire</th>
                    <th className="py-2.5 px-4 font-medium">Event Date</th>
                    <th className="py-2.5 px-4 font-medium">Expected Due</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  {sortedBreeding.map((b) => {
                    const dueIn = b.status !== 'completed' ? daysFromToday(b.expectedDueDate) : null;
                    return (
                      <tr key={b.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">{b.animalTag}</td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium capitalize text-[#141D17]">
                            {b.eventType.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[11px] text-[#516056]">{b.notes || '—'}</div>
                        </td>
                        <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{b.sire || '—'}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{b.eventDate}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          {b.expectedDueDate || '—'}
                          {dueIn !== null ? (
                            <span className={`ml-1.5 text-[11px] ${dueIn <= 21 ? 'text-[#B46912] font-medium' : 'text-[#516056]'}`}>
                              ({dueIn < 0 ? `${Math.abs(dueIn)}d past` : `in ${dueIn}d`})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={b.status}
                            tone={b.status === 'completed' ? 'good' : b.status === 'monitoring' ? 'water' : 'warning'}
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {b.status !== 'completed' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditBreed(b)}
                                  aria-label="Edit breeding record"
                                  className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateItem(
                                      'breedingLogs',
                                      b.id,
                                      { status: 'completed' } as never
                                    )
                                  }
                                  className="text-xs font-medium text-[#1E5C3A] hover:underline cursor-pointer"
                                >
                                  Complete
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] text-[#7A887E]">Locked</span>
                            )}
                            <DeleteButton onClick={() => void deleteItem('breedingLogs', b.id)} />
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

      {/* TAB 4: PRODUCTION TRACKING */}
      {tab === 'production' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Filtered Entries"
              value={String(filteredProd.length)}
              sublabel={`${prodSummary.periodicCount} periodic / batch cycles`}
            />
            <MetricBlock
              label="Output Valuation"
              value={prodSummary.totalValue > 0 ? formatCurrency(prodSummary.totalValue, currency) : '—'}
              sublabel="Sum of quantity × unit price"
              tone={prodSummary.totalValue > 0 ? 'good' : 'default'}
            />
            <MetricBlock
              label="Beef / Meat Logged"
              value={prodSummary.beefKg > 0 ? `${prodSummary.beefKg.toLocaleString()} kg` : '—'}
              sublabel="Dressed or carcass yield"
            />
            <MetricBlock
              label="Wool / Fleece Logged"
              value={prodSummary.woolKg > 0 ? `${prodSummary.woolKg.toLocaleString()} kg` : '—'}
              sublabel="Periodic shearing output"
            />
          </div>

          {(milkChart.length > 0 || eggChart.length > 0) ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Panel className="p-5">
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Daily Milk Yield (L)
                </h3>
                <p className="text-xs text-[#516056] mb-4">
                  Parlor collection trend across recorded dates.
                </p>
                {milkChart.length > 0 ? (
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={milkChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} width={48} />
                        <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #D8E0D8', fontSize: '12px' }} />
                        <Area type="monotone" dataKey="quantity" name="Liters" stroke="#1E5C3A" fill="#1E5C3A" fillOpacity={0.14} strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-[#516056] py-12 text-center">No milk yield logs yet.</p>
                )}
              </Panel>

              <Panel className="p-5">
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Daily Egg Collection
                </h3>
                <p className="text-xs text-[#516056] mb-4">
                  Total eggs collected per day from layer flocks.
                </p>
                {eggChart.length > 0 ? (
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={eggChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} width={48} />
                        <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #D8E0D8', fontSize: '12px' }} />
                        <Bar dataKey="quantity" name="Eggs" fill="#B46912" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-[#516056] py-12 text-center">No egg collection logs yet.</p>
                )}
              </Panel>
            </div>
          ) : null}

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-medium text-[#141D17]">
                Daily & Periodic Production Ledger
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter production animal"
                  value={prodAnimalFilter}
                  onChange={(e) => setProdAnimalFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All animals & groups</option>
                  <option value="unlinked">Unlinked group entries</option>
                  {data.livestock.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.tagId} · {a.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter production category"
                  value={prodFilter}
                  onChange={(e) => setProdFilter(e.target.value as 'all' | ProductionCategory)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All categories</option>
                  {PRODUCTION_CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {PRODUCTION_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredProd.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No production logs match"
                  description="Record daily milk, eggs, weigh-scale ADG, or periodic outputs like beef/meat, wool, manure, hides, and offspring."
                  actionLabel="Log production"
                  onAction={() => openAddProd()}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Category</th>
                      <th className="py-2.5 px-4 font-medium">Animal / Group</th>
                      <th className="py-2.5 px-4 font-medium">Session / Cycle</th>
                      <th className="py-2.5 px-4 font-medium text-right">Quantity</th>
                      <th className="py-2.5 px-4 font-medium text-right">Value</th>
                      <th className="py-2.5 px-4 font-medium">Notes</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredProd.map((p) => {
                      const rowVal = p.totalValue ?? p.quantity * (p.unitPrice || 0);
                      return (
                        <tr key={p.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{p.date}</td>
                          <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                            {formatProductionCategory(p.category)}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {p.animalTag ? (
                              <span className="font-mono text-[11px] text-[#1E5C3A] mr-1.5">
                                {p.animalTag}
                              </span>
                            ) : null}
                            <span>{p.animalGroup}</span>
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">
                            {p.cycleLabel
                              ? p.cycleLabel
                              : p.session
                                ? PRODUCTION_SESSION_LABELS[p.session]
                                : 'Daily'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {p.quantity.toLocaleString()} {p.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {rowVal > 0 ? formatCurrency(rowVal, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-[#516056] max-w-[240px] truncate">{p.notes || '—'}</td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditProd(p)}
                                aria-label="Edit production log"
                                className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <DeleteButton onClick={() => void deleteItem('productionLogs', p.id)} />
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

      {/* TAB 4B: ANIMAL SALES & DISPOSAL */}
      {tab === 'sales' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <MetricBlock
              label="Head Sold"
              value={salesKpis.headSold.toLocaleString()}
              sublabel={`${filteredSales.length} sale records`}
            />
            <MetricBlock
              label="Live / Carcass kg"
              value={
                salesKpis.totalCarcassKg > 0
                  ? `${salesKpis.totalCarcassKg.toLocaleString()} kg`
                  : salesKpis.totalLiveKg > 0
                    ? `${salesKpis.totalLiveKg.toLocaleString()} kg`
                    : '—'
              }
              sublabel={
                salesKpis.totalLiveKg > 0 && salesKpis.totalCarcassKg > 0
                  ? `${salesKpis.totalLiveKg.toLocaleString()} kg live · ${salesKpis.avgDressing.toFixed(1)}% dressing`
                  : 'Total weight sold'
              }
            />
            <MetricBlock
              label="Sale Revenue"
              value={salesKpis.totalRevenue > 0 ? formatCurrency(salesKpis.totalRevenue, currency) : '—'}
              sublabel="Gross livestock disposals"
              tone={salesKpis.totalRevenue > 0 ? 'good' : 'default'}
            />
            <MetricBlock
              label="Avg Price / kg"
              value={salesKpis.avgPriceKg > 0 ? formatCurrency(salesKpis.avgPriceKg, currency) : '—'}
              sublabel={salesKpis.totalLiveKg > 0 ? 'Weighted by live weight' : 'Per carcass kg'}
            />
            <MetricBlock
              label="Unposted to GL"
              value={String(salesKpis.unpostedCount)}
              sublabel={
                salesKpis.unpostedValue > 0
                  ? `${formatCurrency(salesKpis.unpostedValue, currency)} awaiting post`
                  : 'All synced to Financials'
              }
              tone={salesKpis.unpostedCount > 0 ? 'warning' : 'good'}
            />
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={saleSearch}
                  onChange={(e) => setSaleSearch(e.target.value)}
                  placeholder="Search tag, animal, buyer..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter sale type"
                  value={saleTypeFilter}
                  onChange={(e) => setSaleTypeFilter(e.target.value as 'all' | AnimalSaleType)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All sale types</option>
                  {(Object.keys(SALE_TYPE_LABELS) as AnimalSaleType[]).map((st) => (
                    <option key={st} value={st}>
                      {SALE_TYPE_LABELS[st]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter payment status"
                  value={saleStatusFilter}
                  onChange={(e) =>
                    setSaleStatusFilter(e.target.value as 'all' | AnimalSalePaymentStatus)
                  }
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All payment statuses</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>

            {filteredSales.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No animal sales recorded yet"
                  description="Record beef, lamb, breeding stock, cull, or offspring sales with live/carcass weights, dressing %, buyer details, and one-click posting to Financials."
                  actionLabel="Record animal sale"
                  onAction={() => openAddSale()}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Animal / Group</th>
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium text-right">Head</th>
                      <th className="py-2.5 px-4 font-medium text-right">Live / Carcass</th>
                      <th className="py-2.5 px-4 font-medium text-right">Price/kg</th>
                      <th className="py-2.5 px-4 font-medium text-right">Total</th>
                      <th className="py-2.5 px-4 font-medium">Buyer</th>
                      <th className="py-2.5 px-4 font-medium">Payment</th>
                      <th className="py-2.5 px-4 font-medium">Financials</th>
                      <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredSales.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F6F8F6]">
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          {s.saleDate}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-mono text-[11px] text-[#1E5C3A] mr-1.5">
                            {s.animalTag}
                          </span>
                          <span className="font-medium text-[#141D17]">{s.animalName}</span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#516056]">
                          {formatSaleType(s.saleType)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {s.headSold}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {s.liveWeightKg > 0 ? `${s.liveWeightKg} kg` : '—'}
                          {s.carcassWeightKg > 0 ? (
                            <span className="block text-[10px] text-[#516056]">
                              {s.carcassWeightKg} kg ({s.dressingPct.toFixed(1)}%)
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {s.pricePerKg > 0 ? formatCurrency(s.pricePerKg, currency) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#141D17] whitespace-nowrap">
                          {formatCurrency(s.totalAmount, currency)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{s.buyer || '—'}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText
                            label={s.paymentStatus}
                            tone={
                              s.paymentStatus === 'paid'
                                ? 'good'
                                : s.paymentStatus === 'overdue'
                                  ? 'alert'
                                  : 'warning'
                            }
                          />
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {s.postedToLedger ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E5C3A]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Posted
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void postAnimalSaleToLedger(s)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1E5C3A] border border-[#C6DEC9] bg-[#F2F8F3] hover:bg-[#E4F1E6] rounded-md cursor-pointer"
                            >
                              <Banknote className="w-3 h-3" />
                              Post to GL
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditSale(s)}
                              aria-label={`Edit sale ${s.animalTag}`}
                              className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <DeleteButton
                              onClick={() => void deleteItem('animalSales', s.id)}
                              label={`Delete sale ${s.animalTag}`}
                            />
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

      {/* TAB 5: WORKING INSTRUCTIONS */}
      {tab === 'guide' ? (
        <div className="space-y-6">
          <Panel className="overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-center">
              <h2 className="text-xl font-semibold font-display text-[#141D17]">
                Livestock Management Working Instructions
              </h2>
              <p className="mt-2 text-sm text-[#516056] leading-relaxed max-w-xl">
                Follow this standard workflow to track individual animals or
                whole herds cleanly from tagging and veterinary care through
                reproduction and daily yield reporting.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onLoadSampleLivestock()}
                  disabled={seeding}
                  className={btnPrimaryCls}
                >
                  {seeding ? 'Loading...' : 'Load sample livestock data'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('registry')}
                  className={btnSecondaryCls}
                >
                  Go to Registry
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 min-h-[200px] bg-gradient-to-br from-[#2C4735] to-[#18291E]">
              <img
                src={PASTURE_IMG}
                alt="Dairy cattle grazing on managed green pasture"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                01. Register Individuals & Herd Groups
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Open <strong>Registry</strong> and click <strong>Add animal / group</strong>.</li>
                <li>Use unique RFID ear tags for breeding stock (e.g., <span className="font-mono text-[#141D17]">RFID-0104</span>) with <span className="font-mono text-[#141D17]">headCount = 1</span>.</li>
                <li>For flocks or commercial cohorts, create one group record (e.g., <span className="font-mono text-[#141D17]">FLK-PLY-01</span>) with the total head count.</li>
                <li>Enter birth date so age calculates automatically, and log Dam/Sire pedigree for breeding traceability.</li>
                <li>Click any row in the registry table to inspect its complete linked health and breeding history.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                02. Veterinary Care & Quarantine Workflow
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Select <strong>Health & Vet</strong> → <strong>Log vet record</strong> and pick the animal or herd tag.</li>
                <li>Choose record type: <em>Vaccination</em>, <em>Deworming</em>, <em>Treatment</em>, <em>Quarantine</em>, or <em>Checkup</em>.</li>
                <li>Always set a <strong>Next Due Date</strong> for boosters or follow-up exams; anything due within 30 days increments the KPI alert strip.</li>
                <li>When logging a <em>Quarantine</em> record, keep <strong>Set animal status to Quarantine</strong> checked to isolate the animal in the registry automatically.</li>
                <li>Once cleared by the veterinarian, change the animal’s status back to <em>Healthy</em> in the Registry tab.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                03. Breeding, AI & Gestation Tracking
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Log observed estrus (<em>Heat Cycle</em>) or artificial insemination (<em>AI</em>) under the <strong>Breeding</strong> tab.</li>
                <li>Use the <strong>Auto-calculate due date</strong> button inside the form to compute the standard expected birth date by species.</li>
                <li>After ultrasound confirmation, edit the active event to update notes or log a <em>Confirmed Pregnant</em> record.</li>
                <li>Monitor the countdown column (<em>in Xd</em>) to shift animals to maternity pens or dry rations on time.</li>
                <li>Click <strong>Complete</strong> after calving/lambing/farrowing to lock the completed reproductive record for audit history.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                04. Daily & Periodic Production Tracking
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Open <strong>Production</strong> → <strong>Log production</strong> and link an entry to a specific animal/herd tag or record a group total.</li>
                <li>Use <em>Milk</em> and <em>Eggs</em> for daily output, or periodic categories (<em>Beef / Meat</em>, <em>Wool</em>, <em>Manure</em>, <em>Hides</em>, <em>Offspring</em>, <em>Weight gain</em>) for delayed or seasonal cycles.</li>
                <li>Enter a <strong>Cycle / Batch label</strong> (e.g., <em>Q4 2026 Finish</em>, <em>Spring Shearing</em>) and <strong>Unit Price</strong> to compute total output value automatically.</li>
                <li>For per-cow AM/PM parlor yields, log under <strong>Daily Ops & Rations</strong> with operation type <em>Milking yield</em> and pick the session.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                05. Daily Operations, Dairy Rations & Per-Animal Reports
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Open <strong>Daily Ops & Rations</strong> and click <strong>Log daily op / ration</strong> to record feed rations (TMR, silage, hay, concentrates), individual AM/PM milking yields, water intake, supplements, grazing moves, sanitation, or daily health checks.</li>
                <li>Optionally pick a linked SKU under <strong>Deduct from Inventory</strong> to auto-fill unit cost and subtract the used quantity from stock automatically. Editing or deleting a linked entry reverses or reconciles the stock ledger automatically.</li>
                <li>Use the <strong>Report</strong> button on any row in <strong>Registry</strong> or <strong>Daily Ops & Rations</strong> to open that animal’s complete dossier—including milk-vs-ration charts, periodic outputs, sale revenue, vet history, and breeding status.</li>
                <li>Export any animal’s full dossier via <strong>Export CSV</strong> or click <strong>Print / PDF</strong> inside the report view to save a clean, printer-ready copy.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                06. Animal Sales, Carcass Yield & Financials Posting
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Click <strong>Sell</strong> on any active row in <strong>Registry</strong> or open <strong>Sales & Disposal</strong> → <strong>Record animal sale</strong>.</li>
                <li>Enter live weight and optional carcass/dressed weight to auto-calculate <strong>dressing %</strong>. Choose live-weight pricing, carcass-weight pricing, or a flat total.</li>
                <li>Keep <strong>Mark animal sold / reduce head count</strong> checked so individual animals transition to <em>Sold</em> or herd groups decrement accurately.</li>
                <li>Keep <strong>Post revenue to Financials</strong> checked (or click <strong>Post to GL</strong> later in the Sales table) to log the income transaction in <strong>Financials</strong> under <em>Livestock & Meat Sales</em>. Once posted, amounts are locked to protect your accounting audit trail.</li>
              </ol>
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel className="overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7ECE7]">
                <h3 className="text-sm font-semibold font-display text-[#141D17]">
                  Species Gestation Reference
                </h3>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                  <tr>
                    <th className="py-2 px-4 font-medium">Species</th>
                    <th className="py-2 px-4 font-medium text-right">Avg Gestation / Incubation</th>
                    <th className="py-2 px-4 font-medium">Typical Birth Event</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7ECE7]">
                  <tr><td className="py-2 px-4 font-medium">Cattle</td><td className="py-2 px-4 text-right font-mono tabular-nums">283 days</td><td className="py-2 px-4 text-[#516056]">Calving</td></tr>
                  <tr><td className="py-2 px-4 font-medium">Sheep</td><td className="py-2 px-4 text-right font-mono tabular-nums">150 days</td><td className="py-2 px-4 text-[#516056]">Lambing</td></tr>
                  <tr><td className="py-2 px-4 font-medium">Goat</td><td className="py-2 px-4 text-right font-mono tabular-nums">150 days</td><td className="py-2 px-4 text-[#516056]">Kidding</td></tr>
                  <tr><td className="py-2 px-4 font-medium">Swine</td><td className="py-2 px-4 text-right font-mono tabular-nums">114 days</td><td className="py-2 px-4 text-[#516056]">Farrowing</td></tr>
                  <tr><td className="py-2 px-4 font-medium">Poultry</td><td className="py-2 px-4 text-right font-mono tabular-nums">21 days</td><td className="py-2 px-4 text-[#516056]">Hatching</td></tr>
                </tbody>
              </table>
            </Panel>

            <Panel className="p-5 space-y-3">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Recommended Operating Cadence
              </h3>
              <dl className="divide-y divide-[#E7ECE7] text-xs">
                <div className="py-2 flex gap-4">
                  <dt className="w-20 font-semibold text-[#141D17] shrink-0">Daily</dt>
                  <dd className="text-[#516056]">Log milk parlor totals and egg counts; inspect any animals in <em>Monitoring</em> or <em>Quarantine</em> status.</dd>
                </div>
                <div className="py-2 flex gap-4">
                  <dt className="w-20 font-semibold text-[#141D17] shrink-0">Weekly</dt>
                  <dd className="text-[#516056]">Review <strong>Vet Due (30d)</strong> boosters, update paddock locations after rotational grazing moves, and log standing heats.</dd>
                </div>
                <div className="py-2 flex gap-4">
                  <dt className="w-20 font-semibold text-[#141D17] shrink-0">Monthly</dt>
                  <dd className="text-[#516056]">Weigh grower groups and record ADG (<span className="font-mono">kg/day</span>), reconcile herd head counts, and export CSV backups.</dd>
                </div>
                <div className="py-2 flex gap-4">
                  <dt className="w-20 font-semibold text-[#141D17] shrink-0">Seasonal</dt>
                  <dd className="text-[#516056]">Schedule deworming, hoof trimming, and herd boosters; mark sold animals as <em>Sold</em> to preserve history.</dd>
                </div>
              </dl>
            </Panel>
          </div>
        </div>
      ) : null}

      {/* ANIMAL DETAIL INSPECTOR MODAL */}
      <Modal
        open={Boolean(detailAnimal)}
        title={detailAnimal ? `${detailAnimal.name} · ${detailAnimal.tagId}` : 'Animal Profile'}
        subtitle={
          detailAnimal
            ? `${detailAnimal.species} · ${detailAnimal.breed || 'Unlisted breed'} · Age ${computeAgeLabel(detailAnimal.birthDate)}`
            : undefined
        }
        onClose={() => setDetailAnimalId(null)}
        maxWidth="max-w-2xl"
      >
        {detailAnimal ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs pb-4 border-b border-[#E7ECE7]">
              <div>
                <dt className="text-[#516056]">Status</dt>
                <dd className="mt-0.5">
                  <StatusText
                    label={detailAnimal.status}
                    tone={
                      detailAnimal.status === 'quarantine'
                        ? 'alert'
                        : detailAnimal.status === 'monitoring'
                          ? 'warning'
                          : 'good'
                    }
                  />
                </dd>
              </div>
              <div>
                <dt className="text-[#516056]">Head Count</dt>
                <dd className="font-mono tabular-nums font-medium text-[#141D17] mt-0.5">
                  {detailAnimal.headCount}
                </dd>
              </div>
              <div>
                <dt className="text-[#516056]">Avg Weight</dt>
                <dd className="font-mono tabular-nums font-medium text-[#141D17] mt-0.5">
                  {detailAnimal.weightKg} kg
                </dd>
              </div>
              <div>
                <dt className="text-[#516056]">Location</dt>
                <dd className="text-[#141D17] mt-0.5">{detailAnimal.location || '—'}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[#516056]">Pedigree / Cohort</dt>
                <dd className="text-[#141D17] mt-0.5">{detailAnimal.pedigree || '—'}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setReportAnimalId(detailAnimal.id)}
                className={btnPrimaryCls}
              >
                <FileText className="w-3.5 h-3.5" />
                Full animal report
              </button>
              <button
                type="button"
                onClick={() => openAddDaily(detailAnimal.id)}
                className={btnSecondaryCls}
              >
                <Plus className="w-3.5 h-3.5" />
                Log daily op / ration
              </button>
              <button
                type="button"
                onClick={() => openAddProd(detailAnimal.id)}
                className={btnSecondaryCls}
              >
                <Plus className="w-3.5 h-3.5" />
                Log production
              </button>
              {detailAnimal.status !== 'sold' ? (
                <button
                  type="button"
                  onClick={() => openAddSale(detailAnimal.id)}
                  className={btnSecondaryCls}
                >
                  <Banknote className="w-3.5 h-3.5" />
                  Record sale
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => openEditAnimal(detailAnimal)}
                className={btnSecondaryCls}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit profile
              </button>
              <button
                type="button"
                onClick={() => openAddVet(detailAnimal.id)}
                className={btnSecondaryCls}
              >
                <Plus className="w-3.5 h-3.5" />
                Log vet record
              </button>
              <button
                type="button"
                onClick={() => openAddBreed(detailAnimal.id)}
                className={btnSecondaryCls}
              >
                <Plus className="w-3.5 h-3.5" />
                Log breeding event
              </button>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#141D17]">
                Recent Daily Operations & Rations ({detailDailyLogs.length})
              </h4>
              {detailDailyLogs.length === 0 ? (
                <p className="text-xs text-[#516056]">No daily rations or operations logged yet.</p>
              ) : (
                <div className="divide-y divide-[#E7ECE7] border border-[#E7ECE7] rounded-lg">
                  {detailDailyLogs.slice(0, 6).map((d) => (
                    <div key={d.id} className="px-3.5 py-2.5 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-medium text-[#141D17]">
                          {OPERATION_TYPE_META[d.operationType].label} — {d.itemName}
                        </div>
                        <div className="text-[#516056] mt-0.5">
                          {SESSION_LABELS[d.session]} · {d.operator || 'Unassigned'}
                          {d.notes ? ` · ${d.notes}` : ''}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-[#516056] shrink-0">
                        <div className="text-[#141D17] font-medium">
                          {d.quantity} {d.unit}
                        </div>
                        <div>{d.date}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#141D17]">
                Veterinary History ({detailVet.length})
              </h4>
              {detailVet.length === 0 ? (
                <p className="text-xs text-[#516056]">No veterinary records logged yet.</p>
              ) : (
                <div className="divide-y divide-[#E7ECE7] border border-[#E7ECE7] rounded-lg">
                  {detailVet.map((v) => (
                    <div key={v.id} className="px-3.5 py-2.5 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-medium text-[#141D17] capitalize">
                          {v.recordType} — {v.treatment}
                        </div>
                        <div className="text-[#516056] mt-0.5">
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
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#141D17]">
                Breeding & Reproduction ({detailBreeding.length})
              </h4>
              {detailBreeding.length === 0 ? (
                <p className="text-xs text-[#516056]">No breeding events logged yet.</p>
              ) : (
                <div className="divide-y divide-[#E7ECE7] border border-[#E7ECE7] rounded-lg">
                  {detailBreeding.map((b) => (
                    <div key={b.id} className="px-3.5 py-2.5 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-medium text-[#141D17] capitalize">
                          {b.eventType.replace(/_/g, ' ')} · Sire: {b.sire || '—'}
                        </div>
                        <div className="text-[#516056] mt-0.5">{b.notes || 'No notes'}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <StatusText label={b.status} tone={b.status === 'completed' ? 'good' : 'warning'} />
                        <div className="text-[#516056] mt-0.5">{b.expectedDueDate || b.eventDate}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ADD / EDIT ANIMAL MODAL */}
      <Modal
        open={animalOpen}
        title={editingAnimal ? `Edit ${editingAnimal.name}` : 'Add Animal or Herd Group'}
        onClose={() => setAnimalOpen(false)}
      >
        <form onSubmit={saveAnimal} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="RFID / Ear Tag ID">
              <input
                required
                disabled={Boolean(editingAnimal)}
                maxLength={48}
                value={tagId}
                onChange={(e) => setTagId(e.target.value)}
                className={`${inputCls} ${editingAnimal ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
                placeholder="RFID-0140"
              />
            </FieldLabel>
            <FieldLabel label="Name or Group Label">
              <input required maxLength={80} value={aName} onChange={(e) => setAName(e.target.value)} className={inputCls} placeholder="Willow" />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Species">
              <select
                disabled={Boolean(editingAnimal)}
                value={species}
                onChange={(e) => setSpecies(e.target.value as LivestockSpecies)}
                className={`${inputCls} ${editingAnimal ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              >
                <option value="cattle">Cattle</option>
                <option value="sheep">Sheep</option>
                <option value="goat">Goat</option>
                <option value="swine">Swine</option>
                <option value="poultry">Poultry</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Breed">
              <input maxLength={80} value={breed} onChange={(e) => setBreed(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Head Count">
              <input required type="number" min="1" value={headCount} onChange={(e) => setHeadCount(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Birth / Hatch Date">
              <input
                type="date"
                disabled={Boolean(editingAnimal)}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className={`${inputCls} ${editingAnimal ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              />
            </FieldLabel>
            <FieldLabel label="Avg Weight (kg)">
              <input type="number" step="0.1" min="0" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Status">
              <select value={aStatus} onChange={(e) => setAStatus(e.target.value as LivestockStatus)} className={inputCls}>
                <option value="healthy">Healthy</option>
                <option value="monitoring">Monitoring</option>
                <option value="quarantine">Quarantine</option>
                <option value="dry">Dry</option>
                <option value="sold">Sold</option>
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Pedigree">
              <input maxLength={120} value={pedigree} onChange={(e) => setPedigree(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Pasture / Barn Location">
              <input maxLength={80} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAnimalOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingAnimal ? 'Save changes' : 'Save record'}</button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT VET MODAL */}
      <Modal
        open={vetOpen}
        title={editingVet ? `Update Vet Record · ${editingVet.animalTag}` : 'Log Veterinary Record'}
        onClose={() => setVetOpen(false)}
      >
        <form onSubmit={saveVet} className="space-y-4">
          {!editingVet ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FieldLabel label="Animal / Group">
                  <select value={vAnimalId} onChange={(e) => setVAnimalId(e.target.value)} className={inputCls}>
                    {data.livestock.map((a) => (
                      <option key={a.id} value={a.id}>{a.tagId} — {a.name}</option>
                    ))}
                  </select>
                </FieldLabel>
                <FieldLabel label="Record Type">
                  <select value={vType} onChange={(e) => setVType(e.target.value as VetRecordType)} className={inputCls}>
                    <option value="vaccination">Vaccination</option>
                    <option value="deworming">Deworming</option>
                    <option value="treatment">Treatment</option>
                    <option value="quarantine">Quarantine</option>
                    <option value="checkup">Checkup</option>
                  </select>
                </FieldLabel>
              </div>
              <FieldLabel label="Treatment / Vaccine">
                <input required maxLength={140} value={vTreatment} onChange={(e) => setVTreatment(e.target.value)} className={inputCls} />
              </FieldLabel>
              {vType === 'quarantine' ? (
                <label className="flex items-center gap-2 text-xs text-[#141D17] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={vAutoQuarantine}
                    onChange={(e) => setVAutoQuarantine(e.target.checked)}
                    className="accent-[#B42318]"
                  />
                  Automatically set this animal’s registry status to Quarantine
                </label>
              ) : null}
            </>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {!editingVet ? (
              <FieldLabel label="Date">
                <input type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : null}
            <FieldLabel label="Next Due Date">
              <input type="date" value={vNextDate} onChange={(e) => setVNextDate(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Veterinarian">
              <input maxLength={80} value={vVet} onChange={(e) => setVVet(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <FieldLabel label="Notes">
            <textarea rows={2} maxLength={300} value={vNotes} onChange={(e) => setVNotes(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVetOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingVet ? 'Save changes' : 'Save vet record'}</button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT BREEDING MODAL */}
      <Modal
        open={breedOpen}
        title={editingBreed ? `Update Breeding Event · ${editingBreed.animalTag}` : 'Log Breeding Event'}
        onClose={() => setBreedOpen(false)}
      >
        <form onSubmit={saveBreeding} className="space-y-4">
          {!editingBreed ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Animal / Group">
                <select value={bAnimalId} onChange={(e) => setBAnimalId(e.target.value)} className={inputCls}>
                  {data.livestock.map((a) => (
                    <option key={a.id} value={a.id}>{a.tagId} — {a.name} ({a.species})</option>
                  ))}
                </select>
              </FieldLabel>
              <FieldLabel label="Event Type">
                <select value={bEvent} onChange={(e) => setBEvent(e.target.value as BreedingEventType)} className={inputCls}>
                  <option value="heat">Heat Cycle</option>
                  <option value="insemination">Artificial Insemination</option>
                  <option value="confirmed_pregnant">Confirmed Pregnant</option>
                  <option value="calving">Calving</option>
                  <option value="farrowing">Farrowing</option>
                </select>
              </FieldLabel>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {!editingBreed ? (
              <FieldLabel label="Event Date">
                <input type="date" value={bDate} onChange={(e) => setBDate(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : null}
            <FieldLabel label="Expected Due Date">
              <input type="date" value={bDue} onChange={(e) => setBDue(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Status">
              <select value={bStatus} onChange={(e) => setBStatus(e.target.value as BreedingStatus)} className={inputCls}>
                <option value="scheduled">Scheduled</option>
                <option value="monitoring">Monitoring</option>
                <option value="completed">Completed</option>
              </select>
            </FieldLabel>
          </div>

          {!editingBreed ? (
            <div className="flex items-center justify-between bg-[#F6F8F6] rounded-lg px-3.5 py-2.5 text-xs">
              <span className="text-[#516056]">
                Compute expected calving/lambing/farrowing date from species gestation.
              </span>
              <button
                type="button"
                onClick={handleAutoCalcDueDate}
                className="inline-flex items-center gap-1 font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Auto-calculate
              </button>
            </div>
          ) : null}

          {!editingBreed ? (
            <FieldLabel label="Sire">
              <input maxLength={80} value={bSire} onChange={(e) => setBSire(e.target.value)} className={inputCls} />
            </FieldLabel>
          ) : null}
          <FieldLabel label="Notes">
            <textarea rows={2} maxLength={300} value={bNotes} onChange={(e) => setBNotes(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBreedOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingBreed ? 'Save changes' : 'Save event'}</button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT PRODUCTION MODAL */}
      <Modal
        open={prodOpen}
        title={
          editingProd
            ? `Edit Production Entry · ${editingProd.date}`
            : 'Log Daily or Periodic Production'
        }
        onClose={() => setProdOpen(false)}
      >
        <form onSubmit={saveProduction} className="space-y-4">
          {!editingProd ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FieldLabel label="Category">
                  <select
                    value={pCat}
                    onChange={(e) => {
                      const val = e.target.value as ProductionCategory;
                      setPCat(val);
                      setPUnit(PRODUCTION_CATEGORY_META[val].defaultUnit);
                      setPSession(PRODUCTION_CATEGORY_META[val].defaultSession);
                    }}
                    className={inputCls}
                  >
                    {PRODUCTION_CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {PRODUCTION_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </FieldLabel>
                <FieldLabel label="Date">
                  <input required type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} className={inputCls} />
                </FieldLabel>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FieldLabel label="Link Animal / Herd (optional)">
                  <select
                    value={pAnimalId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPAnimalId(id);
                      const ani = data.livestock.find((a) => a.id === id);
                      if (ani) setPGroup(ani.name);
                    }}
                    className={inputCls}
                  >
                    <option value="">No specific link (group entry)</option>
                    {data.livestock.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.tagId} · {a.name}
                      </option>
                    ))}
                  </select>
                </FieldLabel>
                <FieldLabel label="Group / Label">
                  <input required maxLength={80} value={pGroup} onChange={(e) => setPGroup(e.target.value)} className={inputCls} />
                </FieldLabel>
              </div>
            </>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Session / Frequency">
              <select
                value={pSession}
                onChange={(e) => setPSession(e.target.value as ProductionSession)}
                className={inputCls}
              >
                {(Object.keys(PRODUCTION_SESSION_LABELS) as ProductionSession[]).map((s) => (
                  <option key={s} value={s}>
                    {PRODUCTION_SESSION_LABELS[s]}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Cycle / Batch Label (optional)">
              <input
                maxLength={80}
                placeholder="e.g., Q4 2026 Finish, Spring Shearing"
                value={pCycleLabel}
                onChange={(e) => setPCycleLabel(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <FieldLabel label="Quantity">
              <input required type="number" step="0.01" min="0" value={pQty} onChange={(e) => setPQty(e.target.value)} className={inputCls} />
            </FieldLabel>
            {!editingProd ? (
              <FieldLabel label="Unit">
                <input required maxLength={24} value={pUnit} onChange={(e) => setPUnit(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : (
              <FieldLabel label="Unit">
                <input disabled value={editingProd.unit} className={`${inputCls} bg-[#F6F8F6] text-[#516056]`} />
              </FieldLabel>
            )}
            <FieldLabel label={`Unit Price (${currency})`}>
              <input type="number" step="0.01" min="0" value={pUnitPrice} onChange={(e) => setPUnitPrice(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>

          {(Number(pQty) || 0) > 0 && (Number(pUnitPrice) || 0) > 0 ? (
            <div className="rounded-lg bg-[#F2F8F3] border border-[#D4E6D6] px-3.5 py-2 flex items-center justify-between text-xs">
              <span className="text-[#516056]">Estimated output value</span>
              <span className="font-mono font-semibold text-[#1E5C3A]">
                {formatCurrency((Number(pQty) || 0) * (Number(pUnitPrice) || 0), currency)}
              </span>
            </div>
          ) : null}

          <FieldLabel label="Notes">
            <input maxLength={300} value={pNotes} onChange={(e) => setPNotes(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setProdOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingProd ? 'Save changes' : 'Save production'}</button>
          </div>
        </form>
      </Modal>

      {/* RECORD / EDIT ANIMAL SALE MODAL */}
      <Modal
        open={saleOpen}
        title={
          editingSale
            ? `Edit Sale · ${editingSale.animalTag}`
            : 'Record Animal Sale / Disposal'
        }
        onClose={() => setSaleOpen(false)}
      >
        <form onSubmit={saveSale} className="space-y-4">
          {editingSale?.postedToLedger ? (
            <div className="rounded-lg bg-[#F2F8F3] border border-[#D4E6D6] px-3.5 py-2.5 text-xs text-[#1E5C3A]">
              This sale is posted to Financials. Quantities and amounts are locked; only payment status and notes can be updated.
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Animal / Herd">
              <select
                required
                disabled={Boolean(editingSale)}
                value={sAnimalId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSAnimalId(id);
                  const ani = data.livestock.find((a) => a.id === id);
                  if (ani) {
                    setSLiveKg(String(ani.weightKg || ''));
                    setSHeadSold('1');
                  }
                }}
                className={`${inputCls} ${editingSale ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              >
                {data.livestock.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tagId} · {a.name} ({a.headCount} head · {a.status})
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Sale Date">
              <input
                required
                type="date"
                disabled={Boolean(editingSale?.postedToLedger)}
                value={sDate}
                onChange={(e) => setSDate(e.target.value)}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Sale Type">
              <select
                disabled={Boolean(editingSale?.postedToLedger)}
                value={sType}
                onChange={(e) => {
                  const val = e.target.value as AnimalSaleType;
                  setSType(val);
                  if (val === 'carcass_meat') setSPriceMode('carcass');
                  else if (val === 'breeding_stock') setSPriceMode('flat');
                  else setSPriceMode('live');
                }}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              >
                {(Object.keys(SALE_TYPE_LABELS) as AnimalSaleType[]).map((st) => (
                  <option key={st} value={st}>
                    {SALE_TYPE_LABELS[st]}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Head Sold">
              <input
                required
                type="number"
                min="1"
                step="1"
                disabled={Boolean(editingSale?.postedToLedger)}
                value={sHeadSold}
                onChange={(e) => setSHeadSold(e.target.value)}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <FieldLabel label="Live Weight (kg)">
              <input
                type="number"
                min="0"
                step="0.1"
                disabled={Boolean(editingSale?.postedToLedger)}
                value={sLiveKg}
                onChange={(e) => setSLiveKg(e.target.value)}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              />
            </FieldLabel>
            <FieldLabel label="Carcass / Dressed (kg)">
              <input
                type="number"
                min="0"
                step="0.1"
                disabled={Boolean(editingSale?.postedToLedger)}
                value={sCarcassKg}
                onChange={(e) => setSCarcassKg(e.target.value)}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              />
            </FieldLabel>
            <FieldLabel label="Dressing % (auto)">
              <input
                disabled
                value={saleCalc.dressingPct > 0 ? `${saleCalc.dressingPct.toFixed(1)}%` : '—'}
                className={`${inputCls} bg-[#F6F8F6] font-mono text-[#516056]`}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Pricing Basis">
              <select
                disabled={Boolean(editingSale?.postedToLedger)}
                value={sPriceMode}
                onChange={(e) => setSPriceMode(e.target.value as 'live' | 'carcass' | 'flat')}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              >
                <option value="live">Per kg Live Weight</option>
                <option value="carcass">Per kg Carcass Weight</option>
                <option value="flat">Flat Total Amount</option>
              </select>
            </FieldLabel>
            {sPriceMode === 'flat' ? (
              <FieldLabel label={`Total Amount (${currency})`}>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  disabled={Boolean(editingSale?.postedToLedger)}
                  value={sTotalManual}
                  onChange={(e) => setSTotalManual(e.target.value)}
                  className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
                />
              </FieldLabel>
            ) : (
              <FieldLabel label={`Price per kg (${currency})`}>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  disabled={Boolean(editingSale?.postedToLedger)}
                  value={sPricePerKg}
                  onChange={(e) => setSPricePerKg(e.target.value)}
                  className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
                />
              </FieldLabel>
            )}
          </div>

          <div className="rounded-xl bg-[#1E5C3A]/10 border border-[#1E5C3A]/20 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[#516056]">
              Total sale amount
              {saleCalc.effectivePricePerKg > 0
                ? ` · ${formatCurrency(saleCalc.effectivePricePerKg, currency)}/kg`
                : ''}
            </span>
            <span className="font-mono text-sm font-semibold text-[#1E5C3A]">
              {formatCurrency(saleCalc.totalAmount, currency)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Buyer / Abattoir / Auction">
              <input
                maxLength={100}
                disabled={Boolean(editingSale?.postedToLedger)}
                placeholder="e.g., Valley Prime Abattoir"
                value={sBuyer}
                onChange={(e) => setSBuyer(e.target.value)}
                className={`${inputCls} ${editingSale?.postedToLedger ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              />
            </FieldLabel>
            <FieldLabel label="Payment Status">
              <select
                value={sPayStatus}
                onChange={(e) => setSPayStatus(e.target.value as AnimalSalePaymentStatus)}
                className={inputCls}
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
              </select>
            </FieldLabel>
          </div>

          {!editingSale ? (
            <div className="space-y-2 rounded-xl glass-subtle p-3 text-xs text-[#141D17]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sMarkSold}
                  onChange={(e) => setSMarkSold(e.target.checked)}
                  className="rounded border-[#D8E0D8] accent-[#1E5C3A]"
                />
                <span>
                  Automatically mark animal as <strong>Sold</strong> (or decrement herd head count for partial sales)
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sPostToGl}
                  onChange={(e) => setSPostToGl(e.target.checked)}
                  className="rounded border-[#D8E0D8] accent-[#1E5C3A]"
                />
                <span>
                  Post sale income automatically to <strong>Financials</strong> under <em>Livestock & Meat Sales</em>
                </span>
              </label>
            </div>
          ) : null}

          <FieldLabel label="Notes">
            <textarea rows={2} maxLength={300} value={sNotes} onChange={(e) => setSNotes(e.target.value)} className={inputCls} />
          </FieldLabel>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSaleOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" disabled={saleCalc.totalAmount <= 0} className={btnPrimaryCls}>
              {editingSale ? 'Save changes' : 'Record sale'}
            </button>
          </div>
        </form>
      </Modal>

      {/* FULL PRINTABLE & EXPORTABLE ANIMAL REPORT */}
      <AnimalReportModal
        animal={reportAnimal}
        data={data}
        disableEscape={dailyOpen || saleOpen}
        onClose={() => setReportAnimalId(null)}
        onLogDailyOp={(animalId) => {
          openAddDaily(animalId);
        }}
      />

      {/* ADD / EDIT DAILY OPERATION & DAIRY RATION MODAL */}
      <Modal
        open={dailyOpen}
        title={
          editingDaily
            ? `Edit Daily Operation · ${editingDaily.animalTag}`
            : 'Log Daily Operation or Dairy Ration'
        }
        onClose={() => setDailyOpen(false)}
      >
        <form onSubmit={saveDailyLog} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Animal / Group">
              <select
                disabled={Boolean(editingDaily)}
                value={dAnimalId}
                onChange={(e) => setDAnimalId(e.target.value)}
                className={`${inputCls} ${editingDaily ? 'bg-[#F6F8F6] text-[#516056]' : ''}`}
              >
                {data.livestock.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tagId} — {a.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Operation Type">
              <select
                value={dOpType}
                onChange={(e) => {
                  const next = e.target.value as DailyOperationType;
                  setDOpType(next);
                  const meta = OPERATION_TYPE_META[next];
                  setDUnit(meta.defaultUnit);
                  if (!editingDaily) {
                    setDItemName(meta.defaultItem);
                    if (next === 'milking' || next === 'water_intake' || next === 'grazing_rotation' || next === 'health_check' || next === 'weight_bcs') {
                      setDUnitCost('0');
                    }
                  }
                }}
                className={inputCls}
              >
                {OPERATION_TYPE_ORDER.map((op) => (
                  <option key={op} value={op}>
                    {OPERATION_TYPE_META[op].label}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Date">
              <input
                required
                type="date"
                value={dDate}
                onChange={(e) => setDDate(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Session">
              <select
                value={dSession}
                onChange={(e) => setDSession(e.target.value as DailySession)}
                className={inputCls}
              >
                <option value="morning">Morning (AM)</option>
                <option value="midday">Midday</option>
                <option value="evening">Evening (PM)</option>
                <option value="full_day">Full day</option>
              </select>
            </FieldLabel>
          </div>

          <FieldLabel label="Deduct from Inventory (optional)">
            <select
              value={dInvItemId}
              onChange={(e) => {
                const nextId = e.target.value;
                setDInvItemId(nextId);
                if (!nextId) return;
                const sku = data.inventoryItems.find((i) => i.id === nextId);
                if (!sku) return;
                if (!editingDaily) {
                  setDItemName(sku.name);
                }
                setDUnit(sku.unit);
                setDUnitCost(String(sku.unitCost));
              }}
              className={inputCls}
            >
              <option value="">None (log entry only)</option>
              {sortedInventoryForDaily.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.quantity.toLocaleString()} {i.unit} in stock · {i.category})
                </option>
              ))}
            </select>
          </FieldLabel>

          <FieldLabel label="Ration Formula / Operation Name">
            <input
              required
              maxLength={100}
              value={dItemName}
              onChange={(e) => setDItemName(e.target.value)}
              placeholder="e.g. High-Yield Dairy TMR + Alfalfa"
              className={inputCls}
            />
          </FieldLabel>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FieldLabel label="Quantity">
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={dQty}
                onChange={(e) => setDQty(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Unit">
              <input
                required
                maxLength={24}
                value={dUnit}
                onChange={(e) => setDUnit(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label={`Unit Cost (${currency})`}>
              <input
                type="number"
                step="0.01"
                min="0"
                value={dUnitCost}
                onChange={(e) => setDUnitCost(e.target.value)}
                className={inputCls}
              />
            </FieldLabel>
          </div>

          {dailyLinkedPreview ? (
            <div
              className={`text-xs rounded-lg px-3.5 py-2.5 border space-y-1 ${
                dailyLinkedPreview.exceedsAvailable || dailyLinkedPreview.hitsReorder
                  ? 'bg-[#FFFBEB] border-[#FEDF89] text-[#B46912]'
                  : 'bg-[#EEF5F0] border-[#CDE0D3] text-[#1E5C3A]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Stock sync: <strong>{dailyLinkedPreview.item.name}</strong>
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {dailyLinkedPreview.item.quantity.toLocaleString()} → {dailyLinkedPreview.projected.toLocaleString()} {dailyLinkedPreview.item.unit}
                  {dailyLinkedPreview.netChange !== 0
                    ? ` (${dailyLinkedPreview.netChange > 0 ? '+' : ''}${dailyLinkedPreview.netChange})`
                    : ''}
                </span>
              </div>
              {dailyLinkedPreview.exceedsAvailable ? (
                <div>Requested quantity exceeds on-hand stock; balance will stop at 0 {dailyLinkedPreview.item.unit}.</div>
              ) : dailyLinkedPreview.hitsReorder ? (
                <div>At or below reorder threshold ({dailyLinkedPreview.item.reorderPoint.toLocaleString()} {dailyLinkedPreview.item.unit}).</div>
              ) : null}
            </div>
          ) : null}

          {Number(dQty) > 0 && Number(dUnitCost) > 0 ? (
            <div className="text-xs text-[#516056] glass-subtle rounded-xl px-3.5 py-2 flex items-center justify-between">
              <span>Computed operation cost</span>
              <span className="font-mono tabular-nums font-semibold text-[#141D17]">
                {formatCurrency(Number(dQty) * Number(dUnitCost), currency)}
              </span>
            </div>
          ) : null}

          <FieldLabel label="Operator / Attendant">
            <input
              maxLength={80}
              value={dOperator}
              onChange={(e) => setDOperator(e.target.value)}
              placeholder="Elena Ruiz"
              className={inputCls}
            />
          </FieldLabel>

          <FieldLabel label="Notes / Observations">
            <textarea
              rows={2}
              maxLength={300}
              value={dNotes}
              onChange={(e) => setDNotes(e.target.value)}
              placeholder="Butterfat %, bunk intake, gait or hygiene observations..."
              className={inputCls}
            />
          </FieldLabel>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDailyOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" className={btnPrimaryCls}>
              {editingDaily ? 'Save changes' : 'Save daily entry'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
