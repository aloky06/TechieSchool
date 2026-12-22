const axios = require('axios');

function isConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function calculateSplit(orderAmount, school, publisher) {
  const amount = Math.round(Number(orderAmount) * 100);
  const schoolGross = Math.round(amount * Number(school.commission_percent) / 100);
  const publisherGross = amount - schoolGross;
  const schoolFee = Math.min(
    schoolGross,
    Math.round(amount * Number(school.platform_fee_percent) / 100),
  );
  const publisherFee = publisher.is_inhouse
    ? 0
    : Math.min(publisherGross, Math.round(amount * Number(publisher.platform_fee_percent) / 100));

  return {
    schoolGross,
    schoolFee,
    schoolNet: schoolGross - schoolFee,
    publisherGross,
    publisherFee,
    publisherNet: publisherGross - publisherFee,
    platformRevenue: schoolFee + publisherFee,
  };
}

async function createGatewayOrder({ order, school, publisher, split }) {
  if (!isConfigured()) {
    throw new Error('Online payments are not configured. Set Razorpay credentials or choose COD.');
  }

  const transfers = [];
  if (school.linked_bank_account_id) {
    transfers.push({
      account: school.linked_bank_account_id,
      amount: split.schoolNet,
      currency: 'INR',
      notes: { order_number: order.order_number, beneficiary: 'school' },
    });
  }
  if (publisher.linked_bank_account_id) {
    transfers.push({
      account: publisher.linked_bank_account_id,
      amount: split.publisherNet,
      currency: 'INR',
      notes: { order_number: order.order_number, beneficiary: 'publisher' },
    });
  }
  if (transfers.length !== 2 && process.env.NODE_ENV === 'production') {
    throw new Error('Both school and publisher Razorpay linked accounts must be configured.');
  }

  const response = await axios.post('https://api.razorpay.com/v1/orders', {
    amount: Math.round(Number(order.total_amount) * 100),
    currency: 'INR',
    receipt: order.order_number,
    notes: { order_number: order.order_number },
    ...(transfers.length ? { transfers } : {}),
  }, {
    auth: {
      username: process.env.RAZORPAY_KEY_ID,
      password: process.env.RAZORPAY_KEY_SECRET,
    },
    timeout: 15000,
  });

  return response.data;
}

function verifyWebhookSignature(rawBody, signature) {
  const crypto = require('crypto');
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  let actual;
  try {
    actual = Buffer.from(signature, 'hex');
  } catch (error) {
    return false;
  }
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = { calculateSplit, createGatewayOrder, isConfigured, verifyWebhookSignature };
