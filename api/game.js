import crypto from "crypto";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getDatabase, ref, set, get, update } from "firebase/database";

const firebaseConfig = {
    apiKey: process.env.FIREBASE_API_KEY,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN,
    databaseURL: process.env.FIREBASE_DATABASE_URL,
    projectId: process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.FIREBASE_APP_ID
};

const WEAPONS_POOL = [
    "มีดปลอกผลไม้", "ยาพิษ", "ปืนพก", "เชือกผ้า", "ค้อนเหล็ก",
    "ไม้หน้าสาม", "สายไฟ", "หมอนหนุน", "อิฐบล็อก", "ขวานจาม",
    "มีดทำครัว", "กรรไกรโลหะ", "ท่อเหล็ก", "เข็มฉีดยา", "ประแจ",
    "แก้วแตก", "ไม้กอล์ฟ", "สายรัดพลาสติก", "สารเคมีกัดกร่อน", "ไม้เบสบอล",
    "มีดพับ", "สายเคเบิล", "เหล็กงัด", "ขวดแก้ว", "ไม้เทนนิส",
    "กรรไกรตัดกิ่ง", "ค้อนยาง", "โซ่เหล็ก", "ไม้คิว", "มีดโกน",
    "สายพาน", "ก้อนหิน", "ไม้พาย", "เหล็กแหลม", "ตะขอเหล็ก",
    "ไม้กวาด"
];

const CLUES_POOL = [
    "รอยเลือด", "จดหมาย", "เส้นผม", "ไดอารี่", "นาฬิกาข้อมือ",
    "แหวนทอง", "ลิปสติก", "ขวดเหล้า", "ก้นบุหรี่", "แก้วกาแฟ",
    "รอยนิ้วมือ", "กุญแจรถ", "โทรศัพท์มือถือ", "ใบเสร็จรับเงิน", "คราบเขม่า",
    "กระเป๋าตังค์", "ผ้าเช็ดหน้า", "เศษผ้า", "รอยเท้า", "บัตรประจำตัว",
    "รูปถ่าย", "สร้อยคอ", "แว่นตา", "ถุงมือ", "ไฟแช็ก",
    "ตั๋วเครื่องบิน", "เหรียญที่ระลึก", "คราบน้ำมัน", "กระดุมเสื้อ", "ร่มพับ",
    "สมุดบัญชี", "การ์ดเมมโมรี่", "พวงกุญแจ", "เข็มกลัด", "คราบสี",
    "ใบปลิว"
];

const CASE_MODIFIERS = [
    "ฆาตกรต้องทำตัวเหมือนผู้บริสุทธิ์ระดับสูงสุด",
    "คำใบ้เน้นไปที่ความสัมพันธ์หรือแรงจูงใจแฝง",
    "หลักฐานลวงอาจหลอกให้ทีมสืบสวนจับผิดตัวได้ง่ายขึ้น",
    "ทุกร่องรอยบนที่เกิดเหตุมีความหมายซ่อนอยู่",
    "จุดสังเกตสำคัญอยู่ที่พฤติกรรมช่วงก่อนเกิดเหตุไม่นาน",
    "ของกลางบางชิ้นอาจดูธรรมดาแต่เชื่อมโยงกับตัวตนของผู้ต้องสงสัย",
    "คำใบ้แรกอาจไม่ได้ชี้ตรงๆ แต่ช่วยตัดตัวเลือกที่ผิดออกได้",
    "บรรยากาศรอบตัวผู้ตายบอกใบ้เหตุการณ์ได้มากกว่าที่เห็น",
    "รายละเอียดเล็กน้อยอาจเป็นกุญแจสำคัญในการจับพิรุธ",
    "ห้ามมองข้ามความขัดแย้งเก่าที่ซ่อนอยู่ใต้พรม"
];

const EMPTY_SELECTIONS = {
    location: "",
    cause: "",
    body: "",
    motive: ""
};

const DEFAULT_MAX_AGE_MS = 3 * 60 * 60 * 1000;

function getRandomItems(pool, count) {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, Math.min(count, copy.length));
}

function pickRandomItem(list) {
    return list[Math.floor(Math.random() * list.length)];
}

function createToken() {
    return crypto.randomBytes(16).toString("hex");
}

function isValidPlayerToken(players, playerName, playerToken) {
    if (!players || !playerName || !playerToken) return false;
    const target = players[playerName];
    return Boolean(target && target.token && target.token === playerToken);
}

export default async function handler(req, res) {
    const allowedOrigins = [
        "https://apisak2540c-rgb.github.io",
        "https://cs-flies.vercel.app",
        "http://localhost:3000",
        "http://127.0.0.1:5500"
    ];
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
    }

    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
        "Access-Control-Allow-Headers",
        "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization"
    );
    res.setHeader("Vary", "Origin");

    if (req.method === "OPTIONS") {
        return res.status(200).end();
    }

    if (origin && !allowedOrigins.includes(origin)) {
        return res.status(403).json({ error: "Origin not allowed" });
    }

    let bodyData = req.body;
    if (typeof bodyData === "string" && bodyData.trim() !== "") {
        try {
            bodyData = JSON.parse(bodyData);
        } catch (e) {
            return res.status(400).json({ error: "Invalid JSON body" });
        }
    }

    if (!bodyData || typeof bodyData !== "object") bodyData = {};

    const {
        action,
        roomId,
        playerName,
        playerToken,
        weapon,
        clue,
        decoyClue,
        decoyOwner,
        tileId,
        option,
        targetPlayer,
        accusedWeapon,
        accusedClue,
        maxAgeMinutes
    } = bodyData;

    let db;
    try {
        const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
        db = getDatabase(app);
    } catch (err) {
        return res.status(500).json({ error: "Database Connection Error: " + err.message });
    }

    try {
        if (action === "cleanupOldRooms") {
            if (!roomId || typeof roomId !== "string" || !isValidPlayerToken(players, playerName, playerToken)) {
                return res.status(200).json({ error: "ไม่ได้รับอนุญาตให้ล้างห้องเก่า" });
            }

            const hostName = currentRoom.host || Object.keys(players || {})[0];
            if (playerName !== hostName) {
                return res.status(200).json({ error: "เฉพาะหัวหน้าห้องเท่านั้นที่ล้างห้องเก่าได้" });
            }

            const minAgeMs = 30 * 60 * 1000; // ขั้นต่ำ 30 นาที
            const parsedMinutes = Number(maxAgeMinutes);
            const requestedMs =
                Number.isFinite(parsedMinutes) && parsedMinutes > 0
                    ? parsedMinutes * 60 * 1000
                    : DEFAULT_MAX_AGE_MS;
            const maxAgeMs = Math.max(requestedMs, minAgeMs);

            const roomsRef = ref(db, "csfiles_rooms");
            const roomsSnap = await get(roomsRef);
            const roomsData = roomsSnap.val() || {};
            const now = Date.now();
            const removedRooms = [];

            for (const [rId, rData] of Object.entries(roomsData)) {
                if (rId === safeRoomId) continue; // ไม่ลบห้องปัจจุบันที่กำลังใช้งาน
                const lastActive = typeof rData?.updatedAt === "number" ? rData.updatedAt : 0;
                if (!lastActive || now - lastActive > maxAgeMs) {
                    await set(ref(db, `csfiles_rooms/${rId}`), null);
                    removedRooms.push(rId);
                }
            }

            return res.status(200).json({
                success: true,
                removedCount: removedRooms.length,
                removedRooms
            });
        }

        if (!roomId || typeof roomId !== "string") {
            return res.status(400).json({ error: "Missing roomId" });
        }

        const safeRoomId = roomId.trim().replace(/[.#$[\]/]/g, "_");
        if (!safeRoomId) {
            return res.status(200).json({ error: "รหัสห้องไม่ถูกต้อง" });
        }

        const roomPath = `csfiles_rooms/${safeRoomId}`;
        const roomRef = ref(db, roomPath);

        if (action === "join") {
            if (!playerName || typeof playerName !== "string") {
                return res.status(200).json({ error: "กรุณากรอกชื่อเล่น" });
            }

            const safePlayerName = playerName.trim().replace(/[.#$[\]/]/g, "_");
            if (!safePlayerName) {
                return res.status(200).json({ error: "ชื่อเล่นไม่ถูกต้อง" });
            }

            const now = Date.now();
            const snapshot = await get(roomRef);
            const data = snapshot.val();

            if (!data) {
                const newToken = createToken();
                const initialRoom = {
                    status: "lobby",
                    host: safePlayerName,
                    forensic: safePlayerName,
                    murderer: "",
                    weapon: "",
                    clue: "",
                    decoyClue: "",
                    decoyOwner: "",
                    winner: "",
                    round: 1,
                    forensicChangesLeft: 2,
                    caseModifier: pickRandomItem(CASE_MODIFIERS),
                    selections: { ...EMPTY_SELECTIONS },
                    caseLogs: [`เปิดห้องสืบสวน ${safeRoomId} โดย ${safePlayerName}`],
                    scores: { [safePlayerName]: 0 },
                    updatedAt: now,
                    players: {
                        [safePlayerName]: {
                            name: safePlayerName,
                            token: newToken,
                            status: "waiting",
                            role: "",
                            weapons: [],
                            clues: [],
                            hasAccused: false
                        }
                    }
                };
                await set(roomRef, initialRoom);
                return res.status(200).json({
                    success: true,
                    playerToken: newToken,
                    reconnected: false,
                    normalizedRoomId: safeRoomId,
                    normalizedPlayerName: safePlayerName
                });
            }

            const existingPlayers = data.players || {};
            const currentPlayer = existingPlayers[safePlayerName];

            if (currentPlayer && currentPlayer.token) {
                if (playerToken && playerToken === currentPlayer.token) {
                    const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];
                    logs.push(`🔄 ${safePlayerName} เชื่อมต่อกลับเข้าห้องสืบสวนอีกครั้ง`);
                    await update(roomRef, {
                        caseLogs: logs.slice(-25),
                        updatedAt: now
                    });
                    return res.status(200).json({
                        success: true,
                        playerToken: currentPlayer.token,
                        reconnected: true,
                        gameStatus: data.status,
                        normalizedRoomId: safeRoomId,
                        normalizedPlayerName: safePlayerName
                    });
                }
                return res.status(200).json({ error: "ชื่อนี้ถูกใช้งานในห้องนี้แล้ว กรุณาใช้ชื่ออื่น" });
            }

            const assignedToken = createToken();
            const existingScores = data.scores || {};
            const currentScore = typeof existingScores[safePlayerName] === "number" ? existingScores[safePlayerName] : 0;

            await update(ref(db, `${roomPath}/scores`), { [safePlayerName]: currentScore });
            await update(ref(db, `${roomPath}/players/${safePlayerName}`), {
                name: safePlayerName,
                token: assignedToken,
                status: data.status === "lobby" ? "waiting" : "playing",
                role: currentPlayer?.role || "",
                weapons: currentPlayer?.weapons || [],
                clues: currentPlayer?.clues || [],
                hasAccused: Boolean(currentPlayer?.hasAccused)
            });
            await update(roomRef, { updatedAt: now });

            return res.status(200).json({
                success: true,
                playerToken: assignedToken,
                reconnected: Boolean(currentPlayer),
                normalizedRoomId: safeRoomId,
                normalizedPlayerName: safePlayerName
            });
        }

        if (action === "getRoom") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data) return res.status(200).json({ status: "none" });

            const rawPlayers = data.players || {};
            const authenticated = isValidPlayerToken(rawPlayers, playerName, playerToken);
            const requesterRole = authenticated ? rawPlayers[playerName].role : "";

            const canSeeSecret =
                data.status === "ended" ||
                (authenticated && (requesterRole === "murderer" || requesterRole === "forensic" || data.forensic === playerName));

            const sanitizedPlayers = {};
            Object.keys(rawPlayers).forEach(p => {
                const info = rawPlayers[p] || {};
                sanitizedPlayers[p] = {
                    name: info.name || p,
                    status: info.status || "waiting",
                    role: authenticated ? (info.role || "") : "",
                    weapons: info.weapons || [],
                    clues: info.clues || [],
                    hasAccused: Boolean(info.hasAccused)
                };
            });

            return res.status(200).json({
                status: data.status,
                host: data.host || Object.keys(rawPlayers)[0] || "",
                forensic: data.forensic || "",
                winner: data.winner || "",
                round: data.round || 1,
                forensicChangesLeft: typeof data.forensicChangesLeft === "number" ? data.forensicChangesLeft : 2,
                caseModifier: data.caseModifier || CASE_MODIFIERS[0],
                selections: { ...EMPTY_SELECTIONS, ...(data.selections || {}) },
                caseLogs: Array.isArray(data.caseLogs) ? data.caseLogs : [],
                scores: data.scores || {},
                updatedAt: data.updatedAt || 0,
                players: sanitizedPlayers,
                murderer: canSeeSecret ? data.murderer : "",
                weapon: canSeeSecret ? data.weapon : "",
                clue: canSeeSecret ? data.clue : "",
                decoyClue: canSeeSecret ? (data.decoyClue || "") : "",
                decoyOwner: canSeeSecret ? (data.decoyOwner || "") : ""
            });
        }

        if (action === "startGame") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || !data.players) {
                return res.status(200).json({ error: "Room not found" });
            }

            if (!isValidPlayerToken(data.players, playerName, playerToken)) {
                return res.status(200).json({ error: "ไม่ได้รับอนุญาตให้เริ่มเกม" });
            }

            const hostName = data.host || Object.keys(data.players)[0];
            if (playerName !== hostName) {
                return res.status(200).json({ error: "เฉพาะหัวหน้าห้องเท่านั้นที่เริ่มเกมได้" });
            }

            const playerNames = Object.keys(data.players);
            if (playerNames.length < 3) {
                return res.status(200).json({ error: "ต้องมีผู้เล่นอย่างน้อย 3 คนขึ้นไปจึงจะเริ่มเกมได้" });
            }

            const forensicName = data.forensic && playerNames.includes(data.forensic)
                ? data.forensic
                : playerNames[0];

            const murdererCandidates = playerNames.filter(p => p !== forensicName);
            const murdererName = pickRandomItem(murdererCandidates);
            const modifier = pickRandomItem(CASE_MODIFIERS);

            const scores = { ...(data.scores || {}) };
            const playersUpdate = {};
            playerNames.forEach(p => {
                if (typeof scores[p] !== "number") scores[p] = 0;
                const isForensic = p === forensicName;
                const isMurderer = p === murdererName;
                playersUpdate[p] = {
                    name: p,
                    token: data.players[p].token,
                    status: "playing",
                    role: isMurderer ? "murderer" : (isForensic ? "forensic" : "investigator"),
                    weapons: isForensic ? [] : getRandomItems(WEAPONS_POOL, 4),
                    clues: isForensic ? [] : getRandomItems(CLUES_POOL, 4),
                    hasAccused: false
                };
            });

            const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];
            logs.push(`เริ่มคดีรอบที่ 1 — เงื่อนไขคดี: ${modifier}`);

            await update(roomRef, {
                status: "murderer_select",
                host: hostName,
                forensic: forensicName,
                murderer: murdererName,
                weapon: "",
                clue: "",
                decoyClue: "",
                decoyOwner: "",
                winner: "",
                round: 1,
                forensicChangesLeft: 2,
                caseModifier: modifier,
                selections: { ...EMPTY_SELECTIONS },
                caseLogs: logs.slice(-25),
                scores,
                updatedAt: Date.now(),
                players: playersUpdate
            });

            return res.status(200).json({ success: true });
        }

        if (action === "selectCrime") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "murderer_select") {
                return res.status(200).json({ error: "Invalid game phase" });
            }
            if (!isValidPlayerToken(data.players, playerName, playerToken) || playerName !== data.murderer) {
                return res.status(200).json({ error: "เฉพาะฆาตกรเท่านั้นที่เลือกแผนคดีได้" });
            }

            const murdererCards = data.players?.[playerName] || {};
            const validWeapon = (murdererCards.weapons || []).includes(weapon);
            const validClue = (murdererCards.clues || []).includes(clue);
            if (!validWeapon || !validClue) {
                return res.status(200).json({ error: "กรุณาเลือกอาวุธและหลักฐานจริงให้ถูกต้อง" });
            }

            let savedDecoyClue = "";
            let savedDecoyOwner = "";
            if (decoyClue) {
                if (!decoyOwner || decoyOwner === data.murderer || decoyOwner === data.forensic) {
                    return res.status(200).json({ error: "หลักฐานลวงต้องเลือกจากการ์ดในมือผู้เล่นอื่น" });
                }
                const ownerPlayer = data.players?.[decoyOwner];
                if (!ownerPlayer || !(ownerPlayer.clues || []).includes(decoyClue)) {
                    return res.status(200).json({ error: "ไม่พบหลักฐานลวงนี้ในมือของผู้เล่นที่เลือก" });
                }
                savedDecoyClue = decoyClue;
                savedDecoyOwner = decoyOwner;
            }

            const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];
            logs.push("ฆาตกรวางแผนคดีเสร็จสิ้น เริ่มการชันสูตรรอบที่ 1");

            await update(roomRef, {
                weapon,
                clue,
                decoyClue: savedDecoyClue,
                decoyOwner: savedDecoyOwner,
                status: "playing",
                caseLogs: logs.slice(-25),
                updatedAt: Date.now()
            });

            return res.status(200).json({ success: true });
        }

        if (action === "selectTile") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "playing") {
                return res.status(200).json({ error: "Game is not in playing state" });
            }
            if (!isValidPlayerToken(data.players, playerName, playerToken) || playerName !== data.forensic) {
                return res.status(200).json({ error: "เฉพาะนักพิสูจน์หลักฐานเท่านั้นที่เลือกคำใบ้ได้" });
            }
            if (!Object.prototype.hasOwnProperty.call(EMPTY_SELECTIONS, tileId)) {
                return res.status(200).json({ error: "Invalid tileId" });
            }

            const currentSelections = { ...EMPTY_SELECTIONS, ...(data.selections || {}) };
            const previousOption = currentSelections[tileId] || "";
            const nextOption = option || "";

            if (previousOption === nextOption) {
                return res.status(200).json({ success: true });
            }

            let changesLeft = typeof data.forensicChangesLeft === "number" ? data.forensicChangesLeft : 2;
            const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];

            if (previousOption !== "") {
                if (changesLeft <= 0) {
                    return res.status(200).json({ error: "โควตาการเปลี่ยนคำใบ้ของนักพิสูจน์หลักฐานหมดแล้ว" });
                }
                changesLeft -= 1;
                logs.push(`นักพิสูจน์หลักฐานเปลี่ยนคำใบ้เป็น "${nextOption}" (เหลือโควตาเปลี่ยน ${changesLeft} ครั้ง)`);
            } else {
                logs.push(`นักพิสูจน์หลักฐานปักหมุดคำใบ้ "${nextOption}"`);
            }

            currentSelections[tileId] = nextOption;

            await update(roomRef, {
                selections: currentSelections,
                forensicChangesLeft: changesLeft,
                caseLogs: logs.slice(-25),
                updatedAt: Date.now()
            });

            return res.status(200).json({ success: true });
        }

        if (action === "nextRound") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "playing") {
                return res.status(200).json({ error: "Game is not in playing state" });
            }
            if (!isValidPlayerToken(data.players, playerName, playerToken) || playerName !== data.forensic) {
                return res.status(200).json({ error: "เฉพาะนักพิสูจน์หลักฐานเท่านั้นที่เลื่อนรอบได้" });
            }

            const nextRound = (data.round || 1) + 1;
            const changesLeft = (typeof data.forensicChangesLeft === "number" ? data.forensicChangesLeft : 0) + 1;
            const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];
            logs.push(`เข้าสู่การสืบสวนรอบที่ ${nextRound} (นักพิสูจน์หลักฐานได้โควตาเปลี่ยนคำใบ้เพิ่ม +1)`);

            await update(roomRef, {
                round: nextRound,
                forensicChangesLeft: changesLeft,
                caseLogs: logs.slice(-25),
                updatedAt: Date.now()
            });

            return res.status(200).json({ success: true });
        }

        if (action === "accuse") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "playing") {
                return res.status(200).json({ error: "Game is not in playing state" });
            }
            if (!isValidPlayerToken(data.players, playerName, playerToken)) {
                return res.status(200).json({ error: "ไม่สามารถยืนยันตัวตนผู้ยื่นจับกุมได้" });
            }

            const players = data.players || {};
            const accuser = players[playerName];
            if (playerName === data.forensic) {
                return res.status(200).json({ error: "นักพิสูจน์หลักฐานไม่สามารถยื่นตราจับกุมได้" });
            }
            if (accuser.hasAccused) {
                return res.status(200).json({ error: "คุณใช้สิทธิ์จับกุมไปแล้ว" });
            }

            await update(ref(db, `${roomPath}/players/${playerName}`), { hasAccused: true });
            accuser.hasAccused = true;

            const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];
            const scores = { ...(data.scores || {}) };
            const now = Date.now();

            const isExactMatch =
                targetPlayer === data.murderer &&
                accusedWeapon === data.weapon &&
                accusedClue === data.clue;

            if (isExactMatch) {
                logs.push(`🎯 ${playerName} ยื่นตราจับกุม ${targetPlayer} พร้อม "${accusedWeapon}" และ "${accusedClue}" สำเร็จ! ทีมสืบสวนชนะคดี`);
                Object.keys(players).forEach(p => {
                    scores[p] = typeof scores[p] === "number" ? scores[p] : 0;
                    if (players[p].role === "investigator" || players[p].role === "forensic") {
                        scores[p] += 2;
                    }
                    if (p === playerName) {
                        scores[p] += 1;
                    }
                });

                await update(roomRef, {
                    status: "ended",
                    winner: "investigators",
                    scores,
                    caseLogs: logs.slice(-25),
                    updatedAt: now
                });
            } else {
                const hitDecoyTrap = Boolean(
                    data.decoyClue &&
                    accusedClue === data.decoyClue &&
                    (!data.decoyOwner || targetPlayer === data.decoyOwner)
                );

                let currentSelections = { ...EMPTY_SELECTIONS, ...(data.selections || {}) };
                let decoyNote = "";

                if (hitDecoyTrap) {
                    scores[data.murderer] = (typeof scores[data.murderer] === "number" ? scores[data.murderer] : 0) + 1;
                    const activeTileKeys = Object.keys(currentSelections).filter(k => Boolean(currentSelections[k]));
                    if (activeTileKeys.length > 0) {
                        const clearedKey = pickRandomItem(activeTileKeys);
                        const clearedVal = currentSelections[clearedKey];
                        currentSelections[clearedKey] = "";
                        decoyNote = ` 🪤 ติดกับดักหลักฐานลวง! ฆาตกรได้ +1 แต้ม และคำใบ้ "${clearedVal}" ถูกล้างออก`;
                    } else {
                        decoyNote = " 🪤 ติดกับดักหลักฐานลวง! ฆาตกรได้ +1 แต้ม";
                    }
                }

                logs.push(`❌ ${playerName} จับกุม ${targetPlayer} ด้วย "${accusedWeapon}" + "${accusedClue}" ไม่สำเร็จ${decoyNote}`);

                const trueInvestigators = Object.keys(players).filter(
                    p => p !== data.forensic && p !== data.murderer
                );
                const allInvestigatorsFailed =
                    trueInvestigators.length > 0 &&
                    trueInvestigators.every(p => Boolean(players[p]?.hasAccused));

                if (allInvestigatorsFailed) {
                    logs.push(`🕵️‍♂️ สิทธิ์จับกุมของทีมสืบสวนหมดลง! ฆาตกร (${data.murderer}) ชนะคดี`);
                    Object.keys(players).forEach(p => {
                        scores[p] = typeof scores[p] === "number" ? scores[p] : 0;
                        if (players[p].role === "murderer") {
                            scores[p] += 3;
                        }
                    });

                    await update(roomRef, {
                        status: "ended",
                        winner: "murderer",
                        selections: currentSelections,
                        scores,
                        caseLogs: logs.slice(-25),
                        updatedAt: now
                    });
                } else {
                    await update(roomRef, {
                        selections: currentSelections,
                        scores,
                        caseLogs: logs.slice(-25),
                        updatedAt: now
                    });
                }
            }

            return res.status(200).json({ success: true });
        }

        if (action === "resetGame") {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data) {
                return res.status(200).json({ success: true });
            }

            if (!isValidPlayerToken(data.players, playerName, playerToken)) {
                return res.status(200).json({ error: "ไม่ได้รับอนุญาตให้รีเซ็ตเกม" });
            }

            const hostName = data.host || Object.keys(data.players || {})[0];
            if (playerName !== hostName) {
                return res.status(200).json({ error: "เฉพาะหัวหน้าห้องเท่านั้นที่รีเซ็ตเริ่มคดีใหม่ได้" });
            }

            const resetPlayers = {};
            const scores = { ...(data.scores || {}) };
            Object.keys(data.players || {}).forEach(p => {
                if (typeof scores[p] !== "number") scores[p] = 0;
                resetPlayers[p] = {
                    name: p,
                    token: data.players[p].token,
                    status: "waiting",
                    role: "",
                    weapons: [],
                    clues: [],
                    hasAccused: false
                };
            });

            const logs = Array.isArray(data.caseLogs) ? [...data.caseLogs] : [];
            logs.push("รีเซ็ตห้องเพื่อเตรียมเริ่มคดีใหม่ (คะแนนสะสมยังคงอยู่)");

            await update(roomRef, {
                status: "lobby",
                murderer: "",
                weapon: "",
                clue: "",
                decoyClue: "",
                decoyOwner: "",
                winner: "",
                round: 1,
                forensicChangesLeft: 2,
                caseModifier: pickRandomItem(CASE_MODIFIERS),
                selections: { ...EMPTY_SELECTIONS },
                scores,
                caseLogs: logs.slice(-25),
                updatedAt: Date.now(),
                players: resetPlayers
            });

            return res.status(200).json({ success: true });
        }

        return res.status(200).json({ status: "ok" });
    } catch (error) {
        return res.status(200).json({ error: error.message });
    }
}
