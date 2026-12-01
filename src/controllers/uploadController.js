const mongoose = require('mongoose');
const Image = require('../models/Image');

// POST /api/upload  (needs login)
exports.uploadImage = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No image received' });

    const image = await Image.create({
      owner: req.user._id,
      contentType: req.file.mimetype,
      data: req.file.buffer,
    });

    res.status(201).json({ url: `/api/images/${image._id}` });
  } catch (error) {
    console.error('Upload error:', error.message);
    res.status(500).json({ message: 'Image upload failed' });
  }
};

// GET /api/images/:id  (public, so the app's Image component can load it)
exports.getImage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).end();

    const image = await Image.findById(req.params.id).select('contentType data');
    if (!image) return res.status(404).end();

    res.set('Content-Type', image.contentType);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(image.data);
  } catch (error) {
    console.error('Get image error:', error.message);
    res.status(500).end();
  }
};