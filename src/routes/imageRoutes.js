const express = require('express');
const { getImage } = require('../controllers/uploadController');

const router = express.Router();

router.get('/:id', getImage);

module.exports = router;