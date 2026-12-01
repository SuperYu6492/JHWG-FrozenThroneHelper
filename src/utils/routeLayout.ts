import {
  BASES,
  ComputedLeg,
  NODES,
  TribeInfo,
  TribePlanResult,
  getLegCalloutAnchor,
} from '../data/frozenMap';

export function buildOrderedVisiblePlans(
  plans: Record<string, TribePlanResult>,
  activeTribeId: string,
  showAllTribes: boolean,
): TribePlanResult[] {
  return Object.values(plans)
    .filter((p) => {
      if (p.legs.length === 0) return false;
      return showAllTribes ? true : p.tribeId === activeTribeId;
    })
    .sort((a, b) => (a.tribeId === activeTribeId ? 1 : b.tribeId === activeTribeId ? -1 : 0));
}

export function buildTraversedHexStyleMap(
  orderedPlans: TribePlanResult[],
  tribes: Record<string, TribeInfo>,
): Map<string, { color: string; lost: boolean }> {
  const map = new Map<string, { color: string; lost: boolean }>();
  orderedPlans.forEach((p) => {
    const col = tribes[p.tribeId]?.color || '#38BDF8';
    p.connectedHexKeys.forEach((k) => map.set(k, { color: col, lost: p.lostOwnBase }));
  });
  return map;
}

export interface RouteVisualMetrics {
  outerWidth: number;
  innerWidth: number;
  directDash: [number, number];
  previewOuterWidth: number;
  previewInnerWidth: number;
  previewGridDash: [number, number];
  arrowSize: number;
  arrowPull: number;
  arrowStrokeWidth: number;
  previewArrowSize: number;
  previewArrowPull: number;
  previewArrowStrokeWidth: number;
  chevronSize: number;
  chevronStrokeWidth: number;
  badgeRadius: number;
  badgeInnerRadius: number;
  badgeOffset: number;
  badgeFontSize: number;
  tempBadgeRadius: number;
  tempBadgeFontSize: number;
  waypointRadius: number;
  waypointDotRadius: number;
}

export function getRouteVisualMetrics(s: number): RouteVisualMetrics {
  const arrowSize = Math.max(19, 26 * s);
  const previewArrowSize = Math.max(16, 21 * s);
  return {
    outerWidth: Math.max(9, 13 * s),
    innerWidth: Math.max(5.4, 7.6 * s),
    directDash: [14 * s, 22 * s],
    previewOuterWidth: Math.max(7.5, 10.5 * s),
    previewInnerWidth: Math.max(4.5, 6 * s),
    previewGridDash: [9 * s, 14 * s],
    arrowSize,
    arrowPull: Math.max(11, 13 * s),
    arrowStrokeWidth: Math.max(3.2, 4.5 * s),
    previewArrowSize,
    previewArrowPull: Math.max(10, 12 * s),
    previewArrowStrokeWidth: Math.max(2.8, 3.6 * s),
    chevronSize: Math.max(7, 9 * s),
    chevronStrokeWidth: Math.max(2.2, 3 * s),
    badgeRadius: Math.max(13, 15.5 * s),
    badgeInnerRadius: Math.max(11, 13 * s),
    badgeOffset: 19 * s,
    badgeFontSize: Math.max(13, 15.5 * s),
    tempBadgeRadius: Math.max(12.5, 14.5 * s),
    tempBadgeFontSize: Math.max(11.5, 13 * s),
    waypointRadius: Math.max(8, 9.5 * s),
    waypointDotRadius: Math.max(3.6, 4.4 * s),
  };
}

const BASE_ID_SET = new Set(BASES.map((b) => b.id));
const NODE_TYPE_MAP = new Map(NODES.map((n) => [n.id, n.type]));

export function getEntityVisualClearance(entityId: string | undefined, s: number): number {
  if (!entityId) return Math.max(11, 13 * s);
  if (entityId === 'throne') return 30 * s;
  if (BASE_ID_SET.has(entityId)) return 26 * s;
  const nType = NODE_TYPE_MAP.get(entityId);
  if (nType === 'tower') return 24 * s;
  if (nType) return 20 * s;
  return Math.max(11, 13 * s);
}

export function getEffectiveArrowPull(
  targetId: string | undefined,
  totalLen: number,
  arrowSize: number,
  s: number,
): number {
  const desired = getEntityVisualClearance(targetId, s);
  if (totalLen <= 0) return desired;
  // Keep arrowhead cleanly inside short segments without backing past the origin
  const maxSafe = Math.max(8 * s, totalLen - arrowSize * 1.15);
  return Math.min(desired, maxSafe);
}

export function buildArrowheadPathD(size: number, pull: number): string {
  return `M ${-pull} 0 L ${-pull - size * 1.28} ${-size * 0.74} Q ${-pull - size * 0.8} 0 ${-pull - size * 1.28} ${size * 0.74} Z`;
}

export function buildArrowheadInnerPathD(size: number, pull: number): string {
  return `M ${-pull - size * 0.24} 0 L ${-pull - size * 1.02} ${-size * 0.42} L ${-pull - size * 0.72} 0 L ${-pull - size * 1.02} ${size * 0.42} Z`;
}

export function buildMidChevronPathD(size: number): string {
  return `M ${size * 0.68} 0 L ${-size * 0.56} ${-size * 0.74} L ${-size * 0.16} 0 L ${-size * 0.56} ${size * 0.74} Z`;
}

export interface DirectionalChevronMark {
  x: number;
  y: number;
  angle: number;
}

interface CurvePiece {
  evalPoint: (t: number) => [number, number];
  evalTangent: (t: number) => [number, number];
  length: number;
}

function buildQuadPiece(
  p0: [number, number],
  c: [number, number],
  p1: [number, number],
): CurvePiece {
  const evalPoint = (t: number): [number, number] => {
    const mt = 1 - t;
    return [
      mt * mt * p0[0] + 2 * mt * t * c[0] + t * t * p1[0],
      mt * mt * p0[1] + 2 * mt * t * c[1] + t * t * p1[1],
    ];
  };
  const evalTangent = (t: number): [number, number] => [
    2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]),
    2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]),
  ];
  const steps = 10;
  let length = 0;
  let prev = p0;
  for (let i = 1; i <= steps; i++) {
    const cur = evalPoint(i / steps);
    length += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    prev = cur;
  }
  return { evalPoint, evalTangent, length };
}

function buildLinePiece(p0: [number, number], p1: [number, number]): CurvePiece {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const length = Math.hypot(dx, dy);
  return {
    evalPoint: (t) => [p0[0] + dx * t, p0[1] + dy * t],
    evalTangent: () => [dx, dy],
    length,
  };
}

/**
 * Sample directional chevrons along the exact curved path geometry matching buildRoundedSvgPath.
 */
export function sampleRouteDirectionalMarks(
  points: [number, number][],
  s: number,
  startEntityId?: string,
  targetEntityId?: string,
): { totalLen: number; chevrons: DirectionalChevronMark[] } {
  if (points.length < 2) {
    return { totalLen: 0, chevrons: [] };
  }

  const pieces: CurvePiece[] = [];
  if (points.length === 2) {
    const [p0, p1] = points;
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const offset = Math.min(26, len * 0.08);
    const cx = mx - (dy / len) * offset;
    const cy = my + (dx / len) * offset;
    pieces.push(buildQuadPiece(p0, [cx, cy], p1));
  } else {
    let curStart = points[0];
    for (let i = 1; i < points.length - 1; i++) {
      const curr = points[i];
      const next = points[i + 1];
      const mid: [number, number] = [(curr[0] + next[0]) / 2, (curr[1] + next[1]) / 2];
      pieces.push(buildQuadPiece(curStart, curr, mid));
      curStart = mid;
    }
    pieces.push(buildLinePiece(curStart, points[points.length - 1]));
  }

  const totalLen = pieces.reduce((sum, pc) => sum + pc.length, 0);
  const startClear = getEntityVisualClearance(startEntityId, s) + 22 * s;
  const endClear = getEntityVisualClearance(targetEntityId, s) + 36 * s;
  const usableSpan = totalLen - startClear - endClear;

  if (usableSpan < 54 * s) {
    return { totalLen, chevrons: [] };
  }

  const count = Math.min(4, Math.max(1, Math.round(usableSpan / (115 * s))));
  const chevrons: DirectionalChevronMark[] = [];

  for (let idx = 0; idx < count; idx++) {
    const dist =
      count === 1
        ? startClear + usableSpan * 0.5
        : startClear + (usableSpan * (idx + 0.5)) / count;
    let acc = 0;
    for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
      const pc = pieces[pIdx];
      if (acc + pc.length >= dist && pc.length > 0.001) {
        const t = Math.max(0, Math.min(1, (dist - acc) / pc.length));
        const [x, y] = pc.evalPoint(t);
        const [tx, ty] = pc.evalTangent(t);
        chevrons.push({ x, y, angle: Math.atan2(ty, tx) });
        break;
      }
      acc += pc.length;
    }
  }

  return { totalLen, chevrons };
}

export function estimateCalloutTextWidth(txt: string, fontSize: number): number {
  let w = 0;
  for (let i = 0; i < txt.length; i++) {
    w += txt.charCodeAt(i) > 255 ? 12.2 : 7.4;
  }
  return w * (fontSize / 12);
}

export interface CalloutLayoutInput {
  id: string;
  leg: ComputedLeg;
  mappedPts: [number, number][];
  color: string;
}

export interface ResolvedCallout {
  id: string;
  color: string;
  tagText: string;
  noteText: string;
  anchorX: number;
  anchorY: number;
  cx: number;
  cy: number;
  boxW: number;
  boxH: number;
  tagW: number;
  fontSize: number;
}

/**
 * Compute non-overlapping tactical note callout positions shared identically
 * between the interactive SVG canvas and the exported PNG renderer.
 */
export function resolveCalloutLayouts(
  inputs: CalloutLayoutInput[],
  worldW: number,
  worldH: number,
  s: number,
  measureWidth: (txt: string, fontSize: number) => number = estimateCalloutTextWidth,
): ResolvedCallout[] {
  const placed: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const results: ResolvedCallout[] = [];
  const fontSize = Math.max(11, Math.round(12 * s));
  const boxH = Math.max(22, 24 * s);
  const tagW = Math.max(20, 22 * s);
  const pad = 6 * s;

  const overlapsAny = (cx: number, cy: number, bw: number, bh: number): boolean => {
    const x1 = cx - bw / 2 - pad;
    const x2 = cx + bw / 2 + pad;
    const y1 = cy - bh / 2 - pad;
    const y2 = cy + bh / 2 + pad;
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      if (x1 < p.x2 && x2 > p.x1 && y1 < p.y2 && y2 > p.y1) {
        return true;
      }
    }
    return false;
  };

  inputs.forEach(({ id, leg, mappedPts, color }) => {
    const noteText = leg.note?.trim() || '';
    if (!noteText || mappedPts.length === 0) return;

    const anchor = getLegCalloutAnchor(mappedPts);
    const textW = measureWidth(noteText, fontSize);
    const boxW = tagW + textW + 18 * s;

    const clampCx = (v: number) => Math.max(boxW / 2 + 8, Math.min(worldW - boxW / 2 - 8, v));
    const clampCy = (v: number) => Math.max(boxH / 2 + 8, Math.min(worldH - boxH / 2 - 8, v));

    const baseCx = anchor.x + anchor.nx * 30 * s;
    const baseCy = anchor.y + anchor.ny * 30 * s;

    // Candidate offsets to avoid colliding with neighboring callouts
    const stepY = boxH + 8 * s;
    const candidates: [number, number][] = [
      [clampCx(baseCx), clampCy(baseCy)],
      [clampCx(anchor.x - anchor.nx * 30 * s), clampCy(anchor.y - anchor.ny * 30 * s)],
      [clampCx(baseCx), clampCy(baseCy - stepY)],
      [clampCx(baseCx), clampCy(baseCy + stepY)],
      [clampCx(baseCx), clampCy(baseCy - stepY * 2)],
      [clampCx(baseCx), clampCy(baseCy + stepY * 2)],
      [clampCx(baseCx + boxW * 0.55), clampCy(baseCy - stepY)],
      [clampCx(baseCx - boxW * 0.55), clampCy(baseCy - stepY)],
    ];

    let chosenCx = candidates[0][0];
    let chosenCy = candidates[0][1];
    for (let i = 0; i < candidates.length; i++) {
      const [candX, candY] = candidates[i];
      if (!overlapsAny(candX, candY, boxW, boxH)) {
        chosenCx = candX;
        chosenCy = candY;
        break;
      }
    }

    placed.push({
      x1: chosenCx - boxW / 2,
      x2: chosenCx + boxW / 2,
      y1: chosenCy - boxH / 2,
      y2: chosenCy + boxH / 2,
    });

    const tagText =
      leg.orderIndex !== null ? String(leg.orderIndex) : leg.mode === 'direct' ? '临' : '注';

    results.push({
      id,
      color,
      tagText,
      noteText,
      anchorX: anchor.x,
      anchorY: anchor.y,
      cx: chosenCx,
      cy: chosenCy,
      boxW,
      boxH,
      tagW,
      fontSize,
    });
  });

  return results;
}
