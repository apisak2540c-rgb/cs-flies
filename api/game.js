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
    "ไม้หน้าสาม", "สายไฟ", "หมอนหนุน", "อิฐบล็อก", "ขวานจาม"
];

const CLUES_POOL = [
    "รอยเลือด", "จดหมาย", "เส้นผม", "ไดอารี่", "นาฬิกาข้อมือ",
    "แหวนทอง", "ลิปสติก", "ขวดเหล้า", "ก้นบุหรี่", "แก้วกาแฟ"
];

const EMPTY_SELECTIONS = {
    location: "",
    cause: "",
    body: "",
    motive: ""
};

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

export default async function handler(req, res) {
    const allowedOrigins = [
        "https://apisak2540c-rgb.github.io",
        "http://localhost:3000",
        "http://127.0.0.1:5500"
    ];
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
    } else {
        res.setHeader("Access-Control-Allow-Origin", "*");
    }

    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
        "Access-Control-Allow-Headers",
        "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization"
    );
    res.setHeader("Vary", "Origin");

    if (req.method === "OPTIONS") {
        return res.status(200).end();
    }

    let bodyData = req.body;
    if (typeof bodyData === 'string' && bodyData.trim() !== '') {
        try {
            bodyData = JSON.parse(bodyData);
        } catch (e) {
            return res.status(400).json({ error: "Invalid JSON body" });
        }
    }

    if (!bodyData || typeof bodyData !== 'object') bodyData = {};

    const {
        action,
        roomId,
        playerName,
        weapon,
        clue,
        tileId,
        option,
        targetPlayer,
        accusedWeapon,
        accusedClue
    } = bodyData;

    if (!roomId || typeof roomId !== 'string') {
        return res.status(400).json({ error: "Missing roomId" });
    }

    let db;
    try {
        const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
        db = getDatabase(app);
    } catch (err) {
        return res.status(500).json({ error: "Database Connection Error: " + err.message });
    }

    const roomPath = `csfiles_rooms/${roomId}`;
    const roomRef = ref(db, roomPath);

    try {
        if (action === 'join') {
            if (!playerName || typeof playerName !== 'string') {
                return res.status(400).json({ error: "Missing playerName" });
            }

            const snapshot = await get(roomRef);
            const data = snapshot.val();

            if (!data) {
                const initialRoom = {
                    status: "lobby",
                    forensic: playerName,
                    murderer: "",
                    weapon: "",
                    clue: "",
                    winner: "",
                    selections: { ...EMPTY_SELECTIONS },
                    players: {
                        [playerName]: {
                            name: playerName,
                            status: "waiting",
                            role: "",
                            weapons: [],
                            clues: [],
                            hasAccused: false
                        }
                    }
                };
                await set(roomRef, initialRoom);
            } else {
                const existingPlayers = data.players || {};
                const currentPlayer = existingPlayers[playerName] || {};
                await update(ref(db, `${roomPath}/players/${playerName}`), {
                    name: playerName,
                    status: currentPlayer.status || "waiting",
                    role: currentPlayer.role || "",
                    weapons: currentPlayer.weapons || [],
                    clues: currentPlayer.clues || [],
                    hasAccused: Boolean(currentPlayer.hasAccused)
                });
            }
            return res.status(200).json({ success: true });
        }

        if (action === 'getRoom') {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data) return res.status(200).json({ status: "none" });

            const players = data.players || {};
            const requesterRole = playerName && players[playerName] ? players[playerName].role : "";
            const canSeeSecret =
                data.status === "ended" ||
                requesterRole === "murderer" ||
                requesterRole === "forensic" ||
                data.forensic === playerName;

            const safeData = {
                ...data,
                selections: { ...EMPTY_SELECTIONS, ...(data.selections || {}) },
                players,
                murderer: canSeeSecret ? data.murderer : "",
                weapon: canSeeSecret ? data.weapon : "",
                clue: canSeeSecret ? data.clue : ""
            };

            return res.status(200).json(safeData);
        }

        if (action === 'startGame') {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || !data.players) {
                return res.status(200).json({ error: "Room not found" });
            }

            const playerNames = Object.keys(data.players);
            if (playerNames.length < 3) {
                return res.status(200).json({ error: "ต้องมีผู้เล่นอย่างน้อย 3 คนขึ้นไปจึงจะเริ่มเกมได้" });
            }

            // เลือกนักพิสูจน์หลักฐาน (ใช้คนแรกหรือสุ่มใหม่ถ้ารีเซ็ต)
            const forensicName = data.forensic && playerNames.includes(data.forensic)
                ? data.forensic
                : playerNames[0];

            const murdererCandidates = playerNames.filter(p => p !== forensicName);
            const murdererName = pickRandomItem(murdererCandidates);

            const playersUpdate = {};
            playerNames.forEach(p => {
                const isForensic = p === forensicName;
                const isMurderer = p === murdererName;
                playersUpdate[p] = {
                    name: p,
                    status: "playing",
                    role: isMurderer ? "murderer" : (isForensic ? "forensic" : "investigator"),
                    weapons: isForensic ? [] : getRandomItems(WEAPONS_POOL, 4),
                    clues: isForensic ? [] : getRandomItems(CLUES_POOL, 4),
                    hasAccused: false
                };
            });

            await update(roomRef, {
                status: "murderer_select",
                forensic: forensicName,
                murderer: murdererName,
                weapon: "",
                clue: "",
                winner: "",
                selections: { ...EMPTY_SELECTIONS },
                players: playersUpdate
            });

            return res.status(200).json({ success: true });
        }

        if (action === 'selectCrime') {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "murderer_select") {
                return res.status(200).json({ error: "Invalid game phase" });
            }
            if (playerName !== data.murderer) {
                return res.status(200).json({ error: "Only the murderer can select the crime" });
            }

            const murdererCards = data.players?.[playerName] || {};
            const validWeapon = (murdererCards.weapons || []).includes(weapon);
            const validClue = (murdererCards.clues || []).includes(clue);
            if (!validWeapon || !validClue) {
                return res.status(200).json({ error: "Invalid weapon or clue selection" });
            }

            await update(roomRef, {
                weapon,
                clue,
                status: "playing"
            });
            return res.status(200).json({ success: true });
        }

        if (action === 'selectTile') {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "playing") {
                return res.status(200).json({ error: "Game is not in playing state" });
            }
            if (playerName !== data.forensic) {
                return res.status(200).json({ error: "Only the forensic scientist can select tiles" });
            }
            if (!Object.prototype.hasOwnProperty.call(EMPTY_SELECTIONS, tileId)) {
                return res.status(200).json({ error: "Invalid tileId" });
            }

            await update(ref(db, `${roomPath}/selections`), { [tileId]: option || "" });
            return res.status(200).json({ success: true });
        }

        if (action === 'accuse') {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data || data.status !== "playing") {
                return res.status(200).json({ error: "Game is not in playing state" });
            }

            const players = data.players || {};
            const accuser = players[playerName];
            if (!accuser) {
                return res.status(200).json({ error: "Player not found" });
            }
            if (playerName === data.forensic) {
                return res.status(200).json({ error: "Forensic scientist cannot accuse" });
            }
            if (accuser.hasAccused) {
                return res.status(200).json({ error: "คุณใช้สิทธิ์จับกุมไปแล้ว" });
            }

            await update(ref(db, `${roomPath}/players/${playerName}`), { hasAccused: true });
            accuser.hasAccused = true;

            const isExactMatch =
                targetPlayer === data.murderer &&
                accusedWeapon === data.weapon &&
                accusedClue === data.clue;

            if (isExactMatch) {
                await update(roomRef, {
                    status: "ended",
                    winner: "investigators"
                });
            } else {
                // นับเฉพาะนักสืบตัวจริง (ไม่รวมนักพิสูจน์หลักฐานและไม่รวมฆาตกร)
                const trueInvestigators = Object.keys(players).filter(
                    p => p !== data.forensic && p !== data.murderer
                );
                const allInvestigatorsFailed =
                    trueInvestigators.length > 0 &&
                    trueInvestigators.every(p => Boolean(players[p]?.hasAccused));

                if (allInvestigatorsFailed) {
                    await update(roomRef, {
                        status: "ended",
                        winner: "murderer"
                    });
                }
            }

            return res.status(200).json({ success: true });
        }

        if (action === 'resetGame') {
            const snapshot = await get(roomRef);
            const data = snapshot.val();
            if (!data) {
                return res.status(200).json({ success: true });
            }

            const resetPlayers = {};
            Object.keys(data.players || {}).forEach(p => {
                resetPlayers[p] = {
                    name: p,
                    status: "waiting",
                    role: "",
                    weapons: [],
                    clues: [],
                    hasAccused: false
                };
            });

            await update(roomRef, {
                status: "lobby",
                murderer: "",
                weapon: "",
                clue: "",
                winner: "",
                selections: { ...EMPTY_SELECTIONS },
                players: resetPlayers
            });

            return res.status(200).json({ success: true });
        }

        return res.status(200).json({ status: "ok" });
    } catch (error) {
        return res.status(200).json({ error: error.message });
    }
}
