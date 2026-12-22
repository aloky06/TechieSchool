const pool = require('../config/db');
const paymentService = require('../services/payment.service');
const crypto = require('crypto');

async function razorpayWebhook(req, res) {
  const signature = req.get('x-razorpay-signature');
  if (!Buffer.isBuffer(req.body) || !paymentService.verifyWebhookSignature(req.body, signature)) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch (error) {
    return res.status(400).json({ error: 'Webhook payload must be valid JSON.' });
  }
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return res.status(400).json({ error: 'Webhook payload must be a JSON object.' });
  }

  if (!['payment.captured', 'payment.failed', 'transfer.processed', 'transfer.failed'].includes(event.event)) {
    return res.json({ received: true, ignored: true });
  }
  if (event.event.startsWith('transfer.')) {
    const transfer = event.payload && event.payload.transfer && event.payload.transfer.entity;
    if (!transfer || !transfer.source || !transfer.recipient
        || transfer.amount === undefined || transfer.amount === null
        || !Number.isSafeInteger(Number(transfer.amount)) || Number(transfer.amount) < 0) {
      return res.status(400).json({ error: 'Webhook transfer is missing its source, recipient, or valid amount.' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const settlementResult = await client.query(
        `SELECT ps.settlement_id, o.order_id
           FROM payment_settlements ps
           JOIN orders o ON o.order_id = ps.order_id
          WHERE o.gateway_payment_id = $1
          FOR UPDATE OF ps`,
        [transfer.source],
      );
      if (!settlementResult.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'No settlement matches this transfer source.' });
      }
      const settlementId = settlementResult.rows[0].settlement_id;
      const transferStatus = event.event === 'transfer.processed' ? 'SETTLED' : 'FAILED';
      const updatedTransfer = await client.query(
        `UPDATE payment_settlement_transfers
            SET gateway_transfer_id = COALESCE($1, gateway_transfer_id),
                transfer_status = $2,
                settled_at = CASE WHEN $2 = 'SETTLED' THEN NOW() ELSE NULL END
          WHERE settlement_id = $3 AND linked_bank_account_id = $4
            AND amount * 100 = $5
          RETURNING transfer_id`,
        [transfer.id || null, transferStatus, settlementId, transfer.recipient, Number(transfer.amount)],
      );
      if (!updatedTransfer.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'No pending payout matches this transfer recipient.' });
      }
      const summary = await client.query(
        `SELECT COUNT(*)::integer AS total,
                COUNT(*) FILTER (WHERE transfer_status = 'SETTLED')::integer AS settled,
                COUNT(*) FILTER (WHERE transfer_status = 'FAILED')::integer AS failed
           FROM payment_settlement_transfers
          WHERE settlement_id = $1`,
        [settlementId],
      );
      const payoutStatus = summary.rows[0].failed > 0
        ? 'FAILED'
        : (summary.rows[0].total === 2 && summary.rows[0].settled === 2 ? 'SETTLED' : 'PROCESSING');
      await client.query(
        `UPDATE payment_settlements
            SET settlement_status = $1,
                settled_at = CASE WHEN $1 = 'SETTLED' THEN NOW() ELSE NULL END
          WHERE settlement_id = $2`,
        [payoutStatus, settlementId],
      );
      await client.query('COMMIT');
      return res.json({ received: true });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const payment = event.payload && event.payload.payment && event.payload.payment.entity;
  if (!payment || !payment.order_id) {
    return res.status(400).json({ error: 'Webhook payment is missing its order ID.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT o.order_id, o.payment_status, o.total_amount
         FROM orders o
        WHERE o.gateway_order_id = $1
        FOR UPDATE OF o`,
      [payment.order_id],
    );
    if (!result.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'No order matches this gateway order ID.' });
    }
    const order = result.rows[0];

    if (event.event === 'payment.captured') {
      if (Number(payment.amount) !== Math.round(Number(order.total_amount) * 100)
          || payment.currency !== 'INR') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Captured payment amount or currency does not match the order.' });
      }
      if (order.payment_status !== 'PAID') {
        await client.query(
          `UPDATE orders SET payment_status = 'PAID', gateway_payment_id = $1
            WHERE order_id = $2`,
          [payment.id, order.order_id],
        );
        await client.query(
          `UPDATE payment_settlements
              SET settlement_status = 'PENDING'
            WHERE order_id = $1 AND settlement_status = 'AWAITING_PAYMENT'`,
          [order.order_id],
        );
      }
    } else if (order.payment_status !== 'PAID') {
      await client.query(
        `UPDATE orders SET payment_status = 'FAILED'
          WHERE order_id = $1 AND payment_status <> 'PAID'`,
        [order.order_id],
      );
    }
    await client.query('COMMIT');
    return res.json({ received: true });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function secureTokenMatch(expected, received) {
  if (!expected || typeof received !== 'string') return false;
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  return expectedBuffer.length === receivedBuffer.length
    && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

async function delhiveryWebhook(req, res) {
  if (!secureTokenMatch(process.env.DELHIVERY_WEBHOOK_TOKEN, req.get('x-delhivery-token'))) {
    return res.status(401).json({ error: 'Invalid Delhivery webhook token.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Delhivery webhook payload must be a JSON object.' });
  }
  const shipment = req.body && (req.body.Shipment || req.body.shipment || req.body);
  const waybill = shipment && (shipment.waybill || shipment.Waybill || shipment.AWB || shipment.awb);
  const statusInfo = shipment && (shipment.Status || shipment.status);
  const statusText = typeof statusInfo === 'string'
    ? statusInfo
    : (statusInfo && (statusInfo.Status || statusInfo.status || statusInfo.StatusType || statusInfo.status_type)) || '';
  if (!waybill || typeof statusText !== 'string') {
    return res.status(400).json({ error: 'Delhivery webhook must include a waybill and shipment status.' });
  }

  const normalizedStatus = statusText.toLowerCase();
  const deliveryStatus = normalizedStatus.includes('deliver') || normalizedStatus === 'dl'
    ? 'DELIVERED'
    : (/(picked|pickup complete|in transit|out for delivery|manifested)/.test(normalizedStatus)
      ? 'SHIPPED'
      : null);
  if (!deliveryStatus) {
    return res.json({ received: true, ignored: true });
  }
  const result = await pool.query(
    `UPDATE orders
        SET delivery_status = CASE
          WHEN delivery_status = 'DELIVERED' THEN delivery_status
          ELSE $1
        END
      WHERE delhivery_waybill = $2
      RETURNING order_number, delivery_status`,
    [deliveryStatus, String(waybill)],
  );
  if (!result.rows.length) {
    return res.status(404).json({ error: 'No order matches this Delhivery waybill.' });
  }
  return res.json({ received: true, order: result.rows[0] });
}

module.exports = { delhiveryWebhook, razorpayWebhook };
