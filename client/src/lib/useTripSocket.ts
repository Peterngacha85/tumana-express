import { useSocket } from './useSocket';

export interface RiderPosition {
  lat: number;
  lng: number;
  heading?: number;
  remainingKm: number;
  etaSeconds: number;
}

interface Handlers {
  onChange: () => void;
  onPosition: (position: RiderPosition) => void;
}

/** The customer follows one running order live. */
export function useTripSocket(orderId: string, active: boolean, { onChange, onPosition }: Handlers) {
  useSocket(active, {
    onConnect: (socket) => {
      socket.emit('trip:join', { orderId });
      onChange(); // something may have happened while we were not connected
    },
    onEvent: (event, payload) => {
      if ((payload as { orderId?: string }).orderId !== orderId) return;
      if (event === 'trip:location') onPosition(payload as RiderPosition);
      else if (event === 'trip:update' || event === 'trip:route') onChange();
    },
  });
}
