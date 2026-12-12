// S11 print probe (council round 6, opus-r6.md:27): does a fixed, scrolling
// overlay print past its first page? Usage: node s11-print-pages.cjs <playwright-core path>
const pw = require(process.argv[2]);
const items = Array.from({ length: 12 }, (_, i) => `<div class="item">Place ${i + 1}</div>`).join('');
const page = (printCss) => `<!doctype html><style>
  body{margin:0} .app{height:2000px;background:#eee}
  .overlay{position:fixed;inset:0;overflow-y:auto;background:#fff}
  .item{height:300px;border-bottom:1px solid #000;font:20px sans-serif}
  @media print{.app{display:none} ${printCss}}
</style><div class="app"></div><div class="overlay">${items}</div>`;
const countPages = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
(async () => {
  const b = await pw.chromium.launch();
  const pg = await b.newPage();
  for (const [label, css] of [['fixed overlay', ''], ['print: static, visible', '.overlay{position:static;overflow:visible;height:auto}']]) {
    await pg.setContent(page(css));
    const pdf = await pg.pdf({ format: 'Letter' });
    console.log(`${label}: ${countPages(pdf)} page(s)`);
  }
  await b.close();
})();
