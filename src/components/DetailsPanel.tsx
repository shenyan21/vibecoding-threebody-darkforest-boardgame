import React from 'react';
import { CheckCircle2, CircleOff, MapPin, Radio, Satellite, ShieldAlert, UsersRound, Zap } from 'lucide-react';
import { Card, getCardDisplayName, getShortestDistance, PlayerView } from '../core/index.js';

interface DetailsPanelProps {
  view: PlayerView;
  inspectedNodeId: number | null;
  inspectedDistance: number | null;
  timerRemaining: number;
  onRespondBroadcast: (cardId: string | null) => void;
  onSelectResponder: (responderSeat: number) => void;
}

const formatDistance = (distance: number | null) => {
  if (distance === null) return '—';
  if (distance === Infinity) return '不可达';
  return `${distance} 光年`;
};

const getLegalResponseCards = (view: PlayerView, targetSystemId: number): Card[] => {
  const distance = getShortestDistance(view.myStarSystemId, targetSystemId, view.starNodes, view.mapEdges);
  return view.myHand.filter((card) => {
    if (card.category !== 'BROADCAST' || card.cost > view.myEnergy) return false;
    const maxDist = card.broadcastDistance ?? 1;
    return maxDist === Infinity || maxDist >= distance;
  });
};

const ATTACK_NAME: Record<string, string> = {
  THERMONUCLEAR: '热核打击',
  PHOTON: '光粒打击',
  ANTIMATTER: '湮灭打击',
  DIMENSION: '降维打击',
  TECH_LOCK: '科技锁死',
};

export const DetailsPanel: React.FC<DetailsPanelProps> = ({
  view,
  inspectedNodeId,
  inspectedDistance,
  timerRemaining,
  onRespondBroadcast,
  onSelectResponder,
}) => {
  const pending = view.pendingBroadcast;
  const inspectedNode = view.starNodes.find((node) => node.id === inspectedNodeId);

  if (pending) {
    const isBroadcaster = pending.isBroadcaster;
    const legalCards = getLegalResponseCards(view, pending.targetSystemId);
    const responderSeats = pending.responderSeats;
    // 只有「广播在我方星系 且 手上有可支付的广播牌且没有监听基地」时才强制回应（直接使用后端状态判定）
    const mustRespond = pending.isMandatoryForMe;

    if (view.stage === 'BROADCAST_SELECT' && isBroadcaster) {
      return (
        <section className="details-panel details-panel--broadcast" aria-label="广播回应选择">
          <header className="details-title"><UsersRound size={16} /> 选择回应者</header>
          <div className="broadcast-target"><MapPin size={15} /> 星系 #{pending.targetSystemId}</div>
          <div className="responder-list">
            {responderSeats.map((seat) => {
              const player = view.playersPublic.find((item) => item.seatIndex === seat);
              return (
                <button type="button" className="responder-button" key={seat} onClick={() => onSelectResponder(seat)}>
                  <Satellite size={15} /> {player?.name ?? `文明 ${seat + 1}`}
                </button>
              );
            })}
          </div>
        </section>
      );
    }

    return (
      <section className="details-panel details-panel--broadcast" aria-label="广播详情">
        <header className="details-title">
          <span><Radio size={16} /> 广播响应</span>
          {view.stage === 'BROADCAST_RESPONSE' ? <strong>{timerRemaining}s</strong> : null}
        </header>
        <div className="broadcast-target"><MapPin size={15} /> 星系 #{pending.targetSystemId}</div>

        {isBroadcaster ? (
          <div className="details-status"><Satellite size={16} /> 等待其他文明回应</div>
        ) : pending.mySubmittedResponseCard ? (
          <div className="details-status details-status--success">
            <CheckCircle2 size={16} /> 已提交 {getCardDisplayName(pending.mySubmittedResponseCard)}
          </div>
        ) : pending.hasSubmittedResponse ? (
          <div className="details-status"><CircleOff size={16} /> 已不回应</div>
        ) : pending.myResponseNeeded ? (
          <>
            {pending.isMandatoryForMe ? (
              <div className="mandatory-hint"><ShieldAlert size={15} /> 本星系必须回应</div>
            ) : null}
            {legalCards.length > 0 ? (
              <div className="broadcast-card-actions">
                {legalCards.map((card) => (
                  <button type="button" key={card.id} onClick={() => onRespondBroadcast(card.id)}>
                    <Radio size={14} />
                    <span>{getCardDisplayName(card)}</span>
                    <small><Zap size={12} /> {card.cost}</small>
                  </button>
                ))}
              </div>
            ) : (
              <div className="details-status"><CircleOff size={16} /> 无可用广播，将自动不回应</div>
            )}
            <button
              type="button"
              className="decline-button"
              disabled={mustRespond}
              title={mustRespond ? '广播位于本星系，必须回应' : undefined}
              onClick={() => onRespondBroadcast(null)}
            >
              <CircleOff size={14} /> {mustRespond ? '本星系必须回应' : '不回应'}
            </button>
          </>
        ) : (
          <div className="details-status"><Satellite size={16} /> 响应窗口进行中</div>
        )}
      </section>
    );
  }

  return (
    <section className="details-panel" aria-label="星系详情">
      <header className="details-title"><MapPin size={16} /> 详情</header>
      {inspectedNode ? (
        <div className="system-details">
          <strong>#{inspectedNode.id} · {inspectedNode.name}</strong>
          <dl style={{ marginBottom: '10px' }}>
            <div><dt>距离</dt><dd>{formatDistance(inspectedDistance)}</dd></div>
            <div>
              <dt>恒星</dt>
              <dd className={inspectedNode.isDestroyed ? 'status-warning' : 'status-ok'}>
                {inspectedNode.isDimensionRemoved ? '已降维' : inspectedNode.isAnnihilated ? '已湮灭' : inspectedNode.isDestroyed ? '已毁灭' : '可用'}
              </dd>
            </div>
          </dl>

          {/* 在途打击详情 */}
          {(() => {
            const starAttacks = view.inFlightAttacks.filter((a) => a.targetSystemId === inspectedNode.id);
            if (starAttacks.length === 0) return null;
            return (
              <div className="system-attacks-details" style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                <header className="details-sub-title" style={{ fontSize: '11px', color: 'var(--accent-red)', fontWeight: 'bold', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <ShieldAlert size={13} /> 监测到在途物理打击
                </header>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {starAttacks.map((attack) => (
                    <div key={attack.id} style={{ fontSize: '11px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '5px 7px', borderRadius: '4px' }}>
                      <div style={{ fontWeight: 'bold', color: '#ff6b70' }}>
                        {ATTACK_NAME[attack.attackType] || '未知打击'}{attack.attackType !== 'DIMENSION' ? ` (等级 ${attack.attackLevel})` : ''}
                      </div>
                      <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>
                        剩余飞行时间: <strong style={{ color: '#ff5961' }}>{attack.remainingFlightTurns}</strong> 轮
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="details-empty"><MapPin size={20} /> 点击星系查看</div>
      )}
    </section>
  );
};
