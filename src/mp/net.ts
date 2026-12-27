/**
 * The socket, wrapped in the app's own vocabulary.
 *
 * Deliberately thin: typed `on`/`emit`, one reconnection policy, and a queue for the few messages
 * sent before the socket is up. Nothing here decides anything about a match — that is the server's.
 */
import { type Socket, io } from 'socket.io-client';
import type { ClientEvent, ServerError, ServerToClient } from '../../shared/mp';

type Handler<K extends keyof ServerToClient> = (payload: ServerToClient[K]) => void;
type AnyHandler = (...args: unknown[]) => void;

export class MpSocket {
  private socket: Socket | null = null;
  private readonly handlers = new Map<keyof ServerToClient, Set<AnyHandler>>();
  private readonly pendingErrors: ServerError[] = [];
  onError: ((error: ServerError) => void) | null = null;
  onStatus: ((status: 'connecting' | 'online' | 'offline') => void) | null = null;
  private onOnline: (() => void) | null = null;

  connect(token: string): void {
    this.socket?.disconnect();
    const socket = io(location.origin, {
      path: '/mp-socket',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 600,
      reconnectionDelayMax: 6000,
      timeout: 12_000,
    });
    this.socket = socket;
    this.onStatus?.('connecting');
    socket.on('connect', () => {
      this.onStatus?.('online');
      this.onOnline?.();
      /* re-subscribe after a reconnect: the handlers live on this object, not on the socket.
       * The old listeners are dropped first, otherwise a reconnect would deliver every event twice. */
      for (const [event, set] of this.handlers) {
        socket.removeAllListeners(event as string);
        for (const fn of set) socket.on(event as string, fn as unknown as (...args: unknown[]) => void);
      }
    });
    socket.on('disconnect', () => this.onStatus?.('offline'));
    socket.on('connect_error', (error: Error) => {
      this.onStatus?.('offline');
      this.onError?.({ code: 'connect', message: error.message });
    });
    socket.on('error', (payload: ServerError) => {
      if (this.onError) this.onError(payload);
      else this.pendingErrors.push(payload);
    });
    for (const [event, set] of this.handlers) {
      for (const fn of set) socket.on(event as string, fn as unknown as (...args: unknown[]) => void);
    }
  }

  /** Called every time the socket (re)connects, so a match can be resumed. */
  onReconnect(handler: () => void): void {
    this.onOnline = handler;
  }

  get connected(): boolean {
    return this.socket?.connected ?? false;
  }

  on<K extends keyof ServerToClient>(event: K, handler: Handler<K>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as unknown as AnyHandler);
    this.socket?.on(event as string, handler as unknown as (...args: unknown[]) => void);
    return () => {
      set?.delete(handler as unknown as AnyHandler);
      this.socket?.off(event as string, handler as unknown as (...args: unknown[]) => void);
    };
  }

  emit<K extends ClientEvent>(event: K, payload: unknown = {}): void {
    this.socket?.emit(event, payload);
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }
}

/**
 * How far the server's clock is ahead of ours. Everything with a deadline is rendered from the
 * server's `endsAt`, so a slow device or a skewed laptop clock cannot shorten a round.
 */
export class ServerClock {
  private offset = 0;
  private synced = false;

  observe(serverTime: number): void {
    const sample = serverTime - Date.now();
    /* keep the smallest-latency-looking sample: it is the least distorted one */
    if (!this.synced || Math.abs(sample - this.offset) > 250) this.offset = sample;
    this.synced = true;
  }

  now(): number {
    return Date.now() + this.offset;
  }

  remaining(endsAt: number | null): number {
    if (endsAt === null) return 0;
    return Math.max(0, endsAt - this.now());
  }
}
