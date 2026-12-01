import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Redo2, Route as RouteIcon, Undo2, Users } from 'lucide-react';
import {
  BASES,
  RouteMode,
  RouteStep,
  TribeInfo,
  TribePlanResult,
} from '../data/frozenMap';
import { DetectedTribeHint } from '../utils/imageStitcher';
import { TacticalPreset } from '../hooks/usePlannerStore';
import { RouteControlsCard } from './RouteControlsCard';
import { AutoOcrStatus, TribeListPanel } from './TribeListPanel';
import { RouteStepsPanel } from './RouteStepsPanel';
import { PresetsDrawer } from './PresetsDrawer';

interface ScorePanelProps {
  tribes: Record<string, TribeInfo>;
  hints: Record<string, DetectedTribeHint>;
  plans: Record<string, TribePlanResult>;
  routesByTribe: Record<string, RouteStep[]>;
  activeTribeId: string;
  showAllTribes: boolean;
  routeMode: RouteMode;
  branchAnchorUid: string | null;
  canUndo: boolean;
  canRedo: boolean;
  presets: (TacticalPreset | null)[];
  planLoadSeq?: number;
  hasGlobalConflicts?: boolean;
  autoOcrStatus?: AutoOcrStatus | null;
  onSelectActiveTribe: (id: string) => void;
  onUpdateTribe: (id: string, patch: Partial<TribeInfo>) => void;
  onSetMineTribe: (id: string) => void;
  onToggleShowAllTribes: () => void;
  onChangeRouteMode: (mode: RouteMode) => void;
  onSetBranchAnchor: (uid: string | null) => void;
  onClearBranchAnchor: () => void;
  onMoveStep: (uid: string, dir: 'up' | 'down') => boolean | void;
  onRemoveStep: (uid: string) => void;
  onUpdateStepNote: (uid: string, note: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearActiveRoute: () => void;
  onClearAllRoutes: () => void;
  onResetMatch: () => void;
  onSavePreset: (slot: number) => void;
  onRenamePreset: (slot: number, name: string) => void;
  onLoadPreset: (slot: number, keepCurrentTribeNames?: boolean) => void;
  onDeletePreset: (slot: number) => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => boolean;
  onHighlightStep?: (uid: string | null) => void;
}

export const ScorePanel: React.FC<ScorePanelProps> = ({
  tribes,
  hints,
  plans,
  routesByTribe,
  activeTribeId,
  showAllTribes,
  routeMode,
  branchAnchorUid,
  canUndo,
  canRedo,
  presets,
  planLoadSeq = 0,
  hasGlobalConflicts = false,
  autoOcrStatus = null,
  onSelectActiveTribe,
  onUpdateTribe,
  onSetMineTribe,
  onToggleShowAllTribes,
  onChangeRouteMode,
  onSetBranchAnchor,
  onClearBranchAnchor,
  onMoveStep,
  onRemoveStep,
  onUpdateStepNote,
  onUndo,
  onRedo,
  onClearActiveRoute,
  onClearAllRoutes,
  onResetMatch,
  onSavePreset,
  onRenamePreset,
  onLoadPreset,
  onDeletePreset,
  onExportJson,
  onImportJson,
  onHighlightStep,
}) => {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [tab, setTab] = useState<'tribes' | 'steps'>('tribes');
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const activeInfo = tribes[activeTribeId];
  const activeBase = BASES.find((b) => b.id === activeTribeId);
  const activePlan = plans[activeTribeId];
  const activeSteps = routesByTribe[activeTribeId] || [];
  const activeColor = activeInfo?.color || activeBase?.defaultColor || '#38BDF8';
  const activeLabel = activeInfo?.name?.trim() || `${activeBase?.pos || ''}大本营`;

  const hasAnySteps = Object.values(routesByTribe).some((list) => list.length > 0);
  const prevStepsLenRef = useRef<number>(activeSteps.length);
  const prevTribeRef = useRef<string>(activeTribeId);
  const prevLoadSeqRef = useRef<number>(planLoadSeq);

  useEffect(() => {
    if (prevLoadSeqRef.current !== planLoadSeq) {
      prevLoadSeqRef.current = planLoadSeq;
      prevTribeRef.current = activeTribeId;
      prevStepsLenRef.current = activeSteps.length;
      return;
    }
    if (prevTribeRef.current !== activeTribeId) {
      prevTribeRef.current = activeTribeId;
      prevStepsLenRef.current = activeSteps.length;
      return;
    }
    if (activeSteps.length > prevStepsLenRef.current) {
      setTab('steps');
    }
    prevStepsLenRef.current = activeSteps.length;
  }, [activeSteps.length, activeTribeId, planLoadSeq]);

  useEffect(() => {
    onHighlightStep?.(null);
  }, [tab, activeTribeId, onHighlightStep]);

  useEffect(() => {
    return () => {
      onHighlightStep?.(null);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [onHighlightStep]);

  const showNotice = useCallback((text: string, ok = true) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setFeedbackMsg({ text, ok });
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 2400);
  }, []);

  const panelBody = (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3.5">
      <RouteControlsCard
        activeLabel={activeLabel}
        activeColor={activeColor}
        activeStepsCount={activeSteps.length}
        showAllTribes={showAllTribes}
        routeMode={routeMode}
        branchAnchorUid={branchAnchorUid}
        canUndo={canUndo}
        canRedo={canRedo}
        onToggleShowAllTribes={onToggleShowAllTribes}
        onChangeRouteMode={onChangeRouteMode}
        onUndo={onUndo}
        onRedo={onRedo}
        onClearActiveRoute={onClearActiveRoute}
        onClearBranchAnchor={onClearBranchAnchor}
      />

      <div className="flex shrink-0 items-center gap-1 border-b border-slate-800 pb-1">
        <button
          type="button"
          onClick={() => setTab('tribes')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'tribes'
              ? 'bg-slate-800 text-sky-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          部落录入与切换
        </button>
        <button
          type="button"
          onClick={() => setTab('steps')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            tab === 'steps'
              ? 'bg-slate-800 text-amber-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <RouteIcon className="h-3.5 w-3.5" />
          推进步骤 ({activeSteps.length})
        </button>
      </div>

      {tab === 'tribes' ? (
        <TribeListPanel
          tribes={tribes}
          hints={hints}
          activeTribeId={activeTribeId}
          autoOcrStatus={autoOcrStatus}
          onSelectActiveTribe={onSelectActiveTribe}
          onUpdateTribe={onUpdateTribe}
          onSetMineTribe={onSetMineTribe}
        />
      ) : (
        <RouteStepsPanel
          tribes={tribes}
          activePlan={activePlan}
          activeSteps={activeSteps}
          activeColor={activeColor}
          branchAnchorUid={branchAnchorUid}
          onSetBranchAnchor={onSetBranchAnchor}
          onMoveStep={onMoveStep}
          onRemoveStep={onRemoveStep}
          onUpdateStepNote={onUpdateStepNote}
          onHighlightStep={onHighlightStep}
          onMoveBlocked={(msg) => showNotice(msg, false)}
        />
      )}

      {tab === 'steps' && feedbackMsg && (
        <p
          className={`shrink-0 text-center text-[11px] font-medium ${
            feedbackMsg.ok ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {feedbackMsg.text}
        </p>
      )}

      <PresetsDrawer
        presets={presets}
        hasAnySteps={hasAnySteps}
        feedbackMsg={feedbackMsg}
        onFeedback={showNotice}
        onSavePreset={onSavePreset}
        onRenamePreset={onRenamePreset}
        onLoadPreset={onLoadPreset}
        onDeletePreset={onDeletePreset}
        onExportJson={onExportJson}
        onImportJson={onImportJson}
        onClearAllRoutes={onClearAllRoutes}
        onResetMatch={onResetMatch}
      />
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex min-h-0 w-80 xl:w-[340px] shrink-0 flex-col overflow-hidden border-l border-slate-800/90 bg-[#0d1825]">
        {panelBody}
      </aside>

      <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-[#0d1825]/96 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: activeColor }}
            />
            <span className="truncate text-xs font-bold text-slate-100">
              {activeLabel}
            </span>
            <span
              className="shrink-0 font-mono-num text-xs font-bold"
              style={{ color: activePlan?.lostOwnBase ? '#94a3b8' : activeColor }}
            >
              {activePlan?.score ?? 10}分
            </span>
            {hasGlobalConflicts && (
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-amber-400"
                title="存在路线冲突"
              />
            )}
            {mobileExpanded ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
            ) : (
              <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
            )}
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 disabled:opacity-35"
              aria-label="撤销"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 disabled:opacity-35"
              aria-label="重做"
            >
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeRouteMode(routeMode === 'grid' ? 'direct' : 'grid')}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-sky-300 whitespace-nowrap"
            >
              {routeMode === 'grid' ? '寻路' : '直连'}
            </button>
          </div>
        </div>

        {mobileExpanded && (
          <div className="flex max-h-[60vh] flex-col overflow-hidden border-t border-slate-800">
            {panelBody}
          </div>
        )}
      </div>
    </>
  );
};
