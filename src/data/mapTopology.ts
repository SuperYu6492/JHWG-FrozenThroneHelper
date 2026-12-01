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
  power?: number;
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
  createdAt?: number;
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
  passThroughCapturedIds?: string[];
}

export interface TribePlanResult {
  tribeId: string;
  legs: ComputedLeg[];
  capturedNodeIds: string[];
  capturedBaseIds: string[];
  /** All hex keys that form this tribe's connected territory & road passage */
  connectedHexKeys: string[];
  lostOwnBase: boolean;
  eliminatedAt?: number;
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

export interface GlobalGridConflict {
  nodeId: string;
  tribeIds: string[];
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
    [18, 2], [18, 4], [18, 6], [18, 9], [18, 11], [18, 13], [18, 14], [18, 16], [18, 17], [18, 18], [18, 19], [18, 20],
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
    m3: [[17, 4], [17, 5]],
    m4: [[5, 10]],
    m5: [[17, 9], [17, 10]],
    m6: [[5, 16]],
    m7: [[11, 16]],
    m8: [[18, 16]],
    throne: [[10, 10], [10, 11], [11, 9], [11, 10], [11, 11], [12, 10], [12, 11]],
    t1: [[7, 7], [8, 7], [8, 8]],
    t2: [[14, 7], [14, 8], [15, 7]],
    t3: [[7, 13], [8, 13], [8, 14]],
    t4: [[14, 13], [14, 14], [15, 13]],
    f1: [[10, 7], [11, 6], [11, 7], [12, 7]],
    f2: [[11, 13], [11, 14], [12, 14], [10, 14]],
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

export const BASE_ORDER_MAP: Record<string, number> = Object.fromEntries(
  BASES.map((b, idx) => [b.id, idx]),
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

export function formatTribePowerTag(power?: number): string {
  if (typeof power !== 'number' || !Number.isFinite(power) || power < 0) return '';
  return `${Number.isInteger(power) ? power : Number(power.toFixed(1))}M`;
}
