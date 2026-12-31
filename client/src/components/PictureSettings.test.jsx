import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import api from '../api/api';
import { PictureSettings } from './PictureSettings';
import { useBusy } from './useBusy';

vi.mock('../api/api', () => ({ default: { put: vi.fn(), delete: vi.fn() } }));

const context = { fillRect: vi.fn(), drawImage: vi.fn() };
const bitmap = { width: 400, height: 300, close: vi.fn() };
const prepared = new Blob(['small'], { type: 'image/jpeg' });

const Page = ({ picture }) => {
    const [user, setUser] = useState({ username: 'amy', picture });
    const { busy, run } = useBusy();
    return <PictureSettings user={user} busy={busy} run={run} onUserChange={setUser} />;
};
const choose = (file = new File(['photo'], 'me.png', { type: 'image/png' })) => fireEvent.change(screen.getByLabelText('Profile picture'), { target: { files: [file] } });
const getImage = () => document.querySelector('.picture-large img');

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(prepared));
    api.put.mockResolvedValue({ data: { picture: 'new' } });
    api.delete.mockResolvedValue({});
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

test('a chosen picture is cropped to a square, saved once and shown', async () => {
    render(<Page picture={null} />);
    expect(getImage()).toBeNull();
    choose();
    choose();
    expect(await screen.findByText('Your picture was saved.')).toBeInTheDocument();
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 50, 0, 300, 300, 0, 0, 256, 256);
    expect(api.put.mock.calls).toEqual([['users/picture', prepared, { headers: { 'Content-Type': 'image/jpeg' } }]]);
    expect(getImage().src).toMatch(/users\/picture\?v=new$/);
    expect(screen.getByRole('button', { name: 'Change picture' })).toBeInTheDocument();
});

test('files that are not pictures or are too large are explained and never sent', async () => {
    render(<Page picture="old" />);
    createImageBitmap.mockRejectedValue(new Error('Bad file'));
    choose();
    expect(await screen.findByText('That file could not be opened as a picture. Please try a JPG or PNG.')).toBeInTheDocument();
    const large = new File(['x'], 'large.jpg');
    Object.defineProperty(large, 'size', { value: 21 * 1024 * 1024 });
    choose(large);
    expect(await screen.findByText('That picture is too large. Please choose one under 20 MB.')).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
    expect(getImage().src).toMatch(/v=old$/);
});

test('a failed save keeps the old picture', async () => {
    api.put.mockRejectedValue(new Error('Offline'));
    render(<Page picture="old" />);
    choose();
    expect(await screen.findByText('Your picture could not be saved. Please try again later.')).toBeInTheDocument();
    expect(getImage().src).toMatch(/v=old$/);
});

test('removing a picture brings the initial back', async () => {
    render(<Page picture="old" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Your picture was removed.')).toBeInTheDocument();
    expect(api.delete).toHaveBeenCalledWith('users/picture');
    expect(document.querySelector('.picture-large')).toHaveTextContent('a');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Choose a picture' })).toHaveFocus());
});
