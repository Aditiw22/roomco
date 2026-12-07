const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let server;
let browser;
let page;
const errors = [];

test.before(async () => {
  server = http.createServer((req, res) => {
    const name = req.url.split('?')[0];
    const file = path.join(root, name === '/' ? 'index.html' : name);
    if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'text/plain' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  browser = await chromium.launch();
  page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.fill('#gName', 'Test');
  await page.fill('#gRoom', '1');
  await page.fill('#gHostel', 'A');
  await page.fill('#gPin', '1234');
  await page.click('#gateGo');
  await page.locator('#gate').waitFor({ state: 'hidden' });
});

test.after(async () => {
  await browser?.close();
  server?.close();
});

const waitForText = (selector, text) =>
  page.locator(selector, { hasText: text }).waitFor({ timeout: 10000 });

test('Mess Court gives a verdict', async () => {
  await page.click('.tab[href="#mess"]');
  await page.click('#messGo');
  await waitForText('#mvEx', 'Offline verdict');
});

test('Room Court gives a verdict', async () => {
  await page.click('.tab[href="#room"]');
  await page.click('#roomGo');
  await waitForText('#rvEx', 'Offline verdict');
});

test('skip link focuses main without changing the page', async () => {
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.evaluate(() => document.activeElement.tagName), 'MAIN');
  assert.strictEqual(await page.evaluate(() => location.hash), '#room');
});

test('there is exactly one Friends Court and it opens', async () => {
  const launchers = page.locator('button, a', { hasText: 'Friends Court' });
  assert.strictEqual(await launchers.count(), 1);
  await launchers.click();
  await page.locator('dialog.fc-dialog[open]').waitFor();
  assert.deepStrictEqual(errors, []);
});

const url = () => `http://127.0.0.1:${server.address().port}/`;

async function passGate(target) {
  await target.fill('#gName', 'Test');
  await target.fill('#gRoom', '1');
  await target.fill('#gHostel', 'A');
  await target.fill('#gPin', '1234');
  await target.click('#gateGo');
  await target.locator('#gate').waitFor({ state: 'hidden' });
}

test('login gate locks the page behind it, and Home fits a small phone', async () => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    serviceWorkers: 'block',
  });
  const phone = await context.newPage();
  await phone.goto(url());
  assert.strictEqual(await phone.evaluate(() => document.querySelector('main').inert), true);
  await passGate(phone);
  assert.strictEqual(await phone.evaluate(() => document.querySelector('main').inert), false);
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, `page overflows by ${overflow}px`);
  await context.close();
});

test('Friends Court signs in and loads the account', async () => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const friend = await context.newPage();
  const actions = [];
  await friend.route('**/api/social', (route) => {
    const { action } = route.request().postDataJSON();
    actions.push(action);
    const replies = {
      status: { configured: true },
      login: { token: 't', user: 'asha' },
      sync: { user: 'asha', friends: [], incoming: [], outgoing: [], cases: [] },
    };
    return route.fulfill({ json: replies[action] || {} });
  });
  await friend.goto(url());
  await passGate(friend);
  await friend.click('.fc-fab');
  await friend.getByLabel('Username').fill('asha');
  await friend.getByLabel('Passcode').fill('secret123');
  await friend.getByRole('button', { name: 'Sign in' }).click();
  await friend.getByText('@asha').first().waitFor();
  assert.ok(actions.includes('login') && actions.includes('sync'));
  await context.close();
});
