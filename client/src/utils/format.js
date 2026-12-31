const DATE_FORMAT = { year: 'numeric', month: 'short', day: 'numeric' };

export const formatTime = (time) => new Date(time).toLocaleDateString(undefined, DATE_FORMAT);

export const formatDay = (day) => new Date(`${day.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, DATE_FORMAT);

export const formatRating = (rating) => String(Math.round(Number(rating) * 10) / 10);

export const formatAverage = (rating) => Number(rating).toFixed(1);

export const countOf = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
