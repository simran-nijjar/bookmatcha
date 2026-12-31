const DATE_FORMAT = { year: 'numeric', month: 'short', day: 'numeric' };

export const formatTime = (time, locale, timeZone) => new Date(time).toLocaleDateString(locale, { ...DATE_FORMAT, timeZone });

const getMidnight = (time) => new Date(time).setHours(0, 0, 0, 0);

export const formatWhen = (time) => {
    const daysAgo = Math.round((getMidnight(Date.now()) - getMidnight(time)) / 86400000);
    if (daysAgo <= 0) return 'today';
    if (daysAgo === 1) return 'yesterday';
    const isThisYear = new Date(time).getFullYear() === new Date().getFullYear();
    return `on ${new Date(time).toLocaleDateString(undefined, { ...DATE_FORMAT, year: isThisYear ? undefined : 'numeric' })}`;
};

export const formatDay = (day) => new Date(`${day.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, DATE_FORMAT);

export const formatRating = (rating) => String(Math.round(Number(rating) * 10) / 10);

export const formatAverage = (rating) => Number(rating).toFixed(1);

export const countOf = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
