import React from 'react';
import { Hammer, Layers3, Radio, Trash2, Zap } from 'lucide-react';
import { Card, getCardDisplayName, PlayerView } from '../core/index.js';

interface PlayerSeatProps {
  view: PlayerView;
  seatIndex: number;
  positionStyle: React.CSSProperties;
  onDemolishConstruction?: (cardId: string) => void;
}

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  view,
  seatIndex,
  positionStyle,
  onDemolishConstruction,
}) => {
  const player = view.playersPublic.find((item) => item.seatIndex === seatIndex);
  if (!player) return null;

  const isMe = view.mySeatIndex === seatIndex;
  const isTurn = view.currentTurnSeat === seatIndex;
  const constructions: Card[] = isMe ? view.myConstructedCards : player.constructedCards;

  return (
    <article
      className={`player-seat${isMe ? ' player-seat--me' : ''}${isTurn ? ' player-seat--turn' : ''}${!player.isAlive ? ' player-seat--eliminated' : ''}`}
      style={positionStyle}
    >
      <header>
        <strong>{isMe ? `我 · ${player.name}` : player.name}</strong>
        <span className={player.isAlive && player.isConnected ? 'online-status online-status--active' : 'online-status'}>
          {player.isAlive ? (player.isConnected ? '在线' : '离线') : '淘汰'}
        </span>
      </header>

      <div className="player-seat__stats">
        <span><Zap size={13} /> {isMe ? view.myEnergy : player.energy}</span>
        <span><Layers3 size={13} /> {isMe ? view.myHand.length : player.handCount}</span>
        <span><Hammer size={13} /> {constructions.length}/{view.config.maxConstructions ?? 4}</span>
        {player.faceUpBroadcasts.length > 0 ? <span><Radio size={13} /> {player.faceUpBroadcasts.length}</span> : null}
      </div>

      {constructions.length > 0 ? (
        <div className="construction-list">
          {constructions.map((card) => (
            <span key={card.id} title={card.keyEffect}>
              {getCardDisplayName(card)}
              {isMe && view.stage === 'ACTION' && view.currentTurnSeat === view.mySeatIndex && onDemolishConstruction ? (
                <button type="button" onClick={() => onDemolishConstruction(card.id)} title="拆除并返还一半能量">
                  <Trash2 size={12} />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
};
