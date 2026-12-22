const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/order.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const validateJsonBody = require('../middlewares/validateJsonBody.middleware');

const router = express.Router();
router.post('/', authenticate, authorize('PARENT'), validateJsonBody, asyncHandler(controller.createOrder));
router.get('/track/:orderNo', asyncHandler(controller.trackOrder));

module.exports = router;
