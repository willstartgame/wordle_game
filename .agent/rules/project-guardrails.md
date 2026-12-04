# Wordle PVP Project Guardrails

Follow these rules whenever modifying code in this repository:

1. **Preserve In-Memory Multiplayer Consistency**:
   - Keep `render.yaml` and Gunicorn launch commands pinned to `-w 1` using `geventwebsocket.gunicorn.workers.GeventWebSocketWorker`.
   - Always pass `app` (`current_app._get_current_object()`) into `socketio.start_background_task` tasks that access SQLAlchemy models.
2. **Authentication & Security**:
   - Never accept `username` from client Socket.IO payloads; always use `_get_authenticated_user()` in `app/sockets/events.py`.
   - Escape any dynamic user string (`username`, `room_id`, guesses) via `escapeHtml()` before inserting into `innerHTML` in `app/static/game.js`, or use `innerText`/`textContent`.
   - Keep `ENABLE_ADMIN_CHEAT` defaulting to `false` and never render `#admin-cheat-card` when disabled.
3. **Database & Guest Safety**:
   - Ensure guest accounts (`is_guest=True`) never write rows to `Player` or `GameRecord`.
   - Keep `ProxyFix`, `pool_pre_ping`, and `normalize_database_url` working for both local SQLite and Neon PostgreSQL.
4. **SEO & Mobile Compatibility**:
   - Preserve `<meta name="viewport">`, SEO meta/OG tags, `/health`, `/robots.txt`, `/sitemap.xml`, and `/favicon.ico`.
5. **Documentation Sync**:
   - When adding or renaming routes, socket events, env vars, or game modes, update `AGENTS.md` and `.env.example` accordingly.
6. **Zero-Regression Feature Audit on Overhauls**:
   - Before rewriting templates or frontend scripts (`index.html`, `style.css`, `game.js`), audit `git log` / existing files and `app/api/routes.py` to inventory all active features (guest login, `/api/me` session restore, SEO/OG/favicon tags, `enable_admin_cheat` Jinja gate, etc.) and preserve every one of them unless explicitly removed.
7. **Commit Message Suggestion**:
   - After completing any feature change, UI overhaul, or bug fix, proactively suggest a concise Conventional Commits message (`feat:`, `fix:`, `refactor:`, `style:`, `chore:`) in the final response.
