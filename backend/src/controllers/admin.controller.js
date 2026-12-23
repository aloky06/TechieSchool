const crypto = require('crypto');
const QRCode = require('qrcode');
const pool = require('../config/db');
const passwordService = require('../services/password.service');

function makeSchoolCode() {
  return `TS${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function getSummary(req, res) {
  const [counts, schools, publishers, parents, students, studentOrders, settlements, orders] = await Promise.all([
    pool.query(
      `SELECT (SELECT COUNT(*)::integer FROM schools) AS schools,
              (SELECT COUNT(*)::integer FROM publishers) AS publishers,
              (SELECT COUNT(*)::integer FROM orders) AS orders,
              (SELECT COUNT(*)::integer FROM users WHERE role = 'PARENT') AS parents,
              (SELECT COUNT(*)::integer FROM students) AS students`,
    ),
    pool.query(
      `SELECT school_id, school_name, school_code, qr_code_url,
              commission_percent, platform_fee_percent, status, created_at
         FROM schools
        ORDER BY created_at DESC`,
    ),
    pool.query(
      `SELECT publisher_id, publisher_name, contact_email, contact_phone,
              platform_fee_percent, is_inhouse, created_at
         FROM publishers
        ORDER BY created_at DESC`,
    ),
    pool.query(
      `SELECT u.user_id, u.phone,
              COUNT(DISTINCT st.student_id)::integer AS students,
              COUNT(DISTINCT o.order_id)::integer AS orders,
              u.created_at
         FROM users u
         LEFT JOIN students st ON st.parent_phone = u.phone
         LEFT JOIN orders o
           ON o.parent_phone = u.phone AND o.delivery_status <> 'CANCELLED'
        WHERE u.role = 'PARENT'
        GROUP BY u.user_id
        ORDER BY u.created_at DESC`,
    ),
    pool.query(
      `SELECT st.student_id, st.student_name, st.parent_phone, s.school_name,
              st.class_name, st.academic_year,
              COUNT(DISTINCT o.order_id)::integer AS orders,
              COUNT(DISTINCT o.order_id) FILTER (WHERE o.payment_status = 'PAID')::integer AS paid_orders
         FROM students st
         JOIN schools s ON s.school_id = st.school_id
         LEFT JOIN orders o
           ON o.student_id = st.student_id AND o.delivery_status <> 'CANCELLED'
        GROUP BY st.student_id, s.school_name
        ORDER BY s.school_name, st.class_name, st.student_name`,
    ),
    pool.query(
      `SELECT o.student_name, o.parent_phone, s.school_name, p.publisher_name,
              b.class_name, o.order_number, o.payment_status, o.delivery_status,
              o.created_at
         FROM orders o
         JOIN schools s ON s.school_id = o.school_id
         JOIN publishers p ON p.publisher_id = o.publisher_id
         JOIN book_sets b ON b.set_id = o.set_id
        ORDER BY o.created_at DESC`,
    ),
    pool.query(
      `SELECT COALESCE(SUM(ps.total_platform_revenue), 0)::numeric AS platform_revenue,
              COUNT(*) FILTER (WHERE ps.settlement_status = 'PENDING')::integer AS pending_settlements
         FROM payment_settlements ps
         JOIN orders o ON o.order_id = ps.order_id
        WHERE o.payment_status = 'PAID'`,
    ),
    pool.query(
      `SELECT o.order_number, o.total_amount, o.payment_status, o.delivery_status,
              o.created_at, s.school_name, p.publisher_name
         FROM orders o
         JOIN schools s ON s.school_id = o.school_id
         JOIN publishers p ON p.publisher_id = o.publisher_id
        ORDER BY o.created_at DESC
        LIMIT 50`,
    ),
  ]);
  return res.json({
    counts: counts.rows[0],
    schools: schools.rows,
    publishers: publishers.rows,
    parents: parents.rows,
    students: students.rows,
    studentOrders: studentOrders.rows,
    totals: { ...counts.rows[0], ...settlements.rows[0] },
    recentOrders: orders.rows,
  });
}

async function createSchool(req, res) {
  const name = typeof req.body.schoolName === 'string' ? req.body.schoolName.trim() : '';
  if (!name || name.length > 200) {
    return res.status(400).json({ error: 'A school name of up to 200 characters is required.' });
  }
  const commission = req.body.commissionPercent === undefined ? 60 : Number(req.body.commissionPercent);
  const fee = req.body.platformFeePercent === undefined ? 5 : Number(req.body.platformFeePercent);
  if (!Number.isFinite(commission) || commission < 0 || commission > 100
      || !Number.isFinite(fee) || fee < 0 || fee > 100) {
    return res.status(400).json({ error: 'Commission and fee percentages must be between 0 and 100.' });
  }

  const code = makeSchoolCode();
  const frontendUrl = (
    process.env.FRONTEND_URL || req.get('origin') || 'https://techie-school.vercel.app'
  ).replace(/\/$/, '');
  const qrCodeUrl = await QRCode.toDataURL(`${frontendUrl}/school/${code}`);
  const result = await pool.query(
    `INSERT INTO schools (
       school_name, school_code, qr_code_url, commission_percent,
       platform_fee_percent, linked_bank_account_id
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING school_id, school_name, school_code, qr_code_url, commission_percent,
               platform_fee_percent, linked_bank_account_id, status`,
    [
      name, code, qrCodeUrl, commission, fee,
      typeof req.body.linkedBankAccountId === 'string' ? req.body.linkedBankAccountId.trim() || null : null,
    ],
  );
  return res.status(201).json({ school: result.rows[0] });
}

async function createPublisher(req, res) {
  const name = typeof req.body.publisherName === 'string' ? req.body.publisherName.trim() : '';
  const email = typeof req.body.contactEmail === 'string' ? req.body.contactEmail.trim() : null;
  const phone = typeof req.body.contactPhone === 'string' ? req.body.contactPhone.trim() : null;
  const isInhouse = req.body.isInhouse === true;
  const fee = req.body.platformFeePercent === undefined ? 5 : Number(req.body.platformFeePercent);
  if (!name || name.length > 200 || !Number.isFinite(fee) || fee < 0 || fee > 100) {
    return res.status(400).json({ error: 'A publisher name and valid fee percentage are required.' });
  }
  const result = await pool.query(
    `INSERT INTO publishers (
       publisher_name, contact_email, contact_phone, delhivery_pickup_name,
       pickup_address, platform_fee_percent, is_inhouse, linked_bank_account_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING publisher_id, publisher_name, contact_email, contact_phone,
               delhivery_pickup_name, pickup_address, platform_fee_percent,
               is_inhouse, linked_bank_account_id, created_at`,
    [
      name, email, phone,
      typeof req.body.delhiveryPickupName === 'string' ? req.body.delhiveryPickupName.trim() : null,
      typeof req.body.pickupAddress === 'string' ? req.body.pickupAddress.trim() : null,
      fee, isInhouse,
      typeof req.body.linkedBankAccountId === 'string' ? req.body.linkedBankAccountId.trim() : null,
    ],
  );
  return res.status(201).json({ publisher: result.rows[0] });
}

async function configureClass(req, res) {
  const schoolId = Number(req.body.schoolId);
  const className = typeof req.body.className === 'string' ? req.body.className.trim() : '';
  const academicYear = typeof req.body.academicYear === 'string' ? req.body.academicYear.trim() : '';
  const enrolledStudents = Number(req.body.enrolledStudents);
  if (!Number.isSafeInteger(schoolId) || schoolId < 1 || !className || className.length > 80
      || !academicYear || academicYear.length > 30
      || !Number.isSafeInteger(enrolledStudents) || enrolledStudents < 0) {
    return res.status(400).json({ error: 'Provide a valid school, class, academic year, and enrollment count.' });
  }
  const result = await pool.query(
    `INSERT INTO school_classes (school_id, class_name, academic_year, enrolled_students)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (school_id, class_name, academic_year)
     DO UPDATE SET enrolled_students = EXCLUDED.enrolled_students
     RETURNING class_id, school_id, class_name, academic_year, enrolled_students`,
    [schoolId, className, academicYear, enrolledStudents],
  );
  return res.status(201).json({ schoolClass: result.rows[0] });
}

async function listUsers(req, res) {
  const result = await pool.query(
    `SELECT user_id, phone, role, linked_entity_id, login_id,
            (password_hash IS NOT NULL) AS has_password
       FROM users
      ORDER BY role, user_id`,
  );
  return res.json({ users: result.rows });
}

async function getUserOptions(req, res) {
  const [schools, publishers] = await Promise.all([
    pool.query(
      `SELECT school_id, school_name
         FROM schools
        WHERE status = 'ACTIVE'
        ORDER BY school_name`,
    ),
    pool.query(
      `SELECT publisher_id, publisher_name
         FROM publishers
        ORDER BY publisher_name`,
    ),
  ]);
  return res.json({ schools: schools.rows, publishers: publishers.rows });
}

async function createUser(req, res) {
  const phone = typeof req.body.phone === 'string'
    ? req.body.phone.replace(/[\s()-]/g, '')
    : '';
  const role = typeof req.body.role === 'string' ? req.body.role : '';
  const loginId = typeof req.body.loginId === 'string' ? req.body.loginId.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const rawEntityId = req.body.linkedEntityId;
  const linkedEntityId = rawEntityId === undefined || rawEntityId === null || rawEntityId === ''
    ? null
    : Number(rawEntityId);
  const validRoles = ['PARENT', 'VENDOR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];
  const needsEntity = role === 'VENDOR' || role === 'SCHOOL_ADMIN';

  if (!/^\+?[1-9]\d{7,14}$/.test(phone)
      || !validRoles.includes(role)
      || !/^[A-Za-z0-9._-]{3,50}$/.test(loginId)
      || password.length < 12 || password.length > 128
      || (needsEntity && (!Number.isSafeInteger(linkedEntityId) || linkedEntityId < 1))
      || (!needsEntity && linkedEntityId !== null)) {
    return res.status(400).json({
      error: 'Provide a valid phone, role, linked school or publisher when required, login ID, and 12-128 character password.',
    });
  }

  const passwordHash = await passwordService.hashPassword(password);
  try {
    const result = await pool.query(
      `INSERT INTO users (phone, role, linked_entity_id, login_id, password_hash)
       SELECT $1, $2, $3, $4, $5
        WHERE ($2 = 'SCHOOL_ADMIN' AND EXISTS (
                 SELECT 1 FROM schools WHERE school_id = $3 AND status = 'ACTIVE'
               ))
           OR ($2 = 'VENDOR' AND EXISTS (
                 SELECT 1 FROM publishers WHERE publisher_id = $3
               ))
           OR ($2 IN ('PARENT', 'SUPER_ADMIN') AND $3 IS NULL)
       RETURNING user_id, phone, role, linked_entity_id, login_id,
                 (password_hash IS NOT NULL) AS has_password`,
      [phone, role, linkedEntityId, loginId, passwordHash],
    );
    if (!result.rows.length) {
      return res.status(400).json({ error: 'The selected school or publisher was not found or is inactive.' });
    }
    return res.status(201).json({ user: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'That phone number or login ID is already assigned to another user.' });
    }
    throw error;
  }
}

async function setUserCredentials(req, res) {
  const userId = Number(req.params.id);
  const loginId = typeof req.body.loginId === 'string' ? req.body.loginId.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!Number.isSafeInteger(userId) || userId < 1
      || !/^[A-Za-z0-9._-]{3,50}$/.test(loginId)
      || password.length < 12 || password.length > 128) {
    return res.status(400).json({
      error: 'Use a valid user ID, a 3-50 character login ID, and a password of 12-128 characters.',
    });
  }

  const passwordHash = await passwordService.hashPassword(password);
  try {
    const result = await pool.query(
      `UPDATE users
          SET login_id = $1, password_hash = $2
        WHERE user_id = $3
        RETURNING user_id, phone, role, linked_entity_id, login_id`,
      [loginId, passwordHash, userId],
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'User account was not found.' });
    }
    return res.json({ user: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'That login ID is already assigned to another user.' });
    }
    throw error;
  }
}

module.exports = {
  configureClass,
  createPublisher,
  createSchool,
  createUser,
  getSummary,
  getUserOptions,
  listUsers,
  setUserCredentials,
};
