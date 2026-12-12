// S28: where the desktop list stands after "Expand map" and "Back to list". node desktop-list-place.cjs <playwright path>
const pw=require(process.argv[2]);
(async()=>{const b=await pw.chromium.launch();const c=await b.newContext({viewport:{width:1280,height:800}});await c.route('**/api/usage*',r=>r.abort());const p=await c.newPage();
await p.goto('https://checkpointkc.com',{waitUntil:'networkidle'});await p.waitForSelector('.resource-item');
const top=()=>p.evaluate(()=>{const l=[...document.querySelectorAll('.resource-item')];const s=l[0].closest('.find-column')&&getComputedStyle(document.querySelector('.find-column')).overflowY!='visible'?document.querySelector('.find-column'):document.querySelector('.resource-list');const h=document.querySelector('.find-column .find-head');const y=h?h.getBoundingClientRect().bottom:s.getBoundingClientRect().top;const i=l.findIndex(e=>e.getBoundingClientRect().top>=y-1);return {scroller:s.className,st:Math.round(s.scrollTop),i,name:l[i].querySelector('h3,h2,.resource-name')?.innerText,active:document.activeElement.tagName}});
await p.evaluate(()=>{document.querySelector('.find-column').scrollTop=3000});await p.waitForTimeout(300);console.log('mini',await top());
await p.click('.map-mode-toggle');await p.waitForTimeout(800);console.log('expanded',await top());
await p.evaluate(()=>{document.querySelector('.resource-list').scrollTop=3000});await p.waitForTimeout(300);console.log('split scrolled',await top());
await p.click('.map-mode-toggle');await p.waitForTimeout(800);console.log('back',await top());await b.close()})()
