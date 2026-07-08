import React from 'react';
import { Swords, X } from 'lucide-react';
import { AttackType, LastAttackHit } from '../core/types.js';

const ATTACK_NAME: Record<string, string> = {
  THERMONUCLEAR: '热核打击',
  PHOTON: '光粒打击',
  ANTIMATTER: '湮灭打击',
  DIMENSION: '降维打击',
  TECH_LOCK: '科技锁死',
};

const ATTACK_VIDEO: Record<string, string> = {
  THERMONUCLEAR: '/media/attack-anims/01-热核打击.mp4',
  PHOTON: '/media/attack-anims/02-光粒打击.mp4',
  ANTIMATTER: '/media/attack-anims/03-湮灭打击.mp4',
  DIMENSION: '/media/attack-anims/04-降维打击.mp4',
};

interface AttackHitOverlayProps {
  lastAttackHit: LastAttackHit | null;
  dismissedEventId: string | null;
  onDismiss: () => void;
}

export const AttackHitOverlay: React.FC<AttackHitOverlayProps> = ({
  lastAttackHit,
  dismissedEventId,
  onDismiss,
}) => {
  if (!lastAttackHit || lastAttackHit.eventId === dismissedEventId) return null;

  const attackName = ATTACK_NAME[lastAttackHit.attackType] || lastAttackHit.attackType;
  const videoSrc = ATTACK_VIDEO[lastAttackHit.attackType];
  if (!videoSrc) return null;

  return (
    <section className="attack-hit-overlay" aria-live="assertive">
      <div className="attack-hit-overlay__header">
        <div className="attack-hit-overlay__title">
          <Swords size={20} /> {attackName} · 命中星系 #{lastAttackHit.targetSystemId}
        </div>
        <button
          type="button"
          className="attack-hit-overlay__close"
          onClick={onDismiss}
          aria-label="关闭动画"
        >
          <X size={22} />
        </button>
      </div>
      <video
        className="attack-hit-overlay__video"
        src={videoSrc}
        autoPlay
        playsInline
        onEnded={onDismiss}
      />
    </section>
  );
};
