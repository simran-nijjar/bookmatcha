export const SHELVES = [
    { slug: 'read', name: 'Read', empty: 'Books you finish will show up on this shelf.' },
    { slug: 'reading', name: 'Reading', empty: 'Books you’re in the middle of will show up on this shelf.' },
    { slug: 'want_to_read', name: 'Want to read', empty: 'Books you save for later will show up on this shelf.' },
    { slug: 'dnf', name: 'Did not finish', empty: 'Books you set down before the end will show up on this shelf.' },
];

export const arrangeShelves = (shelves) => [
    ...SHELVES.flatMap((known) => {
        const shelf = shelves.find(({ slug }) => slug === known.slug);
        return shelf ? [{ ...shelf, name: known.name }] : [];
    }),
    ...shelves.filter((shelf) => shelf.shelf_type === 'custom').sort((a, b) => a.name.localeCompare(b.name)),
];
