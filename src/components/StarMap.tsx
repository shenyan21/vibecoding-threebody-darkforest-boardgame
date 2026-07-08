import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PlayerView, Card, getShortestDistance, getMapConfig } from '../core/index.js';

interface StarMapProps {
  view: PlayerView;
  selectedCard: Card | null;
  inspectedNodeId: number | null;
  onInspectedNodeChange: (nodeId: number | null) => void;
  onSelectTargetNode: (nodeId: number) => void;
}

export const StarMap: React.FC<StarMapProps> = ({
  view,
  selectedCard,
  inspectedNodeId,
  onInspectedNodeChange,
  onSelectTargetNode,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [broadcastRippleNodeId, setBroadcastRippleNodeId] = useState<number | null>(null);
  const [broadcastRippleKey, setBroadcastRippleKey] = useState<number>(0);

  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [hasMoved, setHasMoved] = useState(false);

  const mapConfig = getMapConfig(view.mapId);
  const mapImagePath = mapConfig.imagePath;

  useEffect(() => {
    if (view.pendingBroadcast) {
      const targetSystemId = view.pendingBroadcast.targetSystemId;
      if (targetSystemId) {
        setBroadcastRippleNodeId(targetSystemId);
        setBroadcastRippleKey((prev) => prev + 1);
      }
    }
  }, [view.pendingBroadcast]);

  // --- 平移 ---
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'BUTTON' || target.tagName === 'TEXTAREA') return;
    setIsPanning(true);
    setHasMoved(false);
    setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  }, [panOffset]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isPanning) return;
    e.preventDefault();
    const currentX = e.clientX - panStart.x;
    const currentY = e.clientY - panStart.y;
    const dx = currentX - panOffset.x;
    const dy = currentY - panOffset.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      setHasMoved(true);
    }
    setPanOffset({ x: currentX, y: currentY });
  }, [isPanning, panStart, panOffset]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  const isNodeSelectable = (nodeId: number): boolean => {
    if (!selectedCard) return false;
    const myTurn = view.currentTurnSeat === view.mySeatIndex && view.stage === 'ACTION';
    if (!myTurn) return false;
    if (selectedCard.category === 'CONSTRUCTION') return false;

    const node = view.starNodes.find((n) => n.id === nodeId);
    if (selectedCard.category !== 'BROADCAST') {
      if (!node || node.isDimensionRemoved) return false;
    } else {
      if (!node) return false;
    }

    const dist = getShortestDistance(view.myStarSystemId, nodeId, view.starNodes, view.mapEdges, true);
    if (selectedCard.category === 'BROADCAST') {
      const maxDist = selectedCard.broadcastDistance ?? null;
      if (maxDist !== null && dist > maxDist) return false;
      if (view.myLastBroadcastTargetSystem === nodeId) return false;
    }
    if (selectedCard.category === 'ATTACK') {
      if (dist === Infinity) return false;
      if (nodeId === view.myStarSystemId) return false;
    }
    return true;
  };

  const handleNodeClick = (nodeId: number) => {
    onInspectedNodeChange(nodeId);
    if (isNodeSelectable(nodeId)) {
      onSelectTargetNode(nodeId);
    } else {
      if (selectedCard && selectedCard.category === 'BROADCAST') {
        if (view.myLastBroadcastTargetSystem === nodeId) {
          alert('该星系已进行过广播，不可重复广播！');
        }
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{
        flex: 1,
        position: 'relative',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: '8px',
        paddingBottom: '8px',
        paddingLeft: '5px',
        paddingRight: '5px',
        boxSizing: 'border-box',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <svg
        ref={svgRef}
        style={{
          width: '80%',
          height: '80%',
          maxWidth: '80%',
          maxHeight: '80%',
          transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
          cursor: isPanning ? 'grabbing' : 'grab',
          userSelect: 'none',
        }}
        viewBox="30 4 80 60"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* 背景地图 */}
        <image
          href={mapImagePath}
          x="30"
          y="4"
          width="80"
          height="60"
          preserveAspectRatio="none"
          style={{ opacity: 0.8, pointerEvents: 'none' }}
        />

        {view.starNodes.map((node) => {
          const isInspected = inspectedNodeId === node.id;
          const isSelectable = isNodeSelectable(node.id);
          const isMine = node.id === view.myStarSystemId;

          let nodeFill = 'transparent';
          let nodeStroke = 'rgba(255,255,255,0.3)';

          if (node.isDimensionRemoved) {
            nodeFill = 'rgba(0,0,0,0.85)';
            nodeStroke = 'var(--accent-red)';
          } else if (node.isDestroyed) {
            nodeFill = '#111827';
            nodeStroke = 'rgba(193, 139, 69, 0.7)';
          } else if (isInspected) {
            nodeStroke = 'var(--accent-cyan)';
          } else if (isSelectable) {
            nodeStroke = 'var(--accent-amber)';
          }

          return (
            <g
              key={node.id}
              onClick={() => !hasMoved && handleNodeClick(node.id)}
              style={{ cursor: 'pointer' }}
            >
              {broadcastRippleNodeId === node.id && (
                <circle
                  key={`broadcast_ripple_${broadcastRippleKey}`}
                  cx={node.x} cy={node.y} r="55"
                  fill="none" stroke="var(--accent-amber)"
                  className="broadcast-ripple"
                  style={{ pointerEvents: 'none' }}
                />
              )}

              <circle
                cx={node.x} cy={node.y} r="3.2"
                fill={nodeFill}
                stroke={nodeStroke}
                strokeWidth={isInspected ? '0.75' : isSelectable ? '0.55' : '0.35'}
                strokeDasharray={isSelectable && !isInspected ? '1.1 0.8' : undefined}
              />

              {node.isDimensionRemoved ? (
                <path
                  d={`M ${node.x - 1.8} ${node.y} L ${node.x + 1.8} ${node.y} M ${node.x} ${node.y - 1.8} L ${node.x} ${node.y + 1.8}`}
                  stroke="var(--accent-red)" strokeWidth="0.35"
                />
              ) : node.isDestroyed ? (
                <path
                  d={`M ${node.x - 1.5} ${node.y - 1.5} L ${node.x + 1.5} ${node.y + 1.5} M ${node.x + 1.5} ${node.y - 1.5} L ${node.x - 1.5} ${node.y + 1.5}`}
                  stroke="rgba(193, 139, 69, 0.9)" strokeWidth="0.35"
                />
              ) : isMine ? (
                <circle cx={node.x} cy={node.y} r="1.1" fill="var(--accent-cyan)" style={{ pointerEvents: 'none' }} />
              ) : null}

              <text
                x={node.x} y={node.y}
                textAnchor="middle" dominantBaseline="central"
                fill={node.isDimensionRemoved ? 'rgba(239, 68, 68, 0.4)' : node.isDestroyed ? 'rgba(193, 139, 69, 0.4)' : '#fff'}
                stroke="#000" strokeWidth="0.25" paintOrder="stroke fill"
                fontSize="1.8" fontWeight="700" className="font-mono"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {node.id}
              </text>

              <text
                x={node.x} y={node.y + 5.5}
                textAnchor="middle"
                fill={node.isDimensionRemoved ? 'var(--accent-red)' : isInspected ? 'var(--accent-cyan)' : 'var(--text-primary)'}
                fontSize="1.8" fontWeight="500"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {node.name}
              </text>

              {/* 在途打击 */}
              {(() => {
                const nodeAttacks = view.inFlightAttacks.filter((a) => a.targetSystemId === node.id);
                if (nodeAttacks.length === 0) return null;
                return (
                  <g>
                    {nodeAttacks.map((attack, i) => (
                      <circle key={attack.id}
                        cx={node.x + 1.2 + i * 0.9} cy={node.y - 0.8} r="0.45"
                        fill="var(--accent-red)" style={{ pointerEvents: 'none' }}
                      />
                    ))}
                  </g>
                );
              })()}
            </g>
          );
        })}

        {view.inFlightAttacks.map((attack) => {
          const target = view.starNodes.find((n) => n.id === attack.targetSystemId);
          if (!target) return null;
          return (
            <g key={attack.id}>
              <circle
                key={`attack_ripple_${attack.id}_${attack.remainingFlightTurns}`}
                cx={target.x} cy={target.y} r="4"
                fill="none" stroke="var(--accent-red)"
                className="attack-warning-ripple"
                style={{ pointerEvents: 'none' }}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
