import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Shared page layout for everything around signing in. */
export function Frame({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="frame">
      <title>{`${title} · Tumana Express`}</title>
      <div className="frame-brand">
        <Link to="/" className="wordmark">
          <img src="/favicon.svg" alt="" />
          Tumana Express
        </Link>
        <div className="frame-pitch">
          <RouteLine />
          <p>From pickup to <span className="nowrap">drop-off</span>, and you can watch it all the way.</p>
        </div>
      </div>
      <main className="frame-main">
        <div className="card">
          <header>
            <h1>{title}</h1>
            {intro && <p className="muted">{intro}</p>}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}

function RouteLine() {
  return (
    <svg viewBox="0 0 320 120" fill="none" aria-hidden="true">
      <path
        d="M20 98h120a26 26 0 0 0 26-26v-4a26 26 0 0 1 26-26h74"
        stroke="var(--surface)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 11"
      />
      <circle cx="20" cy="98" r="9" fill="var(--surface)" />
      <path d="M290 4a22 22 0 0 1 22 22c0 15-22 34-22 34s-22-19-22-34a22 22 0 0 1 22-22z" fill="var(--crimson)" />
      <circle cx="290" cy="26" r="8" fill="var(--surface)" />
    </svg>
  );
}
