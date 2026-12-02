import { createHash, randomBytes } from 'node:crypto';

const name = process.argv[2];
if (!name || !/^[\w.-]{1,64}$/.test(name)) {
  console.error('用法：node invite.mjs 用户名');
  process.exit(1);
}
const password = randomBytes(18).toString('base64url');
const hash = createHash('sha256').update(password).digest('hex');
console.log('发给用户的登录信息：' + name + ' / ' + password);
console.log('合并到 TRAVEL_ACCOUNTS_JSON：' + JSON.stringify({[name]:hash}));
