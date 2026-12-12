// Round 26 (S22): B3h's row with two phone links, put in front of the Shelter list on the live page.
// node bed-row.cjs <playwright path> [shot.png]
const pw = require(process.argv[2]);
const CSS = `.bed-row{display:flex;gap:8px;margin:0 0 8px;list-style:none;font-family:inherit}
.bed-row a{display:flex;flex-direction:column;justify-content:center;min-height:44px;padding:2px 10px;border:1px solid var(--border);border-radius:10px;white-space:nowrap;text-decoration:none;color:var(--text);line-height:1.2}
.bed-row i{font-style:normal} @media (max-width:359px){.bed-row i{display:none}}
.bed-row a:first-child{flex:1} .bed-row span{font-size:13px} .bed-row strong{font-size:15px;color:var(--accent)}`;
(async () => {
  const b = await pw.chromium.launch();
  for (const [W,H] of [[390,664],[375,667],[360,640],[320,568]]) {
    const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
    await ctx.route('**/api/usage*', r => r.abort());
    const pg = await ctx.newPage();
    await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
    await pg.waitForSelector('.resource-item');
    await pg.addStyleTag({content: CSS});
    console.log(W, await pg.evaluate(() => {
      const c=document.querySelector('.resource-item'); const r=document.createElement('div'); r.className='bed-row';
      r.innerHTML='<a href="tel:8164744599"><span><i>For a bed: </i>Homeless hotline</span><strong>(816) 474-4599</strong></a><a href="tel:211"><span>No answer? 24/7</span><strong>211</strong></a>';
      c.before(r); const a=[...r.children].map(e=>{const x=e.getBoundingClientRect();return [Math.round(x.width),Math.round(x.height),e.scrollWidth-e.clientWidth]});
      return JSON.stringify({row:[Math.round(r.getBoundingClientRect().width),Math.round(r.getBoundingClientRect().height)],over:r.scrollWidth-r.clientWidth,links:a,docW:document.documentElement.scrollWidth});
    }));
    if (W===360 && process.argv[3]) await (await pg.$('.bed-row')).screenshot({path:process.argv[3]});
    await ctx.close();
  }
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
