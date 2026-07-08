import React, { useState, useEffect, useRef } from 'react';
import { Copy, Check, X, ShieldAlert } from 'lucide-react';
import { PlayerView, getMapConfig } from '../core/index.js';

interface DevCoordsWindowProps {
  mapId: string;
  onClose: () => void;
}

export const DevCoordsWindow: React.FC<DevCoordsWindowProps> = ({ mapId, onClose }) => {
  const mapConfig = getMapConfig(mapId);
  const [nodes, setNodes] = useState(() =>
    mapConfig.nodes.map((n) => ({ id: n.id, name: n.name, x: n.x, y: n.y }))
  );

  const [draggingNodeId, setDraggingNodeId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // 全局鼠标拖动监听，保证在小窗里拖动也极为顺畅
  useEffect(() => {
    if (draggingNodeId === null) return;

    const handleMouseMove = (e: MouseEvent) => {
      const svg = svgRef.current;
      if (!svg) return;

      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(svg.getScreenCTM()?.inverse());

      // 限制在合理画布大小内
      const clampedX = Math.max(30, Math.min(110, svgPt.x));
      const clampedY = Math.max(4, Math.min(64, svgPt.y));

      setNodes((prev) =>
        prev.map((n) =>
          n.id === draggingNodeId
            ? { ...n, x: Number(clampedX.toFixed(1)), y: Number(clampedY.toFixed(1)) }
            : n
        )
      );
    };

    const handleMouseUp = () => {
      setDraggingNodeId(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingNodeId]);

  // 根据当前地图 ID，生成直接可粘贴的 TypeScript 代码格式
  const varName = mapId === 'map1' ? 'INITIAL_STAR_NODES' : 'MAP2_NODES';
  const typeAnnotation = mapId === 'map1' ? ': StarNode[]' : '';
  const codeString =
    `export const ${varName}${typeAnnotation} = [\n` +
    nodes
      .map((n) => {
        if (mapId === 'map1') {
          return `  { id: ${n.id}, name: '${n.name}', x: ${n.x.toFixed(1)}, y: ${n.y.toFixed(1)}, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },`;
        } else {
          return `  { id: ${n.id}, name: '${n.name}', x: ${n.x.toFixed(1)}, y: ${n.y.toFixed(1)} },`;
        }
      })
      .join('\n') +
    '\n];';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      alert('复制失败，请手动选择复制');
    }
  };

  return (
    <div className="dev-modal-overlay">
      <div className="dev-modal-window">
        <header className="dev-modal-header">
          <div className="dev-modal-title">
            <ShieldAlert size={18} style={{ color: 'var(--accent-cyan)' }} />
            <span>星图坐标在线校准（开发者调试）</span>
          </div>
          <button className="dev-modal-close" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </header>

        <div className="dev-modal-body">
          {/* 星图拖拽校准区 */}
          <div className="dev-map-container">
            <svg
              ref={svgRef}
              viewBox="30 4 80 60"
              preserveAspectRatio="xMidYMid meet"
              className="dev-svg-canvas"
            >
              {/* 地图背景 */}
              <image
                href={mapConfig.imagePath}
                x="30"
                y="4"
                width="80"
                height="60"
                preserveAspectRatio="none"
                style={{ opacity: 0.85, pointerEvents: 'none' }}
              />

              {/* 连线（如果有的话，根据 showEdges 画） */}
              {mapConfig.showEdges &&
                mapConfig.edges.map((edge, idx) => {
                  const nodeU = nodes.find((n) => n.id === edge.from);
                  const nodeV = nodes.find((n) => n.id === edge.to);
                  if (!nodeU || !nodeV) return null;
                  return (
                    <line
                      key={`dev_edge_${idx}`}
                      x1={nodeU.x}
                      y1={nodeU.y}
                      x2={nodeV.x}
                      y2={nodeV.y}
                      stroke="rgba(110, 219, 226, 0.45)"
                      strokeWidth="0.45"
                    />
                  );
                })}

              {/* 节点渲染与拖动 */}
              {nodes.map((node) => {
                const isDragging = draggingNodeId === node.id;
                return (
                  <g key={node.id}>
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r="3.4"
                      fill={isDragging ? 'rgba(120, 190, 200, 0.25)' : 'transparent'}
                      stroke={isDragging ? 'var(--accent-cyan)' : 'var(--accent-amber)'}
                      strokeWidth={isDragging ? '0.75' : '0.4'}
                      strokeDasharray={isDragging ? 'none' : '1.2 0.8'}
                      style={{ cursor: 'move' }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDraggingNodeId(node.id);
                      }}
                    />

                    {/* 星系编号文本（穿透事件） */}
                    <text
                      x={node.x}
                      y={node.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#fff"
                      stroke="#000"
                      strokeWidth="0.25"
                      paintOrder="stroke fill"
                      fontSize="1.8"
                      fontWeight="700"
                      className="font-mono"
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      {node.id}
                    </text>

                    {/* 星系名字 */}
                    <text
                      x={node.x}
                      y={node.y + 5.5}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="1.8"
                      fontWeight="500"
                      stroke="#000"
                      strokeWidth="0.2"
                      paintOrder="stroke fill"
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      {node.name}
                    </text>

                    {/* 坐标悬浮 */}
                    <text
                      x={node.x}
                      y={node.y - 5.5}
                      textAnchor="middle"
                      fill="var(--accent-cyan)"
                      fontSize="1.2"
                      fontFamily="var(--font-mono)"
                      stroke="#000"
                      strokeWidth="0.15"
                      paintOrder="stroke fill"
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      ({node.x.toFixed(1)}, {node.y.toFixed(1)})
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 坐标输出与一键复制 */}
          <div className="dev-code-container">
            <div className="dev-code-header">
              <span>TypeScript 代码输出 ({mapConfig.name})</span>
              <button
                className={`dev-copy-btn ${copied ? 'copied' : ''}`}
                onClick={handleCopy}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? '已复制到剪贴板！' : '一键复制定义'}</span>
              </button>
            </div>
            <pre className="dev-code-block">
              <code>{codeString}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
