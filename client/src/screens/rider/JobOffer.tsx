import { useEffect, useRef, useState } from 'react';
import { FormError } from '../../components/form';
import { formatKm, formatMoney } from '../../lib/format';
import { packageLabel } from '../../lib/orders';
import type { Offer } from '../../lib/rider';
import { ring } from '../../lib/alerts';

interface Props {
  offer: Offer;
  problem: string;
  onAnswer: (accept: boolean) => Promise<void>;
  onExpired: () => void;
}

const RING_EVERY_MS = 5000;

/** Covers the page until the rider answers or the time runs out. The server then asks the next rider. */
export function JobOffer({ offer, problem, onAnswer, onExpired }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(offer.secondsLeft));
  const [busy, setBusy] = useState(false);
  const expired = useRef(onExpired);
  useEffect(() => {
    expired.current = onExpired;
  });

  useEffect(() => {
    dialog.current!.showModal();
    ring();
    const timer = setInterval(ring, RING_EVERY_MS);
    const title = document.title;
    document.title = 'New job! · Tumana Express';
    return () => {
      clearInterval(timer);
      document.title = title;
    };
  }, []);

  useEffect(() => {
    const deadline = performance.now() + offer.secondsLeft * 1000;
    const timer = setInterval(() => {
      const left = (deadline - performance.now()) / 1000;
      setSecondsLeft(Math.max(0, Math.ceil(left)));
      if (left > 0) return;
      clearInterval(timer);
      expired.current();
    }, 250);
    return () => clearInterval(timer);
  }, [offer]);

  const answer = async (accept: boolean) => {
    setBusy(true);
    await onAnswer(accept);
    setBusy(false);
  };

  return (
    <dialog ref={dialog} className="offer" aria-labelledby="offer-title" onCancel={(e) => e.preventDefault()}>
      <div className="offer-top">
        <h2 id="offer-title" tabIndex={-1} autoFocus>
          New job
        </h2>
        <span className="countdown" role="timer" aria-label={`${secondsLeft} seconds left to answer`}>
          {secondsLeft}
        </span>
      </div>
      <p>
        <strong className="price">{formatMoney(offer.price)}</strong>
        <span className="muted">
          {formatKm(offer.distanceKm)} · {packageLabel[offer.packageSize]} package ·{' '}
          {offer.payment_method === 'cash_on_delivery' ? 'Cash' : 'Already paid'}
        </span>
      </p>
      <dl className="stops">
        <dt>Pickup</dt>
        <dd>{offer.pickup.address}</dd>
        <dt>Drop-off</dt>
        <dd>{offer.dropoff.address}</dd>
        {offer.notes && (
          <>
            <dt>Note</dt>
            <dd>{offer.notes}</dd>
          </>
        )}
      </dl>
      <FormError message={problem} />
      <div className="offer-actions">
        <button type="button" className="button secondary" disabled={busy} onClick={() => void answer(false)}>
          Decline
        </button>
        <button type="button" className="button primary" disabled={busy} onClick={() => void answer(true)}>
          Accept
        </button>
      </div>
    </dialog>
  );
}
