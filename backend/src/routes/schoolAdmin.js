const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/schoolAdmin.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const validateJsonBody = require('../middlewares/validateJsonBody.middleware');

const router = express.Router();
router.get('/students', authenticate, authorize('SCHOOL_ADMIN'), asyncHandler(controller.listStudents));
router.post('/students', authenticate, authorize('SCHOOL_ADMIN'), validateJsonBody, asyncHandler(controller.createStudent));
router.get('/analytics', authenticate, authorize('SCHOOL_ADMIN'), asyncHandler(controller.getAnalytics));
router.get('/settlements', authenticate, authorize('SCHOOL_ADMIN'), asyncHandler(controller.getSettlements));

module.exports = router;
