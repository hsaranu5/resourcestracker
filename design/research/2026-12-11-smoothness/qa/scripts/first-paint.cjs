// First paint and first card: today, with the list preloaded, and with crisis links in the HTML too (S23).
// Round 29: B1f's check asks for a fetch in the page's own head script, not a preload (S25, one-request.cjs).
// Usage: node first-paint.cjs <path to playwright module>                 the S23 modes, on the live site with the HTML changed in flight
//        node first-paint.cjs <path to playwright module> <preview url> <url of the build before B1f>
//        B1f's check, run once in that run: nothing is changed in flight; 5 loads of each in turn, then both medians.
//        Fails if the preview's own HTML doesn't ask for the list, or if the older build's already does.
const { chromium, devices } = require(process.argv[2]);
const LIVE='https://checkpointkc.com/', slash=u=>u&&u.replace(/\/?$/,'/'), OTHER=slash(process.argv[3]), BEFORE=slash(process.argv[4]);
if(OTHER&&!BEFORE){console.error('give the url of the build before B1f as the third argument');process.exit(2)}
const asks=h=>/fetch\(\s*["'`]\/api\/resources/.test(h);
const MODES=OTHER?Array(5).fill(['before','preview']).flat():['base','preload','base','preload','base','preload','strip+preload','slow-base','slow-strip+preload','nojs'];
const got={before:[],preview:[]}, median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
(async()=>{
 const b=await chromium.launch();
 for (const mode of MODES) {
  const url=mode==='preview'?OTHER:mode==='before'?BEFORE:LIVE;
  const c=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block',javaScriptEnabled:mode!=='nojs'});
  const p=await c.newPage();
  await p.route('**/api/usage*',r=>r.abort());
  if(mode.includes('preload')) await p.route('https://checkpointkc.com/',async r=>{const x=await r.fetch();let h=await x.text();
    h=h.replace('</head>','<link rel="preload" as="fetch" crossorigin="anonymous" href="/api/resources"></head>');
    if(mode.includes('strip')) h=h.replace('<div id="root"></div>','<div id="root"><p id="st"><a href="tel:988">988</a> <a href="tel:211">211</a> <a href="tel:8164744599">(816) 474-4599</a></p></div>');
    await r.fulfill({response:x,body:h});});
  const cdp=await c.newCDPSession(p);
  await cdp.send('Network.enable');
  const s=mode.startsWith('slow');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:s?400:150,downloadThroughput:(s?400e3:1.6e6)/8,uploadThroughput:(s?400e3:750e3)/8});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  let reqs={},n=0; cdp.on('Network.responseReceived',e=>{reqs[e.requestId]=e.response.url}); let bytes={};
  cdp.on('Network.loadingFinished',e=>{const u=reqs[e.requestId]||'';if(/api\/resources|main/.test(u)){n++;bytes[u.split('/').pop()+'#'+n]=e.encodedDataLength}});
  const res=await p.goto(url,{waitUntil:'commit'});
  if(mode==='preview'&&!asks(await res.text())){console.error('the HTML of '+OTHER+' does not ask for the list');process.exit(1)}
  if(mode==='before'&&asks(await res.text())){console.error(BEFORE+' already asks for the list: it is not the build before B1f');process.exit(2)}
  if(mode==='nojs'){await p.waitForTimeout(3000);console.log(mode,JSON.stringify(await p.locator('body').innerText()));await c.close();continue}
  await p.waitForSelector('.resource-item',{timeout:60000});
  const r=await p.evaluate(()=>new Promise(k=>requestAnimationFrame(()=>requestAnimationFrame(()=>k({fcp:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime),card:Math.round(performance.now())})))));
  await p.waitForTimeout(500);
  console.log(mode,r,bytes); if(got[mode]) got[mode].push(r.card);
  await c.close();
 }
 if(OTHER){const l=median(got.before),v=median(got.preview);console.log('median first card: before',l,'preview',v,'sooner by',l-v,'ms');if(l-v<400)process.exitCode=1}
 await b.close();
})();
