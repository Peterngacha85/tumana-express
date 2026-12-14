import { X } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { dismiss, useNews, type NewsItem } from '../lib/news';

const SHOW_MS = 10_000;

/** Short messages on top of every page. */
export function News() {
  const items = useNews();
  return (
    <ul className="news" role="status" aria-label="News">
      {items.map((item) => (
        <Message key={item.id} item={item} />
      ))}
    </ul>
  );
}

function Message({ item: { id, text, to } }: { item: NewsItem }) {
  useEffect(() => {
    // Waits until the tab is looked at, so nobody misses it.
    let timer = 0;
    const start = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => dismiss(id), SHOW_MS);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', start);
    };
  }, [id]);

  return (
    <li>
      <Link to={to} onClick={() => dismiss(id)}>
        {text}
      </Link>
      <button type="button" aria-label="Close this message" onClick={() => dismiss(id)}>
        <X size={20} aria-hidden />
      </button>
    </li>
  );
}
