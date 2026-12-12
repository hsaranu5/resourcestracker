const pw = require(process.argv[2]);
const BASE = `.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center} .location-ask{display:none} .location-primary,.location-secondary,.location-link,.location-zip{min-height:44px} .minimap{height:90px !important}
.takeaway-button{font-size:0 !important;min-width:44px;min-height:44px;margin-left:auto} .takeaway-button svg{width:18px;height:18px}
.found-count{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}`;
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:390,height:664}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  await pg.addStyleTag({content: BASE});
  await pg.evaluate(()=>window.dispatchEvent(new Event('resize')));
  await pg.waitForTimeout(800);
  const info = await pg.evaluate(() => {
    const r = e => { const x=e.getBoundingClientRect(); return [Math.round(x.left),Math.round(x.top),Math.round(x.width),Math.round(x.height)]; };
    const mm = document.querySelector('.minimap');
    const zc = mm.querySelector('.leaflet-control-zoom'); const tog = mm.querySelector('.map-mode-toggle'); const att = mm.querySelector('.leaflet-control-attribution');
    const mk = [...mm.querySelectorAll('.leaflet-marker-icon')].filter(m => { const x=m.getBoundingClientRect(), y=mm.getBoundingClientRect(); return x.top>=y.top-16 && x.bottom<=y.bottom+16 && x.left>=y.left-16 && x.right<=y.right+16; });
    return {minimap: r(mm), zoom: zc && r(zc), toggle: tog && r(tog), attrib: att && r(att), markersInView: mk.length, minimapDragging: !!mm.querySelector('.leaflet-touch-drag')};
  });
  console.log(JSON.stringify(info));
  await pg.screenshot({path: require('path').join(require('os').tmpdir(), 's11-minimap.png')});
  await b.close();
})();
