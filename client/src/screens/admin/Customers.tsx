import { Link } from 'react-router';
import { Badge } from '../../components/Badge';
import { ConfirmButton } from '../../components/ConfirmButton';
import { FormError } from '../../components/form';
import { api, type User } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { OutcomeMessage, Photo, UserContact } from './parts';
import { useAction } from './useAction';
import { UserFilters, UserPager, useUserList } from './userList';

interface Customer extends User {
  orderCount: number;
}

export function Customers() {
  const list = useUserList<Customer>('/admin/customers');
  const { busy, outcome, run } = useAction(() => void list.reload());

  return (
    <>
      <title>Customers · Tumana Express</title>
      <h1>Customers</h1>
      <OutcomeMessage outcome={outcome} />
      <UserFilters list={list} statuses={{ active: 'Active', suspended: 'Suspended' }} />
      <FormError message={list.error} />
      {list.data?.users.length === 0 && (
        <p className="muted">{list.filtered ? 'No customers match.' : 'No customers have signed up yet.'}</p>
      )}
      <ul className="rows">
        {list.data?.users.map((customer) => (
          <li key={customer.id} className="row">
            <Photo user={customer} />
            <div className="row-text">
              <div className="row-title">
                <strong>{customer.name}</strong>
                {customer.status === 'suspended' && <Badge tone="bad">Suspended</Badge>}
              </div>
              <UserContact user={customer} />
              <p>
                {customer.orderCount > 0 ? (
                  <Link to={`/admin/trips?customer=${customer.id}`} aria-label={`See the orders of ${customer.name}`}>
                    {customer.orderCount} {customer.orderCount === 1 ? 'order' : 'orders'}
                  </Link>
                ) : (
                  'No orders yet'
                )}{' '}
                <span className="muted">· Joined {formatDate(customer.createdAt)}</span>
              </p>
            </div>
            <div className="row-actions">
              {customer.status === 'active' ? (
                <ConfirmButton
                  label="Suspend"
                  question={`Sign ${customer.name.split(' ')[0]} out and stop new orders?`}
                  disabled={busy}
                  onConfirm={() =>
                    void run(
                      () => api.post(`/admin/customers/${customer.id}/suspend`),
                      `${customer.name} is suspended. Orders already placed carry on; cancel them in Trips if needed.`,
                    )
                  }
                />
              ) : (
                <button
                  type="button"
                  className="button small secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(() => api.post(`/admin/customers/${customer.id}/reactivate`), `${customer.name} can order again.`)
                  }
                >
                  Reactivate
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <UserPager list={list} />
    </>
  );
}
