import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { runCloudAgent } from './cloud-agent.mjs';

const directory = fileURLToPath(new URL('.', import.meta.url));
const planner = await readFile(new URL('planner.md', import.meta.url), 'utf8');
const token = randomBytes(24).toString('hex');
const configuredPassword = process.env.TRAVEL_APP_PASSWORD;
const hosted = (process.env.TRAVEL_APP_HOST || '127.0.0.1') !== '127.0.0.1';
const contact = process.env.TRAVEL_CONTACT_EMAIL || '3639170981@qq.com';
const credits = hosted && process.env.TRAVEL_CREDITS_DB && process.env.OPENAI_API_KEY
  ? (await import('./credits.mjs')).openCredits(process.env.TRAVEL_CREDITS_DB) : null;
const accounts = new Map(Object.entries(JSON.parse(process.env.TRAVEL_ACCOUNTS_JSON || '{}')));
const bootstrapPassword = process.env.TRAVEL_BOOTSTRAP_PASSWORD;
if (hosted && bootstrapPassword && !accounts.has('owner')) {
  if (bootstrapPassword.length < 16) throw new Error('初始账号密码至少需要 16 字符。');
  accounts.set('owner', createHash('sha256').update(bootstrapPassword).digest('hex'));
}
if (hosted && (!/^[\w.!%+-]+@[\w.-]+\.[a-z]{2,}$/i.test(contact) || !accounts.size ||
    [...accounts].some(([user, hash]) => !/^[\w.-]{1,64}$/.test(user) || !/^[a-f0-9]{64}$/.test(hash)))) {
  throw new Error('服务器部署需要有效的 TRAVEL_CONTACT_EMAIL 和 TRAVEL_ACCOUNTS_JSON。');
}
const password = configuredPassword || randomBytes(16).toString('base64url');
const expectedAuthorization = Buffer.from('Basic ' + Buffer.from('travel:' + password).toString('base64'));
const page = (await readFile(new URL('index.html', import.meta.url), 'utf8'))
  .replace('<head>', '<head><meta name="local-agent-token" content="' + token + '">' +
    (hosted ? '<meta name="agent-provider" content="personal-key">' :
      process.env.OPENAI_API_KEY ? '<meta name="agent-provider" content="cloud">' : '') +
    (credits ? '<meta name="paid-credits">' : ''));
let running = false;
const activeAccounts = new Set();

function accountFor(header) {
  if (!header?.startsWith('Basic ')) return null;
  const credentials = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const separator = credentials.indexOf(':');
  if (separator < 1) return null;
  const name = credentials.slice(0, separator);
  const hash = accounts.get(name);
  if (!hash) return null;
  const digest = createHash('sha256').update(credentials.slice(separator + 1)).digest();
  return timingSafeEqual(digest, Buffer.from(hash, 'hex')) ? name : null;
}

function runAgent(prompt) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.TRAVEL_CODEX_EXE || 'codex', ['exec', '--skip-git-repo-check', '--sandbox', 'read-only',
      '--ephemeral', '--json', '--model', process.env.TRAVEL_CODEX_MODEL || 'gpt-6.2-sol',
      '-c', 'approval_policy="never"', '-c', 'web_search="live"', '-'],
    { cwd: directory, windowsHide: true, timeout: 600_000 });
    let buffer = '';
    let answer = '';
    let error = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        try {
          const event = JSON.parse(line);
          if (event.type === 'item.completed' && event.item?.type === 'agent_message') answer = event.item.text;
          if (event.type === 'turn.failed') error = event.error?.message || error;
        } catch {}
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { error = (error + chunk).slice(-1600); });
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0 && answer) resolve(answer);
      else reject(new Error(error.trim() || 'Codex 未返回行程，请检查登录状态后重试。'));
    });
    child.stdin.end(planner + '\n\n# Traveler request\n\n' + prompt.replace(/^\$travel-planner\s*/, ''));
  });
}

function reply(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  const authorization = Buffer.from(request.headers.authorization || '');
  const account = hosted ? accountFor(request.headers.authorization) : null;
  if (hosted && request.method === 'GET' &&
      (request.url === '/access' || (request.url === '/' && !account))) {
    response.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    response.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>行途 · 申请账号</title><body style="background:#f4f7f3;color:#132e29;font:18px system-ui;padding:6vw"><h1>行途</h1><p>请联系管理员申请账号。</p><p><a href="mailto:' + contact + '">' + contact + '</a></p><p><a href="/login">已有账号，登录</a></p></body></html>');
    return;
  }
  if (hosted ? !account : (authorization.length !== expectedAuthorization.length ||
      !timingSafeEqual(authorization, expectedAuthorization))) {
    response.writeHead(401, {
      'WWW-Authenticate': 'Basic realm="Travel Workspace", charset="UTF-8"',
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8'
    });
    response.end(hosted ? '请使用管理员发放的账号登录。' : '请使用行途命令窗口中显示的用户名和密码登录。');
    return;
  }
  if (request.method === 'GET' && request.url === '/healthz') {
    return reply(response, 200, { app: 'travel-workspace' });
  }
  if (request.method === 'GET' && (request.url === '/' || (hosted && request.url === '/login'))) {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(page);
    return;
  }
  if (request.method !== 'POST' || request.url !== '/api/plan') return reply(response, 404, { error: '未找到功能。' });
  if (request.headers['x-agent-token'] !== token) return reply(response, 403, { error: '请刷新应用页面。' });
  const personalKey = request.headers['x-openai-api-key'];
  const paid = hosted && request.headers['x-travel-paid'] === '1';
  if (hosted && !paid && (typeof personalKey !== 'string' || !/^sk-[\w-]{10,500}$/.test(personalKey))) {
    return reply(response, 400, { error: '请填写你自己的 OpenAI API 密钥。' });
  }
  if (hosted ? activeAccounts.has(account) : running) return reply(response, 409, { error: '已有行程正在生成。' });
  if (hosted) activeAccounts.add(account);
  else running = true;
  try {
    request.setEncoding('utf8');
    let raw = '';
    for await (const chunk of request) {
      raw += chunk;
      if (raw.length > 40_000) return reply(response, 413, { error: '请求过长，请缩短收藏帖摘录。' });
    }
    let prompt;
    try { ({ prompt } = JSON.parse(raw)); } catch {}
    if (typeof prompt !== 'string' || !prompt.trim()) return reply(response, 400, { error: '请填写旅行需求。' });
    if (paid && !credits?.consume(account)) return reply(response, 402, {error:'额度不足或服务未开通，请联系 ' + contact});
    const apiKey = hosted && !paid ? personalKey : process.env.OPENAI_API_KEY;
    const plan = apiKey
      ? await runCloudAgent(planner, prompt.replace(/^\$travel-planner\s*/, ''), apiKey)
      : await runAgent(prompt);
    reply(response, 200, { plan });
  } catch (error) {
    reply(response, 502, { error: error.code === 'ENOENT' ? '找不到 Codex CLI，请通过已安装 Codex 的环境启动。' : error.message });
  } finally {
    if (hosted) activeAccounts.delete(account);
    else running = false;
  }
});
const preferredPort = Number(process.env.PORT || process.env.TRAVEL_APP_PORT || 17642);
const host = process.env.TRAVEL_APP_HOST || '127.0.0.1';

function showApp(port) {
  const url = 'http://' + host + ':' + port;
  console.log('行途 ' + url);
  if (!process.argv.includes('--no-open') && process.platform === 'win32') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true });
    browser.on('error', () => {});
  }
}

server.on('listening', () => {
  if (!hosted) {
    console.log('用户名: travel');
    if (!configuredPassword) console.log('本次启动密码: ' + password);
  }
  showApp(server.address().port);
});
server.on('error', error => {
  if (error.code !== 'EADDRINUSE' || preferredPort === 0 || host !== '127.0.0.1') {
    console.error('行途启动失败：' + error.message);
    process.exitCode = 1;
    return;
  }
  console.log('默认端口已占用，将在空闲端口启动受密码保护的页面。');
  server.listen(0, host);
});
server.listen(preferredPort, host);
