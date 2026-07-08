import { describe, it, expect } from 'vitest';
import {
  createDeck,
  createInitialGameState,
  handleCommand,
  generatePlayerView,
} from '../src/core/index.js';
import { Card } from '../src/core/types.js';

describe('End-to-End Gameplay & Rule Engine Test', () => {
  it('should run a full simulation of 3 players game lifecycle', () => {
    const players = [
      { id: 'p1', name: '罗辑' },
      { id: 'p2', name: '章北海' },
      { id: 'p3', name: '托马斯·维德' },
    ];

    let state = createInitialGameState('ROOM_TEST', {
      playerLimit: 3,
      isAdvanced: false,
      isTimerEnabled: true,
      mainTimerSeconds: 90,
      broadcastTimerSeconds: 20,
    }, players, 42);

    expect(state.players.length).toBe(3);
    expect(state.currentTurnSeat).toBe(0);
    expect(state.stage).toBe('ACTION');

    state = handleCommand(state, 0, { type: 'END_TURN' });
    expect(state.currentTurnSeat).toBe(1);

    const p1HandCard = state.players[1].hand[0];
    state = handleCommand(state, 1, {
      type: 'DISCARD_CARDS',
      cardIds: [p1HandCard.id],
    });
    expect(state.currentTurnSeat).toBe(2);

    const p2View = generatePlayerView(state, 2);
    expect(p2View.mySeatIndex).toBe(2);
    expect(p2View.playersPublic.length).toBe(3);
  });

  it('should return 50% energy when demolishing constructed facilities', () => {
    const players = [
      { id: 'p1', name: '罗辑' },
      { id: 'p2', name: '章北海' },
      { id: 'p3', name: '维德' },
    ];

    let state = createInitialGameState('ROOM_TEST_DEMOLISH', {
      playerLimit: 3,
      isAdvanced: false,
      isTimerEnabled: true,
      mainTimerSeconds: 90,
      broadcastTimerSeconds: 20,
    }, players, 100);

    const p0 = state.players[0];
    const dummyCard: Card = {
      id: 'test_const_card',
      code: 'C01',
      name: '量子鬼影监听台',
      variant: '普通',
      category: 'CONSTRUCTION',
      cost: 4,
      description: '测试建筑',
      keyEffect: '防守',
    };

    p0.constructedCards.push(dummyCard);
    p0.energy = 5;

    state = handleCommand(state, 0, {
      type: 'DEMOLISH_CONSTRUCTION',
      cardId: 'test_const_card',
    });

    expect(p0.constructedCards.length).toBe(0);
    // cost = 4, refund 50% = 2, total = 5 + 2 = 7
    expect(p0.energy).toBe(7);
    expect(state.discardPile.some((c) => c.id === 'test_const_card')).toBe(true);
  });

  const players = [
    { id: 'p1', name: '罗辑' },
    { id: 'p2', name: '章北海' },
    { id: 'p3', name: '维德' },
  ];

  function resolveAttack(attackCode: string, defenderCode: string) {
    const state = createInitialGameState('ROOM_ATTACK_VARIANTS', {
      playerLimit: 3,
      isAdvanced: false,
      isTimerEnabled: false,
      mainTimerSeconds: 90,
      broadcastTimerSeconds: 20,
    }, players, 2026);
    const deck = createDeck();
    const attackCard = deck.find((card) => card.code === attackCode)!;
    const defender = deck.find((card) => card.code === defenderCode)!;
    const target = state.players[0];

    target.constructedCards = [defender];
    state.inFlightAttacks = [{
      id: `test_${attackCode}`,
      attackerSeat: 1,
      targetSystemId: target.starSystemId,
      attackCard,
      remainingFlightTurns: 1,
      totalDistance: 1,
    }];

    handleCommand(state, 0, { type: 'END_TURN' });
    const targetNode = state.starNodes.find((node) => node.id === target.starSystemId)!;
    return { state, target, targetNode };
  }

  it('should keep normal photon star destruction even when the civilization survives', () => {
    const { target, targetNode } = resolveAttack(
      'A_PHOTON_STANDARD',
      'C_SHELTER_RING_TYPED'
    );

    expect(target.isAlive).toBe(true);
    expect(targetNode.isDestroyed).toBe(true);
  });

  it('should destroy the star while a shelter ring preserves the civilization', () => {
    const { target, targetNode } = resolveAttack(
      'A_PHOTON_DEFENSIBLE',
      'C_SHELTER_RING_TYPED'
    );

    expect(target.isAlive).toBe(true);
    expect(targetNode.isDestroyed).toBe(true);
  });

  it('should preserve a quantum ghost civilization but still apply annihilation effects', () => {
    const { target, targetNode, state } = resolveAttack(
      'A_ANTIMATTER',
      'C_QUANTUM_GHOST'
    );

    expect(target.isAlive).toBe(true);
    expect(targetNode.isDestroyed).toBe(true);
    expect(target.constructedCards).toHaveLength(0);
    expect(state.discardPile.some((card) => card.code === 'C_QUANTUM_GHOST')).toBe(true);
  });

  it('should allow only one Dyson sphere in the same star system', () => {
    const state = createInitialGameState('ROOM_DYSON_LIMIT', {
      playerLimit: 3,
      isAdvanced: false,
      isTimerEnabled: false,
      mainTimerSeconds: 90,
      broadcastTimerSeconds: 20,
    }, players, 2027);
    const dysonCards = createDeck().filter((card) => card.code === 'C_DYSON_SPHERE');
    const player = state.players[0];
    player.energy = 20;
    player.hand = dysonCards.slice(0, 2);

    handleCommand(state, 0, { type: 'PLAY_CARD', cardId: player.hand[0].id });
    handleCommand(state, 0, { type: 'PLAY_CARD', cardId: player.hand[0].id });

    expect(player.constructedCards.filter((card) => card.code === 'C_DYSON_SPHERE')).toHaveLength(1);
    expect(player.hand.filter((card) => card.code === 'C_DYSON_SPHERE')).toHaveLength(1);
    expect(player.energy).toBe(14);
  });
});
