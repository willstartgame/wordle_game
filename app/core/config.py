import os
from dotenv import load_dotenv

# 讀取 .env 環境變數檔案（若存在）
load_dotenv()


def normalize_database_url(raw_url: str) -> str:
    """將舊式 postgres:// 前綴轉換為 SQLAlchemy 2.0 支援的 postgresql://"""
    url = (raw_url or "").strip()
    if not url:
        return "sqlite:///default.db"
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


class AppConfig:
    # 預防機制：若找不到環境變數，將引發錯誤而非使用不安全的預設值
    SECRET_KEY = os.environ["FLASK_SECRET_KEY"]

    # 資料庫連線設定（本機預設 SQLite，線上自動使用雲端 PostgreSQL）
    SQLALCHEMY_DATABASE_URI = normalize_database_url(os.getenv("DATABASE_URL", ""))
    SQLALCHEMY_ENGINE_OPTIONS = (
        {"pool_pre_ping": True, "pool_recycle": 300}
        if SQLALCHEMY_DATABASE_URI.startswith("postgresql://")
        else {}
    )

    # 正式環境與安全設定
    IS_PRODUCTION = (os.getenv("FLASK_ENV", "").lower() == "production") or bool(os.getenv("RENDER"))
    CORS_ALLOWED_ORIGINS = os.getenv("CORS_ALLOWED_ORIGINS", "*")

    # 管理員提示詞條功能開關（公開上線時預設關閉）
    ENABLE_ADMIN_CHEAT = os.getenv("ENABLE_ADMIN_CHEAT", "false").lower() == "true"
    ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "will")

    # SEO 與 Search Console 設定
    GOOGLE_SITE_VERIFICATION = os.getenv("GOOGLE_SITE_VERIFICATION", "").strip()
    SITE_URL = os.getenv("SITE_URL", "").strip().rstrip("/")
