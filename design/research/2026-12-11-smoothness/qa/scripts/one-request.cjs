// One list request in every engine (S25): today, a <link rel=preload>, and a fetch started by the page's own head script.
// Usage: node one-request.cjs <path to playwright module>
//        node one-request.cjs <path to playwright module> <preview url>   B1f's check: exits 1 unless both engines ask for the list once
// Without a url it replays the live site from this machine; Chromium gets S3's throttling (4x CPU, 150 ms, 1.6 Mbps), WebKit has no
// throttling, so there only the number of requests counts. /api/usage is never forwarded.
const pw=require(process.argv[2]),http=require('http'),https=require('https'),{devices}=pw;const OTHER=process.argv[3];
const cache={},get=p=>cache[p]||(cache[p]=new Promise((ok,no)=>https.get('https://checkpointkc.com'+p,{headers:{'accept-encoding':p==='/'||/main/.test(p)?'identity':'gzip'}},r=>{const b=[];r.on('data',c=>b.push(c));r.on('end',()=>ok({h:r.headers,s:r.statusCode,b:Buffer.concat(b)}))}).on('error',no)));
const zlib=require('zlib');
const LINK='<link rel="preload" as="fetch" crossorigin="anonymous" href="/api/resources">';
const HEAD='<script>if(window.fetch&&!/^\\/admin/.test(location.pathname)){window.firstList=fetch("/api/resources").then(function(r){if(!r.ok)throw r;return r.json()}).then(function(d){return{data:d}});window.firstList.catch(function(){})}</script>';
const serve=mode=>http.createServer(async(r,s)=>{const u=r.url.split('?')[0];
 if(u==='/api/usage'){s.writeHead(204);return s.end()} if(/favicon|manifest|touch/.test(u)||u==='/sw.js'){s.writeHead(404);return s.end()}
 const x=await get(u);let b=x.b,h={'content-type':x.h['content-type'],'cache-control':x.h['cache-control']||''};
 if(u==='/')b=Buffer.from(b.toString().replace('</head>',(mode==='link'?LINK:mode==='head'?HEAD:'')+'</head>'));
 if(/main.*\.js$/.test(u)){let t=b.toString();if(mode==='head'){const a=t.replace(/(\w+)\.get\("".concat\((\w+),"\/resources"\)\)\.then\(e=>\{(\w+)\(e\.data/,(m,ax,ur,f)=>`(window.firstList||${ax}.get("".concat(${ur},"/resources"))).then(e=>{${f}(e.data`);if(a===t)throw Error('not patched');t=a}b=zlib.gzipSync(t);h['content-encoding']='gzip'}
 else if(x.h['content-encoding'])h['content-encoding']=x.h['content-encoding'];
 s.writeHead(200,h);s.end(b)});
(async()=>{const modes=OTHER?[['preview',OTHER]]:[];let bad=0;const sv=[];
 if(!OTHER)for(const[i,m]of['today','link','head'].entries()){const s=serve(m).listen(8990+i);sv.push(s);modes.push([m,'http://localhost:'+(8990+i)+'/'])}
 for(const k of['chromium','webkit']){const b=await pw[k].launch();
  for(const[m,url]of modes){const cards=[],ns=[];for(let i=0;i<5;i++){const c=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block'});const p=await c.newPage();await p.route('**/api/usage*',r=>r.abort());
   if(k==='chromium'){const d=await c.newCDPSession(p);await d.send('Network.enable');await d.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:2e5,uploadThroughput:93750});await d.send('Emulation.setCPUThrottlingRate',{rate:4})}
   await p.goto(url,{waitUntil:'commit'});await p.waitForSelector('.resource-item',{timeout:30000});cards.push(await p.evaluate(()=>Math.round(performance.now())));await p.waitForTimeout(1500);
   ns.push(await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('/api/resources')).length));await c.close()}
   if(OTHER&&ns.some(n=>n!==1))bad=1;console.log(k.padEnd(9),m.padEnd(8),'list requests',ns.join(' '),'| first card',cards.join(' '),'ms')}
  await b.close()}
 sv.forEach(s=>s.close());process.exit(bad)})();
