const pool = require('../config/db');
const delhiveryService = require('../services/delhivery.service');

async function listOrders(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This vendor account is not linked to a publisher.' });
  }
  const result = await pool.query(
    `SELECT o.order_id, o.order_number, o.student_name, o.parent_phone,
            o.delivery_address, o.city, o.state, o.pincode, o.total_amount,
            o.payment_mode, o.payment_status, o.delivery_status, o.delhivery_waybill,
            o.created_at, s.school_name, b.class_name, b.set_title
       FROM orders o
       JOIN schools s ON s.school_id = o.school_id
       JOIN book_sets b ON b.set_id = o.set_id
      WHERE o.publisher_id = $1
      ORDER BY o.created_at DESC
      LIMIT 200`,
    [req.user.linkedEntityId],
  );
  return res.json({ orders: result.rows });
}

async function listBookSets(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This vendor account is not linked to a publisher.' });
  }
  const result = await pool.query(
    `SELECT b.set_id, b.school_id, s.school_name, b.class_name, b.set_title,
            b.price, b.available_stock, b.academic_year
       FROM book_sets b
       JOIN schools s ON s.school_id = b.school_id
      WHERE b.publisher_id = $1
      ORDER BY s.school_name, b.class_name`,
    [req.user.linkedEntityId],
  );
  return res.json({ bookSets: result.rows });
}

async function createBookSet(req, res) {
  const schoolId = Number(req.body.schoolId);
  const className = typeof req.body.className === 'string' ? req.body.className.trim() : '';
  const title = typeof req.body.setTitle === 'string' ? req.body.setTitle.trim() : '';
  const price = Number(req.body.price);
  const stock = Number(req.body.availableStock);
  const academicYear = typeof req.body.academicYear === 'string' ? req.body.academicYear.trim() : '';
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This vendor account is not linked to a publisher.' });
  }
  if (!Number.isSafeInteger(schoolId) || schoolId < 1 || !className || className.length > 80
      || !title || title.length > 200 || !Number.isFinite(price) || price < 0
      || !Number.isSafeInteger(stock) || stock < 0 || !academicYear || academicYear.length > 30) {
    return res.status(400).json({ error: 'Provide a school, class, title, valid price, stock, and academic year.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO book_sets (
         school_id, publisher_id, class_name, set_title, price, available_stock, academic_year
       )
       SELECT school_id, $2, $3, $4, $5, $6, $7
         FROM schools
        WHERE school_id = $1 AND status = 'ACTIVE'
       RETURNING set_id, school_id, publisher_id, class_name, set_title, price, available_stock, academic_year`,
      [schoolId, req.user.linkedEntityId, className, title, price, stock, academicYear],
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Active school was not found.' });
    }
    return res.status(201).json({ bookSet: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'This publisher already has a set for that school, class, and year.' });
    }
    throw error;
  }
}

async function updateBookSet(req, res) {
  const setId = Number(req.params.id);
  const price = req.body.price === undefined ? null : Number(req.body.price);
  const stock = req.body.availableStock === undefined ? null : Number(req.body.availableStock);
  const title = req.body.setTitle === undefined
    ? null
    : (typeof req.body.setTitle === 'string' ? req.body.setTitle.trim() : '');
  if (!Number.isSafeInteger(setId) || setId < 1
      || (price !== null && (!Number.isFinite(price) || price < 0))
      || (stock !== null && (!Number.isSafeInteger(stock) || stock < 0))
      || (title !== null && (!title || title.length > 200))
      || (price === null && stock === null && title === null)) {
    return res.status(400).json({ error: 'Provide a valid set ID and at least one valid title, price, or stock value.' });
  }
  const result = await pool.query(
    `UPDATE book_sets
        SET price = COALESCE($1, price),
            available_stock = COALESCE($2, available_stock),
            set_title = COALESCE($3, set_title)
      WHERE set_id = $4 AND publisher_id = $5
      RETURNING set_id, school_id, class_name, set_title, price, available_stock, academic_year`,
    [price, stock, title, setId, req.user.linkedEntityId],
  );
  if (!result.rows.length) {
    return res.status(404).json({ error: 'Book set was not found for this publisher.' });
  }
  return res.json({ bookSet: result.rows[0] });
}

async function getSettlements(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This vendor account is not linked to a publisher.' });
  }
  const result = await pool.query(
    `SELECT ps.settlement_id, o.order_number, ps.publisher_gross_amount,
            ps.publisher_platform_fee, ps.publisher_net_payout,
            ps.settlement_status, ps.settled_at, o.created_at
       FROM payment_settlements ps
       JOIN orders o ON o.order_id = ps.order_id
      WHERE o.publisher_id = $1 AND o.payment_status = 'PAID'
      ORDER BY o.created_at DESC
      LIMIT 200`,
    [req.user.linkedEntityId],
  );
  return res.json({ settlements: result.rows });
}

async function readyToServe(req, res) {
  const orderId = Number(req.params.id);
  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return res.status(400).json({ error: 'A valid order ID is required.' });
  }
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This vendor account is not linked to a publisher.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT o.*, p.delhivery_pickup_name, p.pickup_address,
              b.set_title
         FROM orders o
         JOIN publishers p ON p.publisher_id = o.publisher_id
         JOIN book_sets b ON b.set_id = o.set_id
        WHERE o.order_id = $1 AND o.publisher_id = $2
        FOR UPDATE OF o`,
      [orderId, req.user.linkedEntityId],
    );
    if (!result.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order was not found for this publisher.' });
    }
    const order = result.rows[0];
    if (order.delhivery_waybill && order.delivery_status === 'READY_TO_SERVE') {
      await client.query('COMMIT');
      return res.json({ order: { orderId, deliveryStatus: order.delivery_status, waybill: order.delhivery_waybill } });
    }
    if (!['PROCESSING', 'PACKED'].includes(order.delivery_status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: `Order cannot be marked ready from ${order.delivery_status}.` });
    }
    if (order.payment_mode === 'ONLINE' && order.payment_status !== 'PAID') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Online payment must be confirmed before pickup booking.' });
    }

    const waybill = await delhiveryService.bookPickup({ order, publisher: order });
    await client.query(
      `UPDATE orders
          SET delivery_status = 'READY_TO_SERVE', delhivery_waybill = $1
        WHERE order_id = $2`,
      [waybill, orderId],
    );
    await client.query('COMMIT');
    return res.json({ order: { orderId, deliveryStatus: 'READY_TO_SERVE', waybill } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createBookSet,
  getSettlements,
  listBookSets,
  listOrders,
  readyToServe,
  updateBookSet,
};
