import React, { useEffect } from 'react';
import { X, Trash2 } from 'lucide-react';
import { useAccess } from '../../context/AccessContext';

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`glass-panel rounded-2xl ${className}`}>
      {children}
    </div>
  );
}

export function MetricBlock({
  label,
  value,
  sublabel,
  tone = 'default',
}: {
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'default' | 'good' | 'warning' | 'alert';
}) {
  const valueTone =
    tone === 'good'
      ? 'text-[#1E5C3A]'
      : tone === 'warning'
        ? 'text-[#B46912]'
        : tone === 'alert'
          ? 'text-[#B42318]'
          : 'text-[#141D17]';

  return (
    <div className="glass-card rounded-2xl px-5 py-4 flex flex-col justify-between min-w-0">
      <div className="text-xs font-medium text-[#46574C] truncate">{label}</div>
      <div
        className={`mt-2 text-2xl font-semibold font-mono tabular-nums tracking-tight truncate ${valueTone}`}
      >
        {value}
      </div>
      {sublabel ? (
        <div className="mt-1.5 text-xs text-[#46574C] truncate">{sublabel}</div>
      ) : null}
    </div>
  );
}

export function StatusText({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'good' | 'warning' | 'alert' | 'neutral' | 'water';
}) {
  const cls =
    tone === 'good'
      ? 'text-[#1E5C3A]'
      : tone === 'warning'
        ? 'text-[#B46912]'
        : tone === 'alert'
          ? 'text-[#B42318]'
          : tone === 'water'
            ? 'text-[#1D5B79]'
            : 'text-[#46574C]';
  return (
    <span className={`text-xs font-medium whitespace-nowrap capitalize ${cls}`}>
      {label.replace(/_/g, ' ')}
    </span>
  );
}

export function SubTabBar<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="glass-track inline-flex items-center gap-1.5 p-1.5 rounded-xl overflow-x-auto max-w-full"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center px-3.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isActive
                ? 'glass-active-pill font-semibold text-[#143F27]'
                : 'glass-tab-idle font-medium'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={`ml-1.5 px-1.5 py-0.5 rounded-md font-mono text-[10px] leading-none tabular-nums ${
                  isActive
                    ? 'bg-[#1E5C3A]/14 text-[#143F27] font-semibold'
                    : 'bg-black/[0.06] text-[#46574C]'
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="glass-empty py-12 px-6 text-center rounded-2xl">
      <h3 className="text-base font-semibold font-display text-[#141D17]">
        {title}
      </h3>
      <p className="mt-1.5 text-sm text-[#46574C] max-w-md mx-auto">
        {description}
      </p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="glass-btn-primary mt-5 inline-flex items-center px-4 py-2 text-xs font-medium text-white rounded-lg transition-all cursor-pointer"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="glass-scrim fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`glass-modal w-full ${maxWidth} rounded-2xl max-h-[90vh] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-black/[0.07]">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold font-display text-[#141D17] truncate">
              {title}
            </h2>
            {subtitle ? (
              <p className="text-xs text-[#46574C] mt-0.5">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#46574C] hover:text-[#141D17] rounded-lg hover:bg-white/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function FieldLabel({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[#2F3F35]">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  'glass-input w-full px-3 py-2 text-sm rounded-lg text-[#141D17] placeholder:text-[#6C7C72] focus:outline-none focus:ring-2 focus:ring-[#1E5C3A]/20 focus:border-[#1E5C3A] transition-all';

export const btnPrimaryCls =
  'glass-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const btnSecondaryCls =
  'glass-btn-secondary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#141D17] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

export function DeleteButton({
  onClick,
  label = 'Delete record',
  disabled = false,
}: {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
}) {
  const { permissions, activeModule } = useAccess();
  const blocked = disabled || !permissions.canDelete(activeModule);
  const titleText = blocked
    ? `Delete disabled for role "${permissions.roleName}"`
    : label;

  return (
    <button
      type="button"
      onClick={blocked ? undefined : onClick}
      disabled={blocked}
      aria-label={titleText}
      title={titleText}
      className={`p-1.5 rounded-md transition-colors ${
        blocked
          ? 'text-[#B5BFB7] cursor-not-allowed opacity-60'
          : 'text-[#5B6B61] hover:text-[#B42318] hover:bg-[#FEE4E2]/65 cursor-pointer'
      }`}
    >
      <Trash2 className="w-3.5 h-3.5" />
    </button>
  );
}

export function TableSkeleton() {
  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3 animate-pulse">
      <div className="h-4 w-40 glass-skeleton-bar rounded-md" />
      <div className="h-9 w-full glass-skeleton-bar rounded-lg" />
      <div className="h-9 w-full glass-skeleton-bar rounded-lg" />
      <div className="h-9 w-full glass-skeleton-bar rounded-lg" />
    </div>
  );
}
