"""A4: a load that fails says so; a saved copy says it is one. The rules are
unit-tested (client/src/loading.test.js); this is the same in a browser, with
the real localStorage and a request that really fails."""
import re
from harness import check, ncards

RESOURCES = re.compile(r'/api/resources(\?|$)')


@check('A4 with the list blocked: the saved copy under "Couldn\'t refresh", and with none the error with Retry', live=False)
def blocked_list(h):
    with h.session(fixture=True, clock='2026-12-14T16:00:00+00:00') as s:
        page = s.open()
        assert ncards(page) == 267
        saved = page.evaluate("JSON.parse(localStorage.getItem('saved:resources'))")
        assert len(saved['items']) == 267, len(saved['items'])

        block = lambda route: route.abort()
        s.ctx.route(RESOURCES, block)
        page.reload()
        page.wait_for_selector('.resource-item', timeout=15000)
        assert ncards(page) == 267
        notice = page.locator('.list-notice').inner_text()
        assert notice.startswith("Couldn't refresh · saved"), notice
        assert page.locator('.list-notice').get_by_role('button', name='Retry').count() == 1
        assert page.evaluate("JSON.parse(localStorage.getItem('saved:resources')).savedAt") == saved['savedAt']

        page.evaluate("localStorage.clear()")
        page.reload()
        page.wait_for_selector('.list-error', timeout=15000)
        text = page.locator('.list-error').inner_text()
        assert "Couldn't load the list of places." in text, text
        assert 'No resources match' not in page.locator('body').inner_text()

        s.ctx.unroute(RESOURCES, block)
        page.locator('.list-error').get_by_role('button', name='Retry').click()
        page.wait_for_selector('.resource-item', timeout=15000)
        assert ncards(page) == 267 and page.locator('.list-notice').count() == 0
