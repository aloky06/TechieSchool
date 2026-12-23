const test = require('node:test');
const assert = require('node:assert/strict');
const orderController = require('../src/controllers/order.controller');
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

function studentBookSet(parentPhone) {
  return {
    set_id: 4,
    school_id: 2,
    publisher_id: 3,
    set_title: 'Class 5 books',
    price: '1000.00',
    available_stock: 2,
    class_name: 'Class 5',
    commission_percent: '60.00',
    school_platform_fee_percent: '5.00',
    school_bank_account_id: null,
    publisher_platform_fee_percent: '5.00',
    is_inhouse: false,
    publisher_bank_account_id: null,
    student_id: 11,
    student_name: 'Asha',
    parent_phone: parentPhone,
  };
}

test('creates an order using the registered student linked to the parent phone', async () => {
  const originalConnect = pool.connect;
  const queries = [];
  pool.connect = async () => ({
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.includes('JOIN students st')) return { rows: [studentBookSet('+919876543210')] };
      if (sql.includes('INSERT INTO orders')) {
        return { rows: [{ order_id: 20, order_number: 'TS-20', total_amount: '1000.00', payment_mode: 'COD', payment_status: 'COD_PENDING', delivery_status: 'PROCESSING' }] };
      }
      return { rows: [] };
    },
    release() {},
  });

  try {
    const res = createResponse();
    await orderController.createOrder({
      body: {
        setId: 4,
        studentId: 11,
        deliveryAddress: '1 School Road',
        city: 'Varanasi',
        state: 'Uttar Pradesh',
        pincode: '221001',
        paymentMode: 'COD',
      },
      user: { phone: '+919876543210' },
    }, res);

    assert.equal(res.statusCode, 201);
    assert.deepEqual(queries.find((query) => query.sql.includes('JOIN students st')).values, [
      4, 11, '+919876543210',
    ]);
    assert.deepEqual(queries.find((query) => query.sql.includes('INSERT INTO orders')).values.slice(1, 8), [
      2, 4, 11, 3, 'Asha', '+919876543210', '1 School Road',
    ]);
  } finally {
    pool.connect = originalConnect;
  }
});
