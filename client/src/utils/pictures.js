const SIZE = 256;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const QUALITY = 0.85;

export const getPictureUrl = (path, pictureId) => (
    pictureId ? `${import.meta.env.VITE_API_URL.replace(/\/?$/, '/')}${path}?v=${encodeURIComponent(pictureId)}` : ''
);

export const preparePicture = async (file) => {
    if (file.size > MAX_FILE_SIZE) {
        throw new Error('That picture is too large. Please choose one under 20 MB.');
    }

    let image;
    try {
        image = await createImageBitmap(file);
    } catch {
        throw new Error('That file could not be opened as a picture. Please try a JPG or PNG.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext('2d');
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, SIZE, SIZE);
    context.imageSmoothingQuality = 'high';
    const side = Math.min(image.width, image.height);
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    image.close();

    const picture = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    if (picture?.type !== 'image/jpeg') {
        throw new Error('That picture could not be prepared. Please try a different one.');
    }
    return picture;
};
