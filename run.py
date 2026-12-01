import os
from app import create_app, socketio

# 建立 Flask 應用程式實例，供 Gunicorn (run:app) 與本機啟動共用
app = create_app()

# 註冊所有 Socket.IO 即時通訊事件
from app.sockets import events  # noqa: E402, F401

if __name__ == '__main__':
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "true").lower() == "true"
    socketio.run(
        app,
        host='0.0.0.0',
        port=port,
        debug=debug,
        allow_unsafe_werkzeug=debug,
    )
