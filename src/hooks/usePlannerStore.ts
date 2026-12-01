import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BASES,
  BASE_MAP,
  GRID,
  PathConflictItem,
  RouteMode,
  RouteStep,
  TribeInfo,
  computeAllTribePlans,
  computeHoverPreviewPath,
  detectGlobalGridConflicts,
  detectPathConflicts,
  getOtherTribeOccupiedIds,
  keyOf,
  wouldMoveViolateBranchAnchor,
} from '../data/frozenMap';
import { DetectedTribeHint } from '../utils/imageStitcher';

const ACTIVE_STORAGE_KEY = 'frozen_throne_active_state_v1';
const PRESETS_STORAGE_KEY = 'frozen_throne_presets_v1';

export interface TacticalPreset {
  slot: number;
  name: string;
  updatedAt: number;
  tribes: Record<string, TribeInfo>;
  routesByTribe: Record<string, RouteStep[]>;
  activeTribeId: string;
}

interface PersistedPlannerState {
  tribes: Record<string, TribeInfo>;
  routesByTribe: Record<string, RouteStep[]>;
  activeTribeId: string;
  routeMode: RouteMode;
  showAllTribes: boolean;
}

export function createInitialTribes(): Record<string, TribeInfo> {
  const out: Record<string, TribeInfo> = {};
  BASES.forEach((b) => {
    out[b.id] = {
      id: b.id,
      name: '',
      color: b.defaultColor,
      isMine: b.id === 'b6',
    };
  });
  return out;
}

export function createEmptyRoutes(): Record<string, RouteStep[]> {
  const out: Record<string, RouteStep[]> = {};
  BASES.forEach((b) => {
    out[b.id] = [];
  });
  return out;
}

function normalizeTribes(raw: unknown, fallbackMineId: string): Record<string, TribeInfo> {
  const base = createInitialTribes();
  if (!raw || typeof raw !== 'object') return base;
  const rec = raw as Record<string, Partial<TribeInfo>>;
  const hasExplicitMine = BASES.some((b) => rec[b.id]?.isMine === true);
  BASES.forEach((b) => {
    const item = rec[b.id];
    if (item && typeof item === 'object') {
      base[b.id] = {
        id: b.id,
        name: typeof item.name === 'string' ? item.name : '',
        color: typeof item.color === 'string' && item.color ? item.color : b.defaultColor,
        isMine: hasExplicitMine ? Boolean(item.isMine) : b.id === fallbackMineId,
        power:
          typeof item.power === 'number' && Number.isFinite(item.power) && item.power >= 0
            ? item.power
            : undefined,
      };
    } else {
      base[b.id].isMine = !hasExplicitMine && b.id === fallbackMineId;
    }
  });
  return base;
}

function normalizeRoutes(raw: unknown): Record<string, RouteStep[]> {
  const out = createEmptyRoutes();
  if (!raw || typeof raw !== 'object') return out;
  const rec = raw as Record<string, unknown>;
  BASES.forEach((b) => {
    const list = rec[b.id];
    if (Array.isArray(list)) {
      out[b.id] = list.filter(
        (s): s is RouteStep =>
          Boolean(s) &&
          typeof s === 'object' &&
          typeof (s as RouteStep).uid === 'string' &&
          ((s as RouteStep).kind === 'node' || (s as RouteStep).kind === 'waypoint') &&
          Array.isArray((s as RouteStep).cell) &&
          (s as RouteStep).cell.length === 2 &&
          ((s as RouteStep).mode === 'grid' || (s as RouteStep).mode === 'direct'),
      );
    }
  });
  return out;
}

function loadInitialPersistedState(): PersistedPlannerState {
  const fallback: PersistedPlannerState = {
    tribes: createInitialTribes(),
    routesByTribe: createEmptyRoutes(),
    activeTribeId: 'b6',
    routeMode: 'grid',
    showAllTribes: true,
  };
  try {
    const raw = localStorage.getItem(ACTIVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedPlannerState>;
    const activeId =
      typeof parsed.activeTribeId === 'string' && BASE_MAP[parsed.activeTribeId]
        ? parsed.activeTribeId
        : 'b6';
    return {
      tribes: normalizeTribes(parsed.tribes, activeId),
      routesByTribe: normalizeRoutes(parsed.routesByTribe),
      activeTribeId: activeId,
      routeMode: parsed.routeMode === 'direct' ? 'direct' : 'grid',
      showAllTribes: typeof parsed.showAllTribes === 'boolean' ? parsed.showAllTribes : true,
    };
  } catch {
    return fallback;
  }
}

function loadInitialPresets(): (TacticalPreset | null)[] {
  const empty: (TacticalPreset | null)[] = [null, null, null];
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return empty;
    return [0, 1, 2].map((idx) => {
      const p = parsed[idx];
      if (!p || typeof p !== 'object') return null;
      const activeId =
        typeof p.activeTribeId === 'string' && BASE_MAP[p.activeTribeId] ? p.activeTribeId : 'b6';
      return {
        slot: idx,
        name: typeof p.name === 'string' && p.name.trim() ? p.name : `预案 ${idx + 1}`,
        updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : Date.now(),
        tribes: normalizeTribes(p.tribes, activeId),
        routesByTribe: normalizeRoutes(p.routesByTribe),
        activeTribeId: activeId,
      };
    });
  } catch {
    return empty;
  }
}

function syncStepNoteInHistory(
  stack: Record<string, RouteStep[]>[],
  tribeId: string,
  uid: string,
  note: string,
): Record<string, RouteStep[]>[] {
  let anyChanged = false;
  const updated = stack.map((snapshot) => {
    const list = snapshot[tribeId];
    if (!list || !list.some((s) => s.uid === uid)) return snapshot;
    anyChanged = true;
    return {
      ...snapshot,
      [tribeId]: list.map((s) => (s.uid === uid ? { ...s, note } : s)),
    };
  });
  return anyChanged ? updated : stack;
}

export function usePlannerStore(onEscapeModal?: () => void) {
  const [initial] = useState<PersistedPlannerState>(loadInitialPersistedState);

  const [tribes, setTribes] = useState<Record<string, TribeInfo>>(initial.tribes);
  const [routesByTribe, setRoutesByTribe] = useState<Record<string, RouteStep[]>>(
    initial.routesByTribe,
  );
  const [undoStack, setUndoStack] = useState<Record<string, RouteStep[]>[]>([]);
  const [redoStack, setRedoStack] = useState<Record<string, RouteStep[]>[]>([]);
  const [activeTribeId, setActiveTribeId] = useState<string>(initial.activeTribeId);
  const [showAllTribes, setShowAllTribes] = useState<boolean>(initial.showAllTribes);
  const [routeMode, setRouteMode] = useState<RouteMode>(initial.routeMode);
  const [branchAnchorUid, setBranchAnchorUid] = useState<string | null>(null);
  const [presets, setPresets] = useState<(TacticalPreset | null)[]>(loadInitialPresets);
  const [planLoadSeq, setPlanLoadSeq] = useState<number>(0);

  // Conflict & enemy base capture confirmation modal
  const [pendingConflict, setPendingConflict] = useState<{
    newStep: RouteStep;
    targetBaseId?: string;
    conflicts: PathConflictItem[];
  } | null>(null);

  // Re-click node/waypoint removal confirmation modal
  const [pendingRemoveStep, setPendingRemoveStep] = useState<RouteStep | null>(null);

  const plans = useMemo(() => computeAllTribePlans(routesByTribe), [routesByTribe]);
  const globalConflicts = useMemo(
    () => detectGlobalGridConflicts(routesByTribe, plans),
    [routesByTribe, plans],
  );

  // Keep refs to avoid recreating action callbacks on every route edit
  const routesRef = useRef(routesByTribe);
  routesRef.current = routesByTribe;
  const plansRef = useRef(plans);
  plansRef.current = plans;
  const tribesRef = useRef(tribes);
  tribesRef.current = tribes;

  // Persist active state cleanly to localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const payload: PersistedPlannerState = {
          tribes,
          routesByTribe,
          activeTribeId,
          routeMode,
          showAllTribes,
        };
        localStorage.setItem(ACTIVE_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore quota / privacy mode errors
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [tribes, routesByTribe, activeTribeId, routeMode, showAllTribes]);

  const persistPresets = (next: (TacticalPreset | null)[]) => {
    setPresets(next);
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const commitRoutes = useCallback((next: Record<string, RouteStep[]>) => {
    const prevSnapshot = routesRef.current;
    setUndoStack((prev) => [...prev.slice(-39), prevSnapshot]);
    setRedoStack([]);
    routesRef.current = next;
    setRoutesByTribe(next);
  }, []);

  const selectActiveTribe = useCallback((id: string) => {
    if (!BASE_MAP[id]) return;
    setActiveTribeId(id);
    setBranchAnchorUid(null);
  }, []);

  const applyDetectedTribes = useCallback(
    (detected: DetectedTribeHint[]) => {
      const detectedMine = detected.find((d) => d.isMine)?.id;
      const currentMine = Object.values(tribesRef.current).find((t) => t.isMine)?.id || 'b6';
      const mineId = detectedMine || currentMine;

      setTribes((prev) => {
        const next: Record<string, TribeInfo> = { ...prev };
        detected.forEach((h) => {
          const baseDefault = BASE_MAP[h.id]?.defaultColor;
          next[h.id] = {
            ...next[h.id],
            color: baseDefault || h.color,
            isMine: h.id === mineId,
          };
        });
        return next;
      });
      if (detectedMine) {
        setActiveTribeId(detectedMine);
      }
      setBranchAnchorUid(null);
    },
    [],
  );

  const lastStepTsRef = useRef<number>(0);
  const nextStepTs = useCallback(() => {
    const now = Date.now();
    lastStepTsRef.current = now > lastStepTsRef.current ? now : lastStepTsRef.current + 1;
    return lastStepTsRef.current;
  }, []);

  const updateTribe = useCallback((id: string, patch: Partial<TribeInfo>) => {
    setTribes((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }, []);

  const fillTribeNameIfEmpty = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setTribes((prev) => {
      if (prev[id]?.name?.trim()) return prev;
      return {
        ...prev,
        [id]: { ...prev[id], name: trimmed },
      };
    });
  }, []);

  const setMineTribe = useCallback((id: string) => {
    if (!BASE_MAP[id]) return;
    setTribes((prev) => {
      const next: Record<string, TribeInfo> = {};
      Object.keys(prev).forEach((k) => {
        next[k] = { ...prev[k], isMine: k === id };
      });
      return next;
    });
  }, []);

  const removeStep = useCallback(
    (uid: string) => {
      const curRoutes = routesRef.current;
      const currentSteps = curRoutes[activeTribeId] || [];
      const filtered = currentSteps
        .filter((s) => s.uid !== uid)
        .map((s) => (s.anchorUid === uid ? { ...s, anchorUid: undefined } : s));
      if (branchAnchorUid === uid) setBranchAnchorUid(null);
      commitRoutes({
        ...curRoutes,
        [activeTribeId]: filtered,
      });
    },
    [activeTribeId, branchAnchorUid, commitRoutes],
  );

  const moveStep = useCallback(
    (uid: string, direction: 'up' | 'down'): boolean => {
      const curRoutes = routesRef.current;
      const currentSteps = curRoutes[activeTribeId] || [];
      const idx = currentSteps.findIndex((s) => s.uid === uid);
      if (idx === -1) return false;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= currentSteps.length) return false;
      if (wouldMoveViolateBranchAnchor(currentSteps, uid, direction)) return false;
      const nextList = [...currentSteps];
      const [moved] = nextList.splice(idx, 1);
      nextList.splice(targetIdx, 0, moved);
      commitRoutes({
        ...curRoutes,
        [activeTribeId]: nextList,
      });
      return true;
    },
    [activeTribeId, commitRoutes],
  );

  const updateStepNote = useCallback(
    (uid: string, note: string) => {
      setRoutesByTribe((prev) => {
        const steps = prev[activeTribeId] || [];
        return {
          ...prev,
          [activeTribeId]: steps.map((s) => (s.uid === uid ? { ...s, note } : s)),
        };
      });
      // Keep note text synchronized across existing undo/redo snapshots so undoing steps won't lose notes
      setUndoStack((prev) => syncStepNoteInHistory(prev, activeTribeId, uid, note));
      setRedoStack((prev) => syncStepNoteInHistory(prev, activeTribeId, uid, note));
    },
    [activeTribeId],
  );

  const selectScoringNode = useCallback(
    (entityId: string, cell: [number, number]) => {
      const curRoutes = routesRef.current;
      const curPlans = plansRef.current;
      const currentSteps = curRoutes[activeTribeId] || [];
      if (entityId === activeTribeId) {
        setBranchAnchorUid(null);
        return;
      }

      const existingStep = currentSteps.find(
        (s) => s.kind === 'node' && s.targetId === entityId,
      );
      if (existingStep) {
        setPendingRemoveStep(existingStep);
        return;
      }

      const resolvedCell = GRID.tip[entityId] || cell;
      const newStep: RouteStep = {
        uid: `s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'node',
        targetId: entityId,
        cell: resolvedCell,
        anchorUid: branchAnchorUid || undefined,
        mode: routeMode,
        createdAt: nextStepTs(),
      };

      if (routeMode === 'grid') {
        const otherOccupied = getOtherTribeOccupiedIds(curRoutes, activeTribeId, curPlans);
        const preview = computeHoverPreviewPath(
          activeTribeId,
          currentSteps,
          { kind: 'node', entityId, cell: resolvedCell },
          routeMode,
          branchAnchorUid,
          curPlans[activeTribeId],
          otherOccupied,
        );
        const conflicts = detectPathConflicts(
          activeTribeId,
          preview?.pathCells || [resolvedCell],
          entityId,
          curRoutes,
          curPlans,
        );
        const isEnemyBaseTarget = Boolean(BASE_MAP[entityId] && entityId !== activeTribeId);

        if (isEnemyBaseTarget || conflicts.length > 0) {
          setPendingConflict({
            newStep,
            targetBaseId: isEnemyBaseTarget ? entityId : undefined,
            conflicts,
          });
          return;
        }
      }

      commitRoutes({
        ...curRoutes,
        [activeTribeId]: [...currentSteps, newStep],
      });
      setBranchAnchorUid(null);
    },
    [activeTribeId, branchAnchorUid, routeMode, commitRoutes, nextStepTs],
  );

  const selectWaypointHex = useCallback(
    (cell: [number, number]) => {
      const curRoutes = routesRef.current;
      const curPlans = plansRef.current;
      const currentSteps = curRoutes[activeTribeId] || [];
      const cellKey = keyOf(cell);
      const existingWp = currentSteps.find(
        (s) => s.kind === 'waypoint' && keyOf(s.cell) === cellKey,
      );
      if (existingWp) {
        setPendingRemoveStep(existingWp);
        return;
      }

      const newStep: RouteStep = {
        uid: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'waypoint',
        cell,
        anchorUid: branchAnchorUid || undefined,
        mode: routeMode,
        createdAt: nextStepTs(),
      };

      if (routeMode === 'grid') {
        const otherOccupied = getOtherTribeOccupiedIds(curRoutes, activeTribeId, curPlans);
        const preview = computeHoverPreviewPath(
          activeTribeId,
          currentSteps,
          { kind: 'waypoint', cell },
          routeMode,
          branchAnchorUid,
          curPlans[activeTribeId],
          otherOccupied,
        );
        const conflicts = detectPathConflicts(
          activeTribeId,
          preview?.pathCells || [cell],
          undefined,
          curRoutes,
          curPlans,
        );
        if (conflicts.length > 0) {
          setPendingConflict({ newStep, conflicts });
          return;
        }
      }

      commitRoutes({
        ...curRoutes,
        [activeTribeId]: [...currentSteps, newStep],
      });
      setBranchAnchorUid(null);
    },
    [activeTribeId, branchAnchorUid, routeMode, commitRoutes, nextStepTs],
  );

  const confirmConflictResolution = useCallback(() => {
    if (!pendingConflict) return;
    const { newStep, conflicts } = pendingConflict;

    const removeByTribe = new Map<string, Set<string>>();
    conflicts.forEach((c) => {
      const set = removeByTribe.get(c.ownerTribeId) || new Set<string>();
      c.stepUids.forEach((uid) => set.add(uid));
      removeByTribe.set(c.ownerTribeId, set);
    });

    const nextRoutes: Record<string, RouteStep[]> = { ...routesRef.current };
    removeByTribe.forEach((uidsToRemove, tribeId) => {
      const steps = nextRoutes[tribeId] || [];
      nextRoutes[tribeId] = steps
        .filter((s) => !uidsToRemove.has(s.uid))
        .map((s) =>
          s.anchorUid && uidsToRemove.has(s.anchorUid) ? { ...s, anchorUid: undefined } : s,
        );
    });

    const curSteps = nextRoutes[activeTribeId] || [];
    nextRoutes[activeTribeId] = [...curSteps, { ...newStep, createdAt: nextStepTs() }];

    commitRoutes(nextRoutes);
    setPendingConflict(null);
    setBranchAnchorUid(null);
  }, [pendingConflict, activeTribeId, commitRoutes, nextStepTs]);

  const confirmRemoveStep = useCallback(() => {
    if (!pendingRemoveStep) return;
    removeStep(pendingRemoveStep.uid);
    setPendingRemoveStep(null);
  }, [pendingRemoveStep, removeStep]);

  const undo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, routesRef.current]);
    setUndoStack((u) => u.slice(0, -1));
    routesRef.current = prev;
    setRoutesByTribe(prev);
    setBranchAnchorUid(null);
  }, [undoStack]);

  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, routesRef.current]);
    setRedoStack((r) => r.slice(0, -1));
    routesRef.current = next;
    setRoutesByTribe(next);
    setBranchAnchorUid(null);
  }, [redoStack]);

  const clearActiveRoute = useCallback(() => {
    const curRoutes = routesRef.current;
    if ((curRoutes[activeTribeId] || []).length === 0) return;
    setBranchAnchorUid(null);
    commitRoutes({
      ...curRoutes,
      [activeTribeId]: [],
    });
  }, [activeTribeId, commitRoutes]);

  const clearAllRoutes = useCallback(() => {
    setBranchAnchorUid(null);
    commitRoutes(createEmptyRoutes());
  }, [commitRoutes]);

  const resetMatch = useCallback(() => {
    setBranchAnchorUid(null);
    commitRoutes(createEmptyRoutes());
    setTribes(createInitialTribes());
    setActiveTribeId('b6');
    setPlanLoadSeq((v) => v + 1);
  }, [commitRoutes]);

  const savePreset = useCallback(
    (slot: number, customName?: string) => {
      if (slot < 0 || slot > 2) return;
      const next = [...presets];
      const existingName = presets[slot]?.name;
      next[slot] = {
        slot,
        name: customName?.trim() || existingName || `预案 ${slot + 1}`,
        updatedAt: Date.now(),
        tribes: JSON.parse(JSON.stringify(tribesRef.current)),
        routesByTribe: JSON.parse(JSON.stringify(routesRef.current)),
        activeTribeId,
      };
      persistPresets(next);
    },
    [presets, activeTribeId],
  );

  const renamePreset = useCallback(
    (slot: number, name: string) => {
      if (slot < 0 || slot > 2 || !presets[slot]) return;
      const trimmed = name.trim();
      if (!trimmed) return;
      const next = [...presets];
      next[slot] = { ...next[slot]!, name: trimmed };
      persistPresets(next);
    },
    [presets],
  );

  const loadPreset = useCallback(
    (slot: number, keepCurrentTribeNames = false) => {
      const p = presets[slot];
      if (!p) return;
      setUndoStack((prev) => [...prev.slice(-39), routesRef.current]);
      setRedoStack([]);
      const normalized = normalizeTribes(p.tribes, p.activeTribeId);
      if (keepCurrentTribeNames) {
        const curTribes = tribesRef.current;
        BASES.forEach((b) => {
          if (curTribes[b.id]?.name || curTribes[b.id]?.power !== undefined) {
            normalized[b.id] = {
              ...normalized[b.id],
              name: curTribes[b.id]?.name || normalized[b.id].name,
              power:
                curTribes[b.id]?.power !== undefined
                  ? curTribes[b.id].power
                  : normalized[b.id].power,
            };
          }
        });
      }
      setTribes(normalized);
      const nextRoutes = normalizeRoutes(p.routesByTribe);
      routesRef.current = nextRoutes;
      setRoutesByTribe(nextRoutes);
      setActiveTribeId(p.activeTribeId);
      setBranchAnchorUid(null);
      setPlanLoadSeq((v) => v + 1);
    },
    [presets],
  );

  const deletePreset = useCallback(
    (slot: number) => {
      if (slot < 0 || slot > 2) return;
      const next = [...presets];
      next[slot] = null;
      persistPresets(next);
    },
    [presets],
  );

  const exportPlanJson = useCallback((): string => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        activeTribeId,
        tribes: tribesRef.current,
        routesByTribe: routesRef.current,
      },
      null,
      2,
    );
  }, [activeTribeId]);

  const importPlanJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== 'object' || !parsed.routesByTribe) return false;
        const activeId =
          typeof parsed.activeTribeId === 'string' && BASE_MAP[parsed.activeTribeId]
            ? parsed.activeTribeId
            : activeTribeId;
        const nextTribes = normalizeTribes(parsed.tribes, activeId);
        const nextRoutes = normalizeRoutes(parsed.routesByTribe);
        setUndoStack((prev) => [...prev.slice(-39), routesRef.current]);
        setRedoStack([]);
        setTribes(nextTribes);
        routesRef.current = nextRoutes;
        setRoutesByTribe(nextRoutes);
        setActiveTribeId(activeId);
        setBranchAnchorUid(null);
        setPlanLoadSeq((v) => v + 1);
        return true;
      } catch {
        return false;
      }
    },
    [activeTribeId],
  );

  // Global keyboard shortcuts (Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo, Esc cancel)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (pendingConflict) {
          setPendingConflict(null);
          return;
        }
        if (pendingRemoveStep) {
          setPendingRemoveStep(null);
          return;
        }
        if (branchAnchorUid) {
          setBranchAnchorUid(null);
          return;
        }
        onEscapeModal?.();
        return;
      }

      if (isEditingText) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, branchAnchorUid, pendingConflict, pendingRemoveStep, onEscapeModal]);

  return {
    tribes,
    routesByTribe,
    plans,
    globalConflicts,
    activeTribeId,
    showAllTribes,
    setShowAllTribes,
    routeMode,
    setRouteMode,
    branchAnchorUid,
    setBranchAnchorUid,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    pendingConflict,
    setPendingConflict,
    pendingRemoveStep,
    setPendingRemoveStep,
    presets,
    planLoadSeq,
    selectActiveTribe,
    applyDetectedTribes,
    updateTribe,
    fillTribeNameIfEmpty,
    setMineTribe,
    removeStep,
    moveStep,
    updateStepNote,
    selectScoringNode,
    selectWaypointHex,
    confirmConflictResolution,
    confirmRemoveStep,
    undo,
    redo,
    clearActiveRoute,
    clearAllRoutes,
    resetMatch,
    savePreset,
    renamePreset,
    loadPreset,
    deletePreset,
    exportPlanJson,
    importPlanJson,
  };
}
