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
                COUNT(DISTINCT o.student_name)::integer AS students_purchased,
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

module.exports = { getAnalytics, getSettlements };
