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
  BookOpen,
  Download,
  Edit3,
  Plus,
  Search,
  Thermometer,
} from 'lucide-react';
import { exportToCsv } from '../../lib/csv';
import { formatSignedQty, roundQty } from '../../lib/stockSync';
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
  type FarmDataBundle,
  type HealthStatus,
  type InventoryCategory,
  type InventoryItem,
  type InventoryMovementSource,
  type InventoryMovementType,
  type MachineryAsset,
  type MachineryStatus,
  type MachineryType,
  type StorageType,
  type StorageUnit,
} from '../../types/farm';

type InvTab = 'inputs' | 'ledger' | 'fleet' | 'storage' | 'guide';

const FLEET_IMG = '/src/assets/images/farm_tractor_fleet_1798015735226.jpg';

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(`${todayIso()}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function computeStorageStatus(temp: number, target: number): HealthStatus {
  const diff = Math.abs(temp - target);
  if (diff > 2.5) return 'alert';
  if (diff > 1.0) return 'warning';
  return 'nominal';
}

interface Props {
  data: FarmDataBundle;
  seeding: boolean;
  onLoadSampleResources: () => Promise<void>;
  createItem: (
    col: 'inventoryItems' | 'machinery' | 'storageUnits',
    id: string,
    payload: never
  ) => Promise<boolean | undefined>;
  updateItem: (
    col: 'inventoryItems' | 'machinery' | 'storageUnits',
    id: string,
    patch: never
  ) => Promise<boolean | undefined>;
  deleteItem: (
    col: 'inventoryItems' | 'machinery' | 'storageUnits',
    id: string
  ) => Promise<boolean | undefined>;
  adjustInventoryManual: (
    itemId: string,
    deltaQty: number,
    movementType: InventoryMovementType,
    sourceLabel: string,
    notes?: string
  ) => Promise<boolean | undefined>;
  createInventoryItemWithLedger: (
    id: string,
    payload: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<boolean | undefined>;
  updateInventoryItemWithLedger: (
    id: string,
    payload: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    prevItem: InventoryItem
  ) => Promise<boolean | undefined>;
  logMachineryRun: (opts: {
    machine: MachineryAsset;
    addHours: number;
    fuelItemId?: string;
    fuelQty?: number;
    date: string;
    notes?: string;
  }) => Promise<boolean | undefined>;
}

export function InventoryModule({
  data,
  seeding,
  onLoadSampleResources,
  createItem,
  updateItem,
  deleteItem,
  adjustInventoryManual,
  createInventoryItemWithLedger,
  updateInventoryItemWithLedger,
  logMachineryRun,
}: Props) {
  const currency = data.profile?.currency || 'USD';
  const [tab, setTab] = useState<InvTab>('inputs');

  // Filters
  const [invSearch, setInvSearch] = useState('');
  const [invCatFilter, setInvCatFilter] = useState<'all' | InventoryCategory>('all');
  const [invStateFilter, setInvStateFilter] = useState<'all' | 'low' | 'expiring' | 'stocked'>('all');
  const [fleetTypeFilter, setFleetTypeFilter] = useState<'all' | MachineryType>('all');
  const [fleetStatusFilter, setFleetStatusFilter] = useState<'all' | MachineryStatus>('all');
  const [storageTypeFilter, setStorageTypeFilter] = useState<'all' | StorageType>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | InventoryMovementType>('all');
  const [ledgerModFilter, setLedgerModFilter] = useState<'all' | InventoryMovementSource>('all');

  // Modals
  const [invOpen, setInvOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [mchOpen, setMchOpen] = useState(false);
  const [editingMch, setEditingMch] = useState<MachineryAsset | null>(null);
  const [stoOpen, setStoOpen] = useState(false);
  const [editingSto, setEditingSto] = useState<StorageUnit | null>(null);
  const [runMachine, setRunMachine] = useState<MachineryAsset | null>(null);
  const [runHours, setRunHours] = useState('10');
  const [runFuelId, setRunFuelId] = useState('');
  const [runFuelQty, setRunFuelQty] = useState('');
  const [runDate, setRunDate] = useState(todayIso());
  const [runNotes, setRunNotes] = useState('');

  // Input form
  const [iName, setIName] = useState('');
  const [iCat, setICat] = useState<InventoryCategory>('seed');
  const [iQty, setIQty] = useState('0');
  const [iUnit, setIUnit] = useState('kg');
  const [iReorder, setIReorder] = useState('50');
  const [iCost, setICost] = useState('0');
  const [iSupplier, setISupplier] = useState('');
  const [iExp, setIExp] = useState('');

  // Machinery form
  const [mName, setMName] = useState('');
  const [mType, setMType] = useState<MachineryType>('tractor');
  const [mModel, setMModel] = useState('');
  const [mStatus, setMStatus] = useState<MachineryStatus>('operational');
  const [mHours, setMHours] = useState('0');
  const [mFuel, setMFuel] = useState('12');
  const [mNextSvc, setMNextSvc] = useState('250');
  const [mPurchVal, setMPurchVal] = useState('80000');
  const [mCurrVal, setMCurrVal] = useState('68000');

  // Storage form
  const [stName, setStName] = useState('');
  const [stType, setStType] = useState<StorageType>('silo');
  const [stCap, setStCap] = useState('50000');
  const [stLvl, setStLvl] = useState('0');
  const [stUnit, setStUnit] = useState('kg');
  const [stTemp, setStTemp] = useState('14');
  const [stTarget, setStTarget] = useState('14');
  const [stContents, setStContents] = useState('');
  const [stExp, setStExp] = useState('');

  // KPI metrics
  const kpis = useMemo(() => {
    const stockValue = data.inventoryItems.reduce(
      (s, i) => s + i.quantity * i.unitCost,
      0
    );
    const lowStock = data.inventoryItems.filter(
      (i) => i.quantity <= i.reorderPoint
    ).length;
    const expiringInputs = data.inventoryItems.filter((i) => {
      const d = daysUntil(i.expirationDate);
      return d !== null && d <= 60;
    }).length;
    const totalPurchase = data.machinery.reduce((s, m) => s + m.purchaseValue, 0);
    const totalBook = data.machinery.reduce((s, m) => s + m.currentValue, 0);
    const depPct =
      totalPurchase > 0
        ? Math.round(((totalPurchase - totalBook) / totalPurchase) * 100)
        : 0;
    const serviceDue = data.machinery.filter(
      (m) => m.status === 'maintenance' || m.operatingHours >= m.nextServiceHours
    ).length;
    const totalCap = data.storageUnits.reduce((s, u) => s + u.capacity, 0);
    const totalFill = data.storageUnits.reduce((s, u) => s + u.currentLevel, 0);
    const storagePct = totalCap > 0 ? Math.round((totalFill / totalCap) * 100) : 0;
    const tempAlerts = data.storageUnits.filter((u) => u.status !== 'nominal').length;

    return {
      stockValue,
      lowStock,
      expiringInputs,
      totalBook,
      depPct,
      serviceDue,
      storagePct,
      tempAlerts,
    };
  }, [data]);

  const filteredInputs = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return data.inventoryItems.filter((i) => {
      if (invCatFilter !== 'all' && i.category !== invCatFilter) return false;
      const isLow = i.quantity <= i.reorderPoint;
      const d = daysUntil(i.expirationDate);
      const isExp = d !== null && d <= 60;
      if (invStateFilter === 'low' && !isLow) return false;
      if (invStateFilter === 'expiring' && !isExp) return false;
      if (invStateFilter === 'stocked' && (isLow || isExp)) return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.supplier.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
      );
    });
  }, [data.inventoryItems, invSearch, invCatFilter, invStateFilter]);

  const stockChartData = useMemo(() => {
    const cats: InventoryCategory[] = ['seed', 'fertilizer', 'pesticide', 'feed', 'fuel'];
    return cats.map((cat) => ({
      name: cat.charAt(0).toUpperCase() + cat.slice(1),
      value: Math.round(
        data.inventoryItems
          .filter((i) => i.category === cat)
          .reduce((s, i) => s + i.quantity * i.unitCost, 0)
      ),
    }));
  }, [data.inventoryItems]);

  const filteredFleet = useMemo(() => {
    return data.machinery.filter((m) => {
      if (fleetTypeFilter !== 'all' && m.type !== fleetTypeFilter) return false;
      if (fleetStatusFilter !== 'all' && m.status !== fleetStatusFilter) return false;
      return true;
    });
  }, [data.machinery, fleetTypeFilter, fleetStatusFilter]);

  const fleetChartData = useMemo(
    () =>
      data.machinery.map((m) => ({
        name: m.name.length > 16 ? `${m.name.slice(0, 15)}…` : m.name,
        purchase: m.purchaseValue,
        current: m.currentValue,
      })),
    [data.machinery]
  );

  const filteredStorage = useMemo(
    () =>
      data.storageUnits.filter((u) =>
        storageTypeFilter === 'all' ? true : u.type === storageTypeFilter
      ),
    [data.storageUnits, storageTypeFilter]
  );

  const fuelOptions = useMemo(() => {
    const rank = (cat: string) => (cat === 'fuel' ? 0 : 1);
    return [...data.inventoryItems].sort((a, b) => rank(a.category) - rank(b.category) || a.name.localeCompare(b.name));
  }, [data.inventoryItems]);

  const runFuelPreview = useMemo(() => {
    if (!runFuelId) return null;
    const item = data.inventoryItems.find((i) => i.id === runFuelId);
    if (!item) return null;
    const qtyNum = Number(runFuelQty) > 0 ? roundQty(Number(runFuelQty)) : 0;
    const projected = Math.max(0, roundQty(item.quantity - qtyNum));
    return {
      item,
      qtyNum,
      projected,
      exceedsAvailable: qtyNum > item.quantity,
      hitsReorder: projected <= item.reorderPoint,
    };
  }, [runFuelId, runFuelQty, data.inventoryItems]);

  const filteredMovements = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return [...data.inventoryMovements]
      .filter((m) => {
        if (ledgerTypeFilter !== 'all' && m.movementType !== ledgerTypeFilter) return false;
        if (ledgerModFilter !== 'all' && m.sourceModule !== ledgerModFilter) return false;
        if (!q) return true;
        return (
          m.itemName.toLowerCase().includes(q) ||
          m.sourceLabel.toLowerCase().includes(q) ||
          m.notes.toLowerCase().includes(q) ||
          m.sourceModule.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dc = (b.date || '').localeCompare(a.date || '');
        if (dc !== 0) return dc;
        const bt = b.createdAt?.toMillis?.() ?? 0;
        const at = a.createdAt?.toMillis?.() ?? 0;
        return bt - at;
      });
  }, [data.inventoryMovements, ledgerSearch, ledgerTypeFilter, ledgerModFilter]);

  const ledgerStats = useMemo(() => {
    const deductedCost = filteredMovements
      .filter((m) => m.movementType === 'deduction')
      .reduce((s, m) => s + m.totalCost, 0);
    const restockedCost = filteredMovements
      .filter((m) => m.movementType === 'restock')
      .reduce((s, m) => s + m.totalCost, 0);
    const reversals = filteredMovements.filter((m) => m.movementType === 'reversal').length;
    return { count: filteredMovements.length, deductedCost, restockedCost, reversals };
  }, [filteredMovements]);

  // Open handlers
  const openAddInv = () => {
    setEditingInv(null);
    setIName('');
    setICat('seed');
    setIQty('0');
    setIUnit('kg');
    setIReorder('50');
    setICost('0');
    setISupplier('');
    setIExp('');
    setInvOpen(true);
  };

  const openEditInv = (i: InventoryItem) => {
    setEditingInv(i);
    setIName(i.name);
    setICat(i.category);
    setIQty(String(i.quantity));
    setIUnit(i.unit);
    setIReorder(String(i.reorderPoint));
    setICost(String(i.unitCost));
    setISupplier(i.supplier);
    setIExp(i.expirationDate);
    setInvOpen(true);
  };

  const openAddMch = () => {
    setEditingMch(null);
    setMName('');
    setMType('tractor');
    setMModel('');
    setMStatus('operational');
    setMHours('0');
    setMFuel('12');
    setMNextSvc('250');
    setMPurchVal('80000');
    setMCurrVal('68000');
    setMchOpen(true);
  };

  const openEditMch = (m: MachineryAsset) => {
    setEditingMch(m);
    setMName(m.name);
    setMType(m.type);
    setMModel(m.model);
    setMStatus(m.status);
    setMHours(String(m.operatingHours));
    setMFuel(String(m.fuelLitersPerHr));
    setMNextSvc(String(m.nextServiceHours));
    setMPurchVal(String(m.purchaseValue));
    setMCurrVal(String(m.currentValue));
    setMchOpen(true);
  };

  const openAddSto = () => {
    setEditingSto(null);
    setStName('');
    setStType('silo');
    setStCap('50000');
    setStLvl('0');
    setStUnit('kg');
    setStTemp('14');
    setStTarget('14');
    setStContents('');
    setStExp('');
    setStoOpen(true);
  };

  const openEditSto = (u: StorageUnit) => {
    setEditingSto(u);
    setStName(u.name);
    setStType(u.type);
    setStCap(String(u.capacity));
    setStLvl(String(u.currentLevel));
    setStUnit(u.unit);
    setStTemp(String(u.temperatureC));
    setStTarget(String(u.targetTempC));
    setStContents(u.contents);
    setStExp(u.expiryDate);
    setStoOpen(true);
  };

  const openRunModal = (m: MachineryAsset) => {
    setRunMachine(m);
    const hrs = 10;
    setRunHours(String(hrs));
    const defaultFuel = data.inventoryItems.find((i) => i.category === 'fuel');
    setRunFuelId(defaultFuel?.id || '');
    setRunFuelQty(defaultFuel && m.fuelLitersPerHr > 0 ? String(roundQty(hrs * m.fuelLitersPerHr)) : '');
    setRunDate(todayIso());
    setRunNotes('');
  };

  // Save handlers
  const saveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: clampStr(iName, 100),
      category: iCat,
      quantity: clampNum(Number(iQty), 0, 10000000),
      unit: clampStr(iUnit, 24),
      reorderPoint: clampNum(Number(iReorder), 0, 10000000),
      unitCost: clampNum(Number(iCost), 0, 1000000),
      supplier: clampStr(iSupplier, 100),
      expirationDate: safeDate(iExp),
    };
    if (editingInv) {
      await updateInventoryItemWithLedger(editingInv.id, payload, editingInv);
    } else {
      await createInventoryItemWithLedger(makeId('inv'), payload);
    }
    setInvOpen(false);
  };

  const saveMachineryRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!runMachine) return;
    const addHours = clampNum(Number(runHours), 0.1, 10000);
    const fuelQty = runFuelId ? clampNum(Number(runFuelQty), 0, 1000000) : 0;
    await logMachineryRun({
      machine: runMachine,
      addHours,
      fuelItemId: runFuelId || undefined,
      fuelQty,
      date: safeDate(runDate) || todayIso(),
      notes: clampStr(runNotes, 300),
    });
    setRunMachine(null);
  };

  const saveMch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingMch) {
      await updateItem(
        'machinery',
        editingMch.id,
        {
          name: clampStr(mName, 100),
          model: clampStr(mModel, 100),
          fuelLitersPerHr: clampNum(Number(mFuel), 0, 500),
          currentValue: clampNum(Number(mCurrVal), 0, 10000000),
          status: mStatus,
        } as never
      );
      if (
        Number(mHours) !== editingMch.operatingHours ||
        Number(mNextSvc) !== editingMch.nextServiceHours
      ) {
        await updateItem(
          'machinery',
          editingMch.id,
          {
            operatingHours: clampNum(Number(mHours), 0, 200000),
            nextServiceHours: clampNum(Number(mNextSvc), 0, 200000),
          } as never
        );
      }
    } else {
      await createItem(
        'machinery',
        makeId('mch'),
        {
          name: clampStr(mName, 100),
          type: mType,
          model: clampStr(mModel, 100),
          status: mStatus,
          operatingHours: clampNum(Number(mHours), 0, 200000),
          fuelLitersPerHr: clampNum(Number(mFuel), 0, 500),
          lastServiceDate: todayIso(),
          nextServiceHours: clampNum(Number(mNextSvc), 0, 200000),
          purchaseValue: clampNum(Number(mPurchVal), 0, 10000000),
          currentValue: clampNum(Number(mCurrVal), 0, 10000000),
        } as never
      );
    }
    setMchOpen(false);
  };

  const saveSto = async (e: React.FormEvent) => {
    e.preventDefault();
    const temp = clampNum(Number(stTemp), -40, 80);
    const target = editingSto
      ? editingSto.targetTempC
      : clampNum(Number(stTarget), -40, 80);
    const status = computeStorageStatus(temp, target);

    if (editingSto) {
      await updateItem(
        'storageUnits',
        editingSto.id,
        {
          currentLevel: clampNum(Number(stLvl), 0, 10000000),
          temperatureC: temp,
          contents: clampStr(stContents, 100),
          expiryDate: safeDate(stExp),
          status,
        } as never
      );
    } else {
      await createItem(
        'storageUnits',
        makeId('sto'),
        {
          name: clampStr(stName, 80),
          type: stType,
          capacity: clampNum(Number(stCap), 0.1, 10000000),
          currentLevel: clampNum(Number(stLvl), 0, 10000000),
          unit: clampStr(stUnit, 24),
          temperatureC: temp,
          targetTempC: target,
          contents: clampStr(stContents, 100),
          expiryDate: safeDate(stExp),
          status,
        } as never
      );
    }
    setStoOpen(false);
  };

  const exportCurrentCsv = () => {
    if (tab === 'inputs') {
      exportToCsv('inventory-inputs', filteredInputs as unknown as Record<string, unknown>[], [
        { key: 'name', label: 'Item' },
        { key: 'category', label: 'Category' },
        { key: 'quantity', label: 'Quantity' },
        { key: 'unit', label: 'Unit' },
        { key: 'reorderPoint', label: 'Reorder Point' },
        { key: 'unitCost', label: 'Unit Cost' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'expirationDate', label: 'Expiration Date' },
      ]);
    } else if (tab === 'ledger') {
      exportToCsv('stock-movement-ledger', filteredMovements as unknown as Record<string, unknown>[], [
        { key: 'date', label: 'Date' },
        { key: 'movementType', label: 'Type' },
        { key: 'itemName', label: 'Item' },
        { key: 'sourceModule', label: 'Module' },
        { key: 'sourceLabel', label: 'Source' },
        { key: 'deltaQty', label: 'Change' },
        { key: 'unit', label: 'Unit' },
        { key: 'balanceAfter', label: 'Balance After' },
        { key: 'totalCost', label: 'Cost' },
        { key: 'notes', label: 'Notes' },
      ]);
    } else if (tab === 'fleet') {
      exportToCsv('machinery-fleet', filteredFleet as unknown as Record<string, unknown>[], [
        { key: 'name', label: 'Asset' },
        { key: 'type', label: 'Type' },
        { key: 'model', label: 'Model' },
        { key: 'status', label: 'Status' },
        { key: 'operatingHours', label: 'Hours' },
        { key: 'nextServiceHours', label: 'Next Service Hrs' },
        { key: 'fuelLitersPerHr', label: 'Fuel (L/hr)' },
        { key: 'purchaseValue', label: 'Purchase Value' },
        { key: 'currentValue', label: 'Book Value' },
      ]);
    } else if (tab === 'storage') {
      exportToCsv('storage-units', filteredStorage as unknown as Record<string, unknown>[], [
        { key: 'name', label: 'Unit' },
        { key: 'type', label: 'Type' },
        { key: 'contents', label: 'Contents' },
        { key: 'currentLevel', label: 'Current Level' },
        { key: 'capacity', label: 'Capacity' },
        { key: 'unit', label: 'Unit' },
        { key: 'temperatureC', label: 'Temp (C)' },
        { key: 'targetTempC', label: 'Target (C)' },
        { key: 'expiryDate', label: 'Expiry' },
        { key: 'status', label: 'Status' },
      ]);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <MetricBlock
          label="Input Stock Value"
          value={formatCurrency(kpis.stockValue, currency)}
          sublabel={`${data.inventoryItems.length} SKUs tracked`}
        />
        <MetricBlock
          label="Low Stock Alerts"
          value={String(kpis.lowStock)}
          sublabel="At or below reorder point"
          tone={kpis.lowStock > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Expiring (60d)"
          value={String(kpis.expiringInputs)}
          sublabel="Seeds, feed & chemicals"
          tone={kpis.expiringInputs > 0 ? 'warning' : 'good'}
        />
        <MetricBlock
          label="Fleet Book Value"
          value={formatCurrency(kpis.totalBook, currency)}
          sublabel={`-${kpis.depPct}% accumulated depr.`}
        />
        <MetricBlock
          label="Service Due"
          value={String(kpis.serviceDue)}
          sublabel={`${data.machinery.length} fleet assets`}
          tone={kpis.serviceDue > 0 ? 'alert' : 'good'}
        />
        <MetricBlock
          label="Storage Fill"
          value={`${kpis.storagePct}%`}
          sublabel={kpis.tempAlerts > 0 ? `${kpis.tempAlerts} temp/status check` : 'All temps nominal'}
          tone={kpis.tempAlerts > 0 ? 'warning' : 'good'}
        />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabBar
          tabs={[
            { id: 'inputs', label: 'Input Stock', count: data.inventoryItems.length },
            { id: 'ledger', label: 'Stock Ledger', count: data.inventoryMovements.length },
            { id: 'fleet', label: 'Machinery & Fleet', count: data.machinery.length },
            { id: 'storage', label: 'Silos & Cold Chain', count: data.storageUnits.length },
            { id: 'guide', label: 'Working Instructions' },
          ]}
          active={tab}
          onChange={setTab}
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onLoadSampleResources()}
            disabled={seeding}
            className={btnSecondaryCls}
          >
            {seeding ? 'Loading...' : 'Load sample resources'}
          </button>

          {tab !== 'guide' ? (
            <button type="button" onClick={exportCurrentCsv} className={btnSecondaryCls}>
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          ) : null}

          {tab === 'inputs' || tab === 'ledger' ? (
            <button type="button" onClick={openAddInv} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Add input
            </button>
          ) : tab === 'fleet' ? (
            <button type="button" onClick={openAddMch} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Add machine
            </button>
          ) : tab === 'storage' ? (
            <button type="button" onClick={openAddSto} className={btnPrimaryCls}>
              <Plus className="w-3.5 h-3.5" />
              Add storage unit
            </button>
          ) : (
            <button type="button" onClick={() => setTab('inputs')} className={btnPrimaryCls}>
              <BookOpen className="w-3.5 h-3.5" />
              Open input stock
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: INPUT STOCK */}
      {tab === 'inputs' ? (
        <div className="space-y-6">
          {data.inventoryItems.length > 0 ? (
            <Panel className="p-5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Stock Value by Input Category
              </h3>
              <p className="text-xs text-[#516056] mb-4">
                On-hand inventory valuation across seeds, fertilizers, crop
                protection, feed, and fuel.
              </p>
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stockChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#516056' }} axisLine={{ stroke: '#D8E0D8' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} width={56} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v) => formatCurrency(Number(v), currency)}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #D8E0D8', fontSize: '12px' }}
                    />
                    <Bar dataKey="value" name="Valuation" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          ) : null}

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Search item or supplier..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by input category"
                  value={invCatFilter}
                  onChange={(e) => setInvCatFilter(e.target.value as 'all' | InventoryCategory)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All categories</option>
                  <option value="seed">Seed</option>
                  <option value="fertilizer">Fertilizer</option>
                  <option value="pesticide">Pesticide</option>
                  <option value="feed">Feed</option>
                  <option value="fuel">Fuel</option>
                </select>
                <select
                  aria-label="Filter by stock status"
                  value={invStateFilter}
                  onChange={(e) => setInvStateFilter(e.target.value as 'all' | 'low' | 'expiring' | 'stocked')}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All stock states</option>
                  <option value="low">Needs reorder</option>
                  <option value="expiring">Expiring within 60d</option>
                  <option value="stocked">Healthy stock</option>
                </select>
              </div>
            </div>

            {filteredInputs.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={data.inventoryItems.length === 0 ? 'No input inventory tracked' : 'No matching items'}
                  description={
                    data.inventoryItems.length === 0
                      ? 'Load the sample resource bundle (8 inputs, 5 machines, and 4 storage units) or add your first SKU.'
                      : 'Adjust your search term or category/status filters.'
                  }
                  actionLabel={data.inventoryItems.length === 0 ? 'Load sample resources' : 'Clear filters'}
                  onAction={() => {
                    if (data.inventoryItems.length === 0) void onLoadSampleResources();
                    else {
                      setInvSearch('');
                      setInvCatFilter('all');
                      setInvStateFilter('all');
                    }
                  }}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Item</th>
                      <th className="py-2.5 px-4 font-medium">Category</th>
                      <th className="py-2.5 px-4 font-medium">Supplier</th>
                      <th className="py-2.5 px-4 font-medium text-right">Stock</th>
                      <th className="py-2.5 px-4 font-medium text-right">Reorder At</th>
                      <th className="py-2.5 px-4 font-medium text-right">Value</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Adjust / Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredInputs.map((i) => {
                      const low = i.quantity <= i.reorderPoint;
                      const expDays = daysUntil(i.expirationDate);
                      const expSoon = expDays !== null && expDays <= 60;
                      return (
                        <tr key={i.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-[#141D17]">{i.name}</div>
                            <div className={`text-[11px] font-mono ${expSoon ? 'text-[#B46912]' : 'text-[#516056]'}`}>
                              Exp: {i.expirationDate || 'N/A'}
                              {expSoon ? ` (${expDays < 0 ? 'expired' : `in ${expDays}d`})` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 capitalize whitespace-nowrap">{i.category}</td>
                          <td className="py-2.5 px-4 text-[#516056] whitespace-nowrap">{i.supplier || '—'}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {i.quantity.toLocaleString()} {i.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#516056] whitespace-nowrap">
                            {i.reorderPoint.toLocaleString()} {i.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatCurrency(i.quantity * i.unitCost, currency)}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText
                              label={low ? 'Reorder' : expSoon ? 'Check expiry' : 'Stocked'}
                              tone={low ? 'alert' : expSoon ? 'warning' : 'good'}
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void adjustInventoryManual(i.id, -10, 'adjustment', 'Quick manual draw (-10)')
                                }
                                className="px-2 py-1 text-[11px] font-mono border border-[#D8E0D8] rounded hover:bg-[#EEF2EE] cursor-pointer"
                              >
                                -10
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void adjustInventoryManual(i.id, 50, 'restock', 'Quick restock (+50)')
                                }
                                className="px-2 py-1 text-[11px] font-mono border border-[#D8E0D8] rounded hover:bg-[#EEF2EE] cursor-pointer"
                              >
                                +50
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditInv(i)}
                                aria-label={`Edit ${i.name}`}
                                className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <DeleteButton onClick={() => void deleteItem('inventoryItems', i.id)} />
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

      {/* TAB 1B: STOCK LEDGER (AUDIT TRAIL) */}
      {tab === 'ledger' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock
              label="Ledger Entries"
              value={String(ledgerStats.count)}
              sublabel="Matching stock movements"
            />
            <MetricBlock
              label="Consumed Value"
              value={formatCurrency(ledgerStats.deductedCost, currency)}
              sublabel="Auto-deducted & logged draws"
            />
            <MetricBlock
              label="Restocked Value"
              value={formatCurrency(ledgerStats.restockedCost, currency)}
              sublabel="Receipts & initial stock"
              tone={ledgerStats.restockedCost > 0 ? 'good' : 'default'}
            />
            <MetricBlock
              label="Reversals"
              value={String(ledgerStats.reversals)}
              sublabel="From edits or deleted logs"
            />
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search item, source, or note..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F6F8F6] border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter movement type"
                  value={ledgerTypeFilter}
                  onChange={(e) => setLedgerTypeFilter(e.target.value as 'all' | InventoryMovementType)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All types</option>
                  <option value="deduction">Deductions</option>
                  <option value="restock">Restocks</option>
                  <option value="reversal">Reversals</option>
                  <option value="adjustment">Adjustments</option>
                </select>
                <select
                  aria-label="Filter source module"
                  value={ledgerModFilter}
                  onChange={(e) => setLedgerModFilter(e.target.value as 'all' | InventoryMovementSource)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg focus:outline-none focus:border-[#1E5C3A]"
                >
                  <option value="all">All modules</option>
                  <option value="livestock">Livestock</option>
                  <option value="crops">Crops & Fields</option>
                  <option value="machinery">Machinery & Fleet</option>
                  <option value="inventory">Inventory</option>
                </select>
              </div>
            </div>

            {filteredMovements.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title={data.inventoryMovements.length === 0 ? 'No stock movements recorded yet' : 'No matching movements'}
                  description={
                    data.inventoryMovements.length === 0
                      ? 'Deduct inputs when logging Livestock daily rations, Crop scouting treatments, Machinery fuel runs, or quick restocks to build a complete audit trail.'
                      : 'Clear or adjust your search, type, or module filters.'
                  }
                  actionLabel={data.inventoryMovements.length === 0 ? 'Go to Input Stock' : 'Clear filters'}
                  onAction={() => {
                    if (data.inventoryMovements.length === 0) setTab('inputs');
                    else {
                      setLedgerSearch('');
                      setLedgerTypeFilter('all');
                      setLedgerModFilter('all');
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
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium">Item</th>
                      <th className="py-2.5 px-4 font-medium">Module & Source</th>
                      <th className="py-2.5 px-4 font-medium text-right">Change</th>
                      <th className="py-2.5 px-4 font-medium text-right">Balance After</th>
                      <th className="py-2.5 px-4 font-medium text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE7]">
                    {filteredMovements.map((m) => {
                      const tone =
                        m.movementType === 'restock'
                          ? 'good'
                          : m.movementType === 'reversal'
                            ? 'water'
                            : m.movementType === 'deduction'
                              ? 'warning'
                              : 'neutral';
                      return (
                        <tr key={m.id} className="hover:bg-[#F6F8F6]">
                          <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{m.date}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <StatusText label={m.movementType} tone={tone} />
                          </td>
                          <td className="py-2.5 px-4 font-medium text-[#141D17] whitespace-nowrap">
                            {m.itemName}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="text-[#141D17]">
                              <span className="capitalize text-[#516056]">{m.sourceModule}</span>
                              {m.sourceLabel ? ` · ${m.sourceLabel}` : ''}
                            </div>
                            {m.notes ? (
                              <div className="text-[11px] text-[#516056] truncate max-w-[280px]">{m.notes}</div>
                            ) : null}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                              m.deltaQty > 0 ? 'text-[#1E5C3A]' : 'text-[#B42318]'
                            }`}
                          >
                            {formatSignedQty(m.deltaQty, m.unit)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[#516056]">
                            {m.balanceAfter.toLocaleString()} {m.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {m.totalCost > 0 ? formatCurrency(m.totalCost, currency) : '—'}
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

      {/* TAB 2: MACHINERY & FLEET */}
      {tab === 'fleet' ? (
        <div className="space-y-6">
          {data.machinery.length > 0 ? (
            <Panel className="p-5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Fleet Purchase vs. Depreciated Book Value
              </h3>
              <p className="text-xs text-[#516056] mb-4">
                Compare original acquisition cost against current depreciated asset value.
              </p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fleetChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE7" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#516056' }} axisLine={{ stroke: '#D8E0D8' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#516056', fontFamily: 'IBM Plex Mono' }} width={64} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v) => formatCurrency(Number(v), currency)}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #D8E0D8', fontSize: '12px' }}
                    />
                    <Bar dataKey="purchase" name="Purchase Value" fill="#B6C4B8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="current" name="Current Value" fill="#1E5C3A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#516056]">
              Showing {filteredFleet.length} of {data.machinery.length} fleet assets
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter machinery type"
                value={fleetTypeFilter}
                onChange={(e) => setFleetTypeFilter(e.target.value as 'all' | MachineryType)}
                className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg"
              >
                <option value="all">All equipment types</option>
                <option value="tractor">Tractors</option>
                <option value="harvester">Harvesters</option>
                <option value="sprayer">Sprayers</option>
                <option value="planter">Planters</option>
                <option value="utility">Utility loaders</option>
              </select>
              <select
                aria-label="Filter machinery status"
                value={fleetStatusFilter}
                onChange={(e) => setFleetStatusFilter(e.target.value as 'all' | MachineryStatus)}
                className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg"
              >
                <option value="all">All statuses</option>
                <option value="operational">Operational</option>
                <option value="maintenance">Maintenance</option>
                <option value="parked">Parked</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredFleet.length === 0 ? (
              <div className="md:col-span-2">
                <EmptyState
                  title="No machinery assets found"
                  description="Track tractors, combines, sprayers, planters, and loaders with service hours, fuel burn, and depreciation."
                  actionLabel={data.machinery.length === 0 ? 'Load sample resources' : 'Add machine'}
                  onAction={() => {
                    if (data.machinery.length === 0) void onLoadSampleResources();
                    else openAddMch();
                  }}
                />
              </div>
            ) : (
              filteredFleet.map((m) => {
                const hrsRemaining = m.nextServiceHours - m.operatingHours;
                const serviceDue = hrsRemaining <= 0;
                const serviceWarn = !serviceDue && hrsRemaining <= 25;
                const depreciationPct =
                  m.purchaseValue > 0
                    ? Math.round(((m.purchaseValue - m.currentValue) / m.purchaseValue) * 100)
                    : 0;
                const intervalPct = Math.min(
                  100,
                  Math.max(0, 100 - (Math.max(0, hrsRemaining) / 250) * 100)
                );

                return (
                  <Panel key={m.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#516056] capitalize">
                          {m.type} · {m.model || 'Standard'}
                        </div>
                        <h3 className="text-base font-semibold font-display text-[#141D17] mt-0.5">
                          {m.name}
                        </h3>
                      </div>
                      <StatusText
                        label={serviceDue ? 'Service overdue' : m.status}
                        tone={serviceDue || m.status === 'maintenance' ? 'alert' : serviceWarn ? 'warning' : 'good'}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-[#516056]">Service Interval</span>
                        <span className={`font-mono tabular-nums ${serviceDue ? 'text-[#B42318] font-medium' : serviceWarn ? 'text-[#B46912]' : 'text-[#141D17]'}`}>
                          {serviceDue
                            ? `${Math.abs(hrsRemaining)} hrs overdue`
                            : `${hrsRemaining} hrs remaining`}
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#EEF2EE] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            serviceDue ? 'bg-[#B42318]' : serviceWarn ? 'bg-[#B46912]' : 'bg-[#1E5C3A]'
                          }`}
                          style={{ width: `${intervalPct}%` }}
                        />
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs border-y border-[#E7ECE7] py-3">
                      <div>
                        <dt className="text-[#516056]">Operating Hours</dt>
                        <dd className="font-mono tabular-nums font-medium text-[#141D17] mt-0.5">
                          {m.operatingHours.toLocaleString()} hrs
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#516056]">Fuel Rate (est. cost)</dt>
                        <dd className="font-mono tabular-nums text-[#141D17] mt-0.5">
                          {m.fuelLitersPerHr} L/hr
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#516056]">Last Service</dt>
                        <dd className="font-mono tabular-nums text-[#141D17] mt-0.5">
                          {m.lastServiceDate || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#516056]">Book Value (-{depreciationPct}%)</dt>
                        <dd className="font-mono tabular-nums text-[#141D17] mt-0.5">
                          {formatCurrency(m.currentValue, currency)}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openRunModal(m)}
                          className={btnSecondaryCls}
                        >
                          Log hours & fuel
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateItem(
                              'machinery',
                              m.id,
                              {
                                status: 'operational',
                                lastServiceDate: todayIso(),
                                nextServiceHours: m.operatingHours + 250,
                              } as never
                            )
                          }
                          className={btnSecondaryCls}
                        >
                          Complete service
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditMch(m)}
                          aria-label={`Edit ${m.name}`}
                          className="p-1.5 text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded-md cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <DeleteButton onClick={() => void deleteItem('machinery', m.id)} />
                      </div>
                    </div>
                  </Panel>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: STORAGE & COLD CHAIN */}
      {tab === 'storage' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#516056]">
              Status updates automatically when temperature deviates &gt;1°C (warning) or &gt;2.5°C (alert) from target.
            </div>
            <select
              aria-label="Filter storage type"
              value={storageTypeFilter}
              onChange={(e) => setStorageTypeFilter(e.target.value as 'all' | StorageType)}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E0D8] rounded-lg"
            >
              <option value="all">All unit types</option>
              <option value="silo">Grain silos</option>
              <option value="cold_storage">Cold storage</option>
              <option value="warehouse">Warehouses</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredStorage.length === 0 ? (
              <div className="md:col-span-2">
                <EmptyState
                  title="No storage units configured"
                  description="Monitor grain silo fill levels, cold room temperatures, and perishable expiration windows."
                  actionLabel={data.storageUnits.length === 0 ? 'Load sample resources' : 'Add storage unit'}
                  onAction={() => {
                    if (data.storageUnits.length === 0) void onLoadSampleResources();
                    else openAddSto();
                  }}
                />
              </div>
            ) : (
              filteredStorage.map((s) => {
                const fillPct = Math.min(100, Math.round((s.currentLevel / s.capacity) * 100));
                const expDays = daysUntil(s.expiryDate);
                const tempDelta = s.temperatureC - s.targetTempC;
                return (
                  <Panel key={s.id} className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#516056] capitalize">
                          {s.type.replace(/_/g, ' ')} · {s.contents || 'Empty'}
                        </div>
                        <h3 className="text-base font-semibold font-display text-[#141D17] mt-0.5">
                          {s.name}
                        </h3>
                      </div>
                      <StatusText
                        label={s.status}
                        tone={s.status === 'alert' ? 'alert' : s.status === 'warning' ? 'warning' : 'good'}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-[#516056]">Capacity Fill</span>
                        <span className="font-mono tabular-nums text-[#141D17]">
                          {s.currentLevel.toLocaleString()} / {s.capacity.toLocaleString()} {s.unit} ({fillPct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-[#EEF2EE] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            fillPct >= 90 ? 'bg-[#B46912]' : 'bg-[#1E5C3A]'
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E7ECE7]">
                      <div className="flex items-center gap-1.5 font-mono tabular-nums">
                        <Thermometer className={`w-3.5 h-3.5 ${s.status === 'alert' ? 'text-[#B42318]' : s.status === 'warning' ? 'text-[#B46912]' : 'text-[#1E5C3A]'}`} />
                        <span>
                          <strong>{s.temperatureC}°C</strong>{' '}
                          <span className="text-[#516056]">
                            (target {s.targetTempC}°C, {tempDelta >= 0 ? '+' : ''}{tempDelta.toFixed(1)}°)
                          </span>
                        </span>
                      </div>
                      <div className={`text-right font-mono tabular-nums ${expDays !== null && expDays <= 14 ? 'text-[#B42318] font-medium' : 'text-[#516056]'}`}>
                        Exp: {s.expiryDate || '—'}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#E7ECE7]">
                      <button
                        type="button"
                        onClick={() => openEditSto(s)}
                        className={btnSecondaryCls}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Update level / temp
                      </button>
                      <DeleteButton onClick={() => void deleteItem('storageUnits', s.id)} />
                    </div>
                  </Panel>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 4: WORKING INSTRUCTIONS */}
      {tab === 'guide' ? (
        <div className="space-y-6">
          <Panel className="overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-center">
              <h2 className="text-xl font-semibold font-display text-[#141D17]">
                Resource & Inventory Working Instructions
              </h2>
              <p className="mt-2 text-sm text-[#516056] leading-relaxed max-w-xl">
                Keep consumables stocked, machinery maintained ahead of peak
                fieldwork, and harvested crops stored within safe temperature
                and moisture limits.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onLoadSampleResources()}
                  disabled={seeding}
                  className={btnPrimaryCls}
                >
                  {seeding ? 'Loading...' : 'Load sample resources'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('inputs')}
                  className={btnSecondaryCls}
                >
                  Go to Input Stock
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 min-h-[200px] bg-gradient-to-br from-[#3C463B] to-[#1D241C]">
              <img
                src={FLEET_IMG}
                alt="Precision agricultural tractor operating across parallel rows"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                01. Input Inventory & Reordering
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Log seeds, fertilizers, crop protection products, feed, and fuel with accurate unit cost and supplier.</li>
                <li>Set a realistic <strong>Reorder At</strong> threshold reflecting supplier lead time plus peak application buffer.</li>
                <li>Use <strong>-10 / +50</strong> buttons for rapid stock adjustments, or click Edit for exact counts; every change is logged.</li>
                <li>Filter by <em>Expiring within 60d</em> monthly to rotate older chemical or feed lots first (FIFO).</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                02. Fleet Maintenance & Fuel Deduction
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Record every tractor, harvester, sprayer, planter, and loader with initial purchase value and current book value.</li>
                <li>After field work, click <strong>Log hours & fuel</strong> to add operating hours and deduct consumed fuel automatically from inventory.</li>
                <li>Assets within 25 hours of service display a warning; overdue assets automatically show on the Overview alerts panel.</li>
                <li>Click <strong>Complete service</strong> once maintenance finishes to reset status to <em>Operational</em> and schedule the next +250 hr interval.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                03. Grain Silos & Cold Chain
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Create a unit for each grain silo, cold room, or input warehouse with maximum capacity and target storage temperature.</li>
                <li>Click <strong>Update level / temp</strong> after loading a harvest batch or performing daily thermometer inspections.</li>
                <li>Deviations above <span className="font-mono text-[#141D17]">1.0°C</span> flag a warning; above <span className="font-mono text-[#141D17]">2.5°C</span> trigger a cold-chain alert.</li>
                <li>Prioritize shipping lots whose perishable expiry dates fall within 14 days.</li>
              </ol>
            </Panel>

            <Panel className="p-5 space-y-2.5">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                04. Automatic Stock Sync & Audit Ledger
              </h3>
              <ol className="text-xs text-[#516056] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Select a linked SKU in <strong>Livestock → Daily Ops & Rations</strong> or <strong>Crops → Scouting</strong> to deduct feed, supplements, or sprays automatically.</li>
                <li>Editing or deleting a linked Livestock or Crop log automatically reconciles or restores the deducted quantity in stock.</li>
                <li>Amber alerts trigger whenever a deduction brings stock at or below its <strong>Reorder At</strong> threshold.</li>
                <li>Open the <strong>Stock Ledger</strong> tab anytime to review the immutable history of deductions, restocks, reversals, and adjustments.</li>
              </ol>
            </Panel>
          </div>

          <Panel className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E7ECE7]">
              <h3 className="text-sm font-semibold font-display text-[#141D17]">
                Recommended Storage Temperature Reference
              </h3>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                <tr>
                  <th className="py-2 px-4 font-medium">Commodity / Input</th>
                  <th className="py-2 px-4 font-medium text-right">Target Temp</th>
                  <th className="py-2 px-4 font-medium">Unit Type</th>
                  <th className="py-2 px-4 font-medium">Inspection Cadence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7ECE7]">
                <tr><td className="py-2 px-4 font-medium">Leafy Greens & Berries</td><td className="py-2 px-4 text-right font-mono tabular-nums">1°C – 3°C</td><td className="py-2 px-4 text-[#516056]">Cold storage</td><td className="py-2 px-4 text-[#516056]">Twice daily</td></tr>
                <tr><td className="py-2 px-4 font-medium">Tomatoes & Fresh Produce</td><td className="py-2 px-4 text-right font-mono tabular-nums">4°C – 8°C</td><td className="py-2 px-4 text-[#516056]">Cold storage</td><td className="py-2 px-4 text-[#516056]">Daily</td></tr>
                <tr><td className="py-2 px-4 font-medium">Wheat, Barley & Shelled Corn</td><td className="py-2 px-4 text-right font-mono tabular-nums">12°C – 16°C</td><td className="py-2 px-4 text-[#516056]">Grain silo</td><td className="py-2 px-4 text-[#516056]">Weekly</td></tr>
                <tr><td className="py-2 px-4 font-medium">Seeds, Fertilizer & Dry Ration</td><td className="py-2 px-4 text-right font-mono tabular-nums">15°C – 22°C</td><td className="py-2 px-4 text-[#516056]">Dry warehouse</td><td className="py-2 px-4 text-[#516056]">Monthly</td></tr>
              </tbody>
            </table>
          </Panel>
        </div>
      ) : null}

      {/* ADD / EDIT INPUT MODAL */}
      <Modal
        open={invOpen}
        title={editingInv ? `Edit ${editingInv.name}` : 'Add Farm Input Stock'}
        onClose={() => setInvOpen(false)}
      >
        <form onSubmit={saveInv} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Item Name">
              <input required maxLength={100} value={iName} onChange={(e) => setIName(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Category">
              <select value={iCat} onChange={(e) => setICat(e.target.value as InventoryCategory)} className={inputCls}>
                <option value="seed">Seed</option>
                <option value="fertilizer">Fertilizer</option>
                <option value="pesticide">Pesticide</option>
                <option value="feed">Animal Feed</option>
                <option value="fuel">Fuel</option>
              </select>
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <FieldLabel label="Quantity">
              <input required type="number" min="0" step="0.1" value={iQty} onChange={(e) => setIQty(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Unit">
              <input required maxLength={24} value={iUnit} onChange={(e) => setIUnit(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Reorder At">
              <input required type="number" min="0" value={iReorder} onChange={(e) => setIReorder(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label={`Unit Cost (${currency})`}>
              <input required type="number" min="0" step="0.01" value={iCost} onChange={(e) => setICost(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Supplier">
              <input maxLength={100} value={iSupplier} onChange={(e) => setISupplier(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Expiration Date">
              <input type="date" value={iExp} onChange={(e) => setIExp(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInvOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingInv ? 'Save changes' : 'Save input'}</button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT MACHINERY MODAL */}
      <Modal
        open={mchOpen}
        title={editingMch ? `Edit ${editingMch.name}` : 'Add Machinery Asset'}
        onClose={() => setMchOpen(false)}
      >
        <form onSubmit={saveMch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Asset Name">
              <input required maxLength={100} value={mName} onChange={(e) => setMName(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label={editingMch ? 'Status' : 'Type'}>
              {editingMch ? (
                <select value={mStatus} onChange={(e) => setMStatus(e.target.value as MachineryStatus)} className={inputCls}>
                  <option value="operational">Operational</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="parked">Parked</option>
                </select>
              ) : (
                <select value={mType} onChange={(e) => setMType(e.target.value as MachineryType)} className={inputCls}>
                  <option value="tractor">Tractor</option>
                  <option value="harvester">Harvester</option>
                  <option value="sprayer">Sprayer</option>
                  <option value="planter">Planter</option>
                  <option value="utility">Utility</option>
                </select>
              )}
            </FieldLabel>
          </div>
          <FieldLabel label="Model">
            <input maxLength={100} value={mModel} onChange={(e) => setMModel(e.target.value)} className={inputCls} />
          </FieldLabel>
          <div className="grid grid-cols-3 gap-4">
            <FieldLabel label="Hours">
              <input type="number" min="0" value={mHours} onChange={(e) => setMHours(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Next Service">
              <input type="number" min="0" value={mNextSvc} onChange={(e) => setMNextSvc(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Fuel (L/hr)">
              <input type="number" step="0.1" min="0" value={mFuel} onChange={(e) => setMFuel(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {!editingMch ? (
              <FieldLabel label={`Purchase Value (${currency})`}>
                <input type="number" min="0" value={mPurchVal} onChange={(e) => setMPurchVal(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : null}
            <FieldLabel label={`Current Book Value (${currency})`}>
              <input type="number" min="0" value={mCurrVal} onChange={(e) => setMCurrVal(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMchOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingMch ? 'Save changes' : 'Save asset'}</button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT STORAGE MODAL */}
      <Modal
        open={stoOpen}
        title={editingSto ? `Update ${editingSto.name}` : 'Add Storage Unit'}
        onClose={() => setStoOpen(false)}
      >
        <form onSubmit={saveSto} className="space-y-4">
          {!editingSto ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Unit Name">
                <input required maxLength={80} value={stName} onChange={(e) => setStName(e.target.value)} className={inputCls} />
              </FieldLabel>
              <FieldLabel label="Type">
                <select value={stType} onChange={(e) => setStType(e.target.value as StorageType)} className={inputCls}>
                  <option value="silo">Grain Silo</option>
                  <option value="cold_storage">Cold Storage</option>
                  <option value="warehouse">Warehouse</option>
                </select>
              </FieldLabel>
            </div>
          ) : null}
          <div className="grid grid-cols-3 gap-4">
            {!editingSto ? (
              <FieldLabel label="Capacity">
                <input required type="number" min="1" value={stCap} onChange={(e) => setStCap(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : null}
            <FieldLabel label="Current Level">
              <input required type="number" min="0" value={stLvl} onChange={(e) => setStLvl(e.target.value)} className={inputCls} />
            </FieldLabel>
            {!editingSto ? (
              <FieldLabel label="Unit">
                <input required maxLength={24} value={stUnit} onChange={(e) => setStUnit(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FieldLabel label="Current Temp (°C)">
              <input type="number" step="0.1" value={stTemp} onChange={(e) => setStTemp(e.target.value)} className={inputCls} />
            </FieldLabel>
            {!editingSto ? (
              <FieldLabel label="Target Temp (°C)">
                <input type="number" step="0.1" value={stTarget} onChange={(e) => setStTarget(e.target.value)} className={inputCls} />
              </FieldLabel>
            ) : (
              <FieldLabel label="Target Temp (°C)">
                <input disabled value={`${editingSto.targetTempC}°C`} className={`${inputCls} bg-[#F6F8F6] text-[#516056]`} />
              </FieldLabel>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FieldLabel label="Contents">
              <input maxLength={100} value={stContents} onChange={(e) => setStContents(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Expiry Date">
              <input type="date" value={stExp} onChange={(e) => setStExp(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setStoOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>{editingSto ? 'Update unit' : 'Save storage unit'}</button>
          </div>
        </form>
      </Modal>

      {/* LOG MACHINE HOURS & FUEL MODAL */}
      <Modal
        open={Boolean(runMachine)}
        title={runMachine ? `Log Operating Hours & Fuel · ${runMachine.name}` : 'Log Hours & Fuel'}
        onClose={() => setRunMachine(null)}
      >
        {runMachine ? (
          <form onSubmit={saveMachineryRun} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Hours Run">
                <input
                  required
                  type="number"
                  step="0.5"
                  min="0.1"
                  value={runHours}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setRunHours(nextVal);
                    const hrs = Number(nextVal);
                    if (runFuelId && hrs > 0 && runMachine.fuelLitersPerHr > 0) {
                      setRunFuelQty(String(roundQty(hrs * runMachine.fuelLitersPerHr)));
                    }
                  }}
                  className={inputCls}
                />
              </FieldLabel>
              <FieldLabel label="Date">
                <input
                  required
                  type="date"
                  value={runDate}
                  onChange={(e) => setRunDate(e.target.value)}
                  className={inputCls}
                />
              </FieldLabel>
            </div>
            <div className="text-xs text-[#516056] glass-subtle rounded-xl px-3.5 py-2 flex items-center justify-between">
              <span>New meter reading</span>
              <span className="font-mono tabular-nums font-medium text-[#141D17]">
                {runMachine.operatingHours.toLocaleString()} → {(runMachine.operatingHours + (Number(runHours) > 0 ? Number(runHours) : 0)).toLocaleString()} hrs
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel label="Deduct Fuel from Inventory (optional)">
                  <select
                    value={runFuelId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setRunFuelId(nextId);
                      const hrs = Number(runHours);
                      if (nextId && hrs > 0 && runMachine.fuelLitersPerHr > 0) {
                        setRunFuelQty(String(roundQty(hrs * runMachine.fuelLitersPerHr)));
                      } else if (!nextId) {
                        setRunFuelQty('');
                      }
                    }}
                    className={inputCls}
                  >
                    <option value="">None (log hours only)</option>
                    {fuelOptions.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.quantity.toLocaleString()} {i.unit} · {i.category})
                      </option>
                    ))}
                  </select>
                </FieldLabel>
              </div>
              <FieldLabel label={runFuelPreview ? `Fuel (${runFuelPreview.item.unit})` : 'Fuel Used'}>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  disabled={!runFuelId}
                  value={runFuelQty}
                  onChange={(e) => setRunFuelQty(e.target.value)}
                  placeholder="0"
                  className={`${inputCls} ${!runFuelId ? 'bg-[#F6F8F6] text-[#7A887E]' : ''}`}
                />
              </FieldLabel>
            </div>
            {runFuelPreview && runFuelPreview.qtyNum > 0 ? (
              <div
                className={`text-xs rounded-lg px-3.5 py-2.5 border space-y-1 ${
                  runFuelPreview.exceedsAvailable || runFuelPreview.hitsReorder
                    ? 'bg-[#FFFBEB] border-[#FEDF89] text-[#B46912]'
                    : 'bg-[#EEF5F0] border-[#CDE0D3] text-[#1E5C3A]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Stock sync: <strong>{runFuelPreview.item.name}</strong>
                  </span>
                  <span className="font-mono tabular-nums font-medium">
                    {runFuelPreview.item.quantity.toLocaleString()} → {runFuelPreview.projected.toLocaleString()} {runFuelPreview.item.unit}
                  </span>
                </div>
                {runFuelPreview.exceedsAvailable ? (
                  <div>Requested fuel exceeds on-hand stock; balance will stop at 0 {runFuelPreview.item.unit}.</div>
                ) : runFuelPreview.hitsReorder ? (
                  <div>At or below reorder threshold ({runFuelPreview.item.reorderPoint.toLocaleString()} {runFuelPreview.item.unit}).</div>
                ) : null}
              </div>
            ) : null}
            <FieldLabel label="Work Notes (optional)">
              <input
                maxLength={300}
                value={runNotes}
                onChange={(e) => setRunNotes(e.target.value)}
                placeholder="e.g. Disking North Meadow Block A"
                className={inputCls}
              />
            </FieldLabel>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRunMachine(null)} className={btnSecondaryCls}>Cancel</button>
              <button type="submit" className={btnPrimaryCls}>Log run & sync stock</button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
