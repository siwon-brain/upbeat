// Pure logic: no DOM, so it can be tested directly.
// USDA "Estimated Calorie Needs per Day" [sedentary, moderate, active]
const NEEDS = {
  male: {13:[2000,2200,2600],14:[2000,2400,2800],15:[2200,2600,3000],16:[2400,2800,3200],17:[2400,2800,3200],18:[2400,2800,3200]},
  female:{13:[1600,2000,2200],14:[1800,2000,2400],15:[1800,2000,2400],16:[1800,2000,2400],17:[1800,2000,2400],18:[1800,2000,2400]}
};
export function energyReference(p) {
  const i = ['low','mid','high'].indexOf(p.activity), a = Number(p.age);
  if (i < 0 || !NEEDS.male[a]) return null;
  if (p.sex === 'male' || p.sex === 'female') { const n = NEEDS[p.sex][a][i]; return { lo:n, hi:n }; }
  return { lo: NEEDS.female[a][i], hi: NEEDS.male[a][i] };
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const addDays = (key, n) => { const [y,m,d] = key.split('-').map(Number); return dayKey(new Date(y, m-1, d+n, 12)); };
export const weekday = key => { const [y,m,d] = key.split('-').map(Number); return new Date(y, m-1, d, 12).getDay(); };
export const num = (v, max = 20000) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };
const F = ['kcal','kcal_low','kcal_high','protein','carbs','fat','fibre'];
export function scaleItem(it, grams) {
  const g = num(grams, 5000), base = it.base || it;
  const out = { ...it, base, grams: g };
  for (const f of F) out[f] = base.grams > 0 ? num(base[f]) * g / base.grams : num(base[f]);
  return out;
}
export const total = items => Object.fromEntries(F.map(f => [f, items.reduce((s, i) => s + num(i[f]), 0)]));
export function cleanItem(i) {
  const kcal = num(i.kcal, 5000), o = { name: String(i.name || 'Food').slice(0,100), grams: num(i.grams, 5000), kcal };
  o.kcal_low = Math.min(kcal, num(i.kcal_low ?? kcal, 5000)); o.kcal_high = Math.max(kcal, num(i.kcal_high ?? kcal, 5000));
  for (const f of ['protein','carbs','fat','fibre']) o[f] = num(i[f], 1000);
  return o;
}
export function fromOFF(p, grams) {
  const n = p.nutriments || {};
  const kj = n['energy-kj_100g'];
  const kcal = n['energy-kcal_100g'] ?? (kj != null ? kj / 4.184 : null);
  if (kcal == null || !p.product_name) return null;
  const per100 = cleanItem({ name:p.product_name, grams:100, kcal, protein:n.proteins_100g, carbs:n.carbohydrates_100g, fat:n.fat_100g, fibre:n.fiber_100g });
  return scaleItem(per100, grams ?? (num(p.serving_quantity, 2000) || 100));
}
export const tasksFor = (s, key) => s.tasks.filter(t => t.days.includes(weekday(key)) && t.created <= key && (!t.ended || key < t.ended));
export function completion(s, end, days = 7) {
  let done = 0, due = 0;
  for (let i = 0; i < days; i++) { const k = addDays(end, -i); for (const t of tasksFor(s, k)) { due++; if (s.done[k]?.includes(t.id)) done++; } }
  return { done, due };
}
