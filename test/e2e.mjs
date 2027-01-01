// Browser test with a fake AI service. Run: npm test
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert';
const { chromium } = createRequire(import.meta.url)('playwright');
const SH = process.env.SHOTS, root = new URL('../docs/', import.meta.url).pathname;
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'}[path.extname(f)]}); r.end(fs.readFileSync(f)); }).listen(0);
const b = await chromium.launch({ args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'] }), ctx = await b.newContext({ viewport:{width:390,height:844} }), p = await ctx.newPage(), errs = [], sent = [];
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/404|401/.test(m.text()) && errs.push(m.text()));
p.setDefaultTimeout(6000);
await p.addInitScript(() => { window.BarcodeDetector = class { async detect() { return [{ rawValue:'3017620422003' }]; } }; });
await p.route('https://world.openfoodfacts.org/**', r => r.fulfill({ headers:{'access-control-allow-origin':'*'}, json:{ product:{ product_name:'Nutella', serving_quantity:15, nutriments:{ 'energy-kcal_100g':539, proteins_100g:6.3 } } } }));
let mode = 'ok', flag = false, mealCalls = 0;
const item = (name, grams, kcal, lo, hi) => ({ name, grams, kcal, kcal_low:lo, kcal_high:hi, protein:20, carbs:40, fat:10, fibre:2 });
await p.route('https://api.openai.com/**', async r => {
  const cors = {'access-control-allow-origin':'*','access-control-allow-headers':'*'}; if (r.request().method() === 'OPTIONS') return r.fulfill({ status:204, headers:cors });
  const d = r.request().postDataJSON(); sent.push(d);
  if (r.request().url().endsWith('moderations')) return r.fulfill({ headers:cors, json:{ results:[{ categories:{ 'self-harm':flag } }] } });
  if (mode === '401') return r.fulfill({ status:401, headers:cors, json:{ error:{} } });
  const out = { meal:() => (mealCalls++, { is_food:true, name:'Chicken rice <img src=x onerror=alert(1)>', items:[item('Rice',200,300,250,360), item('Chicken',100,200,160,260)], questions:mealCalls > 1 ? [] : [{ question:'How much chilli sauce?', options:['None','A lot'] }], good:'Good energy and protein.', try_next:'Add some greens.' }),
    coach:() => ({ reply:'I suggest starting with two small tasks.', plan_add:[{ title:'Walk', detail:'Easy pace', minutes:20, days:[0,1,2,3,4,5,6] }], plan_remove_ids:[] }),
    outfit:() => ({ usable:true, problem:'', score:8, summary:'Works well.', works:['Colours match'], improve:['Try white shoes'] }) }[d.text.format.name]();
  r.fulfill({ headers:cors, json:{ status:'completed', output:[{ type:'reasoning' }, { type:'message', content:[{ type:'output_text', text:JSON.stringify(out) }] }] } });
});
const click = (n, o = {}) => p.getByRole('button', { name:n, exact:true, ...o }).last().click(), shot = async n => SH && p.screenshot({ path:`${SH}/${n}.png` }), state = () => p.evaluate(() => JSON.parse(localStorage.getItem('upbeat-v1')));
const text = s => p.getByText(s).first().waitFor();
const png = { name:'m.png', mimeType:'image/png', buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64') };
try {
  await p.goto(`http://localhost:${srv.address().port}/`); await shot('welcome');
  await click('Start'); await text('Choose your age first.'); await p.getByLabel('Age').selectOption('15'); await click('Start'); await text('Your plan is empty');
  assert.equal((await state()).tasks.length, 0, 'no preset routine'); await text('2,000–2,600');
  // ChatGPT copy-and-paste mode (no key)
  await ctx.grantPermissions(['clipboard-read','clipboard-write']); await ctx.route('https://chatgpt.com/**', r => r.fulfill({ body:'ok' }));
  await click('Coach'); await shot('chatgpt'); const pop = p.waitForEvent('popup'); await click('Copy prompt and open ChatGPT'); const w = await pop; await w.waitForURL('https://chatgpt.com/'); await w.close(); await p.bringToFront();
  const clip = await p.evaluate(() => navigator.clipboard.readText()); assert(clip.includes('send it to my app') && clip.includes('Never recommend weight loss') && clip.includes('"age":"15"'));
  await p.getByLabel('ChatGPT’s reply').fill('sorry, no'); await click('Read plan'); await text('No plan found');
  await p.getByLabel('ChatGPT’s reply').fill('Here you go:\n```json\n{"upbeat_plan":{"add":[{"title":"Stretch","detail":"","minutes":10,"days":[1,9]},{"title":"bad"}],"remove":["nope"]}}\n```'); await click('Read plan'); await text('Suggested plan changes'); assert.equal((await state()).tasks.length, 0);
  await click('Update my plan'); assert.deepEqual((await state()).tasks.map(t => [t.title, t.days]), [['Stretch',[1]]]); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('upbeat-v1')); s.tasks = []; s.chat = []; localStorage.setItem('upbeat-v1', JSON.stringify(s)); }); await p.reload();
  await click('Add a meal'); await click('Photo or description'); await p.getByLabel('2. Paste').fill('{"upbeat_meal":{"name":"Laksa","items":[{"name":"Laksa","grams":500,"kcal":600,"kcal_low":500,"kcal_high":750,"protein":25,"carbs":60,"fat":30,"fibre":4}],"good":"Filling.","try_next":"Add fruit."}}'); await click('Read reply'); await text('600 kcal (likely 500–750)'); await click('Close');
  await click('Settings');
  await p.getByLabel('OpenAI API key').fill('sk-test'); await click('Save AI setup'); await text('needs to agree'); await p.getByLabel('I am the parent').check(); await shot('settings'); await click('Save AI setup'); await text('AI setup saved');
  assert(!JSON.stringify(await state()).includes('sk-test'), 'key never in backup/state');
  await click('Add a meal'); await click('Photo or description'); const fc = p.waitForEvent('filechooser'); await click('Choose photo'); await (await fc).setFiles(png); await p.locator('.sheet .shot').waitFor();
  await p.getByLabel('What should it know?').fill('no egg'); await click('Check this meal'); await text('How much chilli sauce?'); await shot('review');
  assert.equal(sent.at(-1).store, false); assert(sent.at(-1).input[0].content[1].image_url.startsWith('data:image/jpeg'));
  await click('A lot'); await click('Update estimate'); await p.waitForFunction(() => !document.body.textContent.includes('How much chilli') && document.body.textContent.includes('Review meal')); assert(sent.at(-1).input[0].content[0].text.includes('A lot'));
  await p.getByLabel('Grams of Rice').fill('100'); await text('350 kcal'); await click('Save meal'); await text('Saved'); assert.equal(await p.locator('.big').textContent(), '350'); assert.equal(await p.locator('img[src=x]').count(), 0, 'no HTML injection');
  await click('Add a meal'); await click('Enter it myself'); await click('Add a food'); await p.getByLabel('Food', { exact:true }).fill('Banana'); await p.getByLabel('Amount (g)').fill('120'); await p.getByLabel('Calories (kcal)').fill('107'); await click('Add food'); await click('Save meal'); assert.equal(await p.locator('.big').textContent(), '457');
  await click('Add a meal'); await click('Scan a barcode'); await text('81 kcal'); await click('Close');
  await click('Coach'); await click('Help me build a weekly plan'); await text('Suggested plan changes'); await shot('coach'); assert.equal((await state()).tasks.length, 0, 'needs approval'); await click('Update my plan'); await text('Added to your plan'); assert.equal((await state()).tasks.length, 1);
  flag = true; await p.getByLabel('Message your coach').fill('test'); await click('Send'); await text('You deserve support'); assert.equal((await state()).chat.at(-1).add.length, 0);
  mode = '401'; await p.getByLabel('Message your coach').fill('still shows help'); await click('Send'); await text('key was rejected'); assert.equal(await p.getByText('You deserve support').count(), 2, 'help shows even when the AI fails'); mode = 'ok'; flag = false;
  await click('Today'); await p.getByRole('checkbox').check(); await shot('today'); await click('Plan'); await text('1 of 1 tasks'); await shot('plan');
  await p.locator('.item').click(); await p.getByLabel('Task', { exact:true }).fill('Long walk'); await click('Save task'); await text('Long walk');
  await click('Checks'); await shot('checks'); await click('Start posture check'); for (const n of await p.getByRole('button', { name:'No', exact:true }).all()) await n.click(); await click('See my tips'); await text('Your posture tips'); await click('Close');
  await click('Check an outfit'); const fo = p.waitForEvent('filechooser'); await click('Choose photo'); await (await fo).setFiles(png); await p.locator('.sheet .shot').waitFor(); await click('Get feedback'); await text('8/10'); await click('Close');
  await click('Meals'); await click('Previous day'); await text('Nothing logged on this day.');
  const old = await state(), fi = p.waitForEvent('filechooser'); await click('Settings'); await click('Restore backup'); await (await fi).setFiles({ name:'b.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify({ ...old, meals:old.meals.slice(0,1) })) }); await click('Restore'); await text('Restored'); assert.equal((await state()).meals.length, 1);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  await click('Today'); await click('Add a meal'); await p.goBack(); assert.equal(await p.locator('.sheet').count(), 0, 'back closes sheet');
  assert(await p.evaluate(async () => !!(await navigator.serviceWorker.ready))); await p.waitForTimeout(500);
  await p.reload(); await ctx.setOffline(true); srv.close(); srv.closeAllConnections(); await p.reload(); await text('kcal logged'); assert.equal((await state()).meals.length, 1); assert.deepEqual(errs, []); console.log('PASS');
} catch (e) { await shot('fail'); console.error(e.message, errs); process.exitCode = 1; } finally { await b.close(); srv.close(); }
