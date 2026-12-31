import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { UserBooks } from './UserBooks';

vi.mock('../api/api', () => ({ default: { get: vi.fn() } }));

afterEach(() => vi.unstubAllEnvs());

const format = (date) => date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

test.each([
    ['America/Vancouver', new Date(2026, 11, 30)],
    ['Asia/Tokyo', new Date(2026, 11, 31)],
])('in %s, times use the local day and reading dates never move', async (zone, addedDay) => {
    vi.stubEnv('TZ', zone);
    const book = { shelf_id: 1, bookAuthor: 'Frank', created_at: '2026-12-31T05:00:00.000Z' };
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === 'shelves' ? [{ shelf_id: 1, slug: 'read', name: 'Read', shelf_type: 'system' }] : [
            { ...book, book_id: 'b1', bookTitle: 'Dune' },
            { ...book, book_id: 'b2', bookTitle: 'Emma', finished_date: '2026-12-31', media_type: 'ebook' },
        ],
    }));
    render(
        <MemoryRouter initialEntries={['/shelf']}>
            <Routes><Route path="/shelf/:shelfSlug?" element={<UserBooks />} /></Routes>
        </MemoryRouter>
    );

    expect(await screen.findByText(`Added ${format(addedDay)}`)).toBeInTheDocument();
    expect(screen.getByText(`Finished ${format(new Date(2026, 11, 31))} · E-book`)).toBeInTheDocument();
});
