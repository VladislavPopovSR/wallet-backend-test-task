# Decisions

Why this project is built the way it is, in the owner's own words. Each
`<!-- OWNER: ... -->` block is for you to replace with your answer.


## Money type

Chosen: `Transaction.amount` uses `Decimal` / `NUMERIC(18, 2)` in `prisma/schema.prisma`.

<!-- OWNER: which type you store and return amounts as, and why; what the
README output would look like with the other option -->


## Primary keys and seed data

Chosen: `SERIAL` ids with sequences synchronized after seeding in
`prisma/migrations/20261215210000_wallet_integrity/migration.sql`.

<!-- OWNER: what happens on the first insert after the seed, and how you
handled it -->


## Balance and available

Chosen: `src/wallet/account-balances.ts` sums completed credits minus debits.
Available subtracts outgoing holds without a completed or failed direct child.

<!-- OWNER: which transactions count towards balance and towards available
(statuses, holds, parent_id), with an example from the data -->


## Monthly stats

Chosen: `src/wallet/monthly-stats.ts` groups completed external movements by
UTC month and currency. Each movement counts once, including refunds and
chargebacks in their own direction. Transfers between owned accounts are excluded.

<!-- OWNER: how months are cut (time zone), what counts as income and
expense (own-account transfers, refunds, chargebacks), and what you do about
accounts in different currencies -->


## Mutations and concurrency

Chosen: `src/wallet/transaction.service.ts` locks affected accounts by ascending
ID with `FOR UPDATE`, reads available funds in a separate statement, and inserts
one completed transaction under `READ COMMITTED`.

<!-- OWNER: what stops two concurrent withdrawals or transfers from
overdrawing an account when the app runs in two replicas -->


## Nested data in GraphQL

Chosen: `src/wallet/user.resolver.ts` selects the requested groups of fields.
`src/wallet/user.service.ts` reads the user, accounts, balances, history and
monthly statistics in one repeatable-read transaction, with at most one
query per group. Money is returned as fixed two-decimal strings.

<!-- OWNER: how user -> accounts -> transactions / monthlyStats are loaded,
and what queries hit the database for the README query (without
transactions) -->


## Database initialization

Chosen: Both app replicas run `prisma migrate deploy` after PostgreSQL is
healthy and before starting NestJS (`Dockerfile`, `docker-compose.yml`).
The seed is a versioned migration. `make down` preserves the database volume.

<!-- OWNER: how and where migrations run, what happens when two replicas
start at the same time, and how you would make them run exactly once -->


## Dockerfile

Chosen: A single Node.js 24 Alpine stage builds NestJS and runs as the
`node` user with Prisma CLI, migrations and build dependencies (`Dockerfile`).
The proxy image includes its configuration (`nginx.Dockerfile`).

<!-- OWNER: what ends up in the final image and why; its size and start
time -->


## Template conventions

Chosen: _not decided yet_

<!-- OWNER: which conventions from .claude/skills you kept, changed or
removed, and why -->


## What I delegated

Chosen: _not decided yet_

<!-- OWNER: what you wrote or decided yourself, what you delegated to a
tool, and how you checked the result -->
