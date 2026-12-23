const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const validateJsonBody = require('../middlewares/validateJsonBody.middleware');

const router = express.Router();
router.use(authenticate, authorize('SUPER_ADMIN'));
router.get('/summary', asyncHandler(controller.getSummary));
router.get('/users', asyncHandler(controller.listUsers));
router.get('/user-options', asyncHandler(controller.getUserOptions));
router.post('/users', validateJsonBody, asyncHandler(controller.createUser));
router.put('/users/:id/credentials', validateJsonBody, asyncHandler(controller.setUserCredentials));
router.post('/schools', validateJsonBody, asyncHandler(controller.createSchool));
router.post('/publishers', validateJsonBody, asyncHandler(controller.createPublisher));
router.post('/classes', validateJsonBody, asyncHandler(controller.configureClass));

module.exports = router;
