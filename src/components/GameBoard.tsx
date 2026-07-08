import React, { useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Bug,
  BugOff,
  Check,
  ChevronRight,
  CircleDot,
  DoorOpen,
  Radio,
  RotateCcw,
  ShieldCheck,
  Skull,
  Swords,
  UsersRound,
} from 'lucide-react';
import { Card, GameCommand, getShortestDistance, PlayerView } from '../core/index.js';
import { AttackHitOverlay } from './AttackHitOverlay.js';
import { BroadcastRevealOverlay } from './BroadcastRevealOverlay.js';
import { DetailsPanel } from './DetailsPanel.js';
import { HandCards } from './HandCards.js';
import { PlayerSeat } from './PlayerSeat.js';
import { SideDrawer } from './SideDrawer.js';
import { StarDrawModal } from './StarDrawModal.js';
import { StarMap } from './StarMap.js';
import { TopBar } from './TopBar.js';
import { DevCoordsWindow } from './DevCoordsWindow.js';

interface GameBoardProps {
  view: PlayerView;
  timerRemaining: number;
  onSendCommand: (command: GameCommand) => void;
  onReturnToRoom?: () => void;
}

const LOG_META = {
  INFO: { icon: CircleDot, className: 'log-entry--info' },
  BROADCAST: { icon: Radio, className: 'log-entry--broadcast' },
  ATTACK: { icon: Swords, className: 'log-entry--attack' },
  DEFENSE: { icon: ShieldCheck, className: 'log-entry--defense' },
  ELIMINATION: { icon: Skull, className: 'log-entry--elimination' },
  SYSTEM: { icon: Activity, className: 'log-entry--system' },
} as const;

export const GameBoard: React.FC<GameBoardProps> = ({ view, timerRemaining, onSendCommand, onReturnToRoom }) => {
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [showDrawModal, setShowDrawModal] = useState(true);
  const [inspectedNodeId, setInspectedNodeId] = useState<number | null>(null);
  const [discardMode, setDiscardMode] = useState(false);
  const [selectedForDiscard, setSelectedForDiscard] = useState<string[]>([]);
  const [pendingTargetNodeId, setPendingTargetNodeId] = useState<number | null>(null);
  const [pendingTargetPlayerSeat, setPendingTargetPlayerSeat] = useState<number | null>(null);
  const [currentMyStarSystemId, setCurrentMyStarSystemId] = useState<number | null>(null);
  const [dismissedRevealId, setDismissedRevealId] = useState<string | null>(null);
  const [dismissedHitEventId, setDismissedHitEventId] = useState<string | null>(null);

  const isMyTurn = view.currentTurnSeat === view.mySeatIndex && view.stage === 'ACTION';

  useEffect(() => {
    setSelectedCard(null);
    setSelectedForDiscard([]);
    setDiscardMode(false);
    setPendingTargetNodeId(null);
    setPendingTargetPlayerSeat(null);
  }, [view.currentTurnSeat, view.stage, view.myHand]);

  useEffect(() => {
    if (view.myStarSystemId && currentMyStarSystemId === null) {
      setCurrentMyStarSystemId(view.myStarSystemId);
    } else if (view.myStarSystemId && currentMyStarSystemId !== null && view.myStarSystemId !== currentMyStarSystemId) {
      setShowDrawModal(true);
    }
  }, [view.myStarSystemId, currentMyStarSystemId]);

  const handleSelectTargetNode = (targetNodeId: number) => {
    if (!selectedCard || (selectedCard.category !== 'BROADCAST' && selectedCard.category !== 'ATTACK')) return;
    if (selectedCard.code === 'A_TECH_LOCK') return; // 科技封锁不能通过点击地图星系设定目标！
    
    setPendingTargetNodeId(targetNodeId);
    setInspectedNodeId(targetNodeId);
  };

  const handleCardClick = (card: Card) => {
    if (discardMode) {
      setSelectedForDiscard((current) => current.includes(card.id)
        ? current.filter((id) => id !== card.id)
        : [...current, card.id]);
      return;
    }
    setPendingTargetNodeId(null);
    setPendingTargetPlayerSeat(null);
    setSelectedCard((current) => current?.id === card.id ? null : card);
  };

  const handleConfirmDiscard = () => {
    if (selectedForDiscard.length === 0) return;
    onSendCommand({ type: 'DISCARD_CARDS', cardIds: selectedForDiscard });
    setSelectedForDiscard([]);
    setDiscardMode(false);
    setSelectedCard(null);
    setPendingTargetNodeId(null);
    setPendingTargetPlayerSeat(null);
  };

  const handleEndTurn = () => {
    onSendCommand({ type: 'END_TURN' });
    setSelectedCard(null);
    setPendingTargetNodeId(null);
    setPendingTargetPlayerSeat(null);
  };

  const inspectedNode = view.starNodes.find((node) => node.id === inspectedNodeId);
  const inspectedDistance = inspectedNode
    ? getShortestDistance(view.myStarSystemId, inspectedNode.id, view.starNodes, view.mapEdges)
    : null;

  return (
    <main className="game-screen">
      {showDrawModal ? (
        <StarDrawModal
          myStarSystemId={view.myStarSystemId}
          starNodes={view.starNodes}
          onConfirm={() => {
            setShowDrawModal(false);
            setCurrentMyStarSystemId(view.myStarSystemId);
          }}
        />
      ) : null}

      <TopBar view={view} timerRemaining={timerRemaining} onOpenDrawer={() => setIsDrawerOpen(true)} onReturnToRoom={onReturnToRoom} />

      <div className="game-layout">
        <aside className="game-player-rail">
          <header className="rail-title"><UsersRound size={16} /> 文明</header>
          <div className="game-player-list">
            {view.playersPublic.map((player) => (
              <PlayerSeat
                key={player.seatIndex}
                view={view}
                seatIndex={player.seatIndex}
                positionStyle={{ position: 'relative' }}
                onDemolishConstruction={(cardId) => onSendCommand({ type: 'DEMOLISH_CONSTRUCTION', cardId })}
              />
            ))}
          </div>

          {/* 游戏界面左下角：星系身份卡展示区 */}
          {currentMyStarSystemId ? (
            <div className="my-identity-card-display" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '14px 0 10px', borderTop: '1px solid var(--border)', paddingTop: '14px', width: '100%' }}>
              <div style={{ position: 'relative', width: '110px', height: '110px' }}>
                <img
                  src={`/cards/identity_${currentMyStarSystemId}.png`}
                  alt="母星身份卡"
                  style={{ width: '100%', height: '100%', borderRadius: '50%', border: '2.5px solid var(--accent-cyan)', boxShadow: '0 0 18px rgba(80,215,220,0.5)', objectFit: 'cover' }}
                />
              </div>
            </div>
          ) : null}

          <div className="turn-actions">
            {view.stage === 'FINISHED' ? (
              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%' }}
                onClick={() => onReturnToRoom?.()}
              >
                <DoorOpen size={15} /> 返回房间
              </button>
            ) : isMyTurn ? discardMode ? (
              <>
                <div className="turn-action-hint">选择要弃置的手牌</div>
                <button type="button" className="btn-danger" disabled={selectedForDiscard.length === 0} onClick={handleConfirmDiscard}>
                  <Check size={15} /> 弃置 {selectedForDiscard.length} 张
                </button>
                <button type="button" className="btn-secondary" onClick={() => { setDiscardMode(false); setSelectedForDiscard([]); }}>
                  <Ban size={15} /> 取消
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn-secondary" onClick={() => { setDiscardMode(true); setSelectedCard(null); }}>
                  <RotateCcw size={15} /> 弃牌
                </button>
                <button type="button" className="btn-primary" onClick={handleEndTurn}>
                  结束回合 <ChevronRight size={15} />
                </button>
              </>
            ) : <div className="turn-action-hint"><Activity size={15} /> 等待其他文明</div>}
          </div>
        </aside>

        <section className="game-canvas">
          <StarMap
            view={view}
            selectedCard={selectedCard}
            inspectedNodeId={inspectedNodeId}
            onInspectedNodeChange={setInspectedNodeId}
            onSelectTargetNode={handleSelectTargetNode}
          />
          <HandCards
            view={view}
            selectedCard={selectedCard}
            discardMode={discardMode}
            selectedForDiscard={selectedForDiscard}
            onSelectCard={handleCardClick}
            onPlayCard={(cardId, targetSystemId, targetPlayerSeat) => {
              onSendCommand({ type: 'PLAY_CARD', cardId, targetSystemId, targetPlayerSeat });
              setSelectedCard(null);
              setPendingTargetNodeId(null);
              setPendingTargetPlayerSeat(null);
            }}
            pendingTargetNodeId={pendingTargetNodeId}
            pendingTargetPlayerSeat={pendingTargetPlayerSeat}
            onSelectTargetPlayerSeat={setPendingTargetPlayerSeat}
          />
          <BroadcastRevealOverlay
            view={view}
            dismissedRevealId={dismissedRevealId}
            onDismiss={() => {
              const reveal = view.pendingBroadcast?.reveal;
              if (reveal) {
                setDismissedRevealId(`${reveal.broadcasterSeat}-${reveal.responderSeat}-${reveal.broadcasterCard.id}`);
              }
            }}
          />
          <AttackHitOverlay
            lastAttackHit={view.lastAttackHit}
            dismissedEventId={dismissedHitEventId}
            onDismiss={() => {
              if (view.lastAttackHit) {
                setDismissedHitEventId(view.lastAttackHit.eventId);
              }
            }}
          />
        </section>

        <aside className="game-info-rail">
          <section className="game-log">
            <header className="rail-title"><Activity size={16} /> 动态</header>
            <div className="game-log__entries">
              {view.logs.map((log) => {
                const meta = LOG_META[log.type];
                const Icon = meta.icon;
                return (
                  <div className={`log-entry ${meta.className}`} key={log.id}>
                    <Icon size={14} />
                    <span>{log.text}</span>
                  </div>
                );
              })}
            </div>
          </section>
          <DetailsPanel
            view={view}
            inspectedNodeId={inspectedNodeId}
            inspectedDistance={inspectedDistance}
            timerRemaining={timerRemaining}
            onRespondBroadcast={(cardId) => onSendCommand({ type: 'RESPOND_BROADCAST', cardId })}
            onSelectResponder={(responderSeat) => onSendCommand({ type: 'SELECT_BROADCAST_RESPONDER', responderSeat })}
          />
        </aside>
      </div>

      <SideDrawer view={view} isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </main>
  );
};
