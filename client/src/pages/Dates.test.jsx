import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { ShelfDetail } from './ShelfDetail';

vi.mock('../api/api', () => ({ default: { get: vi.fn() } }));

afterEach(() => vi.unstubAllEnvs());

test.each([
    ['America/Vancouver', new Date(2026, 11, 30)],
    ['Asia/Tokyo', new Date(2026, 11, 31)],
])('in %s, times use the local day and reading dates never move', async (zone, addedDay) => {
    vi.stubEnv('TZ', zone);
    api.get.mockResolvedValue({ data: [{
        id: 1, book_id: 'b1', bookTitle: 'Dune', bookAuthor: 'Frank', shelfName: 'Want to Read',
        created_at: '2026-12-31T05:00:00.000Z', finished_date: '2026-12-31',
    }] });
    render(
        <MemoryRouter initialEntries={['/shelf/want_to_read']}>
            <Routes><Route path="/shelf/:shelfSlug" element={<ShelfDetail />} /></Routes>
        </MemoryRouter>
    );

    expect(await screen.findByText(`Added ${addedDay.toLocaleDateString()}`)).toBeInTheDocument();
    expect(screen.getByText(`Finished ${new Date(2026, 11, 31).toLocaleDateString()}`)).toBeInTheDocument();
});
