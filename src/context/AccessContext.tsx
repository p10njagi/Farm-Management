import React, { createContext, useContext } from 'react';
import { buildFullPermissions, type EffectivePermissions } from '../lib/rbac';
import type { ModuleId } from '../types/farm';

export interface AccessContextValue {
  permissions: EffectivePermissions;
  activeModule: ModuleId;
  previewRoleId: string | null;
  setPreviewRoleId: (roleId: string | null) => void;
}

const DEFAULT_VALUE: AccessContextValue = {
  permissions: buildFullPermissions('Owner / Admin'),
  activeModule: 'overview',
  previewRoleId: null,
  setPreviewRoleId: () => undefined,
};

const AccessContext = createContext<AccessContextValue>(DEFAULT_VALUE);

export function AccessProvider({
  value,
  children,
}: {
  value: AccessContextValue;
  children: React.ReactNode;
}) {
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess(): AccessContextValue {
  return useContext(AccessContext);
}
