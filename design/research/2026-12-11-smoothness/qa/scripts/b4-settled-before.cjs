const pw = require(process.argv[2]);
(async () => {
  const b = await pw.chromium.launch();
  for (const lev of [false,true]) for (const [W,H] of [[390,664]]) {
  const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  if (lev) await pg.addStyleTag({content: `.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center} .location-ask{display:none} .location-primary,.location-secondary,.location-link,.location-zip{min-height:44px} .minimap{height:90px !important} .location-bar label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}`});
  const m = async (tag) => pg.evaluate((tag) => {
    const bx = e => { if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]; };
    const card=document.querySelector('.resource-item');
    return { tag, head: bx(document.querySelector('.find-head')), radius: bx(document.querySelector('.radius-row')), count: bx(document.querySelector('.found-count')), take: bx(document.querySelector('.takeaway-button')), loc: bx(document.querySelector('.location-bar')), cardTop: Math.round(card.getBoundingClientRect().top), badgeBottom: Math.round(card.querySelector('.badge-row').getBoundingClientRect().bottom) };
  }, tag);
  // question state: count/takeaway hidden only when lev and asking
  if (lev) { const t = await pg.addStyleTag({content:`.found-count{display:none!important} .takeaway-button{font-size:0 !important;min-width:44px;min-height:44px}`}); console.log('lev',JSON.stringify(await m('question'))); await t.evaluate(e=>e.remove()); }
  else console.log('now',JSON.stringify(await m('question')));
  await pg.click('.location-secondary'); await pg.fill('#zip-input','64127'); await pg.press('#zip-input','Enter'); await pg.waitForTimeout(300);
  console.log(lev?'lev':'now', JSON.stringify(await m('zip-set')));
  // "Change" from a ZIP reopens the ZIP form; "Back" returns to the question, then "Skip".
  await pg.getByRole('button',{name:'Change',exact:true}).click(); await pg.waitForTimeout(150);
  if (await pg.getByRole('button',{name:'Back',exact:true}).count()) { await pg.getByRole('button',{name:'Back',exact:true}).click(); await pg.waitForTimeout(150); }
  await pg.getByRole('button',{name:'Skip',exact:true}).click(); await pg.waitForTimeout(300);
  if (!/No distances/.test(await pg.textContent('.location-bar'))) throw new Error('not in the skipped state');
  console.log(lev?'lev':'now', JSON.stringify(await m('skipped')));
  await ctx.close(); }
  await b.close();
})();
