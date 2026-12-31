const MAX_SIDE = 512;
const START = 0xD8;
const START_OF_SCAN = 0xDA;
const COMMENT = 0xFE;
const ADOBE = 0xEE;

const isFrame = (marker) => marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker);
const isMetadata = (marker) => marker === COMMENT || (marker > 0xE0 && marker <= 0xEF && marker !== ADOBE);

const cleanJpeg = (data) => {
    if (!Buffer.isBuffer(data) || data.length < 4 || data[0] !== 0xFF || data[1] !== START) return null;

    const kept = [data.subarray(0, 2)];
    let hasFrame = false;
    let position = 2;

    while (position + 4 <= data.length) {
        const marker = data[position + 1];
        const end = position + 2 + data.readUInt16BE(position + 2);
        if (data[position] !== 0xFF || end < position + 4 || end > data.length) return null;

        if (marker === START_OF_SCAN) {
            return hasFrame ? Buffer.concat([...kept, data.subarray(position)]) : null;
        }
        if (isFrame(marker)) {
            if (hasFrame || end < position + 9) return null;
            const [height, width] = [data.readUInt16BE(position + 5), data.readUInt16BE(position + 7)];
            if (!height || !width || height > MAX_SIDE || width > MAX_SIDE) return null;
            hasFrame = true;
        }
        if (!isMetadata(marker)) kept.push(data.subarray(position, end));
        position = end;
    }
    return null;
};

module.exports = { cleanJpeg };
