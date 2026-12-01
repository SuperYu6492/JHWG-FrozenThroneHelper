import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Download, Image as ImageIcon, Trophy, X } from 'lucide-react';
import { BASES, TribeInfo, TribePlanResult } from '../data/frozenMap';
import { GridTransform } from '../utils/imageStitcher';
import {
  ExportMode,
  buildTextReportSummary,
  renderExportBlobUrl,
} from '../utils/mapExporter';
import { copyTextToClipboard } from '../utils/clipboard';

interface ExportModalProps {
  open: boolean;
  stitchedCanvas: HTMLCanvasElement | null;
  gridTransform: GridTransform;
  tribes: Record<string, TribeInfo>;
  plans: Record<string, TribePlanResult>;
  activeTribeId: string;
  showAllTribes: boolean;
  onSelectActiveTribe: (id: string) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  stitchedCanvas,
  gridTransform,
  tribes,
  plans,
  activeTribeId,
  showAllTribes,
  onSelectActiveTribe,
  onClose,
}) => {
  const [exportMode, setExportMode] = useState<ExportMode>('scorecard');
  const [includeAll, setIncludeAll] = useState(showAllTribes);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  const objectUrlRef = useRef<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setIncludeAll(showAllTribes);
  }, [showAllTribes, open]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);

    const rafId = requestAnimationFrame(() => {
      renderExportBlobUrl({
        mode: exportMode,
        stitchedCanvas,
        gridTransform,
        tribes,
        plans,
        activeTribeId,
        showAllTribes: includeAll,
      }).then(({ url, isObjectUrl }) => {
        if (cancelled) {
          if (isObjectUrl) URL.revokeObjectURL(url);
          return;
        }
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }
        objectUrlRef.current = isObjectUrl ? url : null;
        setPreviewUrl(url);
        setRendering(false);
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [open, exportMode, includeAll, stitchedCanvas, gridTransform, tribes, plans, activeTribeId]);

  const handleDownload = () => {
    if (!previewUrl || rendering) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download =
      exportMode === 'scorecard'
        ? '冰封王座_战报预测图.png'
        : '冰封王座_进攻路线图.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (
          target?.tagName === 'BUTTON' ||
          target?.tagName === 'INPUT' ||
          target?.tagName === 'SELECT'
        ) {
          return;
        }
        e.preventDefault();
        handleDownload();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const handleCopySummary = async () => {
    const summary = buildTextReportSummary(tribes, plans, activeTribeId, includeAll);
    await copyTextToClipboard(summary);
    setCopiedText(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedText(false);
    }, 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1825] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <h2 id="export-modal-title" className="text-base font-bold text-slate-100">
            导出高清路线图
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="关闭导出窗口"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-800/80 bg-[#0a131f] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Two Export Options */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setExportMode('pure')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                exportMode === 'pure'
                  ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              方案一：纯净路线图
            </button>
            <button
              type="button"
              onClick={() => setExportMode('scorecard')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                exportMode === 'scorecard'
                  ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              方案二：战报得分图
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={includeAll}
              onChange={(e) => setIncludeAll(e.target.checked)}
              className="h-4 w-4 rounded accent-sky-400"
            />
            <span>包含全部已规划部落的路线</span>
          </label>
        </div>

        {/* Quick Active Tribe Dropdown Switcher */}
        {(() => {
          const selectedBase = BASES.find((b) => b.id === activeTribeId);
          const selectedInfo = tribes[activeTribeId];
          const selectedColor = selectedInfo?.color || selectedBase?.defaultColor || '#38BDF8';
          const selectedPlan = plans[activeTribeId];
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0b1522] px-5 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <label
                  htmlFor="export-active-tribe-select"
                  className="shrink-0 text-xs font-semibold text-slate-400 whitespace-nowrap"
                >
                  当前部落：
                </label>
                <div className="relative flex min-w-[180px] max-w-xs flex-1 items-center">
                  <span
                    className="pointer-events-none absolute left-2.5 h-2.5 w-2.5 rounded-full border border-white/20"
                    style={{ backgroundColor: selectedColor }}
                  />
                  <select
                    id="export-active-tribe-select"
                    value={activeTribeId}
                    onChange={(e) => onSelectActiveTribe(e.target.value)}
                    className="w-full appearance-none rounded-lg border border-slate-700 bg-slate-900 py-1.5 pl-7 pr-8 text-xs font-semibold text-slate-100 transition-colors hover:border-slate-500 focus:border-sky-400 focus:outline-none"
                  >
                    {BASES.map((base) => {
                      const info = tribes[base.id];
                      const plan = plans[base.id];
                      const name = info?.name?.trim()
                        ? `${base.pos} · ${info.name.trim()}`
                        : `${base.pos}大本营`;
                      const mineTag = info?.isMine ? ' [我方]' : '';
                      const scoreTag =
                        (plan?.legs.length || 0) > 0 ? ` (${plan.score}分)` : '';
                      return (
                        <option
                          key={base.id}
                          value={base.id}
                          className="bg-slate-900 text-slate-100"
                        >
                          {name}
                          {mineTag}
                          {scoreTag}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
                </div>
              </div>

              {selectedPlan && (
                <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-400">
                  <span>
                    预测得分{' '}
                    <strong className="font-mono-num text-slate-200">
                      {selectedPlan.score}
                    </strong>
                  </span>
                  {selectedPlan.legs.length > 0 && (
                    <span>· {selectedPlan.legs.length} 步路线</span>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        <div className="relative flex-1 overflow-auto bg-[#070d15] p-4 text-center">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="导出预览图"
              className={`mx-auto max-h-[58vh] rounded-lg border border-slate-800 object-contain shadow-lg transition-opacity ${
                rendering ? 'opacity-60' : 'opacity-100'
              }`}
            />
          )}
          <p className="mt-2.5 text-xs text-slate-400">
            电脑端可直接点击下方下载；手机端或微信内也可长按上方预览图片直接保存相册。
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            返回修改
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              copiedText
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {copiedText ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedText ? '已复制战报' : '复制文字战报'}
          </button>
          <button
            type="button"
            disabled={!previewUrl || rendering}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            下载 PNG 图片
          </button>
        </div>
      </div>
    </div>
  );
};
