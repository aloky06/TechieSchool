const test = require('node:test');
const assert = require('node:assert/strict');
const schoolController = require('../src/controllers/school.controller');
const schoolAdminController = require('../src/controllers/schoolAdmin.controller');
const pool = require('../src/config/db');

function createResponse() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('school roster entry is tied to a configured class and updates enrollment', async () => {
  const originalConnect = pool.connect;
  const queries = [];
  pool.connect = async () => ({
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.includes('SELECT class_id')) return { rows: [{ class_id: 9 }] };
      if (sql.includes('INSERT INTO students')) {
        return { rows: [{ student_id: 21, student_name: 'Asha', parent_phone: '+919876543210' }] };
      }
      return { rows: [] };
    },
    release() {},
  });

  try {
    const res = createResponse();
    await schoolAdminController.createStudent({
      user: { linkedEntityId: 3 },
      body: {
        studentName: ' Asha ',
        className: 'Class 5',
        academicYear: '2026-27',
        parentPhone: '+91 (98765) 43210',
      },
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.student.student_id, 21);
    assert.deepEqual(queries.find((query) => query.sql.includes('INSERT INTO students')).values, [
      3, 'Class 5', '2026-27', 'Asha', '+919876543210',
    ]);
    assert.ok(queries.some((query) => query.sql.includes('UPDATE school_classes')));
    assert.ok(queries.some((query) => query.sql === 'COMMIT'));
  } finally {
    pool.connect = originalConnect;
  }
});

test('parent student lookup is filtered by the logged-in guardian phone', async () => {
  const originalQuery = pool.query;
  let queryValues;
  pool.query = async (_sql, values) => {
    queryValues = values;
    return { rows: [{ student_id: 21, student_name: 'Asha' }] };
  };

  try {
    const res = createResponse();
    await schoolController.getParentStudents({
      params: { code: 'TSCHOOL1' },
      query: { class: 'Class 5', academicYear: '2026-27' },
      user: { phone: '+919876543210' },
    }, res);

    assert.deepEqual(queryValues, ['TSCHOOL1', '+919876543210', 'Class 5', '2026-27']);
    assert.deepEqual(res.body.students, [{ student_id: 21, student_name: 'Asha' }]);
  } finally {
    pool.query = originalQuery;
  }
});
