import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import '../styles/chart.css';

export interface Bar {
  /** Under the axis. */
  short: string;
  /** In the tooltip. */
  full: string;
  value: number;
}

interface Props {
  title: string;
  bars: Bar[];
  format: (value: number) => string;
}

const LABELS = 4;

/** One measure over time. The same numbers must also be on the page as a table. */
export function BarChart({ title, bars, format }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = niceTicks(Math.max(...bars.map((b) => b.value)));
  const top = ticks.at(-1)!;
  const shown = active === null ? undefined : bars[active];
  const labelled = pickLabels(bars.length);

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = Math.floor(((e.clientX - box.left) / box.width) * bars.length);
    setActive(Math.min(bars.length - 1, Math.max(0, index)));
  };
  const step = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive(Math.min(bars.length - 1, Math.max(0, (active ?? (move > 0 ? -1 : bars.length)) + move)));
  };
  /** Middle of a bar, as a percentage of the width. */
  const middle = (i: number) => ((i + 0.5) / bars.length) * 100;

  return (
    <figure className="panel chart">
      <figcaption>{title}</figcaption>
      <div className="chart-body">
        <div className="chart-ticks" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }}>
              {compact(tick)}
            </span>
          ))}
        </div>
        <div
          className="chart-plot"
          role="group"
          aria-label={`${title}. Use the left and right arrow keys to read each bar.`}
          tabIndex={0}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setActive(null)}
          onKeyDown={step}
          onBlur={() => setActive(null)}
        >
          {ticks.map((tick) => (
            <i key={tick} className="chart-grid" style={{ bottom: `${(tick / top) * 100}%` }} />
          ))}
          <div className="chart-bars" aria-hidden>
            {bars.map((bar, i) => (
              <span key={i} className={i === active ? 'active' : ''}>
                <b style={{ height: `${(bar.value / top) * 100}%` }} />
              </span>
            ))}
          </div>
          <div role="status">
            {shown && active !== null && (
              // Slides from left-aligned to right-aligned across the chart, so it never sticks out.
              <p className="chart-tip" style={{ left: `${middle(active)}%`, transform: `translateX(-${middle(active)}%)` }}>
                <strong>{format(shown.value)}</strong>
                <span>{shown.full}</span>
              </p>
            )}
          </div>
        </div>
        <div className="chart-labels" aria-hidden>
          {labelled.map((i) => (
            <span key={i} style={{ left: `${middle(i)}%`, transform: `translateX(-${bars.length === 1 ? 50 : middle(i)}%)` }}>
              {bars[i]!.short}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** First, last and a few in between, evenly spread. */
const pickLabels = (count: number): number[] => {
  const wanted = Math.min(LABELS, count);
  return Array.from({ length: wanted }, (_, i) => (wanted === 1 ? 0 : Math.round((i * (count - 1)) / (wanted - 1))));
};

/** Whole, round steps from zero to just above the highest value. */
function niceTicks(max: number): number[] {
  const rough = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough && Number.isInteger(n))!;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

const compactFormat = new Intl.NumberFormat('en-KE', { notation: 'compact', maximumFractionDigits: 1 });
const compact = (value: number) => (value < 10_000 ? value.toLocaleString('en-KE') : compactFormat.format(value));
