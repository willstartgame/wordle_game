---
name: add-game-feature
description: >-
  Use this skill when adding a new Wordle game mode, room option, leaderboard category,
  or multiplayer rule to this codebase so changes stay layered and consistent.
---

# Adding a New Game Feature or Mode

Follow the codebase's layered architecture when extending gameplay:

1. **Constants & Config (`app/core/constants.py`)**:
   - Add mode constants, timers, guess limits, or UI messages to `GameConfig`.
2. **Database Models (`app/models/orm.py`)**:
   - Only add columns to `Player` or `GameRecord` if persistent stats are required.
   - Remember existing production PostgreSQL tables created by `db.create_all()` will not auto-add new columns to existing tables without a migration script.
3. **Pure Business Logic (`app/services/`)**:
   - Put room state mutations in `room_service.py` or a dedicated module like `battle_service.py`.
   - Return `Result.success(...)` or `Result.failure(...)` from `app/core/exceptions.py`.
   - Keep per-room timers protected with a unique `session_id` (UUID) so stale background timers cannot affect new games.
4. **Socket.IO Events (`app/sockets/events.py`)**:
   - Authenticate EVERY user action via `_get_authenticated_user()`.
   - When writing match results to DB (`Player` / `GameRecord`), handle `Player.query.filter_by(username=user).first()` returning `None` gracefully so guest users still play cleanly.
   - Remember to pass `app = getattr(current_app, "_get_current_object")()` into `socketio.start_background_task`.
5. **REST APIs (`app/api/routes.py`)**:
   - Expose new leaderboard types or account history filters if applicable.
6. **Frontend (`app/templates/index.html`, `app/static/game.js`, `app/static/style.css`)**:
   - Add UI controls and wire Socket.IO listeners.
   - Sanitize any user-controlled strings (`username`, `room_id`, guesses) with `escapeHtml()` before placing in `innerHTML`.
   - Test both desktop and mobile (`<= 768px`, `<= 480px`) layouts and virtual keyboard input routing (`handleInput`).
7. **Update Docs**:
   - Update `AGENTS.md` if new files, modes, or endpoints were introduced.
