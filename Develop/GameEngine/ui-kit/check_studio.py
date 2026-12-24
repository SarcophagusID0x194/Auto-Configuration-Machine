"""Offline end-to-end checks. Run build.mjs --all before this file."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[3]
errors = []
with sync_playwright() as w, TemporaryDirectory() as td:
    b = w.chromium.launch(channel='chrome')
    p = b.new_page(viewport={'width': 1360, 'height': 816})
    p.set_default_timeout(5500)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto((root / 'ui-studio.html').as_uri())
    fr = p.frame_locator('#preview')
    def click(q): p.locator(q).click()
    def ready(q): fr.locator(q).first.wait_for()
    def download(selector, name):
        with p.expect_download() as d:
            click(selector)
        path = Path(td) / name
        d.value.save_as(path)
        return path
    def screen(q):
        click('[data-page="' + q + '"]')
        ready('[data-form="' + q + '"]')
    ready('.play')
    assert p.locator('#game option').count() == 15
    assert p.locator('[data-page]').count() == 12
    original = p.frame_locator('#templateFrame')
    click('#templates')
    original.locator('#tplScreens .tpl-card').nth(1).click()
    assert original.locator('#tplScreens .tpl-card').count() == 9
    original.locator('#tTree').get_by_text('U_Forge', exact=False).first.wait_for()
    click('#backStudio')
    click('.originals [data-editor=comps]')
    original.locator('#tplCompList .tpl-card.on').first.wait_for()
    assert original.locator('#tplCompList .tpl-card').count() == 49
    click('#backStudio')
    click('#reference')
    assert p.locator('#results details').count() == 68
    click('#dismiss')
    click('[data-tab=parts]')
    assert p.locator('[data-component]').count() == 21
    click('[data-component=wallet]')
    click('#inspector [data-original]')
    original.locator('#tplCompList .tpl-card.on[data-tag="money-stone"]').wait_for()
    click('#backStudio')
    click('[data-component=level]')
    ready('.level.highlight')
    p.locator('#variant').select_option('accent')
    ready('.level[data-variant=accent]')
    skin = download('#saveSkin', 'ink.skin.json')
    click('[data-tab=screens]')
    fr.locator('.level.highlight').first.wait_for(state='detached')
    p.locator('#game').select_option('match')
    click('[data-preset=lite]')
    click('[data-skin=grove]')
    ready('html[data-skin=grove] .play')
    p.locator('#skinFile').set_input_files(skin)
    ready('html[data-skin=ink] .play')
    assert p.locator('#game').input_value() == 'match'
    assert fr.locator('.dock button').count() == 1
    screen('U_Level')
    ready('.level[data-variant=accent]')
    p.locator('#game').select_option('arrows')
    ready('.play')
    click('[data-preset=full]')
    ready('.dock [data-act=U_Shop]')
    for key in ('ink','grove','blue'):
        click('[data-skin='+key+']')
        ready('html[data-skin='+key+'] .play')
        for item in ['U_Level','U_Task','U_Settings','U_StageReward','U_StageFail','U_Shop','U_Aspect','U_Main']:
            screen(item)
            assert fr.locator('main').evaluate('m=>m.scrollWidth<=m.clientWidth+1 && m.scrollHeight<=m.clientHeight+2'),(item,key)
        print('screens', key, flush=True)
    p.locator('[data-key=title]').fill('星光试炼')
    p.locator('[data-key=title]').blur()
    ready('.play')
    p.locator('#art').set_input_files(root / 'Develop/GameEngine/ui-kit/assets/dharma-sword.png')
    ready('.portrait')
    recipe = download('#save', 'demo.json')
    click('#reset')
    p.locator('#importRecipe').set_input_files(recipe)
    fr.get_by_text('星光试炼',exact=True).wait_for()
    ready('.portrait')
    demo = download('#export', 'demo.html')
    for name in p.locator('#game option').evaluate_all('(a)=>a.map(n=>n.value)'):
        p.locator('#game').select_option(name)
        ready('.play')
        screen('U_Stage')
        game = fr.frame_locator('.field iframe')
        game.locator('#board.' + name).wait_for()
        assert game.locator('#board').is_visible()
        fr.locator('[data-act=U_Pause]').click()
        ready('.resume')
        fr.locator('.resume').click()
        fr.locator('[data-act=U_Hint]').click()
        fr.locator('.overlay .back').click()
        ready('.play')
        print('game',name,flush=True)
    testgame = Path(td) / 'test.html'
    testgame.write_text("""<button onclick="parent.postMessage({type:'acm:result',win:true,moves:7},'*')">Win</button>""")
    p.locator('#importGame').set_input_files(testgame)
    ready('.title')
    fr.get_by_text('✦　自定义玩法　✦').wait_for()
    added = download('#export', 'custom.html')
    p.goto(added.as_uri())
    p.locator('.play').click()
    p.frame_locator('.field iframe').locator('button').click()
    p.get_by_text('挑战成功').wait_for()
    assert '7 次操作' in p.locator('article').inner_text()
    click('.back')
    click('[data-act=U_Task]')
    click('.task button')
    click('.back')
    click('[data-act=U_Shop]')
    click('[data-act="buy:1"]')
    assert '355' in p.locator('.wallet').inner_text()
    click('.back')
    click('[data-act=U_Aspect]')
    assert p.locator('.owned').count() == 1
    p.goto(demo.as_uri())
    assert p.title() == '星光试炼'
    click('.play')
    game = p.frame_locator('.field iframe')
    for _ in range(25):
        if p.locator('.reward').count(): break
        game.locator('#hint').click()
        game.locator('.lit path').click()
        p.wait_for_timeout(455)
    p.locator('.reward').wait_for()
    click('.next')
    game.get_by_text('第 2 / 5 关',exact=False).wait_for()
    assert not errors, errors
    print('PASS recipe, exports, result, economy, advancement')
    b.close()
