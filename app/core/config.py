import os
from dotenv import load_dotenv

# 讀取 .env 環境變數檔案（若存在）
load_dotenv()

PLACEHOLDER_VALUES = {"none", "pending", "null", "n/a", "na"}


def normalize_database_url(raw_url: str) -> str:
    """清理常見複製錯誤（空白、psql 前綴、引號）並將 postgres:// 轉為 postgresql://"""
    url = (raw_url or "").strip()
    if url.lower().startswith("psql "):
        url = url[5:].strip()
    if (len(url) >= 2) and ((url[0] == url[-1] == "'") or (url[0] == url[-1] == '"')):
        url = url[1:-1].strip()
    if not url:
        return "sqlite:///default.db"
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


def _sanitize_site_url(raw_url: str) -> str:
    url = (raw_url or "").strip().rstrip("/")
    if url.startswith("http://") or url.startswith("https://"):
        return url
    return ""


def _sanitize_verification_token(raw_token: str) -> str:
    token = (raw_token or "").strip()
    if token.lower() in PLACEHOLDER_VALUES:
        return ""
    return token


class AppConfig:
    # 預防機制：若找不到環境變數，將引發錯誤而非使用不安全的預設值
    SECRET_KEY = os.environ["FLASK_SECRET_KEY"]

    # 資料庫連線設定（本機預設 SQLite，線上自動使用雲端 PostgreSQL）
    SQLALCHEMY_DATABASE_URI = normalize_database_url(os.getenv("DATABASE_URL", ""))
    SQLALCHEMY_ENGINE_OPTIONS = (
        {
            "pool_pre_ping": True,
            "pool_recycle": 300,
            "connect_args": {"connect_timeout": 10},
        }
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
    GOOGLE_SITE_VERIFICATION = _sanitize_verification_token(os.getenv("GOOGLE_SITE_VERIFICATION", ""))
    SITE_URL = _sanitize_site_url(os.getenv("SITE_URL", ""))
