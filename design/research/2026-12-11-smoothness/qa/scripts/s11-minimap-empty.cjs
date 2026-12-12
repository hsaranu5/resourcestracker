// Is there a minimap point >= 30 px from every marker centre, outside the toggle and attribution? (C4b check e)
const pw = require(process.argv[2]);
const W=+(process.argv[3]||390), H=+(process.argv[4]||664), ZIP=process.argv[5];
const BASE = `.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center} .location-ask{display:none} .location-primary,.location-secondary,.location-link,.location-zip{min-height:44px} .minimap{height:90px !important}
.takeaway-button{font-size:0 !important;min-width:44px;min-height:44px;margin-left:auto} .takeaway-button svg{width:18px;height:18px}
.found-count{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)} .minimap .leaflet-control-zoom{display:none}`;
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  if (ZIP) { await pg.click('.location-secondary'); await pg.fill('#zip-input', ZIP); await pg.click('.location-primary'); await pg.waitForTimeout(1500); }
  await pg.addStyleTag({content: BASE});
  await pg.evaluate(()=>window.dispatchEvent(new Event('resize')));
  await pg.waitForTimeout(1200);
  const out = await pg.evaluate(() => {
    const mm = document.querySelector('.minimap').getBoundingClientRect();
    const rect = s => { const e=document.querySelector('.minimap '+s); return e && e.getBoundingClientRect(); };
    const tog = rect('.map-mode-toggle'), att = rect('.leaflet-control-attribution');
    const cs = [...document.querySelectorAll('.minimap .leaflet-marker-icon')].map(m=>{const r=m.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2];})
      .filter(([x,y]) => x>mm.left-40 && x<mm.right+40 && y>mm.top-40 && y<mm.bottom+40);
    const inside = (r,x,y) => r && x>=r.left && x<=r.right && y>=r.top && y<=r.bottom;
    let best=[0,0,0], ok30=0, total=0;
    for (let x=mm.left+2; x<mm.right-2; x+=2) for (let y=mm.top+2; y<mm.bottom-2; y+=2) {
      if (inside(tog,x,y)||inside(att,x,y)) continue; total++;
      let d=1e9; for (const [cx,cy] of cs) d=Math.min(d, Math.hypot(cx-x,cy-y));
      if (d>=30) ok30++; if (d>best[2]) best=[Math.round(x),Math.round(y),Math.round(d)];
    }
    return {mm:[mm.left,mm.top,mm.width,mm.height].map(Math.round), markersNear: cs.length, centresInside: cs.filter(([x,y])=>x>=mm.left&&x<=mm.right&&y>=mm.top&&y<=mm.bottom).length, bestPoint: best, shareOfFreeArea30px: (ok30/total).toFixed(3), tog: tog&&[tog.left,tog.top,tog.width,tog.height].map(Math.round)};
  });
  console.log(W+'x'+H, ZIP||'cold', JSON.stringify(out));
  await pg.screenshot({path: require("path").join(require("os").tmpdir(), `s11-minimap-${W}-${ZIP||"cold"}.png`), clip:{x:0,y:0,width:W,height:H}});
  await b.close();
})();
