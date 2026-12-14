import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth, useUser } from '../auth/AuthContext';
import { Frame } from '../components/Frame';
import { Popup } from '../components/Popup';
import { PushCard } from '../components/PushCard';
import { ProfilePhoto } from '../components/ProfilePhoto';
import { SignOutButton } from '../components/SignOutButton';
import { vehicleLabel } from '../components/VehicleChoice';
import { api, type User } from '../lib/api';
import { announce } from '../lib/news';
import { useSocket } from '../lib/useSocket';

const CHECK_EVERY_MS = 20_000;

/** A rider waits here until an admin decides. It moves on by itself once they are approved. */
export function Waiting() {
  const user = useUser();
  const { setUser } = useAuth();

  const [told, setTold] = useState(false);
  const { status } = user;
  const reason = user.rider?.rejectionReason;
  const load = useCallback(async () => {
    const { user: now } = await api.get<{ user: User }>('/me');
    if (now.status === 'active') announce('Your rider account is open. Go online to get jobs.', '/rider');
    else if (now.status === status && now.rider?.rejectionReason && now.rider.rejectionReason !== reason) {
      announce('Tumana wants you to fix something', '/waiting');
    }
    setUser(now);
  }, [status, reason, setUser]);
  // A failed check is no problem: the next one is seconds away.
  useSocket(true, { onConnect: () => {}, onEvent: () => void load().catch(() => {}) });

  useEffect(() => {
    const check = () => void (document.hidden || load().catch(() => {}));
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [load]);

  if (user.status === 'suspended') {
    return (
      <Frame title="Your account is paused" intro="You cannot take deliveries right now. Please call us to sort it out.">
        <div className="actions">
          <SignOutButton />
        </div>
      </Frame>
    );
  }

  return (
    <Frame
      title={reason ? 'We need you to fix something' : 'Waiting for approval'}
      intro={
        reason
          ? 'Update your photo or details below and we will look again.'
          : 'We are checking your details. Your rider account opens here as soon as you are approved.'
      }
    >
      {!reason && !told && (
        <Popup title="Your request was sent" button="OK, I will wait" onClose={() => setTold(true)}>
          <p>Tumana is checking your details. An admin has to approve you before you can get jobs.</p>
          <p>
            <strong>You do not need to sign in again or sign up twice.</strong> This page opens your account by itself
            once you are approved. If you close it, come back later to check.
          </p>
        </Popup>
      )}
      <div className="stack">
        {reason && (
          <div className="notice">
            <strong>Message from Tumana</strong>
            <p>{reason}</p>
          </div>
        )}
        <ProfilePhoto />
        <PushCard invite />
        <dl className="details">
          <dt>Name</dt>
          <dd>{user.name}</dd>
          <dt>Phone</dt>
          <dd>{user.phone}</dd>
          <dt>Vehicle</dt>
          <dd>{vehicleLabel(user.rider?.vehicleType)}</dd>
        </dl>
        <div className="actions">
          <Link to="/complete-profile" className="link-button">
            Change details
          </Link>
          <SignOutButton />
        </div>
      </div>
    </Frame>
  );
}
