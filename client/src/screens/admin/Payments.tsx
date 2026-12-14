import { useState } from 'react';
import { Link, useOutletContext } from 'react-router';
import { ConfirmButton } from '../../components/ConfirmButton';
import { FormError } from '../../components/form';
import { Pager } from '../../components/Pager';
import type { AdminOrder, AdminOrderPage, RiderCash } from '../../lib/admin';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';
import type { AdminContext } from './AdminLayout';
import { OutcomeMessage } from './parts';
import { useAction } from './useAction';

const PAGE_SIZE = 20;

export function Payments() {
  const { unpaid } = useOutletContext<AdminContext>();
  const refunds = useLoad<AdminOrderPage>('/admin/payments?view=refund_due&limit=100');
  const cash = useLoad<{ riders: RiderCash[] }>('/admin/cash');
  const [page, setPage] = useState(1);
  const received = useLoad<AdminOrderPage>(`/admin/payments?view=cash_handed_over&page=${page}&limit=${PAGE_SIZE}`);
  const { busy, outcome, run } = useAction(() => {
    for (const list of [unpaid, refunds, cash, received]) void list.reload();
  });

  return (
    <>
      <title>Payments · Tumana Express</title>
      <h1>Payments</h1>
      <OutcomeMessage outcome={outcome} />

      <section aria-labelledby="unpaid-title">
        <h2 id="unpaid-title">Waiting for payment</h2>
        <p className="muted">Long-distance orders. We look for a rider as soon as you mark one as paid.</p>
        <FormError message={unpaid.error} />
        {unpaid.data?.orders.length === 0 && <p className="muted">No order is waiting.</p>}
        <ul className="rows">
          {unpaid.data?.orders.map((order) => (
            <OrderRow key={order.id} order={order}>
              <ConfirmButton
                label="Mark as paid"
                question={`Did ${order.customer?.name ?? 'the customer'} pay ${formatMoney(order.price.total)}?`}
                disabled={busy}
                onConfirm={() =>
                  void run(
                    () => api.post(`/admin/orders/${order.id}/mark-paid`),
                    `${order.code} is paid. We are looking for a rider now.`,
                  )
                }
              />
            </OrderRow>
          ))}
        </ul>
      </section>

      <FormError message={refunds.error} />
      {!!refunds.data?.orders.length && (
        <section aria-labelledby="refunds-title">
          <h2 id="refunds-title">Money to give back</h2>
          <p className="muted">These were paid and then cancelled.</p>
          <ul className="rows">
            {refunds.data.orders.map((order) => (
              <OrderRow key={order.id} order={order}>
                <ConfirmButton
                  label="Mark as refunded"
                  question={`Did you send back ${formatMoney(order.price.total)}?`}
                  disabled={busy}
                  onConfirm={() =>
                    void run(() => api.post(`/admin/orders/${order.id}/mark-refunded`), `${order.code} is refunded.`)
                  }
                />
              </OrderRow>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="cash-title">
        <h2 id="cash-title">Cash with riders</h2>
        <FormError message={cash.error} />
        {cash.data?.riders.length === 0 && <p className="muted">No rider is holding cash.</p>}
        <ul className="rows">
          {cash.data?.riders.map((rider) => (
            <CashRow
              key={rider.id}
              rider={rider}
              busy={busy}
              onReceived={(deliveries, amount) =>
                void run(
                  () => api.post('/admin/cash/handed-over', { orderIds: deliveries.map((d) => d.id) }),
                  `${formatMoney(amount)} received from ${rider.name}.`,
                )
              }
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="received-title">
        <h2 id="received-title">Cash received</h2>
        <FormError message={received.error} />
        {received.data?.total === 0 && <p className="muted">Cash you mark as received shows up here.</p>}
        <ul className="rows">
          {received.data?.orders.map((order) => (
            <li key={order.id} className="row">
              <div className="row-text">
                <div className="row-title">
                  <strong>{formatMoney(order.cash!.amount)}</strong> from {order.rider?.name ?? 'a deleted rider'}
                </div>
                <p className="muted">
                  {order.code} · Received {formatDate(order.cash!.handedOverAt!)}, {formatTime(order.cash!.handedOverAt!)}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <Pager page={page} total={received.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} />
      </section>

      <p className="muted">
        Customers see your phone number when they have to pay first. Change it in <Link to="/admin/settings">Settings</Link>.
      </p>
    </>
  );
}

function OrderRow({ order, children }: { order: AdminOrder; children: React.ReactNode }) {
  const { customer } = order;
  return (
    <li className="row">
      <div className="row-text">
        <div className="row-title">
          <strong>{formatMoney(order.price.total)}</strong> from {customer?.name ?? 'a deleted customer'}
        </div>
        <p className="muted">
          {customer?.phone && (
            <>
              <a href={`tel:${customer.phone}`}>{customer.phone}</a> ·{' '}
            </>
          )}
          {order.code} · {formatDate(order.createdAt)}, {formatTime(order.createdAt)}
        </p>
        <p>
          {order.pickup.address} <span className="muted">to</span> {order.dropoff.address}
        </p>
      </div>
      <div className="row-actions">{children}</div>
    </li>
  );
}

interface CashRowProps {
  rider: RiderCash;
  busy: boolean;
  onReceived: (deliveries: RiderCash['deliveries'], amount: number) => void;
}

function CashRow({ rider, busy, onReceived }: CashRowProps) {
  const count = rider.deliveries.length;
  const wrong = rider.deliveries.filter((d) => d.amount !== d.price).length;
  return (
    <li className="row">
      <div className="row-text">
        <div className="row-title">
          <strong>{formatMoney(rider.total)}</strong> with {rider.name}
        </div>
        {rider.phone && (
          <p>
            <a href={`tel:${rider.phone}`}>{rider.phone}</a>
          </p>
        )}
        {wrong > 0 && (
          <p className="error">
            {wrong === 1 ? '1 delivery where the cash is' : `${wrong} deliveries where the cash is`} not the price.
          </p>
        )}
      </div>
      <div className="row-actions">
        <ConfirmButton
          label={count === 1 ? 'Mark as received' : 'Mark all as received'}
          question={`Did ${rider.name.split(' ')[0]} give you ${formatMoney(rider.total)}?`}
          disabled={busy}
          onConfirm={() => onReceived(rider.deliveries, rider.total)}
        />
      </div>
      <details className="row-more">
        <summary>{count === 1 ? '1 delivery' : `${count} deliveries`}</summary>
        <ul>
          {rider.deliveries.map((d) => (
            <li key={d.id}>
              <span>
                <strong>{formatMoney(d.amount)}</strong>
                {d.amount !== d.price && <span className="error"> Price was {formatMoney(d.price)}</span>}
                <br />
                <span className="muted">
                  {d.code} · {formatDate(d.deliveredAt)}, {formatTime(d.deliveredAt)}
                </span>
              </span>
              {count > 1 && (
                <button
                  type="button"
                  className="button small secondary"
                  disabled={busy}
                  aria-label={`Received only ${d.code}`}
                  onClick={() => onReceived([d], d.amount)}
                >
                  Received
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
