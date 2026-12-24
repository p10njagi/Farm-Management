import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  ClipboardList,
  Eye,
  LayoutDashboard,
  Lock,
  LogOut,
  Map,
  Menu,
  Package,
  Radio,
  Receipt,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import { useFarmData } from './hooks/useFarmData';
import { AccessProvider } from './context/AccessContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { TableSkeleton, btnPrimaryCls, btnSecondaryCls } from './components/ui/Primitives';
import { OverviewModule } from './components/modules/OverviewModule';
import { CropsModule } from './components/modules/CropsModule';
import { LivestockModule } from './components/modules/LivestockModule';
import { InventoryModule } from './components/modules/InventoryModule';
import { FinancialsModule } from './components/modules/FinancialsModule';
import { LaborModule } from './components/modules/LaborModule';
import { ComplianceModule } from './components/modules/ComplianceModule';
import { AgTechModule } from './components/modules/AgTechModule';
import { SettingsModule } from './components/modules/SettingsModule';
import type { ModuleId } from './types/farm';

const NAV_ITEMS: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'crops', label: 'Crops & Fields', icon: Map },
  { id: 'livestock', label: 'Livestock', icon: Sprout },
  { id: 'inventory', label: 'Inventory & Fleet', icon: Package },
  { id: 'financials', label: 'Financials', icon: Receipt },
  { id: 'labor', label: 'Labor & Tasks', icon: ClipboardList },
  { id: 'compliance', label: 'Traceability', icon: ShieldCheck },
  { id: 'agtech', label: 'IoT & Sensors', icon: Radio },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MODULE_META: Record<ModuleId, { title: string; subtitle: string }> = {
  overview: {
    title: 'Operations Overview',
    subtitle: 'Farm acreage, livestock health, net margin, alerts, and open work orders.',
  },
  crops: {
    title: 'Crop & Field Management',
    subtitle: 'GIS plot mapping, field operations & stock sync, soil lab fertility, scouting/IPM, harvests, rotation analytics, and SOP guide.',
  },
  livestock: {
    title: 'Livestock Management',
    subtitle: 'RFID animal records, daily dairy rations & operations, vet care, breeding, and reports.',
  },
  inventory: {
    title: 'Resource & Inventory',
    subtitle: 'Consumable input stock, automated movement ledger, fleet maintenance, and cold chain.',
  },
  financials: {
    title: 'Financials & Accounting',
    subtitle: 'Commercial ledger, cross-module inputs & outputs, P&L statements, AR/AP aging, budgets, and CoP.',
  },
  labor: {
    title: 'Labor & Task Scheduling',
    subtitle: 'Crew HR directory, work orders, time & piece-rate logs, leave management, payroll runs, and payslips.',
  },
  compliance: {
    title: 'Traceability & Compliance',
    subtitle: 'Field-to-retail QR produce lots and GlobalG.A.P., Organic, and ESG audit checklists.',
  },
  agtech: {
    title: 'IoT Sensors & Telematics',
    subtitle: 'Soil moisture probes, weather stations, storage sensors, and tractor ISOBUS metrics.',
  },
  settings: {
    title: 'Settings, Access & Audit Log',
    subtitle: 'User roles, Write/Edit/Delete permissions, page access regulation, authentication, and immutable system audit trail.',
  },
};

function FarmWorkspace({ user }: { user: User }) {
  const [activeMod, setActiveMod] = useState<ModuleId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewRoleId, setPreviewRoleId] = useState<string | null>(null);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarFocused, setSidebarFocused] = useState(false);
  const sidebarExpanded = sidebarHovered || sidebarFocused;

  useEffect(() => {
    const collapseAll = () => {
      setSidebarHovered(false);
      setSidebarFocused(false);
    };
    window.addEventListener('blur', collapseAll);
    document.documentElement.addEventListener('mouseleave', collapseAll);
    return () => {
      window.removeEventListener('blur', collapseAll);
      document.documentElement.removeEventListener('mouseleave', collapseAll);
    };
  }, []);

  const {
    data,
    loading,
    seeding,
    toast,
    setToast,
    effectivePermissions,
    reload,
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
  } = useFarmData(true, user.uid, user.email, user.displayName, previewRoleId);

  const farmName = data.profile?.farmName || 'My Farm';
  const meta = MODULE_META[activeMod];
  const canViewActive = effectivePermissions.canView(activeMod);
  const canCreateActive = effectivePermissions.canCreate(activeMod);
  const canEditActive = effectivePermissions.canEdit(activeMod);
  const canDeleteActive = effectivePermissions.canDelete(activeMod);
  const hasLimitedCrud =
    canViewActive && (!canCreateActive || !canEditActive || !canDeleteActive);

  const handleSelectNav = (id: ModuleId) => {
    if (!effectivePermissions.canView(id)) {
      void logAuditEvent({
        action: 'access_denied',
        module: id,
        entityType: 'Page Access',
        summary: `Blocked page navigation to "${MODULE_META[id].title}" for role ${effectivePermissions.roleName}.`,
        severity: 'warning',
      });
    }
    setActiveMod(id);
    setMobileNavOpen(false);
  };

  return (
    <AccessProvider
      value={{
        permissions: effectivePermissions,
        activeModule: activeMod,
        previewRoleId,
        setPreviewRoleId,
      }}
    >
      <div className="min-h-screen text-[#141D17] flex relative">
        <div className="glass-backdrop" aria-hidden="true">
          <span className="glass-orb glass-orb-1" />
          <span className="glass-orb glass-orb-2" />
          <span className="glass-orb glass-orb-3" />
          <span className="glass-orb glass-orb-4" />
        </div>

        {/* Desktop Sidebar Spacer (keeps workspace steady with zero reflow on hover) */}
        <div className="hidden lg:block w-[72px] shrink-0 no-print" aria-hidden="true" />

        {/* Desktop Hover-Expandable Icon Rail */}
        <aside
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
              setSidebarHovered(true);
            }
          }}
          onPointerLeave={() => {
            setSidebarHovered(false);
            setSidebarFocused(false);
          }}
          onMouseLeave={() => {
            setSidebarHovered(false);
            setSidebarFocused(false);
          }}
          onFocus={(e) => {
            try {
              if ((e.target as HTMLElement)?.matches?.(':focus-visible')) {
                setSidebarFocused(true);
              }
            } catch {
              // Ignore unsupported pseudo-selector
            }
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setSidebarFocused(false);
            }
          }}
          className={`no-print hidden lg:flex lg:flex-col fixed top-0 left-0 h-screen z-40 glass-chrome border-r border-white/70 overflow-x-hidden transition-[width,box-shadow] duration-200 ease-out ${
            sidebarExpanded
              ? 'w-[248px] shadow-[0_14px_42px_-8px_rgba(14,34,23,0.18)]'
              : 'w-[72px]'
          }`}
        >
          <div className="h-16 px-4 flex items-center border-b border-black/[0.06] shrink-0">
            <button
              type="button"
              onClick={(e) => {
                handleSelectNav('overview');
                e.currentTarget.blur();
                setSidebarFocused(false);
              }}
              aria-label="Fieldledger Overview"
              title={!sidebarExpanded ? 'Fieldledger' : undefined}
              className="flex items-center min-w-0 cursor-pointer"
            >
              <span className="w-10 h-10 shrink-0 rounded-xl glass-btn-primary text-white font-display font-bold text-base flex items-center justify-center">
                F
              </span>
              <span
                className={`font-display font-bold text-lg tracking-tight text-[#141D17] whitespace-nowrap overflow-hidden transition-all duration-200 ${
                  sidebarExpanded ? 'opacity-100 max-w-[160px] ml-3' : 'opacity-0 max-w-0 ml-0'
                }`}
              >
                Fieldledger
              </span>
            </button>
          </div>

          <nav
            className="flex-1 px-3 py-4 space-y-1 overflow-y-auto overflow-x-hidden"
            aria-label="Farm modules"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeMod === item.id;
              const allowed = effectivePermissions.canView(item.id);
              if (!allowed && !previewRoleId) return null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    handleSelectNav(item.id);
                    e.currentTarget.blur();
                    setSidebarFocused(false);
                  }}
                  aria-label={item.label}
                  title={!sidebarExpanded ? item.label : undefined}
                  className={`relative w-full h-11 flex items-center justify-between px-[14px] text-sm font-medium rounded-xl transition-all whitespace-nowrap cursor-pointer border ${
                    active
                      ? 'glass-nav-active text-[#1E5C3A]'
                      : allowed
                        ? 'border-transparent text-[#46574C] hover:bg-white/45 hover:border-white/60 hover:text-[#141D17]'
                        : 'border-transparent text-[#8B9990] hover:bg-white/30'
                  }`}
                >
                  <span className="flex items-center min-w-0">
                    <span className="relative shrink-0">
                      <Icon className="w-[18px] h-[18px]" />
                      {!allowed && !sidebarExpanded ? (
                        <span
                          className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#B46912]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span
                      className={`truncate transition-all duration-200 ${
                        sidebarExpanded ? 'opacity-100 max-w-[155px] ml-3' : 'opacity-0 max-w-0 ml-0'
                      }`}
                    >
                      {item.label}
                    </span>
                  </span>
                  {!allowed && sidebarExpanded ? (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#B46912]" />
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-black/[0.06] space-y-1 shrink-0">
            <div
              className="h-11 px-[10px] flex items-center overflow-hidden"
              title={!sidebarExpanded ? `${farmName} · ${effectivePermissions.roleName}` : undefined}
            >
              <div className="w-7 h-7 shrink-0 rounded-full bg-[#1E5C3A]/15 border border-[#1E5C3A]/20 text-[#1E5C3A] text-xs font-bold flex items-center justify-center uppercase">
                {(farmName || 'F').charAt(0)}
              </div>
              <div
                className={`min-w-0 overflow-hidden transition-all duration-200 ${
                  sidebarExpanded ? 'opacity-100 max-w-[165px] ml-2.5' : 'opacity-0 max-w-0 ml-0'
                }`}
              >
                <div className="text-xs font-semibold text-[#141D17] truncate">
                  {farmName}
                </div>
                <div className="text-[11px] text-[#46574C] truncate">
                  {data.profile?.displayName || user.displayName || 'Manager'} · {effectivePermissions.roleName}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setSidebarFocused(false);
                void signOut(auth);
              }}
              aria-label="Sign out"
              title={!sidebarExpanded ? 'Sign out' : undefined}
              className="w-full h-10 flex items-center px-[15px] text-xs font-medium text-[#46574C] hover:text-[#B42318] hover:bg-[#FEE4E2]/55 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-[16px] h-[16px] shrink-0" />
              <span
                className={`overflow-hidden transition-all duration-200 ${
                  sidebarExpanded ? 'opacity-100 max-w-[120px] ml-3' : 'opacity-0 max-w-0 ml-0'
                }`}
              >
                Sign out
              </span>
            </button>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileNavOpen ? (
          <div
            className="fixed inset-0 z-50 lg:hidden flex"
            onClick={() => setMobileNavOpen(false)}
          >
            <div className="fixed inset-0 glass-scrim" />
            <aside
              className="relative w-64 max-w-[82vw] glass-modal h-full border-r border-white/75 flex flex-col z-10 rounded-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-14 px-5 flex items-center justify-between border-b border-black/[0.06]">
                <span className="font-display font-bold text-lg text-[#141D17]">
                  Fieldledger
                </span>
                <button
                  type="button"
                  aria-label="Close navigation"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 text-[#46574C] hover:bg-white/55 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeMod === item.id;
                  const allowed = effectivePermissions.canView(item.id);
                  if (!allowed && !previewRoleId) return null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-xl whitespace-nowrap cursor-pointer border ${
                        active
                          ? 'glass-nav-active text-[#1E5C3A]'
                          : allowed
                            ? 'border-transparent text-[#46574C] hover:bg-white/45'
                            : 'border-transparent text-[#8B9990]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {!allowed ? <Lock className="w-3.5 h-3.5 shrink-0 text-[#B46912]" /> : null}
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-[#E7ECE7] space-y-1">
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#516056] rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </aside>
          </div>
        ) : null}

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col relative z-10">
          <header className="h-16 glass-chrome border-b border-white/70 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-1 text-[#46574C] hover:text-[#141D17] rounded-lg hover:bg-white/55 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="text-sm text-[#46574C] truncate">
                <span className="hidden sm:inline">{farmName}</span>
                <span className="hidden sm:inline mx-2 text-[#8B9990]">/</span>
                <span className="font-semibold text-[#141D17]">{meta.title}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {previewRoleId ? (
                <button
                  type="button"
                  onClick={() => setPreviewRoleId(null)}
                  className="glass-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#93540B] border-[#FEDF89]/80 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Exit {effectivePermissions.roleName} preview</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void reload()}
                disabled={loading}
                aria-label="Refresh farm data"
                className="glass-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#46574C] hover:text-[#141D17] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold font-display tracking-tight text-[#141D17]">
                  {meta.title}
                </h1>
                <p className="text-sm text-[#46574C] mt-0.5">{meta.subtitle}</p>
              </div>
              {hasLimitedCrud && activeMod !== 'settings' ? (
                <div className="glass-card flex flex-wrap items-center gap-3 px-3.5 py-1.5 rounded-xl text-[11px] font-medium">
                  <span className="text-[#46574C]">{effectivePermissions.roleName}:</span>
                  <span className="text-[#1E5C3A]">View ✓</span>
                  <span className={canCreateActive ? 'text-[#1E5C3A]' : 'text-[#B42318]'}>
                    Write {canCreateActive ? '✓' : '✕'}
                  </span>
                  <span className={canEditActive ? 'text-[#1D5B79]' : 'text-[#B42318]'}>
                    Edit {canEditActive ? '✓' : '✕'}
                  </span>
                  <span className={canDeleteActive ? 'text-[#1E5C3A]' : 'text-[#B42318]'}>
                    Delete {canDeleteActive ? '✓' : '✕'}
                  </span>
                </div>
              ) : null}
            </div>

            {loading ? (
              <div className="space-y-4">
                <TableSkeleton />
                <TableSkeleton />
              </div>
            ) : !canViewActive ? (
              <div className="glass-panel rounded-2xl p-10 text-center max-w-xl mx-auto space-y-4">
                <div className="w-11 h-11 mx-auto rounded-full bg-[#FEF3F2] flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5 text-[#B42318]" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold font-display text-[#141D17]">
                    Access Restricted
                  </h2>
                  <p className="text-sm text-[#516056] mt-1">
                    Your active role (<strong>{effectivePermissions.roleName}</strong>) does not
                    have permission to view <strong>{meta.title}</strong>. This attempt has been
                    recorded in the System Audit Log.
                  </p>
                </div>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectNav('overview')}
                    className={btnSecondaryCls}
                  >
                    Back to Overview
                  </button>
                  {previewRoleId ? (
                    <button
                      type="button"
                      onClick={() => setPreviewRoleId(null)}
                      className={btnPrimaryCls}
                    >
                      Exit Role Preview
                    </button>
                  ) : null}
                </div>
              </div>
            ) : activeMod === 'overview' ? (
              <OverviewModule
                data={data}
                onNavigate={handleSelectNav}
                onLoadSample={loadSampleFarm}
                seeding={seeding}
              />
            ) : activeMod === 'crops' ? (
              <CropsModule
                data={data}
                seeding={seeding}
                onLoadSampleCrops={loadSampleCrops}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
                createWithInventorySync={createWithInventorySync as never}
                updateWithInventorySync={updateWithInventorySync as never}
                deleteWithInventoryReversal={deleteWithInventoryReversal as never}
              />
            ) : activeMod === 'livestock' ? (
              <LivestockModule
                data={data}
                seeding={seeding}
                onLoadSampleLivestock={loadSampleLivestock}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
                createWithInventorySync={createWithInventorySync as never}
                updateWithInventorySync={updateWithInventorySync as never}
                deleteWithInventoryReversal={deleteWithInventoryReversal as never}
                recordAnimalSale={recordAnimalSale}
                postAnimalSaleToLedger={postAnimalSaleToLedger}
              />
            ) : activeMod === 'inventory' ? (
              <InventoryModule
                data={data}
                seeding={seeding}
                onLoadSampleResources={loadSampleResources}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
                adjustInventoryManual={adjustInventoryManual}
                createInventoryItemWithLedger={createInventoryItemWithLedger}
                updateInventoryItemWithLedger={updateInventoryItemWithLedger}
                logMachineryRun={logMachineryRun}
              />
            ) : activeMod === 'financials' ? (
              <FinancialsModule
                data={data}
                seeding={seeding}
                onLoadSampleFinancials={loadSampleFinancials}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
              />
            ) : activeMod === 'labor' ? (
              <LaborModule
                data={data}
                seeding={seeding}
                onLoadSampleLabor={loadSampleLabor}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
                postPayrollToLedger={postPayrollToLedger}
              />
            ) : activeMod === 'compliance' ? (
              <ComplianceModule
                data={data}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
              />
            ) : activeMod === 'agtech' ? (
              <AgTechModule
                data={data}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
              />
            ) : (
              <SettingsModule
                data={data}
                user={user}
                seeding={seeding}
                onSaveProfile={saveProfile}
                onLoadSampleRbac={loadSampleRbac}
                createItem={createItem as never}
                updateItem={updateItem as never}
                deleteItem={deleteItem as never}
                logAuditEvent={logAuditEvent}
              />
            )}
          </main>
        </div>

        {/* Action Toast */}
        {toast ? (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl backdrop-blur-xl border flex items-center gap-3 ${
              toast.tone === 'error'
                ? 'bg-[#FEF3F2]/85 border-[#FECDCA] text-[#B42318]'
                : toast.tone === 'warning'
                  ? 'bg-[#FFFBEB]/85 border-[#FEDF89] text-[#B46912]'
                  : 'bg-[#141D17]/88 border-white/15 text-white'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}
      </div>
    </AccessProvider>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center relative">
        <div className="glass-backdrop" aria-hidden="true">
          <span className="glass-orb glass-orb-1" />
          <span className="glass-orb glass-orb-2" />
          <span className="glass-orb glass-orb-3" />
          <span className="glass-orb glass-orb-4" />
        </div>
        <div className="glass-card px-6 py-4 rounded-2xl text-sm font-medium text-[#46574C] relative z-10">
          Loading Fieldledger...
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      {user ? <FarmWorkspace user={user} /> : <AuthGate />}
    </ErrorBoundary>
  );
}
