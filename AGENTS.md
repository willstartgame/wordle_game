# AGENTS.md — Wordle PVP Project Guide

This repository is **Wordle PVP**, a real-time multiplayer Wordle web game built with Flask, Flask-SocketIO, SQLAlchemy, and vanilla HTML/CSS/JS.

## Tech Stack & Hosting Architecture
- **Backend**: Python (`requirements.txt`), Flask 3.0, Flask-SocketIO 5.3, Flask-SQLAlchemy 3.1
- **Production Server**: Gunicorn + `geventwebsocket.gunicorn.workers.GeventWebSocketWorker` (`-w 1`)
- **Hosting Target**: Render Free (`render.yaml`) behind HTTPS reverse proxy (`ProxyFix`)
- **Database**:
  - Local dev: SQLite (`sqlite:///default.db` when `DATABASE_URL` is unset)
  - Production: Neon PostgreSQL via `DATABASE_URL` (`postgres://` normalized to `postgresql://`, `pool_pre_ping=True`, `pool_recycle=300`)

## Repository Map
- `run.py`: App entry point (`run:app` for Gunicorn; `__main__` for local dev)
- `render.yaml`: Render Blueprint deployment config (`-w 1`, `/health`, env vars)
- `.env.example`: Template of all supported environment variables
- `DEPLOY_GUIDE.md`: Beginner-friendly deployment & Google Search Console guide
- `app/__init__.py`: `create_app()`, `ProxyFix`, secure session cookies, `socketio.init_app(...)`, `db.create_all()`
- `app/core/config.py`: `AppConfig` and `normalize_database_url()`
- `app/core/constants.py`: `GameConfig` (`WORD_LENGTH`, `MAX_GUESSES`, `TIME_LIMIT_SECONDS`, `WORD_BANK`)
- `app/core/exceptions.py`: `Result` wrapper (`Result.success(...)` / `Result.failure(...)`)
- `app/models/orm.py`: `Player` and `GameRecord` SQLAlchemy models
- `app/services/game_service.py`: Pure Wordle evaluation (`check_wordle_guess`)
- `app/services/room_service.py`: In-memory `active_rooms` state, room lifecycle, frenzy/classic scoring
- `app/services/battle_service.py`: Shared-grid 3-round battle mode logic
- `app/api/routes.py`: REST endpoints (`/`, `/health`, `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/api/me`, `/api/guest_login`, `/api/register`, `/api/login`, `/api/logout`, `/api/leaderboard`, `/api/account_info`)
- `app/sockets/events.py`: Socket.IO handlers, `_get_authenticated_user()`, background timer tasks
- `app/templates/index.html`: Main Jinja2 template with SEO tags, auth/guest UI, lobby, game UI, virtual keyboard
- `app/static/game.js`: Client game state, Socket.IO listeners, XSS `escapeHtml()`, session restore, virtual keyboard
- `app/static/style.css` & `app/static/favicon.svg`: Styling, responsive rules, and SVG favicon

## Critical Architectural Invariants (DO NOT BREAK)
1. **Single Gunicorn Worker (`-w 1`)**: `active_rooms` and `online_connections` live in process memory (`room_service.py`, `events.py`). Never increase workers above `1` unless state is migrated to Redis/external store.
2. **Strict Server-Side Socket Auth**: All Socket.IO handlers in `app/sockets/events.py` MUST resolve identity strictly via `_get_authenticated_user()` (server-signed Flask `session`). Never fall back to `data.get("username")`.
3. **Guest Mode Non-Persistence**: Guests (`session["is_guest"] = True`, name `Guest_XXXX`) MUST NOT be inserted into `Player` or `GameRecord` tables so leaderboards stay clean.
4. **Admin Cheat Gate**: The admin target word feature (`get_admin_target` / `#admin-cheat-card`) MUST remain gated by `AppConfig.ENABLE_ADMIN_CHEAT` (default `false` in production) and `AppConfig.ADMIN_USERNAME`.
5. **XSS Protection in `game.js`**: Never interpolate player usernames, room IDs, or guesses into `innerHTML` without `escapeHtml(...)` (or prefer `innerText`/`textContent`).
6. **PostgreSQL Compatibility**: Keep `normalize_database_url()` and `pool_pre_ping=True` in `app/core/config.py` so Neon serverless cold-wake connections do not fail.
7. **Secrets**: Never commit `.env`, `instance/`, or real credentials/connection strings.

## Common Commands
- **Local dev server**: `venv/bin/python run.py` (requires `FLASK_SECRET_KEY` in `.env` or environment)
- **Production simulation**: `venv/bin/gunicorn --worker-class geventwebsocket.gunicorn.workers.GeventWebSocketWorker -w 1 --bind 127.0.0.1:5055 run:app`
- **Deploy updates**: Verify locally, commit cleanly, and `git push origin main` (Render auto-deploys).
