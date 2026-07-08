import { describe, it, expect } from 'vitest';
import { createInitialGameState } from '../src/core/reducer.js';
import { generatePlayerView } from '../src/core/privacy.js';

describe('PlayerView Privacy Protection Test', () => {
  it('should never leak other players hidden star system coordinates or hand cards', () => {
    const players = [
      { id: 'p1', name: 'Alice' },
      { id: 'p2', name: 'Bob' },
      { id: 'p3', name: 'Charlie' },
    ];
    const state = createInitialGameState('room1', {
      playerLimit: 3,
      isAdvanced: false,
      isTimerEnabled: true,
      mainTimerSeconds: 90,
      broadcastTimerSeconds: 20,
    }, players, 999);

    const aliceView = generatePlayerView(state, 0);
    
    expect(aliceView.mySeatIndex).toBe(0);
    expect(aliceView.myStarSystemId).toBeGreaterThan(0);
    expect(aliceView.myHand.length).toBe(4);

    const bobPublic = aliceView.playersPublic.find((p) => p.seatIndex === 1);
    expect(bobPublic).toBeDefined();
    expect((bobPublic as any).starSystemId).toBeUndefined();
    expect(aliceView.playersPublic.every((player) => !('starSystemId' in player))).toBe(true);
    expect((bobPublic as any).hand).toBeUndefined();
    expect(bobPublic!.handCount).toBe(4);

    expect(aliceView.drawPileCount).toBeGreaterThan(0);
    expect((aliceView as any).drawPile).toBeUndefined();
  });
});
