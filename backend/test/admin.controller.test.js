const test = require('node:test');
const assert = require('node:assert/strict');
const adminController = require('../src/controllers/admin.controller');
const pool = require('../src/config/db');
const passwordService = require('../src/services/password.service');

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

test('creates linked school-admin and publisher users with hashed passwords', async () => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (sql, values) => {
    queries.push({ sql, values });
    return {
      rows: [{
        user_id: queries.length,
        phone: values[0],
        role: values[1],
        linked_entity_id: values[2],
        login_id: values[3],
        has_password: true,
      }],
    };
  };

  try {
    for (const [role, linkedEntityId] of [['SCHOOL_ADMIN', '12'], ['VENDOR', '34']]) {
      const res = createResponse();
      await adminController.createUser({
        body: {
          phone: '+91 (98765) 43210',
          role,
          linkedEntityId,
          loginId: `${role.toLowerCase()}-login`,
          password: 'a-long-test-password',
        },
      }, res);

      assert.equal(res.statusCode, 201);
      assert.equal(res.body.user.role, role);
      assert.equal(res.body.user.linked_entity_id, Number(linkedEntityId));
      assert.equal(queries.at(-1).values[0], '+919876543210');
      assert.equal(await passwordService.verifyPassword('a-long-test-password', queries.at(-1).values[4]), true);
      assert.match(queries.at(-1).sql, role === 'SCHOOL_ADMIN' ? /FROM schools/ : /FROM publishers/);
    }
  } finally {
    pool.query = originalQuery;
  }
});

test('rejects school and publisher users without a linked entity', async () => {
  const originalQuery = pool.query;
  let queried = false;
  pool.query = async () => {
    queried = true;
    return { rows: [] };
  };

  try {
    for (const role of ['SCHOOL_ADMIN', 'VENDOR']) {
      const res = createResponse();
      await adminController.createUser({
        body: {
          phone: '+919876543210',
          role,
          loginId: 'valid-login',
          password: 'a-long-test-password',
        },
      }, res);
      assert.equal(res.statusCode, 400);
    }
    assert.equal(queried, false);
  } finally {
    pool.query = originalQuery;
  }
});

test('returns platform-wide school, publisher, parent, and student data to admin summary', async () => {
  const originalQuery = pool.query;
  const results = [
    { rows: [{ schools: 1, publishers: 2, orders: 3, parents: 4, students: 5 }] },
    { rows: [{ school_id: 1, school_name: 'School' }] },
    { rows: [{ publisher_id: 2, publisher_name: 'Publisher' }] },
    { rows: [{ user_id: 3, phone: '+919876543210', students: 1, orders: 2 }] },
    { rows: [{ student_id: 7, student_name: 'Student', school_name: 'School' }] },
    { rows: [{ student_name: 'Student', school_name: 'School', publisher_name: 'Publisher' }] },
    { rows: [{ platform_revenue: 0, pending_settlements: 0 }] },
    { rows: [{ order_number: 'TS-1' }] },
  ];
  let index = 0;
  pool.query = async () => results[index++];

  try {
    const res = createResponse();
    await adminController.getSummary({}, res);

    assert.equal(res.body.counts.parents, 4);
    assert.equal(res.body.counts.students, 5);
    assert.equal(res.body.schools[0].school_name, 'School');
    assert.equal(res.body.publishers[0].publisher_name, 'Publisher');
    assert.equal(res.body.parents[0].phone, '+919876543210');
    assert.equal(res.body.students[0].student_name, 'Student');
    assert.equal(res.body.studentOrders[0].publisher_name, 'Publisher');
  } finally {
    pool.query = originalQuery;
  }
});
