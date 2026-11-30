export type NodeKind = 'base' | 'fang' | 'flag' | 'tower' | 'throne';

export interface BaseDef {
  id: string;
  pos: string;
  x: number;
  y: number;
  defaultColor: string;
}

export interface NodeDef {
  id: string;
  type: Exclude<NodeKind, 'base'>;
  name: string;
  label: string;
  score: number;
  x: number;
  y: number;
}

export interface TribeInfo {
  id: string;
  name: string;
  color: string;
  isMine: boolean;
}

export type RouteMode = 'grid' | 'direct';

export interface RouteStep {
  uid: string;
  kind: 'node' | 'waypoint';
  targetId?: string;
  cell: [number, number];
  anchorUid?: string;
  mode: RouteMode;
  note?: string;
}

export interface ComputedLeg {
  stepUid: string;
  fromCell: [number, number];
  toCell: [number, number];
  cells: [number, number][];
  points: [number, number][];
  mode: RouteMode;
  targetId?: string;
  orderIndex: number | null;
  note?: string;
}

export interface TribePlanResult {
  tribeId: string;
  legs: ComputedLeg[];
  capturedNodeIds: string[];
  capturedBaseIds: string[];
  /** All hex keys that form this tribe's connected territory & road passage */
  connectedHexKeys: string[];
  lostOwnBase: boolean;
  score: number;
  breakdown: {
    basesCount: number;
    basesScore: number;
    crystalsCount: number;
    crystalsScore: number;
    towersCount: number;
    towersScore: number;
    throneCount: number;
    throneScore: number;
  };
}

export const MAP_CANVAS_SIZE = 1024;
export const BASE_SCORE = 10;

export const TRIBE_PALETTE = [
  '#4FD1C5', // 浅蓝绿
  '#EF4444', // 炽焰红
  '#C084FC', // 浅紫
  '#EC4899', // 蔷薇粉
  '#7AA698', // 浅灰绿
  '#22C55E', // 翡翠绿
  '#3B82F6', // 深海蓝
  '#F97316', // 琥珀橙
  '#38BDF8', // 冰川蓝
  '#FACC15', // 曜金黄
];

export const BASES: BaseDef[] = [
  { id: 'b1', pos: '左上', x: 203, y: 80, defaultColor: '#4FD1C5' },  // 浅蓝绿
  { id: 'b2', pos: '正上', x: 512, y: 64, defaultColor: '#EF4444' },  // 红
  { id: 'b3', pos: '右上', x: 868, y: 103, defaultColor: '#C084FC' }, // 浅紫
  { id: 'b4', pos: '左中', x: 68, y: 427, defaultColor: '#EC4899' },  // 粉
  { id: 'b5', pos: '右中', x: 957, y: 556, defaultColor: '#7AA698' }, // 浅灰绿
  { id: 'b6', pos: '左下', x: 201, y: 896, defaultColor: '#22C55E' }, // 绿
  { id: 'b7', pos: '正下', x: 512, y: 917, defaultColor: '#3B82F6' }, // 蓝
  { id: 'b8', pos: '右下', x: 824, y: 895, defaultColor: '#F97316' }, // 橙
];

export const NODES: NodeDef[] = [
  { id: 'm1', type: 'fang', name: '幽暗城', label: '幽暗城·西北', score: 30, x: 203, y: 243 },
  { id: 'm2', type: 'fang', name: '熔岩要塞', label: '熔岩要塞·正北', score: 30, x: 514, y: 220 },
  { id: 'm3', type: 'fang', name: '暮光堡垒', label: '暮光堡垒·东北', score: 30, x: 780, y: 220 },
  { id: 'm4', type: 'fang', name: '风暴峭壁', label: '风暴峭壁·正西', score: 30, x: 246, y: 493 },
  { id: 'm5', type: 'fang', name: '暴风要塞', label: '暴风要塞·正东', score: 30, x: 778, y: 492 },
  { id: 'm6', type: 'fang', name: '贫瘠之地', label: '贫瘠之地·西南', score: 30, x: 247, y: 766 },
  { id: 'm7', type: 'fang', name: '赞加沼泽', label: '赞加沼泽·正南', score: 30, x: 513, y: 766 },
  { id: 'm8', type: 'fang', name: '艾尔文森林', label: '艾尔文森林·东南', score: 30, x: 823, y: 743 },
  { id: 'throne', type: 'throne', name: '冰封王座', label: '冰封王座', score: 150, x: 512, y: 492 },
  { id: 't1', type: 'tower', name: '灰熊丘陵', label: '灰熊丘陵·左上', score: 60, x: 365, y: 358 },
  { id: 't2', type: 'tower', name: '嚎风峡湾', label: '嚎风峡湾·右上', score: 60, x: 661, y: 358 },
  { id: 't3', type: 'tower', name: '龙骨荒原', label: '龙骨荒原·左下', score: 60, x: 365, y: 632 },
  { id: 't4', type: 'tower', name: '晶歌森林', label: '晶歌森林·右下', score: 60, x: 663, y: 630 },
  { id: 'f1', type: 'flag', name: '北风苔原', label: '北风苔原·内北', score: 30, x: 513, y: 356 },
  { id: 'f2', type: 'flag', name: '冰冠冰川', label: '冰冠冰川·内南', score: 30, x: 514, y: 630 },
];

export const GRID = {
  colsp: 44.46,
  h: 45.46,
  ox: 22.841,
  oy: 44.944,
  tiles: [
    [0, 9], [1, 8], [1, 9], [2, 9], [3, 1], [3, 5], [3, 6], [3, 7], [3, 9], [3, 12], [3, 13], [3, 14], [3, 19],
    [4, 1], [4, 2], [4, 3], [4, 4], [4, 5], [4, 8], [4, 10], [4, 12], [4, 15], [4, 17], [4, 18], [4, 19], [4, 20],
    [5, 1], [5, 5], [5, 6], [5, 8], [5, 10], [5, 11], [5, 15], [5, 16], [5, 19],
    [6, 4], [6, 5], [6, 7], [6, 9], [6, 10], [6, 12], [6, 13], [6, 15], [6, 17],
    [7, 3], [7, 7], [7, 13], [7, 14], [7, 16],
    [8, 4], [8, 6], [8, 7], [8, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [8, 16],
    [9, 4], [9, 5], [9, 7], [9, 13], [9, 16],
    [10, 1], [10, 5], [10, 7], [10, 10], [10, 11], [10, 14], [10, 16], [10, 20],
    [11, 0], [11, 1], [11, 2], [11, 3], [11, 4], [11, 6], [11, 7], [11, 8], [11, 9], [11, 10], [11, 11], [11, 12], [11, 13], [11, 14], [11, 16], [11, 17], [11, 18], [11, 19], [11, 20],
    [12, 1], [12, 5], [12, 7], [12, 10], [12, 11], [12, 14], [12, 16], [12, 20],
    [13, 4], [13, 7], [13, 13], [13, 15], [13, 16],
    [14, 4], [14, 7], [14, 8], [14, 9], [14, 10], [14, 11], [14, 12], [14, 13], [14, 14], [14, 15], [14, 17],
    [15, 3], [15, 6], [15, 7], [15, 13], [15, 17],
    [16, 4], [16, 6], [16, 8], [16, 9], [16, 11], [16, 12], [16, 14], [16, 15], [16, 16], [16, 17],
    [17, 4], [17, 5], [17, 9], [17, 10], [17, 12], [17, 15], [17, 19],
    [18, 2], [18, 4], [18, 6], [18, 9], [18, 11], [18, 13], [18, 14], [18, 15], [18, 16], [18, 17], [18, 18], [18, 19], [18, 20],
    [19, 1], [19, 2], [19, 3], [19, 6], [19, 7], [19, 8], [19, 11], [19, 14], [19, 15], [19, 19],
    [20, 2], [20, 12], [21, 11], [21, 12], [22, 12],
  ] as [number, number][],
  occ: {
    b1: [[3, 1], [4, 1], [4, 2], [4, 3], [5, 1]],
    b2: [[10, 1], [11, 0], [11, 1], [11, 2], [12, 1]],
    b3: [[18, 2], [19, 1], [19, 2], [19, 3], [20, 2]],
    b4: [[0, 9], [1, 8], [1, 9], [2, 9], [3, 9]],
    b5: [[19, 11], [20, 12], [21, 11], [21, 12], [22, 12]],
    b6: [[3, 19], [4, 17], [4, 18], [4, 19], [4, 20], [5, 19]],
    b7: [[10, 20], [11, 17], [11, 18], [11, 19], [11, 20], [12, 20]],
    b8: [[17, 19], [18, 17], [18, 18], [18, 19], [18, 20], [19, 19]],
    m1: [[4, 5]],
    m2: [[11, 4]],
    m3: [[17, 4]],
    m4: [[5, 10]],
    m5: [[17, 10]],
    m6: [[5, 16]],
    m7: [[11, 16]],
    m8: [[18, 16]],
    throne: [[10, 10], [10, 11], [11, 9], [11, 10], [11, 11], [12, 10], [12, 11]],
    t1: [[7, 7], [8, 7], [8, 8]],
    t2: [[14, 7], [14, 8], [15, 7]],
    t3: [[7, 13], [8, 13], [8, 14]],
    t4: [[14, 13], [14, 14], [15, 13]],
    f1: [[11, 7]],
    f2: [[11, 13]],
  } as Record<string, [number, number][]>,
  tip: {
    b1: [4, 1], b2: [11, 0], b3: [19, 1], b4: [1, 8],
    b5: [21, 11], b6: [4, 18], b7: [11, 19], b8: [18, 18],
    m1: [4, 5], m2: [11, 4], m3: [17, 4], m4: [5, 10],
    m5: [17, 10], m6: [5, 16], m7: [11, 16], m8: [18, 16],
    throne: [11, 10], t1: [8, 7], t2: [14, 7], t3: [8, 13], t4: [14, 13],
    f1: [11, 7], f2: [11, 13],
  } as Record<string, [number, number]>,
};

export function keyOf(cell: [number, number]): string {
  return `${cell[0]},${cell[1]}`;
}

export function parseKey(k: string): [number, number] {
  const [q, s] = k.split(',').map(Number);
  return [q, s];
}

export function cellXY(cell: [number, number]): [number, number] {
  const [q, s] = cell;
  return [
    GRID.ox + GRID.colsp * q,
    GRID.oy + GRID.h * s + (q % 2) * (GRID.h / 2),
  ];
}

// Exact squashed hexagon half-dimensions matching GRID.colsp (1.5 * 29.64 = 44.46) and GRID.h (2 * 22.73 = 45.46)
export const HEX_HALF_W = 29.64;
export const HEX_HALF_H = 22.73;

export function hexCornerPoints(cx: number, cy: number, scale = 1): [number, number][] {
  const w2 = HEX_HALF_W * scale;
  const h2 = HEX_HALF_H * scale;
  return [
    [cx - w2, cy],
    [cx - w2 / 2, cy - h2],
    [cx + w2 / 2, cy - h2],
    [cx + w2, cy],
    [cx + w2 / 2, cy + h2],
    [cx - w2 / 2, cy + h2],
  ];
}

export function nbrsOf(q: number, s: number): [number, number][] {
  return q % 2 === 0
    ? [[q, s - 1], [q, s + 1], [q + 1, s - 1], [q - 1, s - 1], [q + 1, s], [q - 1, s]]
    : [[q, s - 1], [q, s + 1], [q + 1, s], [q - 1, s], [q + 1, s + 1], [q - 1, s + 1]];
}

export const WALKSET: Set<string> = (() => {
  const set = new Set<string>();
  GRID.tiles.forEach((c) => set.add(keyOf(c)));
  Object.values(GRID.occ).forEach((cells) => cells.forEach((c) => set.add(keyOf(c))));
  return set;
})();

export const CELL_TO_ENTITY: Map<string, string> = (() => {
  const map = new Map<string, string>();
  Object.entries(GRID.occ).forEach(([id, cells]) => {
    cells.forEach((c) => map.set(keyOf(c), id));
  });
  return map;
})();

export const NODE_MAP: Record<string, NodeDef> = Object.fromEntries(
  NODES.map((n) => [n.id, n]),
);

export const BASE_MAP: Record<string, BaseDef> = Object.fromEntries(
  BASES.map((b) => [b.id, b]),
);

export function getEntityPosition(id: string): [number, number] {
  const b = BASE_MAP[id];
  if (b) return [b.x, b.y];
  const n = NODE_MAP[id];
  if (n) return [n.x, n.y];
  const tip = GRID.tip[id];
  return tip ? cellXY(tip) : [512, 512];
}

export function getEntityScore(id: string): number {
  if (BASE_MAP[id]) return BASE_SCORE;
  return NODE_MAP[id]?.score ?? 0;
}

export function getEntityLabel(id: string, tribes?: Record<string, TribeInfo>): string {
  if (BASE_MAP[id]) {
    const t = tribes?.[id];
    return t?.name?.trim() ? t.name.trim() : `${BASE_MAP[id].pos}大本营`;
  }
  return NODE_MAP[id]?.label ?? id;
}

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
            stepCost = 220;
          } else if (!ownedIds.has(entityId)) {
            stepCost = 60;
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
function findAdjacentFriendlyBridges(
  newEntityCells: [number, number][],
  existingFriendlyKeys: Set<string>,
  ownedIds: Set<string>,
): string[] {
  const newKeys = new Set(newEntityCells.map(keyOf));
  const extraKeys: string[] = [];

  // BFS outward up to 4 empty road steps from newEntityCells to spot adjacent friendly territories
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
      // Only bridge through empty road tiles or friendly-owned hexes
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

  // Compute polyline segment lengths to pick the true arc-length midpoint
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
  // Prefer offsetting slightly upward for cleaner readability
  if (ny > 0.35) {
    nx = -nx;
    ny = -ny;
  }
  return { x: mx, y: my, nx, ny };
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

export function computeAllTribePlans(
  routesByTribe: Record<string, RouteStep[]>,
): Record<string, TribePlanResult> {
  const globalNeutralOwner: Record<string, string> = {};
  const globalBaseOwner: Record<string, string> = {};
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
      Object.entries(globalNeutralOwner).forEach(([nid, owner]) => {
        if (owner !== tribeId && nid !== step.targetId && !ownOwnedIds.has(nid)) {
          otherOccupied.add(nid);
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
      const endCell = hexPath[hexPath.length - 1] || step.cell;

      const startEntityId =
        (step.anchorUid && stepEntityMap.get(step.anchorUid)) ||
        CELL_TO_ENTITY.get(keyOf(startCell));

      const points = buildVisualPoints(
        hexPath,
        startEntityId,
        step.kind === 'node' ? step.targetId : undefined,
      );

      let orderIndex: number | null = null;

      if (step.mode === 'grid') {
        // Connect adjacent friendly hex corridors before merging new target into networkKeys
        const bridges = findAdjacentFriendlyBridges(targetCells, networkKeys, ownOwnedIds);
        bridges.forEach((bk) => {
          connectedHexSet.add(bk);
          networkKeys.add(bk);
          tempNetworkKeys.add(bk);
        });

        hexPath.forEach((c) => {
          const k = keyOf(c);
          networkKeys.add(k);
          tempNetworkKeys.add(k);
          connectedHexSet.add(k);
          const eid = CELL_TO_ENTITY.get(k);
          if (eid && NODE_MAP[eid] && !ownOwnedIds.has(eid)) {
            ownOwnedIds.add(eid);
            globalNeutralOwner[eid] = tribeId;
            (GRID.occ[eid] || []).forEach((oc) => {
              const ok = keyOf(oc);
              networkKeys.add(ok);
              tempNetworkKeys.add(ok);
              connectedHexSet.add(ok);
            });
          }
        });

        if (step.kind === 'node' && step.targetId) {
          const tid = step.targetId;
          orderIndex = captureOrder++;
          ownOwnedIds.add(tid);
          (GRID.occ[tid] || []).forEach((c) => {
            const ck = keyOf(c);
            networkKeys.add(ck);
            tempNetworkKeys.add(ck);
            connectedHexSet.add(ck);
          });
          stepAnchorCells.set(step.uid, GRID.occ[tid] || [endCell]);
          stepEntityMap.set(step.uid, tid);

          if (NODE_MAP[tid]) {
            globalNeutralOwner[tid] = tribeId;
          } else if (BASE_MAP[tid] && tid !== tribeId) {
            if (!capturedBases.includes(tid)) capturedBases.push(tid);
            globalBaseOwner[tid] = tribeId;
          }
          lastGridWaypointCell = null;
        } else {
          stepAnchorCells.set(step.uid, [endCell]);
          stepEntityMap.set(step.uid, undefined);
          lastGridWaypointCell = endCell;
        }
      } else {
        // Temporary 'direct' mode: hexes do NOT highlight, nodes do NOT claim ownership/conflict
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
 * Fast real-time hover preview path calculation from current tribe's network/anchor
 * to any hovered node or empty hex cell.
 */
export function computeHoverPreviewPath(
  tribeId: string,
  steps: RouteStep[],
  target: { kind: 'node'; entityId: string; cell: [number, number] } | { kind: 'waypoint'; cell: [number, number] },
  mode: RouteMode,
  branchAnchorUid: string | null,
  cachedPlan?: TribePlanResult,
  otherTribeOccupiedIds?: Set<string>,
): { cells: [number, number][]; pathCells: [number, number][]; points: [number, number][] } | null {
  const plan = cachedPlan ?? computeAllTribePlans({ [tribeId]: steps })[tribeId];
  const networkKeys = new Set<string>(
    plan?.connectedHexKeys.length ? plan.connectedHexKeys : (GRID.occ[tribeId] || []).map(keyOf),
  );
  const ownedIds = new Set<string>([tribeId, ...(plan?.capturedNodeIds || []), ...(plan?.capturedBaseIds || [])]);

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

  let startCells: [number, number][] = Array.from(mode === 'direct' ? directPool : networkKeys).map(parseKey);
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
    } else if (lastDirect && lastDirect.kind === 'waypoint' && steps[steps.length - 1] === lastDirect) {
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

export interface PathConflictStepImpact {
  stepUid: string;
  targetId?: string;
  isDirectTarget: boolean;
}

export interface PathConflictItem {
  nodeId: string;
  ownerTribeId: string;
  stepUids: string[];
  impacts: PathConflictStepImpact[];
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

export interface GlobalGridConflict {
  nodeId: string;
  tribeIds: string[];
}

/**
 * Detect if multiple tribes simultaneously have committed `grid` steps targeting
 * the same neutral node or base (e.g., after JSON import or step reordering).
 */
export function detectGlobalGridConflicts(
  routesByTribe: Record<string, RouteStep[]>,
): GlobalGridConflict[] {
  const claimantsByNode = new Map<string, string[]>();

  BASES.forEach((b) => {
    const steps = routesByTribe[b.id] || [];
    steps.forEach((s) => {
      if (s.mode === 'grid' && s.kind === 'node' && s.targetId) {
        const list = claimantsByNode.get(s.targetId) || [];
        if (!list.includes(b.id)) list.push(b.id);
        claimantsByNode.set(s.targetId, list);
      }
    });
  });

  const out: GlobalGridConflict[] = [];
  claimantsByNode.forEach((tribeIds, nodeId) => {
    if (tribeIds.length > 1) {
      out.push({ nodeId, tribeIds });
    }
  });
  return out;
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
