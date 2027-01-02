from playwright.sync_api import sync_playwright
import os,json,base64,hashlib,csv,io,math
from pathlib import Path
URL='http://127.0.0.1:8765/'
TIFF_FIXTURES=json.loads((Path(__file__).parent/'geotiff_fixtures.json').read_text())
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
        assert page.evaluate("PSWDataQuality('st1').flag && PSWDataQuality('st2').flag")
        assert not page.locator('.hm-chip.ok').count()
        print('quality',page.locator('.hm-dq').all_text_contents(),flush=True)
        page.screenshot(path=f'qa/{name}_map.png')
        page.get_by_role('button',name='สถานี',exact=True).click()
        page.locator('#page-overview').wait_for()
        assert page.locator('.overview-wrap[data-section=st1].dq-hold').count()==1
        page.screenshot(path=f'qa/{name}_station_debug.png')
        print('navigation:',page.evaluate('({hash:location.hash,activeStation,activePage,home:document.body.classList.contains("home-on"),selected:document.querySelector("#psw-workspace [aria-current=page]")?.textContent})'),errors,flush=True)
        assert page.locator('#psw-workspace [aria-current="page"]').inner_text()=='สถานี'
        page.screenshot(path=f'qa/{name}_station.png')
        page.get_by_role('button',name='กราฟตรวจวัด',exact=True).click()
        page.locator('#psw-workspace select').nth(1).select_option('24')
        page.get_by_label('ความชื้นดิน',exact=True).check()
        assert page.evaluate("activePage==='readings' && visibleReadingsCats.has('soil')")
        page.screenshot(path=f'qa/{name}_readings.png')
        page.get_by_role('button',name='บันทึกซ่อมบำรุง',exact=True).click()
        dlg=page.locator('#maintenance-log')
        dlg.wait_for()
        page.locator('#ml-channel').select_option('tilt_1_x')
        page.locator('#ml-type').select_option('relocate')
        page.locator('#ml-eventTime').fill('2027-01-02T12:00')
        page.locator('#ml-before').fill('QA fixture A')
        page.locator('#ml-after').fill('QA fixture B')
        page.locator('#ml-oldInstallation').fill('fixture-1')
        page.locator('#ml-newInstallation').fill('fixture-2')
        page.locator('#ml-note').fill('QA ONLY – not field evidence')
        page.get_by_role('button',name='บันทึกเหตุการณ์',exact=True).click()
        assert dlg.locator('.ml-records details').count()==1
        assert page.evaluate("PSWMaintenance.markerRecords('st1',['tilt_1_x']).length===1 && PSWMaintenance.markerRecords('st2',['tilt_1_x']).length===0")
        page.screenshot(path=f'qa/{name}_maintenance.png')
        page.get_by_role('button',name='ปิด',exact=True).click()
        assert not dlg.is_visible()
        page.get_by_role('button',name='คืนค่า Filter',exact=True).click()
        assert page.evaluate("!visibleReadingsCats.has('soil')")
        # A generated fixture is deliberately not a Phangan survey. Actual imported
        # cells and sensor placement are exercised through the browser, not mocked screenshots.
        page.get_by_role('button',name='โมเดล 3D / DTM',exact=True).click()
        gw=page.locator('#ground-workspace');gw.wait_for()
        assert page.evaluate('PSWGroundPreview.inspect()===null')
        fixture='ncols 17\nnrows 13\nxllcenter 100\nyllcenter 200\ncellsize 1\nNODATA_value -9999\n'+'\n'.join(' '.join(str(round(15+0.45*y+0.25*x+0.01*x*y+0.8*(x>=8)+0.35*(y>=7),3)) for x in range(17)) for y in range(12,-1,-1))
        page.locator('#gw-file').set_input_files({'name':'QA_FIXTURE_not_field_survey.asc','mimeType':'text/plain','buffer':fixture.encode()})
        page.locator('#gw-crs').fill('LOCAL QA GRID')
        page.locator('#gw-datum').fill('QA datum only')
        page.locator('#gw-units').check()
        gw.get_by_role('button',name='เปิด DTM',exact=True).click()
        page.wait_for_function('PSWGroundPreview.inspect()?.grid.length===221')
        gw.get_by_role('button',name='Plan',exact=True).click()
        gw.get_by_text('2 · ตรวจ/แก้ผิวดิน',exact=True).click()
        page.locator('#gw-col').fill('4');page.locator('#gw-row').fill('3')
        page.locator('#gw-newz').fill('20');page.locator('#gw-reason').fill('QA edit only')
        gw.get_by_role('button',name='บันทึกการแก้ไข',exact=True).click()
        assert page.evaluate('PSWGroundPreview.inspect().grid[55]===20 && PSWGroundPreview.inspect().original[55]!==20')
        gw.get_by_role('button',name='Undo การแก้ไข',exact=True).click()
        assert page.evaluate('PSWGroundPreview.inspect().grid[55]===PSWGroundPreview.inspect().original[55]')
        gw.get_by_text('3 · วางเซ็นเซอร์',exact=True).click()
        page.locator('#gw-channel').select_option('tilt_1_x')
        page.locator('#gw-instrument').fill('QA-T1');page.locator('#gw-installation').fill('QA-I1')
        page.locator('#gw-x').fill('104');page.locator('#gw-y').fill('203');page.locator('#gw-depth').fill('0.30')
        gw.get_by_role('button',name='เพิ่มตำแหน่งเซ็นเซอร์',exact=True).click()
        assert page.evaluate('Math.abs(PSWGroundPreview.inspect().sensors[0].sensorZ-(PSWGroundPreview.inspect().grid[55]-.3))<1e-9')
        # Close form details before screenshots to expose the viewport.
        gw.get_by_text('2 · ตรวจ/แก้ผิวดิน',exact=True).click()
        gw.get_by_text('3 · วางเซ็นเซอร์',exact=True).click()
        gw.get_by_role('button',name='3D',exact=True).click()
        page.locator('#gw-canvas').scroll_into_view_if_needed()
        page.wait_for_function("document.querySelector('.gw-viewnote').textContent.includes('3D orthographic')")
        canvas=page.locator('#gw-canvas')
        before=canvas.evaluate('(c)=>c.toDataURL()')
        box=canvas.bounding_box()
        page.mouse.move(box['x']+box['width']/2, box['y']+box['height']/2);page.mouse.down()
        page.mouse.move(box['x']+box['width']/2+28, box['y']+box['height']/2-20,steps=4);page.mouse.up()
        page.wait_for_function("before=>document.getElementById('gw-canvas').toDataURL()!==before",arg=before)
        page.screenshot(path=f'qa/{name}_ground3d.png')
        gw.get_by_role('button',name='Section',exact=True).click()
        page.locator('#gw-canvas').scroll_into_view_if_needed()
        page.screenshot(path=f'qa/{name}_ground_section.png')
        gw.get_by_text('4 · ไฟล์โครงการ',exact=True).click()
        with page.expect_download() as d:
            gw.get_by_role('button',name='ส่งออกโครงการ JSON',exact=True).click()
        saved=d.value.path()
        page.locator('#gw-project').set_input_files(saved)
        page.once('dialog',lambda d:d.accept())
        gw.get_by_role('button',name='เปิดโครงการ',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('เปิดโครงการที่บันทึกแล้ว')")
        assert page.evaluate("PSWGroundPreview.inspect().sensors[0].installationId==='QA-I1'")
        # Two explicit versions, no overwrite. Verify original/derived stored separately.
        gw.get_by_role('button',name='บันทึกฉบับใหม่ในเครื่อง',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('บันทึกฉบับใหม่ในเครื่องแล้ว')")
        first=page.locator('#gw-versions').input_value()
        assert first
        # Apply a second terrain change after placement: sensor absolute Z remains fixed.
        gw.get_by_text('2 · ตรวจ/แก้ผิวดิน',exact=True).click()
        page.locator('#gw-col').fill('4');page.locator('#gw-row').fill('3')
        old_sensor_z=page.evaluate('PSWGroundPreview.inspect().sensors[0].sensorZ')
        page.locator('#gw-newz').fill('22');page.locator('#gw-reason').fill('QA edited revision only')
        gw.get_by_role('button',name='บันทึกการแก้ไข',exact=True).click()
        assert page.evaluate('PSWGroundPreview.inspect().grid[55]===22 && PSWGroundPreview.inspect().original[55]!==22')
        gw.get_by_text('2 · ตรวจ/แก้ผิวดิน',exact=True).click()
        gw.get_by_role('button',name='บันทึกฉบับใหม่ในเครื่อง',exact=True).click()
        page.wait_for_function("document.querySelector('#gw-versions').options.length===3")
        second=page.locator('#gw-versions').input_value()
        assert second and second!=first
        page.screenshot(path=f'qa/{name}_ground_storage.png')
        gw.get_by_role('button',name='ปิด',exact=True).click()
        page.reload(wait_until='domcontentloaded')
        page.locator('#psw-workspace').wait_for(timeout=90000)
        page.get_by_role('button',name='กราฟตรวจวัด',exact=True).click()
        page.get_by_role('button',name='โมเดล 3D / DTM',exact=True).click()
        gw=page.locator('#ground-workspace');gw.wait_for()
        assert page.evaluate('PSWGroundPreview.inspect()===null')
        gw.get_by_text('4 · ไฟล์โครงการ',exact=True).click()
        page.wait_for_function("document.querySelector('#gw-versions').options.length===3")
        page.locator('#gw-versions').select_option(second)
        gw.get_by_role('button',name='เปิดฉบับจากเครื่อง',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('ตรวจ SHA-256 ตรงกัน')")
        assert page.evaluate('PSWGroundPreview.inspect().grid[55]===22 && PSWGroundPreview.inspect().original[55]!==22')
        assert page.evaluate('PSWGroundPreview.inspect().sensors[0].sensorZ')==old_sensor_z
        page.locator('#gw-versions').select_option(first)
        page.once('dialog',lambda d:d.accept())
        gw.get_by_role('button',name='เปิดฉบับจากเครื่อง',exact=True).click()
        page.wait_for_function('PSWGroundPreview.inspect().edits.length===0')
        # Tampered ASC in exported JSON must be rejected before replacing active data.
        import json
        bad=json.loads(Path(saved).read_text());bad['sourceText']+=' '
        page.locator('#gw-project').set_input_files({'name':'tampered.json','mimeType':'application/json','buffer':json.dumps(bad).encode()})
        gw.get_by_role('button',name='เปิดโครงการ',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('SHA-256 ต้นฉบับไม่ตรง')")
        assert page.evaluate('PSWGroundPreview.inspect().edits.length===0')
        gw.get_by_role('button',name='ปิด',exact=True).click()
        page.locator('#psw-workspace select').nth(0).select_option('st2')
        page.get_by_role('button',name='โมเดล 3D / DTM',exact=True).click()
        assert page.evaluate('PSWGroundPreview.inspect()===null')
        gw.get_by_text('4 · ไฟล์โครงการ',exact=True).click()
        page.wait_for_function("document.querySelector('#gw-versions').options.length===1")
        gw.get_by_role('button',name='ปิด',exact=True).click()
        page.locator('#psw-workspace select').nth(0).select_option('st1')
        # Real GDAL-generated compressed GeoTIFF, never a simulated import.
        page.get_by_role('button',name='โมเดล 3D / DTM',exact=True).click()
        gw=page.locator('#ground-workspace');gw.wait_for()
        f=TIFF_FIXTURES['area'];raw=base64.b64decode(f['base64'])
        assert hashlib.sha256(raw).hexdigest()==f['sha256']
        page.locator('#gw-file').set_input_files({'name':f['name'],'mimeType':'image/tiff','buffer':raw})
        page.locator('#gw-crs').fill('EPSG:32648');page.locator('#gw-datum').fill('QA datum only')
        page.locator('#gw-units').check()
        gw.get_by_role('button',name='เปิด DTM',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('ยืนยันว่าไฟล์เป็นผิวดิน')")
        page.locator('#gw-ground-confirmed').check()
        gw.get_by_role('button',name='เปิด DTM',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('ไม่ตรงกับ CRS')")
        assert page.evaluate("PSWGroundPreview.inspect().sourceKind==='asc'")
        page.locator('#gw-crs').fill('EPSG:32647')
        page.once('dialog',lambda d:d.accept())
        gw.get_by_role('button',name='เปิด DTM',exact=True).click()
        page.wait_for_function("PSWGroundPreview.inspect()?.sourceKind==='geotiff'")
        state=page.evaluate("()=>{const a=PSWGroundPreview.inspect();return {x0:a.x0,y0:a.y0,cell:a.cell,hash:a.sourceHash,original:Array.from(a.original,v=>Number.isNaN(v)?null:v),meta:a.metadata.geoMetadata}}")
        assert state['original']==f['expected'] and state['hash']==f['sha256'] and state['x0']==f['x0'] and state['y0']==f['y0'] and state['cell']==f['cell']
        assert state['meta']['rasterType']==1
        gw.get_by_text('2 · ตรวจ/แก้ผิวดิน',exact=True).click()
        page.locator('#gw-col').fill('2');page.locator('#gw-row').fill('10');page.locator('#gw-newz').fill('25');page.locator('#gw-reason').fill('QA nodata refusal')
        gw.get_by_role('button',name='บันทึกการแก้ไข',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('NoData interpolation')")
        assert page.evaluate('PSWGroundPreview.inspect().edits.length===0')
        page.locator('#gw-col').fill('4');page.locator('#gw-row').fill('3');page.locator('#gw-newz').fill(str(f['expected'][55]+.75));page.locator('#gw-reason').fill('QA TIFF edit only')
        gw.get_by_role('button',name='บันทึกการแก้ไข',exact=True).click()
        assert page.evaluate('PSWGroundPreview.inspect().grid[55]-PSWGroundPreview.inspect().original[55]')==.75
        gw.get_by_text('2 · ตรวจ/แก้ผิวดิน',exact=True).click()
        gw.get_by_text('3 · วางเซ็นเซอร์',exact=True).click()
        page.locator('#gw-channel').select_option('tilt_1_x');page.locator('#gw-instrument').fill('QA-TIFF-T1');page.locator('#gw-installation').fill('QA-TIFF-I1')
        page.locator('#gw-x').fill(str(f['x0']+4*f['cell']));page.locator('#gw-y').fill(str(f['y0']+3*f['cell']));page.locator('#gw-depth').fill('.30')
        gw.get_by_role('button',name='เพิ่มตำแหน่งเซ็นเซอร์',exact=True).click()
        assert abs(page.evaluate('PSWGroundPreview.inspect().sensors[0].sensorZ')-(f['expected'][55]+.75-.30))<1e-9
        gw.get_by_text('3 · วางเซ็นเซอร์',exact=True).click()
        gw.get_by_role('button',name='3D',exact=True).click()
        page.locator('#gw-canvas').scroll_into_view_if_needed()
        page.wait_for_function("document.querySelector('.gw-info').textContent.includes('GeoTIFF DTM raster')")
        page.screenshot(path=f'qa/{name}_geotiff_3d.png')
        gw.get_by_role('button',name='Section',exact=True).click()
        page.locator('#gw-canvas').scroll_into_view_if_needed();page.screenshot(path=f'qa/{name}_geotiff_section.png')
        # CP6 file panel may retain previously expanded state.
        if not gw.locator('#gw-versions').is_visible():gw.get_by_text('4 · ไฟล์โครงการ',exact=True).click()
        with page.expect_download() as tifd:
            gw.get_by_role('button',name='ส่งออกโครงการ JSON',exact=True).click()
        tifjson=json.loads(Path(tifd.value.path()).read_text())
        assert tifjson['schema']==2 and tifjson['sourceHash']==f['sha256'] and base64.b64decode(tifjson['sourceBase64'])==raw
        assert tifjson['metadata']['geoMetadata']['epsg']==32647
        gw.get_by_role('button',name='บันทึกฉบับใหม่ในเครื่อง',exact=True).click()
        page.wait_for_function("document.querySelector('#gw-versions').options.length===4")
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('บันทึกฉบับใหม่ในเครื่องแล้ว')")
        version=page.locator('#gw-versions').input_value();assert version
        gw.get_by_role('button',name='ปิด',exact=True).click()
        page.reload(wait_until='domcontentloaded');page.locator('#psw-workspace').wait_for(timeout=90000)
        page.get_by_role('button',name='กราฟตรวจวัด',exact=True).click()
        page.get_by_role('button',name='โมเดล 3D / DTM',exact=True).click()
        gw=page.locator('#ground-workspace');gw.wait_for()
        assert page.evaluate('PSWGroundPreview.inspect()===null')
        gw.get_by_text('4 · ไฟล์โครงการ',exact=True).click()
        page.wait_for_function("document.querySelector('#gw-versions').options.length===4")
        page.locator('#gw-versions').select_option(version)
        gw.get_by_role('button',name='เปิดฉบับจากเครื่อง',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('ตรวจ SHA-256 ตรงกัน')")
        state=page.evaluate("()=>{const a=PSWGroundPreview.inspect();return {hash:a.sourceHash,original:Array.from(a.original,v=>Number.isNaN(v)?null:v),delta:a.grid[55]-a.original[55],sensor:a.sensors[0].installationId}}")
        assert state=={'hash':f['sha256'],'original':f['expected'],'delta':.75,'sensor':'QA-TIFF-I1'}
        # Corrupt one byte in original TIFF, leaving hash unchanged. Reject before replace.
        bad=bytearray(raw);bad[-1]^=1;tifjson['sourceBase64']=base64.b64encode(bad).decode()
        page.locator('#gw-project').set_input_files({'name':'tampered_tiff.json','mimeType':'application/json','buffer':json.dumps(tifjson).encode()})
        gw.get_by_role('button',name='เปิดโครงการ',exact=True).click()
        page.wait_for_function("document.querySelector('.gw-message').textContent.includes('SHA-256 ต้นฉบับไม่ตรง')")
        assert page.evaluate('PSWGroundPreview.inspect().edits.length===1')
        gw.get_by_role('button',name='ปิด',exact=True).click()
        page.locator('#psw-workspace select').nth(0).select_option('st2')
        page.get_by_role('button',name='โมเดล 3D / DTM',exact=True).click()
        gw=page.locator('#ground-workspace')
        assert page.evaluate('PSWGroundPreview.inspect()===null')
        fpoint=TIFF_FIXTURES['point']
        page.locator('#gw-file').set_input_files({'name':fpoint['name'],'mimeType':'image/tiff','buffer':base64.b64decode(fpoint['base64'])})
        page.locator('#gw-crs').fill('EPSG:32647');page.locator('#gw-datum').fill('QA datum only');page.locator('#gw-units').check();page.locator('#gw-ground-confirmed').check()
        gw.get_by_role('button',name='เปิด DTM',exact=True).click()
        page.wait_for_function("PSWGroundPreview.inspect()?.sourceKind==='geotiff'")
        state=page.evaluate("()=>{const a=PSWGroundPreview.inspect();return {x0:a.x0,y0:a.y0,cell:a.cell,hash:a.sourceHash,original:Array.from(a.original,v=>Number.isNaN(v)?null:v),meta:a.metadata.geoMetadata}}")
        assert state['x0']==fpoint['x0'] and state['y0']==fpoint['y0'] and state['original']==fpoint['expected'] and state['hash']==fpoint['sha256'] and state['meta']['rasterType']==2
        gw.get_by_role('button',name='ปิด',exact=True).click()
        page.locator('#psw-workspace select').nth(0).select_option('st1')
        page.get_by_role('button',name='วิเคราะห์',exact=True).click()
        assert page.evaluate("activePage==='analysis'")
        assert page.get_by_role('button',name='Auto trend',exact=True).is_visible()
        assert not page.locator('#psw-workspace select').nth(1).is_visible()
        assert page.locator('.ws-envelope-advanced').count()>0
        assert page.locator('.ws-range-hint').is_visible()
        page.screenshot(path=f'qa/{name}_analysis.png')
        page.get_by_role('button',name='ข้อมูล / รายงาน',exact=True).click()
        page.locator('#page-data').wait_for()
        page.locator('#psw-workspace select').nth(0).select_option('st2')
        assert page.evaluate("activeStation==='st2'")
        assert page.locator('#page-data .gd-hrow').count()==1
        # Exact date ranges and channel filters operate on real stored station arrays.
        page.locator('#psw-workspace select').nth(0).select_option('st1')
        raw=page.evaluate("""()=>{const s=STATIONS.find(s=>s.id==='st1'),n=s.n;
          const start=Date.parse('2026-10-29T00:00:00+07:00')/1000,end=start+86400;const dt=t=>new Date((t+25200)*1000).toISOString().slice(0,16);
          const data=[];for(let i=0;i<n;i++)if(s.xs[i]>=start&&s.xs[i]<end+60)data.push([s.xs[i],Number.isFinite(s.CH.tilt_1_x[i])?s.CH.tilt_1_x[i]:null,s.FAULT?.tilt_1_x?.[i]||0]);
          return {start:dt(start),end:dt(end),data};}""")
        assert raw['data']
        buckets={}
        for t,v,f in raw['data']:
            b=int(t//3600*3600);d=buckets.setdefault(b,[[],0]);d[1]|=f
            if v is not None:d[0].append(v)
        bmin,bmax=min(buckets),max(buckets)
        vals={k:(sum(buckets[k][0])/len(buckets[k][0]) if k in buckets and buckets[k][0] else None,buckets.get(k,[[],0])[1]) for k in range(bmin,bmax+1,3600)}
        # Deliberately filter a varying historical channel; exclude some valid rows.
        valid=[v for v,f in vals.values() if v is not None and not f]
        assert len(valid)>1 and max(valid)>min(valid),valid
        low=(min(valid)+max(valid))/2
        page.locator('#gd-period').select_option('custom')
        page.locator('#gd-from').fill(raw['start']);page.locator('#gd-to').fill(raw['end'])
        page.locator('#gd-resolution').select_option('3600')
        page.get_by_role('button',name='ใช้ช่วงเวลา',exact=True).click()
        page.get_by_role('button',name='เลือกคอลัมน์',exact=False).click()
        page.locator('#gd-search').fill('tilt_1_x')
        assert page.locator('#gd-col-tilt_1_x').count()==1
        page.locator('#gd-col-tilt_1_x').check()
        page.locator('.gd-cols').get_by_role('button',name='ปิด',exact=True).click()
        page.locator('.gd-filter-panel summary').click()
        page.locator('#gd-channel').select_option('tilt_1_x')
        page.locator('#gd-min').fill(str(low))
        page.locator('#gd-quality').select_option('present')
        page.get_by_role('button',name='ใช้ตัวกรอง',exact=True).click()
        page.locator('#gd-sort').select_option('tilt_1_x')
        page.locator('#gd-dir').select_option('1')
        expected=[(k,v,f) for k,(v,f) in vals.items() if v is not None and not f and v>=low]
        expected.sort(key=lambda x:(x[1],-x[0]))
        assert 0<len(expected)<len(valid), (expected,valid)
        with page.expect_download() as d:
            page.get_by_role('button',name='CSV ตามตัวกรอง',exact=True).click()
        with open(d.value.path(),encoding='utf-8-sig') as f:
            actual=list(csv.DictReader(f))
        from datetime import datetime,timezone,timedelta
        stamp=lambda t:datetime.fromtimestamp(t,timezone(timedelta(hours=7))).strftime('%Y-%m-%d %H:%M')
        assert len(actual)==len(expected),(len(actual),len(expected))
        for row,(t,v,f) in zip(actual,expected):
            assert row['time_ict']==stamp(t) and abs(float(row['tilt_1_x'])-v)<0.000006 and row['tilt_1_x__fault']=='0',(row,t,v)
        print(name,'filtered CSV rows and independent averages',len(actual),flush=True)
        page.screenshot(path=f'qa/{name}_data_filtered.png')
        page.locator('.gd-scroll').scroll_into_view_if_needed()
        page.screenshot(path=f'qa/{name}_data_rows.png')
        # Invalid bounds do not alter the applied filter; empty dates return no rows.
        page.locator('#gd-max').fill(str(low-1))
        page.get_by_role('button',name='ใช้ตัวกรอง',exact=True).click()
        assert 'ไม่ถูกต้อง' in page.locator('.gd-error').inner_text()
        page.locator('#psw-workspace select').nth(0).select_option('st2')
        assert page.locator('#gd-period').input_value()=='7' and page.locator('.gd-chips button').count()==0
        page.locator('#psw-workspace select').nth(0).select_option('st1')
        assert page.locator('#gd-sort').input_value()=='tilt_1_x' and page.locator('.gd-chips button').count()==1
        page.get_by_role('button',name='สถานี',exact=True).click()
        page.get_by_role('button',name='ข้อมูล / รายงาน',exact=True).click()
        assert page.locator('#gd-sort').input_value()=='tilt_1_x'
        page.reload(wait_until='domcontentloaded')
        page.locator('#psw-workspace').wait_for(timeout=90000)
        page.get_by_role('button',name='ข้อมูล / รายงาน',exact=True).click()
        assert page.locator('#gd-from').input_value()==raw['start'] and page.locator('.gd-chips button').count()==1
        # All-memory minute view is rejected rather than silently truncated.
        page.locator('#gd-period').select_option('0');page.locator('#gd-resolution').select_option('60')
        page.get_by_role('button',name='ใช้ช่วงเวลา',exact=True).click()
        assert 'เกินกำหนด' in page.locator('.gd-status').inner_text()
        page.locator('#gd-period').select_option('custom');page.locator('#gd-from').fill('2030-01-01T00:00');page.locator('#gd-to').fill('2030-01-01T01:00')
        page.get_by_role('button',name='ใช้ช่วงเวลา',exact=True).click()
        assert 'ไม่มีข้อมูลในช่วง' in page.locator('.gd-status').inner_text()
        page.locator('#gd-from').fill('2030-01-02T00:00')
        page.get_by_role('button',name='ใช้ช่วงเวลา',exact=True).click()
        assert 'ช่วงเวลาไม่ถูกต้อง' in page.locator('.gd-status').inner_text()
        # Raw source not mutated by selection, filtering or navigation.
        raw_after=page.evaluate("""()=>{const s=STATIONS.find(s=>s.id==='st1'),n=s.n;const start=Date.parse('2026-10-29T00:00:00+07:00')/1000,end=start+86400,data=[];for(let i=0;i<n;i++)if(s.xs[i]>=start&&s.xs[i]<end+60)data.push([s.xs[i],Number.isFinite(s.CH.tilt_1_x[i])?s.CH.tilt_1_x[i]:null,s.FAULT?.tilt_1_x?.[i]||0]);return data;}""")
        assert raw_after==raw['data']
        page.locator('#gd-period').select_option('7');page.locator('#gd-resolution').select_option('3600')
        page.get_by_role('button',name='ใช้ช่วงเวลา',exact=True).click()
        page.get_by_role('button',name='ล้างตัวกรองทั้งหมด',exact=True).click()
        page.screenshot(path=f'qa/{name}_data.png')
        page.get_by_role('button',name='ภาพรวมพื้นที่',exact=True).click()
        page.locator('#home').wait_for()
        assert page.evaluate('document.body.classList.contains("home-on")')
        print(name,'PASS map / station / readings / date / filter / maintenance / 3D DTM import / edit / placement / export-import / local-save / reload / SHA-256 rejection / station isolation / GeoTIFF Area+Point / GDAL cell check / TIFF binary roundtrip / raw hash rejection / analysis / data / station switch / return, errors',errors)
        assert not errors,errors
        page.close()
    browser.close()
