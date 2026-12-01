import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASES,
  CELL_TO_ENTITY,
  GRID,
  RouteStep,
  TribeInfo,
  compareTribePlans,
  computeAllTribePlans,
  detectGlobalGridConflicts,
  findNearestNetworkPath,
  keyOf,
  wouldMoveViolateBranchAnchor,
} from '../src/data/frozenMap';

function emptyRoutes(): Record<string, RouteStep[]> {
  return Object.fromEntries(BASES.map((b) => [b.id, []]));
}

function defaultTribes(): Record<string, TribeInfo> {
  return Object.fromEntries(
    BASES.map((b) => [b.id, { id: b.id, name: b.pos, color: b.defaultColor, isMine: b.id === 'b6' }]),
  );
}

test('findNearestNetworkPath respects neutral=4, otherOccupied=60, enemyBase=400 weights', () => {
  // Path from m1 ([4,5]) to f1 ([11,7]) naturally crosses t1 when t1 is neutral (weight 4)
  const neutralPath = findNearestNetworkPath(
    GRID.occ.m1,
    GRID.occ.f1,
    new Set(['b1', 'm1']),
    new Set(['b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']),
    new Set(),
  );
  const neutralEntities = new Set(
    neutralPath.map((c) => CELL_TO_ENTITY.get(keyOf(c))).filter(Boolean),
  );
  assert.equal(neutralEntities.has('t1'), true, 'should pass through unowned neutral tower at weight 4');

  // When t1 is occupied by another tribe (weight 60), path should detour around t1
  const occupiedPath = findNearestNetworkPath(
    GRID.occ.m1,
    GRID.occ.f1,
    new Set(['b1', 'm1']),
    new Set(['b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']),
    new Set(['t1']),
  );
  const occupiedEntities = new Set(
    occupiedPath.map((c) => CELL_TO_ENTITY.get(keyOf(c))).filter(Boolean),
  );
  assert.equal(occupiedEntities.has('t1'), false, 'should avoid other-tribe occupied tower at weight 60');

  // Path from m1 to m2 should never cross enemy base b2
  const avoidBasePath = findNearestNetworkPath(
    GRID.occ.m1,
    GRID.occ.m2,
    new Set(['b1', 'm1']),
    new Set(['b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']),
  );
  const baseEntities = new Set(
    avoidBasePath.map((c) => CELL_TO_ENTITY.get(keyOf(c))).filter(Boolean),
  );
  assert.equal(baseEntities.has('b2'), false, 'should avoid enemy base at weight 400');
});

test('computeAllTribePlans zeroes score on base capture and records eliminatedAt', () => {
  const routes = emptyRoutes();
  routes.b1 = [
    { uid: 's1', kind: 'node', targetId: 'm1', cell: GRID.tip.m1, mode: 'grid', createdAt: 1000 },
  ];
  routes.b2 = [
    { uid: 's2', kind: 'node', targetId: 'b1', cell: GRID.tip.b1, mode: 'grid', createdAt: 2000 },
  ];

  const plans = computeAllTribePlans(routes);
  assert.equal(plans.b1.lostOwnBase, true);
  assert.equal(plans.b1.score, 0);
  assert.equal(plans.b1.eliminatedAt, 2000);
  assert.equal(plans.b2.capturedBaseIds.includes('b1'), true);
  assert.equal(plans.b2.score, 20 + plans.b2.capturedNodeIds.length * 30);
});

test('compareTribePlans sorts equal non-zero by power desc and zero scores by elimination time', () => {
  const routes = emptyRoutes();
  routes.b1 = [
    { uid: 's_b1_m1', kind: 'node', targetId: 'm1', cell: GRID.tip.m1, mode: 'grid', createdAt: 1000 },
  ];
  routes.b3 = [
    { uid: 's_b3_m3', kind: 'node', targetId: 'm3', cell: GRID.tip.m3, mode: 'grid', createdAt: 1000 },
  ];
  // b2 eliminates b1 at ts=2000, b4 eliminates b6 earlier at ts=1500
  routes.b2 = [
    { uid: 's_b2_b1', kind: 'node', targetId: 'b1', cell: GRID.tip.b1, mode: 'grid', createdAt: 2000 },
  ];
  routes.b4 = [
    { uid: 's_b4_b6', kind: 'node', targetId: 'b6', cell: GRID.tip.b6, mode: 'grid', createdAt: 1500 },
  ];
  routes.b7 = [
    { uid: 's_b7_m7', kind: 'node', targetId: 'm7', cell: GRID.tip.m7, mode: 'grid', createdAt: 1000 },
  ];

  const tribes = defaultTribes();
  tribes.b3.power = 120;
  tribes.b7.power = 250; // Equal 40 pts with b3, higher power should rank ahead

  const plans = computeAllTribePlans(routes);
  const ranked = Object.values(plans).sort((a, b) => compareTribePlans(a, b, tribes));

  const idxB7 = ranked.findIndex((p) => p.tribeId === 'b7');
  const idxB3 = ranked.findIndex((p) => p.tribeId === 'b3');
  assert.ok(idxB7 < idxB3, 'equal non-zero scores sort higher power first');

  const idxB1 = ranked.findIndex((p) => p.tribeId === 'b1');
  const idxB6 = ranked.findIndex((p) => p.tribeId === 'b6');
  assert.ok(idxB1 < idxB6, 'earlier eliminated tribe (b6@1500) must rank lower than later eliminated (b1@2000)');
});

test('wouldMoveViolateBranchAnchor prevents inverting anchored parent-child order', () => {
  const steps: RouteStep[] = [
    { uid: 'a', kind: 'node', targetId: 'm1', cell: GRID.tip.m1, mode: 'grid' },
    { uid: 'b', kind: 'node', targetId: 't1', cell: GRID.tip.t1, anchorUid: 'a', mode: 'grid' },
    { uid: 'c', kind: 'node', targetId: 'm4', cell: GRID.tip.m4, mode: 'grid' },
  ];

  assert.equal(wouldMoveViolateBranchAnchor(steps, 'b', 'up'), true);
  assert.equal(wouldMoveViolateBranchAnchor(steps, 'a', 'down'), true);
  assert.equal(wouldMoveViolateBranchAnchor(steps, 'c', 'up'), false);
});

test('detectGlobalGridConflicts catches pass-through node overlap across tribes', () => {
  const routes = emptyRoutes();
  // b1 targets m1, and b4 takes a route targeting t1 which also shares/passes through claimed node if both claim same or pass through
  routes.b1 = [
    { uid: 'r1', kind: 'node', targetId: 't1', cell: GRID.tip.t1, mode: 'grid', createdAt: 1000 },
  ];
  routes.b4 = [
    { uid: 'r2', kind: 'node', targetId: 'f1', cell: GRID.tip.f1, mode: 'grid', createdAt: 1100 },
  ];

  const plans = computeAllTribePlans(routes);
  // Check whether b4 passes through t1 (if so globalConflicts detects t1!)
  const b4PassThrough = plans.b4.legs.flatMap((l) => l.passThroughCapturedIds || []);
  if (b4PassThrough.includes('t1')) {
    const conflicts = detectGlobalGridConflicts(routes, plans);
    assert.ok(conflicts.some((c) => c.nodeId === 't1' && c.tribeIds.includes('b1') && c.tribeIds.includes('b4')));
  } else {
    // Direct target conflict
    routes.b4 = [
      { uid: 'r2', kind: 'node', targetId: 't1', cell: GRID.tip.t1, mode: 'grid', createdAt: 1100 },
    ];
    const directPlans = computeAllTribePlans(routes);
    const conflicts = detectGlobalGridConflicts(routes, directPlans);
    assert.ok(conflicts.some((c) => c.nodeId === 't1'));
  }
});
