const pw = require(process.argv[2]);
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:390,height:664}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  console.log(await pg.evaluate(() => JSON.stringify({root: document.getElementById('root').getBoundingClientRect().height, inner: innerHeight})));
  await b.close();
})();
