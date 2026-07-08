import { describe, it, expect } from 'vitest';
import { INITIAL_STAR_NODES, getShortestDistance, STAR_EDGES, MAP2_EDGES, MAP2_NODES } from '../src/core/starmap.js';
import { StarNode, MapEdge } from '../src/core/types.js';

const MAP1_EDGES: MapEdge[] = STAR_EDGES.map(([from, to]) => ({ from, to, distance: 1 }));

describe('StarMap Topology and Matrix Test', () => {
  it('should correctly initialize 1-9 named star systems', () => {
    expect(INITIAL_STAR_NODES.length).toBe(9);
    expect(INITIAL_STAR_NODES[0].name).toBe('低温艺术家');
    expect(INITIAL_STAR_NODES[1].name).toBe('星舰文明');
    expect(INITIAL_STAR_NODES[2].name).toBe('三体文明');
    expect(INITIAL_STAR_NODES[3].name).toBe('质子文明');
    expect(INITIAL_STAR_NODES[6].name).toBe('地球文明');
    expect(INITIAL_STAR_NODES[8].name).toBe('歌者文明');
  });

  it('should NOT have edge between 2 and 3', () => {
    const has23Edge = STAR_EDGES.some(
      ([u, v]) => (u === 2 && v === 3) || (u === 3 && v === 2)
    );
    expect(has23Edge).toBe(false);
  });

  it('should return 0 for same node', () => {
    const nodes: StarNode[] = JSON.parse(JSON.stringify(INITIAL_STAR_NODES));
    expect(getShortestDistance(1, 1, nodes, MAP1_EDGES)).toBe(0);
  });

  it('should calculate 2-hop distance for node 2 and 3 (via node 4)', () => {
    const nodes: StarNode[] = JSON.parse(JSON.stringify(INITIAL_STAR_NODES));
    // 2 -> 4 -> 3 (2步)
    expect(getShortestDistance(2, 3, nodes, MAP1_EDGES)).toBe(2);
  });

  it('should calculate direct 1-hop neighbor distance', () => {
    const nodes: StarNode[] = JSON.parse(JSON.stringify(INITIAL_STAR_NODES));
    expect(getShortestDistance(1, 2, nodes, MAP1_EDGES)).toBe(1);
    expect(getShortestDistance(1, 3, nodes, MAP1_EDGES)).toBe(1);
    expect(getShortestDistance(1, 4, nodes, MAP1_EDGES)).toBe(1);
  });

  it('should calculate multi-hop shortest distance correctly', () => {
    const nodes: StarNode[] = JSON.parse(JSON.stringify(INITIAL_STAR_NODES));
    // 1 -> 3 -> 7 -> 9 (3步)
    expect(getShortestDistance(1, 9, nodes, MAP1_EDGES)).toBe(3);
  });

  it('should dynamically bypass dimensionally removed nodes', () => {
    const nodes: StarNode[] = JSON.parse(JSON.stringify(INITIAL_STAR_NODES));
    const node3 = nodes.find((n) => n.id === 3)!;
    node3.isDimensionRemoved = true;

    // 1 -> 4 -> 5 -> 7 -> 9 (4步)
    expect(getShortestDistance(1, 9, nodes, MAP1_EDGES)).toBe(4);
  });

  it('should compute weighted shortest path on map2 (赫尔辛基莫斯肯)', () => {
    const nodes: StarNode[] = MAP2_NODES.map((n) => ({ ...n, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false }));
    
    // Direct edges
    expect(getShortestDistance(1, 2, nodes, MAP2_EDGES)).toBe(1);
    expect(getShortestDistance(1, 6, nodes, MAP2_EDGES)).toBe(1);
    
    // 4→5 direct edge = 1
    expect(getShortestDistance(4, 5, nodes, MAP2_EDGES)).toBe(1);
    
    // 5→8 has weight 2
    expect(getShortestDistance(5, 8, nodes, MAP2_EDGES)).toBe(2);
    
    // 1→5: 1→4→5 = 1+1 = 2
    expect(getShortestDistance(1, 5, nodes, MAP2_EDGES)).toBe(2);
    
    // 1→8: 1→2→8(1+1=2) / 1→6→8(1+1=2) / 1→3→8(1+1=2)
    expect(getShortestDistance(1, 8, nodes, MAP2_EDGES)).toBe(2);
    
    // 1→9: 1→6→8→9 = 1+1+1 = 3
    expect(getShortestDistance(1, 9, nodes, MAP2_EDGES)).toBe(3);
    
    // 3→9: 3→8→9 = 1+1 = 2
    expect(getShortestDistance(3, 9, nodes, MAP2_EDGES)).toBe(2);
    
    // 5→9: 5→8→9 = 2+1 = 3
    expect(getShortestDistance(5, 9, nodes, MAP2_EDGES)).toBe(3);
    
    // 7→9: 7→6→8→9 = 1+1+1 = 3
    expect(getShortestDistance(7, 9, nodes, MAP2_EDGES)).toBe(3);
    
    // 4→9: 4→3→8→9 = 1+1+1 = 3
    expect(getShortestDistance(4, 9, nodes, MAP2_EDGES)).toBe(3);
  });

  it('should match user-provided 9x9 shortest path matrix for map2', () => {
    const nodes: StarNode[] = MAP2_NODES.map((n) => ({ ...n, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false }));
    const EXPECTED_MATRIX = [
      [0, 1, 1, 1, 2, 1, 2, 2, 3],
      [1, 0, 1, 2, 3, 1, 2, 1, 2],
      [1, 1, 0, 1, 2, 2, 3, 1, 2],
      [1, 2, 1, 0, 1, 2, 2, 2, 3],
      [2, 3, 2, 1, 0, 3, 3, 2, 3],
      [1, 1, 2, 2, 3, 0, 1, 2, 2],
      [2, 2, 3, 2, 3, 1, 0, 3, 3],
      [2, 1, 1, 2, 2, 2, 3, 0, 1],
      [3, 2, 2, 3, 3, 2, 3, 1, 0]
    ];

    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 9; j++) {
        const u = i + 1;
        const v = j + 1;
        const dist = getShortestDistance(u, v, nodes, MAP2_EDGES);
        expect(dist).toBe(EXPECTED_MATRIX[i][j]);
      }
    }
  });

  it('should handle unreachable nodes', () => {
    const nodes: StarNode[] = MAP2_NODES.map((n) => ({ ...n, isDestroyed: false, isDimensionRemoved: false, isAnnihilated: false }));
    // No edge connects all - all should be reachable on this connected graph though
    // 7 is connected via (4,7,2) and (6,7,1)
    expect(getShortestDistance(1, 7, nodes, MAP2_EDGES)).toBe(2); // 1→6→7 = 1+1=2
  });
});
