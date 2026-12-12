// B4a/B4b: List/Map switch row in place of the phone minimap, "Open now" chip, long labels.
// node b4-switch.cjs <playwright path> [width] [height] [shot.png]
const pw = require(process.argv[2]);
const W = +(process.argv[3]||390), H = +(process.argv[4]||664), SHOT = process.argv[5];
const CSS = `.crisis-label{font-size:0} .crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center}
.location-ask,.minimap{display:none!important} .location-primary,.location-secondary,.location-link,.location-zip{min-height:44px}
.radius-row{flex-wrap:nowrap} .radius-label,.radius-pills,.radius-row>.found-count,.radius-row>.takeaway-button{display:none!important}
.radius-select{min-height:44px;font-size:15px}
.view-row{display:flex;align-items:center;gap:10px;margin:8px 14px 0;white-space:nowrap}
@media (max-width:389px){.chip{padding:8px 9px!important}}
.view-switch{display:inline-flex;border:1px solid var(--border);border-radius:10px;overflow:hidden}
.view-switch button{min-height:44px;min-width:60px;padding:0 13px;border:0;background:transparent;color:var(--text);font-weight:700;font-size:14px;font-family:inherit}
.view-switch button.on{background:var(--accent);color:#fff}
.view-count{font-size:14px;color:var(--muted)} .view-print{margin-left:auto;display:inline-flex;align-items:center;gap:6px;padding:0 11px;font-weight:700;font-size:14px;font-family:inherit;min-height:44px;border:1px solid var(--border);border-radius:10px;background:transparent;color:var(--text)}`;
(async () => {
  const b = await pw.chromium.launch();
  const ctx = await b.newContext({ viewport:{width:W,height:H}, isMobile:true, hasTouch:true, deviceScaleFactor:2, geolocation:{latitude:39.0997,longitude:-94.5786}, permissions:['geolocation'] });
  await ctx.route('**/api/usage*', r => r.abort());
  const pg = await ctx.newPage();
  await pg.goto('https://checkpointkc.com', { waitUntil:'networkidle' });
  await pg.waitForSelector('.resource-item');
  await pg.addStyleTag({content: CSS});
  const dress = () => pg.evaluate(() => {
    document.querySelectorAll('.radius-select,.view-row,.chip-opennow').forEach(e=>e.remove());
    const chips=document.querySelector('.chip-row'); const o=document.createElement('button'); o.className='chip chip-opennow';
    o.innerHTML='<svg width="13" height="13"></svg> Open now'; chips.insertBefore(o, chips.firstChild);
    const l=document.querySelector('.location-bar label'); if(l) l.textContent='ZIP';
    const sp=document.querySelector('.location-bar-settled span'); if(sp) sp.textContent=sp.textContent.replace('Distances from you','Near you').replace('Distances from ','Near ');
    const r=document.querySelector('.radius-row');
    if(r.querySelector('.radius-pills')){ const s=document.createElement('select'); s.className='radius-select'; for(const m of [1,3,5,10,25]){const x=document.createElement('option'); x.textContent='Within '+m+' mi'; s.appendChild(x);} r.insertBefore(s,r.querySelector('.location-bar')); }
    const n=document.querySelector('.found-count').textContent.trim().replace(' found',' places');
    const v=document.createElement('div'); v.className='view-row';
    v.innerHTML=`<div class="view-switch"><button class="on">List</button><button>Map</button></div><span class="view-count">${n}</span><button class="view-print" aria-label="Take a list with me"> Take list</button>`;
    v.querySelector('.view-print').prepend(document.querySelector('.takeaway-button svg').cloneNode(true));
    r.after(v);
  });
  const m = async (tag) => { await dress(); await pg.waitForTimeout(80); console.log(await pg.evaluate((tag) => {
    const bx = s => { const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.height)]; };
    const c=document.querySelector('.resource-item'), t=x=>Math.round(x);
    const rows=new Set([...document.querySelectorAll('.chip')].map(e=>Math.round(e.getBoundingClientRect().top))).size;
    return JSON.stringify({tag, strip:bx('.crisis-strip'), head:bx('.find-head'), chipRows:rows, loc:bx('.location-bar'), sel:bx('.radius-select'), view:bx('.view-row'), sw:bx('.view-switch'), count:bx('.view-count'), take:bx('.view-print'), nav:bx('.bottom-nav'), cardTop:t(c.getBoundingClientRect().top), h3Bottom:t(c.querySelector('h3').getBoundingClientRect().bottom), badgeBottom:t(c.querySelector('.badge-row').getBoundingClientRect().bottom), docW:document.documentElement.scrollWidth});
  }, tag)); };
  await m('question'); if (SHOT) await pg.screenshot({path:SHOT});
  await pg.click('.location-secondary'); await m('zip-form');
  await pg.fill('#zip-input','64127'); await pg.press('#zip-input','Enter'); await pg.waitForTimeout(400); await m('zip-set');
  await pg.getByRole('button',{name:'Change',exact:true}).click(); await pg.waitForTimeout(200);
  const back = pg.getByRole('button',{name:'Back',exact:true}); if (await back.count()) await back.click();
  await pg.click('.location-primary'); await pg.waitForTimeout(1500); await m('device');
  await pg.getByRole('button',{name:'Change',exact:true}).click(); await pg.waitForTimeout(200);
  if (await back.count()) await back.click();
  await pg.getByRole('button',{name:'Skip',exact:true}).click(); await pg.waitForTimeout(300); await m('skipped');
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
