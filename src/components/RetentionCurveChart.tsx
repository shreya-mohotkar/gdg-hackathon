import React, { useState } from 'react';
import type { RetentionPoint } from '../types/audit';

interface RetentionCurveChartProps {
  points: RetentionPoint[];
}

export const RetentionCurveChart: React.FC<RetentionCurveChartProps> = ({ points }) => {
  const safePoints =
    points.length > 0
      ? points
      : [
          { second: '0s', retentionPct: 100, note: 'Initial frame load' },
          { second: '3s', retentionPct: 68, note: '3-second hook hold' },
          { second: '10s', retentionPct: 54, note: 'Mid-video curiosity beat' },
          { second: '20s', retentionPct: 45, note: 'Value payoff' },
          { second: '30s', retentionPct: 38, note: 'Closing CTA hold' },
        ];

  const [activeIdx, setActiveIdx] = useState<number>(Math.min(1, safePoints.length - 1));

  const width = 560;
  const height = 190;
  const padX = 38;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const coords = safePoints.map((pt, idx) => {
    const x =
      safePoints.length === 1
        ? padX + plotW / 2
        : padX + (idx / (safePoints.length - 1)) * plotW;
    const y = padTop + ((100 - Math.max(0, Math.min(100, pt.retentionPct))) / 100) * plotH;
    return { ...pt, x, y, idx };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPath =
    coords.length > 1
      ? `M ${coords[0].x},${padTop + plotH} ` +
        coords.map((c) => `L ${c.x},${c.y}`).join(' ') +
        ` L ${coords[coords.length - 1].x},${padTop + plotH} Z`
      : '';

  const activePoint = coords[activeIdx] || coords[0];

  return (
    <div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-48 w-full min-w-[360px]"
          role="img"
          aria-label="Predicted audience retention curve across video timeline"
        >
          {[100, 75, 50, 25, 0].map((tick) => {
            const y = padTop + ((100 - tick) / 100) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {areaPath && (
            <path d={areaPath} fill="rgba(234, 88, 12, 0.08)" />
          )}

          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="#EA580C"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
          )}

          {coords.map((c) => {
            const isSelected = c.idx === activeIdx;
            return (
              <g
                key={`${c.second}-${c.idx}`}
                className="cursor-pointer"
                onClick={() => setActiveIdx(c.idx)}
              >
                <line
                  x1={c.x}
                  x2={c.x}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke={isSelected ? 'rgba(15, 23, 42, 0.14)' : 'transparent'}
                  strokeWidth="1"
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 6 : 4.5}
                  fill={isSelected ? '#0F172A' : '#FFFFFF'}
                  stroke="#EA580C"
                  strokeWidth="2.5"
                />
                <text
                  x={c.x}
                  y={height - 10}
                  textAnchor="middle"
                  className={`font-mono text-[11px] ${
                    isSelected ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                  }`}
                >
                  {c.second}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {activePoint.second}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono font-semibold tabular-nums text-orange-700">
            {activePoint.retentionPct}% retained
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-slate-600">{activePoint.note}</span>
        </div>
        <div className="flex items-center gap-1">
          {coords.map((c) => (
            <button
              key={c.idx}
              type="button"
              onClick={() => setActiveIdx(c.idx)}
              className={`rounded px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                c.idx === activeIdx
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {c.second}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
