import { readFileSync } from 'fs';
// S36: with a ZIP set, how often the three closest places within 10 miles all read closed, by TODAY's rule (client/src/lib.js openStatus).
// Usage: TZ=America/Chicago node closed-first.mjs   (from any folder)
const here=new URL('.',import.meta.url);
const src=readFileSync(new URL('../../../../../client/src/lib.js',here),'utf8');
const from=src.indexOf('const DAY_INDEX');
const {openStatus}=await import('data:text/javascript,'+encodeURIComponent(src.slice(from,src.indexOf("return parsedAnything ? 'closed' : 'check';\n};")+47)));
const d=JSON.parse(readFileSync(new URL('../fixtures/resources-2026-12-12.json',here)));
const rows=(Array.isArray(d)?d:d.resources||d.data).filter(r=>r.latitude!=null);
const z={};for(const r of rows){if(r.zip_code)(z[r.zip_code]??=[]).push(r)}
const c=Object.entries(z).map(([k,v])=>[k,v.reduce((a,r)=>a+ +r.latitude,0)/v.length,v.reduce((a,r)=>a+ +r.longitude,0)/v.length]);
const R=Math.PI/180,h=(a,b,x,y)=>{const p=Math.sin((x-a)*R/2)**2+Math.cos(a*R)*Math.cos(x*R)*Math.sin((y-b)*R/2)**2;return 7918*Math.asin(Math.sqrt(p))};
console.log(c.length,'zips',rows.length,'mapped');
for(const t of ['2026-12-14T10:00','2026-12-15T14:00','2026-12-15T18:30','2026-12-19T10:00','2026-12-20T14:00'])for(const cat of ['all','food','shelter']){
 let n=0,first=0,three=0,far=[],none=0;
 for(const [k,la,lo] of c){const l=rows.filter(r=>cat=='all'||r.type==cat).map(r=>({d:h(la,lo,+r.latitude,+r.longitude),s:openStatus(r.hours,new Date(t))})).filter(r=>r.d<=10).sort((a,b)=>a.d-b.d);
  if(!l.length)continue;n++;if(l[0].s=='closed')first++;
  if(l.length>=3&&l.slice(0,3).every(r=>r.s=='closed')){three++;const i=l.findIndex(r=>['open','closing','always'].includes(r.s));i<0?none++:far.push([i+1,l[i].d-l[0].d])}}
 far.sort((a,b)=>a[0]-b[0]);const m=far[far.length>>1];
 console.log(t,cat,`zips ${n}, first closed ${first}, first three closed ${three}`,m?`first open is card ${m[0]} (median), none open ${none}`:'');
}
