from flask import Flask
# pyrefly: ignore [untyped-import]
from flask_socketio import SocketIO
from werkzeug.middleware.proxy_fix import ProxyFix
from app.core.config import AppConfig
from app.models.orm import db

# 準備廣播通訊器
socketio = SocketIO()


def create_app():
    # 1. 建立 Flask 主建築
    app = Flask(__name__)

    # 2. 掛載 ProxyFix 讓 Flask 正確識別 Render 等雲端平台的 HTTPS 代理標頭
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)  # type: ignore

    # 3. 把安管中心與資料庫設定套用進來
    app.config['SECRET_KEY'] = AppConfig.SECRET_KEY
    app.config['SQLALCHEMY_DATABASE_URI'] = AppConfig.SQLALCHEMY_DATABASE_URI
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    if AppConfig.SQLALCHEMY_ENGINE_OPTIONS:
        app.config['SQLALCHEMY_ENGINE_OPTIONS'] = AppConfig.SQLALCHEMY_ENGINE_OPTIONS

    # Session Cookie 安全性設定
    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['SESSION_COOKIE_SECURE'] = AppConfig.IS_PRODUCTION

    # 4. 請資料庫管家開始工作
    db.init_app(app)

    # 5. 把廣播通訊器裝進這棟建築（調整心跳超時提升行動網路穩定度）
    socketio.init_app(
        app,
        cors_allowed_origins=AppConfig.CORS_ALLOWED_ORIGINS,  # type: ignore
        ping_timeout=60,
        ping_interval=25,
    )

    # 6. 註冊 API 與頁面路由藍圖
    from app.api.routes import main_bp
    app.register_blueprint(main_bp)

    # 7. 確保資料庫資料表已建立（對已存在資料表不覆寫）
    with app.app_context():
        db.create_all()

    return app
