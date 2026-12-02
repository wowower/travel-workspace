import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

export function openCredits(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS credits (account TEXT PRIMARY KEY, balance INTEGER NOT NULL CHECK(balance >= 0))');
  const lookup = db.prepare('SELECT balance FROM credits WHERE account=?');
  const debit = db.prepare('UPDATE credits SET balance=balance-1 WHERE account=? AND balance>0');
  const add = db.prepare('INSERT INTO credits VALUES (?,?) ON CONFLICT(account) DO UPDATE SET balance=balance+excluded.balance');
  return {
    balance: account => lookup.get(account)?.balance ?? 0,
    consume: account => debit.run(account).changes === 1,
    grant: (account, amount) => add.run(account, amount)
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , path, account, quantity] = process.argv;
  const amount = Number(quantity);
  if (!path || !/^[\w.-]{1,64}$/.test(account || '') || !Number.isSafeInteger(amount) || amount < 1) {
    throw new Error('用法：node credits.mjs 数据库路径 用户名 次数');
  }
  const credits = openCredits(path);
  credits.grant(account, amount);
  console.log(account + ' 剩余次数：' + credits.balance(account));
}
