# Wallet design decisions

## Money type

The seed includes deposits of 0.10 and 0.20. With JavaScript numbers, adding
them can produce `0.30000000000000004`. Rounding the response would hide the
problem while leaving the comparison in a withdrawal exposed to it.

PostgreSQL stores `NUMERIC(18, 2)` and Prisma reads it as `Decimal`. The API
accepts decimal strings and returns values like `"0.30"`. An integer number of
minor units would also work. Both designs need an explicit scale if the wallet
ever supports currencies with a different number of fractional digits.

## Primary keys and seed data

The seed supplies IDs directly, so the first generated transaction ID would
have been 1, which already exists. The integrity migration advances each
sequence to at least the largest existing ID. It leaves a sequence alone if
it has already moved further. The first new transaction on a fresh database
gets ID 71. This keeps the original references and migration history intact.

## Balance and available

A completed credit increases the balance and a completed debit decreases it.
An outgoing hold reduces what the owner can spend. An incoming hold cannot
fund a withdrawal. The history includes all statuses so the caller can see
pending and failed attempts too.

The seed leaves one case open. Transaction 23 reserves 80.00 and transaction
24 settles 64.50. The model has no field for a final capture or an expiry
date. The current rule treats a completed or failed direct child as final,
so the remaining 15.50 is released. Hold 22 still reserves 300.00 on account
101. Its balance is 5723.68 and its available amount is 5423.68.

## Monthly stats

The report measures cash flow across the owner's accounts. Moving 1000.00
between Alice's accounts changes both balances without changing her total,
so that movement contributes nothing to income, expense or count. Each
completed external movement counts once. Bob's refund and its reversal
in April produce 400.00 in each direction and a count of two.

Months use UTC. Transaction 11 falls in February even though its original
timestamp says January 31. USD and EUR have separate rows because the seed
provides no exchange rates. The requested query works as written. Include
`currency` when displaying the report to distinguish rows for the same month.

## Mutations and concurrency

Both replicas write to the same PostgreSQL database. A lock in one Node.js
process leaves the other process free to spend the same funds. Each mutation
locks the affected account rows in ascending ID order. Opposite transfers
therefore request the same locks in the same order.

After acquiring the locks, a separate statement at `READ COMMITTED` reads
the available amount, including changes committed while the request waited.
A transfer creates one ledger row with both endpoints. Every future writer
that changes holds or balances must use the same account locks.

A lost response creates a different problem. Retrying a successful deposit
would credit the account twice. With an idempotency key, a transaction-scoped
advisory lock serializes retries and a unique column stores the key with the
receipt. The full key and operation are checked before spending funds.
Requests without a key remain independent.

## Nested data in GraphQL

The full wallet request uses five reads for a user with accounts. They fetch
the user, accounts, balances, history and monthly statistics. Omitting
`transactions` saves the history read. Adding accounts does not add queries.
The reads share one repeatable-read snapshot so a transfer cannot appear in
the history while being absent from the balance in the same response.

The history is ordered by timestamp and then ID. It is unbounded to support
the requested full export. For large ledgers, a cursor on those two columns
would let interactive clients fetch a page at a time.

## Database initialization

Compose waits for PostgreSQL, runs one migration container and starts both
replicas only after it exits successfully. A failed migration stops the
startup sequence. Prisma records applied migrations, including the seed,
so a restart can run the same command without adding the sample data again.
The named volume survives `make down`. A deployment with real accounts
would need a separate migration history without the sample data.

## Dockerfile

The migration job needs Prisma CLI. The two HTTP servers only need compiled
code and runtime dependencies. Separate Docker targets keep the CLI, compiler
and tests out of the application image. The servers run as the Node image's
unprivileged user.

On the local ARM64 Colima run, `docker compose images` reported 97.3 MB for
the application, down from 306 MB for the single-stage build. The first
successful health check finished about 2.3 seconds after the app container
started. This excludes image builds, database startup and migrations.

## Access and deployment

The assignment identifies users by name and defines no sign-in flow. The
local Compose demo binds nginx to loopback so a reviewer can run the exact
query without creating an account. A configured Bearer token protects the
entire GraphQL endpoint. It grants access to all accounts and is intended
for a trusted caller. A public wallet would need an authenticated user
identity and ownership checks before reads, withdrawals and transfers.
Deposits would also need a trusted source of payment confirmation.

## Template conventions

The wallet uses one NestJS application with two replicas. A transfer fits
in one database transaction. Splitting that path across TCP services would
add failure cases without an independent data owner. The project keeps the
template's Prisma migrations, generated client, code-first GraphQL and
separate test directory.

Some template guidance conflicts with the two-replica requirement. Routing
requests through nginx gives no account-level affinity. The implementation
uses PostgreSQL for synchronization and reads balances directly instead of
keeping independent 30-second caches. SQL aggregates also let a client
request totals without loading the full transaction history.

## What I delegated

First of all, I reviewed the initial template in order to find errors and dive deeper into project details. Then, I understood the business logic, fixed misleaded issues, implemented desired features, wrote tests and configured the infrastructure. I paid attention to monetary calculations, concurrent accesses and transactions handling.
The implementation was verified through automated tests, running the application with two replicas and comparing GraphQL query results against expected values. Additionally, I manually checked the balance query in the browser.
