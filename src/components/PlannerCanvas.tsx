import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BASES,
  CELL_TO_ENTITY,
  GRID,
  GlobalGridConflict,
  MAP_CANVAS_SIZE,
  RouteMode,
  RouteStep,
  TribeInfo,
  TribePlanResult,
  buildRoundedSvgPath,
  cellXY,
  computeHoverPreviewPath,
  detectPathConflicts,
  getEntityLabel,
  getEntityOwnerMap,
  getEntityScore,
  getOtherTribeOccupiedIds,
  hexCornerPoints,
  keyOf,
} from '../data/frozenMap';
import { useViewportTransform } from '../hooks/useViewportTransform';
import { GridTransform } from '../utils/imageStitcher';
import {
  CalloutLayoutInput,
  buildArrowheadInnerPathD,
  buildArrowheadPathD,
  buildMidChevronPathD,
  buildOrderedVisiblePlans,
  buildTraversedHexStyleMap,
  getEffectiveArrowPull,
  getRouteVisualMetrics,
  resolveCalloutLayouts,
  sampleRouteDirectionalMarks,
} from '../utils/routeLayout';
import { MapNodesLayer } from './MapNodesLayer';
import { PlannerHud } from './PlannerHud';

interface PlannerCanvasProps {
  visible: boolean;
  stitchedUrl: string | null;
  stitchedSize: { w: number; h: number } | null;
  gridTransform: GridTransform;
  tribes: Record<string, TribeInfo>;
  plans: Record<string, TribePlanResult>;
  globalConflicts: GlobalGridConflict[];
  routesByTribe: Record<string, RouteStep[]>;
  activeTribeId: string;
  showAllTribes: boolean;
  routeMode: RouteMode;
  branchAnchorUid: string | null;
  highlightedStepUid?: string | null;
  onSelectActiveTribe: (id: string) => void;
  onSelectScoringNode: (entityId: string, cell: [number, number]) => void;
  onSelectWaypointHex: (cell: [number, number]) => void;
  onSelectBranchAnchor: (stepUid: string | null) => void;
}

export const PlannerCanvas: React.FC<PlannerCanvasProps> = ({
  visible,
  stitchedUrl,
  stitchedSize,
  gridTransform,
  tribes,
  plans,
  globalConflicts,
  routesByTribe,
  activeTribeId,
  showAllTribes,
  routeMode,
  branchAnchorUid,
  highlightedStepUid = null,
  onSelectActiveTribe,
  onSelectScoringNode,
  onSelectWaypointHex,
  onSelectBranchAnchor,
}) => {
  const [hoveredHex, setHoveredHex] = useState<string | null>(null);
  const [hoveredEntity, setHoveredEntity] = useState<string | null>(null);
  const [flashEntity, setFlashEntity] = useState<string | null>(null);

  const hoverRafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);

  const worldW = stitchedUrl && stitchedSize ? stitchedSize.w : MAP_CANVAS_SIZE;
  const worldH = stitchedUrl && stitchedSize ? stitchedSize.h : MAP_CANVAS_SIZE;

  const gt: GridTransform = stitchedUrl ? gridTransform : { ox: 0, oy: 0, scale: 1 };

  const toWorld = useCallback(
    (pt: [number, number]): [number, number] => [
      gt.ox + pt[0] * gt.scale,
      gt.oy + pt[1] * gt.scale,
    ],
    [gt.ox, gt.oy, gt.scale],
  );

  // Precompute all 168 squashed hex polygon coordinate strings only when grid calibration changes
  const hexPolygons = useMemo(
    () =>
      GRID.tiles.map((cell) => {
        const k = keyOf(cell);
        const entityId = CELL_TO_ENTITY.get(k);
        const [cx, cy] = toWorld(cellXY(cell));
        const ratio = entityId ? 0.96 : 0.94;
        const pointsStr = hexCornerPoints(cx, cy, ratio * gt.scale)
          .map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`)
          .join(' ');
        const isBaseCell = entityId ? Boolean(BASES.find((b) => b.id === entityId)) : false;
        return { k, entityId, isBaseCell, pointsStr };
      }),
    [toWorld, gt.scale, stitchedUrl],
  );

  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        cancelAnimationFrame(hoverRafRef.current);
      }
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const clearHover = useCallback(() => {
    if (hoverRafRef.current !== null) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
    setHoveredEntity((prev) => (prev === null ? prev : null));
    setHoveredHex((prev) => (prev === null ? prev : null));
  }, []);

  const handleHoverMove = useCallback((clientX: number, clientY: number) => {
    lastPointerPosRef.current = { x: clientX, y: clientY };
    if (hoverRafRef.current === null) {
      hoverRafRef.current = requestAnimationFrame(() => {
        hoverRafRef.current = null;
        const pos = lastPointerPosRef.current;
        if (!pos) return;
        const target = document.elementFromPoint(pos.x, pos.y);
        const nodeEl = target?.closest('[data-entity-id]') as HTMLElement | null;
        const hexEl = target?.closest('[data-hex-key]') as HTMLElement | null;
        const nextEntity = nodeEl?.dataset.entityId || null;
        const nextHex = nextEntity ? null : hexEl?.dataset.hexKey || null;
        setHoveredEntity((prev) => (prev === nextEntity ? prev : nextEntity));
        setHoveredHex((prev) => (prev === nextHex ? prev : nextHex));
      });
    }
  }, []);

  const triggerNodeClickRing = useCallback((eid: string) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashEntity(eid);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlashEntity((prev) => (prev === eid ? null : prev));
    }, 650);
  }, []);

  const handleCanvasTap = useCallback(
    (clientX: number, clientY: number) => {
      const target = document.elementFromPoint(clientX, clientY);
      const nodeEl = target?.closest('[data-entity-id]') as HTMLElement | null;
      const stepEl = target?.closest('[data-step-uid]') as HTMLElement | null;
      const hexEl = target?.closest('[data-hex-key]') as HTMLElement | null;

      if (stepEl && stepEl.dataset.stepUid) {
        onSelectBranchAnchor(
          branchAnchorUid === stepEl.dataset.stepUid ? null : stepEl.dataset.stepUid,
        );
      } else if (nodeEl && nodeEl.dataset.entityId) {
        const eid = nodeEl.dataset.entityId;
        triggerNodeClickRing(eid);
        const tip = GRID.tip[eid] || [11, 10];
        onSelectScoringNode(eid, tip);
      } else if (hexEl && hexEl.dataset.hexKey) {
        const [q, s] = hexEl.dataset.hexKey.split(',').map(Number);
        onSelectWaypointHex([q, s]);
      }
    },
    [
      branchAnchorUid,
      onSelectBranchAnchor,
      onSelectScoringNode,
      onSelectWaypointHex,
      triggerNodeClickRing,
    ],
  );

  const {
    containerRef,
    view,
    fitToScreen,
    zoomByCenter,
    handleWheel,
    handlePointerDown,
    handlePointerMove,
    handlePointerUpOrCancel,
  } = useViewportTransform({
    visible,
    worldW,
    worldH,
    onTap: handleCanvasTap,
    onHoverMove: handleHoverMove,
    onClearHover: clearHover,
  });

  // Real-time hover preview path calculation & conflict detection (reuses memoized activePlan)
  const activeSteps = routesByTribe[activeTribeId] || [];
  const activeCachedPlan = plans[activeTribeId];
  const otherTribeOccupiedIds = useMemo(
    () => getOtherTribeOccupiedIds(routesByTribe, activeTribeId, plans),
    [routesByTribe, activeTribeId, plans],
  );

  const highlightedEntityId = useMemo(() => {
    if (!highlightedStepUid) return null;
    const step = activeSteps.find((s) => s.uid === highlightedStepUid);
    return step?.kind === 'node' ? step.targetId || null : null;
  }, [highlightedStepUid, activeSteps]);

  const hoverPreview = useMemo(() => {
    if (hoveredEntity) {
      if (hoveredEntity === activeTribeId) return null;
      const alreadyStep = activeSteps.some(
        (s) => s.kind === 'node' && s.targetId === hoveredEntity,
      );
      if (alreadyStep) return null;
      return computeHoverPreviewPath(
        activeTribeId,
        activeSteps,
        { kind: 'node', entityId: hoveredEntity, cell: GRID.tip[hoveredEntity] || [11, 10] },
        routeMode,
        branchAnchorUid,
        activeCachedPlan,
        otherTribeOccupiedIds,
      );
    }
    if (hoveredHex) {
      const [q, s] = hoveredHex.split(',').map(Number);
      return computeHoverPreviewPath(
        activeTribeId,
        activeSteps,
        { kind: 'waypoint', cell: [q, s] },
        routeMode,
        branchAnchorUid,
        activeCachedPlan,
        otherTribeOccupiedIds,
      );
    }
    return null;
  }, [
    hoveredEntity,
    hoveredHex,
    activeTribeId,
    activeSteps,
    routeMode,
    branchAnchorUid,
    activeCachedPlan,
    otherTribeOccupiedIds,
  ]);

  const hoverConflicts = useMemo(() => {
    if (!hoverPreview || routeMode === 'direct') return [];
    return detectPathConflicts(
      activeTribeId,
      hoverPreview.pathCells,
      hoveredEntity || undefined,
      routesByTribe,
      plans,
    );
  }, [hoverPreview, routeMode, activeTribeId, hoveredEntity, routesByTribe, plans]);

  const hasHoverConflict = hoverConflicts.length > 0;
  const effectiveShowAllTribes = showAllTribes || hasHoverConflict;

  const entityOwnerMap = useMemo(() => getEntityOwnerMap(plans), [plans]);
  const hoverConflictNodeSet = useMemo(
    () => new Set(hoverConflicts.map((c) => c.nodeId)),
    [hoverConflicts],
  );

  const visiblePlans = useMemo(
    () => buildOrderedVisiblePlans(plans, activeTribeId, effectiveShowAllTribes),
    [plans, effectiveShowAllTribes, activeTribeId],
  );

  // Connected friendly hex tiles (path + target occupancy + adjacent bridges), dimmed if base is lost
  const traversedHexStyle = useMemo(
    () => buildTraversedHexStyleMap(visiblePlans, tribes),
    [visiblePlans, tribes],
  );

  const previewHexSet = useMemo(() => {
    const s = new Set<string>();
    hoverPreview?.cells.forEach((c) => s.add(keyOf(c)));
    return s;
  }, [hoverPreview]);

  const metrics = useMemo(() => getRouteVisualMetrics(gt.scale), [gt.scale]);

  // Shared SVG geometry & collision-avoided note callout layout
  const { renderedTribeLegs, resolvedCallouts } = useMemo(() => {
    const calloutInputs: CalloutLayoutInput[] = [];
    const tribeGroups = visiblePlans.map((plan) => {
      const col = tribes[plan.tribeId]?.color || '#38BDF8';
      const isActive = plan.tribeId === activeTribeId;
      const legItems = plan.legs
        .map((leg) => {
          const mappedPts = leg.points.map(toWorld);
          const pathData = buildRoundedSvgPath(mappedPts);
          if (!pathData.d) return null;
          const startEntityId = CELL_TO_ENTITY.get(keyOf(leg.fromCell));
          const { totalLen, chevrons } = sampleRouteDirectionalMarks(
            mappedPts,
            gt.scale,
            startEntityId,
            leg.targetId,
          );
          const arrowPull = getEffectiveArrowPull(
            leg.targetId,
            totalLen,
            metrics.arrowSize,
            gt.scale,
          );
          if (leg.note?.trim()) {
            calloutInputs.push({
              id: `${plan.tribeId}:${leg.stepUid}`,
              leg,
              mappedPts,
              color: col,
            });
          }
          return { leg, pathData, chevrons, arrowPull };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return { plan, col, isActive, legItems };
    });

    const prioritizedCallouts = [
      ...calloutInputs.filter((c) => c.id.startsWith(`${activeTribeId}:`)),
      ...calloutInputs.filter((c) => !c.id.startsWith(`${activeTribeId}:`)),
    ];

    return {
      renderedTribeLegs: tribeGroups,
      resolvedCallouts: resolveCalloutLayouts(prioritizedCallouts, worldW, worldH, gt.scale),
    };
  }, [visiblePlans, activeTribeId, tribes, toWorld, worldW, worldH, gt.scale, metrics.arrowSize]);

  const activeInfo = tribes[activeTribeId];
  const activeBase = BASES.find((b) => b.id === activeTribeId);
  const activeColor = activeInfo?.color || activeBase?.defaultColor || '#38BDF8';
  const s = gt.scale;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={clearHover}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className="relative h-full w-full select-none overflow-hidden bg-[#070f18] touch-none cursor-grab active:cursor-grabbing"
    >
      {/* Transformed Map Stage */}
      <div
        style={{
          transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.scale})`,
          transformOrigin: '0 0',
          width: worldW,
          height: worldH,
        }}
        className="relative will-change-transform"
      >
        {stitchedUrl ? (
          <img
            src={stitchedUrl}
            alt="冰封王座拼接底图"
            draggable={false}
            className="pointer-events-none block h-full w-full"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,#112236_0%,#08101a_75%)]" />
        )}

        <svg
          width={worldW}
          height={worldH}
          viewBox={`0 0 ${worldW} ${worldH}`}
          className="absolute inset-0 overflow-visible"
        >
          {/* 1. Walkable Hex Grid Layer */}
          <g>
            {hexPolygons.map(({ k, entityId, isBaseCell, pointsStr }) => {
              const hexStyle = traversedHexStyle.get(k);
              const isPreviewHex = previewHexSet.has(k);
              const isHoveredEmpty = !entityId && hoveredHex === k;
              const baseFill =
                !stitchedUrl && isBaseCell && entityId
                  ? `${tribes[entityId]?.color || '#38BDF8'}28`
                  : undefined;

              // In stitched screenshot mode, keep idle tiles borderless so no extra hex grid overlaps game art
              const strokeCol = isPreviewHex
                ? activeColor
                : hexStyle
                  ? `${hexStyle.color}${hexStyle.lost ? '55' : 'D0'}`
                  : isHoveredEmpty
                    ? 'rgba(125, 211, 252, 0.55)'
                    : stitchedUrl
                      ? 'transparent'
                      : isBaseCell && entityId
                        ? `${tribes[entityId]?.color || '#38BDF8'}60`
                        : 'rgba(148, 195, 235, 0.22)';

              return (
                <polygon
                  key={k}
                  points={pointsStr}
                  data-hex-key={!entityId ? k : undefined}
                  className={!entityId ? 'cursor-pointer transition-colors duration-75' : ''}
                  fill={
                    isPreviewHex
                      ? `${activeColor}58`
                      : hexStyle
                        ? `${hexStyle.color}${hexStyle.lost ? '20' : '48'}`
                        : isHoveredEmpty
                          ? 'rgba(56, 189, 248, 0.14)'
                          : baseFill
                            ? baseFill
                            : stitchedUrl
                              ? 'transparent'
                              : entityId
                                ? 'rgba(34, 56, 80, 0.84)'
                                : 'rgba(24, 41, 61, 0.72)'
                  }
                  stroke={strokeCol}
                  strokeWidth={
                    isPreviewHex
                      ? 2.2 * s
                      : hexStyle
                        ? (hexStyle.lost ? 1.2 : 1.8) * s
                        : 1 * s
                  }
                />
              );
            })}
          </g>

          {/* 2. Real-time Hover Preview Route */}
          {hoverPreview && hoverPreview.points.length >= 2 && (
            <g pointerEvents="none" opacity={0.9}>
              {(() => {
                const mappedPts = hoverPreview.points.map(toWorld);
                const { d, tip, angle } = buildRoundedSvgPath(mappedPts);
                if (!d) return null;
                const startEntityId =
                  hoverPreview.pathCells.length > 0
                    ? CELL_TO_ENTITY.get(keyOf(hoverPreview.pathCells[0]))
                    : undefined;
                const targetEntityId = hoveredEntity || undefined;
                const { totalLen, chevrons } = sampleRouteDirectionalMarks(
                  mappedPts,
                  s,
                  startEntityId,
                  targetEntityId,
                );
                const previewPull = getEffectiveArrowPull(
                  targetEntityId,
                  totalLen,
                  metrics.previewArrowSize,
                  s,
                );
                const deg = (angle * 180) / Math.PI;
                const dash =
                  routeMode === 'direct'
                    ? `${metrics.directDash[0]} ${metrics.directDash[1]}`
                    : `${metrics.previewGridDash[0]} ${metrics.previewGridDash[1]}`;
                return (
                  <>
                    <path
                      d={d}
                      fill="none"
                      stroke="#050b14"
                      strokeWidth={metrics.previewOuterWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={dash}
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={activeColor}
                      strokeWidth={metrics.previewInnerWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={dash}
                    />
                    {chevrons.map((ch, cIdx) => (
                      <g
                        key={`pv-ch-${cIdx}`}
                        transform={`translate(${ch.x}, ${ch.y}) rotate(${(ch.angle * 180) / Math.PI})`}
                      >
                        <path
                          d={buildMidChevronPathD(metrics.chevronSize * 0.9)}
                          fill="rgba(255,255,255,0.9)"
                          stroke="#050b14"
                          strokeWidth={metrics.chevronStrokeWidth * 0.9}
                          strokeLinejoin="round"
                        />
                      </g>
                    ))}
                    <g transform={`translate(${tip[0]}, ${tip[1]}) rotate(${deg})`}>
                      <path
                        d={buildArrowheadPathD(metrics.previewArrowSize, previewPull)}
                        fill={activeColor}
                        stroke="#050b14"
                        strokeWidth={metrics.previewArrowStrokeWidth}
                        strokeLinejoin="round"
                      />
                      <path
                        d={buildArrowheadInnerPathD(metrics.previewArrowSize, previewPull)}
                        fill="rgba(255,255,255,0.36)"
                      />
                    </g>
                  </>
                );
              })()}
            </g>
          )}

          {/* 3. Committed Bold Route Lines, Prominent Arrowheads & Step Badges */}
          <g>
            {renderedTribeLegs.map(({ plan, col, isActive, legItems }) => (
              <g
                key={plan.tribeId}
                opacity={plan.lostOwnBase ? 0.35 : isActive ? 1 : 0.85}
              >
                {legItems.map(({ leg, pathData, chevrons, arrowPull }) => {
                  const { d, tip, angle } = pathData;
                  const deg = (angle * 180) / Math.PI;
                  const directDash =
                    leg.mode === 'direct'
                      ? `${metrics.directDash[0]} ${metrics.directDash[1]}`
                      : undefined;
                  const isStepHighlighted = isActive && highlightedStepUid === leg.stepUid;

                  return (
                    <g key={leg.stepUid}>
                      {isStepHighlighted && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#FDE047"
                          strokeOpacity={0.48}
                          strokeWidth={metrics.outerWidth + 6 * s}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={directDash}
                        />
                      )}
                      <path
                        d={d}
                        fill="none"
                        stroke="#050b14"
                        strokeWidth={metrics.outerWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={directDash}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={col}
                        strokeWidth={metrics.innerWidth}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={directDash}
                      />
                      {isActive && !plan.lostOwnBase && leg.mode !== 'direct' && (
                        <path
                          d={d}
                          fill="none"
                          stroke="rgba(255,255,255,0.38)"
                          strokeWidth={Math.max(2, metrics.innerWidth * 0.38)}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={`${8 * s} ${20 * s}`}
                          className="animate-route-flow"
                          style={{ ['--flow-dash-end' as string]: `${-28 * s}` }}
                        />
                      )}

                      {chevrons.map((ch, cIdx) => (
                        <g
                          key={`ch-${leg.stepUid}-${cIdx}`}
                          transform={`translate(${ch.x}, ${ch.y}) rotate(${(ch.angle * 180) / Math.PI})`}
                        >
                          <path
                            d={buildMidChevronPathD(metrics.chevronSize)}
                            fill="rgba(255,255,255,0.94)"
                            stroke="#050b14"
                            strokeWidth={metrics.chevronStrokeWidth}
                            strokeLinejoin="round"
                          />
                        </g>
                      ))}

                      <g transform={`translate(${tip[0]}, ${tip[1]}) rotate(${deg})`}>
                        <path
                          d={buildArrowheadPathD(metrics.arrowSize, arrowPull)}
                          fill={col}
                          stroke="#050b14"
                          strokeWidth={metrics.arrowStrokeWidth}
                          strokeLinejoin="round"
                        />
                        <path
                          d={buildArrowheadInnerPathD(metrics.arrowSize, arrowPull)}
                          fill="rgba(255,255,255,0.38)"
                        />
                      </g>

                      {leg.orderIndex !== null ? (
                        <g
                          data-step-uid={isActive ? leg.stepUid : undefined}
                          className={isActive ? 'cursor-pointer' : ''}
                          transform={`translate(${tip[0] + metrics.badgeOffset}, ${tip[1] - metrics.badgeOffset})`}
                        >
                          <circle
                            r={metrics.badgeRadius}
                            fill={col}
                            stroke={
                              isStepHighlighted
                                ? '#FDE047'
                                : branchAnchorUid === leg.stepUid
                                  ? '#ffffff'
                                  : '#050b14'
                            }
                            strokeWidth={
                              isStepHighlighted || branchAnchorUid === leg.stepUid
                                ? 3.8 * s
                                : 3.2 * s
                            }
                          />
                          <circle
                            r={metrics.badgeInnerRadius}
                            fill="none"
                            stroke="rgba(255,255,255,0.45)"
                            strokeWidth={1.1 * s}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#040b14"
                            fontSize={metrics.badgeFontSize}
                            fontWeight="900"
                            className="font-mono-num"
                          >
                            {leg.orderIndex}
                          </text>
                        </g>
                      ) : leg.mode === 'direct' && leg.targetId ? (
                        <g
                          data-step-uid={isActive ? leg.stepUid : undefined}
                          className={isActive ? 'cursor-pointer' : ''}
                          transform={`translate(${tip[0] + metrics.badgeOffset}, ${tip[1] - metrics.badgeOffset})`}
                        >
                          <circle
                            r={metrics.tempBadgeRadius}
                            fill="#06101c"
                            stroke={
                              isStepHighlighted
                                ? '#FDE047'
                                : branchAnchorUid === leg.stepUid
                                  ? '#ffffff'
                                  : col
                            }
                            strokeWidth={Math.max(2.6, 3 * s)}
                            strokeDasharray={`${4 * s} ${3 * s}`}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={col}
                            fontSize={metrics.tempBadgeFontSize}
                            fontWeight="900"
                          >
                            临
                          </text>
                        </g>
                      ) : (
                        <g
                          data-step-uid={isActive ? leg.stepUid : undefined}
                          className={isActive ? 'cursor-pointer' : ''}
                          transform={`translate(${tip[0]}, ${tip[1]})`}
                        >
                          <circle
                            r={metrics.waypointRadius}
                            fill="#050b14"
                            stroke={
                              isStepHighlighted
                                ? '#FDE047'
                                : branchAnchorUid === leg.stepUid
                                  ? '#ffffff'
                                  : col
                            }
                            strokeWidth={Math.max(3, 3.5 * s)}
                          />
                          <circle r={metrics.waypointDotRadius} fill={col} />
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            ))}
          </g>

          {/* 4 & 5. Neutral Scoring Nodes & Outer Tribe Bases */}
          <MapNodesLayer
            scale={s}
            stitchedUrl={stitchedUrl}
            toWorld={toWorld}
            tribes={tribes}
            plans={plans}
            activeColor={activeColor}
            hoveredEntity={hoveredEntity}
            flashEntity={flashEntity}
            highlightedEntityId={highlightedEntityId}
            hasHoverConflict={hasHoverConflict}
            hoverConflictNodeSet={hoverConflictNodeSet}
            entityOwnerMap={entityOwnerMap}
          />

          {/* 6. Top-Most Collision-Avoided Tactical Note Callouts */}
          <g pointerEvents="none">
            {resolvedCallouts.map((c) => (
              <g key={c.id}>
                <line
                  x1={c.anchorX}
                  y1={c.anchorY}
                  x2={c.cx}
                  y2={c.cy}
                  stroke="#050b14"
                  strokeWidth={3.6 * s}
                  strokeLinecap="round"
                />
                <line
                  x1={c.anchorX}
                  y1={c.anchorY}
                  x2={c.cx}
                  y2={c.cy}
                  stroke={c.color}
                  strokeWidth={1.6 * s}
                  strokeLinecap="round"
                />
                <circle
                  cx={c.anchorX}
                  cy={c.anchorY}
                  r={Math.max(4, 4.6 * s)}
                  fill={c.color}
                  stroke="#050b14"
                  strokeWidth={1.8 * s}
                />
                <g transform={`translate(${c.cx - c.boxW / 2}, ${c.cy - c.boxH / 2})`}>
                  <rect
                    x={0}
                    y={0}
                    width={c.boxW}
                    height={c.boxH}
                    rx={6 * s}
                    fill="rgba(6, 14, 25, 0.94)"
                    stroke={c.color}
                    strokeWidth={Math.max(1.6, 1.8 * s)}
                  />
                  <rect
                    x={1.5 * s}
                    y={1.5 * s}
                    width={c.tagW - 2 * s}
                    height={c.boxH - 3 * s}
                    rx={4.5 * s}
                    fill={c.color}
                  />
                  <text
                    x={c.tagW / 2}
                    y={c.boxH / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#040b14"
                    fontSize={Math.max(10.5, 11.5 * s)}
                    fontWeight="900"
                    className="font-mono-num"
                  >
                    {c.tagText}
                  </text>
                  <text
                    x={c.tagW + 8 * s}
                    y={c.boxH / 2}
                    textAnchor="start"
                    dominantBaseline="central"
                    fill="#f8fafc"
                    fontSize={c.fontSize}
                    fontWeight="700"
                  >
                    {c.noteText}
                  </text>
                </g>
              </g>
            ))}
          </g>
        </svg>
      </div>

      <PlannerHud
        tribes={tribes}
        plans={plans}
        activeTribeId={activeTribeId}
        scale={view.scale}
        onSelectActiveTribe={onSelectActiveTribe}
        onZoomIn={() => zoomByCenter(1.19)}
        onZoomOut={() => zoomByCenter(0.84)}
        onFitToScreen={fitToScreen}
      />

      {/* Non-intrusive Top-Center Hover Preview & Conflict Bar */}
      {(hoverPreview || globalConflicts.length > 0) && (
        <div
          className={`pointer-events-none absolute top-3 z-20 flex max-w-[46%] sm:max-w-[56%] items-center gap-1.5 sm:gap-2 rounded-xl border border-slate-700/80 bg-[#0a131f]/90 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs shadow-lg backdrop-blur-md right-3 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 ${
            hoverPreview ? 'hidden sm:flex' : 'flex'
          }`}
        >
          {hoverPreview ? (
            <>
              <span className="font-semibold text-slate-100 whitespace-nowrap">
                {hoveredEntity
                  ? `${getEntityLabel(hoveredEntity, tribes)} (+${getEntityScore(hoveredEntity)}分)`
                  : `绕路拐点 (${hoveredHex})`}
              </span>
              <span className="font-mono-num text-slate-400 whitespace-nowrap">
                {routeMode === 'direct'
                  ? '临时直连'
                  : `约 ${Math.max(1, hoverPreview.pathCells.length - 1)} 格`}
              </span>
              {hoverConflicts.length > 0 && (
                <span className="truncate font-semibold text-rose-400">
                  · 冲突：已被{' '}
                  {Array.from(
                    new Set(hoverConflicts.map((c) => getEntityLabel(c.ownerTribeId, tribes))),
                  ).join('、')}{' '}
                  占据
                </span>
              )}
            </>
          ) : (
            <span className="truncate font-medium text-amber-300">
              路线冲突：{globalConflicts.map((g) => getEntityLabel(g.nodeId, tribes)).join('、')}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
