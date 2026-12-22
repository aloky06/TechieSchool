const test = require('node:test');
const assert = require('node:assert/strict');
const passwordService = require('../src/services/password.service');

test('hashes passwords and only verifies the matching password', async () => {
  const hash = await passwordService.hashPassword('correct horse battery');

  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await passwordService.verifyPassword('correct horse battery', hash), true);
  assert.equal(await passwordService.verifyPassword('incorrect password', hash), false);
});

test('rejects malformed password hashes without throwing', async () => {
  assert.equal(await passwordService.verifyPassword('some password', 'invalid'), false);
});
