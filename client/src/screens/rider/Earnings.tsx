import { useState } from 'react';
import { Link } from 'react-router';
import { FormError } from '../../components/form';
import { Pager } from '../../components/Pager';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import type { EarningsPage } from '../../lib/rider';
import { useLoad } from '../../lib/useLoad';

const PAGE_SIZE = 20;

export function Earnings() {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad<EarningsPage>(`/rider/earnings?page=${page}&limit=${PAGE_SIZE}`);
  return (
    <>
      <title>Earnings · Tumana Express</title>
      <h1>Earnings</h1>
      <FormError message={error} />
      {data && (
        <dl className="today">
          <div>
            <dt>Earned in total</dt>
            <dd>{formatMoney(data.totalAmount)}</dd>
          </div>
          <div>
            <dt>Deliveries</dt>
            <dd>{data.total}</dd>
          </div>
        </dl>
      )}
      {data?.total === 0 && <p className="muted">Your finished deliveries show up here.</p>}
      <ul className="rows">
        {data?.deliveries.map((d) => (
          <li key={d.id}>
            <Link to={`/rider/jobs/${d.id}`} className="trip-row">
              <span className="trip-end">
                <span className="muted">
                  {formatDate(d.deliveredAt)}, {formatTime(d.deliveredAt)}
                </span>
                <strong>{formatMoney(d.amount)}</strong>
              </span>
              <span className="trip-places">
                {d.pickup} <span className="muted">to</span> {d.dropoff}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Pager page={page} total={data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} />
    </>
  );
}
