// S12: bytes a phone transfers on a cold visit, and how much of it is map tiles. Read-only; usage POSTs aborted.
// node first-visit-bytes.cjs <playwright path>
const pw = require(process.argv[2]);
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:390,height:664}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage(); const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Network.enable');
  const url = {}; let total = 0, tiles = 0, n = 0;
  cdp.on('Network.requestWillBeSent', e => { url[e.requestId] = e.request.url; });
  cdp.on('Network.loadingFinished', e => { total += e.encodedDataLength; if (/tile\.openstreetmap/.test(url[e.requestId]||'')) { tiles += e.encodedDataLength; n++; } });
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' }); await pg.waitForTimeout(1500);
  console.log(JSON.stringify({ total, tiles, tileCount: n })); await b.close();
})();
