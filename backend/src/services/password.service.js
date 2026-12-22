const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const COST = 16384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const SALT_LENGTH = 16;
const DUMMY_SALT = Buffer.alloc(SALT_LENGTH);
const DUMMY_HASH = [
  'scrypt',
  COST,
  BLOCK_SIZE,
  PARALLELIZATION,
  DUMMY_SALT.toString('hex'),
  crypto.scryptSync('not-a-real-password', DUMMY_SALT, KEY_LENGTH, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
  }).toString('hex'),
].join('$');

async function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_LENGTH);
  const hash = await scrypt(password, salt, KEY_LENGTH, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
  });
  return ['scrypt', COST, BLOCK_SIZE, PARALLELIZATION, salt.toString('hex'), hash.toString('hex')].join('$');
}

async function verifyPassword(password, encodedHash) {
  const parts = typeof encodedHash === 'string' ? encodedHash.split('$') : [];
  if (parts.length !== 6 || parts[0] !== 'scrypt'
      || Number(parts[1]) !== COST || Number(parts[2]) !== BLOCK_SIZE
      || Number(parts[3]) !== PARALLELIZATION
      || !/^[a-f\d]{32}$/i.test(parts[4])
      || !/^[a-f\d]{128}$/i.test(parts[5])) {
    await scrypt(password, DUMMY_SALT, KEY_LENGTH, {
      N: COST,
      r: BLOCK_SIZE,
      p: PARALLELIZATION,
    });
    return false;
  }

  const expected = Buffer.from(parts[5], 'hex');
  const actual = await scrypt(password, Buffer.from(parts[4], 'hex'), KEY_LENGTH, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
  });
  return crypto.timingSafeEqual(actual, expected);
}

module.exports = { DUMMY_HASH, hashPassword, verifyPassword };
