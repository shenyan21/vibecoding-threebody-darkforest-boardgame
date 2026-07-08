import React from 'react';
import { BookOpen, Clock3, Radio, RotateCw, Trophy, DoorOpen, Bug } from 'lucide-react';
import { PlayerView } from '../core/index.js';

interface TopBarProps {
  view: PlayerView;
  timerRemaining: number;
  onOpenDrawer: () => void;
  onReturnToRoom?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ view, timerRemaining, onOpenDrawer, onReturnToRoom }) => {
  const currentTurnPlayer = view.playersPublic.find((player) => player.seatIndex === view.currentTurnSeat);
  const isMyTurn = view.currentTurnSeat === view.mySeatIndex;
  const stageLabel = view.stage === 'ACTION'
    ? (isMyTurn ? '你的回合' : `${currentTurnPlayer?.name ?? '其他文明'}行动中`)
    : view.stage === 'BROADCAST_RESPONSE'
      ? '广播响应'
      : view.stage === 'BROADCAST_SELECT'
        ? '选择回应者'
        : view.stage === 'BROADCAST_REVEAL'
          ? '广播揭示'
        : view.stage === 'FINISHED'
          ? '对局结束'
          : '等待中';
  const totalSeconds = view.stage === 'BROADCAST_RESPONSE'
    ? view.config.broadcastTimerSeconds
    : view.config.mainTimerSeconds;
  const timerPercent = Math.max(0, Math.min(100, (timerRemaining / totalSeconds) * 100));

  return (
    <header className="game-topbar">
      <div className="game-room-code">房间 <strong>#{view.roomId}</strong></div>
      <div className={isMyTurn ? 'stage-indicator stage-indicator--active' : 'stage-indicator'}>
        {view.stage.startsWith('BROADCAST') ? <Radio size={15} /> : view.stage === 'FINISHED' ? <Trophy size={15} /> : <RotateCw size={15} />}
        {stageLabel}
      </div>
      <div className="game-topbar__actions">
        {view.config.isTimerEnabled && view.stage !== 'FINISHED' ? (
          <span className={timerRemaining <= 10 ? 'game-timer game-timer--urgent' : 'game-timer'}>
            <Clock3 size={15} /> {timerRemaining}s
          </span>
        ) : null}
        {view.isHost && view.stage !== 'FINISHED' && (
          <button type="button" className="btn-danger game-reset-button" onClick={onReturnToRoom} style={{ marginRight: '8px' }}>
            <DoorOpen size={15} /> 返回房间
          </button>
        )}
        <button type="button" className="btn-secondary game-rules-button" onClick={onOpenDrawer}>
          <BookOpen size={15} /> 规则
        </button>
      </div>
      {isMyTurn && view.stage !== 'FINISHED' ? (
        <div className="turn-progress"><span style={{ width: `${timerPercent}%` }} /></div>
      ) : null}
    </header>
  );
};
