import { useState } from 'react';
import { BarChart } from '../../components/BarChart';
import { Choices, Field, FormError } from '../../components/form';
import { formatMoney } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';

interface Totals {
  deliveries: number;
  revenue: number;
}

interface ReportData {
  from: string;
  to: string;
  /** Only days with deliveries. */
  days: ({ date: string } & Totals)[];
  topRiders: ({ id: string; name: string | null } & Totals)[];
}

/** Beyond this, a bar per day is too thin to read. */
const MAX_DAILY_BARS = 92;

// Days are plain dates like 2026-12-14, so they are handled in UTC to stay the same day everywhere.
const DAY_MS = 86_400_000;
const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());
const lastDays = (count: number) => ({ from: addDays(today(), 1 - count), to: today() });
const show = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-KE', { timeZone: 'UTC', ...options });
  return (day: string) => format.format(new Date(day));
};
const dayShort = show({ day: 'numeric', month: 'short' });
const dayFull = show({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const monthShort = show({ month: 'short', year: '2-digit' });
const monthFull = show({ month: 'long', year: 'numeric' });

export function Reports() {
  const [range, setRange] = useState(() => lastDays(30));
  const complete = range.from && range.to;
  const { data, error } = useLoad<ReportData>(`/admin/reports?from=${range.from}&to=${range.to}`);
  const preset = ['7', '30', '90'].find((n) => {
    const p = lastDays(Number(n));
    return p.from === range.from && p.to === range.to;
  });

  return (
    <>
      <title>Reports · Tumana Express</title>
      <h1>Reports</h1>
      <div className="report-filters">
        <Choices
          name="period"
          legend="Period"
          options={[
            { value: '7', label: 'Last 7 days' },
            { value: '30', label: 'Last 30 days' },
            { value: '90', label: 'Last 90 days' },
          ]}
          value={preset ?? ''}
          onChange={(n) => setRange(lastDays(Number(n)))}
        />
        <div className="report-dates">
          <Field label="From" type="date" max={range.to} value={range.from} onChange={(from) => setRange({ ...range, from })} />
          <Field label="To" type="date" min={range.from} max={today()} value={range.to} onChange={(to) => setRange({ ...range, to })} />
        </div>
      </div>
      <FormError message={complete ? error : 'Choose both days.'} />
      {data && <Report data={data} stale={data.from !== range.from || data.to !== range.to} />}
    </>
  );
}

function Report({ data, stale }: { data: ReportData; stale: boolean }) {
  const deliveries = data.days.reduce((sum, d) => sum + d.deliveries, 0);
  const revenue = data.days.reduce((sum, d) => sum + d.revenue, 0);
  const { periods, unit } = fillPeriods(data);
  const monthly = unit === 'month';

  return (
    <div className={stale ? 'report stale' : 'report'} aria-busy={stale}>
      <p className="muted">
        {dayFull(data.from)} to {dayFull(data.to)}
      </p>
      {deliveries === 0 ? (
        <p>No deliveries were finished in this period.</p>
      ) : (
        <>
          <dl className="totals">
            <div>
              <dt>Deliveries</dt>
              <dd>{deliveries.toLocaleString('en-KE')}</dd>
            </div>
            <div>
              <dt>Delivery money</dt>
              <dd>{formatMoney(revenue)}</dd>
            </div>
            <div>
              <dt>Average price</dt>
              <dd>{formatMoney(Math.round(revenue / deliveries))}</dd>
            </div>
          </dl>
          <p className="hint">Delivery money is the price of all finished deliveries. Riders keep all of it.</p>

          <div className="report-charts">
            <BarChart
              title={`Deliveries per ${unit}`}
              bars={periods.map((p) => ({ ...labels(p.date, monthly), value: p.deliveries }))}
              format={(n) => `${n.toLocaleString('en-KE')} ${n === 1 ? 'delivery' : 'deliveries'}`}
            />
            <BarChart
              title={`Delivery money per ${unit} (KES)`}
              bars={periods.map((p) => ({ ...labels(p.date, monthly), value: p.revenue }))}
              format={formatMoney}
            />
          </div>

          <section className="panel stack" aria-labelledby="top-title">
            <h2 id="top-title">Top riders</h2>
            <TotalsTable first="Rider" rows={data.topRiders.map((r) => ({ key: r.id, label: r.name ?? 'Deleted rider', ...r }))} />
          </section>

          <details className="panel">
            <summary>All numbers per {unit}</summary>
            <TotalsTable
              first={monthly ? 'Month' : 'Day'}
              rows={periods.map((p) => ({ key: p.date, label: labels(p.date, monthly).full, ...p })).reverse()}
            />
          </details>
        </>
      )}
    </div>
  );
}

const labels = (date: string, monthly: boolean) =>
  monthly ? { short: monthShort(date), full: monthFull(date) } : { short: dayShort(date), full: dayFull(date) };

/** Every day of the range, or every month when the range is long, including the empty ones. */
function fillPeriods({ from, to, days }: ReportData) {
  const count = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  const monthly = count > MAX_DAILY_BARS;
  const keyOf = (day: string) => (monthly ? `${day.slice(0, 7)}-01` : day);
  const periods = new Map<string, { date: string } & Totals>();
  for (let i = 0; i < count; i++) {
    const date = keyOf(addDays(from, i));
    if (!periods.has(date)) periods.set(date, { date, deliveries: 0, revenue: 0 });
  }
  for (const day of days) {
    const period = periods.get(keyOf(day.date))!;
    period.deliveries += day.deliveries;
    period.revenue += day.revenue;
  }
  return { periods: [...periods.values()], unit: monthly ? 'month' : 'day' };
}

function TotalsTable({ first, rows }: { first: string; rows: ({ key: string; label: string } & Totals)[] }) {
  return (
    <table className="plain-table">
      <thead>
        <tr>
          <th>{first}</th>
          <th className="number">Deliveries</th>
          <th className="number">Money</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td>{row.label}</td>
            <td className="number">{row.deliveries.toLocaleString('en-KE')}</td>
            <td className="number">{formatMoney(row.revenue)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
