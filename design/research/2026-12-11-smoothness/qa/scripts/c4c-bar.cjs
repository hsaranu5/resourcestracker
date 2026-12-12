// S13: do the phone bottom bar's three buttons, and the Map side's view row, fit one row? Injected on the live page. Usage POSTs aborted.
// Round 24: button text declared properly (was an invalid font shorthand); under 390 px 9 px padding and 8 px view-row gaps, under 360 px no icons, 6 px view-row gaps and "138 open" without "now".
// node c4c-bar.cjs <playwright path>
const pw = require(process.argv[2]);
(async () => {
  const b = await pw.chromium.launch();
  for (const W of [320,360,375,390]) {
    const ctx = await b.newContext({ viewport:{width:W,height:664}, isMobile:true, hasTouch:true });
    await ctx.route('**/api/usage*', r => r.abort());
    const pg = await ctx.newPage(); await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
    console.log(await pg.evaluate((W) => {
      const svg = document.querySelector('.takeaway-button svg').outerHTML, pad = W < 390 ? 9 : 12, vg = W < 360 ? 6 : W < 390 ? 8 : 10;
      const row = (html, gap, side) => { const d=document.createElement('div'); d.style.cssText=`display:flex;align-items:center;gap:${gap}px;width:max-content;white-space:nowrap;font-family:inherit`; d.innerHTML=html; document.body.appendChild(d); const w=Math.ceil(d.getBoundingClientRect().width); d.remove(); return w + 2*side; };
      const btn = (t,ic) => `<button style="min-height:44px;padding:0 ${pad}px;border:1px solid;font-weight:700;font-size:14px;font-family:inherit;display:inline-flex;gap:6px;align-items:center">${ic&&W>=360?svg:''}${t}</button>`;
      const sw = `<div style="width:122px;height:44px"></div>`;
      return JSON.stringify({ W, barTake12: row(btn('Search &amp; filters')+btn('Map',1)+btn('Take 12',1), 8, 14), mapRowVeteransOpen: row(sw+'<span style="font-size:14px">12 Veterans open now</span>', vg, 14), listRowOpen: row(sw+`<span style="font-size:14px">138 open${W<360?'':' now'}</span>`+btn('Take list',1), vg, 14), listRowAll: row(sw+'<span style="font-size:14px">267 places</span>'+btn('Take list',1), vg, 14), listRowTake12: row(sw+`<span style="font-size:14px">138 open${W<360?'':' now'}</span>`+btn('Take 12',1), vg, 14), listRowMore: row(sw+btn('12 more')+btn('Take list',1), vg, 14) });
    }, W)); await ctx.close();
  }
  await b.close();
})();
