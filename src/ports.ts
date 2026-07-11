const PORT_MIN = 1;
const PORT_MAX = 65535;
const MAX_PORTS = 4096;
const MAX_CONCURRENCY = 256;

export type PortRange = {
  start: number;
  end: number;
};

export class PortSpecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PortSpecError";
  }
}

function parsePort(raw: string): number {
  if (!/^[0-9]+$/.test(raw)) {
    throw new PortSpecError(`port is not numeric: ${raw}`);
  }
  const value = Number.parseInt(raw, 10);
  if (value < PORT_MIN || value > PORT_MAX) {
    throw new PortSpecError(`port out of range: ${value}`);
  }
  return value;
}

export function parsePortSpec(spec: string): PortRange {
  const text = spec.trim();
  if (text.length === 0) {
    throw new PortSpecError("empty port specification");
  }
  const dash = text.indexOf("-");
  if (dash === -1) {
    const port = parsePort(text);
    return { start: port, end: port };
  }
  const start = parsePort(text.slice(0, dash));
  const end = parsePort(text.slice(dash + 1));
  if (start > end) {
    throw new PortSpecError(`reversed range: ${text}`);
  }
  if (end - start + 1 > MAX_PORTS) {
    throw new PortSpecError(`range too wide: ${text}`);
  }
  return { start, end };
}

export function expandRange(range: PortRange): number[] {
  const ports: number[] = [];
  for (let port = range.start; port <= range.end; port += 1) {
    ports.push(port);
  }
  return ports;
}

export function parseConcurrency(raw: string): number {
  if (!/^[0-9]+$/.test(raw)) {
    throw new PortSpecError(`concurrency is not numeric: ${raw}`);
  }
  const value = Number.parseInt(raw, 10);
  if (value < 1 || value > MAX_CONCURRENCY) {
    throw new PortSpecError(`concurrency must be 1..${MAX_CONCURRENCY}, got ${value}`);
  }
  return value;
}
