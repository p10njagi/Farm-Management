import {
  clampStr,
  todayIso,
  type AuditAction,
  type AuditLog,
  type AuditModule,
  type AuditSeverity,
  type ModuleId,
  type WorkspaceRole,
} from '../types/farm';

export const ALL_MODULE_IDS: ModuleId[] = [
  'overview',
  'crops',
  'livestock',
  'inventory',
  'financials',
  'labor',
  'compliance',
  'agtech',
  'settings',
];

export const MODULE_LABELS: Record<ModuleId, string> = {
  overview: 'Overview',
  crops: 'Crops & Fields',
  livestock: 'Livestock',
  inventory: 'Inventory & Fleet',
  financials: 'Financials',
  labor: 'Labor & Tasks',
  compliance: 'Traceability',
  agtech: 'IoT & Sensors',
  settings: 'Settings & Access',
};

export const MODULE_DESCRIPTIONS: Record<ModuleId, string> = {
  overview: 'Executive KPIs, alerts, and farm-wide summaries',
  crops: 'GIS field mapping, scouting logs, and harvest yields',
  livestock: 'RFID animals, daily dairy operations, vet & breeding',
  inventory: 'Stock SKUs, movement ledger, machinery & storage',
  financials: 'Commercial GL, invoices, P&L, budgets & CoP',
  labor: 'Crew directory, work orders, attendance, leave & payroll',
  compliance: 'QR traceability lots & GlobalG.A.P. / Organic audits',
  agtech: 'Soil probes, weather stations & tractor telematics',
  settings: 'Farm profile, auth session, roles, users & audit logs',
};

export const COLLECTION_TO_MODULE: Record<string, ModuleId> = {
  fields: 'crops',
  scoutingLogs: 'crops',
  harvestRecords: 'crops',
  cropActivities: 'crops',
  soilTests: 'crops',
  livestock: 'livestock',
  vetRecords: 'livestock',
  breedingLogs: 'livestock',
  productionLogs: 'livestock',
  animalSales: 'livestock',
  dailyAnimalLogs: 'livestock',
  inventoryItems: 'inventory',
  inventoryMovements: 'inventory',
  machinery: 'inventory',
  storageUnits: 'inventory',
  transactions: 'financials',
  budgets: 'financials',
  tasks: 'labor',
  laborLogs: 'labor',
  workers: 'labor',
  leaveRequests: 'labor',
  payrollRuns: 'labor',
  traceabilityLots: 'compliance',
  complianceLogs: 'compliance',
  sensors: 'agtech',
  workspaceRoles: 'settings',
  workspaceMembers: 'settings',
  auditLogs: 'settings',
};

export const COLLECTION_ENTITY_LABEL: Record<string, string> = {
  fields: 'Field Plot',
  scoutingLogs: 'Scouting Log',
  harvestRecords: 'Harvest Record',
  cropActivities: 'Field Operation',
  soilTests: 'Soil Test',
  livestock: 'Animal / Herd',
  vetRecords: 'Vet Record',
  breedingLogs: 'Breeding Log',
  productionLogs: 'Production Log',
  animalSales: 'Animal Sale',
  dailyAnimalLogs: 'Daily Animal Log',
  inventoryItems: 'Inventory SKU',
  inventoryMovements: 'Stock Movement',
  machinery: 'Machinery Asset',
  storageUnits: 'Storage Unit',
  transactions: 'GL Transaction',
  budgets: 'Budget Target',
  tasks: 'Work Order',
  laborLogs: 'Labor Log',
  workers: 'Worker Profile',
  leaveRequests: 'Leave Request',
  payrollRuns: 'Payroll Run',
  traceabilityLots: 'Traceability Lot',
  complianceLogs: 'Compliance Log',
  sensors: 'Sensor Node',
  workspaceRoles: 'Access Role',
  workspaceMembers: 'Workspace Member',
  auditLogs: 'Audit Log',
};

export interface EffectivePermissions {
  roleId: string;
  roleCode: string;
  roleName: string;
  isPreviewing: boolean;
  canView: (page: ModuleId) => boolean;
  canCreate: (page: ModuleId) => boolean;
  canEdit: (page: ModuleId) => boolean;
  canDelete: (page: ModuleId) => boolean;
  canApprove: boolean;
  canExport: boolean;
  canManageUsers: boolean;
  canViewAudit: boolean;
}

export function buildFullPermissions(roleName = 'Owner / Admin'): EffectivePermissions {
  return {
    roleId: 'role_owner',
    roleCode: 'owner',
    roleName,
    isPreviewing: false,
    canView: () => true,
    canCreate: () => true,
    canEdit: () => true,
    canDelete: () => true,
    canApprove: true,
    canExport: true,
    canManageUsers: true,
    canViewAudit: true,
  };
}

export function resolvePermissionsFromRole(
  role: WorkspaceRole | null,
  isPreviewing = false
): EffectivePermissions {
  if (!role || role.code === 'owner') {
    return {
      ...buildFullPermissions(role?.name || 'Owner / Admin'),
      roleId: role?.id || 'role_owner',
      isPreviewing,
    };
  }
  const viewSet = new Set<ModuleId>(role.allowedPages);
  const createSet = new Set<ModuleId>(role.createPages);
  const editSet = new Set<ModuleId>(role.editPages);
  const deleteSet = new Set<ModuleId>(role.deletePages);

  return {
    roleId: role.id,
    roleCode: role.code,
    roleName: role.name,
    isPreviewing,
    canView: (page) => viewSet.has(page),
    canCreate: (page) => viewSet.has(page) && createSet.has(page),
    canEdit: (page) => viewSet.has(page) && editSet.has(page),
    canDelete: (page) => viewSet.has(page) && deleteSet.has(page),
    canApprove: role.canApprove,
    canExport: role.canExport,
    canManageUsers: role.canManageUsers,
    canViewAudit: role.canViewAudit,
  };
}

export function currentTimeStr(): string {
  const now = new Date();
  return now.toTimeString().slice(0, 8);
}

export function buildAuditPayload(input: {
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: AuditAction;
  module: AuditModule;
  entityType: string;
  entityId?: string;
  summary: string;
  severity?: AuditSeverity;
}): Omit<AuditLog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> {
  return {
    actorUid: clampStr(input.actorUid || 'unknown', 128) || 'unknown',
    actorName: clampStr(input.actorName || 'Workspace User', 100) || 'Workspace User',
    actorEmail: clampStr(input.actorEmail || '', 160),
    actorRole: clampStr(input.actorRole || 'Owner / Admin', 60) || 'Owner / Admin',
    action: input.action,
    module: input.module,
    entityType: clampStr(input.entityType || 'Record', 60) || 'Record',
    entityId: clampStr(input.entityId || '', 128),
    summary: clampStr(input.summary || 'Action performed', 240) || 'Action performed',
    severity: input.severity || 'info',
    date: todayIso(),
    time: currentTimeStr(),
  };
}

export function sanitizeModuleList(list: ModuleId[]): ModuleId[] {
  const allowed = new Set<ModuleId>(ALL_MODULE_IDS);
  return Array.from(new Set(list.filter((m) => allowed.has(m)))).slice(0, 9);
}

export function slugifyRoleCode(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  return slug || 'custom_role';
}
