const pw = require(process.argv[2]);
const W = +(process.argv[3]||390), H = +(process.argv[4]||664);
const BASE = `.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center} .location-ask{display:none} .location-primary,.location-secondary,.location-link,.location-zip{min-height:44px} .minimap{height:90px !important}
.takeaway-button{font-size:0 !important;min-width:44px;min-height:44px;margin-left:auto} .takeaway-button svg{width:18px;height:18px}
.found-count{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}`;
// settled-state levers, variant by name
const V = {
  A: `.radius-row{flex-wrap:nowrap} .radius-label,.radius-pills{display:none!important} .radius-select{min-height:44px;font-size:15px}`,
};
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2, geolocation:{latitude:39.0997,longitude:-94.5786}, permissions:['geolocation'] });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  await pg.addStyleTag({content: BASE + V.A});
  const addSelect = () => pg.evaluate(() => { document.querySelectorAll('.radius-select').forEach(e=>e.remove()); const sp=document.querySelector('.location-bar-settled span'); if(sp) sp.textContent=sp.textContent.replace('Distances from you','Near you').replace('Distances from ','Near '); const r=document.querySelector('.radius-row'); if(!r||!r.querySelector('.radius-pills')) return; const s=document.createElement('select'); s.className='radius-select'; s.setAttribute('aria-label','Distance'); for (const m of [1,3,5,10,'Any']) { const o=document.createElement('option'); o.textContent=m==='Any'?'Any distance':'Within '+m+' mi'; s.appendChild(o);} r.insertBefore(s, r.querySelector('.location-bar')); });
  const m = (tag) => pg.evaluate((tag) => {
    const bx = e => { if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.height)]; };
    const card=document.querySelector('.resource-item');
    const q = s => bx(document.querySelector(s));
    return JSON.stringify({ tag, head:q('.find-head'), loc:q('.location-bar'), sel:q('.radius-select'), take:q('.takeaway-button'), cardTop: Math.round(card.getBoundingClientRect().top), h3Bottom: Math.round(card.querySelector('h3').getBoundingClientRect().bottom), badgeBottom: Math.round(card.querySelector('.badge-row').getBoundingClientRect().bottom), docW: document.documentElement.scrollWidth });
  }, tag);
  console.log(await m('question'));
  await pg.click('.location-secondary'); await pg.waitForTimeout(150);
  console.log(await m('zip-form'));
  await pg.addStyleTag({content:`.location-bar label{font-size:0} .location-bar label::before{content:'ZIP';font-size:15px}`});
  console.log(await m('zip-form-shortlabel'));
  await pg.fill('#zip-input','64127'); await pg.press('#zip-input','Enter'); await pg.waitForTimeout(400);
  await addSelect(); console.log(await m('zip-set'));
  await pg.evaluate(()=>document.querySelectorAll('.radius-select').forEach(e=>e.remove())); await pg.click('.location-bar .location-link'); await pg.waitForTimeout(200);
  await pg.click('.location-primary'); await pg.waitForTimeout(1500);
  await addSelect(); console.log(await m('device'), await pg.evaluate(()=>document.querySelector('.location-bar').outerHTML.slice(0,300)));
  const btn = async t => { await pg.evaluate(()=>document.querySelectorAll('.radius-select').forEach(e=>e.remove())); await pg.getByRole('button',{name:t,exact:true}).click(); await pg.waitForTimeout(300); };
  await btn('Change');  await btn('Back'); await btn('Skip');
  await addSelect(); console.log(await m('skipped'), await pg.evaluate(()=>document.querySelector('.location-bar').textContent));
  await btn('Change'); await btn('Enter a ZIP');
  await pg.fill('#zip-input','99999'); await pg.press('#zip-input','Enter'); await pg.waitForTimeout(500);
  console.log(await m('zip-error'), await pg.evaluate(()=>{const e=document.querySelector('.location-error'); return e&&e.textContent}));
  await b.close();
})();
