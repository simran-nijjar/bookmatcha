const groupRows = (rows, timeZone) => {
    const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    const entries = new Map();
    for (const row of rows) {
        const day = format.format(row.happenedAt);
        const key = [day, row.userId, row.type, row.type === 'reviewed' ? row.bookId : ''].join('|');
        if (!entries.has(key)) entries.set(key, { day, items: [] });
        entries.get(key).items.push(row);
    }
    return [...entries.values()];
};

const splitFeed = (rows, { skip, limit, timeZone, isComplete }) => {
    const entries = groupRows(rows, timeZone);
    const end = skip + limit;
    const lastDay = entries.at(-1)?.day;
    const finished = isComplete ? entries.length : entries.filter(({ day }) => day !== lastDay).length;
    if (!isComplete && finished < end) return null;

    const following = entries[end];
    const firstOfDay = following && entries.findIndex(({ day }) => day === following.day);
    return {
        entries: entries.slice(skip, end),
        next: following ? { before: entries[firstOfDay].items[0].happenedAt, skip: end - firstOfDay } : null,
    };
};

module.exports = { splitFeed };
