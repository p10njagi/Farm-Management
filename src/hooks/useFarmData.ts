import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildAuditPayload,
  buildFullPermissions,
  COLLECTION_ENTITY_LABEL,
  COLLECTION_TO_MODULE,
  resolvePermissionsFromRole,
} from '../lib/rbac';
import { seedSampleCrops, seedSampleFarm, seedSampleFinancials, seedSampleLabor, seedSampleLivestock, seedSampleRbac, seedSampleResources } from '../lib/seedData';
import { getLinkedStockMap, roundMoney, roundQty, type StockSyncLink } from '../lib/stockSync';
import {
  clampNum,
  clampStr,
  makeId,
  safeDate,
  todayIso,
  type AnimalSale,
  type AuditAction,
  type AuditLog,
  type AuditModule,
  type AuditSeverity,
  type BreedingLog,
  type BudgetItem,
  type ComplianceLog,
  type CropActivity,
  type DailyAnimalLog,
  type FarmDataBundle,
  type FieldPlot,
  type FinancialTransaction,
  type HarvestRecord,
  type InventoryItem,
  type InventoryMovement,
  type InventoryMovementType,
  type LaborLog,
  type LeaveRequest,
  type LivestockAnimal,
  type MachineryAsset,
  type PayrollRun,
  type ProductionLog,
  type ScoutingLog,
  type SensorNode,
  type SoilTest,
  type StorageUnit,
  type TraceabilityLot,
  type UserContact,
  type UserProfile,
  type VetRecord,
  type WorkOrderTask,
  type WorkerProfile,
  type WorkspaceMember,
  type WorkspaceRole,
} from '../types/farm';

const EMPTY_DATA: FarmDataBundle = {
  profile: null,
  contact: null,
  fields: [],
  scoutingLogs: [],
  harvestRecords: [],
  cropActivities: [],
  soilTests: [],
  livestock: [],
  vetRecords: [],
  breedingLogs: [],
  productionLogs: [],
  animalSales: [],
  dailyAnimalLogs: [],
  inventoryItems: [],
  inventoryMovements: [],
  machinery: [],
  storageUnits: [],
  transactions: [],
  budgets: [],
  tasks: [],
  laborLogs: [],
  workers: [],
  leaveRequests: [],
  payrollRuns: [],
  traceabilityLots: [],
  complianceLogs: [],
  sensors: [],
  workspaceRoles: [],
  workspaceMembers: [],
  auditLogs: [],
};

type CollectionKey = Exclude<keyof FarmDataBundle, 'profile' | 'contact'>;
export type ToastTone = 'good' | 'warning' | 'error';

export function useFarmData(
  authReady: boolean,
  uid: string | undefined,
  email: string | null | undefined,
  displayName: string | null | undefined,
  previewRoleId: string | null = null
) {
  const [data, setData] = useState<FarmDataBundle>(EMPTY_DATA);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(null);

  const notify = useCallback((text: string, tone: ToastTone = 'good') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, tone === 'warning' ? 5200 : 3800);
  }, []);

  const activePermissions = useMemo(() => {
    if (!previewRoleId) {
      return buildFullPermissions('Owner / Admin');
    }
    const role = data.workspaceRoles.find((r) => r.id === previewRoleId) || null;
    if (!role) return buildFullPermissions('Owner / Admin');
    return resolvePermissionsFromRole(role, role.code !== 'owner');
  }, [previewRoleId, data.workspaceRoles]);

  const actorName = data.profile?.displayName || displayName || 'Workspace User';
  const actorEmail = email || '';
  const actorRole = activePermissions.roleName || 'Owner / Admin';

  const makeAuditDoc = useCallback(
    (opts: {
      action: AuditAction;
      module: AuditModule;
      entityType: string;
      entityId?: string;
      summary: string;
      severity?: AuditSeverity;
    }) => {
      const id = makeId('aud');
      const payload = buildAuditPayload({
        actorUid: uid || 'unknown',
        actorName,
        actorEmail,
        actorRole,
        ...opts,
      });
      return { id, payload };
    },
    [uid, actorName, actorEmail, actorRole]
  );

  const logAuditEvent = useCallback(
    async (opts: {
      action: AuditAction;
      module: AuditModule;
      entityType: string;
      entityId?: string;
      summary: string;
      severity?: AuditSeverity;
    }) => {
      if (!uid) return;
      const { id, payload } = makeAuditDoc(opts);
      try {
        await setDoc(doc(db, 'auditLogs', id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setData((prev) => ({
          ...prev,
          auditLogs: [{ id, ...payload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
      } catch (err) {
        console.error('Audit log write failed:', err);
      }
    },
    [uid, makeAuditDoc]
  );

  const checkPermOrDeny = useCallback(
    (
      kind: 'create' | 'edit' | 'delete' | 'approve',
      module: AuditModule,
      entityType: string,
      summary: string
    ): boolean => {
      if (!activePermissions) return true;
      const modId = module === 'auth' ? 'settings' : module;
      const allowed =
        kind === 'create'
          ? activePermissions.canCreate(modId)
          : kind === 'edit'
            ? activePermissions.canEdit(modId)
            : kind === 'delete'
              ? activePermissions.canDelete(modId)
              : activePermissions.canApprove;
      if (!allowed) {
        notify(
          `Permission denied (${activePermissions.roleName}): ${kind} access is disabled for ${modId}.`,
          'warning'
        );
        void logAuditEvent({
          action: 'access_denied',
          module,
          entityType,
          summary: `Blocked ${kind} on ${entityType}: ${summary}`,
          severity: 'warning',
        });
        return false;
      }
      return true;
    },
    [activePermissions, notify, logAuditEvent]
  );

  const fetchCollection = useCallback(
    async <T,>(path: string): Promise<T[]> => {
      if (!uid) return [];
      try {
        const q = query(
          collection(db, path),
          where('ownerId', '==', uid),
          limit(100)
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    },
    [uid]
  );

  const loadAll = useCallback(async () => {
    if (!authReady || !uid) {
      setData(EMPTY_DATA);
      return;
    }
    setLoading(true);
    try {
      const [
        profileSnap,
        contactSnap,
        fields,
        scoutingLogs,
        harvestRecords,
        cropActivities,
        soilTests,
        livestock,
        vetRecords,
        breedingLogs,
        productionLogs,
        animalSales,
        dailyAnimalLogs,
        inventoryItems,
        inventoryMovements,
        machinery,
        storageUnits,
        transactions,
        budgets,
        tasks,
        laborLogs,
        workers,
        leaveRequests,
        payrollRuns,
        traceabilityLots,
        complianceLogs,
        sensors,
        workspaceRoles,
        workspaceMembers,
        auditLogs,
      ] = await Promise.all([
        getDoc(doc(db, 'users', uid)).catch((e) =>
          handleFirestoreError(e, OperationType.GET, `users/${uid}`)
        ),
        getDoc(doc(db, 'users', uid, 'private', 'contact')).catch((e) =>
          handleFirestoreError(e, OperationType.GET, `users/${uid}/private/contact`)
        ),
        fetchCollection<FieldPlot>('fields'),
        fetchCollection<ScoutingLog>('scoutingLogs'),
        fetchCollection<HarvestRecord>('harvestRecords'),
        fetchCollection<CropActivity>('cropActivities'),
        fetchCollection<SoilTest>('soilTests'),
        fetchCollection<LivestockAnimal>('livestock'),
        fetchCollection<VetRecord>('vetRecords'),
        fetchCollection<BreedingLog>('breedingLogs'),
        fetchCollection<ProductionLog>('productionLogs'),
        fetchCollection<AnimalSale>('animalSales'),
        fetchCollection<DailyAnimalLog>('dailyAnimalLogs'),
        fetchCollection<InventoryItem>('inventoryItems'),
        fetchCollection<InventoryMovement>('inventoryMovements'),
        fetchCollection<MachineryAsset>('machinery'),
        fetchCollection<StorageUnit>('storageUnits'),
        fetchCollection<FinancialTransaction>('transactions'),
        fetchCollection<BudgetItem>('budgets'),
        fetchCollection<WorkOrderTask>('tasks'),
        fetchCollection<LaborLog>('laborLogs'),
        fetchCollection<WorkerProfile>('workers'),
        fetchCollection<LeaveRequest>('leaveRequests'),
        fetchCollection<PayrollRun>('payrollRuns'),
        fetchCollection<TraceabilityLot>('traceabilityLots'),
        fetchCollection<ComplianceLog>('complianceLogs'),
        fetchCollection<SensorNode>('sensors'),
        fetchCollection<WorkspaceRole>('workspaceRoles'),
        fetchCollection<WorkspaceMember>('workspaceMembers'),
        fetchCollection<AuditLog>('auditLogs'),
      ]);

      setData({
        profile: profileSnap.exists()
          ? ({ id: profileSnap.id, ...profileSnap.data() } as UserProfile)
          : null,
        contact: contactSnap.exists()
          ? ({ id: contactSnap.id, ...contactSnap.data() } as UserContact)
          : null,
        fields,
        scoutingLogs,
        harvestRecords,
        cropActivities,
        soilTests,
        livestock,
        vetRecords,
        breedingLogs,
        productionLogs,
        animalSales,
        dailyAnimalLogs,
        inventoryItems,
        inventoryMovements,
        machinery,
        storageUnits,
        transactions,
        budgets,
        tasks,
        laborLogs,
        workers,
        leaveRequests,
        payrollRuns,
        traceabilityLots,
        complianceLogs,
        sensors,
        workspaceRoles,
        workspaceMembers,
        auditLogs: [...auditLogs].sort((a, b) =>
          `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
        ),
      });
    } catch (err) {
      notify(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to load farm records from Firestore.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [authReady, uid, fetchCollection, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const createItem = useCallback(
    async <K extends CollectionKey>(
      col: K,
      id: string,
      payload: Omit<FarmDataBundle[K][number], 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ) => {
      if (!uid) return false;
      const mod = COLLECTION_TO_MODULE[col] || 'overview';
      const entityLabel = COLLECTION_ENTITY_LABEL[col] || col;
      const raw = payload as Record<string, unknown>;
      const refName = String(raw.name || raw.fullName || raw.title || raw.lotCode || raw.runCode || raw.tagId || raw.description || id).slice(0, 80);

      if (!checkPermOrDeny('create', mod, entityLabel, refName)) return false;

      const path = `${col}/${id}`;
      const action: AuditAction =
        col === 'workspaceRoles'
          ? 'role_change'
          : col === 'workspaceMembers'
            ? 'member_change'
            : 'create';
      const { id: audId, payload: audPayload } = makeAuditDoc({
        action,
        module: mod,
        entityType: entityLabel,
        entityId: id,
        summary: `Created ${entityLabel}: ${refName}`,
        severity: col === 'workspaceRoles' || col === 'workspaceMembers' ? 'warning' : 'info',
      });

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, col, id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'auditLogs', audId), {
          ...audPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setData((prev) => ({
          ...prev,
          [col]: [{ id, ...payload, ownerId: uid }, ...prev[col]],
          auditLogs: [{ id: audId, ...audPayload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
        notify('Record saved.');
        return true;
      } catch (error) {
        notify('Save rejected by validation or permission rules.', 'error');
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid, notify, checkPermOrDeny, makeAuditDoc]
  );

  const updateItem = useCallback(
    async <K extends CollectionKey>(
      col: K,
      id: string,
      patch: Partial<Omit<FarmDataBundle[K][number], 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
    ) => {
      if (!uid) return false;
      const mod = COLLECTION_TO_MODULE[col] || 'overview';
      const entityLabel = COLLECTION_ENTITY_LABEL[col] || col;
      const patchObj = patch as Record<string, unknown>;
      const isApproval =
        patchObj.status === 'approved' ||
        patchObj.status === 'certified' ||
        patchObj.status === 'rejected';

      if (isApproval) {
        if (!checkPermOrDeny('approve', mod, entityLabel, `Status -> ${String(patchObj.status)}`)) {
          return false;
        }
      } else if (!checkPermOrDeny('edit', mod, entityLabel, `Updated ${id}`)) {
        return false;
      }

      const path = `${col}/${id}`;
      const action: AuditAction =
        col === 'workspaceRoles'
          ? 'role_change'
          : col === 'workspaceMembers'
            ? 'member_change'
            : patchObj.status === 'approved' || patchObj.status === 'certified'
              ? 'approve'
              : patchObj.status === 'rejected'
                ? 'reject'
                : 'update';
      const changedKeys = Object.keys(patchObj).join(', ');
      const { id: audId, payload: audPayload } = makeAuditDoc({
        action,
        module: mod,
        entityType: entityLabel,
        entityId: id,
        summary: `Updated ${entityLabel} (${id}): ${changedKeys || 'details'}`,
        severity:
          col === 'workspaceRoles' || col === 'workspaceMembers' || action === 'reject'
            ? 'warning'
            : 'info',
      });

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, col, id), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'auditLogs', audId), {
          ...audPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setData((prev) => ({
          ...prev,
          [col]: prev[col].map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
          auditLogs: [{ id: audId, ...audPayload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
        notify('Record updated.');
        return true;
      } catch (error) {
        notify('Update blocked — check status lock or permissions.', 'error');
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid, notify, checkPermOrDeny, makeAuditDoc]
  );

  const deleteItem = useCallback(
    async <K extends CollectionKey>(col: K, id: string) => {
      if (!uid) return false;
      const mod = COLLECTION_TO_MODULE[col] || 'overview';
      const entityLabel = COLLECTION_ENTITY_LABEL[col] || col;
      if (!checkPermOrDeny('delete', mod, entityLabel, `Delete ${id}`)) return false;

      const path = `${col}/${id}`;
      const { id: audId, payload: audPayload } = makeAuditDoc({
        action:
          col === 'workspaceRoles'
            ? 'role_change'
            : col === 'workspaceMembers'
              ? 'member_change'
              : 'delete',
        module: mod,
        entityType: entityLabel,
        entityId: id,
        summary: `Deleted ${entityLabel} (${id})`,
        severity: 'critical',
      });

      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, col, id));
        batch.set(doc(db, 'auditLogs', audId), {
          ...audPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setData((prev) => ({
          ...prev,
          [col]: prev[col].filter((item) => item.id !== id),
          auditLogs: [{ id: audId, ...audPayload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
        notify('Record removed.');
        return true;
      } catch (error) {
        notify('Could not delete record.', 'error');
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, notify, checkPermOrDeny, makeAuditDoc]
  );

  // ---- Atomic Inventory Synchronization Helpers ----

  const adjustInventoryManual = useCallback(
    async (
      itemId: string,
      deltaQty: number,
      movementType: InventoryMovementType,
      sourceLabel: string,
      notes = ''
    ) => {
      if (!uid) return false;
      const item = data.inventoryItems.find((i) => i.id === itemId);
      if (!item) return false;
      if (!checkPermOrDeny('edit', 'inventory', 'Inventory SKU', `Stock adjustment: ${item.name}`)) {
        return false;
      }

      const newQty = clampNum(roundQty(item.quantity + deltaQty), 0, 10000000);
      const actualDelta = roundQty(newQty - item.quantity);
      if (actualDelta === 0) return true;

      const movId = makeId('mov');
      const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        inventoryItemId: item.id,
        itemName: clampStr(item.name, 100),
        unit: clampStr(item.unit, 24),
        movementType,
        deltaQty: clampNum(actualDelta, -1000000, 1000000),
        balanceAfter: newQty,
        unitCost: clampNum(item.unitCost, 0, 1000000),
        totalCost: clampNum(roundMoney(Math.abs(actualDelta) * item.unitCost), 0, 100000000),
        sourceModule: 'inventory',
        sourceId: '',
        sourceLabel: clampStr(sourceLabel, 140),
        date: todayIso(),
        notes: clampStr(notes, 300),
      };

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'inventoryItems', item.id), {
          quantity: newQty,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'inventoryMovements', movId), {
          ...movPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        setData((prev) => ({
          ...prev,
          inventoryItems: prev.inventoryItems.map((i) =>
            i.id === item.id ? { ...i, quantity: newQty } : i
          ),
          inventoryMovements: [
            { id: movId, ...movPayload, ownerId: uid },
            ...prev.inventoryMovements,
          ],
        }));

        if (actualDelta < 0 && newQty <= item.reorderPoint) {
          notify(
            `Low stock alert: ${item.name} is at ${newQty.toLocaleString()} ${item.unit} (reorder at ${item.reorderPoint.toLocaleString()}).`,
            'warning'
          );
        } else {
          notify(
            `Stock updated: ${item.name} (${actualDelta > 0 ? '+' : ''}${actualDelta} ${item.unit}).`
          );
        }
        void logAuditEvent({
          action: 'stock_sync',
          module: 'inventory',
          entityType: 'Inventory SKU',
          entityId: item.id,
          summary: `${movementType} ${actualDelta > 0 ? '+' : ''}${actualDelta} ${item.unit} of ${item.name} (${sourceLabel})`,
          severity: actualDelta < 0 && newQty <= item.reorderPoint ? 'warning' : 'info',
        });
        return true;
      } catch (error) {
        notify('Could not adjust stock level.', 'error');
        handleFirestoreError(error, OperationType.UPDATE, `inventoryItems/${item.id}`);
      }
    },
    [uid, data.inventoryItems, notify, checkPermOrDeny, logAuditEvent]
  );

  const createInventoryItemWithLedger = useCallback(
    async (
      id: string,
      payload: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ) => {
      if (!uid) return false;
      if (!checkPermOrDeny('create', 'inventory', 'Inventory SKU', payload.name)) return false;
      const newMovs: InventoryMovement[] = [];
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'inventoryItems', id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (payload.quantity > 0) {
          const movId = makeId('mov');
          const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
            inventoryItemId: id,
            itemName: clampStr(payload.name, 100),
            unit: clampStr(payload.unit, 24),
            movementType: 'restock',
            deltaQty: clampNum(roundQty(payload.quantity), -1000000, 1000000),
            balanceAfter: clampNum(roundQty(payload.quantity), 0, 10000000),
            unitCost: clampNum(payload.unitCost, 0, 1000000),
            totalCost: clampNum(roundMoney(payload.quantity * payload.unitCost), 0, 100000000),
            sourceModule: 'inventory',
            sourceId: '',
            sourceLabel: 'Initial stock entry',
            date: todayIso(),
            notes: payload.supplier ? clampStr(`Supplier: ${payload.supplier}`, 300) : '',
          };
          batch.set(doc(db, 'inventoryMovements', movId), {
            ...movPayload,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          newMovs.push({ id: movId, ...movPayload, ownerId: uid });
        }

        await batch.commit();
        setData((prev) => ({
          ...prev,
          inventoryItems: [{ id, ...payload, ownerId: uid }, ...prev.inventoryItems],
          inventoryMovements: [...newMovs, ...prev.inventoryMovements],
        }));
        notify('Input SKU saved.');
        void logAuditEvent({
          action: 'create',
          module: 'inventory',
          entityType: 'Inventory SKU',
          entityId: id,
          summary: `Created Inventory SKU: ${payload.name} (${payload.quantity} ${payload.unit})`,
          severity: 'info',
        });
        return true;
      } catch (error) {
        notify('Save rejected by validation or permission rules.', 'error');
        handleFirestoreError(error, OperationType.CREATE, `inventoryItems/${id}`);
      }
    },
    [uid, notify, checkPermOrDeny, logAuditEvent]
  );

  const updateInventoryItemWithLedger = useCallback(
    async (
      id: string,
      payload: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      prevItem: InventoryItem
    ) => {
      if (!uid) return false;
      if (!checkPermOrDeny('edit', 'inventory', 'Inventory SKU', payload.name)) return false;
      const diff = roundQty(payload.quantity - prevItem.quantity);
      const newMovs: InventoryMovement[] = [];
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'inventoryItems', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });

        if (diff !== 0) {
          const movId = makeId('mov');
          const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
            inventoryItemId: id,
            itemName: clampStr(payload.name, 100),
            unit: clampStr(payload.unit, 24),
            movementType: diff > 0 ? 'restock' : 'adjustment',
            deltaQty: clampNum(diff, -1000000, 1000000),
            balanceAfter: clampNum(roundQty(payload.quantity), 0, 10000000),
            unitCost: clampNum(payload.unitCost, 0, 1000000),
            totalCost: clampNum(roundMoney(Math.abs(diff) * payload.unitCost), 0, 100000000),
            sourceModule: 'inventory',
            sourceId: '',
            sourceLabel: 'Manual inventory edit',
            date: todayIso(),
            notes: '',
          };
          batch.set(doc(db, 'inventoryMovements', movId), {
            ...movPayload,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          newMovs.push({ id: movId, ...movPayload, ownerId: uid });
        }

        await batch.commit();
        setData((prev) => ({
          ...prev,
          inventoryItems: prev.inventoryItems.map((i) =>
            i.id === id ? { ...i, ...payload } : i
          ),
          inventoryMovements: [...newMovs, ...prev.inventoryMovements],
        }));

        if (diff < 0 && payload.quantity <= payload.reorderPoint) {
          notify(
            `Low stock alert: ${payload.name} is at ${payload.quantity.toLocaleString()} ${payload.unit} (reorder at ${payload.reorderPoint.toLocaleString()}).`,
            'warning'
          );
        } else {
          notify('Input SKU updated.');
        }
        void logAuditEvent({
          action: 'update',
          module: 'inventory',
          entityType: 'Inventory SKU',
          entityId: id,
          summary: `Updated Inventory SKU: ${payload.name} (qty delta ${diff >= 0 ? '+' : ''}${diff} ${payload.unit})`,
          severity: 'info',
        });
        return true;
      } catch (error) {
        notify('Update rejected by validation or permission rules.', 'error');
        handleFirestoreError(error, OperationType.UPDATE, `inventoryItems/${id}`);
      }
    },
    [uid, notify, checkPermOrDeny, logAuditEvent]
  );

  const createWithInventorySync = useCallback(
    async <K extends CollectionKey>(
      col: K,
      id: string,
      payload: Omit<FarmDataBundle[K][number], 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      stockLink?: StockSyncLink | null
    ) => {
      if (!uid) return false;
      const mod = COLLECTION_TO_MODULE[col] || 'overview';
      const entityLabel = COLLECTION_ENTITY_LABEL[col] || col;
      if (!checkPermOrDeny('create', mod, entityLabel, id)) return false;
      const newMovs: InventoryMovement[] = [];
      const updatedBalances = new Map<string, number>();
      let lowStockMsg: string | null = null;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, col, id), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        let syncedSummary = '';
        if (stockLink && stockLink.itemId && stockLink.qty > 0) {
          const item = data.inventoryItems.find((i) => i.id === stockLink.itemId);
          if (item) {
            const newQty = clampNum(roundQty(item.quantity - stockLink.qty), 0, 10000000);
            const actualDelta = roundQty(newQty - item.quantity);
            batch.update(doc(db, 'inventoryItems', item.id), {
              quantity: newQty,
              updatedAt: serverTimestamp(),
            });
            updatedBalances.set(item.id, newQty);

            if (actualDelta !== 0) {
              const movId = makeId('mov');
              const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
                inventoryItemId: item.id,
                itemName: clampStr(item.name, 100),
                unit: clampStr(item.unit, 24),
                movementType: 'deduction',
                deltaQty: clampNum(actualDelta, -1000000, 1000000),
                balanceAfter: newQty,
                unitCost: clampNum(item.unitCost, 0, 1000000),
                totalCost: clampNum(roundMoney(Math.abs(actualDelta) * item.unitCost), 0, 100000000),
                sourceModule: stockLink.sourceModule,
                sourceId: id,
                sourceLabel: clampStr(stockLink.sourceLabel, 140),
                date: safeDate(stockLink.date) || todayIso(),
                notes: clampStr(stockLink.notes || '', 300),
              };
              batch.set(doc(db, 'inventoryMovements', movId), {
                ...movPayload,
                ownerId: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              newMovs.push({ id: movId, ...movPayload, ownerId: uid });
              syncedSummary = ` Deducted ${Math.abs(actualDelta)} ${item.unit} of ${item.name}.`;

              if (newQty <= item.reorderPoint) {
                lowStockMsg = `Saved. Low stock alert: ${item.name} is down to ${newQty.toLocaleString()} ${item.unit} (reorder at ${item.reorderPoint.toLocaleString()}).`;
              }
            }
          }
        }

        await batch.commit();
        setData((prev) => ({
          ...prev,
          [col]: [{ id, ...payload, ownerId: uid }, ...prev[col]],
          inventoryItems:
            updatedBalances.size > 0
              ? prev.inventoryItems.map((i) =>
                  updatedBalances.has(i.id) ? { ...i, quantity: updatedBalances.get(i.id)! } : i
                )
              : prev.inventoryItems,
          inventoryMovements:
            newMovs.length > 0
              ? [...newMovs, ...prev.inventoryMovements]
              : prev.inventoryMovements,
        }));

        if (lowStockMsg) {
          notify(lowStockMsg, 'warning');
        } else {
          notify(`Record saved.${syncedSummary}`);
        }
        void logAuditEvent({
          action: newMovs.length > 0 ? 'stock_sync' : 'create',
          module: COLLECTION_TO_MODULE[col] || 'overview',
          entityType: COLLECTION_ENTITY_LABEL[col] || col,
          entityId: id,
          summary: `Created ${COLLECTION_ENTITY_LABEL[col] || col} (${id}).${syncedSummary}`,
          severity: lowStockMsg ? 'warning' : 'info',
        });
        return true;
      } catch (error) {
        notify('Save rejected by validation or permission rules.', 'error');
        handleFirestoreError(error, OperationType.CREATE, `${col}/${id}`);
      }
    },
    [uid, data.inventoryItems, notify, checkPermOrDeny, logAuditEvent]
  );

  const updateWithInventorySync = useCallback(
    async <K extends CollectionKey>(
      col: K,
      id: string,
      patch: Partial<Omit<FarmDataBundle[K][number], 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
      stockLink?: StockSyncLink | null
    ) => {
      if (!uid) return false;
      const mod = COLLECTION_TO_MODULE[col] || 'overview';
      const entityLabel = COLLECTION_ENTITY_LABEL[col] || col;
      if (!checkPermOrDeny('edit', mod, entityLabel, id)) return false;
      const prevLinks = getLinkedStockMap(data.inventoryMovements, id);
      const balances = new Map<string, number>();
      const newMovs: InventoryMovement[] = [];
      let lowStockMsg: string | null = null;
      let syncNote = '';

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, col, id), {
          ...patch,
          updatedAt: serverTimestamp(),
        });

        const applyDelta = (
          itemId: string,
          signedDelta: number,
          movementType: InventoryMovementType,
          sourceModule: StockSyncLink['sourceModule'],
          sourceLabel: string,
          date: string,
          notes: string
        ) => {
          const item = data.inventoryItems.find((i) => i.id === itemId);
          if (!item) return;
          const currentQty = balances.has(itemId) ? balances.get(itemId)! : item.quantity;
          const newQty = clampNum(roundQty(currentQty + signedDelta), 0, 10000000);
          const actualDelta = roundQty(newQty - currentQty);
          balances.set(itemId, newQty);
          batch.update(doc(db, 'inventoryItems', itemId), {
            quantity: newQty,
            updatedAt: serverTimestamp(),
          });
          if (actualDelta === 0) return;

          const movId = makeId('mov');
          const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
            inventoryItemId: item.id,
            itemName: clampStr(item.name, 100),
            unit: clampStr(item.unit, 24),
            movementType,
            deltaQty: clampNum(actualDelta, -1000000, 1000000),
            balanceAfter: newQty,
            unitCost: clampNum(item.unitCost, 0, 1000000),
            totalCost: clampNum(roundMoney(Math.abs(actualDelta) * item.unitCost), 0, 100000000),
            sourceModule,
            sourceId: id,
            sourceLabel: clampStr(sourceLabel, 140),
            date: safeDate(date) || todayIso(),
            notes: clampStr(notes, 300),
          };
          batch.set(doc(db, 'inventoryMovements', movId), {
            ...movPayload,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          newMovs.push({ id: movId, ...movPayload, ownerId: uid });
          syncNote = ` Stock synced (${item.name}: ${actualDelta > 0 ? '+' : ''}${actualDelta} ${item.unit}).`;
          if (actualDelta < 0 && newQty <= item.reorderPoint) {
            lowStockMsg = `Updated. Low stock alert: ${item.name} is down to ${newQty.toLocaleString()} ${item.unit} (reorder at ${item.reorderPoint.toLocaleString()}).`;
          }
        };

        const targetItemId = stockLink && stockLink.itemId && stockLink.qty > 0 ? stockLink.itemId : null;
        const targetQty = stockLink && targetItemId ? roundQty(stockLink.qty) : 0;
        const fallbackModule: StockSyncLink['sourceModule'] =
          col === 'scoutingLogs' || col === 'cropActivities'
            ? 'crops'
            : col === 'machinery'
              ? 'machinery'
              : 'livestock';

        // Reverse any previously linked SKUs that are no longer selected
        for (const [oldItemId, oldDeducted] of prevLinks.entries()) {
          if (oldItemId !== targetItemId) {
            applyDelta(
              oldItemId,
              oldDeducted,
              'reversal',
              stockLink?.sourceModule || fallbackModule,
              stockLink ? `${stockLink.sourceLabel} (unlinked/swapped)` : 'Reversed on edit',
              stockLink?.date || todayIso(),
              stockLink?.notes || ''
            );
          }
        }

        // Apply delta for the target SKU (handles fresh link or qty change on same SKU)
        if (targetItemId && stockLink) {
          const prevDeducted = prevLinks.get(targetItemId) ?? 0;
          const diff = roundQty(targetQty - prevDeducted);
          if (diff > 0) {
            applyDelta(
              targetItemId,
              -diff,
              'deduction',
              stockLink.sourceModule,
              prevDeducted > 0 ? `${stockLink.sourceLabel} (edit +${diff})` : stockLink.sourceLabel,
              stockLink.date,
              stockLink.notes || ''
            );
          } else if (diff < 0) {
            applyDelta(
              targetItemId,
              Math.abs(diff),
              'reversal',
              stockLink.sourceModule,
              `${stockLink.sourceLabel} (edit -${Math.abs(diff)})`,
              stockLink.date,
              stockLink.notes || ''
            );
          }
        }

        await batch.commit();
        setData((prev) => ({
          ...prev,
          [col]: prev[col].map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
          inventoryItems:
            balances.size > 0
              ? prev.inventoryItems.map((i) =>
                  balances.has(i.id) ? { ...i, quantity: balances.get(i.id)! } : i
                )
              : prev.inventoryItems,
          inventoryMovements:
            newMovs.length > 0
              ? [...newMovs, ...prev.inventoryMovements]
              : prev.inventoryMovements,
        }));

        if (lowStockMsg) {
          notify(lowStockMsg, 'warning');
        } else {
          notify(`Record updated.${syncNote}`);
        }
        void logAuditEvent({
          action: newMovs.length > 0 ? 'stock_sync' : 'update',
          module: COLLECTION_TO_MODULE[col] || 'overview',
          entityType: COLLECTION_ENTITY_LABEL[col] || col,
          entityId: id,
          summary: `Updated ${COLLECTION_ENTITY_LABEL[col] || col} (${id}).${syncNote}`,
          severity: lowStockMsg ? 'warning' : 'info',
        });
        return true;
      } catch (error) {
        notify('Update blocked — check status lock or permissions.', 'error');
        handleFirestoreError(error, OperationType.UPDATE, `${col}/${id}`);
      }
    },
    [uid, data.inventoryItems, data.inventoryMovements, notify, checkPermOrDeny, logAuditEvent]
  );

  const deleteWithInventoryReversal = useCallback(
    async <K extends CollectionKey>(col: K, id: string) => {
      if (!uid) return false;
      const mod = COLLECTION_TO_MODULE[col] || 'overview';
      const entityLabel = COLLECTION_ENTITY_LABEL[col] || col;
      if (!checkPermOrDeny('delete', mod, entityLabel, id)) return false;
      const prevLinks = getLinkedStockMap(data.inventoryMovements, id);
      const balances = new Map<string, number>();
      const newMovs: InventoryMovement[] = [];
      let restoredNote = '';
      const sourceModule: StockSyncLink['sourceModule'] =
        col === 'scoutingLogs' || col === 'cropActivities'
          ? 'crops'
          : col === 'machinery'
            ? 'machinery'
            : 'livestock';

      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, col, id));

        for (const [itemId, deductedQty] of prevLinks.entries()) {
          const item = data.inventoryItems.find((i) => i.id === itemId);
          if (!item || deductedQty <= 0) continue;
          const newQty = clampNum(roundQty(item.quantity + deductedQty), 0, 10000000);
          const actualDelta = roundQty(newQty - item.quantity);
          balances.set(itemId, newQty);
          batch.update(doc(db, 'inventoryItems', itemId), {
            quantity: newQty,
            updatedAt: serverTimestamp(),
          });
          if (actualDelta > 0) {
            const movId = makeId('mov');
            const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
              inventoryItemId: item.id,
              itemName: clampStr(item.name, 100),
              unit: clampStr(item.unit, 24),
              movementType: 'reversal',
              deltaQty: clampNum(actualDelta, -1000000, 1000000),
              balanceAfter: newQty,
              unitCost: clampNum(item.unitCost, 0, 1000000),
              totalCost: clampNum(roundMoney(actualDelta * item.unitCost), 0, 100000000),
              sourceModule,
              sourceId: id,
              sourceLabel: 'Reversed on record delete',
              date: todayIso(),
              notes: '',
            };
            batch.set(doc(db, 'inventoryMovements', movId), {
              ...movPayload,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            newMovs.push({ id: movId, ...movPayload, ownerId: uid });
            restoredNote = ` Restored ${actualDelta} ${item.unit} to ${item.name}.`;
          }
        }

        await batch.commit();
        setData((prev) => ({
          ...prev,
          [col]: prev[col].filter((item) => item.id !== id),
          inventoryItems:
            balances.size > 0
              ? prev.inventoryItems.map((i) =>
                  balances.has(i.id) ? { ...i, quantity: balances.get(i.id)! } : i
                )
              : prev.inventoryItems,
          inventoryMovements:
            newMovs.length > 0
              ? [...newMovs, ...prev.inventoryMovements]
              : prev.inventoryMovements,
        }));
        notify(`Record removed.${restoredNote}`);
        void logAuditEvent({
          action: 'delete',
          module: COLLECTION_TO_MODULE[col] || 'overview',
          entityType: COLLECTION_ENTITY_LABEL[col] || col,
          entityId: id,
          summary: `Deleted ${COLLECTION_ENTITY_LABEL[col] || col} (${id}).${restoredNote}`,
          severity: 'critical',
        });
        return true;
      } catch (error) {
        notify('Could not delete record.', 'error');
        handleFirestoreError(error, OperationType.DELETE, `${col}/${id}`);
      }
    },
    [uid, data.inventoryItems, data.inventoryMovements, notify, checkPermOrDeny, logAuditEvent]
  );

  const logMachineryRun = useCallback(
    async (opts: {
      machine: MachineryAsset;
      addHours: number;
      fuelItemId?: string;
      fuelQty?: number;
      date: string;
      notes?: string;
    }) => {
      if (!uid) return false;
      const { machine, addHours, fuelItemId, fuelQty = 0, date, notes = '' } = opts;
      if (!checkPermOrDeny('edit', 'inventory', 'Machinery Asset', `Log hours on ${machine.name}`)) {
        return false;
      }
      const newHours = clampNum(roundQty(machine.operatingHours + addHours), 0, 200000);
      const balances = new Map<string, number>();
      const newMovs: InventoryMovement[] = [];
      let lowStockMsg: string | null = null;
      let fuelNote = '';

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'machinery', machine.id), {
          operatingHours: newHours,
          updatedAt: serverTimestamp(),
        });

        if (fuelItemId && fuelQty > 0) {
          const item = data.inventoryItems.find((i) => i.id === fuelItemId);
          if (item) {
            const newQty = clampNum(roundQty(item.quantity - fuelQty), 0, 10000000);
            const actualDelta = roundQty(newQty - item.quantity);
            balances.set(item.id, newQty);
            batch.update(doc(db, 'inventoryItems', item.id), {
              quantity: newQty,
              updatedAt: serverTimestamp(),
            });
            if (actualDelta !== 0) {
              const movId = makeId('mov');
              const movPayload: Omit<InventoryMovement, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
                inventoryItemId: item.id,
                itemName: clampStr(item.name, 100),
                unit: clampStr(item.unit, 24),
                movementType: 'deduction',
                deltaQty: clampNum(actualDelta, -1000000, 1000000),
                balanceAfter: newQty,
                unitCost: clampNum(item.unitCost, 0, 1000000),
                totalCost: clampNum(roundMoney(Math.abs(actualDelta) * item.unitCost), 0, 100000000),
                sourceModule: 'machinery',
                sourceId: machine.id,
                sourceLabel: clampStr(`${machine.name} · +${addHours} hrs`, 140),
                date: safeDate(date) || todayIso(),
                notes: clampStr(notes, 300),
              };
              batch.set(doc(db, 'inventoryMovements', movId), {
                ...movPayload,
                ownerId: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              newMovs.push({ id: movId, ...movPayload, ownerId: uid });
              fuelNote = ` Deducted ${Math.abs(actualDelta)} ${item.unit} of ${item.name}.`;
              if (newQty <= item.reorderPoint) {
                lowStockMsg = `Logged +${addHours} hrs. Low stock alert: ${item.name} is down to ${newQty.toLocaleString()} ${item.unit} (reorder at ${item.reorderPoint.toLocaleString()}).`;
              }
            }
          }
        }

        await batch.commit();
        setData((prev) => ({
          ...prev,
          machinery: prev.machinery.map((m) =>
            m.id === machine.id ? { ...m, operatingHours: newHours } : m
          ),
          inventoryItems:
            balances.size > 0
              ? prev.inventoryItems.map((i) =>
                  balances.has(i.id) ? { ...i, quantity: balances.get(i.id)! } : i
                )
              : prev.inventoryItems,
          inventoryMovements:
            newMovs.length > 0
              ? [...newMovs, ...prev.inventoryMovements]
              : prev.inventoryMovements,
        }));

        if (lowStockMsg) {
          notify(lowStockMsg, 'warning');
        } else {
          notify(`Logged +${addHours} hrs on ${machine.name}.${fuelNote}`);
        }
        void logAuditEvent({
          action: newMovs.length > 0 ? 'stock_sync' : 'update',
          module: 'inventory',
          entityType: 'Machinery Asset',
          entityId: machine.id,
          summary: `Logged +${addHours} hrs on ${machine.name}.${fuelNote}`,
          severity: lowStockMsg ? 'warning' : 'info',
        });
        return true;
      } catch (error) {
        notify('Could not log machine run.', 'error');
        handleFirestoreError(error, OperationType.UPDATE, `machinery/${machine.id}`);
      }
    },
    [uid, data.inventoryItems, notify, checkPermOrDeny, logAuditEvent]
  );

  const saveProfile = useCallback(
    async (
      profileInput: Pick<UserProfile, 'displayName' | 'farmName' | 'region' | 'areaUnit' | 'currency'>,
      phoneInput: string
    ) => {
      if (!uid) return;
      if (!checkPermOrDeny('edit', 'settings', 'Farm Profile', profileInput.farmName)) return;
      try {
        if (data.profile) {
          await updateDoc(doc(db, 'users', uid), {
            ...profileInput,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid), {
            ownerId: uid,
            ...profileInput,
            sampleDataLoaded: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (data.contact) {
          await updateDoc(doc(db, 'users', uid, 'private', 'contact'), {
            email: (email || data.contact.email || '').slice(0, 160),
            phone: phoneInput.trim().slice(0, 40),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
            ownerId: uid,
            email: (email || '').slice(0, 160),
            phone: phoneInput.trim().slice(0, 40),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await logAuditEvent({
          action: 'settings_update',
          module: 'settings',
          entityType: 'Farm Profile',
          entityId: uid,
          summary: `Updated farm profile (${profileInput.farmName}, ${profileInput.currency}, ${profileInput.areaUnit})`,
          severity: 'info',
        });
        await loadAll();
        notify('Farm profile updated.');
      } catch (error) {
        notify('Failed to update profile.', 'error');
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, email, data.profile, data.contact, loadAll, notify, checkPermOrDeny, logAuditEvent]
  );

  const loadSampleFarm = useCallback(async () => {
    if (!uid || seeding) return;
    if (data.profile?.sampleDataLoaded) {
      notify('Sample farm data is already loaded.');
      return;
    }
    setSeeding(true);
    try {
      await seedSampleFarm(
        uid,
        email || '',
        displayName || 'Farm Manager',
        Boolean(data.profile),
        Boolean(data.contact)
      );
      await loadAll();
      notify('Loaded Alder Creek Mixed Farm sample records.');
    } catch (error) {
      notify('Failed to load sample farm data.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, email, displayName, seeding, data.profile, loadAll, notify]);

  const loadSampleLivestock = useCallback(async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const added = await seedSampleLivestock(uid, {
        livestock: new Set(data.livestock.map((a) => a.id)),
        vetRecords: new Set(data.vetRecords.map((v) => v.id)),
        breedingLogs: new Set(data.breedingLogs.map((b) => b.id)),
        productionLogs: new Set(data.productionLogs.map((p) => p.id)),
        animalSales: new Set(data.animalSales.map((s) => s.id)),
        dailyAnimalLogs: new Set(data.dailyAnimalLogs.map((d) => d.id)),
      });
      if (added === 0) {
        notify('All sample livestock records are already loaded.');
      } else {
        await loadAll();
        notify(`Loaded ${added} sample livestock records.`);
      }
    } catch (error) {
      notify('Failed to load sample livestock data.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, seeding, data.livestock, data.vetRecords, data.breedingLogs, data.productionLogs, data.animalSales, data.dailyAnimalLogs, loadAll, notify]);

  const loadSampleResources = useCallback(async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const added = await seedSampleResources(uid, {
        inventoryItems: new Set(data.inventoryItems.map((i) => i.id)),
        machinery: new Set(data.machinery.map((m) => m.id)),
        storageUnits: new Set(data.storageUnits.map((s) => s.id)),
      });
      if (added === 0) {
        notify('All sample resource records are already loaded.');
      } else {
        await loadAll();
        notify(`Loaded ${added} sample resource records.`);
      }
    } catch (error) {
      notify('Failed to load sample resource data.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, seeding, data.inventoryItems, data.machinery, data.storageUnits, loadAll, notify]);

  const loadSampleFinancials = useCallback(async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const added = await seedSampleFinancials(uid, {
        transactions: new Set(data.transactions.map((t) => t.id)),
        budgets: new Set(data.budgets.map((b) => b.id)),
      });
      if (added === 0) {
        notify('All sample commercial financial records are already loaded.');
      } else {
        await loadAll();
        notify(`Loaded ${added} sample financial & budget records.`);
      }
    } catch (error) {
      notify('Failed to load sample financial data.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, seeding, data.transactions, data.budgets, loadAll, notify]);

  const postPayrollToLedger = useCallback(
    async (run: PayrollRun, paymentRefOverride?: string) => {
      if (!uid || run.postedToLedger) return false;
      if (!checkPermOrDeny('approve', 'labor', 'Payroll Run', `Post ${run.runCode}`)) return false;
      const txId = makeId('tx');
      const finalRef = clampStr(paymentRefOverride ?? run.paymentRef ?? '', 80);
      const txPayload: Omit<FinancialTransaction, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        type: 'expense',
        category: 'Payroll & Wages',
        description: clampStr(`Payroll ${run.runCode} — ${run.workerName} (${run.periodStart} to ${run.periodEnd})`, 160),
        amount: clampNum(roundMoney(run.grossPay), 0.01, 100000000),
        date: safeDate(run.payDate) || todayIso(),
        counterparty: clampStr(run.workerName, 100),
        status: 'paid',
        linkedModule: 'labor',
      };

      try {
        const batch = writeBatch(db);
        if (run.status === 'paid') {
          batch.update(doc(db, 'payrollRuns', run.id), {
            postedToLedger: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(doc(db, 'payrollRuns', run.id), {
            status: 'paid',
            paymentRef: finalRef,
            postedToLedger: true,
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'transactions', txId), {
          ...txPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const { id: audId, payload: audPayload } = makeAuditDoc({
          action: 'post_ledger',
          module: 'labor',
          entityType: 'Payroll Run',
          entityId: run.id,
          summary: `Paid & posted payroll ${run.runCode} for ${run.workerName} (${run.grossPay}) to GL`,
          severity: 'warning',
        });
        batch.set(doc(db, 'auditLogs', audId), {
          ...audPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        setData((prev) => ({
          ...prev,
          payrollRuns: prev.payrollRuns.map((p) =>
            p.id === run.id
              ? { ...p, status: 'paid', paymentRef: finalRef, postedToLedger: true }
              : p
          ),
          transactions: [{ id: txId, ...txPayload, ownerId: uid }, ...prev.transactions],
          auditLogs: [{ id: audId, ...audPayload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
        notify(`Paid & posted ${run.workerName}'s gross payroll (${run.runCode}) to Financials.`);
        return true;
      } catch (error) {
        notify('Could not post payroll to Financials.', 'error');
        handleFirestoreError(error, OperationType.WRITE, `payrollRuns/${run.id}`);
      }
    },
    [uid, notify, checkPermOrDeny, makeAuditDoc]
  );

  const recordAnimalSale = useCallback(
    async (args: {
      sale: Omit<AnimalSale, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'postedToLedger'>;
      animal: LivestockAnimal;
      markSold: boolean;
      postToLedger: boolean;
    }) => {
      if (!uid) return false;
      if (!checkPermOrDeny('create', 'livestock', 'Animal Sale', `Sale ${args.animal.tagId}`)) return false;
      const saleId = makeId('sal');
      const liveW = clampNum(roundQty(args.sale.liveWeightKg), 0, 1000000);
      const carcassW = clampNum(roundQty(args.sale.carcassWeightKg), 0, 1000000);
      const computedDressing =
        liveW > 0 && carcassW > 0 ? clampNum(Math.round((carcassW / liveW) * 1000) / 10, 0, 100) : clampNum(args.sale.dressingPct || 0, 0, 100);
      const headSold = Math.max(1, Math.round(clampNum(args.sale.headSold, 1, 100000)));
      const totalAmount = clampNum(roundMoney(args.sale.totalAmount), 0.01, 100000000);
      const saleDate = safeDate(args.sale.saleDate) || todayIso();
      const buyer = clampStr(args.sale.buyer || '', 100);
      const salePayload: Omit<AnimalSale, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        animalId: args.animal.id,
        animalTag: clampStr(args.animal.tagId, 48),
        animalName: clampStr(args.animal.name, 80),
        species: args.animal.species,
        saleDate,
        saleType: args.sale.saleType,
        headSold,
        liveWeightKg: liveW,
        carcassWeightKg: carcassW,
        dressingPct: computedDressing,
        pricePerKg: clampNum(roundMoney(args.sale.pricePerKg), 0, 1000000),
        totalAmount,
        buyer,
        paymentStatus: args.sale.paymentStatus,
        postedToLedger: args.postToLedger,
        notes: clampStr(args.sale.notes || '', 300),
      };

      const remainingHead = Math.max(0, (args.animal.headCount || 1) - headSold);
      const shouldMarkSold = args.markSold && remainingHead === 0;
      const shouldReduceHead = args.markSold && remainingHead > 0;
      const nextWeight =
        shouldMarkSold && liveW > 0 ? liveW : args.animal.weightKg;

      const txId = args.postToLedger ? makeId('tx') : '';
      const txPayload: Omit<FinancialTransaction, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> | null =
        args.postToLedger
          ? {
              type: 'income',
              category: 'Livestock & Meat Sales',
              description: clampStr(
                `Sale: ${args.animal.name} (${args.animal.tagId}) · ${headSold} head${carcassW > 0 ? ` · ${carcassW} kg carcass` : liveW > 0 ? ` · ${liveW} kg live` : ''}`,
                160
              ),
              amount: totalAmount,
              date: saleDate,
              counterparty: buyer || 'Livestock Buyer',
              status: args.sale.paymentStatus,
              linkedModule: 'livestock',
            }
          : null;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'animalSales', saleId), {
          ...salePayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (shouldMarkSold) {
          batch.update(doc(db, 'livestock', args.animal.id), {
            status: 'sold',
            weightKg: nextWeight,
            updatedAt: serverTimestamp(),
          });
        } else if (shouldReduceHead) {
          batch.update(doc(db, 'livestock', args.animal.id), {
            headCount: remainingHead,
            updatedAt: serverTimestamp(),
          });
        }

        if (txPayload && txId) {
          batch.set(doc(db, 'transactions', txId), {
            ...txPayload,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const { id: audId, payload: audPayload } = makeAuditDoc({
          action: args.postToLedger ? 'post_ledger' : 'create',
          module: 'livestock',
          entityType: 'Animal Sale',
          entityId: saleId,
          summary: `Sold ${headSold} head of ${args.animal.tagId} (${args.animal.name}) for ${totalAmount}${args.postToLedger ? ' & posted to Financials' : ''}`,
          severity: 'info',
        });
        batch.set(doc(db, 'auditLogs', audId), {
          ...audPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();

        setData((prev) => ({
          ...prev,
          animalSales: [{ id: saleId, ...salePayload, ownerId: uid }, ...prev.animalSales],
          livestock: prev.livestock.map((a) => {
            if (a.id !== args.animal.id) return a;
            if (shouldMarkSold) return { ...a, status: 'sold', weightKg: nextWeight };
            if (shouldReduceHead) return { ...a, headCount: remainingHead };
            return a;
          }),
          transactions: txPayload && txId
            ? [{ id: txId, ...txPayload, ownerId: uid }, ...prev.transactions]
            : prev.transactions,
          auditLogs: [{ id: audId, ...audPayload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
        notify(
          `Recorded sale of ${args.animal.name} (${headSold} head)${shouldMarkSold ? ' · marked sold' : shouldReduceHead ? ` · ${remainingHead} head remaining` : ''}${args.postToLedger ? ' · posted to Financials' : ''}.`
        );
        return true;
      } catch (error) {
        notify('Could not record animal sale.', 'error');
        handleFirestoreError(error, OperationType.WRITE, `animalSales/${saleId}`);
      }
    },
    [uid, notify, checkPermOrDeny, makeAuditDoc]
  );

  const postAnimalSaleToLedger = useCallback(
    async (sale: AnimalSale) => {
      if (!uid || sale.postedToLedger) return false;
      if (!checkPermOrDeny('approve', 'livestock', 'Animal Sale', `Post ${sale.animalTag}`)) return false;
      const txId = makeId('tx');
      const txPayload: Omit<FinancialTransaction, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        type: 'income',
        category: 'Livestock & Meat Sales',
        description: clampStr(
          `Sale: ${sale.animalName} (${sale.animalTag}) · ${sale.headSold} head${sale.carcassWeightKg > 0 ? ` · ${sale.carcassWeightKg} kg carcass` : sale.liveWeightKg > 0 ? ` · ${sale.liveWeightKg} kg live` : ''}`,
          160
        ),
        amount: clampNum(roundMoney(sale.totalAmount), 0.01, 100000000),
        date: safeDate(sale.saleDate) || todayIso(),
        counterparty: clampStr(sale.buyer || 'Livestock Buyer', 100),
        status: sale.paymentStatus,
        linkedModule: 'livestock',
      };

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'animalSales', sale.id), {
          postedToLedger: true,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'transactions', txId), {
          ...txPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const { id: audId, payload: audPayload } = makeAuditDoc({
          action: 'post_ledger',
          module: 'livestock',
          entityType: 'Animal Sale',
          entityId: sale.id,
          summary: `Posted animal sale ${sale.animalTag} (${sale.totalAmount}) to Financials GL`,
          severity: 'info',
        });
        batch.set(doc(db, 'auditLogs', audId), {
          ...audPayload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        setData((prev) => ({
          ...prev,
          animalSales: prev.animalSales.map((s) =>
            s.id === sale.id ? { ...s, postedToLedger: true } : s
          ),
          transactions: [{ id: txId, ...txPayload, ownerId: uid }, ...prev.transactions],
          auditLogs: [{ id: audId, ...audPayload, ownerId: uid }, ...prev.auditLogs].slice(0, 150),
        }));
        notify(`Posted sale for ${sale.animalName} to Financials.`);
        return true;
      } catch (error) {
        notify('Could not post animal sale to Financials.', 'error');
        handleFirestoreError(error, OperationType.WRITE, `animalSales/${sale.id}`);
      }
    },
    [uid, notify, checkPermOrDeny, makeAuditDoc]
  );

  const loadSampleLabor = useCallback(async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const added = await seedSampleLabor(uid, {
        workers: new Set(data.workers.map((w) => w.id)),
        leaveRequests: new Set(data.leaveRequests.map((l) => l.id)),
        payrollRuns: new Set(data.payrollRuns.map((p) => p.id)),
        laborLogs: new Set(data.laborLogs.map((l) => l.id)),
      });
      if (added === 0) {
        notify('All sample labor, leave & payroll records are already loaded.');
      } else {
        await loadAll();
        notify(`Loaded ${added} sample workforce, leave & payroll records.`);
      }
    } catch (error) {
      notify('Failed to load sample labor data.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, seeding, data.workers, data.leaveRequests, data.payrollRuns, data.laborLogs, loadAll, notify]);

  const loadSampleRbac = useCallback(async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const added = await seedSampleRbac(
        uid,
        email || '',
        data.profile?.displayName || displayName || 'Workspace Owner',
        {
          workspaceRoles: new Set(data.workspaceRoles.map((r) => r.id)),
          workspaceMembers: new Set(data.workspaceMembers.map((m) => m.id)),
        }
      );
      if (added === 0) {
        notify('Default access roles and sample team members are already loaded.');
      } else {
        await loadAll();
        notify(`Loaded ${added} default access roles & team member records.`);
      }
    } catch (error) {
      notify('Failed to load sample roles & users.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, seeding, email, displayName, data.profile, data.workspaceRoles, data.workspaceMembers, loadAll, notify]);

  const loadSampleCrops = useCallback(async () => {
    if (!uid || seeding) return;
    setSeeding(true);
    try {
      const added = await seedSampleCrops(uid, {
        fields: new Set(data.fields.map((f) => f.id)),
        scoutingLogs: new Set(data.scoutingLogs.map((s) => s.id)),
        harvestRecords: new Set(data.harvestRecords.map((h) => h.id)),
        cropActivities: new Set(data.cropActivities.map((a) => a.id)),
        soilTests: new Set(data.soilTests.map((t) => t.id)),
      });
      if (added === 0) {
        notify('All sample crop, operation & soil test records are already loaded.');
      } else {
        await loadAll();
        notify(`Loaded ${added} sample crop, operation & soil test records.`);
      }
    } catch (error) {
      notify('Failed to load sample crop data.', 'error');
      throw error;
    } finally {
      setSeeding(false);
    }
  }, [uid, seeding, data.fields, data.scoutingLogs, data.harvestRecords, data.cropActivities, data.soilTests, loadAll, notify]);

  return {
    data,
    loading,
    seeding,
    toast,
    setToast,
    effectivePermissions: activePermissions,
    reload: loadAll,
    createItem,
    updateItem,
    deleteItem,
    adjustInventoryManual,
    createInventoryItemWithLedger,
    updateInventoryItemWithLedger,
    createWithInventorySync,
    updateWithInventorySync,
    deleteWithInventoryReversal,
    logMachineryRun,
    postPayrollToLedger,
    recordAnimalSale,
    postAnimalSaleToLedger,
    saveProfile,
    logAuditEvent,
    loadSampleFarm,
    loadSampleCrops,
    loadSampleLivestock,
    loadSampleResources,
    loadSampleFinancials,
    loadSampleLabor,
    loadSampleRbac,
  };
}
