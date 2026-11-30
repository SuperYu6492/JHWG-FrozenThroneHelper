import React from 'react';
import { BASES, NODES, TribeInfo, TribePlanResult } from '../data/frozenMap';
import { estimateCalloutTextWidth } from '../utils/routeLayout';
import {
  BASE_CASTLE_PATH,
  CRYSTAL_SHARD_PATH,
  CURRENT_PIN_PATH,
  THRONE_BASTION_PATH,
  TOWER_FORT_PATH,
} from './MapIcons';

interface MapNodesLayerProps {
  scale: number;
  stitchedUrl: string | null;
  toWorld: (pt: [number, number]) => [number, number];
  tribes: Record<string, TribeInfo>;
  plans: Record<string, TribePlanResult>;
  activeColor: string;
  hoveredEntity: string | null;
  flashEntity: string | null;
  highlightedEntityId?: string | null;
  hasHoverConflict: boolean;
  hoverConflictNodeSet: Set<string>;
  entityOwnerMap: Record<string, string>;
}

export const MapNodesLayer: React.FC<MapNodesLayerProps> = ({
  scale: s,
  stitchedUrl,
  toWorld,
  tribes,
  plans,
  activeColor,
  hoveredEntity,
  flashEntity,
  highlightedEntityId,
  hasHoverConflict,
  hoverConflictNodeSet,
  entityOwnerMap,
}) => {
  return (
    <>
      {/* 15 Neutral Scoring Nodes */}
      <g>
        {NODES.map((node) => {
          const [nx, ny] = toWorld([node.x, node.y]);
          const isThrone = node.id === 'throne';
          const isTower = node.type === 'tower';
          const r = (isThrone ? 28 : isTower ? 22 : 18) * s;
          const isStepHighlighted = highlightedEntityId === node.id;
          const showFloatingRing =
            hoveredEntity === node.id || flashEntity === node.id || isStepHighlighted;
          const isConflictNode = hoverConflictNodeSet.has(node.id);
          const ownerId = entityOwnerMap[node.id];
          const ownerColor = ownerId
            ? tribes[ownerId]?.color || BASES.find((b) => b.id === ownerId)?.defaultColor
            : undefined;
          const iconColor = isThrone ? '#FDE047' : isTower ? '#FDE68A' : '#FEF08A';

          return (
            <g
              key={node.id}
              data-entity-id={node.id}
              className="cursor-pointer"
              transform={`translate(${nx}, ${ny})`}
            >
              <circle r={r + 4 * s} fill="transparent" stroke="none" />

              {hasHoverConflict && !isConflictNode && !showFloatingRing && (
                <circle
                  r={r + 2 * s}
                  fill={ownerColor ? `${ownerColor}22` : 'rgba(148, 195, 235, 0.08)'}
                  stroke={ownerColor || 'rgba(148, 195, 235, 0.55)'}
                  strokeWidth={(ownerColor ? 2.4 : 1.5) * s}
                />
              )}

              {isConflictNode && (
                <>
                  <circle
                    r={r + 6 * s}
                    fill="none"
                    stroke="#FB7185"
                    strokeWidth={2.2 * s}
                    strokeDasharray={`${5 * s} ${4 * s}`}
                  />
                  <circle
                    r={r + 2 * s}
                    fill="rgba(244, 63, 94, 0.28)"
                    stroke="#F43F5E"
                    strokeWidth={3.2 * s}
                  />
                </>
              )}

              {showFloatingRing && !isConflictNode && (
                <>
                  {isStepHighlighted && (
                    <circle
                      r={r + 6 * s}
                      fill="none"
                      stroke="#FDE047"
                      strokeWidth={2 * s}
                      strokeDasharray={`${4 * s} ${3 * s}`}
                    />
                  )}
                  <circle
                    r={r + 2 * s}
                    fill={`${activeColor}28`}
                    stroke={isStepHighlighted ? '#FDE047' : activeColor}
                    strokeWidth={3 * s}
                  />
                </>
              )}

              {!stitchedUrl && (
                <g
                  transform={`translate(${-12 * s * (isThrone ? 1.25 : 0.9)}, ${-12 * s * (isThrone ? 1.25 : 0.9)}) scale(${s * (isThrone ? 1.25 : 0.9)})`}
                  fill={iconColor}
                >
                  <path
                    d={
                      isThrone
                        ? THRONE_BASTION_PATH
                        : isTower
                          ? TOWER_FORT_PATH
                          : CRYSTAL_SHARD_PATH
                    }
                  />
                </g>
              )}

              {(() => {
                const tagText = `${node.name} +${node.score}`;
                const tagFontSize = 9.5 * s;
                const tagW = Math.max(
                  42 * s,
                  estimateCalloutTextWidth(tagText, tagFontSize) + 12 * s,
                );
                const tagH = 15 * s;
                return (
                  <g transform={`translate(0, ${r + 8 * s})`}>
                    <rect
                      x={-tagW / 2}
                      y={-tagH / 2}
                      width={tagW}
                      height={tagH}
                      rx={4 * s}
                      fill="rgba(8, 16, 26, 0.88)"
                      stroke={ownerColor || (isThrone ? 'rgba(251, 191, 36, 0.45)' : 'rgba(148, 195, 235, 0.28)')}
                      strokeWidth={1 * s}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isThrone ? '#FDE047' : '#e2e8f0'}
                      fontSize={tagFontSize}
                      fontWeight="700"
                      className="font-mono-num"
                    >
                      {tagText}
                    </text>
                  </g>
                );
              })()}
            </g>
          );
        })}
      </g>

      {/* 8 Outer Tribe Bases */}
      <g>
        {BASES.map((base) => {
          const [bx, by] = toWorld([base.x, base.y]);
          const info = tribes[base.id];
          const isLost = Boolean(plans[base.id]?.lostOwnBase);
          const col = info?.color || base.defaultColor;
          const isStepHighlighted = highlightedEntityId === base.id;
          const showFloatingRing =
            hoveredEntity === base.id || flashEntity === base.id || isStepHighlighted;
          const isConflictNode = hoverConflictNodeSet.has(base.id);
          const r = 24 * s;
          const displayLabel = info?.name?.trim() || `${base.pos}大本营`;
          const labelFontSize = 11.5 * s;
          const labelBoxW = Math.max(
            76 * s,
            estimateCalloutTextWidth(displayLabel, labelFontSize) + 22 * s,
          );

          return (
            <g key={base.id} transform={`translate(${bx}, ${by})`} opacity={isLost ? 0.72 : 1}>
              <g data-entity-id={base.id} className="cursor-pointer">
                <circle r={r + 4 * s} fill="transparent" stroke="none" />

                {isLost && !isConflictNode && (
                  <circle
                    r={r + 2.5 * s}
                    fill="rgba(244, 63, 94, 0.14)"
                    stroke="#FB7185"
                    strokeWidth={2 * s}
                    strokeDasharray={`${4 * s} ${3 * s}`}
                  />
                )}

                {hasHoverConflict && !isConflictNode && !showFloatingRing && !isLost && (
                  <circle
                    r={r + 2 * s}
                    fill={`${col}1c`}
                    stroke={col}
                    strokeWidth={2 * s}
                  />
                )}

                {isConflictNode && (
                  <circle
                    r={r + 3 * s}
                    fill="rgba(244, 63, 94, 0.28)"
                    stroke="#F43F5E"
                    strokeWidth={3.2 * s}
                  />
                )}

                {showFloatingRing && !isConflictNode && (
                  <circle
                    r={r + 2 * s}
                    fill={`${col}28`}
                    stroke={isStepHighlighted ? '#FDE047' : col}
                    strokeWidth={3 * s}
                  />
                )}

                {!stitchedUrl && (
                  <g
                    transform={`translate(${-11.5 * s}, ${-11.5 * s}) scale(${0.95 * s})`}
                    fill={isLost ? '#94a3b8' : '#FEF08A'}
                  >
                    <path d={BASE_CASTLE_PATH} />
                  </g>
                )}

                {info?.isMine && (
                  <g transform={`translate(${r * 0.72}, ${-r * 0.72})`}>
                    <circle r={10 * s} fill="#10B981" stroke="#08101a" strokeWidth={2 * s} />
                    <g transform={`translate(${-6.5 * s}, ${-6.5 * s}) scale(${0.54 * s})`} fill="#041410">
                      <path d={CURRENT_PIN_PATH} />
                    </g>
                  </g>
                )}

                {isLost && (
                  <g transform={`translate(${-r * 0.78}, ${-r * 0.78})`}>
                    <rect
                      x={-16 * s}
                      y={-8 * s}
                      width={32 * s}
                      height={16 * s}
                      rx={4 * s}
                      fill="#9F1239"
                      stroke="#FFE4E6"
                      strokeWidth={1.2 * s}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFF1F2"
                      fontSize={9 * s}
                      fontWeight="800"
                    >
                      失守
                    </text>
                  </g>
                )}
              </g>

              {(info?.name?.trim() || !stitchedUrl || isLost) && (
                <g transform={`translate(0, ${r + 14 * s})`}>
                  <rect
                    x={-labelBoxW / 2}
                    y={-11 * s}
                    width={labelBoxW}
                    height={22 * s}
                    rx={5 * s}
                    fill="rgba(8, 16, 26, 0.9)"
                    stroke={isLost ? '#FB7185' : col}
                    strokeWidth={1.3 * s}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isLost ? '#FDA4AF' : '#f1f5f9'}
                    fontSize={labelFontSize}
                    fontWeight="700"
                  >
                    {displayLabel}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </>
  );
};
