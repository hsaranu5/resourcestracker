const pw = require(process.argv[2]);
const W = +(process.argv[3]||390), H = +(process.argv[4]||664);
const L = {
  strip: `.crisis-label{font-size:0} .crisis-label svg{font-size:initial} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center}`,
  loc: `.location-ask{display:none} .location-primary,.location-secondary,.location-link{min-height:44px}`,
  mini110: `.minimap{height:110px !important}`,
  mini90: `.minimap{height:90px !important}`,
  pad: `.find-head{padding-top:4px !important;padding-bottom:4px !important} .minimap{margin:8px 14px 2px !important} .chip-row{margin-bottom:6px !important} .radius-row{row-gap:6px !important}`,
  nocount: `.found-count,.takeaway-button{display:none !important}`,
  badgeTop: `.resource-item .badge-row{order:-1}`,
};
const scen = [[],['strip'],['strip','loc'],['strip','loc','mini110'],['strip','loc','mini110','pad'],['strip','loc','mini90','pad'],['strip','loc','mini90','pad','nocount'],['strip','loc','mini110','pad','nocount']];
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  for (const s of scen) {
    await pg.evaluate(css => { let t=document.getElementById('sim'); if(!t){t=document.createElement('style');t.id='sim';document.head.appendChild(t);} t.textContent=css; }, s.map(k=>L[k]).join('\n'));
    await pg.waitForTimeout(150);
    const m = await pg.evaluate(() => {
      const y = sel => { const e=document.querySelector(sel); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.top),Math.round(r.height)]; };
      const card=document.querySelector('.resource-item'); const cr=card.getBoundingClientRect();
      const badge=card.querySelector('.badge-row').getBoundingClientRect(); const h3=card.querySelector('h3').getBoundingClientRect();
      return {strip:y('.crisis-strip'), head:y('.find-head'), chips:y('.chip-row'), radius:y('.radius-row'), loc:y('.location-bar'), mini:y('.minimap'), count:y('.found-count'), take:y('.takeaway-button'), cardTop:Math.round(cr.top), nameBottom:Math.round(h3.bottom), badgeBottom:Math.round(badge.bottom), badgeOffset:Math.round(badge.bottom-cr.top), nav:y('.bottom-nav'), crisisChip:[...document.querySelectorAll('.chip')].map(c=>[c.textContent.trim(),Math.round(c.getBoundingClientRect().bottom)]).filter(c=>/Crisis/i.test(c[0]))};
    });
    console.log((s.join('+')||'baseline').padEnd(40), JSON.stringify(m));
  }
  await b.close();
})();
