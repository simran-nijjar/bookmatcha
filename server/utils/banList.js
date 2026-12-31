const HOUR = 60 * 60 * 1000;
const STRIKE_WINDOW_MS = 15 * 60 * 1000;
const STRIKE_LIMIT = 30;
const BAN_LENGTHS_MS = [HOUR, 4 * HOUR, 24 * HOUR];
const MEMORY_MS = 24 * HOUR;
const MAX_ENTRIES = 10000;

const entries = new Map();

const isExpired = (entry, now) => entry.bannedUntil <= now && entry.windowStart + STRIKE_WINDOW_MS <= now && entry.rememberUntil <= now;

const makeRoom = (now) => {
    for (const [key, entry] of entries) {
        if (isExpired(entry, now)) entries.delete(key);
    }
    while (entries.size >= MAX_ENTRIES) {
        entries.delete(entries.keys().next().value);
    }
};

const addStrikes = (key, points, now = Date.now()) => {
    if (!entries.has(key) && entries.size >= MAX_ENTRIES) makeRoom(now);

    const entry = entries.get(key) || { strikes: 0, windowStart: now, bans: 0, bannedUntil: 0, rememberUntil: 0 };
    entries.set(key, entry);

    if (entry.windowStart + STRIKE_WINDOW_MS <= now) {
        entry.strikes = 0;
        entry.windowStart = now;
    }
    if (entry.bans > 0 && entry.rememberUntil <= now) {
        entry.bans = 0;
    }

    entry.strikes += points;
    if (entry.strikes < STRIKE_LIMIT) return 0;

    const length = BAN_LENGTHS_MS[Math.min(entry.bans, BAN_LENGTHS_MS.length - 1)];
    entry.bans += 1;
    entry.strikes = 0;
    entry.bannedUntil = now + length;
    entry.rememberUntil = entry.bannedUntil + MEMORY_MS;
    return length / 1000;
};

const getBanSeconds = (key, now = Date.now()) => Math.max(0, Math.ceil(((entries.get(key)?.bannedUntil || 0) - now) / 1000));

module.exports = { addStrikes, getBanSeconds };
