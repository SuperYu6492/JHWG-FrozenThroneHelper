import { useEffect, useRef, useState } from 'react';
import { Download, Eye, EyeOff } from 'lucide-react';
import {
  DetectedTribeHint,
  GridTransform,
  StitchParams,
  analyzeTribesFromStitched,
} from './utils/imageStitcher';
import {
  getOcrPreloadState,
  recognizeAllTribeNames,
  startOcrAutoPreloader,
} from './utils/tribeOcr';
import { usePlannerStore } from './hooks/usePlannerStore';
import { StitchWorkspace } from './components/StitchWorkspace';
import { PlannerCanvas } from './components/PlannerCanvas';
import { ScorePanel } from './components/ScorePanel';
import { AutoOcrStatus } from './components/TribeListPanel';
import { ExportModal } from './components/ExportModal';
import { ConflictModal } from './components/ConflictModal';
import { RemoveStepModal } from './components/RemoveStepModal';

type WorkspaceTab = 'stitch' | 'plan';

export default function App() {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('stitch');
  const [exportOpen, setExportOpen] = useState(false);
  const [highlightedStepUid, setHighlightedStepUid] = useState<string | null>(null);

  // Stitch state (kept outside localStorage due to large image payloads)
  const [leftSrc, setLeftSrc] = useState<string | null>(null);
  const [rightSrc, setRightSrc] = useState<string | null>(null);
  const [stitchParams, setStitchParams] = useState<StitchParams>({
    offsetX: 300,
    offsetY: 0,
    scaleB: 1,
    autoTrim: true,
  });
  const [gridTransform, setGridTransform] = useState<GridTransform>({
    ox: 0,
    oy: 0,
    scale: 1,
  });
  const [stitchedCanvas, setStitchedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [stitchedUrl, setStitchedUrl] = useState<string | null>(null);
  const [stitchedSize, setStitchedSize] = useState<{ w: number; h: number } | null>(null);
  const [tribeHints, setTribeHints] = useState<Record<string, DetectedTribeHint>>({});
  const [autoOcrStatus, setAutoOcrStatus] = useState<AutoOcrStatus | null>(null);
  const autoOcrRunRef = useRef<number>(0);

  const store = usePlannerStore(() => setExportOpen(false));

  useEffect(() => {
    return startOcrAutoPreloader();
  }, []);

  const handleCompleteStitch = (canvas: HTMLCanvasElement, gt: GridTransform) => {
    const url = canvas.toDataURL('image/png');
    setStitchedCanvas(canvas);
    setStitchedUrl(url);
    setStitchedSize({ w: canvas.width, h: canvas.height });
    setGridTransform(gt);

    const detected = analyzeTribesFromStitched(canvas, gt);
    const hintMap: Record<string, DetectedTribeHint> = {};
    detected.forEach((h) => {
      hintMap[h.id] = h;
    });
    setTribeHints(hintMap);
    store.applyDetectedTribes(detected);
    setWorkspaceTab('plan');

    // Automatically recognize tribe names in background right after cropping
    const runId = ++autoOcrRunRef.current;
    const ocrState = getOcrPreloadState();
    const canAttemptOcr =
      ocrState.cached || typeof navigator === 'undefined' || navigator.onLine !== false;
    if (canAttemptOcr) {
      setAutoOcrStatus({ running: true, done: 0, total: detected.length || 8 });
      void recognizeAllTribeNames(hintMap, canvas, gt, (done, total, baseId, name) => {
        if (autoOcrRunRef.current !== runId) return;
        setAutoOcrStatus({ running: true, done, total });
        if (name) {
          store.fillTribeNameIfEmpty(baseId, name);
        }
      })
        .catch(() => {
          // Silent fallback to manual entry when offline or CDN unreachable
        })
        .finally(() => {
          if (autoOcrRunRef.current === runId) {
            setAutoOcrStatus(null);
          }
        });
    } else {
      setAutoOcrStatus(null);
    }
  };

  const handleSkipToPlanner = () => {
    setStitchedCanvas(null);
    setStitchedUrl(null);
    setStitchedSize(null);
    setGridTransform({ ox: 0, oy: 0, scale: 1 });
    setTribeHints({});
    setWorkspaceTab('plan');
  };

  return (
    <div className="flex h-full flex-col bg-[#08101a] text-slate-100">
      {/* Three-Zone Top Navigation Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0a131f] px-3 sm:gap-8 sm:px-6">
        <span className="text-sm font-extrabold tracking-tight text-slate-100 whitespace-nowrap shrink-0 sm:text-lg">
          冰封王座<span className="hidden sm:inline">路线</span>助手
        </span>

        <nav aria-label="功能导航" className="flex items-center gap-3.5 text-xs font-semibold sm:gap-8 sm:text-sm">
          <button
            type="button"
            onClick={() => setWorkspaceTab('stitch')}
            className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
              workspaceTab === 'stitch'
                ? 'border-sky-400 text-sky-300'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            拼图对齐
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('plan')}
            className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
              workspaceTab === 'plan'
                ? 'border-sky-400 text-sky-300'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            路线规划
          </button>
        </nav>

        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          {workspaceTab === 'plan' && (
            <button
              type="button"
              onClick={() => store.setShowAllTribes((v) => !v)}
              className={`lg:hidden inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                store.showAllTribes
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-300'
              }`}
              title="切换显示全部路线或仅显示当前部落路线"
            >
              {store.showAllTribes ? (
                <Eye className="h-3.5 w-3.5 text-sky-400" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>{store.showAllTribes ? '显示全部' : '仅当前'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (workspaceTab !== 'plan') setWorkspaceTab('plan');
              setExportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0 sm:px-3.5 sm:py-2"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              导出<span className="hidden sm:inline">路线图</span>
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Area: Keep BOTH tabs mounted (cached) via CSS visibility */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className={workspaceTab === 'stitch' ? 'h-full w-full' : 'hidden'}>
          <StitchWorkspace
            visible={workspaceTab === 'stitch'}
            leftSrc={leftSrc}
            rightSrc={rightSrc}
            stitchParams={stitchParams}
            gridTransform={gridTransform}
            onImagesChange={(l, r) => {
              setLeftSrc(l);
              setRightSrc(r);
            }}
            onParamsChange={setStitchParams}
            onGridTransformChange={setGridTransform}
            onCompleteStitch={handleCompleteStitch}
            onSkipToPlanner={handleSkipToPlanner}
          />
        </div>

        <div className={workspaceTab === 'plan' ? 'flex h-full min-h-0 w-full pb-14 lg:pb-0' : 'hidden'}>
          <div className="relative min-w-0 flex-1">
            <PlannerCanvas
              visible={workspaceTab === 'plan'}
              stitchedUrl={stitchedUrl}
              stitchedSize={stitchedSize}
              gridTransform={gridTransform}
              tribes={store.tribes}
              plans={store.plans}
              globalConflicts={store.globalConflicts}
              routesByTribe={store.routesByTribe}
              activeTribeId={store.activeTribeId}
              showAllTribes={store.showAllTribes}
              routeMode={store.routeMode}
              branchAnchorUid={store.branchAnchorUid}
              highlightedStepUid={highlightedStepUid}
              onSelectActiveTribe={store.selectActiveTribe}
              onSelectScoringNode={store.selectScoringNode}
              onSelectWaypointHex={store.selectWaypointHex}
              onSelectBranchAnchor={store.setBranchAnchorUid}
            />
          </div>

          <ScorePanel
            tribes={store.tribes}
            hints={tribeHints}
            plans={store.plans}
            routesByTribe={store.routesByTribe}
            activeTribeId={store.activeTribeId}
            showAllTribes={store.showAllTribes}
            routeMode={store.routeMode}
            branchAnchorUid={store.branchAnchorUid}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            presets={store.presets}
            planLoadSeq={store.planLoadSeq}
            hasGlobalConflicts={store.globalConflicts.length > 0}
            autoOcrStatus={autoOcrStatus}
            onSelectActiveTribe={store.selectActiveTribe}
            onUpdateTribe={store.updateTribe}
            onSetMineTribe={store.setMineTribe}
            onToggleShowAllTribes={() => store.setShowAllTribes((v) => !v)}
            onChangeRouteMode={store.setRouteMode}
            onSetBranchAnchor={store.setBranchAnchorUid}
            onClearBranchAnchor={() => store.setBranchAnchorUid(null)}
            onMoveStep={store.moveStep}
            onRemoveStep={store.removeStep}
            onUpdateStepNote={store.updateStepNote}
            onUndo={store.undo}
            onRedo={store.redo}
            onClearActiveRoute={store.clearActiveRoute}
            onClearAllRoutes={store.clearAllRoutes}
            onResetMatch={store.resetMatch}
            onSavePreset={store.savePreset}
            onRenamePreset={store.renamePreset}
            onLoadPreset={store.loadPreset}
            onDeletePreset={store.deletePreset}
            onExportJson={store.exportPlanJson}
            onImportJson={store.importPlanJson}
            onHighlightStep={setHighlightedStepUid}
          />
        </div>
      </main>

      <ExportModal
        open={exportOpen}
        stitchedCanvas={stitchedCanvas}
        gridTransform={gridTransform}
        tribes={store.tribes}
        plans={store.plans}
        activeTribeId={store.activeTribeId}
        showAllTribes={store.showAllTribes}
        onSelectActiveTribe={store.selectActiveTribe}
        onClose={() => setExportOpen(false)}
      />

      <ConflictModal
        open={store.pendingConflict !== null}
        targetBaseId={store.pendingConflict?.targetBaseId}
        conflicts={store.pendingConflict?.conflicts || []}
        tribes={store.tribes}
        activeTribeId={store.activeTribeId}
        onCancel={() => store.setPendingConflict(null)}
        onConfirm={store.confirmConflictResolution}
      />

      <RemoveStepModal
        step={store.pendingRemoveStep}
        tribes={store.tribes}
        activeTribeId={store.activeTribeId}
        onCancel={() => store.setPendingRemoveStep(null)}
        onConfirm={store.confirmRemoveStep}
      />
    </div>
  );
}
