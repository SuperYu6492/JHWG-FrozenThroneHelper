import {
  BASES,
  CELL_TO_ENTITY,
  GlobalGridConflict,
  PathConflictItem,
  PathConflictStepImpact,
  RouteStep,
  TribePlanResult,
  WALKSET,
  keyOf,
  nbrsOf,
  parseKey,
} from './mapTopology';

export function findNearestNetworkPath(
  sourceCells: [number, number][],
  targetCells: [number, number][],
  ownedIds: Set<string>,
  enemyBlockedIds: Set<string>,
  otherTribeOccupiedIds?: Set<string>,
): [number, number][] {
  const targetKeys = new Set(targetCells.map(keyOf));
  const startKeys = new Set(sourceCells.map(keyOf));

  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const queue: string[] = [];

  startKeys.forEach((k) => {
    dist.set(k, 0);
    queue.push(k);
  });

  let hitKey: string | null = null;

  while (queue.length > 0) {
    let bestIdx = 0;
    let bestDist = dist.get(queue[0]) ?? Infinity;
    for (let i = 1; i < queue.length; i++) {
      const d = dist.get(queue[i]) ?? Infinity;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const cur = queue.splice(bestIdx, 1)[0];
    if (visited.has(cur)) continue;
    visited.add(cur);

    if (targetKeys.has(cur)) {
      hitKey = cur;
      break;
    }

    const [q, s] = parseKey(cur);
    const curDist = dist.get(cur) ?? 0;
    const neighbors = nbrsOf(q, s);

    for (let i = 0; i < neighbors.length; i++) {
      const nk = keyOf(neighbors[i]);
      if (!WALKSET.has(nk) || visited.has(nk)) continue;

      let stepCost = 1;
      if (!startKeys.has(nk) && !targetKeys.has(nk)) {
        const entityId = CELL_TO_ENTITY.get(nk);
        if (entityId) {
          if (enemyBlockedIds.has(entityId)) {
            stepCost = 400;
          } else if (otherTribeOccupiedIds?.has(entityId)) {
            stepCost = 60;
          } else if (!ownedIds.has(entityId)) {
            stepCost = 4;
          }
        }
      }

      const nd = curDist + stepCost;
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        prev.set(nk, cur);
        queue.push(nk);
      }
    }
  }

  if (!hitKey) {
    return [sourceCells[0], targetCells[0]];
  }

  const result: [number, number][] = [];
  let trace: string | undefined = hitKey;
  while (trace) {
    result.push(parseKey(trace));
    trace = prev.get(trace);
  }
  return result.reverse();
}

/**
 * Find short unobstructed empty-hex corridors (<= 4 empty tiles) bridging
 * a newly captured node to ANY other neighboring friendly nodes/hexes,
 * so the hex grid passage connects automatically while arrows stay single & clean.
 */
export function findAdjacentFriendlyBridges(
  newEntityCells: [number, number][],
  existingFriendlyKeys: Set<string>,
  ownedIds: Set<string>,
): string[] {
  const newKeys = new Set(newEntityCells.map(keyOf));
  const extraKeys: string[] = [];

  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const queue: string[] = [];

  newKeys.forEach((k) => {
    dist.set(k, 0);
    queue.push(k);
  });

  const hits: string[] = [];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const d = dist.get(cur) ?? 0;
    if (d > 0 && existingFriendlyKeys.has(cur)) {
      hits.push(cur);
      continue;
    }
    if (d >= 4) continue;

    const [q, s] = parseKey(cur);
    for (const nb of nbrsOf(q, s)) {
      const nk = keyOf(nb);
      if (!WALKSET.has(nk) || newKeys.has(nk) || dist.has(nk)) continue;
      const eid = CELL_TO_ENTITY.get(nk);
      if (eid && !ownedIds.has(eid)) continue;
      dist.set(nk, d + 1);
      prev.set(nk, cur);
      queue.push(nk);
    }
  }

  hits.forEach((hit) => {
    let trace: string | undefined = hit;
    while (trace) {
      extraKeys.push(trace);
      trace = prev.get(trace);
    }
  });

  return extraKeys;
}

export function getOtherTribeOccupiedIds(
  routesByTribe: Record<string, RouteStep[]>,
  excludeTribeId: string,
  plans?: Record<string, TribePlanResult>,
): Set<string> {
  const occupied = new Set<string>();
  BASES.forEach((b) => {
    if (b.id === excludeTribeId) return;
    (routesByTribe[b.id] || []).forEach((s) => {
      if (s.mode === 'grid' && s.kind === 'node' && s.targetId && s.targetId !== excludeTribeId) {
        occupied.add(s.targetId);
      }
    });
    const plan = plans?.[b.id];
    if (plan) {
      plan.capturedNodeIds.forEach((nid) => occupied.add(nid));
    }
  });
  return occupied;
}

export function detectPathConflicts(
  activeTribeId: string,
  pathCells: [number, number][],
  targetId: string | undefined,
  routesByTribe: Record<string, RouteStep[]>,
  plans: Record<string, TribePlanResult>,
): PathConflictItem[] {
  const touchedEntities: string[] = [];
  const seen = new Set<string>();

  const pushEntity = (eid: string | undefined) => {
    if (!eid || eid === activeTribeId || seen.has(eid)) return;
    seen.add(eid);
    touchedEntities.push(eid);
  };

  pathCells.forEach((c) => pushEntity(CELL_TO_ENTITY.get(keyOf(c))));
  if (targetId) pushEntity(targetId);

  const conflicts: PathConflictItem[] = [];

  touchedEntities.forEach((eid) => {
    BASES.forEach((b) => {
      const otherId = b.id;
      if (otherId === activeTribeId) return;
      const otherPlan = plans[otherId];
      if (!otherPlan) return;

      const ownsNode =
        otherPlan.capturedNodeIds.includes(eid) || otherPlan.capturedBaseIds.includes(eid);
      if (!ownsNode) return;

      const otherSteps = routesByTribe[otherId] || [];
      const impactMap = new Map<string, PathConflictStepImpact>();

      otherSteps.forEach((s) => {
        if (s.mode === 'grid' && s.kind === 'node' && s.targetId === eid) {
          impactMap.set(s.uid, {
            stepUid: s.uid,
            targetId: s.targetId,
            isDirectTarget: true,
          });
        }
      });

      otherPlan.legs.forEach((leg) => {
        if (leg.mode === 'grid') {
          const hits = leg.cells.some((c) => CELL_TO_ENTITY.get(keyOf(c)) === eid);
          if (hits && !impactMap.has(leg.stepUid)) {
            impactMap.set(leg.stepUid, {
              stepUid: leg.stepUid,
              targetId: leg.targetId,
              isDirectTarget: leg.targetId === eid,
            });
          }
        }
      });

      if (impactMap.size > 0) {
        conflicts.push({
          nodeId: eid,
          ownerTribeId: otherId,
          stepUids: Array.from(impactMap.keys()),
          impacts: Array.from(impactMap.values()),
        });
      }
    });
  });

  return conflicts;
}

/**
 * Detect if multiple tribes simultaneously claim or pass-through-capture
 * the same neutral node or base in `grid` mode.
 */
export function detectGlobalGridConflicts(
  routesByTribe: Record<string, RouteStep[]>,
  plans?: Record<string, TribePlanResult>,
): GlobalGridConflict[] {
  const claimantsByNode = new Map<string, string[]>();
  const addClaim = (nodeId: string, tribeId: string) => {
    if (nodeId === tribeId) return;
    const list = claimantsByNode.get(nodeId) || [];
    if (!list.includes(tribeId)) list.push(tribeId);
    claimantsByNode.set(nodeId, list);
  };

  BASES.forEach((b) => {
    const steps = routesByTribe[b.id] || [];
    steps.forEach((s) => {
      if (s.mode === 'grid' && s.kind === 'node' && s.targetId) {
        addClaim(s.targetId, b.id);
      }
    });

    const plan = plans?.[b.id];
    if (plan) {
      plan.legs.forEach((leg) => {
        if (leg.mode === 'grid' && leg.passThroughCapturedIds) {
          leg.passThroughCapturedIds.forEach((nid) => addClaim(nid, b.id));
        }
      });
    }
  });

  const out: GlobalGridConflict[] = [];
  claimantsByNode.forEach((tribeIds, nodeId) => {
    if (tribeIds.length > 1) {
      out.push({ nodeId, tribeIds });
    }
  });
  return out;
}
