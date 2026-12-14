import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Field, FormError } from '../../components/form';
import { Pager } from '../../components/Pager';
import { StatusBadge } from '../../components/StatusBadge';
import type { AdminOrderPage } from '../../lib/admin';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { statusLabel } from '../../lib/orders';
import { useAdminEvents } from '../../lib/useAdminEvents';
import { useLoad } from '../../lib/useLoad';
import { useSettled } from '../../lib/useSettled';

const PAGE_SIZE = 20;

export function Trips() {
  // Kept in the address, so "back" from a trip returns to the same list.
  const [params, setParams] = useSearchParams();
  const get = (name: string) => params.get(name) ?? '';
  const [search, setSearch] = useState(get('search'));
  const settledSearch = useSettled(search.trim());
  const page = Number(get('page')) || 1;

  const set = (name: string, value: string) => {
    // Read from the address itself: `params` can be one step behind when two filters change quickly.
    const next = new URLSearchParams(window.location.search);
    if (name !== 'page') next.delete('page');
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };

  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  const filters = { search: settledSearch, status: get('status'), from: get('from'), to: get('to'), customer: get('customer') };
  for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
  const filtered = Object.values(filters).some(Boolean);

  const { data, error, reload } = useLoad<AdminOrderPage>(`/admin/orders?${query}`);
  useAdminEvents({ onChange: () => void reload() });

  return (
    <>
      <title>Trips · Tumana Express</title>
      <h1>Trips</h1>
      <div className="trip-filters">
        <Field
          label="Search"
          type="search"
          placeholder="Order code, name or phone"
          value={search}
          onChange={(value) => {
            setSearch(value);
            set('search', value.trim());
          }}
        />
        <div className="field">
          <label htmlFor="trip-status">Status</label>
          <select id="trip-status" value={filters.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All</option>
            {Object.entries(statusLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Field label="From" type="date" max={filters.to} value={filters.from} onChange={(value) => set('from', value)} />
        <Field label="To" type="date" min={filters.from} value={filters.to} onChange={(value) => set('to', value)} />
      </div>
      {filters.customer && (
        <p>
          Only orders from {data?.orders.find((o) => o.customer?.id === filters.customer)?.customer?.name ?? 'one customer'}.{' '}
          <button type="button" className="link-button" onClick={() => set('customer', '')}>
            Show everyone
          </button>
        </p>
      )}
      <FormError message={error} />
      {data?.orders.length === 0 && <p className="muted">{filtered ? 'No trips match.' : 'No orders yet.'}</p>}
      {!!data?.orders.length && (
        <table className="trips">
          <thead>
            <tr>
              <th>Order</th>
              <th>Status</th>
              <th>Customer</th>
              <th>Rider</th>
              <th>Trip</th>
              <th className="number">Price</th>
            </tr>
          </thead>
          <tbody>
            {data.orders.map((order) => (
              <tr key={order.id}>
                <td>
                  <Link to={`/admin/trips/${order.id}`}>{order.code}</Link>
                  <br />
                  <span className="muted">
                    {formatDate(order.createdAt)}, {formatTime(order.createdAt)}
                  </span>
                </td>
                <td>
                  <StatusBadge status={order.status} />
                </td>
                <td data-label="Customer">{order.customer?.name ?? 'Deleted'}</td>
                <td data-label="Rider">{order.rider?.name ?? <span className="muted">None</span>}</td>
                <td className="wide">
                  {order.pickup.address} <span className="muted">to</span> {order.dropoff.address}
                </td>
                <td className="wide number">{formatMoney(order.price.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={page} total={data?.total ?? 0} pageSize={PAGE_SIZE} onPage={(next) => set('page', String(next))} />
    </>
  );
}
