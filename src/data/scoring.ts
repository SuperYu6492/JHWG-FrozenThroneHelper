import {
  BASES,
  BASE_MAP,
  BASE_ORDER_MAP,
  BASE_SCORE,
  CELL_TO_ENTITY,
  ComputedLeg,
  GRID,
  NODE_MAP,
  RouteMode,
  RouteStep,
  TribeInfo,
  TribePlanResult,
  cellXY,
  getEntityPosition,
  keyOf,
  parseKey,
} from './mapTopology';
import { findAdjacentFriendlyBridges, findNearestNetworkPath } from './pathfinding';

/**
 * Convert a hex path into smooth visual coordinates so that start, target,
 * and any intermediate traversed scoring nodes pass directly through their
 * node icon centers (collapsing multi-hex nodes so paths don't zig-zag).
 */
function buildVisualPoints(
  hexPath: [number, number][],
  startEntityId: string | undefined,
  targetId: string | undefined,
): [number, number][] {
  if (hexPath.length === 0) return [];
  if (hexPath.length === 1) {
    const id = targetId || startEntityId;
    return [id ? getEntityPosition(id) : cellXY(hexPath[0])];
  }

  const pts: [number, number][] = [];
  const startPt: [number, number] = startEntityId
    ? getEntityPosition(startEntityId)
    : cellXY(hexPath[0]);
  const endPt: [number, number] = targetId
    ? getEntityPosition(targetId)
    : cellXY(hexPath[hexPath.length - 1]);

  pts.push(startPt);

  let lastIntermediateEntity: string | null = startEntityId || null;

  for (let i = 1; i < hexPath.length - 1; i++) {
    const c = hexPath[i];
    const eid = CELL_TO_ENTITY.get(keyOf(c));
    if (eid) {
      if (eid === startEntityId || eid === targetId) {
        continue;
      }
      if (eid !== lastIntermediateEntity) {
        pts.push(getEntityPosition(eid));
        lastIntermediateEntity = eid;
      }
    } else {
      lastIntermediateEntity = null;
      pts.push(cellXY(c));
    }
  }

  pts.push(endPt);
  return pts;
}

export function getLegCalloutAnchor(points: [number, number][]): {
  x: number;
  y: number;
  nx: number;
  ny: number;
} {
  if (points.length === 0) return { x: 0, y: 0, nx: 0, ny: -1 };
  if (points.length === 1) return { x: points[0][0], y: points[0][1], nx: 0, ny: -1 };

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const d = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    segLens.push(d);
    totalLen += d;
  }

  const half = totalLen * 0.48;
  let acc = 0;
  let mx = (points[0][0] + points[points.length - 1][0]) / 2;
  let my = (points[0][1] + points[points.length - 1][1]) / 2;
  let dx = points[points.length - 1][0] - points[0][0];
  let dy = points[points.length - 1][1] - points[0][1];

  for (let i = 0; i < segLens.length; i++) {
    const sl = segLens[i];
    if (acc + sl >= half && sl > 0.001) {
      const t = (half - acc) / sl;
      const p0 = points[i];
      const p1 = points[i + 1];
      mx = p0[0] + (p1[0] - p0[0]) * t;
      my = p0[1] + (p1[1] - p0[1]) * t;
      dx = p1[0] - p0[0];
      dy = p1[1] - p0[1];
      break;
    }
    acc += sl;
  }

  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  if (ny > 0.35) {
    nx = -nx;
    ny = -ny;
  }
  return { x: mx, y: my, nx, ny };
}

function getStepTimestamp(step: RouteStep, fallbackSeq: number): number {
  if (typeof step.createdAt === 'number' && Number.isFinite(step.createdAt)) {
    return step.createdAt;
  }
  const parts = step.uid.split('_');
  if (parts.length >= 2) {
    const parsed = Number(parts[1]);
    if (Number.isFinite(parsed) && parsed > 1_000_000_000_000) {
      return parsed;
    }
  }
  return fallbackSeq;
}

/**
 * Check whether moving `stepUid` up or down would place a branched step before its `anchorUid`.
 */
export function wouldMoveViolateBranchAnchor(
  steps: RouteStep[],
  stepUid: string,
  direction: 'up' | 'down',
): boolean {
  const idx = steps.findIndex((s) => s.uid === stepUid);
  if (idx === -1) return false;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= steps.length) return false;

  const nextList = [...steps];
  const [moved] = nextList.splice(idx, 1);
  nextList.splice(targetIdx, 0, moved);

  const indexMap = new Map<string, number>();
  nextList.forEach((s, i) => indexMap.set(s.uid, i));

  for (let i = 0; i < nextList.length; i++) {
    const anchor = nextList[i].anchorUid;
    if (anchor) {
      const parentIdx = indexMap.get(anchor);
      if (parentIdx !== undefined && parentIdx >= i) {
        return true;
      }
    }
  }
  return false;
}

export function computeAllTribePlans(
  routesByTribe: Record<string, RouteStep[]>,
): Record<string, TribePlanResult> {
  const globalNeutralOwner: Record<string, string> = {};
  const globalBaseOwner: Record<string, string> = {};
  const eliminatedAtMap: Record<string, number> = {};
  let fallbackElimSeq = 1;
  const explicitGridClaimsByTribe: Record<string, Set<string>> = {};

  BASES.forEach((b) => {
    globalBaseOwner[b.id] = b.id;
    const claimSet = new Set<string>();
    (routesByTribe[b.id] || []).forEach((s) => {
      if (s.mode === 'grid' && s.kind === 'node' && s.targetId) {
        claimSet.add(s.targetId);
      }
    });
    explicitGridClaimsByTribe[b.id] = claimSet;
  });

  const legsByTribe: Record<string, ComputedLeg[]> = {};
  const capturedBasesByTribe: Record<string, string[]> = {};
  const connectedKeysByTribe: Record<string, Set<string>> = {};

  BASES.forEach((base) => {
    const tribeId = base.id;
    const steps = routesByTribe[tribeId] || [];
    const ownOwnedIds = new Set<string>([tribeId]);

    const networkKeys = new Set<string>((GRID.occ[tribeId] || []).map(keyOf));
    const tempNetworkKeys = new Set<string>(networkKeys);
    const connectedHexSet = new Set<string>();
    const stepAnchorCells = new Map<string, [number, number][]>();
    const stepEntityMap = new Map<string, string | undefined>();
    const legs: ComputedLeg[] = [];
    const capturedBases: string[] = [];
    let captureOrder = 1;
    let lastGridWaypointCell: [number, number] | null = null;
    let lastDirectWaypointCell: [number, number] | null = null;

    if (steps.some((s) => s.mode === 'grid')) {
      (GRID.occ[tribeId] || []).forEach((c) => connectedHexSet.add(keyOf(c)));
    }

    steps.forEach((step) => {
      let startCells: [number, number][];
      if (step.anchorUid && stepAnchorCells.has(step.anchorUid)) {
        startCells = stepAnchorCells.get(step.anchorUid)!;
      } else if (step.mode === 'direct') {
        if (lastDirectWaypointCell) {
          startCells = [lastDirectWaypointCell];
        } else {
          startCells = Array.from(tempNetworkKeys).map(parseKey);
        }
      } else if (lastGridWaypointCell) {
        startCells = [lastGridWaypointCell];
      } else {
        startCells = Array.from(networkKeys).map(parseKey);
      }

      const targetCells: [number, number][] =
        step.kind === 'node' && step.targetId && GRID.occ[step.targetId]
          ? GRID.occ[step.targetId]
          : [step.cell];

      const enemyBlocked = new Set<string>();
      const otherOccupied = new Set<string>();
      BASES.forEach((b) => {
        if (b.id !== tribeId && b.id !== step.targetId) {
          enemyBlocked.add(b.id);
        }
        if (b.id !== tribeId) {
          explicitGridClaimsByTribe[b.id]?.forEach((nid) => {
            if (nid !== step.targetId && !ownOwnedIds.has(nid)) {
              otherOccupied.add(nid);
            }
          });
        }
      });

      const hexPath = findNearestNetworkPath(
        startCells,
        targetCells,
        ownOwnedIds,
        enemyBlocked,
        otherOccupied,
      );
      const startCell = hexPath[0] || startCells[0];
      const endCell = hexPath[hexPath.length - 1] || targetCells[0];

      let startEntityId = CELL_TO_ENTITY.get(keyOf(startCell));
      if (!startEntityId && step.anchorUid) {
        startEntityId = stepEntityMap.get(step.anchorUid);
      }

      const points = buildVisualPoints(hexPath, startEntityId, step.targetId);
      const orderIndex = step.kind === 'node' && step.mode === 'grid' ? captureOrder++ : null;
      const passThroughCapturedIds: string[] = [];

      if (step.mode === 'grid') {
        const prevNetworkKeys = new Set(networkKeys);
        hexPath.forEach((c) => {
          const k = keyOf(c);
          networkKeys.add(k);
          connectedHexSet.add(k);

          const eid = CELL_TO_ENTITY.get(k);
          if (eid && eid !== tribeId && eid !== step.targetId) {
            if (NODE_MAP[eid]) {
              const newlyCaptured = !ownOwnedIds.has(eid);
              ownOwnedIds.add(eid);
              globalNeutralOwner[eid] = tribeId;
              (GRID.occ[eid] || []).forEach((nc) => {
                const nk = keyOf(nc);
                networkKeys.add(nk);
                connectedHexSet.add(nk);
              });
              if (newlyCaptured && !passThroughCapturedIds.includes(eid)) {
                passThroughCapturedIds.push(eid);
              }
            } else if (BASE_MAP[eid]) {
              ownOwnedIds.add(eid);
              if (globalBaseOwner[eid] === eid) {
                eliminatedAtMap[eid] = getStepTimestamp(step, fallbackElimSeq++);
              }
              globalBaseOwner[eid] = tribeId;
              if (!capturedBases.includes(eid)) capturedBases.push(eid);
              (GRID.occ[eid] || []).forEach((bc) => {
                const bk = keyOf(bc);
                networkKeys.add(bk);
                connectedHexSet.add(bk);
              });
            }
          }
        });

        const bridges = findAdjacentFriendlyBridges(hexPath, prevNetworkKeys, ownOwnedIds);
        bridges.forEach((bk) => connectedHexSet.add(bk));

        if (step.kind === 'node' && step.targetId) {
          const tid = step.targetId;
          ownOwnedIds.add(tid);
          (GRID.occ[tid] || [endCell]).forEach((c) => {
            const k = keyOf(c);
            networkKeys.add(k);
            connectedHexSet.add(k);
          });

          const targetBridges = findAdjacentFriendlyBridges(
            GRID.occ[tid] || [endCell],
            prevNetworkKeys,
            ownOwnedIds,
          );
          targetBridges.forEach((bk) => connectedHexSet.add(bk));

          stepAnchorCells.set(step.uid, GRID.occ[tid] || [endCell]);
          stepEntityMap.set(step.uid, tid);

          if (NODE_MAP[tid]) {
            globalNeutralOwner[tid] = tribeId;
          } else if (BASE_MAP[tid]) {
            if (!capturedBases.includes(tid)) capturedBases.push(tid);
            if (globalBaseOwner[tid] === tid) {
              eliminatedAtMap[tid] = getStepTimestamp(step, fallbackElimSeq++);
            }
            globalBaseOwner[tid] = tribeId;
          }
          lastGridWaypointCell = null;
        } else {
          stepAnchorCells.set(step.uid, [endCell]);
          stepEntityMap.set(step.uid, undefined);
          lastGridWaypointCell = endCell;
        }
      } else {
        if (step.kind === 'node' && step.targetId) {
          const tid = step.targetId;
          (GRID.occ[tid] || [endCell]).forEach((c) => tempNetworkKeys.add(keyOf(c)));
          stepAnchorCells.set(step.uid, GRID.occ[tid] || [endCell]);
          stepEntityMap.set(step.uid, tid);
          lastDirectWaypointCell = null;
        } else {
          tempNetworkKeys.add(keyOf(endCell));
          stepAnchorCells.set(step.uid, [endCell]);
          stepEntityMap.set(step.uid, undefined);
          lastDirectWaypointCell = endCell;
        }
      }

      legs.push({
        stepUid: step.uid,
        fromCell: startCell,
        toCell: endCell,
        cells: hexPath,
        points,
        mode: step.mode,
        targetId: step.targetId,
        orderIndex,
        note: step.note,
        passThroughCapturedIds: passThroughCapturedIds.length > 0 ? passThroughCapturedIds : undefined,
      });
    });

    legsByTribe[tribeId] = legs;
    capturedBasesByTribe[tribeId] = capturedBases;
    connectedKeysByTribe[tribeId] = connectedHexSet;
  });

  const results: Record<string, TribePlanResult> = {};
  BASES.forEach((base) => {
    const tribeId = base.id;
    const legs = legsByTribe[tribeId] || [];

    let basesCount = 0;
    Object.values(globalBaseOwner).forEach((owner) => {
      if (owner === tribeId) basesCount += 1;
    });
    const lostOwnBase = globalBaseOwner[tribeId] !== tribeId;

    let crystalsCount = 0;
    let towersCount = 0;
    let throneCount = 0;

    const finalOwnedNodes = new Set<string>();
    Object.entries(globalNeutralOwner).forEach(([nid, owner]) => {
      if (owner === tribeId) finalOwnedNodes.add(nid);
    });

    finalOwnedNodes.forEach((nid) => {
      const node = NODE_MAP[nid];
      if (!node) return;
      if (node.type === 'fang' || node.type === 'flag') crystalsCount += 1;
      else if (node.type === 'tower') towersCount += 1;
      else if (node.type === 'throne') throneCount += 1;
    });

    const basesScore = basesCount * BASE_SCORE;
    const crystalsScore = crystalsCount * 30;
    const towersScore = towersCount * 60;
    const throneScore = throneCount * 150;

    results[tribeId] = {
      tribeId,
      legs,
      capturedNodeIds: Array.from(finalOwnedNodes),
      capturedBaseIds: capturedBasesByTribe[tribeId] || [],
      connectedHexKeys: Array.from(connectedKeysByTribe[tribeId] || []),
      lostOwnBase,
      eliminatedAt: lostOwnBase ? eliminatedAtMap[tribeId] : undefined,
      score: lostOwnBase ? 0 : basesScore + crystalsScore + towersScore + throneScore,
      breakdown: {
        basesCount,
        basesScore,
        crystalsCount,
        crystalsScore,
        towersCount,
        towersScore,
        throneCount,
        throneScore,
      },
    };
  });

  return results;
}

/**
 * Rank tribe plans:
 * 1) Higher score first;
 * 2) Non-zero equal scores -> higher tribe power (M) first;
 * 3) Zero scores -> later elimination ranks higher (earlier elimination ranks lower).
 */
export function compareTribePlans(
  a: TribePlanResult,
  b: TribePlanResult,
  tribes: Record<string, TribeInfo>,
): number {
  if (a.score !== b.score) {
    return b.score - a.score;
  }

  const powA = tribes[a.tribeId]?.power;
  const powB = tribes[b.tribeId]?.power;
  const valA = typeof powA === 'number' && Number.isFinite(powA) ? powA : -1;
  const valB = typeof powB === 'number' && Number.isFinite(powB) ? powB : -1;

  if (a.score > 0) {
    if (valA !== valB) {
      return valB - valA;
    }
  } else {
    const elimA = a.eliminatedAt ?? 0;
    const elimB = b.eliminatedAt ?? 0;
    if (elimA !== elimB) {
      return elimB - elimA;
    }
    if (valA !== valB) {
      return valB - valA;
    }
  }

  return (BASE_ORDER_MAP[a.tribeId] ?? 0) - (BASE_ORDER_MAP[b.tribeId] ?? 0);
}

/**
 * Fast real-time hover preview path calculation from current tribe's network/anchor
 * to any hovered node or empty hex cell.
 */
export function computeHoverPreviewPath(
  tribeId: string,
  steps: RouteStep[],
  target:
    | { kind: 'node'; entityId: string; cell: [number, number] }
    | { kind: 'waypoint'; cell: [number, number] },
  mode: RouteMode,
  branchAnchorUid: string | null,
  cachedPlan?: TribePlanResult,
  otherTribeOccupiedIds?: Set<string>,
): { cells: [number, number][]; pathCells: [number, number][]; points: [number, number][] } | null {
  const plan = cachedPlan ?? computeAllTribePlans({ [tribeId]: steps })[tribeId];
  const networkKeys = new Set<string>(
    plan?.connectedHexKeys.length ? plan.connectedHexKeys : (GRID.occ[tribeId] || []).map(keyOf),
  );
  const ownedIds = new Set<string>([
    tribeId,
    ...(plan?.capturedNodeIds || []),
    ...(plan?.capturedBaseIds || []),
  ]);

  const directPool = new Set<string>(networkKeys);
  if (mode === 'direct') {
    steps.forEach((s) => {
      if (s.mode === 'direct') {
        if (s.kind === 'node' && s.targetId && GRID.occ[s.targetId]) {
          GRID.occ[s.targetId].forEach((c) => directPool.add(keyOf(c)));
        } else {
          directPool.add(keyOf(s.cell));
        }
      }
    });
  }

  let startCells: [number, number][] = Array.from(mode === 'direct' ? directPool : networkKeys).map(
    parseKey,
  );
  if (branchAnchorUid) {
    const leg = plan?.legs.find((l) => l.stepUid === branchAnchorUid);
    if (leg) {
      startCells = leg.targetId && GRID.occ[leg.targetId] ? GRID.occ[leg.targetId] : [leg.toCell];
    }
  } else if (mode === 'direct') {
    const lastDirect = [...steps].reverse().find((s) => s.mode === 'direct');
    const lastStep = steps[steps.length - 1];
    if (lastStep && lastStep.mode === 'direct' && lastStep.kind === 'waypoint') {
      startCells = [lastStep.cell];
    } else if (
      lastDirect &&
      lastDirect.kind === 'waypoint' &&
      steps[steps.length - 1] === lastDirect
    ) {
      startCells = [lastDirect.cell];
    }
  } else {
    const lastGrid = [...steps].reverse().find((s) => s.mode === 'grid');
    if (lastGrid && lastGrid.kind === 'waypoint') {
      startCells = [lastGrid.cell];
    }
  }

  const targetId = target.kind === 'node' ? target.entityId : undefined;
  const targetCells: [number, number][] =
    targetId && GRID.occ[targetId] ? GRID.occ[targetId] : [target.cell];

  const enemyBlocked = new Set<string>();
  BASES.forEach((b) => {
    if (b.id !== tribeId && b.id !== targetId) enemyBlocked.add(b.id);
  });

  const hexPath = findNearestNetworkPath(
    startCells,
    targetCells,
    ownedIds,
    enemyBlocked,
    otherTribeOccupiedIds,
  );
  if (hexPath.length === 0) return null;

  const startEntityId = CELL_TO_ENTITY.get(keyOf(hexPath[0]));
  const points = buildVisualPoints(hexPath, startEntityId, targetId);

  if (mode === 'direct') {
    return {
      cells: [],
      pathCells: [],
      points,
    };
  }

  const allHexes = new Map<string, [number, number]>();
  hexPath.forEach((c) => allHexes.set(keyOf(c), c));
  targetCells.forEach((c) => allHexes.set(keyOf(c), c));
  const bridges = findAdjacentFriendlyBridges(targetCells, networkKeys, ownedIds);
  bridges.forEach((bk) => allHexes.set(bk, parseKey(bk)));

  return {
    cells: Array.from(allHexes.values()),
    pathCells: hexPath,
    points,
  };
}

export function getEntityOwnerMap(
  plans: Record<string, TribePlanResult>,
): Record<string, string> {
  const owners: Record<string, string> = {};
  Object.values(plans).forEach((plan) => {
    plan.capturedNodeIds.forEach((nid) => {
      owners[nid] = plan.tribeId;
    });
    plan.capturedBaseIds.forEach((bid) => {
      owners[bid] = plan.tribeId;
    });
  });
  return owners;
}

export function buildRoundedSvgPath(points: [number, number][]): {
  d: string;
  tip: [number, number];
  angle: number;
} {
  if (points.length === 0) {
    return { d: '', tip: [0, 0], angle: 0 };
  }
  if (points.length === 1) {
    return { d: `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`, tip: points[0], angle: 0 };
  }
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
    const tipAngle = Math.atan2(p1[1] - cy, p1[0] - cx);
    return {
      d: `M ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`,
      tip: p1,
      angle: tipAngle,
    };
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const angle = Math.atan2(last[1] - prev[1], last[0] - prev[0]);

  const parts: string[] = [`M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`];
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const mx = (curr[0] + next[0]) / 2;
    const my = (curr[1] + next[1]) / 2;
    parts.push(`Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`);
  }
  parts.push(`L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`);

  return {
    d: parts.join(' '),
    tip: last,
    angle,
  };
}
