export const SITE_URL = 'https://bookmatcha.com';
export const HOME_TITLE = 'bookmatcha: Rate Books and Find Your Next Read';
export const HOME_DESCRIPTION = 'Rate and review books, organize your shelves, and find your next read on bookmatcha.';
export const PRIVACY_TITLE = 'Privacy policy';
export const PRIVACY_DESCRIPTION = 'What bookmatcha saves about you, why, who can see it, and your rights.';
export const CONTACT_EMAIL = 'privacy@bookmatcha.com';
export const HELLO_EMAIL = 'hello@bookmatcha.com';
export const MINIMUM_AGE = 14;

const MAX_DESCRIPTION_LENGTH = 160;

const joinAuthors = (authors) => {
    if (authors.length <= 2) return authors.join(' and ');
    return `${authors[0]} and others`;
};

const withAuthors = ({ title, authors = [] }) => (authors.length > 0 ? `${title} by ${joinAuthors(authors)}` : title);

export const getBookTitle = (book) => `${withAuthors(book)}: Ratings and Reviews`;

export const getSimilarTitle = ({ title }) => `Books like ${title}`;

export const getAverage = (reviews) => {
    const ratings = reviews.map((review) => Number(review.rating)).filter((rating) => rating > 0);
    return {
        average: ratings.length > 0 ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length : null,
        ratingCount: ratings.length,
        reviewCount: reviews.filter((review) => review.written_review?.trim()).length,
    };
};

const shorten = (text) => {
    if (text.length <= MAX_DESCRIPTION_LENGTH) return text;
    const cut = text.slice(0, MAX_DESCRIPTION_LENGTH - 1);
    return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,.;:–—-]+$/, '')}…`;
};

export const getBookDescription = ({ book, reviews }) => {
    const { average, ratingCount } = getAverage(reviews);
    const start = average === null
        ? `Read about ${withAuthors(book)} on bookmatcha.`
        : `${withAuthors(book)} is rated ${average.toFixed(1)} out of 5 by ${ratingCount} bookmatcha ${ratingCount === 1 ? 'reader' : 'readers'}.`;
    return shorten([start, ...(book.synopsis ?? [])].join(' '));
};

export const getSimilarDescription = ({ book, books }) => shorten(
    `If you liked ${book.title}, try ${books.slice(0, 3).map(({ title }) => title).join(', ')} and more books rated by bookmatcha readers.`
);
