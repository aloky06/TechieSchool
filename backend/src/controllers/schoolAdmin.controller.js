const pool = require('../config/db');

async function getAnalytics(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This account is not linked to a school.' });
  }

  const [classes, totals, settlements] = await Promise.all([
    pool.query(
      `WITH classes AS (
         SELECT class_name, academic_year, enrolled_students
           FROM school_classes
          WHERE school_id = $1
         UNION
         SELECT DISTINCT b.class_name, b.academic_year, 0
           FROM book_sets b
          WHERE b.school_id = $1
            AND NOT EXISTS (
              SELECT 1 FROM school_classes sc
               WHERE sc.school_id = b.school_id
                 AND sc.class_name = b.class_name
                 AND sc.academic_year = b.academic_year
            )
       ),
       purchases AS (
         SELECT b.class_name, b.academic_year,
                COUNT(DISTINCT COALESCE(o.student_id::text, o.parent_phone || ':' || o.student_name))
                  FILTER (WHERE o.order_id IS NOT NULL)::integer AS students_purchased,
                COUNT(o.order_id)::integer AS order_count,
                COALESCE(SUM(o.total_amount), 0)::numeric AS gross_sales
           FROM book_sets b
           LEFT JOIN orders o
             ON o.set_id = b.set_id AND o.delivery_status <> 'CANCELLED'
          WHERE b.school_id = $1
          GROUP BY b.class_name, b.academic_year
       )
       SELECT c.class_name, c.academic_year, c.enrolled_students,
              COALESCE(p.students_purchased, 0)::integer AS students_purchased,
              GREATEST(c.enrolled_students - COALESCE(p.students_purchased, 0), 0)::integer
                AS students_pending,
              COALESCE(p.order_count, 0)::integer AS order_count,
              COALESCE(p.gross_sales, 0)::numeric AS gross_sales
         FROM classes c
         LEFT JOIN purchases p USING (class_name, academic_year)
        ORDER BY c.academic_year DESC, c.class_name`,
      [req.user.linkedEntityId],
    ),
    pool.query(
      `SELECT COUNT(*)::integer AS total_orders,
              COALESCE(SUM(total_amount), 0)::numeric AS gross_sales
         FROM orders
        WHERE school_id = $1 AND delivery_status <> 'CANCELLED'`,
      [req.user.linkedEntityId],
    ),
    pool.query(
      `SELECT COALESCE(SUM(ps.school_net_payout), 0)::numeric AS school_net_payout,
              COUNT(*) FILTER (WHERE ps.settlement_status = 'PENDING')::integer AS pending_settlements,
              COUNT(*) FILTER (WHERE ps.settlement_status = 'SETTLED')::integer AS completed_settlements
         FROM payment_settlements ps
         JOIN orders o ON o.order_id = ps.order_id
         WHERE o.school_id = $1 AND o.payment_status = 'PAID'`,
      [req.user.linkedEntityId],
    ),
  ]);
  return res.json({
    classes: classes.rows,
    totals: totals.rows[0],
    settlements: settlements.rows[0],
  });
}

async function listStudents(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This account is not linked to a school.' });
  }
  const result = await pool.query(
    `SELECT student_id, student_name, class_name, academic_year, parent_phone, created_at
       FROM students
      WHERE school_id = $1
      ORDER BY academic_year DESC, class_name, student_name`,
    [req.user.linkedEntityId],
  );
  return res.json({ students: result.rows });
}

async function createStudent(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This account is not linked to a school.' });
  }
  const studentName = typeof req.body.studentName === 'string' ? req.body.studentName.trim() : '';
  const className = typeof req.body.className === 'string' ? req.body.className.trim() : '';
  const academicYear = typeof req.body.academicYear === 'string' ? req.body.academicYear.trim() : '';
  const parentPhone = typeof req.body.parentPhone === 'string'
    ? req.body.parentPhone.replace(/[\s()-]/g, '')
    : '';
  if (!studentName || studentName.length > 120 || !className || className.length > 80
      || !academicYear || academicYear.length > 30 || !/^\+?[1-9]\d{7,14}$/.test(parentPhone)) {
    return res.status(400).json({
      error: 'Provide a student name, a valid class and academic year, and a valid parent/guardian phone number.',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const schoolClass = await client.query(
      `SELECT class_id
         FROM school_classes
        WHERE school_id = $1 AND class_name = $2 AND academic_year = $3
        FOR UPDATE`,
      [req.user.linkedEntityId, className, academicYear],
    );
    if (!schoolClass.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'The selected class has not been configured for this school.' });
    }

    const inserted = await client.query(
      `INSERT INTO students (school_id, class_name, academic_year, student_name, parent_phone)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING student_id, student_name, class_name, academic_year, parent_phone, created_at`,
      [req.user.linkedEntityId, className, academicYear, studentName, parentPhone],
    );
    await client.query(
      `UPDATE school_classes
          SET enrolled_students = GREATEST(
            enrolled_students,
            (SELECT COUNT(*)::integer FROM students
              WHERE school_id = $1 AND class_name = $2 AND academic_year = $3)
          )
        WHERE class_id = $4`,
      [req.user.linkedEntityId, className, academicYear, schoolClass.rows[0].class_id],
    );
    await client.query('COMMIT');
    return res.status(201).json({ student: inserted.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      return res.status(409).json({ error: 'This student is already listed in that class for this parent/guardian.' });
    }
    throw error;
  } finally {
    client.release();
  }
}

async function getSettlements(req, res) {
  if (!req.user.linkedEntityId) {
    return res.status(403).json({ error: 'This account is not linked to a school.' });
  }
  const result = await pool.query(
    `SELECT ps.settlement_id, o.order_number, ps.school_gross_amount,
            ps.school_platform_fee, ps.school_net_payout,
            ps.settlement_status, ps.settled_at, o.created_at
       FROM payment_settlements ps
       JOIN orders o ON o.order_id = ps.order_id
       WHERE o.school_id = $1 AND o.payment_status = 'PAID'
      ORDER BY o.created_at DESC
      LIMIT 200`,
    [req.user.linkedEntityId],
  );
  return res.json({ settlements: result.rows });
}

module.exports = { createStudent, getAnalytics, getSettlements, listStudents };
