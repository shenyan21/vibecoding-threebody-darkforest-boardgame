import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  completeBroadcastReveal,
  createDeck,
  createInitialGameState,
  expireBroadcastResponses,
  generatePlayerView,
  handleCommand,
} from '../src/core/index.js';
import { Card, FullGameState } from '../src/core/types.js';
import { RoomManager, RoomSession } from '../server/roomStore.js';

const PLAYERS = [
  { id: 'p0', name: '玩家零' },
  { id: 'p1', name: '玩家一' },
  { id: 'p2', name: '玩家二' },
];

function makeState(seed = 9001) {
  return createInitialGameState('RULES', {
    playerLimit: 3,
    isAdvanced: false,
    isTimerEnabled: true,
    mainTimerSeconds: 90,
    broadcastTimerSeconds: 20,
  }, PLAYERS, seed);
}

function card(code: string, occurrence = 0): Card {
  return createDeck().filter((item) => item.code === code)[occurrence];
}

afterEach(() => {
  vi.useRealTimers();
});

describe('optimized core rules', () => {
  it('starts every player at four energy and adds one base energy on later turns', () => {
    const state = makeState();
    expect(state.players.map((player) => player.energy)).toEqual([4, 4, 4]);

    handleCommand(state, 0, { type: 'END_TURN' });
    expect(state.players[1].energy).toBe(5);
  });

  it('keeps star-dependent facilities after star destruction but disables production', () => {
    const state = makeState();
    const target = state.players[0];
    target.constructedCards = [card('C_SHELTER_RING_TYPED'), card('C_SOLAR_ARRAY')];
    state.inFlightAttacks = [{
      id: 'photon',
      attackerSeat: 1,
      targetSystemId: target.starSystemId,
      attackCard: card('A_PHOTON_STANDARD'),
      remainingFlightTurns: 1,
      totalDistance: 1,
    }];

    handleCommand(state, 0, { type: 'END_TURN' });
    expect(target.isAlive).toBe(true);
    expect(target.constructedCards.some((item) => item.code === 'C_SOLAR_ARRAY')).toBe(true);
    target.energy = 0;
    handleCommand(state, 1, { type: 'END_TURN' });
    handleCommand(state, 2, { type: 'END_TURN' });
    expect(target.energy).toBe(1);
  });

  it('permanently restricts an annihilated system to lightspeed ships', () => {
    const state = makeState();
    const target = state.players[0];
    target.constructedCards = [card('C_QUANTUM_GHOST')];
    state.inFlightAttacks = [{
      id: 'annihilation',
      attackerSeat: 1,
      targetSystemId: target.starSystemId,
      attackCard: card('A_ANTIMATTER'),
      remainingFlightTurns: 1,
      totalDistance: 1,
    }];
    handleCommand(state, 0, { type: 'END_TURN' });

    const targetNode = state.starNodes.find((node) => node.id === target.starSystemId)!;
    expect(target.isAlive).toBe(true);
    expect(targetNode.isAnnihilated).toBe(true);
    expect(target.constructedCards).toEqual([]);

    const reactor = card('C_FUSION_REACTOR');
    target.hand = [reactor];
    target.energy = 20;
    state.currentTurnSeat = 0;
    state.stage = 'ACTION';
    handleCommand(state, 0, { type: 'PLAY_CARD', cardId: reactor.id });
    expect(target.hand).toContain(reactor);
    expect(target.constructedCards).toEqual([]);
  });

  it('rejects attacks against the attacker home system', () => {
    const state = makeState();
    const attacker = state.players[0];
    const attack = card('A_THERMO_STANDARD');
    attacker.hand = [attack];
    attacker.energy = 20;

    handleCommand(state, 0, {
      type: 'PLAY_CARD',
      cardId: attack.id,
      targetSystemId: attacker.starSystemId,
    });
    expect(attacker.energy).toBe(20);
    expect(attacker.hand).toContain(attack);
    expect(state.inFlightAttacks).toEqual([]);
  });

  it('lets a lightspeed ship move to a destroyed unoccupied system', () => {
    const state = makeState();
    const player = state.players[0];
    const ship = card('C_LIGHTSPEED_SHIP');
    player.hand = [ship];
    player.energy = 20;
    const occupied = new Set(state.players.filter((p) => p.isAlive).map((p) => p.starSystemId));
    const destination = state.starNodes.find((node) => !occupied.has(node.id))!;
    for (const node of state.starNodes) {
      if (node.id !== destination.id && node.id !== player.starSystemId) node.isDimensionRemoved = true;
    }
    destination.isDestroyed = true;

    handleCommand(state, 0, { type: 'PLAY_CARD', cardId: ship.id });
    expect(player.starSystemId).toBe(destination.id);
  });

  it('continues countdowns launched by an eliminated attacker', () => {
    const state = makeState();
    const target = state.players[2];
    state.players[1].isAlive = false;
    state.inFlightAttacks = [{
      id: 'dead-attacker-flight',
      attackerSeat: 1,
      targetSystemId: target.starSystemId,
      attackCard: card('A_THERMO_STANDARD'),
      remainingFlightTurns: 1,
      totalDistance: 1,
    }];

    handleCommand(state, 0, { type: 'END_TURN' });
    expect(target.isAlive).toBe(false);
    expect(state.inFlightAttacks).toEqual([]);
  });

  it('applies technology lock to hand construction cards only', () => {
    const state = makeState();
    const target = state.players[0];
    const built = card('C_FUSION_REACTOR');
    const inHand = card('C_SOLAR_ARRAY');
    const broadcast = card('B_STAR_COOP');
    target.constructedCards = [built];
    target.hand = [inHand, broadcast];
    state.inFlightAttacks = [{
      id: 'tech-lock',
      attackerSeat: 1,
      targetSystemId: target.starSystemId,
      attackCard: card('A_TECH_LOCK'),
      remainingFlightTurns: 1,
      totalDistance: 1,
    }];

    handleCommand(state, 0, { type: 'END_TURN' });
    expect(target.constructedCards).toEqual([built]);
    expect(target.hand).toContain(broadcast);
    expect(target.hand.every((item) => item.category !== 'CONSTRUCTION')).toBe(true);
    expect(target.isTechLocked).toBe(true);
  });

  it('applies a played technology lock immediately and permanently blocks later construction', () => {
    const state = makeState();
    const attacker = state.players[0];
    const target = state.players[1];
    const techLock = card('A_TECH_LOCK');
    const built = card('C_FUSION_REACTOR');
    const lockedConstruction = card('C_SOLAR_ARRAY');
    const broadcast = card('B_STAR_COOP');
    const laterConstruction = card('C_ANTIMATTER_ENGINE');

    attacker.starSystemId = 1;
    target.starSystemId = 9;
    state.players[2].starSystemId = 5;
    attacker.hand = [techLock];
    attacker.energy = 20;
    target.constructedCards = [built];
    target.hand = [
      lockedConstruction,
      broadcast,
      card('A_THERMO_STANDARD'),
      card('B_HYPER_COOP'),
    ];

    handleCommand(state, attacker.seatIndex, {
      type: 'PLAY_CARD',
      cardId: techLock.id,
      targetPlayerSeat: target.seatIndex,
    });

    expect(attacker.energy).toBe(16);
    expect(attacker.hand).not.toContain(techLock);
    expect(state.inFlightAttacks).toEqual([]);
    expect(target.constructedCards).toEqual([built]);
    expect(target.hand).toContain(broadcast);
    expect(target.hand).not.toContain(lockedConstruction);
    expect(state.discardPile).toContain(lockedConstruction);
    expect(target.isTechLocked).toBe(true);
    expect(generatePlayerView(state, target.seatIndex).isTechLocked).toBe(true);

    target.hand.push(laterConstruction);
    target.energy = 20;
    state.currentTurnSeat = target.seatIndex;
    state.stage = 'ACTION';
    handleCommand(state, target.seatIndex, {
      type: 'PLAY_CARD',
      cardId: laterConstruction.id,
    });
    expect(target.energy).toBe(20);
    expect(target.hand).toContain(laterConstruction);
    expect(target.constructedCards).toEqual([built]);
  });

  it.each([
    ['missing seat', undefined, false],
    ['self seat', 0, false],
    ['unknown seat', 99, false],
    ['eliminated seat', 1, true],
  ])('rejects an invalid technology lock target before charging: %s', (_label, targetSeat, eliminateTarget) => {
    const state = makeState();
    const attacker = state.players[0];
    const target = state.players[1];
    const techLock = card('A_TECH_LOCK');
    attacker.hand = [techLock];
    attacker.energy = 12;
    if (eliminateTarget) target.isAlive = false;

    handleCommand(state, attacker.seatIndex, {
      type: 'PLAY_CARD',
      cardId: techLock.id,
      targetPlayerSeat: targetSeat,
      targetSystemId: target.starSystemId,
    });

    expect(attacker.energy).toBe(12);
    expect(attacker.hand).toEqual([techLock]);
    expect(state.discardPile).not.toContain(techLock);
    expect(state.inFlightAttacks).toEqual([]);
  });
});

describe('authoritative broadcast flow', () => {
  function configureBroadcastState(): FullGameState {
    const state = makeState(91);
    state.players[0].hand = [card('B_HYPER_COOP', 0)];
    state.players[1].hand = [
      card('B_HYPER_COOP', 1),
      card('A_THERMO_STANDARD'),
      card('C_FUSION_REACTOR'),
    ];
    state.players[2].hand = [card('B_HYPER_DISG', 0)];
    state.players.forEach((player) => { player.energy = 4; });
    return state;
  }

  it('allows a player to broadcast toward their own star system', () => {
    const state = configureBroadcastState();
    const publisher = state.players[0];
    const ownSystemId = publisher.starSystemId;
    const publishCard = card('B_STAR_COOP');
    publisher.hand = [publishCard];

    handleCommand(state, 0, {
      type: 'PLAY_CARD',
      cardId: publishCard.id,
      targetSystemId: ownSystemId,
    });

    expect(state.stage).toBe('BROADCAST_RESPONSE');
    expect(state.pendingBroadcast?.targetSystemId).toBe(ownSystemId);
    expect(publisher.hand).not.toContain(publishCard);
  });

  it('locks responses, charges only selected cards, returns unselected cards, refills to four, and reveals for a separate stage', () => {
    const state = configureBroadcastState();
    const targetSystemId = state.players[1].starSystemId;
    const publishCard = state.players[0].hand[0];
    const responseOne = state.players[1].hand[0];
    const responseTwo = state.players[2].hand[0];

    handleCommand(state, 0, { type: 'PLAY_CARD', cardId: publishCard.id, targetSystemId });
    expect(state.stage).toBe('BROADCAST_RESPONSE');
    expect(state.players[0].energy).toBe(4);
    expect(state.players[0].hand).not.toContain(publishCard);

    const responderView = generatePlayerView(state, 1);
    expect(responderView.pendingBroadcast?.targetSystemId).toBe(targetSystemId);
    expect(responderView.pendingBroadcast?.broadcasterSeat).toBeNull();
    expect((responderView.pendingBroadcast as any)?.broadcastType).toBeUndefined();

    handleCommand(state, 1, { type: 'RESPOND_BROADCAST', cardId: responseOne.id });
    expect(state.players[1].energy).toBe(4);
    expect(state.players[1].hand).toContain(responseOne);
    handleCommand(state, 2, { type: 'RESPOND_BROADCAST', cardId: responseTwo.id });
    expect(state.stage).toBe('BROADCAST_SELECT');
    expect(generatePlayerView(state, 0).pendingBroadcast?.responderSeats).toEqual([1, 2]);
    expect(generatePlayerView(state, 2).pendingBroadcast?.responderSeats).toEqual([]);

    handleCommand(state, 0, { type: 'SELECT_BROADCAST_RESPONDER', responderSeat: 1 });
    expect(state.stage).toBe('BROADCAST_REVEAL');
    expect(state.players[0].energy).toBe(5);
    expect(state.players[1].energy).toBe(5);
    expect(state.players[1].hand).toHaveLength(4);
    expect(state.players[2].energy).toBe(4);
    expect(state.players[2].hand).toContain(responseTwo);
    expect(generatePlayerView(state, 2).pendingBroadcast?.reveal?.broadcasterCard.id).toBe(publishCard.id);

    completeBroadcastReveal(state);
    expect(state.stage).toBe('ACTION');
    expect(state.pendingBroadcast).toBeNull();
  });

  it('automatically declines unaffordable responses and discards an unanswered publisher card face down', () => {
    const state = configureBroadcastState();
    state.players[1].energy = 1;
    state.players[2].energy = 1;
    const publishCard = state.players[0].hand[0];
    handleCommand(state, 0, {
      type: 'PLAY_CARD',
      cardId: publishCard.id,
      targetSystemId: state.players[1].starSystemId,
    });

    expect(state.stage).toBe('ACTION');
    expect(state.players[0].energy).toBe(5);
    expect(state.discardPile).toContain(publishCard);
    const publicDiscard = generatePlayerView(state, 1).discardPile.find((item) => item.id === publishCard.id)!;
    expect(publicDiscard.name).toBe('广播牌');
    expect(publicDiscard.code).toBe('BROADCAST_BACK');
    expect(publicDiscard.broadcastContent).toBeUndefined();
  });

  it('enforces mandatory response unless a monitor base exists and auto-responds on timeout', () => {
    const state = configureBroadcastState();
    const targetSystemId = state.players[1].starSystemId;
    handleCommand(state, 0, { type: 'PLAY_CARD', cardId: state.players[0].hand[0].id, targetSystemId });
    handleCommand(state, 1, { type: 'RESPOND_BROADCAST', cardId: null });
    expect(state.pendingBroadcast?.responses[1]).toBeUndefined();

    expireBroadcastResponses(state);
    expect(state.stage).toBe('BROADCAST_SELECT');
    expect(state.pendingBroadcast?.responses[1]?.category).toBe('BROADCAST');
    expect(state.pendingBroadcast?.responses[2]).toBeNull();

    const monitored = configureBroadcastState();
    monitored.players[1].constructedCards = [card('C_MONITOR_BASE')];
    handleCommand(monitored, 0, {
      type: 'PLAY_CARD',
      cardId: monitored.players[0].hand[0].id,
      targetSystemId: monitored.players[1].starSystemId,
    });
    handleCommand(monitored, 1, { type: 'RESPOND_BROADCAST', cardId: null });
    expect(monitored.pendingBroadcast?.responses[1]).toBeNull();
  });

  it('does not reset the shared response timer and gives reveal exactly three seconds', () => {
    vi.useFakeTimers();
    const io = { to: () => ({ emit: vi.fn() }) } as any;
    const manager = new RoomManager(io);
    const state = configureBroadcastState();
    handleCommand(state, 0, {
      type: 'PLAY_CARD',
      cardId: state.players[0].hand[0].id,
      targetSystemId: state.players[1].starSystemId,
    });
    const session: RoomSession = {
      roomId: 'RULES',
      config: state.config,
      hostSocketId: 'p0',
      players: [],
      gameState: state,
      timer: null,
      timerKey: null,
      currentTimerRemaining: 0,
    };

    (manager as any).startAuthorityTimer(session);
    expect(session.currentTimerRemaining).toBe(20);
    session.currentTimerRemaining = 7;
    (manager as any).startAuthorityTimer(session);
    expect(session.currentTimerRemaining).toBe(7);

    if (session.timer) clearInterval(session.timer);
    session.timer = null;
    session.timerKey = null;
    state.stage = 'BROADCAST_REVEAL';
    (manager as any).startAuthorityTimer(session);
    expect(session.currentTimerRemaining).toBe(10);
    if (session.timer) clearInterval(session.timer);
  });
});
