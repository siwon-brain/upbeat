import * as C from './core.js';
import * as AI from './ai.js';
import * as X from './extras.js';

const KEY = 'openai-key', STORE = 'upbeat-v1';
const MODELS = [['gpt-6.2-sol','GPT-6.2 Sol (recommended)'],['gpt-6.3-astra','GPT-6.3 Astra (strongest, about 4x cost)'],['gpt-6-luna','GPT-6 Luna (cheapest, less capable)']];
const fresh = () => ({ v:1, profile:null, hideKcal:false, model:MODELS[0][0], meals:[], tasks:[], done:{}, chat:[], focus:{}, social:{}, chal:{}, breaths:0, limits:X.cleanLimits(), timer:null });
let S = load(), apiKey = '', tab = 'today', day = C.dayKey(), busy = false, closers = [];
function load() { try { const s = JSON.parse(localStorage.getItem(STORE)); return s?.v === 1 ? { ...fresh(), ...s } : fresh(); } catch { return fresh(); } }
function save() {
  const put = () => localStorage.setItem(STORE, JSON.stringify(S));
  try { put(); } catch { S.meals.slice(0, -20).forEach(m => delete m.thumb); try { put(); } catch { toast('Storage is full. Export a backup in Settings.'); } }
}
const id = () => crypto.randomUUID(), r0 = n => Math.round(n).toLocaleString('en');
const cfg = () => ({ key: apiKey, model: S.model });
const aiReady = () => !!apiKey && S.profile?.age !== 'u13';

// Everything is inserted as text, never HTML, so AI and food-database text cannot run code.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
const P = { grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', home:'M3 11l9-8 9 8v10h-6v-6H9v6H3z', food:'M6 2v8a3 3 0 0 0 6 0V2M9 2v20M18 2c-3 2-3 10 0 11v9', chat:'M21 12a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4z', plan:'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5M9 15l2 2 4-4', check:'M9 3l-6 4 2 5 2-1v10h10V11l2 1 2-5-6-4a3 3 0 0 1-6 0z', gear:'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0', left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', x:'M5 5l14 14M19 5L5 19', send:'M4 12h15M13 6l6 6-6 6' };
function icon(n) { const s = document.createElementNS('http://www.w3.org/2000/svg','svg'); s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('aria-hidden','true'); const p = document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('d',P[n]); s.append(p); return s; }
const ib = (n, label, onclick, cls = '') => h('button', { class:`icon ${cls}`, 'aria-label':label, onclick }, icon(n));
const btn = (t, onclick, cls = '') => h('button', { class:cls, onclick }, t);
const field = (t, el) => h('label', {}, t, el);
const select = (opts, value) => { const e = h('select', {}, opts.map(([v, t]) => h('option', { value:v }, t))); e.value = value ?? opts[0][0]; return e; };
let tt; function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 3200); }
function sheet(title, ...body) {
  const prev = document.activeElement;
  const close = () => { back.remove(); closers = closers.filter(c => c !== close); prev?.focus?.(); };
  const back = h('div', { class:'back', onclick:e => { if (e.target === back) close(); } }, h('section', { class:'sheet', role:'dialog', 'aria-modal':'true', 'aria-label':title }, h('div', { class:'row between' }, h('h2', { style:'margin:0' }, title), ib('x','Close',close)), body));
  document.getElementById('sheet-root').append(back); closers.push(close); back.querySelector('button').focus(); return close;
}
const confirmSheet = (title, text, yes, fn) => { const c = sheet(title, h('p', {}, text), btn(yes, () => { c(); fn(); }, 'pri full'), btn('Cancel', () => c(), 'full')); };
async function work(button, label, fn) {
  if (busy) return; busy = true; const old = button.textContent; button.disabled = true; button.textContent = label;
  try { return await fn(); } catch (e) { toast(e instanceof AI.AIError ? e.message : 'Something went wrong. Try again.'); } finally { busy = false; button.disabled = false; button.textContent = old; }
}
function needAI() { if (aiReady()) return true; sheet('AI needs setting up', h('p', {}, S.profile?.age === 'u13' ? 'AI features are off for under-13s. Everything else works.' : 'A parent or guardian needs to add their OpenAI API key in Settings. Barcode, food search and manual logging work without it.'), S.profile?.age !== 'u13' && btn('Open Settings', () => { closers.at(-1)(); settings(); }, 'pri full')); return false; }

const viaChat = () => !apiKey && S.profile?.age !== 'u13';
async function toChatGPT(prompt) { const w = window.open('about:blank', '_blank'); try { await navigator.clipboard.writeText(prompt); if (w) { w.opener = null; w.location = 'https://chatgpt.com/'; } toast('Prompt copied. Paste it into ChatGPT.'); } catch { w?.close(); const t = h('textarea', { rows:10, readOnly:true }); t.value = prompt; sheet('Copy this into ChatGPT', t); t.select(); } }
const pasteBox = () => h('textarea', { rows:4, maxLength:20000, placeholder:'Paste the reply here' });
function chatMeal() {
  const ta = h('textarea', { rows:2, maxLength:600, placeholder:'e.g. chicken rice, ate half the rice, extra sauce' }), box = pasteBox();
  const close = sheet('Check a meal with ChatGPT', field('1. Describe it (sauce, oil and how much you ate)', ta), btn('Copy prompt and open ChatGPT', () => toChatGPT(AI.mealPrompt(ta.value.trim(), S.profile.diet)), 'pri full'), h('p', { class:'mute' }, 'In ChatGPT, paste the prompt and attach your meal photo. Keep faces and names out of it.'), field('2. Paste ChatGPT’s final reply', box),
    btn('Read reply', () => { const r = AI.readReply(box.value, 'upbeat_meal'); if (!Array.isArray(r?.items) || !r.items.length) return toast('No meal found. Copy the whole code block from ChatGPT.'); close(); mealSheet({ name:String(r.name || 'Meal').slice(0,100), items:r.items.slice(0,30).filter(i => i && typeof i === 'object').map(C.cleanItem), good:String(r.good || '').slice(0,300), next:String(r.try_next || '').slice(0,300), src:'ChatGPT estimate' }); }, 'full'));
}
function chatOutfit() { const o = h('input', { maxLength:150, placeholder:'e.g. school event' }); sheet('Outfit check with ChatGPT', h('p', {}, 'Photograph only the clothes, not you. Then paste the prompt into ChatGPT and attach the photo.'), field('Where are you wearing it?', o), btn('Copy prompt and open ChatGPT', () => toChatGPT(AI.outfitPrompt(o.value.trim())), 'pri full')); }
function chatCoach() {
  const box = pasteBox();
  return [head('Coach'), h('p', { class:'mute' }, 'Plan with ChatGPT, then bring the plan back here. AI can be wrong, and a real person is better for anything serious.'),
    h('div', { class:'card' }, h('h3', {}, '1. Plan it in ChatGPT'), h('p', {}, 'The prompt includes your age, activity, food needs, today’s meals and your plan.'), btn('Copy prompt and open ChatGPT', () => toChatGPT(AI.planPrompt(context())), 'pri full')),
    h('div', { class:'card' }, h('h3', {}, '2. Bring it back'), h('p', {}, 'When you are happy, tell ChatGPT “send it to my app”, then copy its reply.'), field('ChatGPT’s reply', box), btn('Read plan', () => { const r = AI.readReply(box.value, 'upbeat_plan'), add = (Array.isArray(r?.add) ? r.add : []).filter(t => t && t.title && Array.isArray(t.days)).slice(0,5).map(cleanTask).filter(t => t.days.length), remove = (Array.isArray(r?.remove) ? r.remove : []).filter(i => S.tasks.some(t => t.id === i && !t.ended));
      if (!add.length && !remove.length) return toast('No plan found. Copy the whole code block from ChatGPT.'); S.chat.push({ role:'assistant', text:'Your plan from ChatGPT', add, remove }); S.chat = S.chat.slice(-100); save(); render(); scrollTo(0, document.body.scrollHeight); }, 'full')),
    S.chat.slice(-3).map(m => m.add && proposal(m))].flat(9).filter(Boolean);
}
const help = () => h('div', { class:'note' }, h('b', {}, 'You deserve support from a real person'), h('p', {}, 'Please talk to an adult you trust now, such as a parent or school counsellor. In Singapore, SOS is available 24 hours on 1767. If you are in immediate danger, call 995 or 999. Elsewhere, call your local emergency number.'));
function pickPhoto(camera, cb) {
  const i = h('input', { type:'file', accept:'image/*' }); if (camera) i.setAttribute('capture','environment');
  i.onchange = async () => { const f = i.files[0]; if (!f) return; try { cb(await shrink(f, 1280, .85), await shrink(f, 160, .7)); } catch { toast('That image could not be opened.'); } }; i.click();
}
async function shrink(file, max, q) { // re-encoding also strips location metadata
  const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height)), c = h('canvas', { width:Math.round(b.width*k), height:Math.round(b.height*k) });
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c.toDataURL('image/jpeg', q);
}
const photoButtons = cb => h('div', { class:'row' }, btn('Take photo', () => pickPhoto(true, cb), 'grow'), btn('Choose photo', () => pickPhoto(false, cb), 'grow'));

function render(scroll) {
  const app = document.getElementById('app'), nav = document.getElementById('nav'); document.querySelector('.composer')?.remove();
  if (!S.profile) { nav.replaceChildren(); app.replaceChildren(...welcome()); return; }
  app.className = tab === 'coach' ? 'chat' : ''; app.replaceChildren(...{ today, meals, coach:coachView, plan, tools }[tab]());
  nav.replaceChildren(...[['today','home','Today'],['meals','food','Meals'],['coach','chat','Coach'],['plan','plan','Plan'],['tools','grid','Tools']].map(([t, i, l]) => h('button', { class:tab === t ? 'on' : '', 'aria-current':tab === t ? 'page' : null, onclick:() => go(t) }, icon(i), l)));
  if (scroll) scrollTo(0, 0);
}
function go(t) { tab = t; if (t === 'today' || t === 'meals') day = C.dayKey(); render(true); if (t === 'coach') scrollTo(0, document.body.scrollHeight); }
const head = (t, extra) => h('div', { class:'row between' }, h('h1', {}, t), extra || ib('gear','Settings',settings));

function profileForm(p = {}) {
  const age = select([['','Choose'],['u13','Under 13'],...[13,14,15,16,17,18].map(a => [String(a), String(a)])], p.age ?? '');
  const sex = select([['','Prefer not to say'],['female','Female'],['male','Male']], p.sex ?? '');
  const act = select([['low','Mostly sitting'],['mid','Some activity most days'],['high','Very active most days']], p.activity ?? 'mid');
  const diet = h('input', { value:p.diet || '', maxLength:200, placeholder:'e.g. halal, vegetarian, peanut allergy' });
  return { nodes:[field('Age', age), field('Sex (only used for the energy reference)', sex), field('Activity', act), field('Food needs (optional)', diet)], get:() => age.value ? { age:age.value, sex:sex.value, activity:act.value, diet:diet.value.trim() } : null };
}
function welcome() {
  const f = profileForm();
  return [h('h1', {}, 'Welcome to Upbeat'), h('p', { class:'mute' }, 'Check your meals, get a coach, and build a plan that is yours.'), h('div', { class:'card' }, f.nodes, btn('Start', () => { const p = f.get(); if (!p) return toast('Choose your age first.'); S.profile = p; save(); render(true); }, 'pri full')),
    h('p', { class:'mute' }, 'Your log stays on this phone. AI features send only what you submit, plus the context the coach needs, to ChatGPT or OpenAI.')];
}
function energyCard() {
  const t = C.total(S.meals.filter(m => m.day === day).flatMap(m => m.items)), ref = C.energyReference(S.profile);
  const macros = h('div', { class:'macros' }, [['protein','Protein'],['carbs','Carbs'],['fat','Fat'],['fibre','Fibre']].map(([k, l]) => h('div', {}, h('b', {}, `${Math.round(t[k])} g`), h('span', {}, l))));
  if (S.hideKcal) return h('div', { class:'card' }, h('h3', {}, 'What you have eaten'), macros);
  const wide = t.kcal_high - t.kcal_low > 20;
  return h('div', { class:'card' }, h('div', { class:'big' }, r0(t.kcal)), h('p', { class:'mute' }, 'kcal logged', wide && ` (likely ${r0(t.kcal_low)}–${r0(t.kcal_high)})`),
    ref && [h('div', { class:'bar' }, h('i', { style:`width:${Math.min(100, t.kcal / ref.lo * 100)}%` })), h('p', { class:'mute' }, `Typical daily need at your age: about ${ref.lo === ref.hi ? r0(ref.lo) : `${r0(ref.lo)}–${r0(ref.hi)}`} kcal. It varies with growth and sport, so it is not a limit.`)], macros);
}
const mealRow = m => h('button', { class:'item', onclick:() => mealSheet(m) }, m.thumb && h('img', { src:m.thumb, alt:'' }), h('div', { class:'grow' }, h('h3', {}, m.name), h('span', { class:'mute' }, m.items.map(i => i.name).join(', ').slice(0, 70))), !S.hideKcal && h('b', {}, r0(C.total(m.items).kcal)));
function taskRow(t, key) {
  const on = !!S.done[key]?.includes(t.id);
  return h('label', { class:`check ${on ? 'done' : ''}`, style:'margin:0' }, h('input', { type:'checkbox', checked:on, onchange:e => { const a = new Set(S.done[key] || []); e.target.checked ? a.add(t.id) : a.delete(t.id); S.done[key] = [...a]; save(); render(); } }), h('span', { class:'grow' }, h('span', { class:'t' }, t.title), h('span', { class:'mute', style:'display:block' }, [t.minutes ? `${t.minutes} min` : '', t.detail].filter(Boolean).join(' · '))));
}
const emptyPlan = () => [h('p', {}, 'Your plan is empty. Build it with your coach.'), btn('Plan with my coach', () => { go('coach'); }, 'pri full')];
function today() {
  const ts = C.tasksFor(S, day), ms = S.meals.filter(m => m.day === day);
  return [head('Today'), installCard() || '', timerCard() || '', energyCard(), btn('Add a meal', addMeal, 'pri full'), h('h2', {}, 'Your tasks'), h('div', { class:'card' }, ts.length ? ts.map(t => taskRow(t, day)) : S.tasks.some(t => !t.ended) ? h('p', {}, 'Nothing planned today.') : emptyPlan()), ...challengeCard(), h('h2', {}, 'Meals'), h('div', { class:'card' }, ms.length ? ms.map(mealRow) : h('p', { class:'mute' }, 'Nothing logged yet.'))];
}
const dayLabel = k => k === C.dayKey() ? 'Today' : new Date(k + 'T12:00').toLocaleDateString('en-SG', { weekday:'short', day:'numeric', month:'short' });
const dayNav = () => h('div', { class:'row between' }, ib('left','Previous day',() => { day = C.addDays(day, -1); render(); }), h('b', {}, dayLabel(day)), h('button', { class:'icon', 'aria-label':'Next day', disabled:day >= C.dayKey(), onclick:() => { day = C.addDays(day, 1); render(); } }, icon('right')));
function meals() {
  const ms = S.meals.filter(m => m.day === day);
  return [head('Meals'), h('div', { style:'margin-top:12px' }, dayNav()), energyCard(), btn('Add a meal', addMeal, 'pri full'), h('div', { class:'card' }, ms.length ? ms.map(mealRow) : h('p', { class:'mute' }, 'Nothing logged on this day.'))];
}

function addMeal() {
  const close = sheet('Add a meal', btn('Photo or description', () => { close(); aiMeal(); }, 'pri full'), btn('Scan a barcode', async () => { close(); barcode(); }, 'full'), btn('Search packaged food', () => { close(); search(); }, 'full'), btn('Enter it myself', () => { close(); mealSheet({ name:'', items:[], src:'Entered by you' }); }, 'full'),
    recent().length && [h('h2', {}, 'Log again'), recent().map(m => h('button', { class:'item', onclick:() => { close(); const { id:_, day:__, ...c } = structuredClone(m); mealSheet(c); } }, h('span', { class:'grow' }, m.name)))]);
}
const recent = () => { const seen = new Set(); return [...S.meals].reverse().filter(m => !seen.has(m.name) && seen.add(m.name)).slice(0, 5); };
function aiMeal(image, thumb, text = '') {
  if (viaChat()) return chatMeal();
  if (!needAI()) return;
  const pic = h('div', {}), ta = h('textarea', { rows:3, maxLength:600, placeholder:'e.g. chicken rice, ate half the rice, extra sauce' }); ta.value = text;
  const set = (i, t) => { image = i; thumb = t; pic.replaceChildren(h('img', { class:'shot', src:i, alt:'Your meal' })); }; if (image) set(image, thumb);
  const go = btn('Check this meal', () => work(go, 'Checking…', async () => {
    if (!image && !ta.value.trim()) return toast('Add a photo or a description.');
    const r = await AI.checkMeal(cfg(), { image, text:ta.value, diet:S.profile.diet });
    if (!r.is_food || !r.items.length) return toast('No food found. Try another photo or describe it.');
    close(); mealSheet({ name:r.name.slice(0,100), items:r.items.map(C.cleanItem), thumb, good:r.good, next:r.try_next, src:'AI estimate' }, { image, text:ta.value, questions:r.questions.slice(0, 2) });
  }), 'pri full');
  const close = sheet('Check a meal', pic, photoButtons(set), field('What should it know?', ta), h('p', { class:'mute' }, 'Photos miss hidden oil, sauce and portion depth, so mention them.'), go);
}
function mealSheet(m, ai) {
  const draft = structuredClone(m), name = h('input', { value:draft.name, maxLength:100, placeholder:'Meal name' }), list = h('div', {}), sum = h('p', {}), answers = {};
  const totals = () => { const t = C.total(draft.items); sum.textContent = S.hideKcal ? `${Math.round(t.protein)} g protein · ${Math.round(t.fibre)} g fibre` : `${r0(t.kcal)} kcal${t.kcal_high - t.kcal_low > 20 ? ` (likely ${r0(t.kcal_low)}–${r0(t.kcal_high)})` : ''} · ${Math.round(t.protein)} g protein`; };
  const draw = () => { list.replaceChildren(...draft.items.map((it, n) => { const k = h('span', { class:'mute' }, S.hideKcal ? '' : `${r0(it.kcal)} kcal`);
    return h('div', { class:'row', style:'padding:8px 0;border-bottom:1px solid var(--line)' }, h('div', { class:'grow' }, h('b', {}, it.name), h('br'), k), h('div', { class:'g' }, h('input', { type:'number', inputMode:'decimal', min:0, value:Math.round(it.grams), 'aria-label':`Grams of ${it.name}`, oninput:e => { draft.items[n] = C.scaleItem(draft.items[n], e.target.value); if (!S.hideKcal) k.textContent = `${r0(draft.items[n].kcal)} kcal`; totals(); } })), 'g', ib('x',`Remove ${it.name}`,() => { draft.items.splice(n, 1); draw(); }, 'ghost')); })); totals(); };
  const qs = (ai?.questions || []).filter(q => q.options.length).map(q => { const c = h('div', { class:'chips' }, q.options.slice(0, 5).map(o => btn(o, e => { answers[q.question] = o; [...c.children].forEach(b => b.classList.toggle('on', b === e.target)); re.hidden = false; }))); return h('div', {}, h('p', {}, q.question), c); });
  const re = btn('Update estimate', () => { const t = [ai.text, ...Object.entries(answers).map(([q, a]) => `${q} ${a}`)].filter(Boolean).join('. '); close(); aiMeal(ai.image, draft.thumb, t); document.querySelector('.sheet .pri').click(); }, 'full'); re.hidden = true;
  const close = sheet(m.id ? 'Your meal' : 'Review meal', draft.thumb && h('img', { class:'shot', src:ai?.image || draft.thumb, alt:'' }), field('Name', name), h('p', { class:'mute' }, draft.src), list, btn('Add a food', () => foodForm(i => { draft.items.push(i); draw(); }), 'ghost'), sum, qs.length && h('div', { class:'card' }, h('h3', {}, 'Make it more accurate'), qs, re),
    (draft.good || draft.next) && h('div', { class:'card' }, h('h3', {}, 'Meal check'), draft.good && h('p', {}, draft.good), draft.next && h('p', {}, draft.next)),
    /estimate/.test(draft.src) && h('div', { class:'note' }, 'This is an estimate, and it cannot confirm allergens. Check labels or ask the seller if you have an allergy.'),
    btn(m.id ? 'Save changes' : 'Save meal', () => { if (!draft.items.length) return toast('Add at least one food.'); draft.name = name.value.trim() || draft.items[0].name; if (m.id) S.meals[S.meals.findIndex(x => x.id === m.id)] = draft; else S.meals.push({ ...draft, id:id(), day }); save(); close(); render(); toast('Saved'); }, 'pri full'),
    m.id && btn('Delete meal', () => confirmSheet('Delete this meal?', 'This cannot be undone.', 'Delete', () => { S.meals = S.meals.filter(x => x.id !== m.id); save(); close(); render(); }), 'full'));
  draw();
}
function foodForm(cb) {
  const mk = () => h('input', { type:'number', inputMode:'decimal', min:0 }), n = h('input', { maxLength:100 }), f = { grams:mk(), kcal:mk(), protein:mk(), carbs:mk(), fat:mk(), fibre:mk() };
  const close = sheet('Add a food', field('Food', n), field('Amount (g)', f.grams), field('Calories (kcal)', f.kcal), field('Protein (g, optional)', f.protein), field('Carbs (g, optional)', f.carbs), field('Fat (g, optional)', f.fat), field('Fibre (g, optional)', f.fibre), btn('Add food', () => { if (!n.value.trim() || f.kcal.value === '') return toast('Add a name and calories.'); cb(C.cleanItem({ name:n.value.trim(), ...Object.fromEntries(Object.entries(f).map(([k, e]) => [k, e.value])) })); close(); }, 'pri full'));
}
const offSheet = p => { const it = C.fromOFF(p); if (!it) return toast('That product has no calorie data. Enter it from the label.'); mealSheet({ name:it.name, items:[it], src:'Open Food Facts (community data: check it against the label)' }); };
async function getJSON(u) { const r = await fetch(u, { signal:AbortSignal.timeout(15000) }); if (!r.ok && r.status !== 404) throw 0; return r.json(); }
async function barcode() {
  if ('BarcodeDetector' in window && navigator.mediaDevices) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment' } }); } catch { toast('Camera not available. Type the number instead.'); }
    if (stream) {
      const det = new BarcodeDetector({ formats:['ean_13','ean_8','upc_a','upc_e'] }), v = h('video', { class:'shot', muted:true, playsInline:true, autoplay:true }); v.srcObject = stream; let typed = false;
      const close = sheet('Scan a barcode', h('p', {}, 'Point the camera at the barcode.'), v, btn('Type the number instead', () => { typed = true; close(); }, 'full'));
      let code; while (v.isConnected && !code) { try { code = (await det.detect(v))[0]?.rawValue; } catch { /* video not ready yet */ } await new Promise(r => setTimeout(r, 250)); }
      stream.getTracks().forEach(t => t.stop()); if (code) { if (v.isConnected) close(); return lookup(code); } if (!typed) return;
    }
  }
  const i = h('input', { inputMode:'numeric', maxLength:14 }), close = sheet('Barcode', field('Number under the barcode', i), btn('Look up', () => { const v = i.value; close(); lookup(v); }, 'pri full'));
}
async function lookup(code) {
  if (!/^\d{6,14}$/.test(code)) return toast('That is not a product barcode.');
  toast('Looking it up…');
  try { const j = await getJSON(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,nutriments,serving_quantity`); if (!j.product) return toast('Product not found. Enter it from the label.'); offSheet(j.product); } catch { toast('Food database unavailable. Try again.'); }
}
function search() {
  const q = h('input', { type:'search', placeholder:'e.g. Milo' }), out = h('div', {});
  const go = btn('Search', () => work(go, 'Searching…', async () => { if (q.value.trim().length < 2) return; out.replaceChildren();
    const j = await getJSON('https://search.openfoodfacts.org/search?' + new URLSearchParams({ q:q.value.trim(), page_size:20, fields:'product_name,brands,nutriments,serving_quantity' }));
    const ps = (j.hits || []).filter(p => C.fromOFF(p)); out.replaceChildren(...(ps.length ? ps.map(p => h('button', { class:'item', onclick:() => { close(); offSheet(p); } }, h('span', { class:'grow' }, h('b', {}, p.product_name), h('br'), h('span', { class:'mute' }, `${r0(C.fromOFF(p, 100).kcal)} kcal per 100 g`)))) : [h('p', {}, 'Nothing found. For hawker food, use a photo or description.')]));
  }), 'pri full'); const close = sheet('Search packaged food', q, go, out, h('p', { class:'mute' }, 'Data: Open Food Facts, ODbL.'));
}

function context() {
  const t = C.dayKey(), tot = C.total(S.meals.filter(m => m.day === t).flatMap(m => m.items)), { age, activity, diet } = S.profile, rest = { today:t, weekday:C.weekday(t), profile:{ age, activity, diet } };
  return { ...rest, meals_today:S.meals.filter(m => m.day === t).map(m => m.name), nutrition_today:{ protein_g:Math.round(tot.protein), fibre_g:Math.round(tot.fibre), ...(S.hideKcal ? {} : { kcal:Math.round(tot.kcal) }) }, plan:S.tasks.filter(x => !x.ended).map(({ id, title, detail, minutes, days }) => ({ id, title, detail, minutes, days })), last_14_days:C.completion(S, t, 14) };
}
function proposal(m) {
  const gone = m.remove.map(i => S.tasks.find(t => t.id === i && !t.ended)).filter(Boolean); if (!m.add.length && !gone.length && !m.state) return null;
  return h('div', { class:'card' }, h('h3', {}, 'Suggested plan changes'), m.add.map(t => h('p', {}, h('b', {}, t.title), h('br'), h('span', { class:'mute' }, `${days(t.days)}${t.minutes ? ` · ${t.minutes} min` : ''}${t.detail ? ` · ${t.detail}` : ''}`))), gone.map(t => h('p', {}, `Remove: ${t.title}`)),
    m.state ? h('p', { class:'mute' }, m.state === 'yes' ? 'Added to your plan' : 'Not added') : h('div', { class:'row' }, btn('Update my plan', () => { const k = C.dayKey(); S.tasks.push(...m.add.map(t => ({ ...t, id:id(), created:k }))); gone.forEach(t => { t.ended = k; }); m.state = 'yes'; save(); render(); toast('Plan updated'); }, 'pri grow'), btn('No thanks', () => { m.state = 'no'; save(); render(); })));
}
const DN = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], days = d => d.length === 7 ? 'Every day' : d.map(i => DN[i]).join(', ');
const cleanTask = t => ({ title:String(t.title).slice(0,80), detail:String(t.detail || '').slice(0,300), minutes:Math.round(C.num(t.minutes, 180)), days:[...new Set(t.days)].filter(d => DN[d]).sort() });
function coachView() {
  if (viaChat()) return chatCoach();
  const ta = h('textarea', { rows:1, maxLength:1500, placeholder:'Message your coach', 'aria-label':'Message your coach' }), send = ib('send','Send',() => say(ta.value, ta),'pri');
  const starters = ['Help me build a weekly plan','How is my eating today?','Review my week and adjust my plan'];
  document.body.append(h('div', { class:'composer' }, h('div', { class:'row' }, ta, send)));
  return [head('Coach'), h('p', { class:'mute' }, 'AI can be wrong. It is not a doctor or a counsellor, and a real person is better for anything serious.'),
    !S.chat.length && h('div', { class:'chips' }, starters.map(s => btn(s, () => say(s, ta)))), S.chat.map(m => [h('div', { class:`msg ${m.role === 'user' ? 'me' : 'ai'}` }, m.text), m.help && help(), m.add && proposal(m)])].flat(9).filter(Boolean);
}
async function say(text, ta) {
  text = text.trim(); if (!text || busy || !needAI()) return; busy = true;
  const mine = { role:'user', text }; S.chat.push(mine); ta.value = ''; render();
  const wait = h('div', { class:'msg ai', role:'status' }, 'Thinking…'); document.getElementById('app').append(wait); scrollTo(0, document.body.scrollHeight);
  const flag = AI.selfHarmFlag(apiKey, text).catch(() => false);
  let failed = false;
  try { const r = await AI.coach(cfg(), context(), S.chat.slice(-16)); S.chat.push({ role:'assistant', text:r.reply, add:r.plan_add.slice(0,5).map(cleanTask).filter(t => t.title && t.days.length), remove:r.plan_remove_ids }); }
  catch (e) { failed = true; toast(e instanceof AI.AIError ? e.message : 'Something went wrong. Try again.'); }
  if (await flag) { const last = S.chat.at(-1); last.help = true; last.add = last.add && []; }
  else if (failed) S.chat.pop();
  S.chat = S.chat.slice(-100); busy = false; save(); if (tab === 'coach') { const typed = document.querySelector('.composer textarea')?.value; render(); document.querySelector('.composer textarea').value = failed && !typed ? text : typed || ''; scrollTo(0, document.body.scrollHeight); }
}

let planDay = C.weekday(C.dayKey());
function plan() {
  const act = S.tasks.filter(t => !t.ended), w = C.completion(S, C.dayKey(), 7), ts = act.filter(t => t.days.includes(planDay));
  return [head('Your plan'), act.length ? h('p', { class:'mute' }, w.due ? `${w.done} of ${w.due} tasks done in the last 7 days` : 'Starts today') : null, h('div', { class:'week', style:'margin-top:14px' }, [1,2,3,4,5,6,0].map(d => h('button', { class:d === planDay ? 'on' : '', 'aria-pressed':String(d === planDay), onclick:() => { planDay = d; render(); } }, DN[d], h('i', { class:`dot ${act.some(t => t.days.includes(d)) ? 'h' : ''}` })))),
    h('div', { class:'card' }, ts.length ? ts.map(t => h('button', { class:'item', onclick:() => taskForm(t) }, h('span', { class:'grow' }, h('h3', {}, t.title), h('span', { class:'mute' }, [t.minutes ? `${t.minutes} min` : '', t.detail].filter(Boolean).join(' · '))))) : act.length ? h('p', {}, 'Rest day. Nothing planned.') : emptyPlan()),
    act.length ? btn('Adjust it with my coach', () => go('coach'), 'pri full') : null, btn('Add a task myself', () => taskForm(), 'full')].filter(Boolean);
}
function taskForm(t) {
  const n = h('input', { value:t?.title || '', maxLength:80 }), d = h('input', { value:t?.detail || '', maxLength:300 }), m = h('input', { type:'number', inputMode:'numeric', value:t?.minutes || '' }), sel = new Set(t?.days || [planDay]);
  const ch = h('div', { class:'chips' }, [1,2,3,4,5,6,0].map(i => h('button', { class:sel.has(i) ? 'on' : '', 'aria-pressed':String(sel.has(i)), onclick:e => { sel.has(i) ? sel.delete(i) : sel.add(i); e.target.classList.toggle('on', sel.has(i)); e.target.setAttribute('aria-pressed', sel.has(i)); } }, DN[i])));
  const close = sheet(t ? 'Edit task' : 'Add a task', field('Task', n), field('Details (optional)', d), field('Minutes (optional)', m), h('label', {}, 'Days'), ch, btn('Save task', () => { const v = cleanTask({ title:n.value.trim(), detail:d.value.trim(), minutes:m.value, days:[...sel] }); if (!v.title || !v.days.length) return toast('Add a name and at least one day.'); t ? Object.assign(t, v) : S.tasks.push({ ...v, id:id(), created:C.dayKey() }); save(); close(); render(); }, 'pri full'), t && btn('Remove from plan', () => { t.ended = C.dayKey(); save(); close(); render(); }, 'full'));
}

const checkCards = () => [h('div', { class:'card' }, h('h3', {}, 'Outfit check'), h('p', {}, 'Lay the clothes flat or hang them up, then get honest feedback on colours and occasion.'), btn('Check an outfit', outfit, 'pri full')), h('div', { class:'card' }, h('h3', {}, 'Posture check'), h('p', {}, 'A two-minute check against a wall. No photo needed.'), btn('Start posture check', posture, 'pri full'))];
function outfit() {
  if (viaChat()) return chatOutfit();
  if (!needAI()) return; let image; const pic = h('div', {}), occ = h('input', { maxLength:150, placeholder:'e.g. school event, dinner with friends' });
  const go = btn('Get feedback', () => work(go, 'Looking…', async () => { if (!image) return toast('Add a photo first.'); const r = await AI.checkOutfit(cfg(), { image, text:occ.value }); if (!r.usable) return toast(r.problem || 'Use a photo of the clothes on their own.'); close();
    sheet('Outfit feedback', h('img', { class:'shot', src:image, alt:'Your outfit' }), h('div', { class:'row', style:'margin-top:14px' }, h('div', { class:'big' }, `${Math.round(Math.max(1, C.num(r.score, 10)))}/10`), h('span', { class:'mute' }, 'for this occasion')), h('p', {}, r.summary), h('h2', {}, 'What works'), h('ul', {}, r.works.map(x => h('li', {}, x))), h('h2', {}, 'What to try'), h('ul', {}, r.improve.map(x => h('li', {}, x)))); }), 'pri full');
  const close = sheet('Outfit check', h('p', {}, 'Photograph only the clothes, not you.'), pic, photoButtons(i => { image = i; pic.replaceChildren(h('img', { class:'shot', src:i, alt:'Your outfit' })); }), field('Where are you wearing it?', occ), go);
}
function posture() {
  const Q = [['Stand with your heels a few centimetres from a wall, back against it. Does the back of your head touch without tilting your chin up?','Sit back from the screen, raise it towards eye level, and try 5 gentle chin tucks.'],['Do both shoulder blades rest on the wall comfortably?','Try 8 slow wall slides: back on the wall, arms sliding up and down.'],['Is the gap behind your lower back about the thickness of your hand?','Try standing tall with ribs over hips and knees soft, rather than arching or tucking hard.'],['When you study, are your feet flat and your back supported?','Move your chair in, support your feet, and rest your forearms on the desk.'],['Do you usually get up at least every 30–45 minutes?','Stand, stretch or walk for a minute between study blocks.']], A = {};
  const close = sheet('Posture check', Q.map(([q], i) => { const c = h('div', { class:'chips' }, ['Yes','No'].map(a => btn(a, e => { A[i] = a; [...c.children].forEach(b => b.classList.toggle('on', b === e.target)); }))); return h('div', { class:'card' }, h('p', {}, q), c); }), btn('See my tips', () => { if (Object.keys(A).length < Q.length) return toast('Answer every question.'); close(); const tips = Q.filter((_, i) => A[i] === 'No').map(q => q[1]);
    sheet('Your posture tips', tips.length ? h('ul', {}, tips.map(t => h('li', {}, t))) : h('p', {}, 'Nothing stands out. Keep changing position through the day.'), h('p', { class:'mute' }, 'This is a general self-check, not a diagnosis. There is no single perfect posture. If you have pain, numbness or a visible curve, tell a parent and see a doctor.')); }, 'pri full'));
}

function tools() {
  const k = C.dayKey(), lim = X.limitFor(S, k), used = S.social[k] || 0, run = timerCard();
  return [head('Tools'), run, h('div', { class:'card' }, h('h3', {}, 'Focus time'), h('p', {}, S.focus[k] ? `${X.minutesText(S.focus[k])} focused today` : 'Pick a length, put the phone down and work.'), !run && btn('Start focus time', focusSheet, 'pri full')),
    h('div', { class:'card' }, h('h3', {}, 'Social media time'), h('p', {}, `${X.minutesText(used)} used of ${X.minutesText(lim)} today`), h('div', { class:'bar' }, h('i', { style:`width:${lim ? Math.min(100, used / lim * 100) : 100}%` })), h('p', { class:'mute' }, `Move first, then get up to ${S.limits.chunk} minutes. Only counts time you start here.`), !run && btn('Move to unlock time', socialSheet, 'pri full'), btn('Change my limits', limitsSheet, 'full'), btn('Set up the real phone lock', lockGuide, 'full')),
    h('div', { class:'card' }, h('h3', {}, 'Breathing'), h('p', {}, 'Slow breathing for before an exam, a talk or sleep.'), btn('Start breathing', breathing, 'pri full')),
    h('div', { class:'card' }, h('h3', {}, 'Progress'), h('p', {}, `${X.badges(S).filter(b => b.got).length} badges earned`), btn('See my progress', progress, 'full')), ...checkCards()].filter(Boolean);
}
function challengeCard() {
  const k = C.dayKey(), c = S.chal[k] || { shift:0 }, put = v => { S.chal[k] = { ...c, ...v }; save(); render(); };
  return [h('h2', {}, 'Today’s challenge'), h('div', { class:'card' }, h('label', { class:`check ${c.done ? 'done' : ''}`, style:'margin:0' }, h('input', { type:'checkbox', checked:!!c.done, onchange:e => put({ done:e.target.checked }) }), h('span', { class:'t grow' }, X.challengeFor(k, c.shift))), !c.done && btn('Show me another', () => put({ shift:c.shift + 1 }), 'ghost'))];
}
// One timer at a time. It is saved with real start and end times, so it survives closing the app.
let audio, lock, rang = false;
async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ } }
function startTimer(kind, mins) { try { audio ||= new AudioContext(); audio.resume(); } catch { /* sound is optional */ } const now = Date.now(); S.timer = { kind, start:now, end:now + mins * 60000, left:0 }; rang = false; save(); if (kind === 'focus') keepAwake(); render(true); }
function stopTimer() {
  const t = S.timer; if (!t) return; const key = C.dayKey(new Date(t.start)), past = Math.max(0, Date.now() - t.start), social = t.kind === 'social';
  const mins = social ? Math.min(180, Math.max(1, Math.ceil(past / 60000))) : Math.floor(Math.min(past, t.end - t.start) / 60000);
  const log = social ? S.social : S.focus; log[key] = (log[key] || 0) + mins; S.timer = null; lock?.release?.(); lock = null; save(); render(); toast(social ? `${X.minutesText(mins)} of social media logged` : mins ? `${X.minutesText(mins)} of focus logged` : 'Focus time ended');
}
function timerCard() {
  const t = S.timer; if (!t) return null; const over = Date.now() >= t.end, late = Math.floor((Date.now() - t.end) / 60000);
  return h('div', { class:'card', role:'timer' }, h('h3', {}, t.kind === 'focus' ? 'Focus time' : 'Social media time'), h('div', { class:'big', id:'clock', style:'margin:12px 0' }, over ? 'Time’s up' : X.clock(t.end - Date.now())),
    t.kind === 'focus' ? h('p', { class:'mute' }, `Left this screen ${t.left} ${t.left === 1 ? 'time' : 'times'}`) : h('p', { class:'mute' }, over && late ? `${late} min over. Tap Stop so it is logged.` : 'Come back here when you finish. Android may silence this timer in the background, so set a phone alarm too.'),
    btn(over ? (t.kind === 'focus' ? 'Finish' : 'Stop') : 'End now', stopTimer, over ? 'pri full' : 'full'));
}
setInterval(() => { const t = S.timer; if (!t || document.hidden) return; if (Date.now() < t.end) { const c = document.getElementById('clock'); if (c) c.textContent = X.clock(t.end - Date.now()); return; } if (rang) return; rang = true; navigator.vibrate?.([300,150,300]); try { const o = audio.createOscillator(), g = audio.createGain(); g.gain.value = .15; o.frequency.value = 660; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .6); } catch { /* sound is optional */ } toast('Time’s up'); if (tab === 'today' || tab === 'tools') render(); }, 500);
document.addEventListener('visibilitychange', () => { const t = S.timer; if (t?.kind !== 'focus' || Date.now() >= t.end) return; if (document.hidden) { t.left++; save(); } else { keepAwake(); if ((tab === 'today' || tab === 'tools') && !closers.length) render(); } });
const numIn = (v, min, max) => h('input', { type:'number', inputMode:'numeric', min, max, value:v });
function focusSheet() {
  const n = numIn(25, 5, 180), close = sheet('Focus time', h('div', { class:'chips' }, [15,25,45,60].map(m => btn(`${m} min`, () => { n.value = m; }))), field('Minutes', n), h('p', { class:'mute' }, 'Upbeat keeps the screen on and counts how often you leave. It cannot block other apps, so turn on your phone’s own block first.'), btn('How to block apps', lockGuide, 'full'), btn('Start', () => { const m = Math.round(Number(n.value)); if (!(m >= 5 && m <= 180)) return toast('Choose 5 to 180 minutes.'); close(); startTimer('focus', m); }, 'pri full'));
}
function socialSheet() {
  const k = C.dayKey(), left = X.limitFor(S, k) - (S.social[k] || 0);
  if (left <= 0) return sheet('That’s today’s limit', h('p', {}, 'You have used the social media time you set for today. It starts again tomorrow.'));
  const m = Math.min(left, S.limits.chunk); let pick; const go = btn(`I did it: start ${m} min`, () => { close(); startTimer('social', m); }, 'pri full'); go.disabled = true;
  const chips = h('div', { class:'chips' }, X.MOVES.map(x => btn(x, e => { pick = x; go.disabled = false; [...chips.children].forEach(b => b.classList.toggle('on', b === e.target)); })));
  const close = sheet('Move first', h('p', {}, 'Pick one and do it now. Stop if anything hurts.'), chips, go);
}
function limitsSheet() {
  const a = numIn(S.limits.weekday, 0, 600), b = numIn(S.limits.weekend, 0, 600), c = numIn(S.limits.chunk, 3, 30);
  const close = sheet('My limits', field('Monday to Friday (minutes a day)', a), field('Saturday and Sunday (minutes a day)', b), field('Minutes between exercises (3 to 30)', c), h('p', { class:'mute' }, 'These control Upbeat’s timer only. Set the same numbers in your phone’s settings for a real lock.'), btn('Save limits', () => { if ([a,b,c].some(i => i.value === '' || !i.checkValidity())) return toast('Check the numbers and try again.'); S.limits = X.cleanLimits({ weekday:a.value, weekend:b.value, chunk:c.value }); save(); close(); render(); toast('Limits saved'); }, 'pri full'));
}
function lockGuide() {
  const ol = (...x) => h('ol', {}, x.map(t => h('li', {}, t)));
  sheet('Set up the real lock', h('p', {}, 'A web app cannot lock a phone or block apps. Your phone can. Menu names vary by model.'),
    h('div', { class:'card' }, h('h3', {}, 'Lock the whole phone at a daily limit'), ol('Open Settings and search for “Parental controls”.', 'Turn it on and let a parent choose the PIN.', `Set a daily limit: ${X.minutesText(S.limits.weekday)} Monday to Friday, ${X.minutesText(S.limits.weekend)} Saturday and Sunday.`), h('p', { class:'mute' }, 'If you do not see it, a parent can set the same limits with Google Family Link. Keep calls, maps and school apps allowed.')),
    h('div', { class:'card' }, h('h3', {}, 'Limit or block distracting apps'), ol('Open Settings, then Digital Wellbeing.', 'Set an app timer for each social media app or game.', 'For focus time, look for Focus mode. On Samsung, look in Modes and Routines for a mode that restricts app usage.')),
    h('div', { class:'card' }, h('h3', {}, 'Force exercise before social media'), h('p', {}, 'This needs a Play Store app that blocks apps until you exercise. Ask a parent first: these apps need the powerful Accessibility permission and often the camera.')));
}
function breathing() {
  const ball = h('div', { class:'ball' }), say = h('p', { class:'big', style:'font-size:26px;text-align:center', role:'status' }, 'Ready?'), rest = h('p', { class:'mute', style:'text-align:center' }, 'In for 4, out for 6'); let run = 0;
  const opts = h('div', { class:'row' }, [1,3,5].map(m => btn(`${m} min`, async () => {
    const me = ++run, end = Date.now() + m * 60000; opts.hidden = true; const wait = async ms => { const u = Date.now() + ms; while (Date.now() < u && ball.isConnected && me === run) { rest.textContent = `${X.clock(end - Date.now())} left`; await new Promise(r => setTimeout(r, 200)); } return ball.isConnected && me === run; };
    while (Date.now() < end) { say.textContent = 'Breathe in'; ball.style.transitionDuration = '4s'; ball.classList.add('in'); if (!await wait(4000)) return; say.textContent = 'Breathe out'; ball.style.transitionDuration = '6s'; ball.classList.remove('in'); if (!await wait(6000)) return; }
    S.breaths++; save(); say.textContent = 'Well done'; rest.textContent = 'Carry on when you are ready.'; opts.hidden = false; }, 'grow')));
  sheet('Breathing', h('div', { class:'ballbox' }, ball), say, rest, opts, h('p', { class:'mute' }, 'Breathe gently. If you feel dizzy, stop and breathe normally. If worry often gets in the way, talk to an adult you trust.'));
}
function progress() {
  const w = X.weeks(S, C.dayKey()), b = X.badges(S);
  sheet('Your progress', h('div', { class:'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['','Tasks','Focus','Social','Challenges'].map(t => h('th', { scope:'col' }, t)))), h('tbody', {}, w.map((x, i) => h('tr', {}, h('th', { scope:'row' }, ['Last 7 days','1 week before','2 weeks before','3 weeks before'][i]), h('td', {}, x.due ? `${x.done}/${x.due}` : '–'), h('td', {}, X.minutesText(x.focus)), h('td', {}, X.minutesText(x.social)), h('td', {}, String(x.chal))))))), h('h2', {}, 'Badges'), b.map(x => h('div', { class:'row', style:'padding:9px 0;border-bottom:1px solid var(--line)' }, h('span', { class:'grow' }, x.name), h('b', { class:x.got ? 'got' : 'mute' }, x.got ? 'Earned' : `${x.have}/${x.need}`))), h('p', { class:'mute' }, 'Badges never reset, so missing a day costs nothing.'));
}

function settings() {
  const f = profileForm(S.profile), hide = h('input', { type:'checkbox', checked:S.hideKcal }), model = select(MODELS, S.model), key = h('input', { type:'password', autocomplete:'off', placeholder:apiKey ? 'Key saved. Enter a new one to replace it' : 'sk-…' }), ok = h('input', { type:'checkbox' });
  const close = sheet('Settings', f.nodes, h('label', { class:'check' }, hide, 'Hide calorie numbers'), btn('Save', () => { const p = f.get(); if (!p) return toast('Choose your age.'); S.profile = p; S.hideKcal = hide.checked; S.model = model.value; save(); close(); render(); toast('Saved'); }, 'pri full'),
    h('h2', {}, 'Built-in AI (optional, parent or guardian)'), h('p', { class:'mute' }, 'You do not need this to use ChatGPT copy and paste. It puts the AI inside Upbeat using your own OpenAI API account, which charges per use. Create a separate key for this app and set a low spending limit, because the key is stored in this browser and someone with the unlocked phone could get it. Food and outfit photos, chats, age, activity, food needs, meal names and the plan are sent to OpenAI. OpenAI says API data is not used for training by default and may be kept for up to 30 days to monitor for abuse.'), field('Model', model), field('OpenAI API key', key), h('label', { class:'check' }, ok, 'I am the parent or guardian and I agree to this'),
    btn('Save AI setup', async () => { if (f.get()?.age === 'u13') return toast('AI is off for under-13s.'); if (!key.value.trim() && !apiKey) return toast('Enter a key.'); if (!ok.checked) return toast('A parent or guardian needs to agree first.'); try { if (key.value.trim()) { apiKey = key.value.trim(); localStorage.setItem(KEY, apiKey); } S.model = model.value; save(); close(); render(); toast('AI setup saved'); } catch { toast('The key could not be saved.'); } }, 'full'),
    apiKey && btn('Remove key', async () => { try { localStorage.removeItem(KEY); apiKey = ''; close(); toast('Key removed'); } catch { toast('The key could not be removed.'); } }, 'full'),
    h('h2', {}, 'Your data'), h('p', { class:'mute' }, 'Clearing site data in Chrome deletes your log. Export a backup first. Backups never include the key.'), btn('Export backup', exportData, 'full'), btn('Restore backup', importData, 'full'), btn('Clear coach chat', () => confirmSheet('Clear the chat?', 'Your plan and meals stay.', 'Clear chat', () => { S.chat = []; save(); render(); }), 'full'), btn('Delete all data', () => confirmSheet('Delete everything?', 'This removes your meals, plan, chat and AI key from this phone.', 'Delete everything', async () => { try { localStorage.removeItem(KEY); } catch { return toast('The key could not be removed.'); } apiKey = ''; S = fresh(); save(); close(); render(true); }), 'full'));
}
function exportData() { const u = URL.createObjectURL(new Blob([JSON.stringify(S)], { type:'application/json' })); h('a', { href:u, download:`upbeat-${C.dayKey()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
function importData() {
  const i = h('input', { type:'file', accept:'application/json,.json' }); i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (d.v !== 1 || !d.profile || ![d.meals,d.tasks,d.chat].every(Array.isArray) || !d.meals.every(m => m.day && Array.isArray(m.items)) || !d.tasks.every(t => Array.isArray(t.days)) || ['focus','social','chal','done'].some(k => d[k] != null && (typeof d[k] !== 'object' || Array.isArray(d[k])))) throw 0; confirmSheet('Replace your data?', `The backup has ${d.meals.length} meals and ${d.tasks.length} tasks. It replaces what is here now.`, 'Restore', () => { S = { ...fresh(), ...d, limits:X.cleanLimits(d.limits), timer:null }; save(); closers.slice().forEach(c => c()); render(true); toast('Restored'); }); } catch { toast('That is not an Upbeat backup.'); } }; i.click();
}

// Android back button: close the top sheet, then return to Today, then leave.
history.pushState(1, ''); addEventListener('popstate', () => { if (closers.length) closers.at(-1)(); else if (tab !== 'today' && S.profile) go('today'); else return history.back(); history.pushState(1, ''); });
let installer = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (!closers.length && !busy && tab === 'today' && S.profile) render(); }); addEventListener('appinstalled', () => { installer = null; if (!closers.length && !busy) render(); });
const installCard = () => installer && h('div', { class:'card' }, h('p', {}, 'Put Upbeat on your Home Screen so it opens like an app.'), btn('Install Upbeat', async () => { const e = installer; installer = null; await e.prompt(); render(); }, 'full'));
let seen = C.dayKey(); document.addEventListener('visibilitychange', () => { if (!document.hidden && C.dayKey() !== seen) { seen = C.dayKey(); day = seen; if (!closers.length && !busy) render(); } });
apiKey = localStorage.getItem(KEY) || ''; render();
navigator.storage?.persist?.(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
