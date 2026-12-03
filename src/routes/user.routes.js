const router = require('express').Router();
const controller = require('../controllers/user.controller');
const upload = require('../middlewares/upload.middleware');
router.get('/me', controller.me);
router.patch('/me', controller.updateMe);
router.post('/me/avatar', upload.single('image'), controller.uploadAvatar);
router.delete('/me/avatar', controller.deleteAvatar);
module.exports = router;
