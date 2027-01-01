// Tests limits, timers, breathing, challenges and progress with a controlled clock.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import assert from 'node:assert';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../docs', import.meta.url).pathname, SH = process.env.SHOTS;
const srv = http.createServer((q, r) => { const f = root + (q.url === '/' ? '/index.html' : q.url); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type':f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); r.end(fs.readFileSync(f)); }).listen(0);
const b = await chromium.launch(), p = await (await b.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(6000);
const click = n => p.getByRole('button', { name:n, exact:true }).last().click(), text = s => p.getByText(s).first().waitFor(), st = () => p.evaluate(() => JSON.parse(localStorage.getItem('upbeat-v1'))), shot = n => SH && p.screenshot({ path:`${SH}/${n}.png` });
try {
  await p.clock.install({ time:new Date('2027-01-04T10:00:00') }); // a Monday
  await p.goto(`http://localhost:${srv.address().port}/`);
  // Data saved by the previous version must survive the update.
  await p.evaluate(() => localStorage.setItem('upbeat-v1', JSON.stringify({ v:1, profile:{age:'15',sex:'',activity:'mid',diet:''}, hideKcal:false, model:'gpt-6.2-sol', meals:[{id:'m',day:'2027-01-04',name:'Old lunch',items:[{name:'Rice',grams:100,kcal:130}]}], tasks:[], done:{}, chat:[] }))); await p.reload(); await text('Old lunch');
  const first = await p.locator('.check .t').textContent(); await click('Show me another'); assert.notEqual(await p.locator('.check .t').textContent(), first); await p.getByRole('checkbox').check(); assert.equal((await st()).chal['2027-01-04'].done, true);
  await click('Tools'); await text('0 min used of 30 min today'); await shot('tools');
  await click('Move to unlock time'); assert(await p.getByRole('button', { name:/I did it/ }).isDisabled(), 'exercise first'); await click('10 squats'); await click('I did it: start 5 min'); await text('4:5'); await p.clock.runFor(8 * 60000); await text('Time’s up'); await text('3 min over').catch(() => {}); await click('Stop'); await text(/[89] min used of 30 min/);
  await click('Change my limits'); await p.getByLabel('Monday to Friday').fill('9999'); await click('Save limits'); await text('Check the numbers'); await p.getByLabel('Monday to Friday').fill('8'); await click('Save limits'); await click('Move to unlock time'); await text('That’s today’s limit'); await click('Close');
  await click('Set up the real phone lock'); await text('1 h 30 min Saturday and Sunday'); await shot('lock'); await click('Close');
  await click('Start focus time'); await p.getByLabel('Minutes', { exact:true }).fill('25'); await click('Start'); await p.clock.runFor(10 * 60000); await p.reload(); await text('Focus time'); await shot('focus'); await p.clock.runFor(16 * 60000); await text('Time’s up'); await click('Finish'); assert.equal((await st()).focus['2027-01-04'], 25);
  await click('Tools'); await click('Start breathing'); await click('1 min'); await text('Breathe in'); await p.clock.runFor(4500); await text('Breathe out'); await shot('breathe'); await p.clock.runFor(62000); await text('Well done'); await click('Close'); assert.equal((await st()).breaths, 1);
  await click('See my progress'); await text('First meal logged'); await text('Earned'); await shot('progress'); await click('Close');
  await p.clock.setSystemTime(new Date('2027-01-09T10:00:00')); await p.reload(); await click('Tools'); await text('0 min used of 1 h 30 min today');
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(errs, []); console.log('PASS extras');
} catch (e) { await shot('failx'); console.error('FAIL extras', e.message, errs); process.exitCode = 1; } finally { await b.close(); srv.close(); }
