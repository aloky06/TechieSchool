const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/schoolAdmin.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();
router.get('/analytics', authenticate, authorize('SCHOOL_ADMIN'), asyncHandler(controller.getAnalytics));
router.get('/settlements', authenticate, authorize('SCHOOL_ADMIN'), asyncHandler(controller.getSettlements));

module.exports = router;
