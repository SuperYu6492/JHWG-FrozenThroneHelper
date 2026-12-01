import React, { useEffect } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import {
  BASE_MAP,
  PathConflictItem,
  TribeInfo,
  getEntityLabel,
  getEntityScore,
} from '../data/frozenMap';

interface ConflictModalProps {
  open: boolean;
  targetBaseId?: string;
  conflicts: PathConflictItem[];
  tribes: Record<string, TribeInfo>;
  activeTribeId: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConflictModal: React.FC<ConflictModalProps> = ({
  open,
  targetBaseId,
  conflicts,
  tribes,
  activeTribeId,
  onCancel,
  onConfirm,
}) => {
  const isVisible = open && (Boolean(targetBaseId) || conflicts.length > 0);

  useEffect(() => {
    if (!isVisible) return;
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
  }, [isVisible, onCancel, onConfirm]);

  if (!isVisible) return null;

  const grouped = new Map<string, PathConflictItem[]>();
  conflicts.forEach((c) => {
    const list = grouped.get(c.ownerTribeId) || [];
    if (!list.some((item) => item.nodeId === c.nodeId)) {
      list.push(c);
    }
    grouped.set(c.ownerTribeId, list);
  });

  const activeInfo = tribes[activeTribeId];
  const activeBase = BASE_MAP[activeTribeId];
  const activeLabel = activeInfo?.name?.trim() || `${activeBase?.pos || ''}大本营`;

  const targetBaseInfo = targetBaseId ? tribes[targetBaseId] : undefined;
  const targetBaseDef = targetBaseId ? BASE_MAP[targetBaseId] : undefined;
  const targetBaseColor =
    targetBaseInfo?.color || targetBaseDef?.defaultColor || '#94a3b8';
  const targetBaseName =
    targetBaseInfo?.name?.trim() || `${targetBaseDef?.pos || ''}大本营`;

  const isBaseCapture = Boolean(targetBaseId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-modal-title"
    >
      <div
        className={`w-full max-w-md overflow-hidden rounded-2xl border bg-[#0d1825] shadow-2xl ${
          isBaseCapture ? 'border-amber-500/45' : 'border-rose-500/40'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            {isBaseCapture ? (
              <ShieldAlert className="h-4.5 w-4.5 shrink-0 text-amber-400" />
            ) : (
              <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-rose-400" />
            )}
            <h2 id="conflict-modal-title" className="text-sm font-bold text-slate-100">
              {isBaseCapture ? '攻占敌方大本营确认' : '据点占领冲突确认'}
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

        <div className="space-y-3.5 px-5 py-4 text-xs leading-relaxed text-slate-300">
          {isBaseCapture && (
            <div className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
              <div className="flex items-center gap-2 font-semibold text-slate-100">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: targetBaseColor }}
                />
                <span>目标：{targetBaseName}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-amber-200/90">
                攻占其他部落大本营后，对方部落所有总积分将直接归零，我方大本营积分 +10 分。
              </p>
            </div>
          )}

          {grouped.size > 0 && (
            <>
              <p>
                {isBaseCapture
                  ? '同时，前往该大本营的沿途路径途经以下已被其他部落占领的据点，确认后将一并清除：'
                  : '当前规划路径途经以下已被其他部落占领的据点，继续推进将产生路线冲突：'}
              </p>

              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#08101a] p-3">
                {Array.from(grouped.entries()).map(([ownerId, items]) => {
                  const info = tribes[ownerId];
                  const base = BASE_MAP[ownerId];
                  const col = info?.color || base?.defaultColor || '#94a3b8';
                  const tribeName = info?.name?.trim() || `${base?.pos || ''}大本营`;

                  return (
                    <div key={ownerId} className="space-y-1">
                      <div className="flex items-center gap-2 font-semibold text-slate-100">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: col }}
                        />
                        <span>{tribeName}</span>
                      </div>
                      <div className="space-y-0.5 pl-4.5 text-[11px] text-slate-400">
                        {items.map((item) => {
                          const indirectTargets = item.impacts
                            .filter((imp) => !imp.isDirectTarget && imp.targetId)
                            .map((imp) => getEntityLabel(imp.targetId!, tribes));
                          return (
                            <div key={item.nodeId}>
                              <span className="text-slate-200">
                                {getEntityLabel(item.nodeId, tribes)}（{getEntityScore(item.nodeId)}分）
                              </span>
                              {indirectTargets.length > 0 && (
                                <span className="ml-1 text-amber-300/90">
                                  · 途经此点，将同步移除其前往「{indirectTargets.join('、')}」的步骤
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <p className="text-slate-200">
            {grouped.size > 0 ? '是否移除上述冲突占领步骤，并由' : '是否确认由'}
            <span className="mx-1 font-bold text-sky-300">{activeLabel}</span>
            {isBaseCapture ? '规划攻占该大本营？' : '接管占据？'}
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
            className={`rounded-lg px-4 py-2 text-xs font-bold text-white ${
              isBaseCapture
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-rose-500 hover:bg-rose-400'
            }`}
          >
            {isBaseCapture ? '确认攻占' : '确认清除并占据'}
          </button>
        </div>
      </div>
    </div>
  );
};
