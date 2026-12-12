// B4 at 360 px: the asking states with and without the short-label lever ("My location", "Use ZIP").
// Usage: node b4-360.cjs <playwright-core path> [width] [height]
const pw = require(process.argv[2]);
const W = +(process.argv[3]||360), H = +(process.argv[4]||740);
const BASE = `.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center} .location-ask{display:none} .location-primary,.location-secondary,.location-link,.location-zip{min-height:44px} .minimap{height:90px !important}
.takeaway-button{font-size:0 !important;min-width:44px;min-height:44px;margin-left:auto} .takeaway-button svg{width:18px;height:18px}
.found-count{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.location-bar label{font-size:0} .location-bar label::before{content:'ZIP';font-size:15px}`;
(async () => {
  const b = await pw.chromium.launch();
  for (const lever of [false, true]) {
    const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
    await ctx.route('**/api/usage*', r => r.abort());
    const pg = await ctx.newPage();
    await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
    await pg.waitForSelector('.resource-item');
    await pg.addStyleTag({content: BASE});
    if (lever) await pg.evaluate(() => { const p=document.querySelector('.location-primary'); for (const n of p.childNodes) if (n.nodeType===3 && /Use my location/.test(n.textContent)) n.textContent=n.textContent.replace('Use my location','My location'); });
    const m = (tag) => pg.evaluate(([tag,lever]) => {
      const card=document.querySelector('.resource-item');
      const nav=document.querySelector('.bottom-nav');
      const r=s=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.left),Math.round(b.top),Math.round(b.right)];};
      return JSON.stringify({ tag, lever, primary:document.querySelector('.location-primary')?.textContent.trim(), pri:r('.location-primary'), sec:r('.location-secondary'), take:r('.takeaway-button'), head:Math.round(document.querySelector('.find-head').getBoundingClientRect().height), cardTop:Math.round(card.getBoundingClientRect().top), badgeBottom:Math.round(card.querySelector('.badge-row').getBoundingClientRect().bottom), navTop: nav?Math.round(nav.getBoundingClientRect().top):null });
    }, [tag,lever]);
    console.log(await m('question'));
    await pg.click('.location-secondary'); await pg.waitForTimeout(200);
    if (lever) await pg.evaluate(() => { const p=document.querySelector('.location-primary'); for (const n of p.childNodes) if (n.nodeType===3 && /Use this ZIP/.test(n.textContent)) n.textContent=n.textContent.replace('Use this ZIP','Use ZIP'); });
    console.log(await m('zip-form'));
    await ctx.close();
  }
  await b.close();
})();
