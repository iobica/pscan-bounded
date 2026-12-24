import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";

import { expandRange, parseConcurrency, parsePortSpec, PortSpecError } from "../src/ports.ts";
import { formatEvent, parseArgs } from "../src/cli.ts";
import { probePort, scanPorts } from "../src/scan.ts";
import type { ScanEvent } from "../src/scan.ts";

function startListener(): Promise<{ port: number; stop: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = net.createServer((socket) => {
      socket.end();
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      resolve({
        port,
        stop: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

test("parsePortSpec expands a single port and a range", () => {
  assert.deepEqual(parsePortSpec("8080"), { start: 8080, end: 8080 });
  assert.deepEqual(expandRange(parsePortSpec("8000-8002")), [8000, 8001, 8002]);
});

test("parsePortSpec rejects bad ranges", () => {
  assert.throws(() => parsePortSpec("9000-8000"), PortSpecError);
  assert.throws(() => parsePortSpec("0"), PortSpecError);
  assert.throws(() => parsePortSpec("70000"), PortSpecError);
});

test("parsePortSpec rejects ranges above the ceiling", () => {
  assert.throws(() => parsePortSpec("1-5000"), PortSpecError);
  assert.deepEqual(parsePortSpec("1-4096"), { start: 1, end: 4096 });
});

test("parseConcurrency enforces the cap", () => {
  assert.equal(parseConcurrency("32"), 32);
  assert.throws(() => parseConcurrency("0"), PortSpecError);
  assert.throws(() => parseConcurrency("512"), PortSpecError);
});

test("parseArgs reads flags and exactly one host", () => {
  const options = parseArgs(["127.0.0.1", "--ports", "8000-8100", "--concurrency", "8"]);
  assert.equal(options.host, "127.0.0.1");
  assert.equal(options.ports, "8000-8100");
  assert.equal(options.concurrency, 8);
  assert.equal(options.timeoutMs, 400);
  assert.throws(() => parseArgs(["--ports", "80"]), PortSpecError);
});

test("parseArgs bounds the timeout window", () => {
  assert.equal(parseArgs(["h", "--ports", "80", "--timeout", "250"]).timeoutMs, 250);
  assert.throws(() => parseArgs(["h", "--ports", "80", "--timeout", "10"]), PortSpecError);
  assert.throws(() => parseArgs(["h", "--ports", "80", "--timeout", "60000"]), PortSpecError);
});

test("formatEvent emits one jsonl line", () => {
  const line = formatEvent({ kind: "open", port: 8080, rttMs: 2 });
  assert.equal(line.includes("\n"), false);
  assert.equal(JSON.parse(line).port, 8080);
});

test("probePort reports an open port", async () => {
  const target = await startListener();
  const event = await probePort("127.0.0.1", target.port, 500);
  await target.stop();
  assert.equal(event.kind, "open");
  assert.equal(event.port, target.port);
});

test("probePort reports a refused port as closed", async () => {
  const target = await startListener();
  const port = target.port;
  await target.stop();
  const event = await probePort("127.0.0.1", port, 500);
  assert.equal(event.kind, "closed");
});

test("scanPorts visits each port once", async () => {
  const target = await startListener();
  const seen: ScanEvent[] = [];
  await scanPorts("127.0.0.1", [target.port], 4, 500, (event) => {
    seen.push(event);
  });
  await target.stop();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].port, target.port);
});
