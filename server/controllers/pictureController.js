const { handleErrors } = require('../utils/friends');
const { cleanJpeg } = require('../utils/jpeg');
const { getPicture, savePicture, deletePicture, sendPicture } = require('../utils/pictures');

exports.getMyPicture = handleErrors(async (req, res) => sendPicture(res, await getPicture(req.user.userId)));

exports.saveMyPicture = handleErrors(async (req, res) => {
    const image = cleanJpeg(req.body);
    if (!image) {
        return res.status(400).json({ message: 'That picture could not be used. Please try a different one.' });
    }
    const picture = await savePicture(req.user.userId, image);
    if (!picture) {
        return res.status(404).json({ message: 'User not found' });
    }
    return res.status(200).json({ picture });
});

exports.deleteMyPicture = handleErrors(async (req, res) => {
    await deletePicture(req.user.userId);
    return res.status(204).end();
});
