const crypto = require('crypto');
const pool = require('../config/db');
const paymentService = require('../services/payment.service');

function requiredText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength
    ? value.trim()
    : null;
}

async function createOrder(req, res) {
  const setId = Number(req.body.setId);
  const studentId = Number(req.body.studentId);
  const address = requiredText(req.body.deliveryAddress, 500);
  const city = requiredText(req.body.city, 120);
  const state = requiredText(req.body.state, 120);
  const pincode = requiredText(req.body.pincode, 12);
  const paymentMode = req.body.paymentMode;
  if (!Number.isSafeInteger(setId) || setId < 1 || !Number.isSafeInteger(studentId) || studentId < 1 || !address || !city
      || !state || !pincode || !/^[A-Za-z0-9 -]{4,12}$/.test(pincode)
      || !['ONLINE', 'COD'].includes(paymentMode)) {
    return res.status(400).json({ error: 'Please select a registered student and provide valid delivery, book-set, and payment details.' });
  }
  if (paymentMode === 'ONLINE' && !paymentService.isConfigured()) {
    return res.status(503).json({ error: 'Online payments are not configured. Choose COD or contact the school.' });
  }

  const client = await pool.connect();
  let order;
  let school;
  let publisher;
  let split;
  try {
    await client.query('BEGIN');
    const setResult = await client.query(
      `SELECT b.set_id, b.school_id, b.publisher_id, b.set_title, b.price,
              b.available_stock, b.class_name, s.commission_percent,
              st.student_id, st.student_name, st.parent_phone,
              s.platform_fee_percent AS school_platform_fee_percent,
              s.linked_bank_account_id AS school_bank_account_id,
              p.platform_fee_percent AS publisher_platform_fee_percent,
              p.is_inhouse, p.linked_bank_account_id AS publisher_bank_account_id
         FROM book_sets b
         JOIN schools s ON s.school_id = b.school_id AND s.status = 'ACTIVE'
         JOIN publishers p ON p.publisher_id = b.publisher_id
         JOIN students st
           ON st.student_id = $2
          AND st.school_id = b.school_id
          AND st.parent_phone = $3
          AND st.class_name = b.class_name
          AND st.academic_year = b.academic_year
        WHERE b.set_id = $1
        FOR UPDATE OF b`,
      [setId, studentId, req.user.phone],
    );
    if (!setResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Book set or student was not found for this school and parent.' });
    }
    const set = setResult.rows[0];
    if (set.available_stock < 1) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This book set is currently out of stock.' });
    }

    const orderNumber = `TS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const status = paymentMode === 'COD' ? 'COD_PENDING' : 'PENDING';
    const inserted = await client.query(
      `INSERT INTO orders (
         order_number, school_id, set_id, student_id, publisher_id, student_name, parent_phone,
         delivery_address, city, state, pincode, total_amount, payment_mode, payment_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING order_id, order_number, total_amount, payment_mode, payment_status, delivery_status`,
      [
        orderNumber, set.school_id, set.set_id, set.student_id, set.publisher_id,
        set.student_name, set.parent_phone, address, city, state, pincode, set.price,
        paymentMode, status,
      ],
    );
    await client.query(
      'UPDATE book_sets SET available_stock = available_stock - 1 WHERE set_id = $1',
      [set.set_id],
    );
    order = inserted.rows[0];
    school = {
      commission_percent: set.commission_percent,
      platform_fee_percent: set.school_platform_fee_percent,
      linked_bank_account_id: set.school_bank_account_id,
    };
    publisher = {
      platform_fee_percent: set.publisher_platform_fee_percent,
      is_inhouse: set.is_inhouse,
      linked_bank_account_id: set.publisher_bank_account_id,
    };
    split = paymentService.calculateSplit(order.total_amount, school, publisher);
    if (paymentMode === 'ONLINE') {
      const settlement = await client.query(
        `INSERT INTO payment_settlements (
           order_id, school_gross_amount, school_platform_fee, school_net_payout,
           publisher_gross_amount, publisher_platform_fee, publisher_net_payout,
           total_platform_revenue, settlement_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'AWAITING_PAYMENT')
         RETURNING settlement_id`,
        [
          order.order_id,
          split.schoolGross / 100, split.schoolFee / 100, split.schoolNet / 100,
          split.publisherGross / 100, split.publisherFee / 100, split.publisherNet / 100,
          split.platformRevenue / 100,
        ],
      );
      const transfers = [
        ['SCHOOL', school.linked_bank_account_id, split.schoolNet],
        ['PUBLISHER', publisher.linked_bank_account_id, split.publisherNet],
      ];
      for (const [beneficiary, bankAccountId, amount] of transfers) {
        if (bankAccountId) {
          await client.query(
            `INSERT INTO payment_settlement_transfers (
               settlement_id, beneficiary, linked_bank_account_id, amount
             )
             VALUES ($1, $2, $3, $4)`,
            [settlement.rows[0].settlement_id, beneficiary, bankAccountId, amount / 100],
          );
        }
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  if (paymentMode === 'COD') {
    return res.status(201).json({ order });
  }

  try {
    const gatewayOrder = await paymentService.createGatewayOrder({ order, school, publisher, split });
    const updated = await pool.query(
      `UPDATE orders SET gateway_order_id = $1
        WHERE order_id = $2
        RETURNING order_id, order_number, total_amount, payment_mode, payment_status, delivery_status, gateway_order_id`,
      [gatewayOrder.id, order.order_id],
    );
    return res.status(201).json({
      order: updated.rows[0],
      payment: {
        provider: 'razorpay',
        keyId: process.env.RAZORPAY_KEY_ID,
        gatewayOrderId: gatewayOrder.id,
        amount: gatewayOrder.amount,
        currency: gatewayOrder.currency,
        split: {
          schoolNet: split.schoolNet / 100,
          publisherNet: split.publisherNet / 100,
          platformRevenue: split.platformRevenue / 100,
        },
      },
    });
  } catch (error) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM payment_settlements WHERE order_id = $1', [order.order_id]);
      await client.query(
        `UPDATE orders SET payment_status = 'FAILED', delivery_status = 'CANCELLED'
          WHERE order_id = $1`,
        [order.order_id],
      );
      await client.query(
        'UPDATE book_sets SET available_stock = available_stock + 1 WHERE set_id = $1',
        [req.body.setId],
      );
      await client.query('COMMIT');
    } catch (rollbackError) {
      await client.query('ROLLBACK');
      throw rollbackError;
    } finally {
      client.release();
    }
    throw error;
  }
}

async function trackOrder(req, res) {
  const result = await pool.query(
    `SELECT o.order_number, o.total_amount, o.payment_mode, o.payment_status,
            o.delivery_status, o.delhivery_waybill, o.created_at, s.school_name,
            b.set_title
       FROM orders o
       JOIN schools s ON s.school_id = o.school_id
       JOIN book_sets b ON b.set_id = o.set_id
      WHERE o.order_number = $1`,
    [req.params.orderNo],
  );
  if (!result.rows.length) {
    return res.status(404).json({ error: 'Order was not found.' });
  }
  return res.json({ order: result.rows[0] });
}

module.exports = { createOrder, trackOrder };
