import api from '../api/api';
import { toEntry } from '../components/useMyBook';

export const WANT_TO_READ = 'want_to_read';

const putOnShelf = async (bookId, slug, { keepCurrent }) => {
    const [saved, shelves] = await Promise.all([api.get(`user-books/${bookId}`), api.get('shelves')]);
    if (keepCurrent && saved.data?.shelfSlug) return { slug: saved.data.shelfSlug, name: saved.data.shelfName };

    const { mediaType, startDate, finishedDate } = toEntry(saved.data);
    const { shelf_id: shelfId } = shelves.data.find((shelf) => shelf.slug === slug);
    await api.post('user-books', { bookId, shelfId, mediaType, startDate, finishedDate });
    return { slug };
};

export const saveForLater = (bookId) => putOnShelf(bookId, WANT_TO_READ, { keepCurrent: true });

export const moveToShelf = (bookId, slug) => putOnShelf(bookId, slug, { keepCurrent: false });

export const removeFromShelf = async (bookId) => {
    await api.delete(`user-books/${bookId}`);
    return null;
};
