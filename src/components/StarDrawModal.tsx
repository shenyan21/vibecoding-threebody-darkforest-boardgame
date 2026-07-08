import React, { useState, useEffect } from 'react';
import { Orbit } from 'lucide-react';
import { StarNode } from '../core/types.js';

interface StarDrawModalProps {
  myStarSystemId: number;
  starNodes: StarNode[];
  onConfirm: () => void;
}

const DRAW_CARDS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export const StarDrawModal: React.FC<StarDrawModalProps> = ({ myStarSystemId, starNodes, onConfirm }) => {
  const [animationStage, setAnimationStage] = useState<'SPIN' | 'SELECT' | 'FLIP'>('SPIN');
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [countdown, setCountdown] = useState<number>(3);
  const myNode = starNodes.find((node) => node.id === myStarSystemId);

  useEffect(() => {
    // 1. 开场播放 1.6 秒圆周旋转
    const selectTimer = setTimeout(() => {
      const targetIndex = (myStarSystemId - 1) >= 0 && (myStarSystemId - 1) < 9 ? (myStarSystemId - 1) : 0;
      setSelectedCardIndex(targetIndex);
      setAnimationStage('SELECT');

      // 2. 900ms 后飞到中央，触发 3D 翻牌
      const flipTimer = setTimeout(() => {
        setAnimationStage('FLIP');
        setIsFlipped(true);
      }, 900);

      return () => clearTimeout(flipTimer);
    }, 1600);

    return () => clearTimeout(selectTimer);
  }, [myStarSystemId]);

  useEffect(() => {
    if (!isFlipped) return;

    // 3. 翻开后停留 5s，倒计时结束后自动进入对局
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onConfirm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isFlipped, onConfirm]);

  return (
    <div className="star-draw-modal">
      <header>
        <Orbit size={28} />
        <div>
          <h2>文明母星</h2>
          <p>正在量子定位您的星系身份...</p>
        </div>
      </header>

      <div className="star-circle-wrapper">
        <div className={`star-circle-container ${animationStage === 'SPIN' ? 'is-rotating' : ''}`}>
          {DRAW_CARDS.map((index) => {
            const isSelected = selectedCardIndex === index;
            const starId = index + 1;
            
            // 计算圆周极坐标位置
            const angle = (2 * Math.PI * index) / 9;
            const left = `calc(50% + ${Math.cos(angle) * 125}px)`;
            const top = `calc(50% + ${Math.sin(angle) * 125}px)`;

            return (
              <div
                key={index}
                className={`star-draw-card${isSelected ? ' is-selected' : ''}${selectedCardIndex !== null && !isSelected ? ' is-muted' : ''}${animationStage === 'SPIN' ? ' is-rotating-child' : ''}`}
                style={{
                  position: 'absolute',
                  width: '90px',
                  height: '90px',
                  left: (animationStage === 'SELECT' || animationStage === 'FLIP') && isSelected ? '50%' : left,
                  top: (animationStage === 'SELECT' || animationStage === 'FLIP') && isSelected ? '50%' : top,
                  transform: (animationStage === 'SELECT' || animationStage === 'FLIP') && isSelected
                    ? 'translate(-50%, -50%) scale(2.2)'
                    : 'translate(-50%, -50%)',
                  opacity: selectedCardIndex !== null && !isSelected ? 0 : 1,
                  pointerEvents: 'none',
                  transition: 'left 0.9s cubic-bezier(0.25, 1, 0.5, 1), top 0.9s cubic-bezier(0.25, 1, 0.5, 1), transform 0.9s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.9s ease',
                }}
              >
                <div className={isSelected && isFlipped ? 'star-draw-card__inner is-flipped' : 'star-draw-card__inner'}>
                  {/* 卡牌背面 */}
                  <div className="star-draw-card__front" style={{ border: 'none', background: 'transparent' }}>
                    <img
                      src="/cards/identity_back.png"
                      alt="量子卡牌背面"
                      style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}
                    />
                  </div>
                  {/* 卡牌正面 (星系身份卡) */}
                  <div className="star-draw-card__back" style={{ border: 'none', background: 'transparent', padding: 0 }}>
                    <img
                      src={`/cards/identity_${starId}.png`}
                      alt={`星系身份卡 ${starId}`}
                      style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', boxShadow: '0 4px 16px rgba(80,215,220,0.4)' }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isFlipped && myNode ? (
        <div className="star-draw-result">
          <span>解析成功！您的文明母星为：</span>
          <strong style={{ fontSize: '22px', textShadow: '0 0 10px rgba(80,215,220,0.5)' }}>
            #{myNode.id} · {myNode.name}
          </strong>
          <span style={{ marginTop: '8px', color: 'var(--accent-cyan)' }}>
            将于 {countdown} 秒后自动开始对局...
          </span>
        </div>
      ) : null}
    </div>
  );
};
