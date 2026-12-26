import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { createServer } from 'node:net';
import { once } from 'node:events';

const root = import.meta.dirname;
const frontend = resolve(root, '../../ezticket-frontend');
const { chromium, expect } = createRequire(join(frontend, 'package.json'))('@playwright/test');
const exec = promisify(execFile);
const id = randomBytes(6).toString('hex');
const project = 'ezticket-live-' + id;
const web = 'http://127.0.0.1:3217';
const password = randomBytes(18).toString('hex') + 'Aa1';
const user = 'buyer@example.test';
const admin = 'admin.api@example.test';
const temp = mkdtempSync(join(tmpdir(), 'ezticket-live-'));
const docker = async args => (await exec('docker', args, {
  cwd: root, windowsHide: true, timeout: 300000, maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, EZTICKET_LAB_PORT: '', LAB_PASSWORD: password },
})).stdout.trim();
const compose = (...args) => docker(['compose', '-p', project, '-f', '../postman/compose.yaml',
  '-f', 'compose-live.yaml', ...args]);
const sql = query => compose('exec', '-T', 'db', 'psql', '-U', 'ezlab', '-d', 'ezticket_api_lab', '-Atc', query);
const ttl = order => compose('exec', '-T', 'redis', 'redis-cli', 'TTL', 'holding:order:' + order);

let browser, server, api;
async function request(path, body, token) {
  const response = await fetch(api + '/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  assert.ok(response.ok, path + ' HTTP ' + response.status);
  if (response.headers.get('content-type')?.includes('application/json')) {
    const result = await response.json();
    return result.data ?? result;
  }
}
async function ready(url) {
  for (let i = 0; i < 90; i++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return;
    } catch { /* starting */ }
    await sleep(1200);
  }
  throw new Error('Timeout ' + url);
}

async function startNext() {
  const probe = createServer();
  probe.listen(3217, '127.0.0.1');
  await once(probe, 'listening');
  probe.close();
  await once(probe, 'close');
  // Keep the developer's .env files, .next build and running app out of this lab.
  for (const path of ['src', 'public', 'next.config.ts', 'package.json', 'package-lock.json', 'tsconfig.json']) {
    cpSync(join(frontend, path), join(temp, path), { recursive: true });
  }
  symlinkSync(join(frontend, 'node_modules'), join(temp, 'node_modules'), 'junction');
  const next = join(frontend, 'node_modules/next/dist/bin/next');
  const options = { cwd: temp, windowsHide: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_API_URL: api, API_PROXY_TARGET: api, NEXT_STANDALONE: 'false' } };
  console.log('Building isolated Next.js');
  await exec(process.execPath, [next, 'build', '--webpack'], { ...options, timeout: 240000 });
  server = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', '3217'], { ...options, stdio: 'inherit' });
  await ready(web + '/login');
  assert.equal(server.exitCode, null);
}

async function login(email, secret, next) {
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(web + '/login?next=' + encodeURIComponent(next));
  await page.getByPlaceholder('email@domain.com').fill(email);
  await page.locator('input[type=password]').fill(secret);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(web + next);
  return page;
}

async function runBrowser(event, secret) {
  await startNext();
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) });
  const viewer = await browser.newPage();
  let stockFrame = false;
  viewer.on('websocket', socket => socket.on('framereceived', ({ payload }) => {
    if (String(payload).includes('HOLD_CREATED')) stockFrame = true;
  }));
  await viewer.goto(web + '/events/' + event.slug);
  await expect(viewer.getByText('Còn 5 vé', { exact: true })).toBeVisible();
  const page = await login(user, password, '/booking/' + event.slug + '?tier=' + event.ticketTypes[0].id);
  const holdResponse = page.waitForResponse(r => r.url().endsWith('/bookings/hold') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Giữ vé 10 phút', exact: true }).click();
  const response = await holdResponse;
  assert.equal(response.status(), 201);
  const hold = (await response.json()).data;
  assert.equal(Date.parse(hold.expiresAt) - Date.parse(hold.serverTime), 600000);
  const seconds = Number(await ttl(hold.orderId));
  assert.ok(seconds > 0 && seconds <= 600);
  await expect(viewer.getByText('Còn 4 vé', { exact: true })).toBeVisible();
  assert.ok(stockFrame, 'Missing hold broadcast');
  console.log('PASS hold, Redis TTL', seconds, 'and live inventory 5 -> 4');
  await page.getByRole('button', { name: 'Xác nhận vé miễn phí', exact: true }).click();
  await expect(page.getByText('Đặt vé miễn phí thành công', { exact: true })).toBeVisible({ timeout: 15000 });
  assert.equal(await ttl(hold.orderId), '-2');
  const ticket = await sql('select ticket_code from tickets where order_id=' + Number(hold.orderId));
  assert.match(ticket, /^[\w-]+$/);
  await page.goto(web + '/my-tickets');
  await expect(page.getByText(ticket, { exact: true })).toBeVisible();
  const pdf = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải PDF', exact: true }).click();
  assert.equal(readFileSync(await (await pdf).path()).subarray(0, 4).toString(), '%PDF');
  console.log('PASS free confirmation, personal ticket and PDF');
  const detail = page.waitForResponse(r => r.url().endsWith('/tickets/' + ticket) && r.request().method() === 'GET');
  await page.getByRole('button', { name: 'Xem QR', exact: true }).click();
  const qr = (await (await detail).json()).data.qrContent;
  assert.ok(qr && qr !== ticket);
  await expect(page.locator('svg[width="168"]')).toBeVisible();
  const report = await login(admin, secret, '/admin/attendees');
  await report.getByRole('combobox', { name: 'Sự kiện' }).selectOption(String(event.id));
  await report.getByRole('combobox', { name: 'Suất diễn' }).selectOption(String(event.showings[0].id));
  await expect(report.getByText(ticket, { exact: true })).toBeVisible();
  const file = report.waitForEvent('download');
  await report.getByRole('button', { name: 'Xuất Excel' }).click();
  assert.equal(readFileSync(await (await file).path()).subarray(0, 2).toString(), 'PK');
  console.log('PASS admin filters and XLSX download');
  await report.goto(web + '/admin/scan');
  await report.getByLabel('Sự kiện soát vé', { exact: true }).selectOption(String(event.id));
  await report.getByLabel('Suất diễn soát vé', { exact: true }).selectOption(String(event.showings[0].id));
  await report.getByLabel('Cổng soát vé', { exact: true }).fill('A1');
  async function scan() {
    await report.getByLabel('Nội dung mã QR').fill(qr);
    await report.getByRole('button', { name: 'Xác thực mã', exact: true }).click();
  }
  await scan();
  await expect(report.getByRole('alert', { name: 'Kết quả soát vé' })).toContainText('HỢP LỆ — ' + ticket);
  const checkIn = () => sql("select checked_in_at from tickets where status='USED' and order_id=" + Number(hold.orderId));
  const firstTime = await checkIn();
  assert.ok(firstTime);
  await report.getByRole('button', { name: 'Quét tiếp' }).click();
  const duplicate = report.waitForResponse(r => r.url().endsWith('/tickets/verify') && r.request().method() === 'POST');
  await scan();
  const denied = await duplicate;
  assert.equal(denied.status(), 409);
  assert.equal((await denied.json()).errorCode, 'ALREADY_USED');
  assert.equal(await checkIn(), firstTime);
  console.log('PASS signed QR, check-in and rescan refused without changing entry time');
}

async function main() {
  console.log('Starting isolated lab', project);
  await compose('up', '-d', '--build');
  const binding = await compose('port', 'api', '8080');
  assert.match(binding, /^127\.0\.0\.1:\d+$/);
  api = 'http://' + binding;
  await ready(api + '/api/categories');
  const secret = await compose('exec', '-T', 'api', 'cat', '/lab/admin');
  const { accessToken } = await request('/auth/login', { email: admin, password: secret });
  const [category] = await request('/categories');
  const create = (slug, capacity) => request('/admin/events', {
    title: 'Lab ' + slug, slug, categoryId: category.id, organizerName: 'Lab', venue: 'Ha Noi',
    status: 'OPEN', startTime: '2099-01-10T19:00:00', endTime: '2099-01-10T22:00:00',
    ticketTypes: [{ showingIndex: 0, name: 'VIP', price: 0, totalQuantity: capacity, maxPerOrder: 1, status: 'OPEN' }],
  }, accessToken);
  const race = await create('last-' + id, 1);
  const tier = Number(race.ticketTypes[0].id);
  await docker(['run', '--rm', '--network', project + '_default', '--mount',
    'type=bind,source=' + root + ',target=/scripts,readonly', '-e', 'TIER=' + tier, '-e', 'LAB_PASSWORD',
    'grafana/k6:2.4.0', 'run', '--quiet', '--no-usage-report', '/scripts/last-ticket.js']);
  const winner = await sql("select u.email || '|' || o.id from orders o join users u on u.id=o.user_id join order_items i on i.order_id=o.id where o.status='HOLDING' and i.ticket_type_id=" + tier);
  assert.match(winner, /^race\d+@example\.test\|\d+$/);
  const [email, order] = winner.split('|');
  const inventory = async () => {
    const [stock] = (await request('/events/' + race.id + '/inventory')).ticketTypes;
    return [stock.availableQuantity, stock.heldQuantity, stock.soldQuantity];
  };
  assert.deepEqual(await inventory(), [0, 1, 0]);
  const buyer = await request('/auth/login', { email, password });
  for (let i = 0; i < 2; i++) await request('/payments/orders/' + order + '/confirm-free', {}, buyer.accessToken);
  assert.deepEqual(await inventory(), [0, 0, 1]);
  assert.equal(await sql('select count(*) from tickets where ticket_type_id=' + tier), '1');
  console.log('PASS k6: 20 buyers, 1 hold, 19 conflicts, duplicate confirmation -> 1 sold and 1 issued');
  await request('/auth/register', { email: user, fullName: 'Lab Buyer', password });
  await runBrowser(await create('browser-' + id, 5), secret);
}

try {
  await main();
} catch (error) {
  console.error(error.stderr?.slice(-1500) || error.stack);
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    const closed = once(server, 'exit');
    server.kill();
    await closed;
  }
  try {
    await compose('down', '-v', '--remove-orphans', '--rmi', 'local');
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}
