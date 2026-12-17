import React, { useId, useState } from 'react';
import { AppLanguage, getStoredUiLanguage } from '../../utils/i18n';

export interface BarSeries {
  label: string;
  fullLabel?: string;
  values: { name: string; value: number; color: string }[];
}

function getGradientEnds(color: string): [string, string] {
  const c = color.toLowerCase();
  if (c === '#746df0' || c === '#6366f1' || c === '#8b5cf6' || c === '#6d64ec') return ['#70B3F8', '#9C7CF8'];
  if (c === '#4fb4d6' || c === '#5b9df9' || c === '#326094' || c === '#2563eb' || c === '#3b9ee8') return ['#58C5EC', '#698CF8'];
  if (c === '#141413' || c === '#276749' || c === '#1b7a56') return ['#746DF0', '#4FB4D6'];
  if (c === '#246348' || c === '#4c9173' || c === '#0f8a72' || c === '#0d9d8e') return ['#22C5AC', '#0D9D8E'];
  if (c === '#e11d48' || c === '#b53742' || c === '#c93b4b' || c === '#e24a72') return ['#F47295', '#E24A72'];
  if (c === '#f2b42d' || c === '#c9933b' || c === '#d97706' || c === '#f59e0b') return ['#FBBF24', '#E08724'];
  return [color, color];
}

export const SimpleBarChart: React.FC<{
  data: BarSeries[];
  height?: number;
  valueFormatter?: (v: number) => string;
  emptyText?: string;
  selectedIndex?: number | null;
  defaultIndex?: number | null;
  onBarClick?: (group: BarSeries, index: number) => void;
  lang?: AppLanguage;
}> = ({
  data,
  height = 220,
  valueFormatter = (v) => String(v),
  emptyText,
  selectedIndex = null,
  defaultIndex = null,
  onBarClick,
  lang,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const uid = useId().replace(/:/g, '');
  const isEn = (lang ?? getStoredUiLanguage()) === 'en';
  const resolvedEmptyText = emptyText ?? (isEn ? 'No data to display yet' : 'Belum ada data untuk ditampilkan');

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => d.values.map((v) => v.value))
  );
  const hasAnyValue = data.some((d) => d.values.some((v) => v.value > 0));

  if (!hasAnyValue) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center text-xs sm:text-sm text-[#7C82A6] dark:text-[#858CB2] paper-well"
      >
        {resolvedEmptyText}
      </div>
    );
  }

  const paddingTop = 18;
  const paddingBottom = 26;
  const chartHeight = height - paddingTop - paddingBottom;
  const svgWidth = 600;
  const paddingX = 20;
  const usableWidth = svgWidth - paddingX * 2;
  const groupWidth = usableWidth / Math.max(1, data.length);
  const fallbackIdx =
    data.length > 0
      ? Math.max(0, Math.min(data.length - 1, defaultIndex ?? data.length - 1))
      : null;
  const isExplicitFocus = hoveredIdx !== null || selectedIndex !== null;
  const activeIdx =
    hoveredIdx !== null ? hoveredIdx : selectedIndex !== null ? selectedIndex : fallbackIdx;

  const uniqueColors = Array.from(
    new Set(data.flatMap((d) => d.values.map((v) => v.color.toLowerCase())))
  );

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${svgWidth} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label={isEn ? 'Bar chart' : 'Grafik batang'}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          {uniqueColors.map((col, i) => {
            const [top, bottom] = getGradientEnds(col);
            return (
              <linearGradient
                key={col}
                id={`bar-grad-${uid}-${i}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={top} />
                <stop offset="100%" stopColor={bottom} />
              </linearGradient>
            );
          })}
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = paddingTop + chartHeight * (1 - t);
          return (
            <line
              key={t}
              x1={paddingX}
              x2={svgWidth - paddingX}
              y1={y}
              y2={y}
              className="stroke-[#E3E7F8] dark:stroke-[#272D4F]"
              strokeWidth={1}
              strokeDasharray={t === 0 ? undefined : '3 3'}
            />
          );
        })}

        {data.map((group, idx) => {
          const gx = paddingX + idx * groupWidth;
          const innerCount = group.values.length;
          const barGap = 5;
          const maxBarGroupW = Math.min(groupWidth * 0.72, innerCount * 30);
          const barW = Math.max(8, (maxBarGroupW - barGap * (innerCount - 1)) / innerCount);
          const startX = gx + (groupWidth - (barW * innerCount + barGap * (innerCount - 1))) / 2;
          const isHovered = hoveredIdx === idx;
          const isSelected = selectedIndex === idx;
          const isDefaultShown = !isExplicitFocus && activeIdx === idx;

          return (
            <g
              key={group.label + idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={onBarClick ? () => onBarClick(group, idx) : undefined}
              onKeyDown={
                onBarClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onBarClick(group, idx);
                      }
                    }
                  : undefined
              }
              role={onBarClick ? 'button' : undefined}
              tabIndex={onBarClick ? 0 : undefined}
              aria-label={
                onBarClick
                  ? isEn
                    ? `View details for ${group.fullLabel || group.label}`
                    : `Lihat detail ${group.fullLabel || group.label}`
                  : undefined
              }
              className={`${onBarClick ? 'cursor-pointer focus:outline-none' : 'cursor-default'}`}
            >
              <rect
                x={gx}
                y={0}
                width={groupWidth}
                height={height}
                fill="transparent"
              />
              <rect
                x={gx + 2}
                y={paddingTop - 4}
                width={Math.max(8, groupWidth - 4)}
                height={chartHeight + 8}
                rx={12}
                className={`transition-colors duration-150 ${
                  isSelected
                    ? 'fill-[#746DF0]/14 dark:fill-[#827BF5]/20 stroke-[#746DF0]/50 dark:stroke-[#9C96FB]/55'
                    : isHovered
                    ? 'fill-[#746DF0]/8 dark:fill-white/8'
                    : isDefaultShown
                    ? 'fill-[#746DF0]/5 dark:fill-white/5'
                    : 'fill-transparent'
                }`}
                strokeWidth={isSelected ? 1.4 : 0}
              />
              {group.values.map((v, vIdx) => {
                const bh = Math.max(v.value > 0 ? 6 : 0, (v.value / maxVal) * chartHeight);
                const bx = startX + vIdx * (barW + barGap);
                const by = paddingTop + chartHeight - bh;
                const colorIdx = uniqueColors.indexOf(v.color.toLowerCase());
                const isInactiveDimmed = isExplicitFocus && activeIdx !== idx;
                return (
                  <rect
                    key={v.name}
                    x={bx}
                    y={by}
                    width={barW}
                    height={bh}
                    rx={Math.min(10, barW / 2)}
                    fill={`url(#bar-grad-${uid}-${colorIdx})`}
                    style={{
                      transformBox: 'fill-box',
                      transformOrigin: 'bottom',
                      transform: isHovered || isSelected ? 'scaleY(1.03)' : 'scaleY(1)',
                      transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease',
                    }}
                    opacity={isInactiveDimmed ? 0.36 : 1}
                  />
                );
              })}
              <text
                x={gx + groupWidth / 2}
                y={height - 7}
                textAnchor="middle"
                className={`text-[11px] transition-colors ${
                  isSelected || isHovered || isDefaultShown
                    ? 'fill-[#14162D] dark:fill-[#F0F2FF] font-bold'
                    : 'fill-[#7C82A6] dark:fill-[#858CB2]'
                }`}
              >
                {group.label}
              </text>
            </g>
          );
        })}
      </svg>

      {activeIdx !== null && data[activeIdx] && (
        <div className="mt-2.5 min-h-[36px] px-4 py-1.5 rounded-2xl bg-[#F3F5FF] dark:bg-[#1D223B] border border-[#DCE1F7] dark:border-[#293052] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2]">
          <span className="font-bold text-[#14162D] dark:text-[#F0F2FF]">
            {data[activeIdx].fullLabel || data[activeIdx].label}:
          </span>
          {data[activeIdx].values.map((v) => {
            const [top] = getGradientEnds(v.color);
            return (
              <span key={v.name} className="inline-flex items-center gap-1.5 tabular-nums">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: top }}
                />
                <span>{v.name}:</span>
                <span className="font-mono font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {valueFormatter(v.value)}
                </span>
              </span>
            );
          })}
          {onBarClick && (
            <span className="text-[10px] sm:text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? '· Click bar for details' : '· Klik batang untuk detail'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export const SimpleDonutChart: React.FC<{
  slices: DonutSlice[];
  size?: number;
  valueFormatter?: (v: number) => string;
  emptyText?: string;
  selectedIndex?: number | null;
  onSliceClick?: (slice: DonutSlice, index: number) => void;
  lang?: AppLanguage;
}> = ({
  slices,
  size = 152,
  valueFormatter = (v) => String(v),
  emptyText,
  selectedIndex = null,
  onSliceClick,
  lang,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const isEn = (lang ?? getStoredUiLanguage()) === 'en';
  const resolvedEmptyText = emptyText ?? (isEn ? 'No data yet' : 'Belum ada data');
  const total = slices.reduce((acc, s) => acc + Math.max(0, s.value), 0);

  if (total <= 0) {
    return (
      <div className="py-8 text-center text-xs sm:text-sm text-[#7C82A6] dark:text-[#858CB2] paper-well">
        {resolvedEmptyText}
      </div>
    );
  }

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;
  const activeIdx = hoveredIdx !== null ? hoveredIdx : selectedIndex;
  const activeSlice = activeIdx !== null ? slices[activeIdx] : null;
  const centerPct = activeSlice ? Math.round((Math.max(0, activeSlice.value) / total) * 100) : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
        <div className="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
          <svg width={size} height={size} viewBox="0 0 140 140" className="w-full h-full -rotate-90 overflow-visible">
            {slices.map((slice, idx) => {
              if (slice.value <= 0) return null;
              const pct = slice.value / total;
              const dash = pct * circumference;
              const offset = -accumulated * circumference;
              accumulated += pct;
              const [strokeCol] = getGradientEnds(slice.color);
              const isHighlighted = activeIdx === idx;
              return (
                <circle
                  key={slice.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={strokeCol}
                  className={onSliceClick ? 'cursor-pointer transition-all duration-150' : 'transition-all duration-150'}
                  opacity={activeIdx !== null && !isHighlighted ? 0.42 : 1}
                  strokeWidth={isHighlighted ? '22' : '18'}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={onSliceClick ? () => onSliceClick(slice, idx) : undefined}
                />
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="font-mono text-base sm:text-lg font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums leading-none">
              {centerPct !== null ? `${centerPct}%` : total}
            </span>
            <span className="text-[10px] font-semibold text-[#7C82A6] dark:text-[#858CB2] truncate max-w-[84px] mt-1">
              {activeSlice ? activeSlice.label : 'Total'}
            </span>
          </div>
        </div>
        <div className="flex-1 w-full space-y-1">
          {slices.map((slice, idx) => {
            if (slice.value <= 0) return null;
            const pct = Math.round((slice.value / total) * 100);
            const [dotCol] = getGradientEnds(slice.color);
            const isHighlighted = activeIdx === idx;
            const rowContent = (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: dotCol }}
                  />
                  <span className="text-[#14162D] dark:text-[#F0F2FF] truncate font-medium">{slice.label}</span>
                </div>
                <div className="flex items-center gap-2 tabular-nums font-mono text-[#7C82A6] dark:text-[#858CB2] shrink-0">
                  <span>{valueFormatter(slice.value)}</span>
                  <span>({pct}%)</span>
                </div>
              </>
            );
            return onSliceClick ? (
              <button
                key={slice.label}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSliceClick(slice, idx)}
                className={`w-full flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl transition-all cursor-pointer active:scale-[0.98] ${
                  isHighlighted
                    ? 'bg-gradient-to-r from-[#ECEBFF] to-[#E5F4FE] dark:from-[#22224A] dark:to-[#172840] font-semibold'
                    : 'hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B]'
                }`}
              >
                {rowContent}
              </button>
            ) : (
              <div key={slice.label} className="flex items-center justify-between gap-3 text-xs py-1">
                {rowContent}
              </div>
            );
          })}
        </div>
      </div>
      {onSliceClick && (
        <p className="text-center text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
          {isEn ? 'Click a chart slice to view details' : 'Klik bagian grafik untuk melihat daftar rincian'}
        </p>
      )}
    </div>
  );
};
