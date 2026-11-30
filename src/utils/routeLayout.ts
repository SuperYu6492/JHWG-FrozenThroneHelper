import { ComputedLeg, getLegCalloutAnchor } from '../data/frozenMap';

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
  const arrowSize = Math.max(16.5, 22.5 * s);
  const previewArrowSize = Math.max(14, 18.5 * s);
  return {
    outerWidth: Math.max(9, 13 * s),
    innerWidth: Math.max(5.4, 7.6 * s),
    directDash: [14 * s, 22 * s],
    previewOuterWidth: Math.max(7.5, 10.5 * s),
    previewInnerWidth: Math.max(4.5, 6 * s),
    previewGridDash: [9 * s, 14 * s],
    arrowSize,
    arrowPull: arrowSize * 0.58,
    arrowStrokeWidth: Math.max(3, 4.2 * s),
    previewArrowSize,
    previewArrowPull: previewArrowSize * 0.58,
    previewArrowStrokeWidth: Math.max(2.6, 3.4 * s),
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

export function buildArrowheadPathD(size: number, pull: number): string {
  return `M ${-pull} 0 L ${-pull - size * 1.24} ${-size * 0.72} Q ${-pull - size * 0.78} 0 ${-pull - size * 1.24} ${size * 0.72} Z`;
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
