from playwright.sync_api import sync_playwright
import os
from pathlib import Path
URL='http://127.0.0.1:8765/'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
    for name,size in [('desktop',{'width':1440,'height':960}),('phone',{'width':390,'height':844})]:
        page=browser.new_page(viewport=size,device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e: (errors.append(str(e)), print('PAGEERROR',e,flush=True)))
        # deterministic snapshot: the original local build, not live network or writes
        page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(URL) else route.abort())
        page.goto(URL,wait_until='domcontentloaded',timeout=90000)
        page.locator('#psw-workspace').wait_for(timeout=90000)
        assert page.locator('#psw-workspace').evaluate('(e)=>e.scrollWidth <= e.clientWidth + 2')
        assert page.locator('.hm-dq').count()==2
        print('quality',page.locator('.hm-dq').all_text_contents(),flush=True)
        page.screenshot(path=f'qa/{name}_map.png')
        page.get_by_role('button',name='สถานี',exact=True).click()
        page.locator('#page-overview').wait_for()
        page.screenshot(path=f'qa/{name}_station_debug.png')
        print('navigation:',page.evaluate('({hash:location.hash,activeStation,activePage,home:document.body.classList.contains("home-on"),selected:document.querySelector("#psw-workspace [aria-current=page]")?.textContent})'),errors,flush=True)
        assert page.locator('#psw-workspace [aria-current="page"]').inner_text()=='สถานี'
        page.screenshot(path=f'qa/{name}_station.png')
        page.get_by_role('button',name='กราฟตรวจวัด',exact=True).click()
        page.locator('#psw-workspace select').nth(1).select_option('24')
        page.get_by_label('ความชื้นดิน',exact=True).check()
        assert page.evaluate("activePage==='readings' && visibleReadingsCats.has('soil')")
        page.screenshot(path=f'qa/{name}_readings.png')
        page.get_by_role('button',name='วิเคราะห์',exact=True).click()
        assert page.evaluate("activePage==='analysis'")
        assert page.get_by_role('button',name='Auto trend',exact=True).is_visible()
        page.screenshot(path=f'qa/{name}_analysis.png')
        page.get_by_role('button',name='ข้อมูล / รายงาน',exact=True).click()
        page.locator('#page-data').wait_for()
        assert page.locator('#page-data .gd-hrow').count()==1
        page.screenshot(path=f'qa/{name}_data.png')
        page.get_by_role('button',name='ภาพรวมพื้นที่',exact=True).click()
        page.locator('#home').wait_for()
        assert page.evaluate('document.body.classList.contains("home-on")')
        print(name,'PASS map / station / readings / date / filter / analysis / data / return, errors',errors)
        assert not errors,errors
        page.close()
    browser.close()
