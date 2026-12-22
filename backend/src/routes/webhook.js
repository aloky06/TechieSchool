const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/webhook.controller');

const router = express.Router();
router.post('/razorpay', express.raw({ type: 'application/json', limit: '1mb' }), asyncHandler(controller.razorpayWebhook));
router.post('/delhivery', express.json({ limit: '1mb' }), asyncHandler(controller.delhiveryWebhook));

module.exports = router;
