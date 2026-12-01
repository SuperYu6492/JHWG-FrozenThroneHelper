import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, LocateFixed, Minus, Plus } from 'lucide-react';
import {
  BASES,
  TribeInfo,
  TribePlanResult,
  compareTribePlans,
  formatTribePowerTag,
} from '../data/frozenMap';
import {
  BaseCastleIcon,
  CrystalShardIcon,
  CurrentPinIcon,
  ThroneBastionIcon,
  TowerFortIcon,
} from './MapIcons';

interface PlannerHudProps {
  tribes: Record<string, TribeInfo>;
  plans: Record<string, TribePlanResult>;
  activeTribeId: string;
  scale: number;
  onSelectActiveTribe: (id: string) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
}

export const PlannerHud: React.FC<PlannerHudProps> = ({
  tribes,
  plans,
  activeTribeId,
  scale,
  onSelectActiveTribe,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
}) => {
  // Compact mobile-first defaults: collapse HUD & legend on narrow screens to maximize canvas area
  const [scoreExpanded, setScoreExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );
  const [legendExpanded, setLegendExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );

  const activeInfo = tribes[activeTribeId];
  const activeBase = BASES.find((b) => b.id === activeTribeId);
  const activePlan = plans[activeTribeId];
  const activeColor = activeInfo?.color || activeBase?.defaultColor || '#38BDF8';
  const activeLabel = activeInfo?.name?.trim() || `${activeBase?.pos || ''}大本营`;
  const bd = activePlan?.breakdown;

  const rankRows = useMemo(
    () =>
      Object.values(plans)
        .map((p) => ({
          plan: p,
          info: tribes[p.tribeId],
          base: BASES.find((b) => b.id === p.tribeId)!,
        }))
        .sort((a, b) => compareTribePlans(a.plan, b.plan, tribes)),
    [plans, tribes],
  );

  return (
    <>
      {/* Top-Left Floating Scoreboard HUD */}
      <div
        data-hud="true"
        className="absolute left-3 top-3 z-20 w-56 sm:w-64 rounded-xl border border-slate-700/75 bg-[#0a131f]/88 shadow-xl backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => setScoreExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: activeColor }}
            />
            <span className="truncate text-xs font-bold text-slate-100">
              {activeLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="font-mono-num text-sm font-extrabold"
              style={{ color: activePlan?.lostOwnBase ? '#94a3b8' : activeColor }}
            >
              {activePlan?.score ?? 10} 分
            </span>
            {scoreExpanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            )}
          </div>
        </button>

        {scoreExpanded && (
          <div className="border-t border-slate-800/80 px-3 py-2 space-y-2">
            {bd && (
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono-num text-slate-300">
                <span className="inline-flex items-center gap-1" title="大本营">
                  <BaseCastleIcon className="h-3.5 w-3.5 text-amber-200" />
                  ×{bd.basesCount}
                </span>
                <span className="inline-flex items-center gap-1" title="哨塔">
                  <CrystalShardIcon className="h-3.5 w-3.5 text-yellow-200" />
                  ×{bd.crystalsCount}
                </span>
                <span className="inline-flex items-center gap-1" title="要塞">
                  <TowerFortIcon className="h-3.5 w-3.5 text-sky-300" />
                  ×{bd.towersCount}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold" title="堡垒">
                  <ThroneBastionIcon className="h-3.5 w-3.5 text-amber-400" />
                  ×{bd.throneCount}
                </span>
              </div>
            )}

            {rankRows.length > 0 && (
              <div className="max-h-72 no-scrollbar space-y-1 overflow-y-auto border-t border-slate-800/70 pt-1.5">
                {rankRows.map((row, idx) => {
                  const col = row.info?.color || row.base.defaultColor;
                  const nm = row.info?.name?.trim() || `${row.base.pos}大本营`;
                  const pwrTag = formatTribePowerTag(row.info?.power);
                  const isCur = row.base.id === activeTribeId;
                  return (
                    <button
                      key={row.base.id}
                      type="button"
                      onClick={() => onSelectActiveTribe(row.base.id)}
                      className={`flex w-full items-center justify-between gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] transition-colors ${
                        isCur ? 'bg-slate-800/90 text-white' : 'text-slate-300 hover:bg-slate-800/45'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="w-3 font-mono-num text-slate-500">{idx + 1}</span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: col }}
                        />
                        <span className="truncate font-medium">{nm}</span>
                        {pwrTag && (
                          <span className="shrink-0 font-mono-num text-[10px] text-slate-400">
                            {pwrTag}
                          </span>
                        )}
                        {row.info?.isMine && (
                          <CurrentPinIcon className="h-3 w-3 shrink-0 text-emerald-400" />
                        )}
                      </div>
                      <span
                        className="font-mono-num font-bold shrink-0"
                        style={{ color: row.plan.lostOwnBase ? '#94a3b8' : col }}
                      >
                        {row.plan.score}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Right Floating Legend + Zoom Stack */}
      <div
        data-hud="true"
        className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2"
      >
        <div className="rounded-xl border border-slate-700/75 bg-[#0a131f]/88 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setLegendExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300"
          >
            <span>地图图例</span>
            {legendExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>

          {legendExpanded && (
            <div className="grid grid-cols-1 gap-1.5 border-t border-slate-800/80 px-2.5 py-2 text-[11px] text-slate-200">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <CurrentPinIcon className="h-3.5 w-3.5 text-emerald-400" />
                  当前位置
                </span>
                <span className="font-mono-num text-slate-400">我方</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <BaseCastleIcon className="h-3.5 w-3.5 text-yellow-200" />
                  大本营
                </span>
                <span className="font-mono-num text-slate-400">10分</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <CrystalShardIcon className="h-3.5 w-3.5 text-yellow-200" />
                  哨塔
                </span>
                <span className="font-mono-num text-slate-400">30分</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <TowerFortIcon className="h-3.5 w-3.5 text-sky-300" />
                  要塞
                </span>
                <span className="font-mono-num text-slate-400">60分</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <ThroneBastionIcon className="h-3.5 w-3.5 text-amber-400" />
                  堡垒
                </span>
                <span className="font-mono-num text-amber-300 font-semibold">150分</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0d1825]/92 p-1 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={onZoomOut}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="缩小地图"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-[42px] text-center font-mono-num text-xs font-semibold text-slate-300">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={onZoomIn}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="放大地图"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="mx-0.5 h-5 w-px bg-slate-700" />
          <button
            type="button"
            onClick={onFitToScreen}
            className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-sky-300 hover:bg-slate-800 whitespace-nowrap"
            title="适应屏幕"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">适应</span>
          </button>
        </div>
      </div>
    </>
  );
};
