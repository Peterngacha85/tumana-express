import { UserRound } from 'lucide-react';
import type { User } from '../../lib/api';
import type { Outcome } from './useAction';

/** The photo opens full size, so an admin can really check the face. */
export function Photo({ user }: { user: User }) {
  if (!user.photoUrl) {
    return (
      <div className="avatar" role="img" aria-label="No photo">
        <UserRound aria-hidden />
      </div>
    );
  }
  return (
    <a href={user.photoUrl} target="_blank" rel="noreferrer" aria-label={`Open the photo of ${user.name}`}>
      <img className="avatar" src={user.photoUrl} alt="" referrerPolicy="no-referrer" />
    </a>
  );
}

export function UserContact({ user }: { user: User }) {
  return (
    <p className="muted">
      {user.phone ? <a href={`tel:${user.phone}`}>{user.phone}</a> : 'No phone yet'} · {user.email}
    </p>
  );
}

export function OutcomeMessage({ outcome }: { outcome: Outcome | null }) {
  return (
    <div role="status">
      {outcome && <p className={outcome.ok ? 'notice good' : 'notice'}>{outcome.message}</p>}
    </div>
  );
}
