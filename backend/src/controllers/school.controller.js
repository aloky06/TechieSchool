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

module.exports = { getBookSets, getSchool };
