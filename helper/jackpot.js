const config = require('../config');
const { randomInt } = require('crypto');

let ratioColumnChecked = false;
async function ensureJackpotRatioColumn(db) {
    if (ratioColumnChecked) return;
    try {
        const [cols] = await db.query("SHOW COLUMNS FROM jackpot_item LIKE 'ratio'");
        if (!cols.length) {
            await db.query('ALTER TABLE jackpot_item ADD COLUMN ratio DOUBLE NOT NULL DEFAULT 1 AFTER quantity');
        }
        ratioColumnChecked = true;
    } catch (_) {
        // Bỏ qua nếu môi trường mock DB trong unit test không hỗ trợ SHOW COLUMNS
    }
}

function rankLevel(total) {
    return config.accountRanks.reduce((level, rank, i) => Number(total) >= rank.amount ? i : level, -1);
}

function normalizeOptions(raw) {
    const pairs = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(pairs) || pairs.some(p => !Array.isArray(p) || p.length !== 2 ||
        !Number.isInteger(p[0]) || p[0] < 0 || !Number.isInteger(p[1]) || p[1] < 0 || p[1] > 2147483647)) {
        throw new Error('Option phải có dạng [[id,value],[id,value]]');
    }
    const options = pairs.map(([id, param]) => ({ id, param }));
    if (JSON.stringify(options).length > 255) throw new Error('Option vượt giới hạn nhận thưởng 255 ký tự');
    return options;
}

async function rewards(db, chestId = null) {
    await ensureJackpotRatioColumn(db);
    const hasChestFilter = chestId !== null && chestId !== undefined;
    const sql = hasChestFilter
        ? 'SELECT j.*, t.name, t.icon_id FROM jackpot_item j LEFT JOIN item_template t ON t.id = j.item_id WHERE j.chest_id = ? ORDER BY j.id'
        : 'SELECT j.*, t.name, t.icon_id FROM jackpot_item j LEFT JOIN item_template t ON t.id = j.item_id ORDER BY j.chest_id, j.id';
    const [rows] = await db.query(sql, hasChestFilter ? [chestId] : []);
    const [templates] = await db.query('SELECT id FROM item_option_template');
    const ids = new Set(templates.map(t => t.id));
    return rows.map(row => {
        const options = normalizeOptions(row.item_options);
        const ratio = row.ratio == null ? 1 : Number(row.ratio);
        if (!row.name || !Number.isInteger(row.quantity) || row.quantity <= 0 || row.item_id < 0 || row.item_id > 32767 ||
            !Number.isFinite(ratio) || ratio < 0 || ratio > 1000000 || options.some(o => !ids.has(o.id))) {
            throw new Error('Cấu hình phần thưởng không hợp lệ');
        }
        return { ...row, ratio, options, item_options: undefined };
    });
}

function pickWeightedReward(pool, randomIntFn = randomInt) {
    if (!Array.isArray(pool) || !pool.length) return null;
    const weights = pool.map(item => Math.round(Math.max(0, Number(item.ratio ?? 1)) * 10000));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    if (!Number.isSafeInteger(totalWeight) || totalWeight <= 0) return null;
    let draw = randomIntFn(totalWeight);
    for (let i = 0; i < pool.length; i++) {
        draw -= weights[i];
        if (draw < 0) return pool[i];
    }
    return null;
}

module.exports = { rankLevel, normalizeOptions, rewards, pickWeightedReward, ensureJackpotRatioColumn };
