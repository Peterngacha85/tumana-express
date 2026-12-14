import { PackagePlus } from 'lucide-react';
import { Link } from 'react-router';
import { useUser } from '../../auth/AuthContext';
import { FormError } from '../../components/form';
import { PushCard } from '../../components/PushCard';
import { isFinished, type OrderPage } from '../../lib/orders';
import { useLoad } from '../../lib/useLoad';
import { TripList } from './TripList';

export function CustomerHome() {
  const user = useUser();
  const { data, error } = useLoad<OrderPage>('/orders?limit=10');
  const running = data?.orders.filter((o) => !isFinished(o.status)) ?? [];
  const recent = data?.orders.filter((o) => isFinished(o.status)).slice(0, 5) ?? [];

  return (
    <>
      <title>Home · Tumana Express</title>
      <h1>Hello, {user.name.split(' ')[0]}</h1>
      <Link to="/order" className="button primary big">
        <PackagePlus aria-hidden />
        Order a delivery
      </Link>
      <FormError message={error} />
      <PushCard invite />
      {running.length > 0 && (
        <section aria-labelledby="running-title">
          <h2 id="running-title">Happening now</h2>
          <TripList orders={running} />
        </section>
      )}
      {data && (
        <section aria-labelledby="recent-title">
          <h2 id="recent-title">Recent trips</h2>
          {recent.length > 0 ? (
            <>
              <TripList orders={recent} />
              <p>
                <Link to="/trips">See all trips</Link>
              </p>
            </>
          ) : (
            <p className="muted">Your finished deliveries show up here.</p>
          )}
        </section>
      )}
    </>
  );
}
