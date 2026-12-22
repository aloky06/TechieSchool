const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const otpService = require('../services/otp.service');
const passwordService = require('../services/password.service');

function normalizePhone(value) {
  return typeof value === 'string' ? value.replace(/[\s()-]/g, '') : '';
}

function isValidPhone(phone) {
  return /^\+?[1-9]\d{7,14}$/.test(phone);
}

async function requestOtp(req, res) {
  const phone = normalizePhone(req.body.phone);
  if (!isValidPhone(phone)) {
    return res.status(400).json({ error: 'Enter a valid phone number, including country code if needed.' });
  }

  const recent = await pool.query(
    `SELECT COUNT(*)::integer AS count
       FROM otp_verifications
      WHERE phone = $1 AND created_at > NOW() - INTERVAL '15 minutes'`,
    [phone],
  );
  if (recent.rows[0].count >= 5) {
    return res.status(429).json({ error: 'Too many OTP requests. Please try again later.' });
  }

  const code = otpService.generateCode();
  const expiresAt = new Date(Date.now() + Number(process.env.OTP_EXPIRY_MINUTES || 5) * 60 * 1000);
  const digest = crypto.createHash('sha256').update(code).digest('hex');
  const inserted = await pool.query(
    `INSERT INTO otp_verifications (phone, otp_code, expires_at)
     VALUES ($1, $2, $3) RETURNING id`,
    [phone, digest, expiresAt],
  );

  try {
    await otpService.sendCode(phone, code);
  } catch (error) {
    await pool.query('DELETE FROM otp_verifications WHERE id = $1', [inserted.rows[0].id]);
    throw error;
  }

  return res.json({
    message: 'Verification code sent.',
    ...(process.env.NODE_ENV !== 'production' && process.env.OTP_PROVIDER === 'mock'
      ? { developmentCode: code }
      : {}),
  });
}

async function verifyOtp(req, res) {
  const phone = normalizePhone(req.body.phone);
  const code = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
  if (!isValidPhone(phone) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'A valid phone number and six-digit OTP are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT id, otp_code, attempts
         FROM otp_verifications
        WHERE phone = $1 AND verified = FALSE AND expires_at > NOW()
          AND attempts < 5
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE`,
      [phone],
    );
    if (!result.rows.length) {
      await client.query('ROLLBACK');
      return res.status(401).json({ error: 'OTP is invalid or expired. Request a new code.' });
    }

    const submitted = crypto.createHash('sha256').update(code).digest();
    const saved = Buffer.from(result.rows[0].otp_code, 'hex');
    if (submitted.length !== saved.length || !crypto.timingSafeEqual(submitted, saved)) {
      await client.query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1', [
        result.rows[0].id,
      ]);
      await client.query('COMMIT');
      return res.status(401).json({ error: 'Incorrect OTP.' });
    }

    await client.query('UPDATE otp_verifications SET verified = TRUE WHERE id = $1', [
      result.rows[0].id,
    ]);
    const userResult = await client.query(
      `INSERT INTO users (phone, role)
       VALUES ($1, 'PARENT')
       ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
       RETURNING user_id, phone, role, linked_entity_id`,
      [phone],
    );
    await client.query('COMMIT');

    const user = userResult.rows[0];
    const token = jwt.sign({
      userId: user.user_id,
      phone: user.phone,
      role: user.role,
      linkedEntityId: user.linked_entity_id,
    }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.json({ token, user });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function loginWithPassword(req, res) {
  const loginId = typeof req.body.loginId === 'string' ? req.body.loginId.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!loginId || loginId.length > 50 || !password || password.length > 128) {
    return res.status(400).json({ error: 'A valid login ID and password are required.' });
  }

  const result = await pool.query(
    `SELECT user_id, phone, role, linked_entity_id, password_hash
       FROM users
      WHERE LOWER(login_id) = LOWER($1)
      LIMIT 1`,
    [loginId],
  );
  const user = result.rows[0];
  const passwordMatches = await passwordService.verifyPassword(
    password,
    user?.password_hash || passwordService.DUMMY_HASH,
  );
  if (!user || !passwordMatches) {
    return res.status(401).json({ error: 'Login ID or password is incorrect.' });
  }

  const token = jwt.sign({
    userId: user.user_id,
    phone: user.phone,
    role: user.role,
    linkedEntityId: user.linked_entity_id,
  }, process.env.JWT_SECRET, { expiresIn: '7d' });
  return res.json({
    token,
    user: {
      user_id: user.user_id,
      phone: user.phone,
      role: user.role,
      linked_entity_id: user.linked_entity_id,
    },
  });
}

module.exports = { loginWithPassword, requestOtp, verifyOtp };
