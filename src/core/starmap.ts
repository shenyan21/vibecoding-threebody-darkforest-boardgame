import { StarNode, MapEdge, MapConfig } from './types.js';

/**
 * 地图 1：「经典星图」
 * 原始 14 条无向边，所有边距离为 1
 */
export const INITIAL_STAR_NODES: StarNode[] = [
  { id: 1, name: '低温艺术家', x: 37.48, y: 17.52, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 2, name: '星舰文明', x: 55.06, y: 11.62, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 3, name: '三体文明', x: 43.88, y: 53.09, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 4, name: '质子文明', x: 54.86, y: 32.25, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 5, name: '碳基联邦', x: 72.03, y: 32.46, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 6, name: '归零者', x: 74.98, y: 15.89, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 7, name: '地球文明', x: 80.26, y: 54.41, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 8, name: '魔戒文明', x: 94.80, y: 16.91, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
  { id: 9, name: '歌者文明', x: 102.72, y: 38.25, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false },
];

/**
 * 地图 1 边列表（距离均为 1，已移除 2 和 3 之间的连线）
 */
export const STAR_EDGES: [number, number][] = [
  [1, 2], [1, 3], [1, 4],
  [2, 4], [2, 6],
  [3, 4], [3, 7],
  [4, 5],
  [5, 6], [5, 7], [5, 8],
  [6, 8],
  [7, 9],
  [8, 9],
];

/**
 * 地图 2：「赫尔辛基莫斯肯」
 * 带权重的边，距离非 1；不绘制连线
 *
 * 距离矩阵（非对称情况下为对称）：
 *   0 1 1 1 0 1 0 0 0
 *   1 0 1 0 0 1 0 1 0
 *   1 1 0 1 0 0 0 1 0
 *   1 0 1 0 1 0 0 0 0
 *   0 0 0 1 0 0 0 2 0
 *   1 1 0 0 0 0 0 1 2
 *   0 0 0 2 0 1 0 0 0
 *   0 1 1 0 2 1 0 0 1
 *   0 0 0 0 0 2 0 1 0
 */
export const MAP2_NODES: Omit<StarNode, 'isDestroyed' | 'isDimensionRemoved' | 'isAnnihilated'>[] = [
  { id: 1, name: '低温艺术家', x: 59.0, y: 27.1 },
  { id: 2, name: '星舰文明', x: 80.1, y: 27.6 },
  { id: 3, name: '三体文明', x: 66.6, y: 43.3 },
  { id: 4, name: '质子文明', x: 42.5, y: 36.7 },
  { id: 5, name: '碳基联邦', x: 47.4, y: 54.7 },
  { id: 6, name: '归零者', x: 71.5, y: 10.8 },
  { id: 7, name: '地球文明', x: 45.4, y: 10.6 },
  { id: 8, name: '魔戒文明', x: 88.8, y: 50.0 },
  { id: 9, name: '歌者文明', x: 103.5, y: 32.4 },
];

export const MAP2_EDGES: MapEdge[] = [
  { from: 1, to: 2, distance: 1 },
  { from: 1, to: 3, distance: 1 },
  { from: 1, to: 4, distance: 1 },
  { from: 1, to: 6, distance: 1 },
  { from: 2, to: 3, distance: 1 },
  { from: 2, to: 6, distance: 1 },
  { from: 2, to: 8, distance: 1 },
  { from: 3, to: 4, distance: 1 },
  { from: 3, to: 8, distance: 1 },
  { from: 4, to: 5, distance: 1 },
  { from: 4, to: 7, distance: 2 },
  { from: 5, to: 8, distance: 2 },
  { from: 6, to: 7, distance: 1 },
  { from: 6, to: 9, distance: 2 },
  { from: 8, to: 9, distance: 1 },
];

/** 两套地图定义 */
export const MAP_DEFINITIONS: MapConfig[] = [
  {
    id: 'map1',
    name: '经典星图',
    imagePath: '/map.png',
    nodes: INITIAL_STAR_NODES.map((n) => ({ id: n.id, name: n.name, x: n.x, y: n.y, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false })),
    edges: STAR_EDGES.map(([from, to]) => ({ from, to, distance: 1 })),
    showEdges: true,
    viewBox: '30 4 80 60',
  },
  {
    id: 'map2',
    name: '赫尔辛基莫斯肯',
    imagePath: '/maps/map2.png',
    nodes: MAP2_NODES.map((n) => ({ id: n.id, name: n.name, x: n.x, y: n.y, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false })),
    edges: MAP2_EDGES,
    showEdges: false,
    viewBox: '30 4 80 60',
  },
];

export function getMapConfig(mapId: string): MapConfig {
  return MAP_DEFINITIONS.find((m) => m.id === mapId) || MAP_DEFINITIONS[0];
}

/**
 * 加权最短路径（Dijkstra 算法）
 * 比旧的 BFS 更通用，支持所有地图的加权边。
 */
export function getShortestDistance(
  fromId: number,
  toId: number,
  starNodes: StarNode[],
  edges: MapEdge[],
  /** 若为 true，忽略恒星状态（毁灭/湮灭/降维），按原始拓扑计算距离 */
  ignoreStatus: boolean = false,
): number {
  if (fromId === toId) return 0;

  const nodeMap = new Map<number, StarNode>();
  starNodes.forEach((n) => nodeMap.set(n.id, n));

  const start = nodeMap.get(fromId);
  const end = nodeMap.get(toId);

  if (!ignoreStatus) {
    if (!start || !end || start.isDimensionRemoved || end.isDimensionRemoved) {
      return Infinity;
    }
  } else {
    if (!start || !end) {
      return Infinity;
    }
  }

  // 构建邻接表（带权重）
  const adj = new Map<number, { neighbor: number; distance: number }[]>();
  for (let i = 1; i <= 9; i++) adj.set(i, []);

  for (const edge of edges) {
    const u = edge.from;
    const v = edge.to;
    const d = edge.distance;

    if (!ignoreStatus) {
      const nodeU = nodeMap.get(u);
      const nodeV = nodeMap.get(v);
      if (nodeU && !nodeU.isDimensionRemoved && nodeV && !nodeV.isDimensionRemoved) {
        adj.get(u)!.push({ neighbor: v, distance: d });
        adj.get(v)!.push({ neighbor: u, distance: d });
      }
    } else {
      adj.get(u)!.push({ neighbor: v, distance: d });
      adj.get(v)!.push({ neighbor: u, distance: d });
    }
  }

  // Dijkstra
  const dist = new Map<number, number>();
  const visited = new Set<number>();
  for (let i = 1; i <= 9; i++) dist.set(i, Infinity);
  dist.set(fromId, 0);

  while (true) {
    let minDist = Infinity;
    let u: number | null = null;

    for (let i = 1; i <= 9; i++) {
      if (!visited.has(i) && dist.get(i)! < minDist) {
        minDist = dist.get(i)!;
        u = i;
      }
    }

    if (u === null) break;
    if (u === toId) return minDist;

    visited.add(u);

    for (const { neighbor, distance } of adj.get(u) || []) {
      if (visited.has(neighbor)) continue;
      const newDist = minDist + distance;
      if (newDist < dist.get(neighbor)!) {
        dist.set(neighbor, newDist);
      }
    }
  }

  return Infinity;
}

/**
 * 兼容旧代码：使用地图 1 的边列表计算距离
 */
export function getShortestDistanceMap1(
  fromId: number,
  toId: number,
  starNodes: StarNode[],
  ignoreStatus: boolean = false,
): number {
  return getShortestDistance(
    fromId,
    toId,
    starNodes,
    STAR_EDGES.map(([from, to]) => ({ from, to, distance: 1 })),
    ignoreStatus,
  );
}
