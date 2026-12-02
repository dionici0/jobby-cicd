# Tests

Scope: testing policy for bolsa-trabajo and the conventions to follow when adding tests.

## Current state

**Vitest + Testing Library are installed** (`vitest.config.ts` + `vitest.setup.ts`; run with
`npm test` → `vitest run`, plus `test:watch` / `test:coverage`). Tests are colocated as
`*.test.ts` / `*.test.tsx` under `src/**` and cover pure `lib/` helpers and extracted components
(characterization tests written before each refactor). End-to-end tests run with **Playwright** in
`e2e/` (`npm run e2e`, see `e2e/README.md`), and
there is **no CI test gate** yet — `npm run build` (`next build`) plus `npm run lint` remain the
type/lint gates.

## Policy for new work

- **Prefer to add tests with new, non-trivial logic** — especially pure functions and server-side
  logic where a test is cheap and high-value: validation schemas (`zod`), `lib/` helpers
  (`vacanteEstatus`, `vacanteFechaLimite`, `perfilEstudiante`, `hash` encode/decode), and server
  actions' branching (auth/role checks, OTP cooldown, error paths).
- Tests should **assert real behavior** (success, error, edge/boundary), be **well-described**
  (`describe` names the unit; `it` states the expected behavior in plain Spanish/English), and follow
  Arrange → Act → Assert, one behavior per test. Coverage counters are a floor, not the goal.
- Adding tests to a change that has none is encouraged but not a hard blocker while there is no CI
  gate — don't claim a change is "tested" if it isn't.

## Tooling conventions

- **Unit / integration (functions, actions, components):** **Vitest** + `@vitest/coverage-v8` +
  `@testing-library/react` + `jsdom` (already installed). Colocate as `*.test.ts` / `*.test.tsx`
  under `src/**`. Mock Prisma and server actions at the boundary — don't hit a real database in unit
  tests.
- **PostgreSQL integration (`*.integration.test.ts`):** they run only with `JOBY_TEST_DATABASE_URL`
  pointing to a disposable loopback database, and are skipped otherwise. Run them with
  `npm run test:integracion`, which runs the files one at a time. They share that database, and
  `concurrencia.integration.test.ts` expects no active `TrabajoCierre` when it starts.
- **End-to-end (Playwright, `e2e/`):** `*.e2e.ts` files run against the built app on port 3046
  (`npm run e2e:compilar`, then `npm run e2e`) with a local `joby_test_*` database in `E2E_DATABASE_URL` and
  a fake ZeptoMail on port 3048. They never reset the database: each test creates unique data, and time
  is moved with the shortcuts in `e2e/apoyo/bd.ts` plus the real `/api/cron/diaria`. Each test attaches
  video, trace, the database rows it checked («BD · …») and the emails sent; JavaScript, console or 5xx
  errors fail the test. Name tests after the rule they check (`RN-…`, `HZ-…`).

```jsonc
// package.json (scripts already present)
"scripts": { "test": "vitest run", "test:watch": "vitest", "test:integracion": "vitest run --no-file-parallelism .integration.test.", "test:coverage": "vitest run --coverage" }
```

## Summary

- Vitest + Testing Library installed (unit/component); Playwright for end-to-end flows (`e2e/`); no CI test gate yet.
- `next build` + `eslint` remain the type/lint gates.
- New non-trivial logic: add meaningful, well-described tests; mock Prisma/actions at the boundary.
