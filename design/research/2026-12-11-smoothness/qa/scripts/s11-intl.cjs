const opts = { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' };
const d = new Date('2026-12-14T16:00:00Z');
const run = (label, fn) => { const ts = []; for (let k = 0; k < 7; k++) { const t = performance.now(); fn(); ts.push(performance.now() - t); } ts.sort((a,b)=>a-b); console.log(label, ts[3].toFixed(2), 'ms (median of 7)'); };
run('267 new formatters + format', () => { for (let i = 0; i < 267; i++) new Intl.DateTimeFormat('en-US', opts).formatToParts(d); });
const f = new Intl.DateTimeFormat('en-US', opts);
run('1 cached formatter, 267 formats', () => { for (let i = 0; i < 267; i++) f.formatToParts(d); });
run('267 toLocaleString w/ timeZone', () => { for (let i = 0; i < 267; i++) d.toLocaleString('en-US', opts); });
