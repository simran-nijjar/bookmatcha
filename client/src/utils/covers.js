export const getCover = (link, width) => {
    if (!link) return '';
    const cover = link.replace(/^http:/, 'https:').replace(/&edge=curl/, '');
    return /^https:\/\/books\.google\.[a-z.]+\/books\/(content|publisher)/.test(cover) ? `${cover}&fife=w${width}` : cover;
};

export const getVolumeCover = ({ imageLinks, industryIdentifiers = [] } = {}) => {
    const cover = imageLinks?.thumbnail || imageLinks?.smallThumbnail;
    if (cover) return cover;
    const isbn = ['ISBN_13', 'ISBN_10'].map((type) => industryIdentifiers.find((id) => id.type === type)?.identifier).find(Boolean);
    return /^([0-9]{13}|[0-9]{9}[0-9X])$/.test(isbn ?? '') ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : '';
};
