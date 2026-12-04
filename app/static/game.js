// 1. 連線到伺服器 Socket.IO
const socket = io();

// 玩家與房間狀態
let currentRoom = "";
let currentUser = "";
let isSinglePlayer = false;
let isGuest = false;
let isAdmin = false;

// Wordle 棋盤狀態
let currentRow = 0;
let currentCol = 0;
let isGameOver = false;
let gridGeneration = 0;

// 大亂鬥模式狀態
let isBattleMode = false;
let draftCol = 0;
let myRemainingGuesses = 6;

// 倒數計時器狀態
let frenzyTimerInterval = null;
let frenzyTimeLeft = 180;
let roundCountdownInterval = null;

// 虛擬鍵盤字母狀態與語系快取
let keyStates = {};
let currentHistoryTab = "frenzy";
let currentGameMode = "single";
let lastRoomsList = null;
let lastWaitingRoomData = null;
let lastScoreboardData = null;
let lastLeaderboardType = "total_score";
let lastLeaderboardData = null;
let lastAccountData = null;
let lastDraftGuessCount = 0;

// --- 基礎 DOM 與安全輔助函式 ---
function showEl(el) {
    if (el) el.classList.remove("hidden");
}

function hideEl(el) {
    if (el) el.classList.add("hidden");
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function setMessage(text, type = "neutral") {
    const messageBox = document.getElementById("message-box");
    if (!messageBox) return;
    messageBox.textContent = text || "";
    messageBox.classList.remove("msg-error", "msg-success", "msg-info", "msg-neutral");
    messageBox.classList.add(`msg-${type}`);
}

function setAuthMessage(text, type = "error") {
    const msg = document.getElementById("auth-message");
    if (!msg) return;
    msg.textContent = text || "";
    msg.classList.remove("status-error", "status-success");
    if (text) {
        msg.classList.add(type === "success" ? "status-success" : "status-error");
    }
}

// --- 主題切換與持久化 (Light / Dark) ---
function applyTheme(theme) {
    const isDark = theme === "dark";
    if (isDark) {
        document.documentElement.setAttribute("data-theme", "dark");
    } else {
        document.documentElement.removeAttribute("data-theme");
    }

    const btn = document.getElementById("btn-theme-toggle");
    if (btn) {
        const label = isDark ? t("header.switchToLight") : t("header.switchToDark");
        btn.setAttribute("aria-pressed", isDark ? "true" : "false");
        btn.setAttribute("title", label);
        btn.setAttribute("aria-label", label);
    }
}

function initTheme() {
    let savedTheme = "light";
    try {
        if (localStorage.getItem("wordle_theme") === "dark") {
            savedTheme = "dark";
        }
    } catch (e) {
        // 忽略無痕模式或受限環境的 storage 例外
    }
    applyTheme(savedTheme);
}

function toggleTheme() {
    const isCurrentlyDark = document.documentElement.getAttribute("data-theme") === "dark";
    const nextTheme = isCurrentlyDark ? "light" : "dark";
    applyTheme(nextTheme);
    try {
        localStorage.setItem("wordle_theme", nextTheme);
    } catch (e) {
        // 忽略 storage 例外
    }
}

// --- 頂部 Header 情境導覽控制 ---
function updateHeaderContext(view) {
    const settingsContainer = document.getElementById("settings-container");
    const btnBack = document.getElementById("btn-header-back");
    const btnLeave = document.getElementById("btn-leave-room");

    if (settingsContainer) {
        if (currentUser) {
            settingsContainer.classList.remove("header-action-hidden");
        } else {
            settingsContainer.classList.add("header-action-hidden");
        }
    }

    if (btnBack) {
        if (view === "multiplayer-lobby") {
            btnBack.classList.remove("header-action-hidden");
        } else {
            btnBack.classList.add("header-action-hidden");
        }
    }

    if (btnLeave) {
        if (view === "waiting-room" || view === "game") {
            btnLeave.classList.remove("header-action-hidden");
        } else {
            btnLeave.classList.add("header-action-hidden");
        }
    }
}

// --- Modal 控制 ---
function isAnyModalOpen() {
    const lb = document.getElementById("leaderboard-section");
    const acc = document.getElementById("account-info-section");
    return Boolean(
        (lb && lb.classList.contains("open")) ||
        (acc && acc.classList.contains("open"))
    );
}

function closeAllModals() {
    const lb = document.getElementById("leaderboard-section");
    const acc = document.getElementById("account-info-section");
    if (lb) lb.classList.remove("open");
    if (acc) acc.classList.remove("open");
}

function handleModalBackdropClick(event, modalId) {
    if (event && event.target && event.target.id === modalId) {
        if (modalId === "leaderboard-section") {
            closeLeaderboard();
        } else if (modalId === "account-info-section") {
            closeAccountInfo();
        }
    }
}

// --- 原版膠囊 Toast 與錯誤列震動動畫 ---
function showToast(text, variant = "default", duration = 1600) {
    let container = document.getElementById("wordle-toast-container");
    if (!container) {
        container = document.createElement("div");
        container.id = "wordle-toast-container";
        container.className = "wordle-toast-container";
        document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = variant === "correct" ? "wordle-toast toast-correct" : "wordle-toast";
    toast.textContent = text;
    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, duration);
}

function showBattleGuessToast(username, word, isCorrect = false) {
    const upperWord = String(word || "").toUpperCase();
    if (isCorrect) {
        showToast(t("game.toastBattleCorrect", { name: username, word: upperWord }), "correct", 1800);
    } else {
        showToast(t("game.toastBattleGuess", { name: username, word: upperWord }), "default", 1400);
    }
}

function showFrenzyScoreToast(username) {
    showToast(t("game.toastFrenzyScore", { name: username }), "correct", 1600);
}

function shakeActiveRow() {
    if (isBattleMode) {
        const draftRow = document.getElementById("private-draft-row");
        if (draftRow) {
            draftRow.classList.remove("shake");
            void draftRow.offsetWidth;
            draftRow.classList.add("shake");
        }
        return;
    }

    for (let c = 0; c < 5; c++) {
        const cell = document.getElementById(`cell-${currentRow}-${c}`);
        if (cell) {
            cell.classList.remove("shake");
            void cell.offsetWidth;
            cell.classList.add("shake");
        }
    }
}

// --- 登出與離開房間 ---
async function logout() {
    if (currentRoom) {
        socket.emit("leave_room", { room_id: currentRoom, username: currentUser });
    }
    try {
        await fetch("/api/logout", { method: "POST" });
    } catch (e) {
        console.error("Logout session error:", e);
    }
    setTimeout(() => {
        currentUser = "";
        isGuest = false;
        isAdmin = false;
        location.reload();
    }, 100);
}

function leaveRoom() {
    if (!currentRoom) return;
    socket.emit("leave_room", { room_id: currentRoom, username: currentUser });
    currentRoom = "";
    isSinglePlayer = false;
    isBattleMode = false;
    currentGameMode = "single";
    lastWaitingRoomData = null;
    lastScoreboardData = null;
    lastDraftGuessCount = 0;

    if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);
    if (roundCountdownInterval) clearInterval(roundCountdownInterval);

    hideEl(document.getElementById("timer-container"));
    hideEl(document.getElementById("battle-round-indicator"));
    hideEl(document.getElementById("private-draft-container"));
    hideEl(document.getElementById("battle-guess-log"));
    hideEl(document.getElementById("admin-cheat-card"));

    hideEl(document.getElementById("game-section"));
    hideEl(document.getElementById("waiting-room-section"));
    showEl(document.getElementById("mode-selection-section"));
    updateHeaderContext("mode-selection");
}

// --- 初始化 Wordle 網格 ---
function initGrid() {
    gridGeneration++;
    const grid = document.getElementById("wordle-grid");
    if (grid) {
        grid.innerHTML = "";
        for (let r = 0; r < 6; r++) {
            for (let c = 0; c < 5; c++) {
                const cell = document.createElement("div");
                cell.className = "cell";
                cell.id = `cell-${r}-${c}`;
                grid.appendChild(cell);
            }
        }
    }

    currentRow = 0;
    currentCol = 0;
    isGameOver = false;
    setMessage("", "neutral");

    const wrapper = document.getElementById("wordle-grid-wrapper");
    if (wrapper) {
        wrapper.scrollTop = 0;
    }

    clearDraft();
    resetKeyboardColors();

    myRemainingGuesses = 0;
    lastDraftGuessCount = 0;
    const badge = document.getElementById("draft-remaining-badge");
    if (badge) {
        badge.textContent = t("game.draftCount", { count: 0 });
        badge.className = "draft-badge";
    }

    const tip = document.getElementById("private-draft-tip");
    if (tip) {
        tip.innerHTML = t("game.draftTipHtml");
    }

    const logList = document.getElementById("battle-guess-log-list");
    if (logList) {
        logList.innerHTML = "";
    }

    // 若為管理員且後端啟用測試輔助，索取當前題目的正確答案
    if (isAdmin && currentRoom) {
        socket.emit("get_admin_target", { room_id: currentRoom, username: currentUser });
    }
}

function clearDraft() {
    for (let c = 0; c < 5; c++) {
        const cell = document.getElementById(`draft-cell-${c}`);
        if (cell) {
            cell.textContent = "";
            cell.removeAttribute("data-state");
        }
    }
    draftCol = 0;
}

// --- Wordle 鍵盤輸入核心分發 ---
function handleInput(key) {
    if (!currentRoom || isGameOver || isAnyModalOpen()) return;

    const lowerKey = key.toLowerCase();

    if (lowerKey === "enter") {
        submitGuess();
    } else if (lowerKey === "backspace") {
        if (isBattleMode) {
            if (draftCol > 0) {
                draftCol--;
                const cell = document.getElementById(`draft-cell-${draftCol}`);
                if (cell) {
                    cell.textContent = "";
                    cell.removeAttribute("data-state");
                }
            }
        } else if (currentCol > 0) {
            currentCol--;
            const cell = document.getElementById(`cell-${currentRow}-${currentCol}`);
            if (cell) {
                cell.textContent = "";
                cell.removeAttribute("data-state");
            }
        }
    } else if (/^[a-z]$/.test(lowerKey)) {
        if (isBattleMode) {
            if (draftCol < 5) {
                const cell = document.getElementById(`draft-cell-${draftCol}`);
                if (cell) {
                    cell.textContent = lowerKey.toUpperCase();
                    cell.setAttribute("data-state", "filled");
                    draftCol++;
                }
            }
        } else if (currentCol < 5) {
            const cell = document.getElementById(`cell-${currentRow}-${currentCol}`);
            if (cell) {
                cell.textContent = lowerKey.toUpperCase();
                cell.setAttribute("data-state", "filled");
                currentCol++;
            }
        }
    }
}

// 全域鍵盤監聽（支援 Esc 關閉 Modal 與安全輸入框保護）
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isAnyModalOpen()) {
        e.preventDefault();
        closeAllModals();
        return;
    }

    if (isAnyModalOpen()) return;
    if (!currentRoom || isGameOver) return;

    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
        return;
    }

    const key = e.key;
    if (key === "Enter" || key === "Backspace" || (/^[a-zA-Z]$/.test(key) && key.length === 1)) {
        e.preventDefault();
        handleInput(key);
    }
});

function initInputShortcuts() {
    const authFields = ["username", "password"];
    authFields.forEach((id) => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    login();
                }
            });
        }
    });

    const createRoomInput = document.getElementById("create-room-id");
    if (createRoomInput) {
        createRoomInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                createRoom();
            }
        });
    }

    const joinRoomInput = document.getElementById("room-id");
    if (joinRoomInput) {
        joinRoomInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                joinGame();
            }
        });
    }
}

function initVirtualKeyboard() {
    const keys = document.querySelectorAll(".virtual-keyboard .key");
    keys.forEach((button) => {
        const triggerInput = (e) => {
            e.preventDefault();
            const key = button.getAttribute("data-key");
            if (key) {
                handleInput(key);
            }
        };

        button.addEventListener("touchstart", triggerInput, { passive: false });
        button.addEventListener("click", (e) => {
            if (e.button === 0) {
                const key = button.getAttribute("data-key");
                if (key) {
                    handleInput(key);
                }
            }
        });
    });
}

// 更新虛擬鍵盤字母燈號狀態 (Green > Yellow > Gray)
function updateKeyColor(letter, status) {
    if (!letter) return;
    const lowerLetter = letter.toLowerCase();

    if (status !== "green" && status !== "yellow" && status !== "gray") {
        return;
    }

    const colorPriority = {
        green: 3,
        yellow: 2,
        gray: 1,
    };

    const currentStatus = keyStates[lowerLetter] || "";
    const currentPriority = colorPriority[currentStatus] || 0;
    const newPriority = colorPriority[status] || 0;

    if (newPriority > currentPriority) {
        keyStates[lowerLetter] = status;
        const button = document.querySelector(`.virtual-keyboard .key[data-key="${lowerLetter}"]`);
        if (button) {
            button.classList.remove("green", "yellow", "gray");
            button.classList.add(status);
        }
    }
}

function resetKeyboardColors() {
    keyStates = {};
    const keys = document.querySelectorAll(".virtual-keyboard .key");
    keys.forEach((key) => {
        key.classList.remove("green", "yellow", "gray");
    });
}

// --- 帳號註冊與登入 ---
async function register() {
    const u = document.getElementById("username").value;
    const p = document.getElementById("password").value;

    if (!u || !p) {
        setAuthMessage(t("auth.missingCredentials"), "error");
        return;
    }

    const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u, password: p }),
    });
    const data = await res.json();

    if (res.ok) {
        setAuthMessage(translateServerMessage(data.message), "success");
    } else {
        setAuthMessage(translateServerMessage(data.message), "error");
    }
}

function renderWelcomeMessage() {
    const welcome = document.getElementById("welcome-message");
    if (welcome && currentUser) {
        welcome.textContent = isGuest
            ? t("mode.welcomeGuest", { name: currentUser })
            : t("mode.welcomeBack", { name: currentUser });
    }
}

function enterMainLobby(username, guestFlag = false, adminFlag = false) {
    currentUser = username;
    isGuest = Boolean(guestFlag);
    isAdmin = Boolean(adminFlag);

    hideEl(document.getElementById("logo-section"));
    hideEl(document.getElementById("auth-section"));
    hideEl(document.getElementById("seo-intro-section"));
    showEl(document.getElementById("mode-selection-section"));

    renderWelcomeMessage();
    updateHeaderContext("mode-selection");
}

async function checkExistingSession() {
    try {
        const res = await fetch("/api/me");
        if (!res.ok) return;
        const data = await res.json();
        if (data.logged_in && data.username) {
            enterMainLobby(data.username, data.is_guest, data.is_admin);
        }
    } catch (e) {
        console.error("Session check error:", e);
    }
}

async function login() {
    const u = document.getElementById("username").value;
    const p = document.getElementById("password").value;

    if (!u || !p) {
        setAuthMessage(t("auth.missingCredentials"), "error");
        return;
    }

    const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u, password: p }),
    });
    const data = await res.json();

    if (res.ok) {
        setAuthMessage("", "success");

        // 同步更新後的登入 Session Cookie 至 Socket 連線
        socket.disconnect();
        socket.connect();

        enterMainLobby(data.username, data.is_guest, data.is_admin);
    } else {
        setAuthMessage(translateServerMessage(data.message), "error");
    }
}

async function guestLogin() {
    try {
        const res = await fetch("/api/guest_login", { method: "POST" });
        const data = await res.json();
        if (res.ok && data.username) {
            setAuthMessage("", "success");
            socket.disconnect();
            socket.connect();
            enterMainLobby(data.username, true, false);
        } else {
            setAuthMessage(
                data.message ? translateServerMessage(data.message) : t("auth.guestFailed"),
                "error"
            );
        }
    } catch (e) {
        setAuthMessage(t("auth.networkError"), "error");
    }
}

// --- 模式進入與房間管理 ---
function joinSinglePlayer() {
    if (!currentUser) return;

    isSinglePlayer = true;
    isBattleMode = false;
    currentGameMode = "single";
    currentRoom = "single_" + currentUser;

    socket.emit("join_single_player", { username: currentUser });

    hideEl(document.getElementById("mode-selection-section"));
    const gameSection = document.getElementById("game-section");
    if (gameSection) {
        gameSection.classList.remove("mode-multiplayer");
        gameSection.classList.add("mode-single");
        showEl(gameSection);
    }

    hideEl(document.getElementById("scoreboard-area"));
    hideEl(document.getElementById("timer-container"));
    hideEl(document.getElementById("battle-round-indicator"));
    hideEl(document.getElementById("private-draft-container"));
    hideEl(document.getElementById("battle-guess-log"));
    showEl(document.getElementById("single-player-stats"));

    if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);
    updateHeaderContext("game");
    initGrid();
}

function createRoom() {
    if (!currentUser) return;
    const roomInput = document.getElementById("create-room-id");
    const maxPlayersInput = document.getElementById("room-max-players");
    const privacyInput = document.getElementById("room-privacy");

    const roomId = roomInput ? roomInput.value.trim() : "";
    if (!roomId) {
        showToast(t("lobby.enterRoomId"));
        return;
    }

    const maxPlayers = maxPlayersInput ? parseInt(maxPlayersInput.value, 10) : 5;
    const isPrivate = privacyInput ? privacyInput.value === "private" : false;

    currentRoom = roomId;

    socket.emit("create_room", {
        room_id: roomId,
        username: currentUser,
        max_players: maxPlayers,
        is_private: isPrivate,
    });

    hideEl(document.getElementById("multiplayer-lobby-section"));
    showEl(document.getElementById("waiting-room-section"));
    hideEl(document.getElementById("frenzy-result-message"));

    const displayRoom = document.getElementById("display-room-id");
    if (displayRoom) displayRoom.textContent = roomId;
    updateHeaderContext("waiting-room");
}

function joinGame() {
    if (!currentUser) return;
    const roomInput = document.getElementById("room-id");
    currentRoom = roomInput ? roomInput.value.trim() : "";

    if (!currentRoom) {
        showToast(t("lobby.enterRoomId"));
        return;
    }

    socket.emit("join_game", { room_id: currentRoom, username: currentUser });

    hideEl(document.getElementById("multiplayer-lobby-section"));
    showEl(document.getElementById("waiting-room-section"));
    hideEl(document.getElementById("frenzy-result-message"));

    const displayRoom = document.getElementById("display-room-id");
    if (displayRoom) displayRoom.textContent = currentRoom;
    updateHeaderContext("waiting-room");
}

// --- 送出猜測 ---
function submitGuess() {
    let guess = "";
    if (isBattleMode) {
        if (draftCol !== 5) {
            const msg = t("game.needFiveLetters");
            setMessage(msg, "error");
            showToast(msg);
            shakeActiveRow();
            return;
        }
        for (let c = 0; c < 5; c++) {
            const cell = document.getElementById(`draft-cell-${c}`);
            guess += cell ? cell.textContent : "";
        }
    } else {
        if (currentCol !== 5) {
            const msg = t("game.needFiveLetters");
            setMessage(msg, "error");
            showToast(msg);
            shakeActiveRow();
            return;
        }
        for (let c = 0; c < 5; c++) {
            const cell = document.getElementById(`cell-${currentRow}-${c}`);
            guess += cell ? cell.textContent : "";
        }
    }

    socket.emit("submit_guess", {
        room_id: currentRoom,
        username: currentUser,
        guess: guess,
    });
}

// --- Socket.IO 事件處理 ---
socket.on("update_total_score", function (data) {
    const scoreEl = document.getElementById("my-total-score");
    if (scoreEl) scoreEl.textContent = data.total_score;
});

function renderScoreboard(players_data) {
    const scoreList = document.getElementById("score-list");
    if (!scoreList || !players_data) return;
    scoreList.innerHTML = "";

    const hasRemainingGuesses = Object.values(players_data).some(
        (p) => p && p.remaining_guesses !== undefined
    );
    if (hasRemainingGuesses) {
        isBattleMode = true;
    }

    const sortedPlayers = Object.entries(players_data).sort(
        (a, b) => b[1].score - a[1].score
    );

    sortedPlayers.forEach(([username, data], index) => {
        const row = document.createElement("div");
        row.className = "score-row" + (index === 0 && data.score > 0 ? " first-place" : "");

        const nameDiv = document.createElement("div");
        nameDiv.className = "player-name";

        let displayName = `${index + 1}. ${username}`;
        if (isBattleMode && data.guess_count !== undefined) {
            displayName = t("game.battleGuessCount", {
                name: displayName,
                count: data.guess_count,
            });
        }
        nameDiv.textContent = displayName;

        const scoreDiv = document.createElement("div");
        scoreDiv.className = "player-score";
        scoreDiv.textContent = `${data.score} ${t("game.scoreUnit")}`;

        row.appendChild(nameDiv);
        row.appendChild(scoreDiv);
        scoreList.appendChild(row);
    });

    if (isBattleMode && players_data[currentUser] !== undefined) {
        const myData = players_data[currentUser];
        lastDraftGuessCount = myData.guess_count !== undefined ? myData.guess_count : 0;

        const badge = document.getElementById("draft-remaining-badge");
        if (badge) {
            badge.textContent = t("game.draftCount", { count: lastDraftGuessCount });
            badge.className = "draft-badge";
        }

        const tip = document.getElementById("private-draft-tip");
        if (tip) {
            tip.innerHTML = t("game.draftTipHtml");
        }
    }
}

socket.on("update_scoreboard", function (players_data) {
    lastScoreboardData = players_data;
    renderScoreboard(players_data);
});

socket.on("guess_result", function (result) {
    const evaluatedRow = currentRow;
    const activeGeneration = gridGeneration;
    const isRoundEnding = Boolean(
        result.is_correct || result.guesses_exhausted || evaluatedRow + 1 >= 6
    );

    if (isRoundEnding) {
        isGameOver = true;
    } else {
        currentRow++;
        currentCol = 0;
    }

    result.details.forEach((charData, index) => {
        setTimeout(() => {
            if (gridGeneration !== activeGeneration) return;
            const cell = document.getElementById(`cell-${evaluatedRow}-${index}`);
            if (cell) {
                cell.className = `cell ${charData.status} flip`;
                const letter = cell.textContent;
                updateKeyColor(letter, charData.status);
            }
        }, index * 110);
    });

    const translatedMsg = translateServerMessage(result.message);

    if (result.is_correct) {
        setMessage(t("game.correctNext", { message: translatedMsg }), "success");
        showToast(translatedMsg, "correct", 1500);
        setTimeout(() => {
            if (gridGeneration === activeGeneration) initGrid();
        }, 1500);
    } else if (result.guesses_exhausted || evaluatedRow + 1 >= 6) {
        setMessage(t("game.exhaustedNext"), "error");
        showToast(t("game.exhaustedToast"), "default", 1500);
        setTimeout(() => {
            if (gridGeneration !== activeGeneration) return;
            if (!result.guesses_exhausted) {
                socket.emit("skip_word", { room_id: currentRoom, username: currentUser });
            }
            initGrid();
        }, 1500);
    } else {
        setMessage(translatedMsg, "neutral");
    }
});

socket.on("guess_error", function (data) {
    const translated = translateServerMessage(data.message);
    setMessage(translated, "error");
    showToast(translated);
    shakeActiveRow();
});

socket.on("admin_target_word", function (data) {
    const adminCard = document.getElementById("admin-cheat-card");
    const adminDisplay = document.getElementById("admin-target-display");
    if (adminCard && adminDisplay) {
        showEl(adminCard);
        adminDisplay.textContent = String(data.target || "").toUpperCase();
    }
});

function renderWaitingRoom(data) {
    const list = document.getElementById("waiting-players-list");
    if (!list || !data) return;
    list.innerHTML = "";

    data.players.forEach((p) => {
        const li = document.createElement("li");
        li.className = "waiting-player-item";

        const nameSpan = document.createElement("span");
        nameSpan.textContent = p;
        li.appendChild(nameSpan);

        if (p === data.host) {
            const badge = document.createElement("span");
            badge.className = "host-badge";
            badge.textContent = t("waiting.hostBadge");
            li.appendChild(badge);
        }

        list.appendChild(li);
    });

    const isHost = currentUser === data.host;
    const select = document.getElementById("game-mode-select");
    const btnStart = document.getElementById("btn-start-game");
    const msg = document.getElementById("host-message");

    if (isHost) {
        if (select) select.disabled = false;
        showEl(btnStart);
        hideEl(msg);
    } else {
        if (select) select.disabled = true;
        hideEl(btnStart);
        showEl(msg);
    }
}

socket.on("update_waiting_room", function (data) {
    lastWaitingRoomData = data;
    renderWaitingRoom(data);
});

function startGame() {
    const select = document.getElementById("game-mode-select");
    const mode = select ? select.value : "frenzy";
    socket.emit("start_multiplayer_game", {
        room_id: currentRoom,
        username: currentUser,
        mode: mode,
    });
}

socket.on("game_started", function (data) {
    currentGameMode = data.mode || "frenzy";
    hideEl(document.getElementById("waiting-room-section"));
    const gameSection = document.getElementById("game-section");
    if (gameSection) {
        gameSection.classList.remove("mode-single");
        gameSection.classList.add("mode-multiplayer");
        showEl(gameSection);
    }

    showEl(document.getElementById("scoreboard-area"));
    hideEl(document.getElementById("single-player-stats"));
    hideEl(document.getElementById("frenzy-result-message"));
    updateHeaderContext("game");

    if (data.mode === "battle") {
        isBattleMode = true;
        showEl(document.getElementById("battle-round-indicator"));
        showEl(document.getElementById("private-draft-container"));
        showEl(document.getElementById("battle-guess-log"));
        const roundSpan = document.getElementById("battle-current-round");
        if (roundSpan) roundSpan.textContent = data.current_round || 1;
    } else {
        isBattleMode = false;
        hideEl(document.getElementById("battle-round-indicator"));
        hideEl(document.getElementById("private-draft-container"));
        hideEl(document.getElementById("battle-guess-log"));
    }

    if ((data.mode === "frenzy" || data.mode === "battle") && data.end_time) {
        startCountdownTimer(data.mode, data.end_time);
    } else {
        hideEl(document.getElementById("timer-container"));
        if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);
    }

    initGrid();
});

function startCountdownTimer(mode, endTime) {
    if (!endTime) return;

    const timerTitle = document.getElementById("timer-title");
    if (timerTitle) {
        timerTitle.textContent = mode === "battle" ? t("game.timerRoundLeft") : t("game.timerLeft");
    }

    showEl(document.getElementById("timer-container"));

    const tick = () => {
        const now = Date.now();
        frenzyTimeLeft = Math.max(0, Math.floor((endTime - now) / 1000));
        updateTimerUI();
        if (frenzyTimeLeft <= 0) {
            clearInterval(frenzyTimerInterval);
        }
    };

    tick();
    if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);
    frenzyTimerInterval = setInterval(tick, 1000);
}

function updateTimerUI() {
    const m = Math.floor(frenzyTimeLeft / 60).toString().padStart(2, "0");
    const s = (frenzyTimeLeft % 60).toString().padStart(2, "0");
    const timerEl = document.getElementById("frenzy-timer");
    if (!timerEl) return;

    timerEl.textContent = `${m}:${s}`;
    if (frenzyTimeLeft <= 30) {
        timerEl.classList.add("timer-urgent");
    } else {
        timerEl.classList.remove("timer-urgent");
    }
}

socket.on("frenzy_game_over", function (data) {
    if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);

    let maxScore = -1;
    let winners = [];
    for (const [user, info] of Object.entries(data.players)) {
        if (info.score > maxScore) {
            maxScore = info.score;
            winners = [user];
        } else if (info.score === maxScore) {
            winners.push(user);
        }
    }

    const resultBox = document.getElementById("frenzy-result-message");
    const resultTitle = document.getElementById("result-title");
    const winnersText = document.getElementById("frenzy-winners-text");

    if (resultBox && resultTitle && winnersText) {
        showEl(resultBox);
        resultTitle.textContent = t("waiting.frenzyOverTitle");
        winnersText.textContent = t("waiting.frenzyWinners", {
            winners: winners.join(", "),
            score: maxScore,
        });
    }

    hideEl(document.getElementById("game-section"));
    hideEl(document.getElementById("timer-container"));
    hideEl(document.getElementById("admin-cheat-card"));
    showEl(document.getElementById("waiting-room-section"));
    updateHeaderContext("waiting-room");
});

socket.on("frenzy_player_scored", function (data) {
    showFrenzyScoreToast(data.username);
});

socket.on("join_error", function (data) {
    showToast(translateServerMessage(data.message));
    currentRoom = "";
    hideEl(document.getElementById("waiting-room-section"));
    showEl(document.getElementById("multiplayer-lobby-section"));
    updateHeaderContext("multiplayer-lobby");
});

// --- 大亂鬥事件監聽器 ---
socket.on("battle_update_grid", function (data) {
    if (data.new_guess) {
        showBattleGuessToast(
            data.new_guess.username,
            data.new_guess.word,
            data.new_guess.is_correct
        );
    }

    const guesses = data.guesses || [];
    const neededRows = isBattleMode
        ? Math.max(6, Math.ceil((guesses.length + 1) / 2) * 2)
        : 6;

    const grid = document.getElementById("wordle-grid");
    if (grid) {
        grid.innerHTML = "";
        for (let r = 0; r < neededRows; r++) {
            for (let c = 0; c < 5; c++) {
                const cell = document.createElement("div");
                cell.className = "cell";
                cell.id = `cell-${r}-${c}`;
                grid.appendChild(cell);
            }
        }
    }

    resetKeyboardColors();

    const latestRowIndex = guesses.length - 1;
    guesses.forEach((g, r) => {
        const isLatestRow = r === latestRowIndex;
        g.details.forEach((charData, c) => {
            const cell = document.getElementById(`cell-${r}-${c}`);
            if (cell) {
                cell.textContent = String(charData.letter || "").toUpperCase();
                cell.setAttribute("data-state", "filled");
                if (isLatestRow) {
                    cell.className = `cell ${charData.status} flip`;
                    cell.style.animationDelay = `${c * 70}ms`;
                } else {
                    cell.className = `cell ${charData.status}`;
                }
                updateKeyColor(charData.letter, charData.status);
            }
        });
    });

    currentRow = guesses.length;

    const wrapper = document.getElementById("wordle-grid-wrapper");
    if (wrapper) {
        setTimeout(() => {
            wrapper.scrollTop = wrapper.scrollHeight;
        }, 50);
    }

    const logContainer = document.getElementById("battle-guess-log");
    const logList = document.getElementById("battle-guess-log-list");
    if (logContainer && logList) {
        showEl(logContainer);
        logList.innerHTML = "";
        guesses.forEach((g, index) => {
            const item = document.createElement("div");
            item.className = "guess-log-item";

            const wordSpan = document.createElement("span");
            wordSpan.className = "guess-log-word";
            wordSpan.textContent = `${index + 1}. ${String(g.word || "").toUpperCase()}`;

            const userSpan = document.createElement("span");
            userSpan.className = "guess-log-user";
            userSpan.textContent = g.username;

            item.appendChild(wordSpan);
            item.appendChild(userSpan);
            logList.appendChild(item);
        });
        logList.scrollTop = logList.scrollHeight;
    }

    if (data.new_guess && data.new_guess.username === currentUser) {
        clearDraft();
    }
});

socket.on("battle_round_over", function (data) {
    isGameOver = true;
    if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);
    if (roundCountdownInterval) clearInterval(roundCountdownInterval);

    const winMsg = data.winner
        ? t("game.battleRoundWinner", { winner: data.winner })
        : t("game.battleRoundDraw");
    const answerText = String(data.target || "").toUpperCase();

    setMessage(
        t("game.battleRoundAnswer", {
            msg: winMsg,
            answer: answerText,
            seconds: data.next_round_delay,
        }),
        data.winner ? "success" : "info"
    );

    let secondsLeft = data.next_round_delay - 1;
    roundCountdownInterval = setInterval(() => {
        if (secondsLeft > 0) {
            setMessage(
                t("game.battleRoundAnswer", {
                    msg: winMsg,
                    answer: answerText,
                    seconds: secondsLeft,
                }),
                data.winner ? "success" : "info"
            );
            secondsLeft--;
        } else {
            clearInterval(roundCountdownInterval);
        }
    }, 1000);
});

socket.on("battle_next_round", function (data) {
    if (roundCountdownInterval) clearInterval(roundCountdownInterval);
    isGameOver = false;

    const roundSpan = document.getElementById("battle-current-round");
    if (roundSpan) {
        roundSpan.textContent = data.current_round;
    }
    if (data.end_time) {
        startCountdownTimer("battle", data.end_time);
    }
    initGrid();
});

socket.on("battle_game_over", function (data) {
    if (roundCountdownInterval) clearInterval(roundCountdownInterval);
    if (frenzyTimerInterval) clearInterval(frenzyTimerInterval);
    isGameOver = true;
    isBattleMode = false;

    hideEl(document.getElementById("game-section"));
    hideEl(document.getElementById("timer-container"));
    hideEl(document.getElementById("battle-round-indicator"));
    hideEl(document.getElementById("private-draft-container"));
    hideEl(document.getElementById("battle-guess-log"));
    hideEl(document.getElementById("admin-cheat-card"));
    showEl(document.getElementById("waiting-room-section"));
    updateHeaderContext("waiting-room");

    const resultBox = document.getElementById("frenzy-result-message");
    const resultTitle = document.getElementById("result-title");
    const winnersText = document.getElementById("frenzy-winners-text");

    if (resultBox && resultTitle && winnersText) {
        showEl(resultBox);
        resultTitle.textContent = t("waiting.battleOverTitle");
        winnersText.innerHTML = "";

        const summary = document.createElement("div");
        summary.textContent = t("waiting.battleChampion", {
            winners: (data.winners || []).join(", "),
        });
        winnersText.appendChild(summary);

        const ul = document.createElement("ul");
        ul.className = "result-score-list";
        Object.entries(data.final_scores || {}).forEach(([user, info]) => {
            const li = document.createElement("li");
            li.textContent = t("waiting.scoreLine", { user, score: info.score });
            ul.appendChild(li);
        });
        winnersText.appendChild(ul);
    }
});

// --- 排行榜 Modal 邏輯 ---
function openLeaderboard() {
    const modal = document.getElementById("leaderboard-section");
    if (modal) modal.classList.add("open");
    fetchLeaderboard("total_score");
}

function closeLeaderboard() {
    const modal = document.getElementById("leaderboard-section");
    if (modal) modal.classList.remove("open");
}

function renderLeaderboardList(type, data) {
    const list = document.getElementById("leaderboard-list");
    if (!list) return;
    list.innerHTML = "";

    if (!data || data.length === 0) {
        const empty = document.createElement("p");
        empty.className = "history-empty";
        empty.textContent = t("lb.empty");
        list.appendChild(empty);
        return;
    }

    const unit =
        type === "frenzy_wins" || type === "battle_wins"
            ? ` ${t("game.winUnit")}`
            : ` ${t("game.scoreUnit")}`;
    data.forEach((p, index) => {
        const row = document.createElement("div");
        row.className = "score-row" + (index === 0 && p.score > 0 ? " first-place" : "");

        const nameDiv = document.createElement("div");
        nameDiv.className = "player-name";
        nameDiv.textContent = `#${index + 1} ${p.username}`;

        const scoreDiv = document.createElement("div");
        scoreDiv.className = "player-score";
        scoreDiv.textContent = p.score + unit;

        row.appendChild(nameDiv);
        row.appendChild(scoreDiv);
        list.appendChild(row);
    });
}

async function fetchLeaderboard(type) {
    lastLeaderboardType = type;
    const tabMap = {
        total_score: document.getElementById("btn-lb-total"),
        frenzy_wins: document.getElementById("btn-lb-frenzy"),
        battle_wins: document.getElementById("btn-lb-battle"),
    };

    Object.entries(tabMap).forEach(([key, btn]) => {
        if (!btn) return;
        if (key === type) {
            btn.classList.add("active");
        } else {
            btn.classList.remove("active");
        }
    });

    const res = await fetch(`/api/leaderboard?type=${encodeURIComponent(type)}`);
    const data = await res.json();
    lastLeaderboardData = data;
    renderLeaderboardList(type, data);
}

// --- 帳號資訊 Modal 邏輯 ---
function switchHistoryTab(tab) {
    currentHistoryTab = tab;
    const btnFrenzy = document.getElementById("btn-hist-frenzy");
    const btnBattle = document.getElementById("btn-hist-battle");
    const frenzyContainer = document.getElementById("frenzy-history-container");
    const battleContainer = document.getElementById("battle-history-container");

    if (tab === "frenzy") {
        if (btnFrenzy) btnFrenzy.classList.add("active");
        if (btnBattle) btnBattle.classList.remove("active");
        showEl(frenzyContainer);
        hideEl(battleContainer);
    } else {
        if (btnFrenzy) btnFrenzy.classList.remove("active");
        if (btnBattle) btnBattle.classList.add("active");
        hideEl(frenzyContainer);
        showEl(battleContainer);
    }
}

function renderAccountData(data) {
    if (!data || data.status !== "success") return;
    const totalEl = document.getElementById("acc-total-score");
    const frenzyEl = document.getElementById("acc-frenzy-wins");
    const battleEl = document.getElementById("acc-battle-wins");

    if (totalEl) totalEl.textContent = data.total_score;
    if (frenzyEl) frenzyEl.textContent = data.frenzy_wins;
    if (battleEl) battleEl.textContent = data.battle_wins || 0;

    renderHistoryList(
        document.getElementById("acc-recent-games"),
        data.recent_games
    );
    renderHistoryList(
        document.getElementById("acc-recent-battle-games"),
        data.recent_battle_games
    );
}

async function openAccountInfo() {
    if (!currentUser) return;

    const modal = document.getElementById("account-info-section");
    if (modal) modal.classList.add("open");

    const guestBanner = document.getElementById("guest-account-banner");
    const statsCard = document.getElementById("account-stats-card");
    if (isGuest) {
        showEl(guestBanner);
        hideEl(statsCard);
        return;
    }

    hideEl(guestBanner);
    showEl(statsCard);

    switchHistoryTab("frenzy");

    const res = await fetch(
        `/api/account_info?username=${encodeURIComponent(currentUser)}`
    );
    const data = await res.json();

    if (data.status === "success") {
        lastAccountData = data;
        renderAccountData(data);
    }
}

function renderHistoryList(container, games) {
    if (!container) return;
    container.innerHTML = "";

    if (!games || games.length === 0) {
        const empty = document.createElement("p");
        empty.className = "history-empty";
        empty.textContent = t("acc.empty");
        container.appendChild(empty);
        return;
    }

    games.forEach((g) => {
        container.appendChild(createRecentGameRow(g));
    });
}

function createRecentGameRow(g) {
    const row = document.createElement("div");
    row.className = g.is_win ? "history-row history-win" : "history-row history-loss";

    const leftDiv = document.createElement("div");
    leftDiv.className = "history-meta";

    const scoreSpan = document.createElement("span");
    scoreSpan.className = "history-score";
    scoreSpan.textContent = `${g.score} ${t("game.scoreUnit")}`;

    const dateSpan = document.createElement("span");
    dateSpan.className = "history-date";
    dateSpan.textContent = g.date;

    leftDiv.appendChild(scoreSpan);
    leftDiv.appendChild(dateSpan);

    const rightDiv = document.createElement("div");
    rightDiv.className = "history-badge";
    rightDiv.textContent = g.is_win ? t("acc.win") : t("acc.loss");

    row.appendChild(leftDiv);
    row.appendChild(rightDiv);
    return row;
}

function closeAccountInfo() {
    const modal = document.getElementById("account-info-section");
    if (modal) modal.classList.remove("open");
}

// --- 多人連線大廳導覽邏輯 ---
function openMultiplayerLobby() {
    hideEl(document.getElementById("mode-selection-section"));
    showEl(document.getElementById("multiplayer-lobby-section"));
    updateHeaderContext("multiplayer-lobby");

    const createInput = document.getElementById("create-room-id");
    if (createInput) {
        createInput.value = "";
        createInput.focus();
    }
    const joinInput = document.getElementById("room-id");
    if (joinInput) {
        joinInput.value = "";
    }

    socket.emit("get_rooms_list");
}

function closeMultiplayerLobby() {
    hideEl(document.getElementById("multiplayer-lobby-section"));
    showEl(document.getElementById("mode-selection-section"));
    updateHeaderContext("mode-selection");
}

// --- 公開房間列表更新 ---
function renderRoomsList(rooms) {
    const roomsList = document.getElementById("available-rooms-list");
    if (!roomsList) return;

    roomsList.innerHTML = "";

    if (!rooms || rooms.length === 0) {
        const emptyDiv = document.createElement("div");
        emptyDiv.className = "room-list-empty";
        emptyDiv.textContent = t("lobby.roomsEmpty");
        roomsList.appendChild(emptyDiv);
        return;
    }

    rooms.forEach((room) => {
        const card = document.createElement("div");
        card.className = "room-card";

        const infoDiv = document.createElement("div");
        infoDiv.className = "room-info";

        const titleText = document.createElement("span");
        titleText.className = "room-title-text";
        titleText.textContent = t("lobby.roomTitle", { id: room.room_id });
        infoDiv.appendChild(titleText);

        const detailsDiv = document.createElement("div");
        detailsDiv.className = "room-details";

        const hostSpan = document.createElement("span");
        hostSpan.textContent = t("lobby.roomHost", { host: room.host });

        const playersSpan = document.createElement("span");
        playersSpan.textContent = t("lobby.roomPlayers", {
            count: room.player_count,
            max: room.max_players,
        });

        detailsDiv.appendChild(hostSpan);
        detailsDiv.appendChild(playersSpan);
        infoDiv.appendChild(detailsDiv);
        card.appendChild(infoDiv);

        const statusContainer = document.createElement("div");
        statusContainer.className = "room-status-container";

        const badge = document.createElement("span");
        const btn = document.createElement("button");
        btn.type = "button";

        if (room.is_playing) {
            badge.className = "room-badge room-badge-playing";
            badge.textContent = t("lobby.statusPlaying");

            btn.className = "room-join-btn btn-disabled";
            btn.disabled = true;
            btn.textContent = t("lobby.statusPlaying");
        } else {
            badge.className = "room-badge room-badge-waiting";
            badge.textContent = t("lobby.statusWaiting");

            btn.className = "room-join-btn";
            btn.textContent = t("lobby.joinAction");
            btn.onclick = function () {
                const input = document.getElementById("room-id");
                if (input) {
                    input.value = room.room_id;
                    joinGame();
                }
            };
        }

        statusContainer.appendChild(badge);
        statusContainer.appendChild(btn);
        card.appendChild(statusContainer);

        roomsList.appendChild(card);
    });
}

socket.on("update_rooms_list", function (rooms) {
    lastRoomsList = rooms;
    renderRoomsList(rooms);
});

// 切換語系時同步更新動態渲染區塊
window.onLanguageChange = function () {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    applyTheme(isDark ? "dark" : "light");
    renderWelcomeMessage();

    const timerTitle = document.getElementById("timer-title");
    if (timerTitle) {
        timerTitle.textContent =
            currentGameMode === "battle" ? t("game.timerRoundLeft") : t("game.timerLeft");
    }

    const badge = document.getElementById("draft-remaining-badge");
    if (badge) {
        badge.textContent = t("game.draftCount", { count: lastDraftGuessCount });
    }

    if (lastRoomsList !== null) renderRoomsList(lastRoomsList);
    if (lastWaitingRoomData !== null) renderWaitingRoom(lastWaitingRoomData);
    if (lastScoreboardData !== null) renderScoreboard(lastScoreboardData);
    if (lastLeaderboardData !== null) {
        renderLeaderboardList(lastLeaderboardType, lastLeaderboardData);
    }
    if (lastAccountData !== null && !isGuest) {
        renderAccountData(lastAccountData);
    }
};

// --- 啟動初始化 ---
initLanguage();
initTheme();
initVirtualKeyboard();
initInputShortcuts();
updateHeaderContext("auth");
checkExistingSession();
