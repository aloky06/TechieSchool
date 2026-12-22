const axios = require('axios');

async function bookPickup({ order, publisher }) {
  if (!process.env.DELHIVERY_API_TOKEN) {
    throw new Error('DELHIVERY_API_TOKEN is not configured.');
  }
  if (!publisher.delhivery_pickup_name || !publisher.pickup_address) {
    throw new Error('Publisher Delhivery pickup name and pickup address must be configured.');
  }

  const shipment = {
    name: order.parent_name || 'Parent',
    add: order.delivery_address,
    city: order.city,
    state: order.state,
    pin: order.pincode,
    country: 'India',
    phone: order.parent_phone,
    order: order.order_number,
    payment_mode: order.payment_mode === 'COD' ? 'COD' : 'Pre-paid',
    products_desc: order.set_title,
    total_amount: Number(order.total_amount),
    cod_amount: order.payment_mode === 'COD' ? Number(order.total_amount) : 0,
    quantity: 1,
  };

  const response = await axios.post(
    `${(process.env.DELHIVERY_API_BASE_URL || 'https://track.delhivery.com').replace(/\/$/, '')}/api/cmu/create.json`,
    {
      format: 'json',
      data: JSON.stringify({
        shipments: [shipment],
        pickup_location: {
          name: publisher.delhivery_pickup_name,
          add: publisher.pickup_address,
        },
      }),
    },
    {
      headers: {
        Authorization: `Token ${process.env.DELHIVERY_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      timeout: 20000,
    },
  );

  const waybill = response.data && (
    response.data.packages && response.data.packages[0] && response.data.packages[0].waybill
      || response.data.waybill
  );
  if (!waybill) {
    throw new Error(`Delhivery did not return a waybill: ${JSON.stringify(response.data)}`);
  }
  return String(waybill);
}

module.exports = { bookPickup };
