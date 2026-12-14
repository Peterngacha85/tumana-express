import { useState } from 'react';

export interface Outcome {
  ok: boolean;
  message: string;
}

/** Runs one admin action at a time, then reports the outcome and refreshes the lists. */
export function useAction(afterwards: () => void) {
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function run(work: () => Promise<unknown>, done: string): Promise<boolean> {
    setBusy(true);
    setOutcome(null);
    try {
      await work();
      setOutcome({ ok: true, message: done });
      return true;
    } catch (err) {
      setOutcome({ ok: false, message: err instanceof Error ? err.message : 'Something went wrong' });
      return false;
    } finally {
      setBusy(false);
      afterwards(); // also after a failure: it usually means another admin got there first
    }
  }
  return { busy, outcome, run };
}
