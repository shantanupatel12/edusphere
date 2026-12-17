# EduSphere

Learning management platform: Next.js + Express (TypeScript) + PostgreSQL + FastAPI. All data is synthetic.

## Run it

**With Docker (easiest)**

    cp .env.example .env      # change the three secrets
    docker compose up --build # open http://localhost:4000

**Without Docker** (Node 22, PostgreSQL 16 with a database named `edusphere`)

    cd apps/web && npm ci && npm run build
    cd ../api && npm ci
    export DATABASE_URL=postgres://postgres:postgres@localhost:5432/edusphere DEMO_MODE=true
    npm run seed && npm start          # http://localhost:4000

On Windows PowerShell use `$env:DATABASE_URL="..."` and `$env:DEMO_MODE="true"` instead of `export`.

**Deploy:** push to GitHub, then in Render choose New > Blueprint and select the repository.

## Demo accounts

With `DEMO_MODE=true` the sign-in page has one-click buttons. For password login, the default demo password is `EduDemo#2026`
(override with `SEED_DEMO_PASSWORD` before seeding).

| Role | Email |
| --- | --- |
| Learner | learner@demo.test |
| Instructor | instructor@demo.test |
| Author | author@demo.test |
| Assessor | assessor@demo.test |
| Admin | admin@demo.test |

Demo mode lets anyone sign in as admin. Never use it with real data.

## Tests

    cd apps/api && npm test                      # needs a database edusphere_test; it is wiped on each run
    cd services/analytics && pip install -r requirements.txt && python -m pytest -q
    BASE_URL=http://localhost:4000 node e2e/smoke.cjs   # needs Playwright and a freshly seeded demo database

## Design decisions

- One deployable service: Express serves the static Next.js build, so there is no cross-site cookie or CORS setup.
- Every rule (lesson locks, attempt limits, grading rights, certificates) is checked on the server.
- Attempts lock the enrollment row, so parallel requests cannot exceed the limit. An idempotency key stops double submits.
- Grade history and audit log are append-only. Assessment versions cannot be edited.
- Access token lives in memory; the refresh token is an httpOnly cookie that rotates, and reuse revokes the session.
- Express calls FastAPI for grading and risk flags when `PY_SERVICE_URL` is set, with an identical local fallback.
  The Render blueprint runs without the Python service, so it uses the fallback.

## Status

See [docs/STATUS.md](docs/STATUS.md) for what is done, partial and missing against the 15 assessments.
