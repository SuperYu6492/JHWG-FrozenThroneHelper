import React, { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  BASE_MAP,
  RouteStep,
  TribeInfo,
  getEntityLabel,
  getEntityScore,
} from '../data/frozenMap';

interface RemoveStepModalProps {
  step: RouteStep | null;
  tribes: Record<string, TribeInfo>;
  activeTribeId: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const RemoveStepModal: React.FC<RemoveStepModalProps> = ({
  step,
  tribes,
  activeTribeId,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!step) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, onCancel, onConfirm]);

  if (!step) return null;

  const isNode = step.kind === 'node' && Boolean(step.targetId);
  const targetLabel = isNode
    ? getEntityLabel(step.targetId!, tribes)
    : `绕路拐点 (${step.cell[0]},${step.cell[1]})`;
  const pts = isNode ? getEntityScore(step.targetId!) : 0;

  const activeInfo = tribes[activeTribeId];
  const activeBase = BASE_MAP[activeTribeId];
  const activeColor = activeInfo?.color || activeBase?.defaultColor || '#38BDF8';
  const activeLabel = activeInfo?.name?.trim() || `${activeBase?.pos || ''}大本营`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-step-modal-title"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0d1825] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
            <h2 id="remove-step-modal-title" className="text-sm font-bold text-slate-100">
              移除规划节点确认
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="关闭弹窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-slate-300">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#08101a] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: activeColor }}
              />
              <span className="truncate font-semibold text-slate-100">
                {targetLabel}
              </span>
            </div>
            {step.mode === 'direct' ? (
              <span className="shrink-0 text-[11px] font-medium text-sky-400">临时路线</span>
            ) : isNode ? (
              <span className="shrink-0 font-mono-num font-semibold text-emerald-400">
                +{pts} 分
              </span>
            ) : (
              <span className="shrink-0 text-[11px] text-slate-500">拐点</span>
            )}
          </div>

          <p>
            确定要移除 <span className="font-semibold text-slate-100">{activeLabel}</span> 前往该位置的规划路线吗？移除后相关得分与后续分支锚点将同步更新。
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 bg-[#0a131f] px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400"
          >
            确认移除
          </button>
        </div>
      </div>
    </div>
  );
};
