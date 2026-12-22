const axios = require('axios');
const crypto = require('crypto');

function generateCode() {
  if (process.env.NODE_ENV !== 'production' && process.env.OTP_PROVIDER === 'mock') {
    return process.env.OTP_DEV_CODE || '123456';
  }
  return String(crypto.randomInt(100000, 1000000));
}

async function sendCode(phone, code) {
  const provider = process.env.OTP_PROVIDER || 'mock';

  if (provider === 'mock') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Mock OTP provider is disabled in production.');
    }
    console.info(`Development OTP for ${phone}: ${code}`);
    return;
  }

  if (provider === 'msg91') {
    if (!process.env.MSG91_AUTH_KEY || !process.env.MSG91_TEMPLATE_ID) {
      throw new Error('MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are required.');
    }
    await axios.get('https://control.msg91.com/api/v5/otp', {
      params: {
        template_id: process.env.MSG91_TEMPLATE_ID,
        mobile: phone.replace(/\D/g, ''),
        otp: code,
      },
      headers: { authkey: process.env.MSG91_AUTH_KEY },
      timeout: 10000,
    });
    return;
  }

  if (provider === 'fast2sms') {
    if (!process.env.FAST2SMS_API_KEY) {
      throw new Error('FAST2SMS_API_KEY is required.');
    }
    await axios.post('https://www.fast2sms.com/dev/bulkV2', {
      route: 'otp',
      variables_values: code,
      numbers: phone.replace(/\D/g, '').slice(-10),
    }, {
      headers: { authorization: process.env.FAST2SMS_API_KEY },
      timeout: 10000,
    });
    return;
  }

  if (provider === 'twilio') {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER } = process.env;
    if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER) {
      throw new Error('Twilio account SID, auth token, and from number are required.');
    }
    const body = new URLSearchParams({
      To: phone,
      From: TWILIO_FROM_NUMBER,
      Body: `Your Techie School verification code is ${code}.`,
    });
    await axios.post(
      `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      body.toString(),
      {
        auth: { username: TWILIO_ACCOUNT_SID, password: TWILIO_AUTH_TOKEN },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
      },
    );
    return;
  }

  throw new Error(`Unsupported OTP_PROVIDER: ${provider}`);
}

module.exports = { generateCode, sendCode };
