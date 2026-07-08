import { FullGameState, PlayerView } from './types.js';

export function generatePlayerView(
  fullState: FullGameState,
  targetSeatIndex: number
): PlayerView {
  const me = fullState.players.find((p) => p.seatIndex === targetSeatIndex);
  
  if (!me) {
    throw new Error(`Player with seatIndex ${targetSeatIndex} not found in room.`);
  }

  const playersPublic = fullState.players.map((p) => {
    return {
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      energy: p.energy,
      isAlive: p.isAlive,
      constructedCount: p.constructedCards.length,
      constructedCards: p.constructedCards,
      faceUpBroadcasts: p.faceUpBroadcasts || [],
      handCount: p.hand.length,
      isConnected: p.isConnected,
      isTechLocked: p.isTechLocked,
      techLockRemainingTurns: p.techLockRemainingTurns,
    };
  });

  const publicInFlightAttacks = fullState.inFlightAttacks.map((att) => ({
    id: att.id,
    targetSystemId: att.targetSystemId,
    attackType: att.attackCard.attackType!,
    remainingFlightTurns: att.remainingFlightTurns,
    attackLevel: att.attackCard.attackLevel || 1,
  }));

  let pendingBroadcastView = null;
  if (fullState.pendingBroadcast) {
    const pb = fullState.pendingBroadcast;
    const isCandidate = pb.candidateSeats.includes(targetSeatIndex);
    const isMandatory = pb.mandatorySeats.includes(targetSeatIndex);
    const hasSubmitted = Object.prototype.hasOwnProperty.call(pb.responses, targetSeatIndex);
    const submittedCard = pb.responses[targetSeatIndex] || null;
    const isBroadcaster = pb.broadcasterSeat === targetSeatIndex;
    const responderSeats = isBroadcaster && fullState.stage === 'BROADCAST_SELECT'
      ? pb.candidateSeats.filter((seat) => pb.responses[seat] !== null)
      : [];
    const selectedSeat = pb.selectedResponderSeat;
    const reveal = fullState.stage === 'BROADCAST_REVEAL' && selectedSeat !== null
      ? {
          broadcasterSeat: pb.broadcasterSeat,
          responderSeat: selectedSeat,
          broadcasterName: fullState.players[pb.broadcasterSeat].name,
          responderName: fullState.players[selectedSeat].name,
          broadcasterCard: pb.card,
          responderCard: pb.responses[selectedSeat]!,
        }
      : null;

    pendingBroadcastView = {
      id: pb.id,
      targetSystemId: pb.targetSystemId,
      isBroadcaster,
      broadcasterSeat: isBroadcaster ? pb.broadcasterSeat : null,
      myResponseNeeded: isCandidate && !hasSubmitted && (fullState.stage === 'BROADCAST_RESPONSE'),
      isMandatoryForMe: isMandatory,
      hasSubmittedResponse: hasSubmitted,
      mySubmittedResponseCard: submittedCard,
      myBroadcastCard: isBroadcaster ? pb.card : null,
      responderSeats,
      candidateSeats: responderSeats,
      reveal,
    };
  }

  const publicDiscardPile = fullState.discardPile.map((card) => {
    if (card.category !== 'BROADCAST') return card;
    return {
      id: card.id,
      code: 'BROADCAST_BACK',
      name: '广播牌',
      variant: '普通' as const,
      category: 'BROADCAST' as const,
      cost: 0,
      description: '',
      keyEffect: '背面弃置',
    };
  });

  return {
    roomId: fullState.roomId,
    config: fullState.config,
    stage: fullState.stage,
    
    mySeatIndex: me.seatIndex,
    myStarSystemId: me.starSystemId,
    myEnergy: me.energy,
    myHand: me.hand,
    myConstructedCards: me.constructedCards,
    usedLightSpeedShip: me.usedLightSpeedShip,
    myLastBroadcastTargetSystem: me.lastBroadcastTargetSystem,
    isTechLocked: me.isTechLocked,
    techLockRemainingTurns: me.techLockRemainingTurns,
    
    playersPublic,
    
    currentTurnSeat: fullState.currentTurnSeat,
    turnNumber: fullState.turnNumber,
    
    drawPileCount: fullState.drawPile.length,
    discardPile: publicDiscardPile,
    
    starNodes: fullState.starNodes,
    mapEdges: fullState.mapEdges,
    mapId: fullState.mapId,
    isHost: targetSeatIndex === fullState.hostSeat,
    developerMode: fullState.developerMode,
    inFlightAttacks: publicInFlightAttacks,
    pendingBroadcast: pendingBroadcastView,
    
    winnerSeat: fullState.winnerSeat,
    logs: fullState.logs,
    lastAttackHit: fullState.lastAttackHit,
  };
}
