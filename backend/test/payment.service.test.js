const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const paymentService = require('../src/services/payment.service');

test('calculates the documented school and publisher split in paise', () => {
  const split = paymentService.calculateSplit(1000, {
    commission_percent: 60,
    platform_fee_percent: 5,
  }, {
    platform_fee_percent: 5,
    is_inhouse: false,
  });

  assert.deepEqual(split, {
    schoolGross: 60000,
    schoolFee: 5000,
    schoolNet: 55000,
    publisherGross: 40000,
    publisherFee: 5000,
    publisherNet: 35000,
    platformRevenue: 10000,
  });
});

test('waives the publisher platform fee for in-house fulfillment', () => {
  const split = paymentService.calculateSplit(1000, {
    commission_percent: 60,
    platform_fee_percent: 5,
  }, {
    platform_fee_percent: 5,
    is_inhouse: true,
  });

  assert.equal(split.publisherFee, 0);
  assert.equal(split.publisherNet, 40000);
  assert.equal(split.platformRevenue, 5000);
});

test('verifies Razorpay webhook HMAC signatures', () => {
  const previousSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const secret = 'test-webhook-secret';
  const body = Buffer.from('{"event":"payment.captured"}');
  process.env.RAZORPAY_WEBHOOK_SECRET = secret;
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  assert.equal(paymentService.verifyWebhookSignature(body, signature), true);
  assert.equal(paymentService.verifyWebhookSignature(body, '00'), false);

  if (previousSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
  else process.env.RAZORPAY_WEBHOOK_SECRET = previousSecret;
});
