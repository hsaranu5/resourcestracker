const pw = require(process.argv[2]);
(async () => {
  const b = await pw.chromium.launch();
  for (const [W,H] of [[390,664],[360,560]]) {
  const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  await pg.addStyleTag({content:`.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center} .location-ask{display:none} .location-primary,.location-secondary,.location-link{min-height:44px} .minimap{height:90px !important} .found-count{display:none!important} .takeaway-button{font-size:0 !important;min-width:44px;min-height:44px}`});
  await pg.waitForTimeout(200);
  console.log(W, JSON.stringify(await pg.evaluate(() => {
    const bx = e => { const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]; };
    const card=document.querySelector('.resource-item').getBoundingClientRect();
    return { radius: bx(document.querySelector('.radius-row')), kids: [...document.querySelectorAll('.location-bar > *, .takeaway-button')].map(e=>[e.className, bx(e)]), strip: bx(document.querySelector('.crisis-strip')), stripKids:[...document.querySelectorAll('.crisis-row > *')].map(e=>[e.className,bx(e)]), cardTop: Math.round(card.top), badgeBottom: Math.round(document.querySelector('.resource-item .badge-row').getBoundingClientRect().bottom), nav: Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().top) };
  })));
  await ctx.close(); }
  await b.close();
})();
