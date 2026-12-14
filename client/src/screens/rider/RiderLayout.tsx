import { House, UserRound, Wallet } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { Counted } from '../../components/Counted';
import { FormError } from '../../components/form';
import { Shell } from '../../components/Shell';
import { api, ApiError } from '../../lib/api';
import type { TripUpdate } from '../../lib/events';
import { useLocationSharing, useWakeLock, type Fix } from '../../lib/location';
import { announce } from '../../lib/news';
import type { RiderHomeData } from '../../lib/rider';
import { useLoad } from '../../lib/useLoad';
import { useSocket } from '../../lib/useSocket';
import '../../styles/trips.css';
import '../../styles/rider.css';
import { JobOffer } from './JobOffer';

const menu = (jobs: number) => [
  { to: '/rider', label: <Counted name="Home" count={jobs} what="job running" />, icon: <House size={20} aria-hidden />, exact: true },
  { to: '/rider/earnings', label: 'Earnings', icon: <Wallet size={20} aria-hidden /> },
  { to: '/rider/profile', label: 'Profile', icon: <UserRound size={20} aria-hidden /> },
];

const EVERY_MS = { onJob: 3000, idle: 30_000 };

/** What the rider's pages share, through useRider. */
interface RiderArea {
  home: RiderHomeData;
  reload: () => Promise<void>;
  /** The phone's own position, while online. */
  fix: Fix | null;
}
export const useRider = () => useOutletContext<RiderArea>();

/** Job offers and location sharing live here, so they keep going on every rider page. */
export function RiderLayout() {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { data: home, error, reload } = useLoad<RiderHomeData>('/rider/home');
  const [offerProblem, setOfferProblem] = useState('');
  const online = home?.user.rider?.isOnline ?? false;

  // A problem with an offer is old news once the rider has a job or moves to another page.
  const { pathname } = useLocation();
  const jobId = home?.activeJob?.id;
  useEffect(() => setOfferProblem(''), [pathname, jobId]);

  // Ratings, deliveries and approval can change while the rider is here.
  const me = home?.user;
  useEffect(() => {
    if (me) setUser(me);
  }, [me, setUser]);

  const socket = useSocket(true, {
    onConnect: () => void reload(),
    onEvent: (event, payload) => {
      void reload(); // everything a rider is sent is about their offer or their job
      const { orderId, status } = payload as TripUpdate;
      if (event === 'trip:update' && status === 'cancelled') announce('Your job was cancelled', `/rider/jobs/${orderId}`);
    },
  });

  const { fix, problem } = useLocationSharing(online, home?.activeJob ? EVERY_MS.onJob : EVERY_MS.idle, (position) => {
    if (!socket.current?.connected) return false;
    socket.current.emit('location:update', position, (reply: { error?: { code: string } }) => {
      if (reply.error?.code === 'NOT_ONLINE') void reload();
    });
    return true;
  });
  useWakeLock(online);

  const answer = async (orderId: string, accept: boolean) => {
    setOfferProblem('');
    try {
      await api.post(`/rider/jobs/${orderId}/${accept ? 'accept' : 'decline'}`);
      await reload();
      if (accept) await navigate(`/rider/jobs/${orderId}`);
    } catch (err) {
      // Saying no to a job that is already gone is not a problem.
      const gone = err instanceof ApiError && err.code === 'OFFER_GONE';
      if (accept || !gone) setOfferProblem(err instanceof Error ? err.message : 'Something went wrong');
      await reload();
    }
  };

  return (
    <Shell home="/rider" menu={menu(home?.activeJob ? 1 : 0)}>
      <FormError message={problem} />
      {home?.offer ? (
        <JobOffer
          key={home.offer.orderId}
          offer={home.offer}
          problem={offerProblem}
          onAnswer={(accept) => answer(home.offer!.orderId, accept)}
          onExpired={() => void reload()}
        />
      ) : (
        <FormError message={offerProblem} />
      )}
      {home ? (
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Outlet context={{ home, reload, fix } satisfies RiderArea} />
        </Suspense>
      ) : error ? (
        <FormError message={error} />
      ) : (
        <p role="status" className="muted">
          Loading…
        </p>
      )}
    </Shell>
  );
}
