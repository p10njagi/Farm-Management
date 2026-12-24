import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { Modal, btnPrimaryCls, btnSecondaryCls } from './ui/Primitives';
import type { TraceabilityLot } from '../types/farm';

export function QrCodeModal({
  lot,
  farmName,
  onClose,
}: {
  lot: TraceabilityLot | null;
  farmName: string;
  onClose: () => void;
}) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    if (!lot) {
      setDataUrl('');
      return;
    }
    const payload = JSON.stringify({
      lot: lot.lotCode,
      farm: farmName,
      crop: lot.crop,
      originField: lot.fieldName,
      harvestDate: lot.harvestDate,
      weightKg: lot.weightKg,
      grade: lot.grade,
      treatments: lot.treatmentSummary,
      status: lot.status,
    });
    void QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: '#141D17', light: '#FFFFFF' },
    }).then(setDataUrl);
  }, [lot, farmName]);

  const handleDownload = () => {
    if (!dataUrl || !lot) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${lot.lotCode}-qr.png`;
    link.click();
  };

  return (
    <Modal
      open={Boolean(lot)}
      title={lot ? `Traceability Label · ${lot.lotCode}` : 'Traceability Label'}
      subtitle="Scan to inspect field origin, harvest weight, grade, and cleared treatments."
      onClose={onClose}
      maxWidth="max-w-md"
    >
      {lot ? (
        <div className="space-y-5">
          <div className="glass-subtle flex flex-col items-center justify-center p-6 rounded-2xl">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`QR code for lot ${lot.lotCode}`}
                className="w-48 h-48 rounded-md border border-[#E7ECE7] bg-white p-2"
              />
            ) : (
              <div className="w-48 h-48 bg-[#EEF2EE] rounded-md animate-pulse" />
            )}
            <div className="mt-3 font-mono text-sm font-semibold text-[#141D17]">
              {lot.lotCode}
            </div>
            <div className="text-xs text-[#516056]">
              {farmName} · {lot.fieldName}
            </div>
          </div>

          <dl className="divide-y divide-[#E7ECE7] text-xs">
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-[#516056]">Produce</dt>
              <dd className="font-medium text-[#141D17]">{lot.crop}</dd>
            </div>
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-[#516056]">Harvest Date</dt>
              <dd className="font-mono tabular-nums text-[#141D17]">{lot.harvestDate}</dd>
            </div>
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-[#516056]">Weight & Grade</dt>
              <dd className="font-mono tabular-nums text-[#141D17]">
                {lot.weightKg.toLocaleString()} kg · {lot.grade}
              </dd>
            </div>
            <div className="py-2 flex justify-between gap-4">
              <dt className="text-[#516056]">Buyer</dt>
              <dd className="text-[#141D17]">{lot.buyer || '—'}</dd>
            </div>
            <div className="py-2">
              <dt className="text-[#516056] mb-1">Treatment / Compliance Log</dt>
              <dd className="text-[#141D17] leading-relaxed">
                {lot.treatmentSummary || 'No chemical treatments recorded.'}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className={btnSecondaryCls}
            >
              <Printer className="w-3.5 h-3.5" />
              Print label
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!dataUrl}
              className={btnPrimaryCls}
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
