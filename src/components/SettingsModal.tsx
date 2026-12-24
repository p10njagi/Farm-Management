import React, { useEffect, useState } from 'react';
import {
  FieldLabel,
  Modal,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from './ui/Primitives';
import type { AreaUnit, CurrencyCode, UserContact, UserProfile } from '../types/farm';

export function SettingsModal({
  open,
  onClose,
  profile,
  contact,
  fallbackName,
  fallbackEmail,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  contact: UserContact | null;
  fallbackName: string;
  fallbackEmail: string;
  onSave: (
    p: Pick<UserProfile, 'displayName' | 'farmName' | 'region' | 'areaUnit' | 'currency'>,
    phone: string
  ) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile?.displayName || fallbackName);
  const [farmName, setFarmName] = useState(profile?.farmName || 'My Farm');
  const [region, setRegion] = useState(profile?.region || '');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>(profile?.areaUnit || 'acres');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'USD');
  const [phone, setPhone] = useState(contact?.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.displayName || fallbackName);
    setFarmName(profile?.farmName || 'My Farm');
    setRegion(profile?.region || '');
    setAreaUnit(profile?.areaUnit || 'acres');
    setCurrency(profile?.currency || 'USD');
    setPhone(contact?.phone || '');
  }, [open, profile, contact, fallbackName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        {
          displayName: displayName.trim().slice(0, 100) || 'Farm Manager',
          farmName: farmName.trim().slice(0, 120) || 'My Farm',
          region: region.trim().slice(0, 100),
          areaUnit,
          currency,
        },
        phone
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Farm Settings"
      subtitle="Update workspace units, farm name, and private contact details."
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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

        <div className="pt-2 border-t border-[#E7ECE7] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FieldLabel label="Private Account Email">
            <input
              disabled
              value={contact?.email || fallbackEmail}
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

        <div className="flex justify-end gap-2 pt-3">
          <button type="button" onClick={onClose} className={btnSecondaryCls}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={btnPrimaryCls}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
