---
name: deploy-and-verify
description: >-
  Use this skill before committing or pushing changes to GitHub for Render deployment,
  or when checking production readiness, Gunicorn/Gevent startup, SEO endpoints, or env config.
---

# Deploy and Verify Checklist

Run through these checks before pushing updates to `origin/main` (which triggers Render auto-deploy):

## 1. Environment & Dependency Check
- Ensure any new Python package is pinned or upper-bounded in `requirements.txt` (e.g., `SQLAlchemy>=2.0.30,<2.1`, `gunicorn==23.0.0`, `gevent>=24.2.1,<27`) so cloud Python builds do not silently pull breaking versions, and confirm `eventlet` is NOT re-added.
- Confirm both `psycopg[binary]` and `psycopg2-binary` (plus `packaging`) remain present for SQLAlchemy PostgreSQL support.
- Verify `render.yaml` still specifies `-w 1` with `geventwebsocket.gunicorn.workers.GeventWebSocketWorker` and `healthCheckPath: /health`.
- Confirm `.env` and `instance/` remain untracked in `.gitignore` and `.env.example` documents any new env vars.

## 2. Automated Smoke Verification
Run a quick Flask + Socket.IO + Postgres-dialect verification with `venv/bin/python`:
- Test that `sqlalchemy.create_engine("postgresql://user:pass@localhost:5432/db")` resolves and imports the PostgreSQL DBAPI driver cleanly without `ModuleNotFoundError`.
- Using a temporary SQLite database (`DATABASE_URL=sqlite:////tmp/wordle_verify.db`):
  - `GET /` returns `200` and includes `<meta name="viewport"`, SEO description, Open Graph tags, and omits `admin-cheat-card` when `ENABLE_ADMIN_CHEAT=false`.
  - `GET /health`, `/robots.txt`, `/sitemap.xml`, `/favicon.ico` return `200`.
  - `/api/register`, `/api/login`, `/api/me`, `/api/guest_login`, `/api/logout` work as expected, and guest actions do not insert rows into `Player`.
  - Unauthenticated Socket.IO clients cannot join/create rooms or submit guesses even when passing `username` in payload.

## 3. Production Server Simulation (Gunicorn + Gevent)
Start Gunicorn locally against a temporary port and verify both HTTP and `/health` respond:
```bash
FLASK_SECRET_KEY=verify-secret FLASK_ENV=production venv/bin/gunicorn \
  --worker-class geventwebsocket.gunicorn.workers.GeventWebSocketWorker \
  -w 1 --bind 127.0.0.1:5055 run:app
```
Check `curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5055/health` returns `200`, then stop the local Gunicorn process cleanly.

## 4. Push to Deploy
Only commit and `git push origin main` after the checks pass and the user confirms.
