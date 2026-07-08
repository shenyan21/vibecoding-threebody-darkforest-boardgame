import React, { useState } from 'react';
import { Ban, Hammer, MapPin, Swords, Zap } from 'lucide-react';
import { Card, getCardDisplayName, PlayerView } from '../core/index.js';
import { getCardArtworkUrl } from '../core/cardArtwork.js';

interface HandCardsProps {
  view: PlayerView;
  selectedCard: Card | null;
  discardMode: boolean;
  selectedForDiscard: string[];
  onSelectCard: (card: Card) => void;
  onPlayCard: (cardId: string, targetSystemId?: number, targetPlayerSeat?: number) => void;
  pendingTargetNodeId: number | null;
  pendingTargetPlayerSeat: number | null;
  onSelectTargetPlayerSeat: (seat: number | null) => void;
}

export const HandCards: React.FC<HandCardsProps> = ({
  view,
  selectedCard,
  discardMode,
  selectedForDiscard,
  onSelectCard,
  onPlayCard,
  pendingTargetNodeId,
  pendingTargetPlayerSeat,
  onSelectTargetPlayerSeat,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const isMyTurn = view.currentTurnSeat === view.mySeatIndex && view.stage === 'ACTION';
  const isExpanded = isHovered || selectedCard !== null || discardMode || selectedForDiscard.length > 0;

  if (view.myHand.length === 0) return null;

  const constructionLimitReached = selectedCard?.category === 'CONSTRUCTION'
    && selectedCard.constructionType !== 'LIGHTSPEED_SHIP'
    && view.myConstructedCards.length >= (view.config.maxConstructions ?? 4);

  return (
    <section
      className={isExpanded ? 'hand-tray hand-tray--expanded' : 'hand-tray'}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-label="我的手牌"
    >
      {isMyTurn && selectedCard ? (
        <div className="hand-action-hint">
          {view.myEnergy < selectedCard.cost ? (
            <span className="hand-action-hint--danger"><Zap size={14} /> 能量不足</span>
          ) : selectedCard.category === 'CONSTRUCTION' ? (
            view.isTechLocked ? (
              <span className="hand-action-hint--danger"><Ban size={14} /> 科技锁死中，{view.techLockRemainingTurns != null ? `剩余 ${view.techLockRemainingTurns} 回合后解除` : '无法建造设施'}</span>
            ) : constructionLimitReached ? (
              <span><Hammer size={14} /> 建造位已满，请先拆除设施</span>
            ) : (
              <button type="button" className="btn-primary" onClick={() => onPlayCard(selectedCard.id)}>
                <Hammer size={14} /> 建造 {getCardDisplayName(selectedCard)} · {selectedCard.cost} 能量
              </button>
            )
          ) : selectedCard.category === 'ATTACK' ? (
            selectedCard.code === 'A_TECH_LOCK' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Ban size={14} /> 选择封锁的文明：</span>
                {view.playersPublic
                  .filter((p) => p.seatIndex !== view.mySeatIndex && p.isAlive)
                  .map((p) => {
                    const isTargetSelected = pendingTargetPlayerSeat === p.seatIndex;
                    return (
                      <button
                        key={p.seatIndex}
                        type="button"
                        className={isTargetSelected ? 'btn-primary' : 'btn-secondary'}
                        style={{ padding: '3px 8px', fontSize: '11px', minHeight: '26px' }}
                        onClick={() => onSelectTargetPlayerSeat(
                          isTargetSelected ? null : p.seatIndex
                        )}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                {pendingTargetPlayerSeat !== null && (
                  (() => {
                    const targetPlayer = view.playersPublic.find(
                      (p) => p.seatIndex === pendingTargetPlayerSeat
                    );
                    return (
                      <button
                        type="button"
                        className="btn-primary btn-danger"
                        style={{ padding: '3px 10px', fontSize: '11px', minHeight: '26px', marginLeft: '8px' }}
                        onClick={() => onPlayCard(selectedCard.id, undefined, pendingTargetPlayerSeat)}
                      >
                        <Ban size={13} /> 确认科技封锁 【{targetPlayer?.name}】 · {selectedCard.cost} 能量
                      </button>
                    );
                  })()
                )}
              </div>
            ) : pendingTargetNodeId !== null ? (
              <button type="button" className="btn-primary btn-danger" onClick={() => onPlayCard(selectedCard.id, pendingTargetNodeId)}>
                <Swords size={14} /> 确认发射打击 (至星系 #{pendingTargetNodeId}) · {selectedCard.cost} 能量
              </button>
            ) : (
              <span><MapPin size={14} /> 在星图中选择要打击的目标星系</span>
            )
          ) : (
            pendingTargetNodeId !== null ? (
              <button type="button" className="btn-primary" onClick={() => onPlayCard(selectedCard.id, pendingTargetNodeId)}>
                <MapPin size={14} /> 确认广播对决 (至星系 #{pendingTargetNodeId}) · {selectedCard.cost} 能量
              </button>
            ) : (
              <span><MapPin size={14} /> 在星图中选择要广播的目标星系</span>
            )
          )}
        </div>
      ) : null}

      <div className="hand-card-list">
        {view.myHand.map((card) => {
          const isSelected = selectedCard?.id === card.id;
          const isDiscardSelected = discardMode && selectedForDiscard.includes(card.id);
          const accent = isDiscardSelected ? '#ff5961' : isSelected ? '#6ff7ff' : '#50d7dc';

          return (
            <button
              type="button"
              key={card.id}
              className="hand-card-btn"
              onClick={() => onSelectCard(card)}
              aria-pressed={isSelected || isDiscardSelected}
              aria-label={`${getCardDisplayName(card)}，消耗 ${card.cost} 能量`}
              title={`${getCardDisplayName(card)} · ${card.keyEffect}`}
              style={{
                borderColor: accent,
                boxShadow: isSelected
                  ? '0 0 0 3px rgba(111,247,255,.25), 0 0 32px rgba(80,215,220,.72)'
                  : isDiscardSelected
                    ? '0 0 0 3px rgba(255,89,97,.2), 0 0 30px rgba(255,89,97,.62)'
                    : '0 8px 24px rgba(0,0,0,.56)',
                transform: isSelected ? 'translateY(-14px) scale(1.04)' : undefined,
              }}
            >
              <span className="hand-card-fallback">{getCardDisplayName(card)}</span>
              <img
                src={getCardArtworkUrl(card.code)}
                alt={getCardDisplayName(card)}
                draggable={false}
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
              />
              <span className="hand-card-cost"><Zap size={12} /> {card.cost}</span>
              {isDiscardSelected ? <span className="hand-card-discard">弃牌</span> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
};
