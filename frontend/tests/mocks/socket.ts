// Only the isolated UI entry imports this transport. Production uses native WebSocket.
// Keep fixture pages from opening a connection to the developer's API proxy target.
class FixtureSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  constructor() {
    queueMicrotask(() => {
      if (this.readyState !== 0) return;
      this.readyState = 1;
      this.onopen?.(new Event("open"));
      this.onmessage?.(
        new MessageEvent("message", {
          data: JSON.stringify({ type: "READY" }),
        }),
      );
    });
  }
  send(value: string) {
    if (value === "ping" && this.readyState === 1)
      this.onmessage?.(
        new MessageEvent("message", { data: JSON.stringify({ type: "PONG" }) }),
      );
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    queueMicrotask(() =>
      this.onclose?.(new CloseEvent("close", { code: 1000 })),
    );
  }
}
const nativeSocket = window.WebSocket;
Object.defineProperty(window, "WebSocket", {
  value: new Proxy(nativeSocket, {
    construct(target, args) {
      if (
        new URL(String(args[0]), window.location.href).pathname ===
        "/api/v1/games/gomoku/socket"
      )
        return new FixtureSocket();
      return Reflect.construct(target, args);
    },
  }),
  configurable: true,
});
