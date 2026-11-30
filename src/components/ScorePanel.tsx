import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  GitBranch,
  MapPin,
  Palette,
  Pencil,
  Redo2,
  RotateCcw,
  Route as RouteIcon,
  Save,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  BASES,
  RouteMode,
  RouteStep,
  TRIBE_PALETTE,
  TribeInfo,
  TribePlanResult,
  getEntityLabel,
  getEntityScore,
} from '../data/frozenMap';
import { DetectedTribeHint } from '../utils/imageStitcher';
import { TacticalPreset } from '../hooks/usePlannerStore';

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
  onSelectActiveTribe: (id: string) => void;
  onUpdateTribe: (id: string, patch: Partial<TribeInfo>) => void;
  onSetMineTribe: (id: string) => void;
  onToggleShowAllTribes: () => void;
  onChangeRouteMode: (mode: RouteMode) => void;
  onSetBranchAnchor: (uid: string | null) => void;
  onClearBranchAnchor: () => void;
  onMoveStep: (uid: string, dir: 'up' | 'down') => void;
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
  const [openPaletteId, setOpenPaletteId] = useState<string | null>(null);
  const [resetMenuOpen, setResetMenuOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [presetsExpanded, setPresetsExpanded] = useState(false);
  const [keepTribeNamesOnLoad, setKeepTribeNamesOnLoad] = useState(true);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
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

  useEffect(() => {
    if (prevTribeRef.current !== activeTribeId) {
      prevTribeRef.current = activeTribeId;
      prevStepsLenRef.current = activeSteps.length;
      return;
    }
    if (activeSteps.length > prevStepsLenRef.current) {
      setTab('steps');
    }
    prevStepsLenRef.current = activeSteps.length;
  }, [activeSteps.length, activeTribeId]);

  // Close color palette when clicking outside or pressing Escape
  useEffect(() => {
    if (!openPaletteId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-palette-container="true"]')) {
        setOpenPaletteId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPaletteId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openPaletteId]);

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

  const showNotice = (text: string, ok = true) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setFeedbackMsg({ text, ok });
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 2400);
  };

  const handleDownloadJson = () => {
    try {
      const json = onExportJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `冰封王座战术方案_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showNotice('已导出配置 JSON');
    } catch {
      showNotice('导出失败，请重试', false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const ok = onImportJson(text);
      showNotice(ok ? '已导入配置方案' : '配置格式无效，导入失败', ok);
    } catch {
      showNotice('读取文件失败', false);
    }
  };

  const handleCopyConfigText = async () => {
    try {
      const json = onExportJson();
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = json;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showNotice('已复制配置文本，可直接发送给同盟或跨设备导入');
    } catch {
      showNotice('复制失败，请改用导出 JSON 文件', false);
    }
  };

  const handlePasteImport = () => {
    if (!pasteText.trim()) return;
    const ok = onImportJson(pasteText.trim());
    if (ok) {
      setPasteOpen(false);
      setPasteText('');
      showNotice('已从文本导入配置方案');
    } else {
      showNotice('配置格式无效，请检查是否粘贴完整', false);
    }
  };

  const commitPresetRename = (slot: number) => {
    if (editingName.trim()) {
      onRenamePreset(slot, editingName.trim());
    }
    setEditingSlot(null);
    setEditingName('');
  };

  const panelBody = (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3.5">
      {/* Routing Controls (Always at top of sidebar) */}
      <div className="space-y-2 rounded-xl border border-slate-800/90 bg-[#0b1522] p-3">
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
            disabled={activeSteps.length === 0}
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

      {/* Unified Sub-Tabs: 部落录入与配色 vs 推进步骤 */}
      <div className="flex items-center gap-1 border-b border-slate-800 pb-1">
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
        <div className="flex-1 space-y-2">
          {BASES.map((base) => {
            const info = tribes[base.id];
            const col = info?.color || base.defaultColor;
            const isActive = base.id === activeTribeId;
            const hint = hints[base.id];
            const paletteOpen = openPaletteId === base.id;

            return (
              <div
                key={base.id}
                onClick={() => onSelectActiveTribe(base.id)}
                className={`cursor-pointer rounded-xl border p-2.5 transition-colors ${
                  isActive
                    ? 'border-sky-500/70 bg-[#122234]'
                    : 'border-slate-800/80 bg-[#0b1522] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  {/* Color Swatch */}
                  <div
                    className="relative"
                    data-palette-container="true"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenPaletteId(paletteOpen ? null : base.id)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 bg-slate-900"
                      title="切换部落颜色"
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/30"
                        style={{ backgroundColor: col }}
                      />
                    </button>
                    {paletteOpen && (
                      <div className="absolute left-0 top-8 z-30 flex w-40 flex-wrap gap-1.5 rounded-xl border border-slate-700 bg-[#122234] p-2 shadow-xl">
                        <div className="flex w-full items-center gap-1 text-[10px] text-slate-400">
                          <Palette className="h-3 w-3" />
                          路线配色
                        </div>
                        {TRIBE_PALETTE.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => {
                              onUpdateTribe(base.id, { color: c });
                              setOpenPaletteId(null);
                            }}
                            className={`h-5 w-5 rounded-full border ${
                              col.toUpperCase() === c.toUpperCase()
                                ? 'border-white ring-2 ring-sky-400'
                                : 'border-white/20'
                            }`}
                            style={{ backgroundColor: c }}
                            aria-label={`选择颜色 ${c}`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <span className="w-7 shrink-0 text-xs font-bold text-slate-300">
                    {base.pos}
                  </span>

                  <input
                    type="text"
                    value={info?.name || ''}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateTribe(base.id, { name: e.target.value })}
                    placeholder="输入区服+部落名"
                    className="min-w-0 flex-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetMineTribe(base.id);
                    }}
                    className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold shrink-0 ${
                      info?.isMine
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-800/60 text-slate-400 hover:text-slate-200'
                    }`}
                    title="设为我方大本营"
                  >
                    <MapPin className="h-3 w-3" />
                    {info?.isMine ? '我方' : '设我'}
                  </button>
                </div>

                {/* Cropped nameplate thumbnail from stitched map if available */}
                {hint?.thumbnailUrl && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-7 w-32 shrink-0 overflow-hidden rounded border border-slate-700/70 bg-[#070d15]">
                      <img
                        src={hint.thumbnailUrl}
                        alt={`${base.pos}大本营截图`}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">截图识别参考</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 space-y-1.5">
          {activeSteps.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 px-3 py-5 text-center text-xs leading-relaxed text-slate-400">
              点击地图上的<strong className="text-slate-200">建筑节点</strong>，系统将从我方最近节点连线并自动算分；
              如需绕路，先点击岔路上的<strong className="text-sky-300">普通六边形空地格</strong>设拐点，再点目标节点。
            </div>
          ) : (
            activeSteps.map((step, idx) => {
              const leg = activePlan?.legs.find((l) => l.stepUid === step.uid);
              const isNode = step.kind === 'node' && step.targetId;
              const title = isNode
                ? getEntityLabel(step.targetId!, tribes)
                : `绕路拐点 (${step.cell[0]},${step.cell[1]})`;
              const pts = isNode ? getEntityScore(step.targetId!) : 0;
              const isBranchedHere = branchAnchorUid === step.uid;

              return (
                <div
                  key={step.uid}
                  onMouseEnter={() => onHighlightStep?.(step.uid)}
                  onMouseLeave={() => onHighlightStep?.(null)}
                  className={`space-y-1.5 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                    isBranchedHere
                      ? 'border-amber-400/50 bg-amber-400/5'
                      : 'border-slate-800/80 bg-slate-900/70 hover:border-sky-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-num text-[11px] font-bold ${
                          step.mode === 'direct'
                            ? 'border border-dashed bg-[#06101c]'
                            : 'text-slate-950'
                        }`}
                        style={
                          step.mode === 'direct'
                            ? { borderColor: activeColor, color: activeColor }
                            : { backgroundColor: isNode ? activeColor : '#64748b' }
                        }
                      >
                        {leg?.orderIndex ?? (step.mode === 'direct' ? '临' : '·')}
                      </span>
                      <span className="truncate font-medium text-slate-200">{title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {step.mode === 'direct' ? (
                        <span className="mr-0.5 text-[11px] font-medium text-sky-400">
                          临时
                        </span>
                      ) : isNode ? (
                        <span className="mr-0.5 font-mono-num font-semibold text-emerald-400">
                          +{pts}
                        </span>
                      ) : (
                        <span className="mr-0.5 text-[11px] text-slate-500">第{idx + 1}步</span>
                      )}

                      <button
                        type="button"
                        onClick={() => onSetBranchAnchor(isBranchedHere ? null : step.uid)}
                        className={`rounded p-1 transition-colors ${
                          isBranchedHere
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'text-slate-500 hover:bg-slate-800 hover:text-amber-300'
                        }`}
                        title={isBranchedHere ? '取消分叉' : '从此处分叉'}
                        aria-label="从此步骤分叉"
                      >
                        <GitBranch className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveStep(step.uid, 'up')}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-25"
                        title="上移顺序"
                        aria-label="上移步骤"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeSteps.length - 1}
                        onClick={() => onMoveStep(step.uid, 'down')}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-25"
                        title="下移顺序"
                        aria-label="下移步骤"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveStep(step.uid)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                        title="删除该步骤"
                        aria-label="删除该步骤"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={24}
                    value={step.note || ''}
                    onChange={(e) => onUpdateStepNote(step.uid, e.target.value)}
                    placeholder="添加路线标注（如：一队主攻 / 佯攻）"
                    className="w-full rounded-md border border-slate-800 bg-[#08101a]/90 px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Compact Tactical Presets & JSON Config Bar */}
      <div className="shrink-0 rounded-xl border border-slate-800/90 bg-[#0b1522]">
        <button
          type="button"
          onClick={() => setPresetsExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <span className="inline-flex items-center gap-1.5">
            <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
            战术预案存档 & 配置导入导出
          </span>
          {presetsExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {presetsExpanded && (
          <div className="space-y-2 border-t border-slate-800/80 px-3 py-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
              <input
                type="checkbox"
                checked={keepTribeNamesOnLoad}
                onChange={(e) => setKeepTribeNamesOnLoad(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 accent-sky-400"
              />
              <span>载入预案时保留当前部落名称</span>
            </label>

            <div className="space-y-1.5">
              {[0, 1, 2].map((slot) => {
                const preset = presets[slot];
                const isEditing = editingSlot === slot;
                const timeLabel = preset
                  ? new Date(preset.updatedAt).toLocaleTimeString('zh-CN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '空槽位';
                return (
                  <div
                    key={slot}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/75 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      {isEditing ? (
                        <div className="flex min-w-0 flex-1 items-center gap-1">
                          <input
                            type="text"
                            maxLength={14}
                            value={editingName}
                            autoFocus
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitPresetRename(slot);
                              if (e.key === 'Escape') setEditingSlot(null);
                            }}
                            className="min-w-0 flex-1 rounded border border-sky-400 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitPresetRename(slot)}
                            className="rounded p-0.5 text-emerald-400 hover:bg-slate-800"
                            aria-label="保存名称"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="truncate font-semibold text-slate-200">
                            {preset ? preset.name : `预案 ${slot + 1}`}
                          </span>
                          {preset && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSlot(slot);
                                setEditingName(preset.name);
                              }}
                              className="rounded p-0.5 text-slate-500 hover:text-sky-300 shrink-0"
                              title="重命名预案"
                              aria-label="重命名预案"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </button>
                          )}
                          <span className="shrink-0 font-mono-num text-[10px] text-slate-500">
                            {timeLabel}
                          </span>
                        </>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSavePreset(slot);
                            showNotice(`已存入${preset ? preset.name : `预案 ${slot + 1}`}`);
                          }}
                          className="inline-flex items-center gap-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 font-medium text-sky-300 hover:bg-sky-500/25"
                        >
                          <Save className="h-3 w-3" />
                          保存
                        </button>
                        {preset && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onLoadPreset(slot, keepTribeNamesOnLoad);
                                showNotice(`已载入${preset.name}`);
                              }}
                              className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-300 hover:bg-emerald-500/25"
                            >
                              载入
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePreset(slot);
                                showNotice(`已清空${preset.name}`);
                              }}
                              className="rounded p-0.5 text-slate-500 hover:text-rose-300"
                              aria-label={`清除预案 ${slot + 1}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3 w-3" />
                导出文件
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                <Upload className="h-3 w-3" />
                导入文件
              </button>
              <button
                type="button"
                onClick={handleCopyConfigText}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                <Copy className="h-3 w-3" />
                复制配置
              </button>
              <button
                type="button"
                onClick={() => {
                  setPasteOpen((v) => !v);
                  setResetMenuOpen(false);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium whitespace-nowrap ${
                  pasteOpen
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                    : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <ClipboardPaste className="h-3 w-3" />
                粘贴导入
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="sr-only"
              />
            </div>

            {pasteOpen && (
              <div className="space-y-1.5 rounded-lg border border-slate-700 bg-slate-900/90 p-2">
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="粘贴之前复制的配置 JSON 文本..."
                  className="w-full resize-none rounded border border-slate-700 bg-[#08101a] p-1.5 font-mono-num text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <div className="flex justify-end gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setPasteOpen(false);
                      setPasteText('');
                    }}
                    className="rounded border border-slate-700 px-2.5 py-1 text-slate-300 hover:bg-slate-800"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={!pasteText.trim()}
                    onClick={handlePasteImport}
                    className="rounded bg-sky-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    确认导入
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setResetMenuOpen((v) => !v);
                setPasteOpen(false);
              }}
              className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/5 py-1.5 text-[11px] font-medium text-rose-300/90 hover:bg-rose-500/15"
            >
              <RotateCcw className="h-3 w-3" />
              重置为空白配置（新开一局）
            </button>

            {resetMenuOpen && (
              <div className="space-y-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px]">
                <div className="flex items-center justify-between text-rose-200">
                  <span className="font-semibold">选择重置范围</span>
                  <button
                    type="button"
                    onClick={() => setResetMenuOpen(false)}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    取消
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!hasAnySteps}
                    onClick={() => {
                      onClearAllRoutes();
                      setResetMenuOpen(false);
                      showNotice('已清空全部路线');
                    }}
                    className="rounded-md border border-slate-700 bg-slate-900/90 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-35"
                  >
                    仅清全部路线
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetMatch();
                      setResetMenuOpen(false);
                      showNotice('已重置为空白配置');
                    }}
                    className="rounded-md bg-rose-500/85 py-1.5 font-semibold text-white hover:bg-rose-500"
                  >
                    全部重置(含名)
                  </button>
                </div>
              </div>
            )}

            {feedbackMsg && (
              <p
                className={`text-center text-[11px] font-medium ${
                  feedbackMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {feedbackMsg.text}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Unified Right Sidebar */}
      <aside className="hidden lg:flex w-80 xl:w-[340px] shrink-0 flex-col border-l border-slate-800/90 bg-[#0d1825]">
        {panelBody}
      </aside>

      {/* Mobile Compact Bottom Bar + Expandable Drawer */}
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
              {activeLabel} · 部落与步骤
            </span>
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
              onClick={() => onChangeRouteMode(routeMode === 'grid' ? 'direct' : 'grid')}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-2 text-xs font-semibold text-sky-300 whitespace-nowrap"
            >
              {routeMode === 'grid' ? '寻路' : '直连'}
            </button>
          </div>
        </div>

        {mobileExpanded && (
          <div className="max-h-[60vh] overflow-y-auto border-t border-slate-800">
            {panelBody}
          </div>
        )}
      </div>
    </>
  );
};
