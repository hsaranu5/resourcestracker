// A7b: the service's name in the badge, worst-case words, on every closed card of the live list: how many badge rows grow (S28).
// node service-badge.cjs <playwright path>
const pw=require(process.argv[2]);
(async()=>{const b=await pw.chromium.launch();
for(const [W,H] of [[390,664],[375,667],[360,640],[320,568]]){
 const ctx=await b.newContext({viewport:{width:W,height:H},isMobile:true,hasTouch:true,deviceScaleFactor:2,timezoneId:'America/Chicago'});
 await ctx.route('**/api/usage*',r=>r.abort()); const pg=await ctx.newPage();
 await pg.clock.install({time:new Date('2026-12-14T04:00:00Z')});
 await pg.goto('https://checkpointkc.com',{waitUntil:'networkidle'}); await pg.waitForSelector('.resource-item');
 console.log(W+'x'+H, JSON.stringify(await pg.evaluate(()=>{
  const rows=[...document.querySelectorAll('.resource-item .badge-row')].filter(r=>/Closed now/.test(r.textContent));
  const before=rows.map(r=>r.getBoundingClientRect().height);
  const out={closed:rows.length, sample:rows[0]&&rows[0].innerText};
  for(const t of ['Closed · opens Mon 8:30 am','Dental: closed · opens Wed 11 am','Breakfast: opens Mon 8:30 am','Laundry: opens Mon 8:30 am','Food: opens Mon 12:30 pm','Dental: opens Wed 11 am','Laundry: Mon 8:30 am','Breakfast: Mon 8:30 am','Hours differ by service']){
   rows.forEach(r=>{const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))if(r._t===n||(!r._t&&/Closed now/.test(n.data))){r._t=n;n.data=t;break;}});
   const after=rows.map(r=>r.getBoundingClientRect().height);
   out[t]=[after.filter((h,i)=>h>before[i]+1).length, Math.max(...after.map((h,i)=>h-before[i])).toFixed(0)];
  } return out;})));
 await ctx.close();}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
