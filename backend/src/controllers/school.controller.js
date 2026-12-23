const pool = require('../config/db');

async function getSchool(req, res) {
  const result = await pool.query(
    `SELECT school_id, school_name, school_code, commission_percent, status
       FROM schools
      WHERE school_code = $1 AND status = 'ACTIVE'`,
    [req.params.code],
  );
  if (!result.rows.length) {
    return res.status(404).json({ error: 'School code was not found or is inactive.' });
  }
  return res.json({ school: result.rows[0] });
}

async function getBookSets(req, res) {
  const school = await pool.query(
    `SELECT school_id FROM schools WHERE school_code = $1 AND status = 'ACTIVE'`,
    [req.params.code],
  );
  if (!school.rows.length) {
    return res.status(404).json({ error: 'School code was not found or is inactive.' });
  }
  const result = await pool.query(
    `SELECT set_id, class_name, set_title, price, available_stock, academic_year
       FROM book_sets
      WHERE school_id = $1
      ORDER BY class_name, set_title`,
    [school.rows[0].school_id],
  );
  return res.json({ bookSets: result.rows });
}

async function getParentStudents(req, res) {
  const className = typeof req.query.class === 'string' ? req.query.class.trim() : '';
  const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';
  if (!className || className.length > 80 || !academicYear || academicYear.length > 30) {
    return res.status(400).json({ error: 'A valid class and academic year are required.' });
  }
  const result = await pool.query(
    `SELECT st.student_id, st.student_name, st.class_name, st.academic_year
       FROM students st
       JOIN schools s ON s.school_id = st.school_id
      WHERE s.school_code = $1 AND s.status = 'ACTIVE'
        AND st.parent_phone = $2
        AND st.class_name = $3 AND st.academic_year = $4
      ORDER BY st.student_name`,
    [req.params.code, req.user.phone, className, academicYear],
  );
  return res.json({ students: result.rows });
}

module.exports = { getBookSets, getParentStudents, getSchool };
