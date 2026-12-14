import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL, getAccessToken, isSessionOver, refresh } from './api';

interface Handlers {
  /** Runs on the first connection and on every later one. */
  onConnect: (socket: Socket) => void;
  /** Runs for every event the server sends. */
  onEvent: (event: string, payload: unknown) => void;
}

/** A live connection while `active`. Reconnects by itself, also after the access token has expired. */
export function useSocket(active: boolean, handlers: Handlers) {
  const current = useRef(handlers);
  useEffect(() => {
    current.current = handlers;
  });
  const connection = useRef<Socket | null>(null);

  useEffect(() => {
    if (!active) return;
    const socket = io(API_URL, { transports: ['websocket'], auth: (send) => send({ token: getAccessToken() }) });
    connection.current = socket;
    let retry = 0;
    let closed = false;
    const reconnectLater = () => {
      clearTimeout(retry);
      if (!closed) retry = window.setTimeout(() => socket.connect(), 2000);
    };

    socket.on('connect', () => current.current.onConnect(socket));
    socket.onAny((event: string, payload: unknown) => current.current.onEvent(event, payload));

    // Socket.io retries lost connections itself, but not ones the server refused or ended.
    socket.on('connect_error', () => {
      if (socket.active) return;
      refresh().then(reconnectLater, (err) => {
        if (!isSessionOver(err)) reconnectLater();
      });
    });
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') reconnectLater();
    });
    return () => {
      closed = true;
      clearTimeout(retry);
      socket.disconnect();
      connection.current = null;
    };
  }, [active]);

  return connection;
}
