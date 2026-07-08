import React, { useState } from 'react';
import { BookOpen, Layers3, Radio, Shield, Sparkles, Swords, X, Zap } from 'lucide-react';
import { getCardDisplayName, PlayerView } from '../core/index.js';

interface SideDrawerProps {
  view: PlayerView;
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_RULES = [
  { icon: Zap, title: '能量', text: '初始 4 点；每回合基础 +1，再结算设施产能。' },
  { icon: Radio, title: '广播', text: '20 秒回应。只有翻开的广播牌扣能量并结算。' },
  { icon: Swords, title: '打击', text: '不能打击自己的星系；已发射攻击不会因淘汰而消失。' },
  { icon: Shield, title: '恒星', text: '恒星毁灭后永久失效，依赖恒星的设施停止生产。' },
  { icon: Sparkles, title: '降维', text: '目标星系被彻底清除，不能成为飞船目的地。' },
] as const;

export const SideDrawer: React.FC<SideDrawerProps> = ({ view, isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'RULES' | 'CARDS'>('RULES');
  if (!isOpen) return null;

  return (
    <aside className="side-drawer" aria-label="规则与弃牌堆">
      <header className="side-drawer__header">
        <div className="drawer-tabs">
          <button type="button" className={activeTab === 'RULES' ? 'is-active' : ''} onClick={() => setActiveTab('RULES')}>
            <BookOpen size={15} /> 规则
          </button>
          <button type="button" className={activeTab === 'CARDS' ? 'is-active' : ''} onClick={() => setActiveTab('CARDS')}>
            <Layers3 size={15} /> 弃牌 {view.discardPile.length}
          </button>
        </div>
        <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭"><X size={20} /></button>
      </header>

      <div className="side-drawer__content">
        {activeTab === 'RULES' ? (
          <div className="quick-rules">
            {QUICK_RULES.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <Icon size={18} />
                <div><strong>{title}</strong><p>{text}</p></div>
              </article>
            ))}
          </div>
        ) : (
          <div className="discard-list">
            {view.discardPile.length > 0 ? view.discardPile.map((card, index) => (
              <div key={card.id || index}>
                <span>{getCardDisplayName(card)}</span>
                <small>{card.category === 'BROADCAST' ? '广播' : card.category === 'ATTACK' ? '打击' : '建设'}</small>
              </div>
            )) : <div className="drawer-empty">弃牌堆为空</div>}
          </div>
        )}
      </div>
    </aside>
  );
};
