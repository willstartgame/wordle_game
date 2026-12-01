import random
from xml.sax.saxutils import escape as xml_escape
from flask import Blueprint, Response, current_app, jsonify, render_template, request, session
from werkzeug.security import generate_password_hash, check_password_hash
from app.core.config import AppConfig
from app.models.orm import Player, GameRecord, db

# 建立一個名為 'main' 的接待櫃台 (Blueprint)
main_bp = Blueprint('main', __name__)

FORBIDDEN_NAME_CHARS = set('<>"\'&')


def _get_base_url() -> str:
    """取得對外公開的網站根網址（優先使用 SITE_URL，否則依請求自動推算）"""
    if AppConfig.SITE_URL:
        return AppConfig.SITE_URL
    return request.url_root.rstrip("/")


def _is_admin_user(username: str, is_guest: bool = False) -> bool:
    """判斷目前帳號是否啟用管理員測試輔助功能"""
    return bool(
        AppConfig.ENABLE_ADMIN_CHEAT
        and not is_guest
        and username
        and username == AppConfig.ADMIN_USERNAME
    )


def _validate_username(raw_username: str):
    """驗證帳號名稱格式，防止空白或包含 HTML 危險字元"""
    if not isinstance(raw_username, str):
        return None, "帳號格式不正確"
    cleaned = raw_username.strip()
    if len(cleaned) < 2 or len(cleaned) > 20:
        return None, "帳號長度需在 2 到 20 個字元之間"
    if any(ch in FORBIDDEN_NAME_CHARS for ch in cleaned):
        return None, "帳號不可包含 < > \" ' & 等特殊符號"
    return cleaned, None


@main_bp.route('/')
def index():
    return render_template(
        "index.html",
        enable_admin_cheat=AppConfig.ENABLE_ADMIN_CHEAT,
        google_site_verification=AppConfig.GOOGLE_SITE_VERIFICATION,
        site_url=_get_base_url(),
    )


@main_bp.route('/health', methods=['GET'])
def health():
    """Render 與雲端監控用的健康檢查路由"""
    return jsonify({"status": "ok"}), 200


@main_bp.route('/robots.txt', methods=['GET'])
def robots_txt():
    """告訴 Google 等搜尋引擎爬蟲可收錄本網站並指出 sitemap 位置"""
    base_url = _get_base_url()
    content = (
        "User-agent: *\n"
        "Allow: /\n\n"
        f"Sitemap: {base_url}/sitemap.xml\n"
    )
    return Response(content, mimetype="text/plain")


@main_bp.route('/sitemap.xml', methods=['GET'])
def sitemap_xml():
    """提供搜尋引擎網站地圖，加速 Google 收錄"""
    base_url = xml_escape(_get_base_url())
    xml_body = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        '  <url>\n'
        f'    <loc>{base_url}/</loc>\n'
        '    <changefreq>weekly</changefreq>\n'
        '    <priority>1.0</priority>\n'
        '  </url>\n'
        '</urlset>\n'
    )
    return Response(xml_body, mimetype="application/xml")


@main_bp.route('/favicon.ico', methods=['GET'])
def favicon():
    """直接回傳 SVG 網站圖示，避免瀏覽器請求 /favicon.ico 出現 404"""
    return current_app.send_static_file("favicon.svg")


@main_bp.route('/api/me', methods=['GET'])
def get_current_user():
    """讓前端在重新整理頁面 (F5) 時檢查並恢復登入狀態"""
    username = session.get("username")
    is_guest = bool(session.get("is_guest", False))

    if not username:
        return jsonify({
            "logged_in": False,
            "username": None,
            "is_guest": False,
            "is_admin": False,
        }), 200

    if not is_guest:
        player = Player.query.filter_by(username=username).first()
        if not player:
            session.pop("username", None)
            session.pop("is_guest", None)
            return jsonify({
                "logged_in": False,
                "username": None,
                "is_guest": False,
                "is_admin": False,
            }), 200

    return jsonify({
        "logged_in": True,
        "username": username,
        "is_guest": is_guest,
        "is_admin": _is_admin_user(username, is_guest),
    }), 200


@main_bp.route('/api/guest_login', methods=['POST'])
def guest_login():
    """訪客免註冊快速試玩（不寫入正式 Player 資料表，避免污染排行榜）"""
    from app.services.room_service import active_rooms

    guest_name = ""
    for _ in range(20):
        candidate = f"Guest_{random.randint(1000, 9999)}"
        in_rooms = any(candidate in r.get("players", {}) for r in active_rooms.values())
        in_single = f"single_{candidate}" in active_rooms
        in_db = Player.query.filter_by(username=candidate).first() is not None
        if not in_rooms and not in_single and not in_db:
            guest_name = candidate
            break

    if not guest_name:
        guest_name = f"Guest_{random.randint(10000, 99999)}"

    session["username"] = guest_name
    session["is_guest"] = True
    return jsonify({
        "status": "success",
        "message": "訪客快速登入成功",
        "username": guest_name,
        "is_guest": True,
        "is_admin": False,
    }), 200


@main_bp.route('/api/leaderboard')
def leaderboard():
    board_type = request.args.get('type', 'total_score')

    if board_type == 'frenzy_wins':
        players = Player.query.order_by(Player.frenzy_wins.desc()).limit(10).all()
        data = [{"username": p.username, "score": p.frenzy_wins} for p in players]
    elif board_type == 'battle_wins':
        players = Player.query.order_by(Player.battle_wins.desc()).limit(10).all()
        data = [{"username": p.username, "score": p.battle_wins} for p in players]
    else:
        players = Player.query.order_by(Player.total_score.desc()).limit(10).all()
        data = [{"username": p.username, "score": p.total_score} for p in players]

    return jsonify(data), 200


@main_bp.route('/api/account_info', methods=['GET'])
def get_account_info():
    username = request.args.get('username')
    if not username:
        return jsonify({"status": "error", "message": "Missing username"}), 400

    player = Player.query.filter_by(username=username).first()
    if not player:
        return jsonify({"status": "error", "message": "Player not found"}), 404

    frenzy_records = GameRecord.query.filter_by(player_id=player.id, mode="frenzy")\
                               .order_by(GameRecord.created_at.desc()).limit(10).all()

    recent_games = [{
        "score": r.score,
        "is_win": r.is_win,
        "date": r.created_at.strftime("%Y-%m-%d %H:%M") if r.created_at else ""
    } for r in frenzy_records]

    battle_records = GameRecord.query.filter_by(player_id=player.id, mode="battle")\
                               .order_by(GameRecord.created_at.desc()).limit(10).all()

    recent_battle_games = [{
        "score": r.score,
        "is_win": r.is_win,
        "date": r.created_at.strftime("%Y-%m-%d %H:%M") if r.created_at else ""
    } for r in battle_records]

    return jsonify({
        "status": "success",
        "total_score": player.total_score,
        "frenzy_wins": player.frenzy_wins,
        "battle_wins": player.battle_wins,
        "recent_games": recent_games,
        "recent_battle_games": recent_battle_games
    }), 200


@main_bp.route('/api/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    raw_username = data.get('username')
    password = data.get('password')

    if not raw_username or not password:
        return jsonify({"status": "error", "message": "請輸入帳號與密碼"}), 400

    username, err_msg = _validate_username(raw_username)
    if err_msg or not username:
        return jsonify({"status": "error", "message": err_msg or "帳號格式不正確"}), 400

    if username.lower().startswith("guest_"):
        return jsonify({"status": "error", "message": "帳號不可使用 Guest_ 開頭"}), 400

    if not isinstance(password, str) or len(password) < 4:
        return jsonify({"status": "error", "message": "密碼長度至少需要 4 個字元"}), 400

    existing_player = Player.query.filter_by(username=username).first()
    if existing_player:
        return jsonify({"status": "error", "message": "此帳號已經被註冊過了"}), 400

    hashed_password = generate_password_hash(password, method="pbkdf2:sha256")
    new_player = Player()
    new_player.username = username
    new_player.password_hash = hashed_password
    db.session.add(new_player)
    db.session.commit()

    return jsonify({"status": "success", "message": "註冊成功！請登入"}), 201


@main_bp.route('/api/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    raw_username = data.get('username')
    password = data.get('password')

    if not raw_username or not password:
        return jsonify({"status": "error", "message": "請輸入帳號與密碼"}), 400

    username = raw_username.strip() if isinstance(raw_username, str) else ""
    player = Player.query.filter_by(username=username).first()
    if not player or not check_password_hash(player.password_hash, password):
        return jsonify({"status": "error", "message": "帳號或密碼錯誤"}), 401

    # 登入成功，儲存安全 Session 並清除訪客標記
    session["username"] = player.username
    session["is_guest"] = False
    return jsonify({
        "status": "success",
        "message": "登入成功",
        "username": player.username,
        "is_guest": False,
        "is_admin": _is_admin_user(player.username, False),
    }), 200


@main_bp.route('/api/logout', methods=['POST'])
def logout():
    session.pop("username", None)
    session.pop("is_guest", None)
    return jsonify({"status": "success", "message": "登出成功"}), 200
