import { useState } from 'react';
import { Link } from 'react-router';
import { FormError } from '../../components/form';
import { Pager } from '../../components/Pager';
import type { OrderPage } from '../../lib/orders';
import { useLoad } from '../../lib/useLoad';
import { TripList } from './TripList';

const PAGE_SIZE = 20;

export function Trips() {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad<OrderPage>(`/orders?page=${page}&limit=${PAGE_SIZE}`);
  return (
    <>
      <title>Trips · Tumana Express</title>
      <h1>Your trips</h1>
      <FormError message={error} />
      {data?.total === 0 && (
        <p className="muted">
          No trips yet. <Link to="/order">Order your first delivery</Link>
        </p>
      )}
      {data && <TripList orders={data.orders} />}
      <Pager page={page} total={data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} />
    </>
  );
}
