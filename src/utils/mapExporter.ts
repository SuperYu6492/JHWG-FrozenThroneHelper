import {
  BASES,
  GRID,
  MAP_CANVAS_SIZE,
  NODES,
  TribeInfo,
  TribePlanResult,
  buildRoundedSvgPath,
  cellXY,
  getEntityLabel,
  hexCornerPoints,
} from '../data/frozenMap';
import { GridTransform } from './imageStitcher';
import {
  CalloutLayoutInput,
  getRouteVisualMetrics,
  resolveCalloutLayouts,
} from './routeLayout';

export type ExportMode = 'pure' | 'scorecard';

export interface ExportOptions {
  mode: ExportMode;
  stitchedCanvas: HTMLCanvasElement | null;
  gridTransform: GridTransform;
  tribes: Record<string, TribeInfo>;
  plans: Record<string, TribePlanResult>;
  activeTribeId: string;
  showAllTribes: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawRoundedArrowhead(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  angle: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  const pull = size * 0.58;
  ctx.moveTo(-pull, 0);
  ctx.lineTo(-pull - size * 1.24, -size * 0.72);
  ctx.quadraticCurveTo(-pull - size * 0.78, 0, -pull - size * 1.24, size * 0.72);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(3, size * 0.22);
  ctx.strokeStyle = '#050b14';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let end = text.length;
  while (end > 1 && ctx.measureText(text.slice(0, end) + ellipsis).width > maxWidth) {
    end -= 1;
  }
  return text.slice(0, Math.max(1, end)) + ellipsis;
}

export function renderExportCanvas(opts: ExportOptions): HTMLCanvasElement {
  const {
    mode,
    stitchedCanvas,
    gridTransform,
    tribes,
    plans,
    activeTribeId,
    showAllTribes,
  } = opts;

  const baseW = stitchedCanvas ? stitchedCanvas.width : MAP_CANVAS_SIZE;
  const baseH = stitchedCanvas ? stitchedCanvas.height : MAP_CANVAS_SIZE;

  // Ensure crisp high-res canvas (min 1080px wide)
  const outScale = baseW < 1000 ? 1200 / baseW : 1;
  const mapW = Math.round(baseW * outScale);
  const mapH = Math.round(baseH * outScale);

  const visiblePlans = Object.values(plans).filter((p) => {
    if (p.legs.length === 0) return false;
    return showAllTribes ? true : p.tribeId === activeTribeId;
  });

  const plannedTribesList = Object.values(plans).sort((a, b) => b.score - a.score);

  const footerH =
    mode === 'scorecard'
      ? Math.round(Math.max(150, 96 + Math.ceil(Math.max(1, plannedTribesList.length) / 2) * 34) * (mapW / 1024))
      : 0;

  const out = document.createElement('canvas');
  out.width = mapW;
  out.height = mapH + footerH;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = '#08101a';
  ctx.fillRect(0, 0, out.width, out.height);

  const gt: GridTransform = stitchedCanvas
    ? {
        ox: gridTransform.ox * outScale,
        oy: gridTransform.oy * outScale,
        scale: gridTransform.scale * outScale,
      }
    : {
        ox: 0,
        oy: 0,
        scale: mapW / MAP_CANVAS_SIZE,
      };

  const toCanvas = (pt: [number, number]): [number, number] => [
    gt.ox + pt[0] * gt.scale,
    gt.oy + pt[1] * gt.scale,
  ];

  // 1. Base map layer
  if (stitchedCanvas) {
    ctx.drawImage(stitchedCanvas, 0, 0, mapW, mapH);
  } else {
    // Clean dark vector hex board fallback (squashed game hexagons)
    GRID.tiles.forEach((cell) => {
      const [cx, cy] = toCanvas(cellXY(cell));
      const corners = hexCornerPoints(cx, cy, 0.96 * gt.scale);
      ctx.beginPath();
      corners.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(26, 44, 65, 0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 195, 235, 0.22)';
      ctx.lineWidth = Math.max(1, gt.scale);
      ctx.stroke();
    });
  }

  // 1.5. Semi-transparent highlight on traversed hex tiles
  const traversedMap = new Map<string, { color: string; lost: boolean }>();
  const orderedForHex = [...visiblePlans].sort((a, b) =>
    a.tribeId === activeTribeId ? 1 : b.tribeId === activeTribeId ? -1 : 0,
  );
  orderedForHex.forEach((plan) => {
    const col = tribes[plan.tribeId]?.color || '#38BDF8';
    plan.connectedHexKeys.forEach((k) => {
      traversedMap.set(k, { color: col, lost: plan.lostOwnBase });
    });
  });

  traversedMap.forEach(({ color: col, lost }, key) => {
    const [q, s] = key.split(',').map(Number);
    const [cx, cy] = toCanvas(cellXY([q, s]));
    const corners = hexCornerPoints(cx, cy, 0.94 * gt.scale);
    ctx.save();
    ctx.beginPath();
    corners.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = `${col}${lost ? '20' : '48'}`;
    ctx.fill();
    ctx.strokeStyle = `${col}${lost ? '55' : 'CC'}`;
    ctx.lineWidth = Math.max(1.2, (lost ? 1.2 : 1.8) * gt.scale);
    ctx.stroke();
    ctx.restore();
  });

  // 2. Highlight captured node rings & base ownership
  visiblePlans.forEach((plan) => {
    const col = tribes[plan.tribeId]?.color || '#38BDF8';
    plan.capturedNodeIds.forEach((nid) => {
      const node = NODES.find((n) => n.id === nid);
      if (!node) return;
      const [nx, ny] = toCanvas([node.x, node.y]);
      const rad = (node.id === 'throne' ? 30 : node.type === 'tower' ? 24 : 19) * gt.scale;
      ctx.save();
      ctx.beginPath();
      ctx.arc(nx, ny, rad, 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(3.2, 4.2 * gt.scale);
      ctx.shadowColor = col;
      ctx.shadowBlur = 10 * gt.scale;
      ctx.stroke();
      ctx.restore();
    });
  });

  // 3. Draw bold routes with dark borders, prominent arrowheads, waypoints & step badges
  const calloutInputs: CalloutLayoutInput[] = [];
  const s = gt.scale;
  const metrics = getRouteVisualMetrics(s);

  visiblePlans.forEach((plan) => {
    const col = tribes[plan.tribeId]?.color || '#38BDF8';

    plan.legs.forEach((leg) => {
      const mappedPts = leg.points.map(toCanvas);
      const { d, tip, angle } = buildRoundedSvgPath(mappedPts);
      if (!d) return;

      const path2d = new Path2D(d);
      ctx.save();
      if (plan.lostOwnBase) ctx.globalAlpha = 0.35;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Bold dark outer border
      ctx.strokeStyle = '#050b14';
      ctx.lineWidth = metrics.outerWidth;
      if (leg.mode === 'direct') {
        ctx.setLineDash(metrics.directDash);
      }
      ctx.stroke(path2d);

      // Bold colored inner stroke
      ctx.strokeStyle = col;
      ctx.lineWidth = metrics.innerWidth;
      ctx.stroke(path2d);
      ctx.restore();

      // Prominent triangle arrowhead with dark border
      ctx.save();
      if (plan.lostOwnBase) ctx.globalAlpha = 0.35;
      drawRoundedArrowhead(ctx, tip[0], tip[1], angle, metrics.arrowSize, col);
      ctx.restore();

      if (leg.orderIndex !== null) {
        const bx = tip[0] + metrics.badgeOffset;
        const by = tip[1] - metrics.badgeOffset;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, metrics.badgeRadius, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.lineWidth = Math.max(2.8, 3.2 * s);
        ctx.strokeStyle = '#050b14';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(bx, by, metrics.badgeInnerRadius, 0, Math.PI * 2);
        ctx.lineWidth = 1.1 * s;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.stroke();

        ctx.fillStyle = '#040b14';
        ctx.font = `900 ${Math.round(metrics.badgeFontSize)}px "JetBrains Mono", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(leg.orderIndex), bx, by + 0.5);
        ctx.restore();
      } else if (leg.mode === 'direct' && leg.targetId) {
        const bx = tip[0] + metrics.badgeOffset;
        const by = tip[1] - metrics.badgeOffset;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, metrics.tempBadgeRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#06101c';
        ctx.fill();
        ctx.setLineDash([4 * s, 3 * s]);
        ctx.lineWidth = Math.max(2.6, 3 * s);
        ctx.strokeStyle = col;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = col;
        ctx.font = `900 ${Math.round(metrics.tempBadgeFontSize)}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('临', bx, by + 0.5);
        ctx.restore();
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(tip[0], tip[1], metrics.waypointRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#050b14';
        ctx.fill();
        ctx.lineWidth = Math.max(3, 3.5 * s);
        ctx.strokeStyle = col;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(tip[0], tip[1], metrics.waypointDotRadius, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.restore();
      }

      if (leg.note?.trim()) {
        calloutInputs.push({
          id: `${plan.tribeId}:${leg.stepUid}`,
          leg,
          mappedPts,
          color: col,
        });
      }
    });
  });

  // 3.5. Collision-free Tactical Route Note Callouts
  const resolvedCallouts = resolveCalloutLayouts(
    calloutInputs,
    mapW,
    mapH,
    s,
    (txt, fontSize) => {
      ctx.save();
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
      const w = ctx.measureText(txt).width;
      ctx.restore();
      return w;
    },
  );

  resolvedCallouts.forEach((c) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c.anchorX, c.anchorY);
    ctx.lineTo(c.cx, c.cy);
    ctx.strokeStyle = '#050b14';
    ctx.lineWidth = 3.6 * s;
    ctx.stroke();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c.anchorX, c.anchorY, Math.max(4, 4.6 * s), 0, Math.PI * 2);
    ctx.fillStyle = c.color;
    ctx.fill();
    ctx.lineWidth = 1.8 * s;
    ctx.strokeStyle = '#050b14';
    ctx.stroke();

    const bx = c.cx - c.boxW / 2;
    const by = c.cy - c.boxH / 2;
    drawRoundedRect(ctx, bx, by, c.boxW, c.boxH, 6 * s);
    ctx.fillStyle = 'rgba(6, 14, 25, 0.94)';
    ctx.fill();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = Math.max(1.6, 1.8 * s);
    ctx.stroke();

    drawRoundedRect(ctx, bx + 1.5 * s, by + 1.5 * s, c.tagW - 2 * s, c.boxH - 3 * s, 4.5 * s);
    ctx.fillStyle = c.color;
    ctx.fill();

    ctx.fillStyle = '#040b14';
    ctx.font = `900 ${Math.max(10.5, Math.round(11.5 * s))}px "JetBrains Mono", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.tagText, bx + c.tagW / 2, c.cy + 0.5);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${c.fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.noteText, bx + c.tagW + 8 * s, c.cy + 0.5);
    ctx.restore();
  });

  // 4. Tribe nameplate labels (clean and legible)
  BASES.forEach((base) => {
    const t = tribes[base.id];
    const label = t?.name?.trim() || (!stitchedCanvas ? `${base.pos}大本营` : '');
    if (!label) return;

    const [bx, by] = toCanvas([base.x, base.y]);
    const fontSize = Math.max(12, Math.round(14 * gt.scale));
    ctx.save();
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
    const textW = ctx.measureText(label).width;
    const padX = Math.round(10 * gt.scale);
    const boxW = textW + padX * 2 + 12 * gt.scale;
    const boxH = Math.round(24 * gt.scale);
    const boxX = Math.max(8, Math.min(mapW - boxW - 8, bx - boxW / 2));
    const boxY = Math.min(mapH - boxH - 6, by + 26 * gt.scale);

    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 6 * gt.scale);
    ctx.fillStyle = 'rgba(8, 16, 26, 0.88)';
    ctx.fill();
    ctx.strokeStyle = t?.color || base.defaultColor;
    ctx.lineWidth = Math.max(1.2, 1.6 * gt.scale);
    ctx.stroke();

    // Color indicator dot
    ctx.beginPath();
    ctx.arc(boxX + 10 * gt.scale, boxY + boxH / 2, 4 * gt.scale, 0, Math.PI * 2);
    ctx.fillStyle = t?.color || base.defaultColor;
    ctx.fill();

    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, boxX + 18 * gt.scale, boxY + boxH / 2 + 0.5);
    ctx.restore();
  });

  // 5. Optional Scoreboard Footer (mode === 'scorecard')
  if (mode === 'scorecard' && footerH > 0) {
    const s = mapW / 1024;
    const fy = mapH;
    ctx.save();
    ctx.fillStyle = '#0b1522';
    ctx.fillRect(0, fy, mapW, footerH);
    ctx.strokeStyle = 'rgba(148, 195, 235, 0.18)';
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(0, fy + 1);
    ctx.lineTo(mapW, fy + 1);
    ctx.stroke();

    const activePlan = plans[activeTribeId];
    const activeInfo = tribes[activeTribeId];
    const activeName = activeInfo?.name?.trim() || `${BASES.find((b) => b.id === activeTribeId)?.pos || ''}部落`;
    const activeColor = activeInfo?.color || '#38BDF8';

    // Header row inside scorecard
    const px = Math.round(28 * s);
    const topY = fy + Math.round(22 * s);

    ctx.fillStyle = activeColor;
    ctx.beginPath();
    ctx.arc(px + 6 * s, topY + 12 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${Math.round(20 * s)}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const activeScoreLabel = activePlan?.lostOwnBase
      ? '0 分 (失守)'
      : `${activePlan?.score ?? 10} 分`;
    ctx.fillText(`${activeName} · 预测总得分 ${activeScoreLabel}`, px + 20 * s, topY);

    const bd = activePlan?.breakdown;
    const detailText = bd
      ? `大本营 ×${bd.basesCount} (${bd.basesScore}分)  ·  哨塔 ×${bd.crystalsCount} (${bd.crystalsScore}分)  ·  要塞 ×${bd.towersCount} (${bd.towersScore}分)  ·  冰封王座 ×${bd.throneCount} (${bd.throneScore}分)`
      : '';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 ${Math.round(14 * s)}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
    ctx.fillText(detailText, px + 20 * s, topY + Math.round(30 * s));

    // Multi-tribe summary columns
    const gridStartY = topY + Math.round(64 * s);
    const colW = (mapW - px * 2 - 20 * s) / 2;
    plannedTribesList.slice(0, 8).forEach((pl, idx) => {
      const colIdx = idx % 2;
      const rowIdx = Math.floor(idx / 2);
      const rx = px + colIdx * (colW + 20 * s);
      const ry = gridStartY + rowIdx * Math.round(32 * s);
      const t = tribes[pl.tribeId];
      const baseMeta = BASES.find((b) => b.id === pl.tribeId);
      const nm = t?.name?.trim() || `${baseMeta?.pos || ''}部落`;
      const tc = t?.color || baseMeta?.defaultColor || '#94a3b8';

      ctx.fillStyle = 'rgba(22, 37, 54, 0.85)';
      drawRoundedRect(ctx, rx, ry, colW, Math.round(26 * s), 6 * s);
      ctx.fill();

      ctx.fillStyle = tc;
      ctx.beginPath();
      ctx.arc(rx + 12 * s, ry + 13 * s, 4.5 * s, 0, Math.PI * 2);
      ctx.fill();

      const scoreText = pl.lostOwnBase ? '0 分 (失守)' : `${pl.score} 分`;
      ctx.font = `700 ${Math.round(13 * s)}px "JetBrains Mono", sans-serif`;
      const scoreW = ctx.measureText(scoreText).width;
      const maxNameW = Math.max(40, colW - 24 * s - scoreW - 18 * s);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 ${Math.round(13 * s)}px "Plus Jakarta Sans", "PingFang SC", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(truncateCanvasText(ctx, `${idx + 1}. ${nm}`, maxNameW), rx + 24 * s, ry + 13 * s);

      ctx.fillStyle = pl.lostOwnBase ? '#fb7185' : tc;
      ctx.font = `700 ${Math.round(13 * s)}px "JetBrains Mono", sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(scoreText, rx + colW - 12 * s, ry + 13 * s);
    });

    ctx.restore();
  }

  return out;
}

export function renderExportDataUrl(opts: ExportOptions): string {
  return renderExportCanvas(opts).toDataURL('image/png');
}

export function renderExportBlobUrl(opts: ExportOptions): Promise<{ url: string; isObjectUrl: boolean }> {
  const canvas = renderExportCanvas(opts);
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve({ url: URL.createObjectURL(blob), isObjectUrl: true });
        } else {
          resolve({ url: canvas.toDataURL('image/png'), isObjectUrl: false });
        }
      },
      'image/png',
    );
  });
}

export function buildTextReportSummary(
  tribes: Record<string, TribeInfo>,
  plans: Record<string, TribePlanResult>,
  activeTribeId: string,
  includeAllTribes: boolean,
): string {
  const activePlan = plans[activeTribeId];
  const activeName = getEntityLabel(activeTribeId, tribes);
  const lines: string[] = [];

  lines.push(`【冰封王座战术规划】${activeName} · 预测总分 ${activePlan?.lostOwnBase ? '0 (失守)' : `${activePlan?.score ?? 10} 分`}`);

  const targetPlans = includeAllTribes
    ? Object.values(plans)
        .filter((p) => p.legs.length > 0)
        .sort((a, b) => (a.tribeId === activeTribeId ? -1 : b.tribeId === activeTribeId ? 1 : b.score - a.score))
    : activePlan
      ? [activePlan]
      : [];

  targetPlans.forEach((plan) => {
    if (plan.legs.length === 0) return;
    const tName = getEntityLabel(plan.tribeId, tribes);
    lines.push(`\n▸ ${tName} 推进路线：`);
    plan.legs.forEach((leg) => {
      const targetName = leg.targetId
        ? getEntityLabel(leg.targetId, tribes)
        : `拐点(${leg.toCell[0]},${leg.toCell[1]})`;
      const tag =
        leg.orderIndex !== null
          ? `${leg.orderIndex}.`
          : leg.mode === 'direct'
            ? '[临时]'
            : '[绕路]';
      const note = leg.note?.trim() ? `（${leg.note.trim()}）` : '';
      lines.push(`  ${tag} ${targetName}${note}`);
    });
  });

  const ranked = Object.values(plans).sort((a, b) => b.score - a.score);
  lines.push('\n▸ 全场部落积分预测：');
  ranked.forEach((pl, idx) => {
    const nm = getEntityLabel(pl.tribeId, tribes);
    lines.push(`  ${idx + 1}. ${nm}：${pl.lostOwnBase ? '0 分 (失守)' : `${pl.score} 分`}`);
  });

  return lines.join('\n');
}
