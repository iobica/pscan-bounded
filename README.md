# pscan-bounded

A bounded TCP connect scanner for one host and a small port range. It is aimed
at lab work and evaluation runs where a quick reachability sketch is more
useful than a full network inventory.

## Why the bound matters

Unbounded connect loops flood the ephemeral port table and bury real signal in
ECONNREFUSED noise. pscan-bounded keeps at most `--concurrency` sockets in
flight and tears each one down as soon as the outcome is known.

## Behaviour notes

- `--ports` accepts a single port or a `start-end` range; ranges wider than
  4096 ports are rejected before any socket opens.
- `--concurrency` defaults to 32 and is clamped to 1..256.
- `--timeout` is a per-socket budget in milliseconds, default 400, allowed
  range 50..10000.
- Every result is one JSON object per line on stdout; the progress line goes to
  stderr so the stream stays machine readable.
- A refused connection is reported as `closed` with reason `refused`, while
  routing failures surface as `error` events so they are not mistaken for
  filtered ports.

## Usage

```sh
node --experimental-strip-types src/cli.ts 127.0.0.1 --ports 8000-8100 --concurrency 32
```

```text
{"kind":"closed","port":8000,"reason":"refused"}
{"kind":"open","port":8080,"rttMs":1}
{"kind":"closed","port":8081,"reason":"timeout"}
```

## Caveats

- One host per invocation; there is no CIDR or host-list mode.
- No banner grabbing or service detection is attempted.
- Results are unordered because workers finish out of order.

## Tests

```sh
npm test
```

The suite binds a listener on an ephemeral loopback port and exercises the
open, refused, and range-parsing paths.
