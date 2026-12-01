import React from 'react';
import { Eye, EyeOff, GitBranch, Redo2, Trash2, Undo2 } from 'lucide-react';
import { RouteMode } from '../data/frozenMap';

interface RouteControlsCardProps {
  activeLabel: string;
  activeColor: string;
  activeStepsCount: number;
  showAllTribes: boolean;
  routeMode: RouteMode;
  branchAnchorUid: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onToggleShowAllTribes: () => void;
  onChangeRouteMode: (mode: RouteMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearActiveRoute: () => void;
  onClearBranchAnchor: () => void;
}

export const RouteControlsCard: React.FC<RouteControlsCardProps> = ({
  activeLabel,
  activeColor,
  activeStepsCount,
  showAllTribes,
  routeMode,
  branchAnchorUid,
  canUndo,
  canRedo,
  onToggleShowAllTribes,
  onChangeRouteMode,
  onUndo,
  onRedo,
  onClearActiveRoute,
  onClearBranchAnchor,
}) => {
  return (
    <div className="shrink-0 space-y-2 rounded-xl border border-slate-800/90 bg-[#0b1522] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: activeColor }}
          />
          <span className="truncate text-xs font-bold text-slate-100">
            当前绘制：{activeLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleShowAllTribes}
          className="hidden lg:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-sky-300 whitespace-nowrap shrink-0"
        >
          {showAllTribes ? (
            <Eye className="h-3.5 w-3.5 text-sky-400" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
          {showAllTribes ? '显示全部' : '仅当前'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => onChangeRouteMode('grid')}
          className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            routeMode === 'grid'
              ? 'bg-sky-500 text-slate-950'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          沿路网寻路
        </button>
        <button
          type="button"
          onClick={() => onChangeRouteMode('direct')}
          className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            routeMode === 'direct'
              ? 'bg-sky-500 text-slate-950'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          自由直连
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="撤销 (Ctrl+Z)"
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-35 whitespace-nowrap"
        >
          <Undo2 className="h-3.5 w-3.5" />
          撤销
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="重做 (Ctrl+Y)"
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-35 whitespace-nowrap"
        >
          <Redo2 className="h-3.5 w-3.5" />
          重做
        </button>
        <button
          type="button"
          onClick={onClearActiveRoute}
          disabled={activeStepsCount === 0}
          title="清空当前部落路线"
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-35 whitespace-nowrap"
        >
          <Trash2 className="h-3.5 w-3.5" />
          清空
        </button>
      </div>

      {branchAnchorUid && (
        <div className="flex items-center justify-between rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-200">
          <span className="inline-flex items-center gap-1">
            <GitBranch className="h-3.5 w-3.5" />
            从指定节点分叉
          </span>
          <button
            type="button"
            onClick={onClearBranchAnchor}
            className="font-semibold text-amber-300 underline"
          >
            自动最近点
          </button>
        </div>
      )}
    </div>
  );
};
