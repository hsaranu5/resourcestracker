// How far below a card's top its badge row ends, over every placed card, at each phone width (names wrap differently).
// node card-badge-depth.cjs <playwright path>
const pw = require(process.argv[2]);
(async () => {
  const b = await pw.chromium.launch();
  for (const [w,h] of [[390,664],[375,667],[360,640]]) {
    const ctx = await b.newContext({ viewport:{width:w,height:h}, isMobile:true, hasTouch:true });
    await ctx.route('**/api/usage*', r => r.abort());
    const pg = await ctx.newPage();
    await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
    await pg.waitForSelector('.resource-item');
    console.log(w, await pg.evaluate(() => {
      const d={}, long=[];
      document.querySelectorAll('.resource-item').forEach(c=>{const b=c.querySelector('.badge-row'); if(!b) return; const t=c.getBoundingClientRect().top; const k=Math.round(b.getBoundingClientRect().bottom-t); d[k]=(d[k]||0)+1;});
      const first=[...document.querySelectorAll('.resource-item')].filter(c=>/Open/.test(c.querySelector('.badge-row')?.textContent||'')).slice(0,3).map(c=>c.querySelector('h3').textContent+' | '+c.querySelector('.badge-row').textContent);
      return JSON.stringify({d, first});
    }));
    await ctx.close();
  }
  await b.close();
})();
