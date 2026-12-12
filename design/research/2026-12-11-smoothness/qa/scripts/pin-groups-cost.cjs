const rs=JSON.parse(require('fs').readFileSync(process.argv[2]));const pts={};for(const r of rs)if(r.latitude){pts[r.latitude+','+r.longitude]=[+r.latitude,+r.longitude]}
const P=Object.values(pts);const proj=(la,lo,z)=>{const s=256*2**z,f=Math.sin(la*Math.PI/180);return [(lo+180)/360*s,(0.5-Math.log((1+f)/(1-f))/(4*Math.PI))*s]};
const run=z=>{const g=[];for(const p of P){const q=proj(p[0],p[1],z);let h=g.find(x=>Math.max(Math.abs(x[0]-q[0]),Math.abs(x[1]-q[1]))<40);h?h[2]++:g.push([q[0],q[1],1])}return g.length};
for(const z of [10,12,14,18]){const t=[];for(let i=0;i<101;i++){const a=process.hrtime.bigint();run(z);t.push(Number(process.hrtime.bigint()-a)/1e6)}console.log(z,P.length,run(z),'first',t[0].toFixed(3),'median',t.sort((a,b)=>a-b)[50].toFixed(3))}
