// Does a useSyncExternalStore update made in a click handler commit before
// window.print() (called later in the same handler) reads the DOM?
const NM = require('path').resolve(__dirname, '../../../../../client/node_modules') + '/';
const { JSDOM } = require(NM + 'jsdom');
const dom = new JSDOM('<!doctype html><div id=root></div>', { pretendToBeVisual: true });
global.window = dom.window; global.document = dom.window.document; global.navigator = dom.window.navigator;
global.HTMLElement = dom.window.HTMLElement; global.MessageChannel = require('worker_threads').MessageChannel;
const React = require(NM + 'react');
const { createRoot } = require(NM + 'react-dom/client');
const { flushSync } = require(NM + 'react-dom');
const h = React.createElement;
let now = '10:00'; const subs = new Set();
const store = { sub: (f) => (subs.add(f), () => subs.delete(f)), get: () => (now === '10:00' ? 'Open now' : 'Closed (as of printing)') };
const refresh = (t) => { now = t; subs.forEach((f) => f()); };
const Line = () => h('p', { id: 'line' }, React.useSyncExternalStore(store.sub, store.get));
let mode; const seen = [];
const App = () => h('div', null, h(Line), h('button', { id: 'print', onClick: () => {
  if (mode.flush) flushSync(() => refresh('12:30')); else refresh('12:30');
  window.print();
} }, 'Print'));
window.print = () => seen.push(document.getElementById('line').textContent);
(async () => {
  for (const m of [{ act: false, flush: false }, { act: false, flush: true }, { act: true, flush: false }, { act: true, flush: true }]) {
    mode = m; now = '10:00'; document.body.innerHTML = '<div id=root></div>';
    global.IS_REACT_ACT_ENVIRONMENT = m.act;
    const root = createRoot(document.getElementById('root'));
    if (m.act) await React.act(async () => root.render(h(App))); else { root.render(h(App)); await new Promise((r) => setTimeout(r, 50)); }
    const btn = document.getElementById('print');
    const click = () => btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    if (m.act) React.act(() => click()); else click();
    await new Promise((r) => setTimeout(r, 50));
    console.log(JSON.stringify(m), 'print saw:', seen.at(-1), '| after:', document.getElementById('line').textContent);
    root.unmount();
  }
})();
