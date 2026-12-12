// Round 22: rows and links 44 px. The opened crisis list with B1d's three featured lines and Safe Place row, with and without the 50dvh cap.
// node crisis-open.cjs <playwright path> [width] [height] [shot.png]
// Layout injected as in b4-labels.cjs: a visible name under each crisis number, "Open now" as its own toggle, a question line over the
// location pills, 44 px tick labels reading "Add", and "Start over" as words in the phone header.
const pw = require(process.argv[2]);
const W = +(process.argv[3]||390), H = +(process.argv[4]||664), SHOT = process.argv[5];
const CSS = `
.crisis-label{display:none!important} .crisis-row{flex-wrap:nowrap!important;gap:0!important;justify-content:space-between}
@media (max-width:359px){.crisis-strip{padding-left:10px!important;padding-right:10px!important} .crisis-more{padding:0 5px!important}}
.crisis-line{flex-direction:column;align-items:flex-start!important;justify-content:center;gap:1px!important;white-space:nowrap;line-height:1.15} .crisis-line strong{font-size:15px}
.crisis-sub{font-size:11px;color:var(--muted);font-weight:600} .crisis-more{padding:0 8px!important}
.chip-opennow{border-radius:8px!important;border-color:var(--accent)!important;color:var(--accent)!important}
.location-bar{row-gap:2px!important} .loc-q{flex-basis:100%;font-size:13px;line-height:16px;color:var(--muted);margin:0}
@media (max-height:599px){.loc-q{display:none}}
.tick{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:44px;min-height:44px;margin:-6px -8px -4px -10px;font-size:11px;font-weight:700;color:var(--muted)} .tick input{margin:0!important}
.header-action-label{display:inline!important;font-size:13px} .header-action:not(.header-action-icon){width:auto!important;padding:0 10px!important}
.crisis-line,.crisis-more{min-height:44px;display:inline-flex;align-items:center}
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
    document.querySelectorAll('.radius-select,.view-row,.chip-opennow,.crisis-sub,.loc-q').forEach(e=>e.remove());
    const names=['Suicide, crisis','Any help','Homeless hotline'];
    document.querySelectorAll('.crisis-line').forEach((e,i)=>{const t=document.createElement('span');t.className='crisis-sub';t.textContent=names[i];e.appendChild(t);});
    document.querySelectorAll('.resource-top > .print-check').forEach(c=>{const l=document.createElement('label');l.className='tick';c.before(l);l.append(c,'Add');});
    const lb=document.querySelector('.location-bar:not(.location-bar-settled)'); if(lb && !lb.querySelector('#zip-input')){const q=document.createElement('p');q.className='loc-q';q.textContent='Show the closest places first?';lb.prepend(q);}
    if(lb && lb.querySelector('#zip-input')){const q=document.createElement('p');q.className='loc-q';q.textContent='Show the closest places first?';lb.prepend(q);}
    const chips=document.querySelector('.chip-row'); const o=document.createElement('button'); o.className='chip chip-opennow';
    o.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> Open now'; chips.insertBefore(o, chips.firstChild);
    const l=document.querySelector('.location-bar label'); if(l) l.textContent='ZIP';
    const sp=document.querySelector('.location-bar-settled span'); if(sp) sp.textContent=sp.textContent.replace('Distances from you','Near you').replace('Distances from ','Near ');
    const r=document.querySelector('.radius-row');
    if(r.querySelector('.radius-pills')){ const s=document.createElement('select'); s.className='radius-select'; for(const m of [1,3,5,10,25]){const x=document.createElement('option'); x.textContent='Within '+m+' mi'; s.appendChild(x);} r.insertBefore(s,r.querySelector('.location-bar')); }
    const n=document.querySelector('.found-count').textContent.trim().replace(' found',' places');
    const v=document.createElement('div'); v.className='view-row';
    v.innerHTML=`<div class="view-switch"><button class="on">List</button><button>Map</button></div><span class="view-count">${n}</span><button class="view-print" aria-label="Take a list with me"> Take list</button>`;
    v.querySelector('.view-print').insertAdjacentHTML('afterbegin','<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6h12M9 12h12M9 18h12M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>');
    r.after(v);
  });
  await dress();
  await pg.click('.crisis-more'); await pg.waitForTimeout(200);
  const read = (tag) => pg.evaluate((tag) => {
    const R=e=>e.getBoundingClientRect(), t=Math.round, ul=document.querySelector('.crisis-all'), nav=R(document.querySelector('.bottom-nav'));
    ul.scrollTop=1e5; const last=R(ul.lastElementChild).bottom; ul.scrollTop=0;
    const rows=[...ul.children].map(R); const links=[...ul.querySelectorAll('a')].map(R);
    return JSON.stringify({tag,W:innerWidth,H:innerHeight,navTop:t(nav.top),stripBottom:t(R(document.querySelector('.crisis-strip')).bottom),listH:t(R(ul).height),listScrollH:ul.scrollHeight,lastRowBottomWhenScrolled:t(last),rows:rows.length,linkMin:[Math.min(...links.map(r=>r.width)),Math.min(...links.map(r=>r.height))].map(t),rowH:[t(Math.min(...rows.map(r=>r.height))),t(Math.max(...rows.map(r=>r.height)))],hiddenUnderNav:rows.filter(r=>r.bottom>nav.top).length,doc:document.documentElement.scrollHeight,body:document.body.scrollHeight});
  }, tag);
  console.log(await read('today, opened'));
  await pg.evaluate(() => { const ul=document.querySelector('.crisis-all');
    for (const [n,h] of [['Homeless Hotline','(816) 474-4599'],['United Way','211'],['988 Suicide & Crisis Lifeline','988']]) { const li=document.createElement('li'); li.innerHTML='<a href="#"><strong>'+h+'</strong> '+n+' · Open 24/7</a>'; ul.prepend(li); }
    const li=document.createElement('li'); li.innerHTML='Safe Place (young people): Text SAFE and your location (city, state, or ZIP) to <a href="#"><strong>4HELP (44357)</strong></a>'; ul.append(li); });
  await pg.addStyleTag({content:'.crisis-all{grid-auto-rows:minmax(44px,auto)} .crisis-all li{min-height:44px;display:flex;align-items:center} .crisis-all li>a{display:block;min-width:44px;min-height:44px;padding:12px 0;box-sizing:border-box}'});
  console.log(await read('B1d rows, no cap'));
  await pg.addStyleTag({content:'@media (max-width:900px){.crisis-all{max-height:50vh;max-height:50dvh;overflow-y:auto;overscroll-behavior:contain}}'});
  console.log(await read('B1d rows, 50dvh cap')); if (SHOT) await pg.screenshot({path:SHOT});
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
