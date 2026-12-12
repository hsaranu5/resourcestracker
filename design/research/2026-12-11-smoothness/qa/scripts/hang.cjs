// S24: a list request that never answers, on a second visit with a saved copy on the phone.
// Usage: node hang.cjs <path to playwright module> [base url]
const {chromium,devices}=require(process.argv[2]);
const base=(process.argv[3]||'https://checkpointkc.com').replace(/\/$/,'');
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['iPhone 13']});
await c.route('**/api/usage*',r=>r.abort());const p=await c.newPage();
await p.goto(base+'/');await p.waitForSelector('.resource-item');await p.waitForTimeout(1500);
console.log('saved on the phone',await p.evaluate(()=>JSON.parse(localStorage.getItem('offline:resources')).items.length));
await c.route('**/api/resources',()=>{}); // never answers
await p.reload({waitUntil:'domcontentloaded'});
let t=0;for(const s of [5,30,60]){await p.waitForTimeout((s-t)*1000);t=s;console.log(s+' s: cards',await p.locator('.resource-item').count(),'| "No resources match"',await p.locator('text=No resources match').count(),'| crisis links',await p.locator('.crisis-line').count(),'| banner',await p.locator('.offline-banner').count())}
await b.close()})()
