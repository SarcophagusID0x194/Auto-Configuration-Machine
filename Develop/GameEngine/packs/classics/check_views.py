"""Optional offline Chrome regression. Build the pack with --all first."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[4]
LOBBY = (ROOT / 'index.html').as_uri()


def check_world(page):
    assert page.locator('#view [data-view="3d"][aria-pressed="true"]').count()
    assert page.locator('canvas.world').evaluate(
        "c=>c.width>=640 && !!c.getContext('webgl2') && !c.getContext('webgl2').isContextLost()")
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')


def switch(page, view):
    page.locator('[data-view="' + view + '"]').tap()
    if view == '3d':
        check_world(page)
    else:
        assert page.locator('canvas.world').count() == 0


def move(page, mode):
    if mode == 'cooler':
        assert page.locator('.fridge').count() == 3
        for cabinet in page.locator('.fridge').all():
            assert cabinet.locator('.bayRow').count() == 6
            assert cabinet.locator('.bayRow').last.locator('.stock').count() == 3
        assert page.locator('[data-sip="53"]').bounding_box()['y'] < page.locator('#tray').bounding_box()['y']
    if mode == 'sled':
        page.locator('.launch').tap()
        page.wait_for_function("parseInt(document.querySelector('.stat').innerText)>1")
        page.locator('#hint').tap()
        return
    page.locator('#hint').tap()
    if mode in ('water', 'flowers'):
        # The instruction includes source and destination in move order.
        import re
        pair = re.findall(r'第 (\d+) 个', page.locator('#note').inner_text())
        assert len(pair) == 2
        for i in pair:
            page.locator('[data-g="' + str(int(i) - 1) + '"]').tap()
    elif mode in ('merge', 'match', 'mahjong'):
        attr = 'data-g' if mode == 'mahjong' else 'data-i'
        indices = [el.get_attribute(attr) for el in page.locator('.glow,.focus').all()]
        assert len(indices) == 2
        for i in indices:
            page.locator('[' + attr + '="' + i + '"]').tap()
    else:
        page.locator('.glow,.focus,.lit path,.shine,.target,.preview,.suggest').first.tap()
    page.locator('#undo:enabled').wait_for()


def run(browser):
    errors = []
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.set_default_timeout(6500)
    page.goto(LOBBY)
    modes = [el.get_attribute('data-id') for el in page.locator('.card').all()]
    assert len(modes) == 15
    for mode in modes:
        page.locator('[data-id="' + mode + '"]').tap()
        check_world(page)
        initial = page.locator('.bar').inner_text()
        move(page, mode)
        progress = page.locator('.bar').inner_text()
        switch(page, '2d')
        assert progress == page.locator('.bar').inner_text()
        switch(page, '3d')
        assert progress == page.locator('.bar').inner_text()
        if mode != 'sled':
            page.locator('#undo').tap()
            assert page.locator('#undo').is_disabled()
            assert initial == page.locator('.bar').inner_text()
        else:
            assert page.locator('.launch').is_visible()
        for level in range(2, 6):
            page.locator('#levels').tap()
            page.locator('[data-level="' + str(level) + '"]').tap()
            check_world(page)
        page.locator('#home').tap()
        assert not errors, errors
        print('OK', mode, flush=True)
    page.set_viewport_size({'width': 1200, 'height': 820})
    for mode in modes:
        page.goto((ROOT / 'Runtime' / 'classics' / mode / 'game.html').as_uri() + '#3d')
        check_world(page)
        assert page.title().startswith(page.locator('#levels strong').inner_text())
        switch(page, '2d')
        assert page.locator('#board').is_visible()
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as w:
        chrome = w.chromium.launch(channel='chrome')
        run(chrome)
        chrome.close()
        chrome = w.chromium.launch(channel='chrome', args=['--disable-webgl'])
        p = chrome.new_page()
        p.goto(LOBBY)
        p.locator('[data-id=merge]').click()
        assert 'WebGL' in p.locator('#note').inner_text()
        p.locator('#hint').click()
        assert p.locator('.focus').count() == 2
        chrome.close()
        print('PASS - 75 boards, 15 live view switches, 15 solo pages, WebGL fallback')
