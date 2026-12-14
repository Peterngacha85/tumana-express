import { useEffect, useRef } from 'react';
import { useSocket } from './useSocket';

/** Where a rider is right now, as sent to admins. */
export interface RiderSeen {
  riderId: string;
  orderId: string | null;
  lat: number;
  lng: number;
  at: string;
}

interface Handlers {
  /** An order changed, or the connection came back and anything may have changed. */
  onChange: () => void;
  onRider?: (seen: RiderSeen) => void;
}

const SETTLE_MS = 500;

/** Live news for an admin page. Several changes at once become one `onChange`. */
export function useAdminEvents({ onChange, onRider }: Handlers) {
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const changed = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(onChange, SETTLE_MS);
  };
  useSocket(true, {
    onConnect: changed,
    onEvent: (event, payload) => {
      if (event === 'rider:location') onRider?.(payload as RiderSeen);
      else if (event === 'trip:update') changed();
    },
  });
}
