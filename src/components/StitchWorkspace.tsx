import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  Eye,
  Grid as GridIcon,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BASES, NODES } from '../data/frozenMap';
import {
  GridTransform,
  StitchParams,
  autoAlignImages,
  autoCalibrateGridOnCanvas,
  fileToDataUrl,
  loadImageFromSrc,
  renderStitchedCanvas,
} from '../utils/imageStitcher';

interface StitchWorkspaceProps {
  leftSrc: string | null;
  rightSrc: string | null;
  stitchParams: StitchParams;
  gridTransform: GridTransform;
  onImagesChange: (left: string | null, right: string | null) => void;
  onParamsChange: (params: StitchParams) => void;
  onGridTransformChange: (gt: GridTransform) => void;
  onCompleteStitch: (canvas: HTMLCanvasElement, gt: GridTransform) => void;
  onSkipToPlanner: () => void;
}

const SAMPLE_LEFT = `${import.meta.env.BASE_URL}assets/aistudio/ScreenShot_2026-11-29_191120_688_6758156d.png`;
const SAMPLE_RIGHT = `${import.meta.env.BASE_URL}assets/aistudio/ScreenShot_2026-11-29_191136_959_85e0e606.png`;

export const StitchWorkspace: React.FC<StitchWorkspaceProps> = ({
  leftSrc,
  rightSrc,
  stitchParams,
  gridTransform,
  onImagesChange,
  onParamsChange,
  onGridTransformChange,
  onCompleteStitch,
  onSkipToPlanner,
}) => {
  const [imgA, setImgA] = useState<HTMLImageElement | null>(null);
  const [imgB, setImgB] = useState<HTMLImageElement | null>(null);
  const [nudgeStep, setNudgeStep] = useState<1 | 5 | 10>(5);
  const [dragTarget, setDragTarget] = useState<'imageB' | 'grid'>('imageB');
  const [showGridOverlay, setShowGridOverlay] = useState(true);
  const [translucentB, setTranslucentB] = useState(false);
  const [comparingA, setComparingA] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stitchedRef = useRef<HTMLCanvasElement | null>(null);
  const previewRafRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    initOx: number;
    initOy: number;
    scaleRatio: number;
  } | null>(null);

  // Load left & right images when URLs change
  useEffect(() => {
    let cancelled = false;
    if (!leftSrc) {
      setImgA(null);
      return;
    }
    loadImageFromSrc(leftSrc)
      .then((im) => {
        if (!cancelled) setImgA(im);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('左侧图片加载失败，请重新选择');
      });
    return () => {
      cancelled = true;
    };
  }, [leftSrc]);

  useEffect(() => {
    let cancelled = false;
    if (!rightSrc) {
      setImgB(null);
      return;
    }
    loadImageFromSrc(rightSrc)
      .then((im) => {
        if (!cancelled) setImgB(im);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('右侧图片加载失败，请重新选择');
      });
    return () => {
      cancelled = true;
    };
  }, [rightSrc]);

  // Run auto-alignment once both images are freshly loaded
  const runAutoAlign = (a: HTMLImageElement, b: HTMLImageElement) => {
    setBusy(true);
    setErrorMsg(null);
    requestAnimationFrame(() => {
      try {
        const aligned = autoAlignImages(a, b);
        onParamsChange(aligned);
        const stitched = renderStitchedCanvas(a, b, aligned);
        stitchedRef.current = stitched;
        const gt = autoCalibrateGridOnCanvas(stitched);
        onGridTransformChange(gt);
      } catch {
        setErrorMsg('自动对齐失败，请手动拖动或微调偏移');
      } finally {
        setBusy(false);
      }
    });
  };

  // Re-calibrate only the 23-node grid overlay while preserving current stitchParams
  const runGridAutoCalibrateOnly = () => {
    if (!imgA || !imgB) return;
    setBusy(true);
    setErrorMsg(null);
    requestAnimationFrame(() => {
      try {
        const clean = renderStitchedCanvas(imgA, imgB, stitchParams);
        stitchedRef.current = clean;
        onGridTransformChange(autoCalibrateGridOnCanvas(clean));
      } catch {
        setErrorMsg('网格重吸附失败，请手动拖动微调');
      } finally {
        setBusy(false);
      }
    });
  };

  // Trigger auto-align whenever a new pair is loaded
  const lastPairRef = useRef<string>('');
  useEffect(() => {
    if (!imgA || !imgB || !leftSrc || !rightSrc) return;
    const key = `${leftSrc.length}:${leftSrc.slice(-48)}|${rightSrc.length}:${rightSrc.slice(-48)}`;
    if (lastPairRef.current === key) return;
    lastPairRef.current = key;
    runAutoAlign(imgA, imgB);
  }, [imgA, imgB, leftSrc, rightSrc]);

  // Coalesce preview canvas redraws with requestAnimationFrame during rapid drags
  useEffect(() => {
    if (!imgA || !imgB) return;
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
    }
    previewRafRef.current = requestAnimationFrame(() => {
      previewRafRef.current = null;
      const displayStitched = renderStitchedCanvas(imgA, imgB, stitchParams, {
        opacityB: translucentB ? 0.65 : 1,
        showBoxB: dragTarget === 'imageB' || translucentB,
      });
      if (!translucentB && dragTarget !== 'imageB') {
        stitchedRef.current = displayStitched;
      }

      const preview = previewCanvasRef.current;
      if (!preview) return;
      preview.width = displayStitched.width;
      preview.height = displayStitched.height;
      const ctx = preview.getContext('2d')!;
      ctx.clearRect(0, 0, preview.width, preview.height);

      if (comparingA) {
        ctx.fillStyle = '#08101a';
        ctx.fillRect(0, 0, preview.width, preview.height);
        const ax = stitchParams.offsetX < 0 ? -stitchParams.offsetX : 0;
        const ay = stitchParams.offsetY < 0 ? -stitchParams.offsetY : 0;
        ctx.drawImage(imgA, ax, ay);
      } else {
        ctx.drawImage(displayStitched, 0, 0);
      }

      if (showGridOverlay) {
        ctx.save();
        BASES.forEach((b) => {
          const x = gridTransform.ox + b.x * gridTransform.scale;
          const y = gridTransform.oy + b.y * gridTransform.scale;
          const r = 20 * gridTransform.scale;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.strokeStyle = b.defaultColor;
          ctx.lineWidth = Math.max(2, 2.6 * gridTransform.scale);
          ctx.stroke();

          ctx.fillStyle = 'rgba(8, 16, 26, 0.85)';
          ctx.fillRect(
            x - 16 * gridTransform.scale,
            y - 9 * gridTransform.scale,
            32 * gridTransform.scale,
            18 * gridTransform.scale,
          );
          ctx.fillStyle = '#f8fafc';
          ctx.font = `700 ${Math.round(11 * gridTransform.scale)}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.pos, x, y);
        });

        NODES.forEach((n) => {
          const x = gridTransform.ox + n.x * gridTransform.scale;
          const y = gridTransform.oy + n.y * gridTransform.scale;
          const r = (n.id === 'throne' ? 24 : n.type === 'tower' ? 18 : 14) * gridTransform.scale;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.strokeStyle = n.id === 'throne' ? '#FBBF24' : 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = Math.max(1.5, 2 * gridTransform.scale);
          ctx.setLineDash([4, 3]);
          ctx.stroke();
        });
        ctx.restore();
      }
    });

    return () => {
      if (previewRafRef.current !== null) {
        cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = null;
      }
    };
  }, [imgA, imgB, stitchParams, gridTransform, showGridOverlay, comparingA, translucentB, dragTarget]);

  const handleUpload = async (side: 'left' | 'right', file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const url = await fileToDataUrl(file);
      if (side === 'left') onImagesChange(url, rightSrc);
      else onImagesChange(leftSrc, url);
    } catch {
      setErrorMsg('读取图片失败，请重试');
    }
  };

  const handleLoadSamples = () => {
    setErrorMsg(null);
    lastPairRef.current = '';
    onImagesChange(SAMPLE_LEFT, SAMPLE_RIGHT);
  };

  const handleSwapImages = () => {
    if (!leftSrc && !rightSrc) return;
    setErrorMsg(null);
    lastPairRef.current = '';
    onImagesChange(rightSrc, leftSrc);
  };

  const handleResetCalibration = () => {
    if (dragTarget === 'imageB') {
      onParamsChange({
        ...stitchParams,
        offsetX: imgA ? Math.round(imgA.naturalWidth * 0.45) : 300,
        offsetY: 0,
        scaleB: 1,
      });
    } else if (imgA && imgB) {
      runGridAutoCalibrateOnly();
    } else {
      onGridTransformChange({ ox: 0, oy: 0, scale: 1 });
    }
  };

  const applyNudge = (dx: number, dy: number) => {
    if (dragTarget === 'imageB') {
      onParamsChange({
        ...stitchParams,
        offsetX: stitchParams.offsetX + dx,
        offsetY: stitchParams.offsetY + dy,
      });
    } else {
      onGridTransformChange({
        ...gridTransform,
        ox: gridTransform.ox + dx,
        oy: gridTransform.oy + dy,
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const scaleRatio = canvas.width / Math.max(1, rect.width);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      initOx: dragTarget === 'imageB' ? stitchParams.offsetX : gridTransform.ox,
      initOy: dragTarget === 'imageB' ? stitchParams.offsetY : gridTransform.oy,
      scaleRatio,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragStateRef.current;
    if (!ds || !ds.active) return;
    const dx = Math.round((e.clientX - ds.startX) * ds.scaleRatio);
    const dy = Math.round((e.clientY - ds.startY) * ds.scaleRatio);
    if (dragTarget === 'imageB') {
      onParamsChange({
        ...stitchParams,
        offsetX: ds.initOx + dx,
        offsetY: ds.initOy + dy,
      });
    } else {
      onGridTransformChange({
        ...gridTransform,
        ox: ds.initOx + dx,
        oy: ds.initOy + dy,
      });
    }
  };

  const handlePointerUp = () => {
    if (dragStateRef.current) dragStateRef.current.active = false;
  };

  const handleConfirm = () => {
    if (!imgA || !imgB) return;
    const stitched = renderStitchedCanvas(imgA, imgB, stitchParams);
    stitchedRef.current = stitched;
    onCompleteStitch(stitched, gridTransform);
  };

  const ready = Boolean(imgA && imgB);

  return (
    <div className="h-full overflow-y-auto px-4 py-4 md:px-6 md:py-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Intro & Quick Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-800/80 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              双图上传与自动拼接对齐
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              上传左右两张冰封王座截图，自动计算重叠区域并对齐 23 个战略据点坐标。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(leftSrc || rightSrc) && (
              <button
                type="button"
                onClick={handleSwapImages}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-sky-400" />
                左右图互换
              </button>
            )}
            <button
              type="button"
              onClick={handleLoadSamples}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              加载示例截图体验
            </button>
            <button
              type="button"
              onClick={onSkipToPlanner}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
            >
              跳过拼图，直接用矢量底板规划
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Dual Upload Dropzones */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="group relative flex cursor-pointer items-center gap-4 rounded-xl border border-slate-800 bg-[#0f1b29] p-3.5 transition-colors hover:border-sky-500/50">
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleUpload('left', e.target.files?.[0])}
            />
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700/80 bg-slate-900">
              {leftSrc ? (
                <img src={leftSrc} alt="左侧地图截图" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="h-6 w-6 text-slate-500 group-hover:text-sky-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <span>左侧截图（图 A）</span>
                {leftSrc && <span className="text-xs font-medium text-emerald-400">已载入</span>}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                点击选择包含左上、左中、左下大本营的截图
              </p>
            </div>
            <Upload className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-sky-400" />
          </label>

          <label className="group relative flex cursor-pointer items-center gap-4 rounded-xl border border-slate-800 bg-[#0f1b29] p-3.5 transition-colors hover:border-sky-500/50">
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleUpload('right', e.target.files?.[0])}
            />
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700/80 bg-slate-900">
              {rightSrc ? (
                <img src={rightSrc} alt="右侧地图截图" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="h-6 w-6 text-slate-500 group-hover:text-sky-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <span>右侧截图（图 B）</span>
                {rightSrc && <span className="text-xs font-medium text-emerald-400">已载入</span>}
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                点击选择包含右上、右中、右下大本营的截图
              </p>
            </div>
            <Upload className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-sky-400" />
          </label>
        </div>

        {/* Stitched Preview + Calibration Controls */}
        {ready ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px]">
            {/* Preview Canvas */}
            <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0c1623] p-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  {busy
                    ? '正在自动计算重叠区域与节点锚点...'
                    : `可直接拖动预览画面微调${dragTarget === 'imageB' ? '图 B 拼接位置' : '23 节点网格坐标'}`}
                </span>
                <span className="font-mono-num text-slate-300">
                  偏移 X:{stitchParams.offsetX} · Y:{stitchParams.offsetY}
                </span>
              </div>

              <div className="relative flex min-h-[340px] max-h-[62vh] items-center justify-center overflow-hidden rounded-lg bg-[#070d15]">
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="max-h-[60vh] max-w-full touch-none cursor-grab active:cursor-grabbing object-contain"
                />
              </div>
            </div>

            {/* Calibration Sidebar */}
            <aside className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0f1b29] p-4">
              <div className="space-y-4">
                {/* Drag Mode Switch */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    拖动 / 微调对象
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
                    <button
                      type="button"
                      onClick={() => setDragTarget('imageB')}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        dragTarget === 'imageB'
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      对齐图 B 位置
                    </button>
                    <button
                      type="button"
                      onClick={() => setDragTarget('grid')}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        dragTarget === 'grid'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      校准网格锚点
                    </button>
                  </div>
                </div>

                {/* Directional Nudge Pad */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">像素微调</span>
                    <div className="flex items-center gap-1 rounded bg-slate-900 p-0.5">
                      {([1, 5, 10] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setNudgeStep(s)}
                          className={`rounded px-2 py-0.5 font-mono-num text-[11px] font-semibold transition-colors ${
                            nudgeStep === s
                              ? 'bg-slate-700 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {s}px
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div />
                    <button
                      type="button"
                      onClick={() => applyNudge(0, -nudgeStep)}
                      className="flex h-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                      aria-label="向上微调"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <div />
                    <button
                      type="button"
                      onClick={() => applyNudge(-nudgeStep, 0)}
                      className="flex h-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                      aria-label="向左微调"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (!imgA || !imgB) return;
                        if (dragTarget === 'grid') runGridAutoCalibrateOnly();
                        else runAutoAlign(imgA, imgB);
                      }}
                      className="flex h-10 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
                      title={
                        dragTarget === 'grid'
                          ? '仅重吸附 23 节点网格（保留拼图偏移）'
                          : '重新自动对齐图 A/B 与网格'
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyNudge(nudgeStep, 0)}
                      className="flex h-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                      aria-label="向右微调"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <div />
                    <button
                      type="button"
                      onClick={() => applyNudge(0, nudgeStep)}
                      className="flex h-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                      aria-label="向下微调"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <div />
                  </div>
                </div>

                {/* Scale Calibration */}
                <div className="space-y-2.5 border-t border-slate-800 pt-3">
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-300">
                      <span>{dragTarget === 'imageB' ? '图 B 缩放校正' : '节点网格缩放'}</span>
                      <span className="font-mono-num text-slate-400">
                        {dragTarget === 'imageB'
                          ? `${Math.round(stitchParams.scaleB * 100)}%`
                          : `${Math.round(gridTransform.scale * 100)}%`}
                      </span>
                    </div>
                    {dragTarget === 'imageB' ? (
                      <input
                        type="range"
                        min={85}
                        max={115}
                        step={0.5}
                        value={stitchParams.scaleB * 100}
                        onChange={(e) =>
                          onParamsChange({
                            ...stitchParams,
                            scaleB: Number(e.target.value) / 100,
                          })
                        }
                        className="w-full accent-sky-400"
                      />
                    ) : (
                      <input
                        type="range"
                        min={50}
                        max={140}
                        step={0.5}
                        value={gridTransform.scale * 100}
                        onChange={(e) =>
                          onGridTransformChange({
                            ...gridTransform,
                            scale: Number(e.target.value) / 100,
                          })
                        }
                        className="w-full accent-amber-400"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onPointerDown={() => setComparingA(true)}
                      onPointerUp={() => setComparingA(false)}
                      onPointerLeave={() => setComparingA(false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      按住看图 A
                    </button>
                    <button
                      type="button"
                      onClick={() => setTranslucentB((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap ${
                        translucentB
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                          : 'border-slate-700 bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      {translucentB ? '取消透视' : '半透明图 B'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGridOverlay((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap ${
                        showGridOverlay
                          ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                          : 'border-slate-700 bg-slate-800/70 text-slate-300'
                      }`}
                    >
                      <GridIcon className="h-3.5 w-3.5" />
                      {showGridOverlay ? '隐藏锚点' : '显示锚点'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResetCalibration}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {dragTarget === 'imageB' ? '重置偏移' : '仅重吸附网格'}
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={stitchParams.autoTrim}
                      onChange={(e) =>
                        onParamsChange({ ...stitchParams, autoTrim: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-600 accent-sky-400"
                    />
                    <span>自动裁除上下不齐黑边</span>
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                完成拼接，进入路线规划
              </button>
            </aside>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0b1420] px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-300">
              请先选择左侧与右侧两张冰封王座截图，系统将自动拼接并识别部落阵营颜色与当前位置。
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              提示：两张截图只需保证中间冰封王座区域有所重叠即可，右下角图例遮挡将在合成时自动规避。
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
