import { pathToFileURL } from "node:url";

import { expandRange, parseConcurrency, parsePortSpec, PortSpecError } from "./ports.ts";
import { scanPorts } from "./scan.ts";
import type { ScanEvent } from "./scan.ts";

const USAGE = "usage: pscan <host> --ports 8000-8100 [--concurrency 32] [--timeout 400] [--quiet]";

export type CliOptions = {
  host: string;
  ports: string;
  concurrency: number;
  timeoutMs: number;
  quiet: boolean;
};

function parseTimeout(raw: string): number {
  if (!/^[0-9]+$/.test(raw)) {
    throw new PortSpecError(`timeout is not numeric: ${raw}`);
  }
  const value = Number.parseInt(raw, 10);
  if (value < 50 || value > 10000) {
    throw new PortSpecError(`timeout must be 50..10000, got ${value}`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliOptions {
  const positional: string[] = [];
  let ports = "";
  let concurrency = 32;
  let timeoutMs = 400;
  let quiet = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--ports") {
      ports = argv[index + 1] ?? "";
      index += 1;
    } else if (token === "--concurrency") {
      concurrency = parseConcurrency(argv[index + 1] ?? "");
      index += 1;
    } else if (token === "--timeout") {
      timeoutMs = parseTimeout(argv[index + 1] ?? "");
      index += 1;
    } else if (token === "--quiet") {
      quiet = true;
    } else if (token.startsWith("--")) {
      throw new PortSpecError(`unknown flag: ${token}`);
    } else {
      positional.push(token);
    }
  }

  if (positional.length !== 1) {
    throw new PortSpecError("expected exactly one host argument");
  }
  if (ports.length === 0) {
    throw new PortSpecError("--ports is required");
  }
  return { host: positional[0], ports, concurrency, timeoutMs, quiet };
}

export function formatEvent(event: ScanEvent): string {
  return JSON.stringify(event);
}

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions;
  let targets: number[];
  try {
    options = parseArgs(argv);
    targets = expandRange(parsePortSpec(options.ports));
  } catch (error) {
    if (error instanceof PortSpecError) {
      process.stderr.write(`${error.message}\n${USAGE}\n`);
      return 2;
    }
    throw error;
  }

  if (!options.quiet) {
    process.stderr.write(`scanning ${targets.length} ports on ${options.host}\n`);
  }
  await scanPorts(options.host, targets, options.concurrency, options.timeoutMs, (event) => {
    process.stdout.write(`${formatEvent(event)}\n`);
  });
  return 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
