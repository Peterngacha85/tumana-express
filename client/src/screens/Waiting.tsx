import { useEffect } from 'react';
import { Link } from 'react-router';
import { useAuth, useUser } from '../auth/AuthContext';
import { Frame } from '../components/Frame';
import { ProfilePhoto } from '../components/ProfilePhoto';
import { SignOutButton } from '../components/SignOutButton';
import { vehicleLabel } from '../components/VehicleChoice';
import { api, type User } from '../lib/api';

const CHECK_EVERY_MS = 20_000;

/** A rider waits here until an admin decides. It moves on by itself once they are approved. */
export function Waiting() {
  const user = useUser();
  const { setUser } = useAuth();

  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      // A failed check is no problem: the next one is seconds away.
      api.get<{ user: User }>('/me').then((r) => setUser(r.user), () => {});
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [setUser]);

  if (user.status === 'suspended') {
    return (
      <Frame title="Your account is paused" intro="You cannot take deliveries right now. Please call us to sort it out.">
        <div className="actions">
          <SignOutButton />
        </div>
      </Frame>
    );
  }

  const reason = user.rider?.rejectionReason;
  return (
    <Frame
      title={reason ? 'We need you to fix something' : 'Waiting for approval'}
      intro={
        reason
          ? 'Update your photo or details below and we will look again.'
          : 'We are checking your details. Your rider account opens here as soon as you are approved.'
      }
    >
      <div className="stack">
        {reason && (
          <div className="notice">
            <strong>Message from Tumana</strong>
            <p>{reason}</p>
          </div>
        )}
        <ProfilePhoto />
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
