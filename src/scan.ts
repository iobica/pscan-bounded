import net from "node:net";

export type ScanEvent =
  | { kind: "open"; port: number; rttMs: number }
  | { kind: "closed"; port: number; reason: string }
  | { kind: "error"; port: number; message: string };

export type EventSink = (event: ScanEvent) => void;

function reasonFor(error: NodeJS.ErrnoException): string {
  switch (error.code) {
    case "ECONNREFUSED":
      return "refused";
    case "EHOSTUNREACH":
      return "host-unreachable";
    case "ENETUNREACH":
      return "network-unreachable";
    default:
      return "connect-failed";
  }
}

export function probePort(host: string, port: number, timeoutMs: number): Promise<ScanEvent> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = new net.Socket();
    let settled = false;

    const finish = (event: ScanEvent): void => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      resolve(event);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => {
      finish({ kind: "open", port, rttMs: Date.now() - started });
    });
    socket.once("timeout", () => {
      finish({ kind: "closed", port, reason: "timeout" });
    });
    socket.once("error", (error: NodeJS.ErrnoException) => {
      const reason = reasonFor(error);
      if (reason === "refused") {
        finish({ kind: "closed", port, reason });
        return;
      }
      finish({ kind: "error", port, message: reason });
    });
    socket.connect(port, host);
  });
}

export async function scanPorts(
  host: string,
  ports: number[],
  concurrency: number,
  timeoutMs: number,
  sink: EventSink,
): Promise<void> {
  const queue = ports.slice();
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < queue.length) {
      const port = queue[cursor];
      cursor += 1;
      sink(await probePort(host, port, timeoutMs));
    }
  };

  const width = Math.max(1, Math.min(concurrency, queue.length));
  const workers: Array<Promise<void>> = [];
  for (let index = 0; index < width; index += 1) {
    workers.push(worker());
  }
  await Promise.all(workers);
}
