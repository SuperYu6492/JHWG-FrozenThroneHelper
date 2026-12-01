import React from 'react';
import { ArrowDown, ArrowUp, GitBranch, X } from 'lucide-react';
import {
  RouteStep,
  TribeInfo,
  TribePlanResult,
  getEntityLabel,
  getEntityScore,
  wouldMoveViolateBranchAnchor,
} from '../data/frozenMap';

interface RouteStepsPanelProps {
  tribes: Record<string, TribeInfo>;
  activePlan?: TribePlanResult;
  activeSteps: RouteStep[];
  activeColor: string;
  branchAnchorUid: string | null;
  onSetBranchAnchor: (uid: string | null) => void;
  onMoveStep: (uid: string, dir: 'up' | 'down') => boolean | void;
  onRemoveStep: (uid: string) => void;
  onUpdateStepNote: (uid: string, note: string) => void;
  onHighlightStep?: (uid: string | null) => void;
  onMoveBlocked?: (msg: string) => void;
}

export const RouteStepsPanel: React.FC<RouteStepsPanelProps> = ({
  tribes,
  activePlan,
  activeSteps,
  activeColor,
  branchAnchorUid,
  onSetBranchAnchor,
  onMoveStep,
  onRemoveStep,
  onUpdateStepNote,
  onHighlightStep,
  onMoveBlocked,
}) => {
  if (activeSteps.length === 0) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="rounded-lg border border-dashed border-slate-800 px-3 py-5 text-center text-xs leading-relaxed text-slate-400">
          点击地图上的<strong className="text-slate-200">建筑节点</strong>，系统将从我方最近节点连线并自动算分；
          如需绕路，先点击岔路上的<strong className="text-sky-300">普通六边形空地格</strong>设拐点，再点目标节点。
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
      {activeSteps.map((step, idx) => {
        const leg = activePlan?.legs.find((l) => l.stepUid === step.uid);
        const isNode = step.kind === 'node' && step.targetId;
        const title = isNode
          ? getEntityLabel(step.targetId!, tribes)
          : `绕路拐点 (${step.cell[0]},${step.cell[1]})`;
        const pts = isNode ? getEntityScore(step.targetId!) : 0;
        const isBranchedHere = branchAnchorUid === step.uid;

        const parentIndex = step.anchorUid
          ? activeSteps.findIndex((s) => s.uid === step.anchorUid)
          : -1;
        const parentLeg =
          parentIndex >= 0
            ? activePlan?.legs.find((l) => l.stepUid === step.anchorUid)
            : undefined;
        const parentLabel =
          parentIndex >= 0
            ? parentLeg?.orderIndex !== null && parentLeg?.orderIndex !== undefined
              ? `#${parentLeg.orderIndex}`
              : `第${parentIndex + 1}步`
            : null;

        const upDisabled =
          idx === 0 || wouldMoveViolateBranchAnchor(activeSteps, step.uid, 'up');
        const downDisabled =
          idx === activeSteps.length - 1 ||
          wouldMoveViolateBranchAnchor(activeSteps, step.uid, 'down');

        const extraIds = (leg?.passThroughCapturedIds || []).filter((nid) =>
          activePlan?.capturedNodeIds.includes(nid),
        );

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
                  <span className="mr-0.5 text-[11px] font-medium text-sky-400">临时</span>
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
                  disabled={upDisabled}
                  onClick={() => {
                    if (onMoveStep(step.uid, 'up') === false) {
                      onMoveBlocked?.('分支步骤不能移动到来源节点之前');
                    }
                  }}
                  className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-25"
                  title={upDisabled && idx > 0 ? '分支步骤不可移到来源之前' : '上移顺序'}
                  aria-label="上移步骤"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={downDisabled}
                  onClick={() => {
                    if (onMoveStep(step.uid, 'down') === false) {
                      onMoveBlocked?.('被分支引用的节点不能移到分支之后');
                    }
                  }}
                  className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-25"
                  title={
                    downDisabled && idx < activeSteps.length - 1
                      ? '被分支依赖，不可下移'
                      : '下移顺序'
                  }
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

            {(parentLabel || extraIds.length > 0) && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-0.5 text-[11px] text-slate-400">
                {parentLabel && (
                  <span className="inline-flex items-center gap-0.5 text-amber-300/90">
                    <GitBranch className="h-2.5 w-2.5" />
                    接{parentLabel}
                  </span>
                )}
                {extraIds.length > 0 && (
                  <span className="truncate text-emerald-400/85">
                    顺路：{extraIds.map((nid) => `${getEntityLabel(nid, tribes)} +${getEntityScore(nid)}`).join('、')}
                  </span>
                )}
              </div>
            )}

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
      })}
    </div>
  );
};
