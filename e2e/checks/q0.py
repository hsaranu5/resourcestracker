"""Q0: the study's baselines (S3, S7). Each is flipped to its target by the
item that fixes it: cards above the fold by B4, tab scroll by C1, Back by D1a."""
import json
from harness import check, nall, ncards, pause, BASELINE, BASE_URL


@check('Q0 cold load shows the list (at least 200 places, the first 40 or more drawn)')
def cold_load(h):
    with h.session() as s:
        page = s.open()
        drawn, n = ncards(page), nall(page)
        assert drawn >= 40 and n >= 200, f'{drawn} cards drawn, {n} in all'


@check('Q0 baseline: with the minimap gone (B3d) the first card starts above the bottom nav at 390x664')
def none_above_fold(h):
    with h.session() as s:
        page = s.open()
        above = page.evaluate("""()=>{const nav=document.querySelector('.bottom-nav').getBoundingClientRect().top;
            return [...document.querySelectorAll('.resource-item')].filter(e=>e.getBoundingClientRect().top<nav).length}""")
        # Before B3d the minimap and the head left none (0); B4 and B4c tighten the head further.
        assert above >= 1, f'{above} cards start above the bottom nav'
        print(f'Q0 cards starting above the bottom nav at 390x664: {above}')


@check('Q0 baseline: a tab switch keeps the list scroll at 3000 (was: lost it, 3000 -> 0; C1 flipped this)')
def tab_switch_scroll(h):
    with h.session() as s:
        page = s.open()
        page.evaluate("document.querySelector('.find-column').scrollTop=3000")
        pause(page, 0.3)
        before = page.evaluate("document.querySelector('.find-column').scrollTop")
        assert before == 3000, before
        # That deep the list's bar stands where the nav was (C4c); a site without it yet keeps the nav.
        filters = page.locator('.list-bar button', has_text='Search & filters')
        if filters.count():
            filters.tap()
            page.wait_for_selector('.list-bar', state='detached')
        page.locator('.bottom-nav button', has_text='Community').tap()
        page.wait_for_selector('.segmented')
        page.locator('.bottom-nav button', has_text='Find').tap()
        page.wait_for_selector('.resource-item')
        pause(page, 0.5)
        after = page.evaluate("document.querySelector('.find-column').scrollTop")
        assert abs(after - 3000) <= 5, f'scrollTop {after}'


@check('Q0 baseline: Back from a detail closes the sheet and stays on the site (was: leaves it; D1a flipped this)')
def back_leaves(h):
    with h.session() as s:
        page = s.open()
        page.locator('.resource-item .card-actions button.action').first.tap()
        page.wait_for_selector('.sheet-overlay')
        page.go_back()
        page.wait_for_selector('.sheet-overlay', state='detached')
        assert page.url.startswith(BASE_URL), f'landed on {page.url}'
        page.go_back()
        pause(page, 0.5)
        assert page.url == 'about:blank', f'a second Back landed on {page.url}'


@check('Q0 baseline.json holds mainJs, mainCss and firstVisitBytes')
def baseline_file(h):
    data = json.loads(BASELINE.read_text())
    for key in ('mainJs', 'mainCss', 'firstVisitBytes'):
        assert isinstance(data.get(key), int) and data[key] > 0, f'{key} missing'
