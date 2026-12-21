import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, PlusCircle } from 'lucide-react';
import { CutCalculationResult } from '../types';

export interface GroupedCuttingPattern {
  key: string;
  groups: { length_mm: number; count: number }[];
  waste_mm: number;
  count: number;
  barIndices: number[];
}

interface CuttingResultViewProps {
  result: CutCalculationResult;
  onCopy: () => void;
  onAddToEstimate: () => void;
}

export const pluralizeBars = (n: number): string => {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return `${n} хлыстов`;
  if (last === 1) return `${n} хлыст`;
  if (last >= 2 && last <= 4) return `${n} хлыста`;
  return `${n} хлыстов`;
};

const pluralizePieces = (n: number): string => {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return `${n} кусков`;
  if (last === 1) return `${n} кусок`;
  if (last >= 2 && last <= 4) return `${n} куска`;
  return `${n} кусков`;
};

const pluralizeSteps = (n: number): string => {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return `${n} шагов`;
  if (last === 1) return `${n} шаг`;
  if (last >= 2 && last <= 4) return `${n} шага`;
  return `${n} шагов`;
};

export const groupCuttingBars = (result: CutCalculationResult): GroupedCuttingPattern[] => {
  const map = new Map<string, GroupedCuttingPattern>();
  for (const bar of result.bars) {
    const key = `${bar.waste_mm}|${bar.groups.map((g) => `${g.length_mm}x${g.count}`).join(',')}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.barIndices.push(bar.bar_index);
    } else {
      map.set(key, {
        key,
        groups: bar.groups,
        waste_mm: bar.waste_mm,
        count: 1,
        barIndices: [bar.bar_index],
      });
    }
  }
  return Array.from(map.values());
};

const formatNum = (val: number, decimals = 2): string => {
  if (isNaN(val) || !isFinite(val)) return '0';
  return val.toLocaleString('ru-RU', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const formatMetersShort = (mm: number): string => {
  const m = mm / 1000;
  return Number(m.toFixed(2)).toString().replace('.', ',');
};

const formatCm = (mm: number): string => {
  const cm = mm / 10;
  if (Math.abs(cm - Math.round(cm)) < 0.01) {
    return Math.round(cm).toString();
  }
  return Number(cm.toFixed(1)).toString().replace('.', ',');
};

// High-contrast industrial segment palette by unique cut length
const SEGMENT_STYLES = [
  'bg-slate-800 dark:bg-amber-500 text-white dark:text-slate-950',
  'bg-amber-500 dark:bg-sky-400 text-slate-950 dark:text-slate-950',
  'bg-slate-600 dark:bg-emerald-400 text-white dark:text-slate-950',
  'bg-teal-700 dark:bg-indigo-400 text-white dark:text-slate-950',
  'bg-stone-600 dark:bg-orange-400 text-white dark:text-slate-950',
];

const DOT_STYLES = [
  'bg-slate-800 dark:bg-amber-500',
  'bg-amber-500 dark:bg-sky-400',
  'bg-slate-600 dark:bg-emerald-400',
  'bg-teal-700 dark:bg-indigo-400',
  'bg-stone-600 dark:bg-orange-400',
];

export const CuttingResultView: React.FC<CuttingResultViewProps> = ({
  result,
  onCopy,
  onAddToEstimate,
}) => {
  const [viewMode, setViewMode] = useState<'grouped' | 'individual'>('grouped');
  const [completedKeys, setCompletedKeys] = useState<Record<string, boolean>>({});

  // Reset checkmarks whenever a new cutting calculation is produced
  useEffect(() => {
    setCompletedKeys({});
  }, [result]);

  const patterns = useMemo(() => groupCuttingBars(result), [result]);

  // Assign a consistent color index to each unique cut length across the whole plan
  const lengthColorMap = useMemo(() => {
    const uniqueLengths = new Set<number>();
    result.bars.forEach((b) => b.groups.forEach((g) => uniqueLengths.add(g.length_mm)));
    const sorted = Array.from(uniqueLengths).sort((a, b) => b - a);
    const map = new Map<number, number>();
    sorted.forEach((len, idx) => map.set(len, idx % SEGMENT_STYLES.length));
    return map;
  }, [result]);

  const stockM = result.stock_length_mm / 1000;
  const stockMStr = formatMetersShort(result.stock_length_mm);
  const payableM = result.payable_mm / 1000;
  const requestedM = result.requested_mm / 1000;
  const wasteM = result.waste_mm / 1000;
  const usefulPct = result.payable_mm > 0 ? (result.requested_mm / result.payable_mm) * 100 : 0;
  const wastePct = Math.max(0, 100 - usefulPct);

  const totalPartsCut = useMemo(
    () =>
      result.bars.reduce(
        (sum, bar) => sum + bar.groups.reduce((gSum, g) => gSum + g.count, 0),
        0
      ),
    [result]
  );

  const toggleCompleted = (key: string) => {
    setCompletedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderBarDiagram = (
    groups: { length_mm: number; count: number }[],
    waste_mm: number
  ) => {
    const segments: { length_mm: number; key: string }[] = [];
    groups.forEach((g, gIdx) => {
      for (let i = 0; i < g.count; i++) {
        segments.push({ length_mm: g.length_mm, key: `${gIdx}-${i}` });
      }
    });

    const wastePctWidth =
      result.stock_length_mm > 0 ? (waste_mm / result.stock_length_mm) * 100 : 0;

    return (
      <div className="space-y-1">
        <div
          className="w-full h-8 bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xs overflow-hidden flex"
          role="img"
          aria-label={`Схема распила хлыста ${stockM} м`}
        >
          {segments.map((seg) => {
            const widthPct =
              result.stock_length_mm > 0
                ? (seg.length_mm / result.stock_length_mm) * 100
                : 0;
            const colorIdx = lengthColorMap.get(seg.length_mm) ?? 0;
            const showLabel = widthPct >= 10;
            return (
              <div
                key={seg.key}
                style={{ width: `${widthPct}%` }}
                title={`${formatMetersShort(seg.length_mm)} м (${formatCm(seg.length_mm)} см)`}
                className={`${SEGMENT_STYLES[colorIdx]} h-full border-r border-white/80 dark:border-slate-950/80 last:border-r-0 flex items-center justify-center px-0.5 overflow-hidden select-none`}
              >
                {showLabel && (
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold tabular-nums leading-none truncate">
                    {formatMetersShort(seg.length_mm)}
                  </span>
                )}
              </div>
            );
          })}
          {waste_mm > 0 && (
            <div
              style={{ width: `${wastePctWidth}%` }}
              title={`Остаток: ${formatMetersShort(waste_mm)} м (${formatCm(waste_mm)} см)`}
              className="h-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 flex items-center justify-center px-0.5 overflow-hidden select-none"
            >
              {wastePctWidth >= 9 && (
                <span className="text-[10px] font-mono font-bold tabular-nums leading-none truncate">
                  {formatMetersShort(waste_mm)}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 px-0.5">
          <span>0 м</span>
          <span>1 хлыст = {stockMStr} м</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Unified Summary Panel */}
      <div className="bg-white dark:bg-[#111722] p-4 sm:p-5 rounded-xs border border-slate-300 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white font-mono">
              Итоги раскроя
            </h3>
            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
              КПД {formatNum(usefulPct, 1)}%
            </span>
            <span className="text-xs text-slate-400" aria-hidden="true">·</span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {totalPartsCut} деталей
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAddToEstimate}
              className="min-h-[34px] text-xs font-bold uppercase tracking-wider text-slate-950 bg-amber-500 hover:bg-amber-400 flex items-center gap-1.5 px-3 py-1.5 rounded-xs border border-amber-600 cursor-pointer transition-colors active:translate-y-px whitespace-nowrap shrink-0"
              title="Добавить необходимое число хлыстов в смету заказа"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>+ В смету</span>
            </button>
            <button
              type="button"
              onClick={onCopy}
              className="min-h-[34px] text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xs border border-slate-300 dark:border-slate-700 cursor-pointer transition-colors active:translate-y-px whitespace-nowrap shrink-0"
              title="Скопировать понятную инструкцию раскроя"
            >
              <Copy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Копировать</span>
            </button>
          </div>
        </div>

        {/* 4 Key Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-slate-950 dark:bg-[#151D2A] border border-slate-800 text-white p-3 rounded-xs flex flex-col justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-400">
              Хлыстов к покупке
            </span>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <strong className="text-2xl font-mono font-black tabular-nums text-white leading-none">
                {result.bars_needed}
              </strong>
              <span className="text-xs font-mono text-slate-400">
                по {stockMStr} м
              </span>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-[#161F2E] border border-slate-300 dark:border-slate-800 p-3 rounded-xs flex flex-col justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Покупаемый метраж
            </span>
            <div className="mt-1.5 flex items-baseline gap-1">
              <strong className="text-xl font-mono font-black tabular-nums text-slate-900 dark:text-white leading-none">
                {formatNum(payableM, 2)}
              </strong>
              <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">м</span>
            </div>
          </div>

          <div className="bg-emerald-50 dark:bg-[#07241A] border border-emerald-300 dark:border-emerald-800/80 p-3 rounded-xs flex flex-col justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              В дело (полезно)
            </span>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <strong className="text-xl font-mono font-black tabular-nums text-emerald-700 dark:text-emerald-400 leading-none">
                {formatNum(requestedM, 2)}
              </strong>
              <span className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">м</span>
            </div>
          </div>

          <div className="bg-rose-50 dark:bg-[#280B11] border border-rose-300 dark:border-rose-800/80 p-3 rounded-xs flex flex-col justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300 truncate">
              Общий остаток
            </span>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <strong className="text-xl font-mono font-black tabular-nums text-rose-700 dark:text-rose-400 leading-none">
                {formatNum(wasteM, 2)}
              </strong>
              <span className="text-xs font-mono font-bold text-rose-800 dark:text-rose-300">
                м ({formatNum(wastePct, 1)}%)
              </span>
            </div>
          </div>
        </div>

        {/* Overall Material Utilization Bar */}
        <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 border border-slate-300 dark:border-slate-700 overflow-hidden flex">
          <div
            className="bg-emerald-500 h-full"
            style={{ width: `${Math.min(100, Math.max(0, usefulPct))}%` }}
            title={`Полезный расход: ${formatNum(usefulPct, 1)}%`}
          />
          <div
            className="bg-rose-500 h-full"
            style={{ width: `${Math.min(100, Math.max(0, wastePct))}%` }}
            title={`Остаток: ${formatNum(wastePct, 1)}%`}
          />
        </div>
      </div>

      {/* Step-by-step Cutting Map */}
      <div className="bg-white dark:bg-[#111722] p-4 sm:p-5 rounded-xs border border-slate-300 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white font-mono">
              Карта раскроя
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {viewMode === 'grouped'
                ? `${pluralizeSteps(patterns.length)} · всего ${pluralizeBars(result.bars_needed)}`
                : `По каждому хлысту · ${pluralizeBars(result.bars_needed)}`}
            </p>
          </div>

          {patterns.length < result.bars.length && (
            <div className="flex bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xs border border-slate-300 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-xs cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'grouped'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                По шагам
              </button>
              <button
                type="button"
                onClick={() => setViewMode('individual')}
                className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-xs cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'individual'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                По хлыстам
              </button>
            </div>
          )}
        </div>

        {/* Grouped Step-by-Step View */}
        {viewMode === 'grouped' ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {patterns.map((pattern, idx) => {
              const isDone = !!completedKeys[pattern.key];
              const isMulti = pattern.count > 1;
              const totalWasteForStepM = (pattern.waste_mm * pattern.count) / 1000;

              return (
                <div
                  key={pattern.key}
                  className={`py-4 first:pt-1 last:pb-1 space-y-3 transition-opacity ${
                    isDone ? 'opacity-50' : 'opacity-100'
                  }`}
                >
                  {/* Step Header: Unambiguous Human Instruction */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-xs font-mono font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                          Шаг {idx + 1}.
                        </span>
                        <h5 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                          Взять{' '}
                          <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            {pluralizeBars(pattern.count)}
                          </span>{' '}
                          <span className="text-xs sm:text-sm font-mono font-normal text-slate-500 dark:text-slate-400">
                            ({stockMStr} м)
                          </span>
                        </h5>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {isMulti
                          ? 'Каждый из этих хлыстов порезать одинаково:'
                          : 'Разметить и отрезать на этом хлысте:'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCompleted(pattern.key)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xs border text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                        isDone
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                      title="Отметить шаг как выполненный"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isDone ? 'Нарезано' : 'Готово'}</span>
                    </button>
                  </div>

                  {/* Proportional Visual Cutting Bar */}
                  {renderBarDiagram(pattern.groups, pattern.waste_mm)}

                  {/* Crystal-Clear Cut Breakdown Rows */}
                  <div className="bg-slate-50 dark:bg-[#161F2E] border border-slate-200 dark:border-slate-800 rounded-xs divide-y divide-slate-200 dark:divide-slate-800">
                    {pattern.groups.map((g, gIdx) => {
                      const colorIdx = lengthColorMap.get(g.length_mm) ?? 0;
                      const totalForPattern = g.count * pattern.count;
                      return (
                        <div
                          key={gIdx}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 shrink-0 ${DOT_STYLES[colorIdx]}`}
                              aria-hidden="true"
                            />
                            <strong className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                              {formatMetersShort(g.length_mm)} м
                            </strong>
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              ({formatCm(g.length_mm)} см)
                            </span>
                          </div>

                          <div className="flex items-baseline gap-2 font-mono tabular-nums text-right">
                            {isMulti ? (
                              <>
                                <span className="text-xs text-slate-600 dark:text-slate-300">
                                  по <strong className="text-slate-900 dark:text-white">{g.count} шт</strong> с хлыста
                                </span>
                                <span className="text-slate-400" aria-hidden="true">→</span>
                                <strong className="text-xs sm:text-sm text-amber-700 dark:text-amber-400">
                                  итого {totalForPattern} шт
                                </strong>
                              </>
                            ) : (
                              <strong className="text-xs sm:text-sm text-slate-900 dark:text-white">
                                {g.count} шт
                              </strong>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Waste / Remainder Footer Row */}
                    <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs bg-white/60 dark:bg-slate-900/40">
                      {pattern.waste_mm === 0 ? (
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          Без остатка — хлыст расходуется полностью (100%)
                        </span>
                      ) : (
                        <>
                          <span className="font-mono text-rose-700 dark:text-rose-400 font-bold tabular-nums">
                            Остаток: {formatMetersShort(pattern.waste_mm)} м ({formatCm(pattern.waste_mm)} см)
                            {isMulti ? ' с каждого хлыста' : ''}
                          </span>
                          {isMulti && (
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {pluralizePieces(pattern.count)} · всего {formatNum(totalWasteForStepM, 2)} м
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Individual Bar-by-Bar View */
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {result.bars.map((bar) => {
              const barKey = `bar-${bar.bar_index}`;
              const isDone = !!completedKeys[barKey];
              return (
                <div
                  key={bar.bar_index}
                  className={`py-3.5 first:pt-1 last:pb-1 space-y-2.5 transition-opacity ${
                    isDone ? 'opacity-50' : 'opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <strong className="text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        Хлыст №{bar.bar_index}
                      </strong>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        ({stockMStr} м)
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      {bar.waste_mm === 0 ? (
                        <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          Без остатка
                        </span>
                      ) : (
                        <span className="text-xs font-mono font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                          Остаток {formatMetersShort(bar.waste_mm)} м ({formatCm(bar.waste_mm)} см)
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCompleted(barKey)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-xs border text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                        isDone
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                      <span>{isDone ? 'Готово' : 'Отметить'}</span>
                    </button>
                  </div>

                  {renderBarDiagram(bar.groups, bar.waste_mm)}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {bar.groups.map((g, gIdx) => {
                      const colorIdx = lengthColorMap.get(g.length_mm) ?? 0;
                      return (
                        <span key={gIdx} className="inline-flex items-center gap-1.5">
                          <span className={`w-2 h-2 shrink-0 ${DOT_STYLES[colorIdx]}`} aria-hidden="true" />
                          <strong className="text-slate-900 dark:text-white">{formatMetersShort(g.length_mm)} м</strong>
                          <span>× {g.count} шт</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
