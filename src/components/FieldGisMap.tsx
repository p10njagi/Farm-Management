import React, { useMemo, useState } from 'react';
import { formatArea, type AreaUnit, type FieldPlot } from '../types/farm';

export type MapLayer = 'crop' | 'ndvi' | 'moisture';

const CROP_PALETTE = [
  '#2F6F4E',
  '#4F835B',
  '#6E9456',
  '#3A7368',
  '#5A8772',
  '#818D4E',
];

function ndviColor(ndvi: number): string {
  if (ndvi >= 0.8) return '#1B5E3A';
  if (ndvi >= 0.7) return '#3A824D';
  if (ndvi >= 0.58) return '#88A64A';
  if (ndvi >= 0.45) return '#C9922C';
  return '#B4422B';
}

function moistureColor(pct: number): string {
  if (pct >= 62) return '#1D5B79';
  if (pct >= 48) return '#3B829E';
  if (pct >= 36) return '#7BAAB9';
  return '#C27A34';
}

function getCentroid(pointsStr: string): { x: number; y: number } {
  const pairs = pointsStr
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number))
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (pairs.length === 0) return { x: 400, y: 220 };
  const sum = pairs.reduce(
    (acc, [x, y]) => ({ x: acc.x + x, y: acc.y + y }),
    { x: 0, y: 0 }
  );
  return { x: sum.x / pairs.length, y: sum.y / pairs.length };
}

export function FieldGisMap({
  fields,
  selectedId,
  onSelect,
  areaUnit,
  compact = false,
}: {
  fields: FieldPlot[];
  selectedId: string | null;
  onSelect: (field: FieldPlot) => void;
  areaUnit: AreaUnit;
  compact?: boolean;
}) {
  const [layer, setLayer] = useState<MapLayer>('ndvi');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const hovered = useMemo(
    () => fields.find((f) => f.id === hoveredId) ?? null,
    [fields, hoveredId]
  );

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-black/[0.07] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold font-display text-[#141D17]">
            Field Boundary & Layer Map
          </h3>
          <p className="text-xs text-[#46574C]">
            Select any plot to inspect crop lifecycle, soil, and sensor values.
          </p>
        </div>

        <div
          role="group"
          aria-label="Map layer selector"
          className="glass-track inline-flex items-center gap-1.5 p-1.5 rounded-xl"
        >
          {(
            [
              { id: 'crop', label: 'Crop View' },
              { id: 'ndvi', label: 'NDVI Health' },
              { id: 'moisture', label: 'Soil Moisture' },
            ] as { id: MapLayer; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLayer(item.id)}
              className={`px-3 py-1 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                layer === item.id
                  ? 'glass-active-pill font-semibold text-[#143F27]'
                  : 'glass-tab-idle font-medium'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative bg-[#EBF2EC]/70">
        <svg
          viewBox="0 0 800 430"
          className={`w-full block ${compact ? 'h-[260px]' : 'h-[340px] lg:h-[400px]'}`}
          role="img"
          aria-label="Interactive farm plot GIS boundary map"
        >
          {/* Subtle topographic grid lines */}
          <defs>
            <pattern
              id="gis-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#DCE4DA"
                strokeWidth="0.7"
              />
            </pattern>
          </defs>
          <rect width="800" height="430" fill="url(#gis-grid)" />

          {/* Farm service roads */}
          <path
            d="M 20 190 L 780 212"
            stroke="#D6CFC2"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M 318 16 L 348 416"
            stroke="#D6CFC2"
            strokeWidth="7"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Creek line along far right */}
          <path
            d="M 772 22 C 745 130, 770 250, 710 418"
            fill="none"
            stroke="#82B0C4"
            strokeWidth="9"
            opacity="0.5"
          />

          {/* Plotted Field Polygons */}
          {fields.map((field, index) => {
            const isSelected = field.id === selectedId;
            const isHovered = field.id === hoveredId;
            const fallbackPts = `${60 + (index % 3) * 235},${45 + Math.floor(index / 3) * 185} ${
              270 + (index % 3) * 235
            },${45 + Math.floor(index / 3) * 185} ${262 + (index % 3) * 235},${
              200 + Math.floor(index / 3) * 185
            } ${66 + (index % 3) * 235},${205 + Math.floor(index / 3) * 185}`;
            const pts = field.polygonPoints?.trim() || fallbackPts;
            const center = getCentroid(pts);
            const fill =
              layer === 'ndvi'
                ? ndviColor(field.ndvi)
                : layer === 'moisture'
                  ? moistureColor(field.moisturePct)
                  : CROP_PALETTE[index % CROP_PALETTE.length];

            return (
              <g
                key={field.id}
                onClick={() => onSelect(field)}
                onMouseEnter={() => setHoveredId(field.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer transition-opacity"
                style={{ opacity: isSelected || isHovered || !selectedId ? 1 : 0.82 }}
              >
                <polygon
                  points={pts}
                  fill={fill}
                  fillOpacity={isSelected ? 0.94 : 0.82}
                  stroke={isSelected ? '#141D17' : '#FFFFFF'}
                  strokeWidth={isSelected ? 3 : 1.75}
                />
                <text
                  x={center.x}
                  y={center.y - 10}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="13"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {field.code}
                </text>
                <text
                  x={center.x}
                  y={center.y + 8}
                  textAnchor="middle"
                  fill="#F3F7F4"
                  fontSize="12"
                  fontWeight="500"
                  fontFamily="DM Sans, sans-serif"
                >
                  {field.crop}
                </text>
                <text
                  x={center.x}
                  y={center.y + 25}
                  textAnchor="middle"
                  fill="#E4EDE6"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {layer === 'ndvi'
                    ? `NDVI ${field.ndvi.toFixed(2)}`
                    : layer === 'moisture'
                      ? `${Math.round(field.moisturePct)}% moisture`
                      : formatArea(field.acreage, areaUnit)}
                </text>
              </g>
            );
          })}

          {fields.length === 0 ? (
            <text
              x="400"
              y="215"
              textAnchor="middle"
              fill="#516056"
              fontSize="14"
              fontFamily="DM Sans, sans-serif"
            >
              No field plots mapped yet. Add a field or load sample data.
            </text>
          ) : null}

          {/* Compass marker */}
          <g transform="translate(756, 392)" opacity="0.7">
            <circle cx="0" cy="0" r="14" fill="#FFFFFF" stroke="#CBD5CB" />
            <path d="M0 -8 L3 4 L0 2 L-3 4 Z" fill="#141D17" />
            <text
              x="0"
              y="-18"
              textAnchor="middle"
              fontSize="9"
              fontWeight="600"
              fill="#141D17"
              fontFamily="IBM Plex Mono, monospace"
            >
              N
            </text>
          </g>
        </svg>

        {hovered ? (
          <div className="pointer-events-none absolute top-3 left-3 glass-overlay-chip rounded-xl px-3 py-2 text-xs">
            <div className="font-semibold text-[#141D17]">{hovered.name}</div>
            <div className="text-[#46574C] mt-0.5 font-mono tabular-nums">
              {formatArea(hovered.acreage, areaUnit)} · NDVI {hovered.ndvi.toFixed(2)} ·{' '}
              {hovered.moisturePct}% moisture
            </div>
          </div>
        ) : null}
      </div>

      {/* Layer Legend */}
      <div className="px-5 py-2.5 border-t border-black/[0.07] bg-white/40 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs text-[#46574C]">
        {layer === 'ndvi' ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-[#141D17]">NDVI Scale:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#B4422B]" />
              Stress (&lt;0.45)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#C9922C]" />
              Watch (0.45–0.57)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#88A64A]" />
              Moderate (0.58–0.69)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1B5E3A]" />
              Vigorous (&ge;0.80)
            </span>
          </div>
        ) : layer === 'moisture' ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-[#141D17]">Soil Moisture:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#C27A34]" />
              Dry (&lt;36%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#7BAAB9]" />
              Adequate (36–47%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1D5B79]" />
              Optimal (&ge;62%)
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#141D17]">Crop Allocation</span>
            <span aria-hidden="true">·</span>
            <span>{fields.length} mapped plots</span>
          </div>
        )}
        <span className="font-mono tabular-nums">
          Total: {formatArea(fields.reduce((s, f) => s + f.acreage, 0), areaUnit)}
        </span>
      </div>
    </div>
  );
}
