import React, { useState } from 'react';
import {
  Battery,
  CloudSun,
  Gauge,
  Plus,
  Thermometer,
  WifiOff,
  Droplets,
  Cylinder,
} from 'lucide-react';
import {
  DeleteButton,
  EmptyState,
  FieldLabel,
  Modal,
  Panel,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
} from '../ui/Primitives';
import {
  clampNum,
  clampStr,
  makeId,
  type FarmDataBundle,
  type HealthStatus,
  type SensorNode,
  type SensorType,
} from '../../types/farm';

interface Props {
  data: FarmDataBundle;
  createItem: (col: 'sensors', id: string, payload: never) => Promise<boolean | undefined>;
  updateItem: (col: 'sensors', id: string, patch: never) => Promise<boolean | undefined>;
  deleteItem: (col: 'sensors', id: string) => Promise<boolean | undefined>;
}

function sensorIcon(type: SensorType) {
  switch (type) {
    case 'soil_moisture':
      return <Droplets className="w-4 h-4 text-[#1D5B79]" />;
    case 'weather':
      return <CloudSun className="w-4 h-4 text-[#B46912]" />;
    case 'cold_temp':
      return <Thermometer className="w-4 h-4 text-[#1D5B79]" />;
    case 'silo_level':
      return <Cylinder className="w-4 h-4 text-[#516056]" />;
    default:
      return <Gauge className="w-4 h-4 text-[#1E5C3A]" />;
  }
}

export function AgTechModule({ data, createItem, updateItem, deleteItem }: Props) {
  const [addOpen, setAddOpen] = useState(false);
  const [readingNode, setReadingNode] = useState<SensorNode | null>(null);
  const [newVal, setNewVal] = useState('');

  const [name, setName] = useState('');
  const [type, setType] = useState<SensorType>('soil_moisture');
  const [location, setLocation] = useState('');
  const [metricLabel, setMetricLabel] = useState('Moisture');
  const [value, setValue] = useState('50');
  const [unit, setUnit] = useState('%');
  const [low, setLow] = useState('35');
  const [high, setHigh] = useState('75');

  const computeStatus = (val: number, tLow: number, tHigh: number): HealthStatus => {
    if (val < tLow - 5 || val > tHigh + 5) return 'alert';
    if (val < tLow || val > tHigh) return 'warning';
    return 'nominal';
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numVal = clampNum(Number(value), -100, 1000000);
    const tLow = clampNum(Number(low), -100, 1000000);
    const tHigh = clampNum(Number(high), -100, 1000000);
    await createItem(
      'sensors',
      makeId('sns'),
      {
        name: clampStr(name, 80),
        type,
        location: clampStr(location, 80),
        metricLabel: clampStr(metricLabel, 40),
        value: numVal,
        unit: clampStr(unit, 24),
        thresholdLow: tLow,
        thresholdHigh: tHigh,
        batteryPct: 100,
        lastReadingAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        status: computeStatus(numVal, tLow, tHigh),
      } as never
    );
    setAddOpen(false);
    setName('');
  };

  const handleUpdateReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readingNode) return;
    const numVal = clampNum(Number(newVal), -100, 1000000);
    await updateItem(
      'sensors',
      readingNode.id,
      {
        value: numVal,
        lastReadingAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        status: computeStatus(numVal, readingNode.thresholdLow, readingNode.thresholdHigh),
      } as never
    );
    setReadingNode(null);
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold font-display text-[#141D17]">
            Connected Field Sensors & Telematics
          </h3>
          <p className="text-xs text-[#516056]">
            Log and monitor soil moisture probes, weather stations, cold-room
            thermometers, silo sensors, and tractor ISOBUS fuel rates.
          </p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>
          <Plus className="w-3.5 h-3.5" />
          Add sensor node
        </button>
      </div>

      {/* Offline Field Persistence Note */}
      <Panel className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#F1F5F1]">
        <div className="flex items-center gap-3">
          <WifiOff className="w-4 h-4 text-[#1E5C3A] shrink-0" />
          <div className="text-xs text-[#141D17]">
            <strong>Offline field storage enabled.</strong> Changes recorded
            while out of cellular coverage cache locally in your browser and
            sync automatically when connectivity returns.
          </div>
        </div>
      </Panel>

      {data.sensors.length === 0 ? (
        <EmptyState
          title="No IoT sensors registered"
          description="Register soil moisture probes, automated weather stations, silo sensors, or ISOBUS machinery units to monitor thresholds."
          actionLabel="Add sensor node"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.sensors.map((sn) => {
            const pct =
              sn.thresholdHigh > sn.thresholdLow
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      ((sn.value - sn.thresholdLow) / (sn.thresholdHigh - sn.thresholdLow)) * 100
                    )
                  )
                : 50;
            return (
              <Panel key={sn.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      {sensorIcon(sn.type)}
                      <h4 className="text-sm font-semibold text-[#141D17] truncate">
                        {sn.name}
                      </h4>
                    </div>
                    <StatusText
                      label={sn.status}
                      tone={
                        sn.status === 'alert'
                          ? 'alert'
                          : sn.status === 'warning'
                            ? 'warning'
                            : 'good'
                      }
                    />
                  </div>
                  <div className="text-xs text-[#516056] mt-1">{sn.location}</div>

                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold font-mono tabular-nums text-[#141D17]">
                      {sn.value}
                    </span>
                    <span className="text-sm text-[#516056] font-mono">{sn.unit}</span>
                    <span className="ml-auto text-xs text-[#516056]">
                      {sn.metricLabel}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="h-1.5 bg-[#EEF2EE] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          sn.status === 'alert'
                            ? 'bg-[#B42318]'
                            : sn.status === 'warning'
                              ? 'bg-[#B46912]'
                              : 'bg-[#1E5C3A]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] font-mono tabular-nums text-[#516056]">
                      <span>Low {sn.thresholdLow}{sn.unit}</span>
                      <span>High {sn.thresholdHigh}{sn.unit}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E7ECE7] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#516056] font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Battery className="w-3.5 h-3.5" />
                      {sn.batteryPct}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{sn.lastReadingAt}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setReadingNode(sn);
                        setNewVal(String(sn.value));
                      }}
                      className="text-xs font-medium text-[#1E5C3A] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Log reading
                    </button>
                    <DeleteButton onClick={() => void deleteItem('sensors', sn.id)} />
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      {/* Add Sensor Modal */}
      <Modal open={addOpen} title="Add IoT Sensor or Telematics Node" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FieldLabel label="Node Name">
              <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Soil Probe A-01" />
            </FieldLabel>
            <FieldLabel label="Type">
              <select value={type} onChange={(e) => setType(e.target.value as SensorType)} className={inputCls}>
                <option value="soil_moisture">Soil Moisture Probe</option>
                <option value="weather">Weather Station</option>
                <option value="silo_level">Silo Level Sensor</option>
                <option value="cold_temp">Cold Storage Thermal</option>
                <option value="telematics">Tractor ISOBUS Telematics</option>
              </select>
            </FieldLabel>
          </div>
          <FieldLabel label="Location / Asset">
            <input maxLength={80} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} placeholder="North Ridge Block A" />
          </FieldLabel>
          <div className="grid grid-cols-3 gap-4">
            <FieldLabel label="Metric Label">
              <input maxLength={40} value={metricLabel} onChange={(e) => setMetricLabel(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Current Value">
              <input required type="number" step="0.1" value={value} onChange={(e) => setValue(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Unit">
              <input maxLength={24} value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls} placeholder="%" />
            </FieldLabel>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FieldLabel label="Threshold Low">
              <input type="number" step="0.1" value={low} onChange={(e) => setLow(e.target.value)} className={inputCls} />
            </FieldLabel>
            <FieldLabel label="Threshold High">
              <input type="number" step="0.1" value={high} onChange={(e) => setHigh(e.target.value)} className={inputCls} />
            </FieldLabel>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>Add node</button>
          </div>
        </form>
      </Modal>

      {/* Log Reading Modal */}
      <Modal
        open={Boolean(readingNode)}
        title={readingNode ? `Record Reading · ${readingNode.name}` : 'Record Reading'}
        onClose={() => setReadingNode(null)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleUpdateReading} className="space-y-4">
          <FieldLabel label={`${readingNode?.metricLabel || 'Value'} (${readingNode?.unit || ''})`}>
            <input
              required
              type="number"
              step="0.1"
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              className={inputCls}
            />
          </FieldLabel>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReadingNode(null)} className={btnSecondaryCls}>Cancel</button>
            <button type="submit" className={btnPrimaryCls}>Update reading</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
