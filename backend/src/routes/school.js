const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/school.controller');

const router = express.Router();
router.get('/:code', asyncHandler(controller.getSchool));
router.get('/:code/book-sets', asyncHandler(controller.getBookSets));

module.exports = router;
