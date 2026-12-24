import React, { useMemo, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  Check,
  Download,
  Eye,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  ALL_MODULE_IDS,
  MODULE_DESCRIPTIONS,
  MODULE_LABELS,
  sanitizeModuleList,
  slugifyRoleCode,
} from '../../lib/rbac';
import { useAccess } from '../../context/AccessContext';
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
  clampStr,
  makeId,
  todayIso,
  type AreaUnit,
  type AuditAction,
  type AuditModule,
  type AuditSeverity,
  type CurrencyCode,
  type FarmDataBundle,
  type MemberDepartment,
  type MemberStatus,
  type ModuleId,
  type UserProfile,
  type WorkspaceMember,
  type WorkspaceRole,
} from '../../types/farm';

type SettingsTab = 'profile' | 'auth' | 'roles' | 'users' | 'audit' | 'guide';

const DEPARTMENTS: MemberDepartment[] = [
  'all',
  'crops',
  'livestock',
  'inventory',
  'machinery',
  'compliance',
  'admin',
];

const AUDIT_ACTIONS: AuditAction[] = [
  'create',
  'update',
  'delete',
  'approve',
  'reject',
  'post_ledger',
  'stock_sync',
  'role_change',
  'member_change',
  'settings_update',
  'seed_data',
  'export',
  'sign_in',
  'access_denied',
];

const AUDIT_MODULES: AuditModule[] = [
  'overview',
  'crops',
  'livestock',
  'inventory',
  'financials',
  'labor',
  'compliance',
  'agtech',
  'settings',
  'auth',
];

function csvCell(val: string | number): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function SettingsModule({
  data,
  user,
  seeding,
  onSaveProfile,
  onLoadSampleRbac,
  createItem,
  updateItem,
  deleteItem,
  logAuditEvent,
}: {
  data: FarmDataBundle;
  user: User;
  seeding: boolean;
  onSaveProfile: (
    p: Pick<UserProfile, 'displayName' | 'farmName' | 'region' | 'areaUnit' | 'currency'>,
    phone: string
  ) => Promise<void>;
  onLoadSampleRbac: () => Promise<void>;
  createItem: (
    col: 'workspaceRoles' | 'workspaceMembers',
    id: string,
    payload: never
  ) => Promise<boolean | undefined>;
  updateItem: (
    col: 'workspaceRoles' | 'workspaceMembers',
    id: string,
    patch: never
  ) => Promise<boolean | undefined>;
  deleteItem: (
    col: 'workspaceRoles' | 'workspaceMembers',
    id: string
  ) => Promise<boolean | undefined>;
  logAuditEvent: (opts: {
    action: AuditAction;
    module: AuditModule;
    entityType: string;
    entityId?: string;
    summary: string;
    severity?: AuditSeverity;
  }) => Promise<void>;
}) {
  const { permissions, previewRoleId, setPreviewRoleId } = useAccess();
  const [tab, setTab] = useState<SettingsTab>('roles');

  // ---- Farm Profile state ----
  const [displayName, setDisplayName] = useState(
    data.profile?.displayName || user.displayName || 'Farm Manager'
  );
  const [farmName, setFarmName] = useState(data.profile?.farmName || 'My Farm');
  const [region, setRegion] = useState(data.profile?.region || '');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>(data.profile?.areaUnit || 'acres');
  const [currency, setCurrency] = useState<CurrencyCode>(data.profile?.currency || 'USD');
  const [phone, setPhone] = useState(data.contact?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // ---- Role modal state ----
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<WorkspaceRole | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [allowedPages, setAllowedPages] = useState<ModuleId[]>(['overview']);
  const [createPages, setCreatePages] = useState<ModuleId[]>([]);
  const [editPages, setEditPages] = useState<ModuleId[]>([]);
  const [deletePages, setDeletePages] = useState<ModuleId[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [canExport, setCanExport] = useState(true);
  const [canManageUsers, setCanManageUsers] = useState(false);
  const [canViewAudit, setCanViewAudit] = useState(false);
  const [savingRole, setSavingRole] = useState(false);

  // ---- Member modal state ----
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<WorkspaceMember | null>(null);
  const [memName, setMemName] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memUid, setMemUid] = useState('');
  const [memRoleId, setMemRoleId] = useState('');
  const [memDept, setMemDept] = useState<MemberDepartment>('crops');
  const [memStatus, setMemStatus] = useState<MemberStatus>('invited');
  const [memNotes, setMemNotes] = useState('');
  const [memSearch, setMemSearch] = useState('');
  const [memStatusFilter, setMemStatusFilter] = useState<'all' | MemberStatus>('all');
  const [savingMember, setSavingMember] = useState(false);

  // ---- Audit log filter state ----
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<'all' | AuditAction>('all');
  const [auditModuleFilter, setAuditModuleFilter] = useState<'all' | AuditModule>('all');
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<'all' | AuditSeverity>('all');

  const sortedRoles = useMemo(
    () =>
      [...data.workspaceRoles].sort((a, b) => {
        if (a.code === 'owner') return -1;
        if (b.code === 'owner') return 1;
        return a.name.localeCompare(b.name);
      }),
    [data.workspaceRoles]
  );

  const filteredMembers = useMemo(() => {
    const q = memSearch.trim().toLowerCase();
    return data.workspaceMembers.filter((m) => {
      if (memStatusFilter !== 'all' && m.status !== memStatusFilter) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.roleName.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q)
      );
    });
  }, [data.workspaceMembers, memSearch, memStatusFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return data.auditLogs.filter((l) => {
      if (auditActionFilter !== 'all' && l.action !== auditActionFilter) return false;
      if (auditModuleFilter !== 'all' && l.module !== auditModuleFilter) return false;
      if (auditSeverityFilter !== 'all' && l.severity !== auditSeverityFilter) return false;
      if (!q) return true;
      return (
        l.summary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.actorRole.toLowerCase().includes(q) ||
        l.entityType.toLowerCase().includes(q) ||
        l.entityId.toLowerCase().includes(q)
      );
    });
  }, [data.auditLogs, auditSearch, auditActionFilter, auditModuleFilter, auditSeverityFilter]);

  const auditStats = useMemo(() => {
    const total = data.auditLogs.length;
    const critical = data.auditLogs.filter((l) => l.severity === 'critical').length;
    const warnings = data.auditLogs.filter((l) => l.severity === 'warning').length;
    const denied = data.auditLogs.filter((l) => l.action === 'access_denied').length;
    const accessChanges = data.auditLogs.filter(
      (l) => l.action === 'role_change' || l.action === 'member_change'
    ).length;
    return { total, critical, warnings, denied, accessChanges };
  }, [data.auditLogs]);

  const memberStats = useMemo(() => {
    const active = data.workspaceMembers.filter((m) => m.status === 'active').length;
    const invited = data.workspaceMembers.filter((m) => m.status === 'invited').length;
    const suspended = data.workspaceMembers.filter((m) => m.status === 'suspended').length;
    return { total: data.workspaceMembers.length, active, invited, suspended };
  }, [data.workspaceMembers]);

  // ---- Role Modal Helpers ----
  const openNewRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setAllowedPages(['overview', 'crops']);
    setCreatePages(['crops']);
    setEditPages([]);
    setDeletePages([]);
    setCanApprove(false);
    setCanExport(true);
    setCanManageUsers(false);
    setCanViewAudit(false);
    setRoleModalOpen(true);
  };

  const openEditRole = (r: WorkspaceRole) => {
    setEditingRole(r);
    setRoleName(r.name);
    setRoleDesc(r.description);
    setAllowedPages([...r.allowedPages]);
    setCreatePages([...r.createPages]);
    setEditPages([...r.editPages]);
    setDeletePages([...r.deletePages]);
    setCanApprove(r.canApprove);
    setCanExport(r.canExport);
    setCanManageUsers(r.canManageUsers);
    setCanViewAudit(r.canViewAudit);
    setRoleModalOpen(true);
  };

  const toggleMatrixCell = (
    kind: 'view' | 'create' | 'edit' | 'delete',
    modId: ModuleId
  ) => {
    if (kind === 'view') {
      if (allowedPages.includes(modId)) {
        // Removing view also clears create/edit/delete for that module
        setAllowedPages((p) => p.filter((x) => x !== modId));
        setCreatePages((p) => p.filter((x) => x !== modId));
        setEditPages((p) => p.filter((x) => x !== modId));
        setDeletePages((p) => p.filter((x) => x !== modId));
      } else {
        setAllowedPages((p) => [...p, modId]);
      }
      return;
    }
    const setter =
      kind === 'create'
        ? setCreatePages
        : kind === 'edit'
          ? setEditPages
          : setDeletePages;
    const list =
      kind === 'create'
        ? createPages
        : kind === 'edit'
          ? editPages
          : deletePages;
    if (list.includes(modId)) {
      setter((p) => p.filter((x) => x !== modId));
    } else {
      setter((p) => [...p, modId]);
      if (!allowedPages.includes(modId)) {
        setAllowedPages((p) => [...p, modId]);
      }
    }
  };

  const setColumnAll = (kind: 'view' | 'create' | 'edit' | 'delete', enable: boolean) => {
    if (kind === 'view') {
      setAllowedPages(enable ? [...ALL_MODULE_IDS] : ['overview']);
      if (!enable) {
        setCreatePages([]);
        setEditPages([]);
        setDeletePages([]);
      }
      return;
    }
    const setter =
      kind === 'create'
        ? setCreatePages
        : kind === 'edit'
          ? setEditPages
          : setDeletePages;
    if (enable) {
      setAllowedPages([...ALL_MODULE_IDS]);
      setter([...ALL_MODULE_IDS]);
    } else {
      setter([]);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = clampStr(roleName, 60);
    if (!cleanName) return;
    setSavingRole(true);
    try {
      const cleanView = sanitizeModuleList(allowedPages.length > 0 ? allowedPages : ['overview']);
      const viewSet = new Set(cleanView);
      const cleanCreate = sanitizeModuleList(createPages.filter((m) => viewSet.has(m)));
      const cleanEdit = sanitizeModuleList(editPages.filter((m) => viewSet.has(m)));
      const cleanDelete = sanitizeModuleList(deletePages.filter((m) => viewSet.has(m)));
      const desc = clampStr(roleDesc, 200);

      if (editingRole) {
        const ok = await updateItem(
          'workspaceRoles',
          editingRole.id,
          {
            name: cleanName,
            description: desc,
            allowedPages: cleanView,
            createPages: cleanCreate,
            editPages: cleanEdit,
            deletePages: cleanDelete,
            canApprove,
            canExport,
            canManageUsers,
            canViewAudit,
          } as never
        );
        if (ok) setRoleModalOpen(false);
      } else {
        const baseCode = slugifyRoleCode(cleanName);
        const uniqueCode =
          baseCode === 'owner'
            ? `custom_${Date.now().toString(36).slice(-4)}`
            : baseCode;
        const ok = await createItem(
          'workspaceRoles',
          makeId('role'),
          {
            name: cleanName,
            code: uniqueCode,
            description: desc,
            isSystem: false,
            allowedPages: cleanView,
            createPages: cleanCreate,
            editPages: cleanEdit,
            deletePages: cleanDelete,
            canApprove,
            canExport,
            canManageUsers,
            canViewAudit,
          } as never
        );
        if (ok) setRoleModalOpen(false);
      }
    } finally {
      setSavingRole(false);
    }
  };

  // ---- Member Modal Helpers ----
  const openNewMember = () => {
    setEditingMember(null);
    setMemName('');
    setMemEmail('');
    setMemUid('');
    setMemRoleId(sortedRoles.find((r) => r.code !== 'owner')?.id || sortedRoles[0]?.id || '');
    setMemDept('crops');
    setMemStatus('invited');
    setMemNotes('');
    setMemberModalOpen(true);
  };

  const openEditMember = (m: WorkspaceMember) => {
    setEditingMember(m);
    setMemName(m.displayName);
    setMemEmail(m.email);
    setMemUid(m.memberUid);
    setMemRoleId(m.roleId);
    setMemDept(m.department);
    setMemStatus(m.status);
    setMemNotes(m.notes);
    setMemberModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const role = sortedRoles.find((r) => r.id === memRoleId);
    if (!role) return;
    setSavingMember(true);
    try {
      const payload = {
        memberUid: clampStr(memUid, 128),
        displayName: clampStr(memName, 100),
        email: clampStr(memEmail, 160).toLowerCase(),
        roleId: role.id,
        roleName: clampStr(role.name, 60),
        department: memDept,
        status: memStatus,
        notes: clampStr(memNotes, 240),
        lastActiveAt: editingMember?.lastActiveAt || (memStatus === 'active' ? todayIso() : ''),
      };
      const ok = editingMember
        ? await updateItem('workspaceMembers', editingMember.id, payload as never)
        : await createItem('workspaceMembers', makeId('mem'), payload as never);
      if (ok) setMemberModalOpen(false);
    } finally {
      setSavingMember(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveProfile(
        {
          displayName: clampStr(displayName, 100) || 'Farm Manager',
          farmName: clampStr(farmName, 120) || 'My Farm',
          region: clampStr(region, 100),
          areaUnit,
          currency,
        },
        phone
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleExportAuditCsv = () => {
    if (!permissions.canExport) {
      void logAuditEvent({
        action: 'access_denied',
        module: 'settings',
        entityType: 'Audit Log Export',
        summary: `Blocked CSV export by role ${permissions.roleName}.`,
        severity: 'warning',
      });
      return;
    }
    const headers = [
      'Date',
      'Time',
      'Actor',
      'Role',
      'Action',
      'Module',
      'Entity Type',
      'Entity ID',
      'Severity',
      'Summary',
    ];
    const rows = filteredAudit.map((l) =>
      [
        l.date,
        l.time,
        l.actorName,
        l.actorRole,
        l.action,
        l.module,
        l.entityType,
        l.entityId,
        l.severity,
        l.summary,
      ]
        .map(csvCell)
        .join(',')
    );
    const csv = [headers.map(csvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fieldledger-audit-log-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    void logAuditEvent({
      action: 'export',
      module: 'settings',
      entityType: 'Audit Log CSV',
      summary: `Exported ${filteredAudit.length} audit log records to CSV.`,
      severity: 'info',
    });
  };

  const canModifySettings = permissions.canManageUsers || permissions.canEdit('settings');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubTabBar<SettingsTab>
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'roles', label: 'Roles & Permissions', count: data.workspaceRoles.length },
            { id: 'users', label: 'Users & Access', count: data.workspaceMembers.length },
            { id: 'audit', label: 'Audit Log', count: data.auditLogs.length },
            { id: 'auth', label: 'Authentication' },
            { id: 'profile', label: 'Farm Profile' },
            { id: 'guide', label: 'Guide & Security' },
          ]}
        />

        {sortedRoles.length === 0 && permissions.canCreate('settings') ? (
          <button
            type="button"
            onClick={() => void onLoadSampleRbac()}
            disabled={seeding}
            className={btnPrimaryCls}
          >
            <Shield className="w-3.5 h-3.5" />
            {seeding ? 'Loading roles...' : 'Load default roles & team'}
          </button>
        ) : null}
      </div>

      {/* Role Preview Banner when active */}
      {previewRoleId ? (
        <div className="bg-[#FFFBEB]/65 backdrop-blur-md border border-[#FEDF89]/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-xs text-[#93540B]">
            <Eye className="w-4 h-4 shrink-0" />
            <span>
              <strong>Role preview active:</strong> Viewing workspace as{' '}
              <strong className="underline underline-offset-2">{permissions.roleName}</strong>.
              Restricted pages and Write/Edit/Delete actions are actively enforced.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewRoleId(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/75 backdrop-blur-md border border-[#FEDF89]/80 text-[#93540B] rounded-lg hover:bg-white/95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Exit preview
          </button>
        </div>
      ) : null}

      {/* ---- TAB 1: ROLES & PERMISSIONS ---- */}
      {tab === 'roles' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricBlock
              label="Configured Roles"
              value={String(data.workspaceRoles.length)}
              sublabel={`${data.workspaceRoles.filter((r) => r.isSystem).length} system · ${data.workspaceRoles.filter((r) => !r.isSystem).length} custom`}
            />
            <MetricBlock
              label="Assigned Users"
              value={String(memberStats.total)}
              sublabel={`${memberStats.active} active · ${memberStats.invited} invited`}
            />
            <MetricBlock
              label="Active Session Role"
              value={permissions.roleName}
              sublabel={permissions.isPreviewing ? 'Preview simulation mode' : 'Full owner access'}
              tone={permissions.isPreviewing ? 'warning' : 'good'}
            />
            <MetricBlock
              label="Audit Events"
              value={String(auditStats.total)}
              sublabel={`${auditStats.denied} blocked · ${auditStats.critical} critical`}
              tone={auditStats.denied > 0 ? 'warning' : 'default'}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold font-display text-[#141D17]">
                Role Definitions & Access Matrix
              </h2>
              <p className="text-xs text-[#516056]">
                Configure which pages each role can open and grant Write, Edit, Delete, Approve, Export, and Audit permissions.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {sortedRoles.length > 0 && sortedRoles.length < 7 && (
                <button
                  type="button"
                  onClick={() => void onLoadSampleRbac()}
                  disabled={seeding}
                  className={btnSecondaryCls}
                >
                  {seeding ? 'Loading...' : 'Add missing defaults'}
                </button>
              )}
              <button
                type="button"
                onClick={openNewRole}
                disabled={!canModifySettings}
                className={btnPrimaryCls}
              >
                <Plus className="w-3.5 h-3.5" />
                New role
              </button>
            </div>
          </div>

          {sortedRoles.length === 0 ? (
            <EmptyState
              title="No access roles configured yet"
              description="Load the 7 standard farm roles (Owner, Farm Manager, Agronomist, Livestock Lead, Accountant, Field Worker, External Auditor) or create a custom role."
              actionLabel="Load default roles & team"
              onAction={() => void onLoadSampleRbac()}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {sortedRoles.map((r) => {
                const isOwnerRole = r.code === 'owner';
                const memberCount = data.workspaceMembers.filter((m) => m.roleId === r.id).length;
                const isPreviewingThis = previewRoleId === r.id;
                return (
                  <Panel key={r.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-semibold text-[#141D17]">{r.name}</h3>
                            {isOwnerRole ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E5C3A]">
                                <Lock className="w-3 h-3" /> Locked system role
                              </span>
                            ) : r.isSystem ? (
                              <span className="text-[11px] font-medium text-[#1D5B79]">
                                System role
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-[#516056]">
                                Custom
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#516056] mt-1 leading-relaxed">
                            {r.description || 'Custom workspace access role.'}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[#516056] shrink-0">
                          {memberCount} user{memberCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      {/* Page & CRUD summary table */}
                      <div className="border border-[#E7ECE7] rounded-lg overflow-hidden">
                        <table className="w-full text-[11px]">
                          <thead className="bg-[#F6F8F6] text-[#516056]">
                            <tr>
                              <th className="text-left font-medium px-2.5 py-1.5">Capability</th>
                              <th className="text-right font-medium px-2.5 py-1.5">Access</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF2EE]">
                            <tr>
                              <td className="px-2.5 py-1.5 text-[#3A473E]">Pages visible (View)</td>
                              <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-[#141D17]">
                                {r.allowedPages.length} / {ALL_MODULE_IDS.length}
                              </td>
                            </tr>
                            <tr>
                              <td className="px-2.5 py-1.5 text-[#3A473E]">Write / Create pages</td>
                              <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-[#1E5C3A]">
                                {r.createPages.length} / {ALL_MODULE_IDS.length}
                              </td>
                            </tr>
                            <tr>
                              <td className="px-2.5 py-1.5 text-[#3A473E]">Edit / Update pages</td>
                              <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-[#1D5B79]">
                                {r.editPages.length} / {ALL_MODULE_IDS.length}
                              </td>
                            </tr>
                            <tr>
                              <td className="px-2.5 py-1.5 text-[#3A473E]">Delete pages</td>
                              <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-[#B42318]">
                                {r.deletePages.length} / {ALL_MODULE_IDS.length}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#516056]">
                        <span className={r.canApprove ? 'text-[#1E5C3A] font-medium' : 'opacity-60'}>
                          {r.canApprove ? '✓' : '✕'} Approve workflows
                        </span>
                        <span className={r.canExport ? 'text-[#1E5C3A] font-medium' : 'opacity-60'}>
                          {r.canExport ? '✓' : '✕'} Export & print
                        </span>
                        <span className={r.canManageUsers ? 'text-[#1E5C3A] font-medium' : 'opacity-60'}>
                          {r.canManageUsers ? '✓' : '✕'} Manage roles/users
                        </span>
                        <span className={r.canViewAudit ? 'text-[#1E5C3A] font-medium' : 'opacity-60'}>
                          {r.canViewAudit ? '✓' : '✕'} View audit logs
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E7ECE7]">
                      <button
                        type="button"
                        onClick={() => setPreviewRoleId(isPreviewingThis ? null : isOwnerRole ? null : r.id)}
                        className={isPreviewingThis ? btnPrimaryCls : btnSecondaryCls}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isPreviewingThis ? 'Previewing' : isOwnerRole ? 'Reset to owner' : 'Preview role'}
                      </button>

                      <div className="flex items-center gap-1">
                        {!isOwnerRole && canModifySettings ? (
                          <button
                            type="button"
                            onClick={() => openEditRole(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#516056] hover:text-[#141D17] hover:bg-[#F1F5F1] rounded-md cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit matrix
                          </button>
                        ) : null}
                        {!r.isSystem && permissions.canDelete('settings') ? (
                          <DeleteButton
                            label={`Delete role ${r.name}`}
                            onClick={() => void deleteItem('workspaceRoles', r.id)}
                          />
                        ) : null}
                      </div>
                    </div>
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ---- TAB 2: USERS & ACCESS ---- */}
      {tab === 'users' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricBlock label="Team Accounts" value={String(memberStats.total)} />
            <MetricBlock label="Active" value={String(memberStats.active)} tone="good" />
            <MetricBlock label="Pending Invite" value={String(memberStats.invited)} tone="warning" />
            <MetricBlock label="Suspended" value={String(memberStats.suspended)} tone={memberStats.suspended > 0 ? 'alert' : 'default'} />
          </div>

          <Panel className="overflow-hidden">
            <div className="p-4 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={memSearch}
                    onChange={(e) => setMemSearch(e.target.value)}
                    placeholder="Search name, email, role..."
                    className={`${inputCls} pl-8 py-1.5 text-xs`}
                  />
                </div>
                <select
                  value={memStatusFilter}
                  onChange={(e) => setMemStatusFilter(e.target.value as 'all' | MemberStatus)}
                  className={`${inputCls} w-auto py-1.5 text-xs`}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="invited">Invited</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <button
                type="button"
                onClick={openNewMember}
                disabled={!canModifySettings || sortedRoles.length === 0}
                className={btnPrimaryCls}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add team member
              </button>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#516056]">
                {data.workspaceMembers.length === 0
                  ? 'No team members added yet. Load default roles & team or add a member above.'
                  : 'No team members match the current search or status filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                    <tr>
                      <th className="text-left font-medium px-4 py-3">User</th>
                      <th className="text-left font-medium px-4 py-3">Assigned Role</th>
                      <th className="text-left font-medium px-4 py-3">Department</th>
                      <th className="text-left font-medium px-4 py-3">CRUD Scope</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                      <th className="text-left font-medium px-4 py-3">Last Active</th>
                      <th className="text-right font-medium px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EE]">
                    {filteredMembers.map((m) => {
                      const role = data.workspaceRoles.find((r) => r.id === m.roleId);
                      const isSelfOwner = m.memberUid === user.uid && role?.code === 'owner';
                      return (
                        <tr key={m.id} className="hover:bg-[#F9FBF9]">
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#141D17]">{m.displayName}</div>
                            <div className="text-[11px] text-[#516056]">{m.email}</div>
                          </td>
                          <td className="px-4 py-3 font-medium text-[#141D17]">
                            {role?.name || m.roleName}
                          </td>
                          <td className="px-4 py-3 capitalize text-[#516056]">{m.department}</td>
                          <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-[#516056]">
                            {role
                              ? `V:${role.allowedPages.length} W:${role.createPages.length} E:${role.editPages.length} D:${role.deletePages.length}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText
                              label={m.status}
                              tone={
                                m.status === 'active'
                                  ? 'good'
                                  : m.status === 'invited'
                                    ? 'warning'
                                    : 'alert'
                              }
                            />
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-[#516056]">
                            {m.lastActiveAt || 'Never'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              {canModifySettings ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditMember(m)}
                                    className="px-2 py-1 text-[11px] font-medium text-[#516056] hover:text-[#141D17] hover:bg-[#EEF2EE] rounded cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  {!isSelfOwner ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateItem(
                                          'workspaceMembers',
                                          m.id,
                                          {
                                            status: m.status === 'suspended' ? 'active' : 'suspended',
                                          } as never
                                        )
                                      }
                                      className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                                        m.status === 'suspended'
                                          ? 'text-[#1E5C3A] hover:bg-[#EEF5F0]'
                                          : 'text-[#B46912] hover:bg-[#FFFBEB]'
                                      }`}
                                    >
                                      {m.status === 'suspended' ? 'Activate' : 'Suspend'}
                                    </button>
                                  ) : null}
                                  {!isSelfOwner ? (
                                    <DeleteButton
                                      label={`Remove ${m.displayName}`}
                                      onClick={() => void deleteItem('workspaceMembers', m.id)}
                                    />
                                  ) : null}
                                </>
                              ) : (
                                <span className="text-[11px] text-[#7A887E]">Read-only</span>
                              )}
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

      {/* ---- TAB 3: SYSTEM AUDIT LOG ---- */}
      {tab === 'audit' ? (
        !permissions.canViewAudit ? (
          <EmptyState
            title="Audit log access restricted"
            description={`Your current active role (${permissions.roleName}) does not include permission to inspect system audit logs.`}
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricBlock label="Logged Events" value={String(auditStats.total)} sublabel="Immutable append-only" />
              <MetricBlock label="Role & User Changes" value={String(auditStats.accessChanges)} tone="default" />
              <MetricBlock label="Blocked Attempts" value={String(auditStats.denied)} tone={auditStats.denied > 0 ? 'warning' : 'good'} />
              <MetricBlock label="Critical / Deletes" value={String(auditStats.critical)} tone={auditStats.critical > 0 ? 'alert' : 'default'} />
            </div>

            <Panel className="overflow-hidden">
              <div className="p-4 border-b border-[#E7ECE7] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className="w-3.5 h-3.5 text-[#7A887E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Search actor, entity, summary..."
                      className={`${inputCls} pl-8 py-1.5 text-xs`}
                    />
                  </div>
                  <select
                    value={auditModuleFilter}
                    onChange={(e) => setAuditModuleFilter(e.target.value as 'all' | AuditModule)}
                    className={`${inputCls} w-auto py-1.5 text-xs`}
                  >
                    <option value="all">All modules</option>
                    {AUDIT_MODULES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value as 'all' | AuditAction)}
                    className={`${inputCls} w-auto py-1.5 text-xs`}
                  >
                    <option value="all">All actions</option>
                    {AUDIT_ACTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <select
                    value={auditSeverityFilter}
                    onChange={(e) => setAuditSeverityFilter(e.target.value as 'all' | AuditSeverity)}
                    className={`${inputCls} w-auto py-1.5 text-xs`}
                  >
                    <option value="all">All severities</option>
                    <option value="info">Info</option>
                    <option value="warning">Warning</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleExportAuditCsv}
                  disabled={!permissions.canExport || filteredAudit.length === 0}
                  className={btnSecondaryCls}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>

              {filteredAudit.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#516056]">
                  No audit events match the selected filters. All create, edit, delete, approval, stock sync, and role changes record here automatically.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F6F8F6] text-[#516056] border-b border-[#E7ECE7]">
                      <tr>
                        <th className="text-left font-medium px-4 py-3">Timestamp</th>
                        <th className="text-left font-medium px-4 py-3">Actor / Role</th>
                        <th className="text-left font-medium px-4 py-3">Action</th>
                        <th className="text-left font-medium px-4 py-3">Module</th>
                        <th className="text-left font-medium px-4 py-3">Severity</th>
                        <th className="text-left font-medium px-4 py-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2EE]">
                      {filteredAudit.map((l) => (
                        <tr key={l.id} className="hover:bg-[#F9FBF9]">
                          <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap text-[#516056]">
                            <div>{l.date}</div>
                            <div className="text-[10px] text-[#7A887E]">{l.time}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-medium text-[#141D17]">{l.actorName}</div>
                            <div className="text-[11px] text-[#516056]">{l.actorRole}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-medium capitalize text-[#141D17]">
                            {l.action.replace(/_/g, ' ')}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap capitalize text-[#516056]">
                            {l.module}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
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
                          </td>
                          <td className="px-4 py-3 min-w-[240px]">
                            <div className="text-[#141D17]">{l.summary}</div>
                            <div className="text-[10px] font-mono text-[#7A887E]">
                              {l.entityType}
                              {l.entityId ? ` · ${l.entityId}` : ''}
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
        )
      ) : null}

      {/* ---- TAB 4: AUTHENTICATION & SESSION ---- */}
      {tab === 'auth' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Panel className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold font-display text-[#141D17] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#1E5C3A]" />
                  Current Authenticated Session
                </h2>
                <p className="text-xs text-[#516056] mt-0.5">
                  Verified via Firebase Authentication (Google Sign-In).
                </p>
              </div>
              <StatusText
                label={user.emailVerified ? 'verified' : 'unverified'}
                tone={user.emailVerified ? 'good' : 'alert'}
              />
            </div>

            <dl className="divide-y divide-[#EEF2EE] text-xs">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#516056]">Display name</dt>
                <dd className="font-medium text-[#141D17]">{user.displayName || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#516056]">Account email</dt>
                <dd className="font-mono text-[#141D17]">{user.email || '—'}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#516056]">Sign-in provider</dt>
                <dd className="font-medium text-[#141D17]">
                  {user.providerData[0]?.providerId || 'google.com'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#516056]">Firebase UID</dt>
                <dd className="font-mono text-[11px] text-[#516056] break-all">{user.uid}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#516056]">Active workspace role</dt>
                <dd className="font-semibold text-[#1E5C3A]">{permissions.roleName}</dd>
              </div>
            </dl>

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg hover:bg-[#FEE4E2] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out of session
              </button>
            </div>
          </Panel>

          <Panel className="p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold font-display text-[#141D17] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1D5B79]" />
                Test Role Access (Live Preview)
              </h2>
              <p className="text-xs text-[#516056] mt-0.5 leading-relaxed">
                Temporarily switch your UI and mutation guard permissions to any configured role to verify page regulation, disabled Write/Edit/Delete actions, and blocked-access audit logging.
              </p>
            </div>

            <FieldLabel label="Active Preview Role">
              <select
                value={previewRoleId || ''}
                onChange={(e) => setPreviewRoleId(e.target.value || null)}
                className={inputCls}
              >
                <option value="">Owner / Admin (Default full access)</option>
                {sortedRoles
                  .filter((r) => r.code !== 'owner')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} — V:{r.allowedPages.length} W:{r.createPages.length} E:{r.editPages.length} D:{r.deletePages.length}
                    </option>
                  ))}
              </select>
            </FieldLabel>

            <div className="border border-[#E7ECE7] rounded-lg overflow-hidden">
              <table className="w-full text-[11px]">
                <thead className="bg-[#F6F8F6] text-[#516056]">
                  <tr>
                    <th className="text-left font-medium px-3 py-2">Module</th>
                    <th className="text-center font-medium px-2 py-2">View</th>
                    <th className="text-center font-medium px-2 py-2">Write</th>
                    <th className="text-center font-medium px-2 py-2">Edit</th>
                    <th className="text-center font-medium px-2 py-2">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE]">
                  {ALL_MODULE_IDS.map((m) => (
                    <tr key={m}>
                      <td className="px-3 py-1.5 font-medium text-[#141D17]">{MODULE_LABELS[m]}</td>
                      <td className="px-2 py-1.5 text-center">
                        {permissions.canView(m) ? (
                          <Check className="w-3.5 h-3.5 inline text-[#1E5C3A]" />
                        ) : (
                          <span className="text-[#9AA69D]">—</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {permissions.canCreate(m) ? (
                          <Check className="w-3.5 h-3.5 inline text-[#1E5C3A]" />
                        ) : (
                          <span className="text-[#9AA69D]">—</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {permissions.canEdit(m) ? (
                          <Check className="w-3.5 h-3.5 inline text-[#1D5B79]" />
                        ) : (
                          <span className="text-[#9AA69D]">—</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {permissions.canDelete(m) ? (
                          <Check className="w-3.5 h-3.5 inline text-[#B42318]" />
                        ) : (
                          <span className="text-[#9AA69D]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* ---- TAB 5: FARM PROFILE ---- */}
      {tab === 'profile' ? (
        <Panel className="p-6 max-w-2xl">
          <div className="mb-5">
            <h2 className="text-base font-semibold font-display text-[#141D17]">
              Workspace & Farm Profile
            </h2>
            <p className="text-xs text-[#516056] mt-0.5">
              Configure farm name, default currency, area measurement units, and private contact details.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Farm Name">
                <input
                  required
                  maxLength={120}
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  className={inputCls}
                />
              </FieldLabel>
              <FieldLabel label="Manager Name">
                <input
                  required
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className={inputCls}
                />
              </FieldLabel>
            </div>

            <FieldLabel label="Region / Location">
              <input
                maxLength={100}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="e.g. Willamette Valley, OR"
                className={inputCls}
              />
            </FieldLabel>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Area Unit">
                <select
                  value={areaUnit}
                  onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
                  className={inputCls}
                >
                  <option value="acres">Acres (ac)</option>
                  <option value="hectares">Hectares (ha)</option>
                </select>
              </FieldLabel>
              <FieldLabel label="Currency">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className={inputCls}
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="KES">KES (KSh)</option>
                </select>
              </FieldLabel>
            </div>

            <div className="pt-3 border-t border-[#E7ECE7] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FieldLabel label="Private Account Email">
                <input
                  disabled
                  value={data.contact?.email || user.email || ''}
                  className={`${inputCls} bg-[#F6F8F6] text-[#516056]`}
                />
              </FieldLabel>
              <FieldLabel label="Private Contact Phone">
                <input
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 503-555-0148"
                  className={inputCls}
                />
              </FieldLabel>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile || !permissions.canEdit('settings')}
                className={btnPrimaryCls}
              >
                {savingProfile ? 'Saving...' : 'Save Farm Settings'}
              </button>
            </div>
          </form>
        </Panel>
      ) : null}

      {/* ---- TAB 6: GUIDE & SECURITY ---- */}
      {tab === 'guide' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Panel className="p-5 space-y-2">
              <div className="text-xs font-mono text-[#1E5C3A]">01 · ROLES & MATRIX</div>
              <h3 className="text-sm font-semibold text-[#141D17]">Granular Page & CRUD Control</h3>
              <p className="text-xs text-[#516056] leading-relaxed">
                Every role defines exactly which of the 9 pages are visible, plus separate checkboxes for <strong>Write (Create)</strong>, <strong>Edit (Update)</strong>, and <strong>Delete</strong> per page, and global workflow switches (Approve, Export, Manage Users, Audit Log).
              </p>
            </Panel>
            <Panel className="p-5 space-y-2">
              <div className="text-xs font-mono text-[#1D5B79]">02 · ENFORCEMENT & PREVIEW</div>
              <h3 className="text-sm font-semibold text-[#141D17]">Live Guards & Lockout Safety</h3>
              <p className="text-xs text-[#516056] leading-relaxed">
                Navigation links hide or lock restricted pages automatically. Every mutation checks the active role before writing to Firestore. The built-in <strong>Owner / Admin</strong> role is protected from edits or deletion so you can never lock yourself out.
              </p>
            </Panel>
            <Panel className="p-5 space-y-2">
              <div className="text-xs font-mono text-[#B46912]">03 · IMMUTABLE AUDIT LOG</div>
              <h3 className="text-sm font-semibold text-[#141D17]">Tamper-Evident History</h3>
              <p className="text-xs text-[#516056] leading-relaxed">
                Every create, edit, delete, approval, payroll posting, stock sync, role update, export, and blocked access attempt is recorded to an append-only collection where updates and deletions are permanently blocked in database security rules.
              </p>
            </Panel>
          </div>

          <Panel className="p-5 flex items-start gap-3 bg-[#F9FBF9]">
            <ShieldAlert className="w-5 h-5 text-[#1E5C3A] shrink-0 mt-0.5" />
            <div className="text-xs text-[#3A473E] leading-relaxed space-y-1">
              <div className="font-semibold text-[#141D17]">Authentication & Multi-User Boundary</div>
              <p>
                This workspace enforces verified Google Sign-In via Firebase Authentication and isolates all farm records, member emails, roles, and audit logs to your authenticated tenant account (`email_verified == true` required for every write). Please review and adjust the generated database security rules before sharing access across external user accounts.
              </p>
            </div>
          </Panel>
        </div>
      ) : null}

      {/* ---- ROLE CREATE / EDIT MODAL ---- */}
      <Modal
        open={roleModalOpen}
        title={editingRole ? `Edit Role: ${editingRole.name}` : 'Create Access Role'}
        subtitle="Set visible pages and per-page Write, Edit, and Delete permissions."
        onClose={() => setRoleModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveRole} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Role Name">
              <input
                required
                maxLength={60}
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="e.g. Storekeeper"
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Description">
              <input
                maxLength={200}
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                placeholder="Responsibilities and access scope"
                className={inputCls}
              />
            </FieldLabel>
          </div>

          <div className="border border-white/70 rounded-2xl overflow-hidden bg-white/30 backdrop-blur-sm">
            <div className="px-4 py-2.5 bg-white/45 border-b border-black/[0.07] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141D17]">
                Page Access & CRUD Permission Matrix
              </span>
              <div className="flex items-center gap-3 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setColumnAll('view', true)}
                  className="text-[#1E5C3A] hover:underline cursor-pointer"
                >
                  All View
                </button>
                <button
                  type="button"
                  onClick={() => setColumnAll('create', true)}
                  className="text-[#1E5C3A] hover:underline cursor-pointer"
                >
                  All Write
                </button>
                <button
                  type="button"
                  onClick={() => setColumnAll('edit', true)}
                  className="text-[#1D5B79] hover:underline cursor-pointer"
                >
                  All Edit
                </button>
                <button
                  type="button"
                  onClick={() => setColumnAll('delete', false)}
                  className="text-[#B42318] hover:underline cursor-pointer"
                >
                  Clear Deletes
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-white/45 border-b border-black/[0.07] text-[#516056]">
                  <tr>
                    <th className="text-left font-medium px-4 py-2.5">Page / Module</th>
                    <th className="text-center font-medium px-3 py-2.5">View Page</th>
                    <th className="text-center font-medium px-3 py-2.5">Write (Create)</th>
                    <th className="text-center font-medium px-3 py-2.5">Edit (Update)</th>
                    <th className="text-center font-medium px-3 py-2.5">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE]">
                  {ALL_MODULE_IDS.map((modId) => (
                    <tr key={modId} className="hover:bg-[#F9FBF9]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#141D17]">{MODULE_LABELS[modId]}</div>
                        <div className="text-[11px] text-[#516056]">{MODULE_DESCRIPTIONS[modId]}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`View ${MODULE_LABELS[modId]}`}
                          checked={allowedPages.includes(modId)}
                          onChange={() => toggleMatrixCell('view', modId)}
                          className="w-4 h-4 accent-[#1E5C3A] cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Create in ${MODULE_LABELS[modId]}`}
                          checked={createPages.includes(modId)}
                          onChange={() => toggleMatrixCell('create', modId)}
                          className="w-4 h-4 accent-[#1E5C3A] cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Edit in ${MODULE_LABELS[modId]}`}
                          checked={editPages.includes(modId)}
                          onChange={() => toggleMatrixCell('edit', modId)}
                          className="w-4 h-4 accent-[#1D5B79] cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Delete in ${MODULE_LABELS[modId]}`}
                          checked={deletePages.includes(modId)}
                          onChange={() => toggleMatrixCell('delete', modId)}
                          className="w-4 h-4 accent-[#B42318] cursor-pointer"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {[
              {
                label: 'Approve leave, payroll & compliance',
                checked: canApprove,
                set: setCanApprove,
              },
              {
                label: 'Export CSV & printable reports',
                checked: canExport,
                set: setCanExport,
              },
              {
                label: 'Manage users, roles & settings',
                checked: canManageUsers,
                set: setCanManageUsers,
              },
              {
                label: 'View system audit log',
                checked: canViewAudit,
                set: setCanViewAudit,
              },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-center gap-2.5 p-3 border border-[#E7ECE7] rounded-lg cursor-pointer hover:bg-[#F9FBF9]"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="w-4 h-4 accent-[#1E5C3A]"
                />
                <span className="text-xs font-medium text-[#141D17]">{item.label}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E7ECE7]">
            <button type="button" onClick={() => setRoleModalOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={savingRole} className={btnPrimaryCls}>
              {savingRole ? 'Saving...' : editingRole ? 'Save role permissions' : 'Create role'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ---- MEMBER CREATE / EDIT MODAL ---- */}
      <Modal
        open={memberModalOpen}
        title={editingMember ? `Edit User: ${editingMember.displayName}` : 'Add Team Member'}
        subtitle="Assign a workspace role and department access status."
        onClose={() => setMemberModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveMember} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Full Name">
              <input
                required
                maxLength={100}
                value={memName}
                onChange={(e) => setMemName(e.target.value)}
                placeholder="e.g. Samuel Osei"
                className={inputCls}
              />
            </FieldLabel>
            <FieldLabel label="Google Account Email">
              <input
                required
                type="email"
                maxLength={160}
                value={memEmail}
                onChange={(e) => setMemEmail(e.target.value)}
                placeholder="name@farm.com"
                className={inputCls}
              />
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Assigned Role">
              <select
                required
                value={memRoleId}
                onChange={(e) => setMemRoleId(e.target.value)}
                className={inputCls}
              >
                {sortedRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </FieldLabel>
            <FieldLabel label="Department">
              <select
                value={memDept}
                onChange={(e) => setMemDept(e.target.value as MemberDepartment)}
                className={inputCls}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d === 'all' ? 'All departments' : d.charAt(0).toUpperCase() + d.slice(1)}
                  </option>
                ))}
              </select>
            </FieldLabel>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Account Status">
              <select
                value={memStatus}
                onChange={(e) => setMemStatus(e.target.value as MemberStatus)}
                className={inputCls}
              >
                <option value="active">Active</option>
                <option value="invited">Invited (pending sign-in)</option>
                <option value="suspended">Suspended (blocked)</option>
              </select>
            </FieldLabel>
            <FieldLabel label="Firebase Auth UID (optional)">
              <input
                maxLength={128}
                value={memUid}
                onChange={(e) => setMemUid(e.target.value)}
                placeholder="Auto-linked on sign-in"
                className={`${inputCls} font-mono text-xs`}
              />
            </FieldLabel>
          </div>

          <FieldLabel label="Access Notes">
            <input
              maxLength={240}
              value={memNotes}
              onChange={(e) => setMemNotes(e.target.value)}
              placeholder="Seasonal scope, shift permissions, or approval note"
              className={inputCls}
            />
          </FieldLabel>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E7ECE7]">
            <button type="button" onClick={() => setMemberModalOpen(false)} className={btnSecondaryCls}>
              Cancel
            </button>
            <button type="submit" disabled={savingMember} className={btnPrimaryCls}>
              {savingMember ? 'Saving...' : editingMember ? 'Update user access' : 'Add member'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
