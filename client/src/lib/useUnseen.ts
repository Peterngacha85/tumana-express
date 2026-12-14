import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

/** Counts things that changed since the person last opened the pages under `path`. */
export function useUnseen(path: string) {
  const here = useLocation().pathname.startsWith(path);
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => setIds([]), [here]);
  return {
    count: here ? 0 : ids.length,
    add: (id: string) => setIds((all) => (all.includes(id) ? all : [...all, id])),
  };
}
