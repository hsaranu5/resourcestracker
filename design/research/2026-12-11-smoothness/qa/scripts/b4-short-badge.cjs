// Round 21: b4-labels.cjs with the crisis names at 13 px (360 px and wider) in the text colour, and a tighter head on short screens (under 600 px); round 22: the crisis row may wrap.
// Round 24 (b4-short-badge.cjs): on short screens the badge row sits above the card's name. Also prints the deepest first-card name over every live card in each state.
// node b4-short-badge.cjs <playwright path> [width] [height] [shot.png]
// b4-switch.cjs plus round 19: a visible name under each crisis number, "Open now" as its own toggle, a question line over the
// location pills, 44 px tick labels reading "Add", and "Start over" as words in the phone header.
const pw = require(process.argv[2]);
const W = +(process.argv[3]||390), H = +(process.argv[4]||664), SHOT = process.argv[5];
const CSS = `
.crisis-label{display:none!important} .crisis-row{flex-wrap:wrap!important;gap:0!important;justify-content:space-between}
@media (max-width:359px){.crisis-strip{padding-left:10px!important;padding-right:10px!important} .crisis-more{padding:0 5px!important;flex:0 1 auto;min-width:44px;width:min-content;white-space:normal!important;line-height:1.15!important}}
.crisis-line{flex-direction:column;align-items:flex-start!important;justify-content:center;gap:1px!important;white-space:nowrap;line-height:1.15} .crisis-line strong{font-size:15px}
.crisis-sub{font-size:11px;color:var(--text);font-weight:600} @media (min-width:360px){.crisis-sub{font-size:13px}} .crisis-more{padding:0 8px!important}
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
.view-count{font-size:14px;color:var(--muted)} .view-print{margin-left:auto;display:inline-flex;align-items:center;gap:6px;padding:0 11px;font-weight:700;font-size:14px;font-family:inherit;min-height:44px;border:1px solid var(--border);border-radius:10px;background:transparent;color:var(--text)}
@media (max-height:599px){.resource-item{display:flex!important;flex-direction:column} .badge-row{order:-1;margin:0 0 6px!important}}
@media (max-height:599px){.header{padding-top:2px!important;padding-bottom:2px!important;min-height:0!important} .crisis-strip{padding-top:2px!important;padding-bottom:2px!important} .view-row{margin-top:4px!important}}`;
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
  const m = async (tag) => { await dress(); await pg.waitForTimeout(80); console.log(await pg.evaluate((tag) => {
    const bx = s => { const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.height)]; };
    const c=document.querySelector('.resource-item'), t=x=>Math.round(x);
    const rows=new Set([...document.querySelectorAll('.chip')].map(e=>Math.round(e.getBoundingClientRect().top))).size;
    return JSON.stringify({tag, W:innerWidth, hdr:bx('.header'), over:bx('.header-action'), brandR:Math.round(document.querySelector('.header h1').getBoundingClientRect().right), more:bx('.crisis-more'), lineRs:[...document.querySelectorAll('.crisis-line')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.height)]}), stripOver:document.querySelector('.crisis-row').scrollWidth-document.querySelector('.crisis-row').clientWidth, strip:bx('.crisis-strip'), head:bx('.find-head'), chipRows:rows, loc:bx('.location-bar'), sel:bx('.radius-select'), view:bx('.view-row'), sw:bx('.view-switch'), count:bx('.view-count'), take:bx('.view-print'), nav:bx('.bottom-nav'), cardTop:t(c.getBoundingClientRect().top), h3Bottom:t(c.querySelector('h3').getBoundingClientRect().bottom), badgeBottom:t(c.querySelector('.badge-row').getBoundingClientRect().bottom), docW:document.documentElement.scrollWidth, deepH3:(()=>{const a=[...document.querySelectorAll('.resource-item')].map(e=>Math.round(e.querySelector('h3').getBoundingClientRect().bottom-e.getBoundingClientRect().top)); const bd=[...document.querySelectorAll('.resource-item')].map(e=>Math.round(e.querySelector('.badge-row').getBoundingClientRect().bottom-e.getBoundingClientRect().top)); const nav=document.querySelector('.bottom-nav').getBoundingClientRect().top, top=c.getBoundingClientRect().top; return {n:a.length,maxH3:Math.max(...a),maxBadge:Math.max(...bd),h3Over:a.filter(x=>top+x>nav).length,badgeOver:bd.filter(x=>top+x>nav).length}})()});
  }, tag)); };
  await pg.evaluate(()=>0); await m('question'); if (SHOT) await pg.screenshot({path:SHOT});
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
