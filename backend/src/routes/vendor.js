const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/vendor.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const validateJsonBody = require('../middlewares/validateJsonBody.middleware');

const router = express.Router();
router.get('/orders', authenticate, authorize('VENDOR'), asyncHandler(controller.listOrders));
router.get('/book-sets', authenticate, authorize('VENDOR'), asyncHandler(controller.listBookSets));
router.post('/book-sets', authenticate, authorize('VENDOR'), validateJsonBody, asyncHandler(controller.createBookSet));
router.patch('/book-sets/:id', authenticate, authorize('VENDOR'), validateJsonBody, asyncHandler(controller.updateBookSet));
router.get('/settlements', authenticate, authorize('VENDOR'), asyncHandler(controller.getSettlements));
router.patch('/orders/:id/ready', authenticate, authorize('VENDOR'), asyncHandler(controller.readyToServe));

module.exports = router;
