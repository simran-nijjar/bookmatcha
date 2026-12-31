const DAILY_LIMITS = { crawler: 300, import: 600, extra: 700, reader: Infinity };

let today = null;
let used = 0;

const getDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

const useGoogleRequest = (purpose) => {
    const day = getDay();
    if (day !== today) [today, used] = [day, 0];
    if (used >= DAILY_LIMITS[purpose]) {
        throw Object.assign(new Error(`Daily Google limit reached for ${purpose}`), { response: { status: 429 } });
    }
    used += 1;
};

const resetGoogleRequests = (count = 0) => { [today, used] = [getDay(), count]; };

module.exports = { DAILY_LIMITS, getDay, useGoogleRequest, resetGoogleRequests };
