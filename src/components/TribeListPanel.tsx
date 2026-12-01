import React, { useEffect, useState } from 'react';
import { MapPin, Palette } from 'lucide-react';
import { BASES, TRIBE_PALETTE, TribeInfo } from '../data/frozenMap';
import { DetectedTribeHint } from '../utils/imageStitcher';
import {
  OcrPreloadState,
  getOcrPreloadState,
  subscribeOcrPreloadState,
} from '../utils/tribeOcr';

interface TribePowerInputProps {
  power?: number;
  onChange: (power: number | undefined) => void;
}

const TribePowerInput: React.FC<TribePowerInputProps> = ({ power, onChange }) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => (power !== undefined ? String(power) : ''));

  useEffect(() => {
    if (!focused) {
      setDraft(power !== undefined ? String(power) : '');
    }
  }, [power, focused]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9.]/g, '');
    const dotIdx = raw.indexOf('.');
    const sanitized =
      dotIdx >= 0 ? `${raw.slice(0, dotIdx + 1)}${raw.slice(dotIdx + 1).replace(/\./g, '')}` : raw;
    setDraft(sanitized);

    if (sanitized === '') {
      onChange(undefined);
      return;
    }
    const parsed = Number(sanitized);
    if (Number.isFinite(parsed) && parsed >= 0 && !sanitized.endsWith('.')) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (draft === '' || draft === '.') {
      setDraft('');
      onChange(undefined);
      return;
    }
    const parsed = Number(draft);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setDraft(String(parsed));
      onChange(parsed);
    } else {
      setDraft(power !== undefined ? String(power) : '');
    }
  };

  return (
    <div
      className="relative flex w-[68px] shrink-0 items-center"
      onClick={(e) => e.stopPropagation()}
    >
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onChange={handleInputChange}
        placeholder="战力"
        aria-label="部落战力（M）"
        className="w-full rounded-md border border-slate-700/80 bg-slate-900/90 py-1 pl-1.5 pr-4 text-right font-mono-num text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
      />
      <span className="pointer-events-none absolute right-1.5 text-[10px] font-semibold text-slate-400">
        M
      </span>
    </div>
  );
};

export interface AutoOcrStatus {
  running: boolean;
  done: number;
  total: number;
}

interface TribeListPanelProps {
  tribes: Record<string, TribeInfo>;
  hints: Record<string, DetectedTribeHint>;
  activeTribeId: string;
  autoOcrStatus?: AutoOcrStatus | null;
  onSelectActiveTribe: (id: string) => void;
  onUpdateTribe: (id: string, patch: Partial<TribeInfo>) => void;
  onSetMineTribe: (id: string) => void;
}

export const TribeListPanel: React.FC<TribeListPanelProps> = ({
  tribes,
  hints,
  activeTribeId,
  autoOcrStatus,
  onSelectActiveTribe,
  onUpdateTribe,
  onSetMineTribe,
}) => {
  const [openPaletteId, setOpenPaletteId] = useState<string | null>(null);
  const [focusedTribeId, setFocusedTribeId] = useState<string | null>(null);
  const [ocrState, setOcrState] = useState<OcrPreloadState>(() => getOcrPreloadState());

  useEffect(() => {
    return subscribeOcrPreloadState(setOcrState);
  }, []);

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

  // Quiet single-line status only while background OCR asset fetch or initial auto-recognition is actively running
  const showOcrProgress =
    Boolean(autoOcrStatus?.running) ||
    (Object.keys(hints).length > 0 && ocrState.phase === 'downloading');

  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
      {showOcrProgress && (
        <div className="flex items-center justify-between rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-300">
          <span>
            {ocrState.phase === 'downloading'
              ? `正在准备名称自动识别组件（${ocrState.progress}%）...`
              : `正在自动填充铭牌（${autoOcrStatus?.done ?? 0}/${autoOcrStatus?.total ?? 8}）...`}
          </span>
        </div>
      )}

      {BASES.map((base, idx) => {
        const info = tribes[base.id];
        const col = info?.color || base.defaultColor;
        const isActive = base.id === activeTribeId;
        const isMine = Boolean(info?.isMine);
        const hint = hints[base.id];
        const paletteOpen = openPaletteId === base.id;
        const showFullHint = isActive || focusedTribeId === base.id;

        return (
          <div
            key={base.id}
            onClick={() => onSelectActiveTribe(base.id)}
            className={`group cursor-pointer rounded-xl border p-2 transition-colors ${
              isActive
                ? 'border-sky-500/70 bg-[#122234]'
                : 'border-slate-800/80 bg-[#0b1522] hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5">
              {/* Color Swatch */}
              <div
                className="relative shrink-0"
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
                  <div
                    className={`absolute left-0 z-30 flex w-40 flex-wrap gap-1.5 rounded-xl border border-slate-700 bg-[#122234] p-2 shadow-xl ${
                      idx >= BASES.length - 2 ? 'bottom-8' : 'top-8'
                    }`}
                  >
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

              <span className="w-6.5 shrink-0 text-[11px] font-bold text-slate-300">
                {base.pos}
              </span>

              <input
                type="text"
                value={info?.name || ''}
                onClick={(e) => e.stopPropagation()}
                onFocus={() => setFocusedTribeId(base.id)}
                onBlur={() => setFocusedTribeId((cur) => (cur === base.id ? null : cur))}
                onChange={(e) => onUpdateTribe(base.id, { name: e.target.value })}
                placeholder="区服+部落名"
                className="min-w-0 flex-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />

              <TribePowerInput
                power={info?.power}
                onChange={(power) => onUpdateTribe(base.id, { power })}
              />

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSetMineTribe(base.id);
                }}
                title={isMine ? '当前标记为我方部落' : '设为我方部落'}
                aria-label={isMine ? '已设为我方部落' : '设为我方部落'}
                className={`flex h-7 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                  isMine
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                    : 'border-transparent text-slate-500 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
              </button>
            </div>

            {hint?.thumbnailUrl && showFullHint && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-7 w-32 shrink-0 overflow-hidden rounded border border-slate-700/70 bg-[#070d15]">
                  <img
                    src={hint.thumbnailUrl}
                    alt={`${base.pos}大本营截图`}
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="text-[11px] text-slate-500">截图铭牌参考</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
