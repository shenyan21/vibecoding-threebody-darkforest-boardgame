import React from 'react';
import { Radio, X } from 'lucide-react';
import { Card, getCardDisplayName, PlayerView } from '../core/index.js';
import { getCardArtworkUrl } from '../core/cardArtwork.js';

interface BroadcastRevealOverlayProps {
  view: PlayerView;
  dismissedRevealId: string | null;
  onDismiss: () => void;
}

export const BroadcastRevealOverlay: React.FC<BroadcastRevealOverlayProps> = ({ view, dismissedRevealId, onDismiss }) => {
  const reveal = view.pendingBroadcast?.reveal ?? null;
  if (!reveal) return null;

  const revealId = `${reveal.broadcasterSeat}-${reveal.responderSeat}-${reveal.broadcasterCard.id}`;
  if (revealId === dismissedRevealId) return null;

  const entries: { seat: number; name: string; card: Card }[] = [
    { seat: reveal.broadcasterSeat, name: reveal.broadcasterName, card: reveal.broadcasterCard },
    { seat: reveal.responderSeat, name: reveal.responderName, card: reveal.responderCard },
  ];

  return (
    <section className="broadcast-reveal" aria-live="assertive">
      <button
        type="button"
        className="broadcast-reveal__close"
        onClick={onDismiss}
        aria-label="关闭"
      >
        <X size={22} />
      </button>
      <header><Radio size={17} /> 广播已揭示</header>
      <div className="broadcast-reveal__cards">
        {entries.map(({ seat, name, card }) => (
            <figure key={`${seat}-${card.id}`}>
              <span>{name}</span>
              <img src={getCardArtworkUrl(card.code)} alt={getCardDisplayName(card)} />
              <figcaption>{getCardDisplayName(card)}</figcaption>
            </figure>
        ))}
      </div>
    </section>
  );
};
