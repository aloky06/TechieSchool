const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/auth.controller');
const validateJsonBody = require('../middlewares/validateJsonBody.middleware');

const router = express.Router();
router.post('/request-otp', validateJsonBody, asyncHandler(controller.requestOtp));
router.post('/verify-otp', validateJsonBody, asyncHandler(controller.verifyOtp));
router.post('/login', validateJsonBody, asyncHandler(controller.loginWithPassword));

module.exports = router;
