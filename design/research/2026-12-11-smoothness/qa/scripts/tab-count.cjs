const {chromium}=require(process.argv[2]);(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1280,height:800}});await c.route('**/api/usage*',r=>r.abort());const p=await c.newPage();await p.goto('https://checkpointkc.com');await p.waitForSelector('.resource-item');await p.waitForTimeout(1500);
console.log(await p.evaluate(()=>{const m=[...document.querySelectorAll('.leaflet-marker-icon')];return {pins:m.length,unnamed:m.filter(x=>!x.textContent.trim()&&!x.title&&!x.getAttribute('aria-label')).length}}));
let n=0;while(n<300){await p.keyboard.press('Tab');n++;if(await p.evaluate(()=>!!document.activeElement.closest('.resource-item')))break}console.log('tabs',n);
console.log(await p.evaluate(()=>[...document.querySelectorAll('a[href^="tel:"]')].map(a=>a.getAttribute('href')).filter(h=>h.replace(/\D/g,'').length>11)));
// label in name under B1b
await b.close()})()
