/* Local-only 3D survey workspace. Render actual imported grid in metre units.
   No terrain is synthesized or loaded automatically, no monitoring-data writes. */
(function(root){
  'use strict';
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const num=v=>Number(v);
  const fmt=v=>Number.isFinite(v)?v.toFixed(3):'NoData';
  const fmt1=v=>Number.isFinite(v)?v.toFixed(1):'—';
  const finiteInput=(v,label)=>{if(String(v).trim()===''||!Number.isFinite(num(v)))throw Error('ระบุ '+label+' เป็นตัวเลข');return num(v);};
  function mount(getStation,getChannels){
    const T=root.PSWTerrain,G=root.PSWGeoTIFF,projects=new Map();
    const dialog=el('dialog',null,'gw-dialog');dialog.id='ground-workspace';
    const heading=el('header',null,'gw-head'),title=el('h2','Ground model / DTM'),status=el('span','', 'gw-status');
    const button=(label,fn,cls='')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;};
    const close=button('ปิด',()=>dialog.close());heading.append(title,status,close);
    const note=el('p','ข้อมูลไม่ถูกอัปโหลด • กดบันทึกในเครื่องเพื่อเก็บข้ามการเปิดหน้า • ส่งออก JSON เพื่อสำรองหรือย้ายเครื่อง','gw-note');
    const grid=el('div',null,'gw-layout'),main=el('section',null,'gw-main'),panel=el('aside',null,'gw-properties');
    const bar=el('nav',null,'gw-toolbar'),views={};let mode='orbit',panMode=false;
    for(const [key,label] of [['orbit','3D'],['plan','Plan'],['section','Section']]){
      views[key]=button(label,()=>{mode=key;fit();render();});bar.append(views[key]);
    }
    bar.append(button('＋',()=>{zoom=Math.min(10,zoom*1.25);render();}),button('−',()=>{zoom=Math.max(.2,zoom/1.25);render();}),button('พอดีจอ',()=>{fit();render();}));
    const panBtn=button('Pan',()=>{panMode=!panMode;panBtn.setAttribute('aria-pressed',String(panMode));});bar.append(panBtn);
    const canvas=el('canvas');canvas.id='gw-canvas';canvas.setAttribute('aria-label','Imported terrain view');
    const viewNote=el('div','ยังไม่มี DTM ที่นำเข้า', 'gw-viewnote');
    const info=el('div','', 'gw-info'),message=el('output','', 'gw-message');message.setAttribute('role','status');
    const legend=el('div',null,'gw-legend');legend.hidden=true;main.append(bar,canvas,legend,viewNote,info,message);grid.append(main,panel);dialog.append(heading,note,grid);document.body.append(dialog);
    function group(label,open=true){const d=el('details',null,'gw-group');d.open=open;d.append(el('summary',label));const inner=el('div',null,'gw-fields');d.append(inner);panel.append(d);return inner;}
    const gImport=group('1 · นำเข้า DTM'),gEdit=group('2 · ตรวจ/แก้ผิวดิน',false),gSensor=group('3 · วางเซ็นเซอร์',false),gSave=group('4 · ไฟล์โครงการ',false);
    function field(parent,id,label,type='text'){const l=el('label',label),i=el('input');i.id='gw-'+id;i.type=type;if(type==='number')i.step='any';l.htmlFor=i.id;l.append(i);parent.append(l);return i;}
    const file=field(gImport,'file','ไฟล์ DTM (.asc, .tif, .tiff)','file');file.accept='.asc,.txt,.grd,.tif,.tiff';
    const crs=field(gImport,'crs','ระบบพิกัดฉาก (EPSG / Local grid)');crs.placeholder='เช่น EPSG:32647';
    const datum=field(gImport,'datum','อ้างอิงระดับ (Vertical datum)');datum.placeholder='เช่น รทก. หรือหมุด BM';
    const unitLabel=el('label','ยืนยันพิกัดราบและระดับเป็นเมตร','gw-units-label');const units=el('input');units.type='checkbox';units.id='gw-units';unitLabel.prepend(units);gImport.append(unitLabel);
    const groundLabel=el('label','GeoTIFF: ยืนยันผิวดิน DTM ที่กรองสิ่งปกคลุมแล้ว (ไม่ใช่ DSM)','gw-units-label');
    const groundConfirmed=el('input');groundConfirmed.type='checkbox';groundConfirmed.id='gw-ground-confirmed';groundLabel.prepend(groundConfirmed);groundLabel.hidden=true;gImport.append(groundLabel);
    const fileHint=el('p','GeoTIFF: 1 band, projected EPSG, square pixel, ≤24 MB; ASC ≤64 MB','gw-storage-note');gImport.append(fileHint);
    file.onchange=()=>{groundConfirmed.checked=false;groundLabel.hidden=!/\.tiff?$/i.test(file.files[0]?.name||'');};

    const load=button('เปิด DTM',async()=>{
      load.disabled=true;const key=station;
      try{
        const selected=file.files[0];if(!selected)throw Error('เลือกไฟล์ DTM ก่อน');
        const c=crs.value.trim(),d=datum.value.trim();
        if(!c||!d||c.toUpperCase()==='UNSPECIFIED'||d.toUpperCase()==='UNSPECIFIED'||!units.checked)throw Error('ยืนยัน CRS, datum และหน่วยเมตรก่อน');
        if(/EPSG\s*:\s*(4326|4258|4269|4979)$/i.test(c))throw Error('ต้องแปลงพิกัดภูมิศาสตร์เป็นพิกัดฉากก่อน');
        const tiff=/\.tiff?$/i.test(selected.name);
        if(selected.size>(tiff?G.MAX_TIFF_BYTES:64*1024*1024))throw Error(tiff?'GeoTIFF เกิน 24 MB':'ASC เกิน 64 MB');
        if(tiff&&!groundConfirmed.checked)throw Error('ยืนยันว่าไฟล์เป็นผิวดิน DTM (ไม่ใช่ DSM)');
        const metadata={crs:tiff?c.toUpperCase().replace(/\s/g,''):c,verticalDatum:d,horizontalUnit:'m',verticalUnit:'m',name:selected.name,groundConfirmed:tiff?true:undefined};
        let source,original;
        say('กำลังอ่านไฟล์ในเครื่อง…');
        if(tiff){const raw=new Uint8Array(await selected.arrayBuffer());original=await G.read(raw,metadata);source={kind:'geotiff',base64:G.toBase64(raw),hash:await sha(raw)};metadata.crs=original.crs;metadata.geoMetadata=original.geoMetadata;}
        else{const sourceText=await selected.text();original=T.parseAsc(sourceText,metadata);source={kind:'asc',text:sourceText,hash:await sha(sourceText)};}
        if(station!==key)return;
        if(current()&&!root.confirm('แทนที่โครงการของสถานีนี้ในหน่วยความจำหรือไม่? ส่งออกก่อนหากยังไม่ได้เก็บ'))return;
        setProject(source,original,metadata,[],[]);
        say(tiff?'นำเข้า GeoTIFF แล้ว — เก็บไบต์ต้นฉบับ SHA-256 '+source.hash.slice(0,12):'นำเข้าแล้ว — ค่าระดับต้นฉบับคงเดิม');
      }catch(e){say(e.message,true);}finally{load.disabled=false;}
    });gImport.append(load);
    const col=field(gEdit,'col','คอลัมน์จากตะวันตก (0 เริ่มต้น)','number'),row=field(gEdit,'row','แถวจากใต้ (0 เริ่มต้น)','number');
    col.step=row.step='1';col.min=row.min='0';
    const currentZ=el('output','เลือกเซลล์ใน Plan หรือกรอกแถว/คอลัมน์');gEdit.append(currentZ);
    const newZ=field(gEdit,'newz','ระดับที่แก้ไข (m)','number'),reason=field(gEdit,'reason','เหตุผลการแก้ไข');
    const edit=button('บันทึกการแก้ไข',()=>{
      try{const p=need(),e={col:finiteInput(col.value,'column'),row:finiteInput(row.value,'row'),value:finiteInput(newZ.value,'ระดับ'),reason:reason.value.trim()};
        const next=[...p.edits,e],derived=T.derive(p.original,next);p.edits=next;p.grid=derived;p.renderMesh=null;reason.value='';refreshCell();render();say('สร้าง DTM ฉบับแก้ไข; ไม่เขียนทับต้นฉบับ');
      }catch(e){say(e.message,true);}
    });
    const undo=button('Undo การแก้ไข',()=>{try{const p=need();if(!p.edits.length)return say('ไม่มีการแก้ไขให้ย้อนกลับ');p.edits.pop();p.grid=T.derive(p.original,p.edits);p.renderMesh=null;refreshCell();render();say('ย้อนการแก้ไขครั้งล่าสุด');}catch(e){say(e.message,true);}});
    col.oninput=row.oninput=()=>{refreshCell();if(mode==='section')render();};gEdit.append(edit,undo);
    const senLabel=el('label','ช่องเซ็นเซอร์'),channel=el('select');channel.id='gw-channel';senLabel.htmlFor=channel.id;senLabel.append(channel);gSensor.append(senLabel);
    const instrument=field(gSensor,'instrument','รหัสอุปกรณ์จริง'),installation=field(gSensor,'installation','รหัสการติดตั้ง');
    const xIn=field(gSensor,'x','พิกัด X (m)','number'),yIn=field(gSensor,'y','พิกัด Y (m)','number');
    const depth=field(gSensor,'depth','ความลึกใต้ผิว (m), หากไม่ได้วัด Z','number'),height=field(gSensor,'z','หรือระดับ Z ที่สำรวจจริง (m)','number');
    const place=button('เพิ่มตำแหน่งเซ็นเซอร์',()=>{
      try{const p=need(),k=installation.value.trim();if(p.sensors.some(s=>s.installationId===k))throw Error('รหัสการติดตั้งนี้มีอยู่แล้ว — ใช้รหัสใหม่หากย้าย');
        if(depth.value!==''&&height.value!=='')throw Error('เลือกความลึกหรือระดับที่สำรวจเพียงอย่างเดียว');
        const record=T.placement(p.grid,{station:station,channel:channel.value,instrumentId:instrument.value.trim(),installationId:k,crs:p.grid.crs,verticalDatum:p.grid.verticalDatum,x:finiteInput(xIn.value,'X'),y:finiteInput(yIn.value,'Y'),depthBelowGround:depth.value,measuredZ:height.value});
        record.terrainRevision=p.edits.length;record.createdAt=new Date().toISOString();p.sensors.push(record);render();renderSensorList();say('วางเซ็นเซอร์แล้ว: Z '+fmt(record.sensorZ)+' m');
      }catch(e){say(e.message,true);}
    });gSensor.append(place);const senList=el('div',null,'gw-sensors');gSensor.append(senList);
    // Explicit action only: never auto-save/upload a field model. Versions are
    // appended atomically; the hash covers exact original ASC bytes-as-text.
    let dbPromise;
    function database(){
      if(dbPromise)return dbPromise;
      dbPromise=new Promise((resolve,reject)=>{
        if(!root.indexedDB){reject(Error('เบราว์เซอร์นี้ไม่รองรับการบันทึกในเครื่อง'));return;}
        const req=root.indexedDB.open('ggs-ground-projects',1);
        req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('versions')){const store=db.createObjectStore('versions',{keyPath:'id'});store.createIndex('station','station');}if(!db.objectStoreNames.contains('metadata')){const store=db.createObjectStore('metadata',{keyPath:'id'});store.createIndex('station','station');}};
        req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbPromise=null;};resolve(req.result);};
        req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('ปิดแท็บรุ่นเดิมก่อนเปิดที่เก็บโครงการ'));
      }).catch(e=>{dbPromise=null;throw e;});return dbPromise;
    }
    async function tx(mode,action){
      const db=await database();return new Promise((resolve,reject)=>{
        const t=db.transaction(['versions','metadata'],mode);let req;
        try{req=action(t.objectStore('versions'),t.objectStore('metadata'));}catch(e){t.abort();reject(e);return;}
        t.oncomplete=()=>resolve(req.result);t.onerror=()=>reject(t.error||req.error);t.onabort=()=>reject(t.error||Error('การบันทึกถูกยกเลิก'));
      });
    }
    async function sha(data){
      if(!root.crypto?.subtle)throw Error('ต้องเปิดผ่าน HTTPS หรือ localhost เพื่อยืนยัน SHA-256');
      const buffer=await root.crypto.subtle.digest('SHA-256',typeof data==='string'?new TextEncoder().encode(data):data);
      return Array.from(new Uint8Array(buffer),v=>v.toString(16).padStart(2,'0')).join('');
    }
    function snapshot(p,key){
      const common={station:key,metadata:structuredClone(p.metadata),edits:structuredClone(p.edits),sensors:structuredClone(p.sensors),sourceHash:p.source.hash};
      return p.source.kind==='geotiff'?{schema:2,...common,sourceKind:'geotiff',sourceBase64:p.source.base64}:{schema:1,...common,sourceText:p.source.text};
    }
    async function validated(o,key){
      if(!o||![1,2].includes(o.schema)||o.station!==key||!Array.isArray(o.edits)||!Array.isArray(o.sensors)||!o.metadata)throw Error('ไฟล์ไม่ตรงสถานีหรือรูปแบบโครงการ');
      let source,original;
      if(o.schema===2){
        if(o.sourceKind!=='geotiff'||typeof o.sourceHash!=='string'||!o.sourceHash)throw Error('GeoTIFF project ต้องมีชนิดไฟล์และ SHA-256');
        const raw=G.fromBase64(o.sourceBase64),hash=await sha(raw);
        if(o.sourceHash!==hash)throw Error('SHA-256 ต้นฉบับไม่ตรง — ไม่เปิดไฟล์ที่แก้ไขหรือเสียหาย');
        original=await G.read(raw,o.metadata);
        source={kind:'geotiff',base64:o.sourceBase64,hash};o.metadata.crs=original.crs;o.metadata.geoMetadata=original.geoMetadata;
      }else{
        if(typeof o.sourceText!=='string'||o.sourceText.length>64*1024*1024)throw Error('ASC ไม่ถูกต้องหรือเกินขนาด');
        const hash=await sha(o.sourceText);
        if(o.sourceHash&&(typeof o.sourceHash!=='string'||o.sourceHash!==hash))throw Error('SHA-256 ต้นฉบับไม่ตรง — ไม่เปิดไฟล์ที่แก้ไขหรือเสียหาย');
        original=T.parseAsc(o.sourceText,o.metadata);source={kind:'asc',text:o.sourceText,hash};
      }
      return {source,original,metadata:o.metadata,edits:o.edits,sensors:o.sensors,hashVerified:!!o.sourceHash};
    }
    const storageNote=el('p','บันทึกเป็นฉบับใหม่ทุกครั้งในเบราว์เซอร์นี้เท่านั้น ไม่ซิงก์ข้ามเครื่อง; สำรอง JSON ไว้เสมอ','gw-storage-note');
    const versions=el('select');versions.id='gw-versions';versions.setAttribute('aria-label','ฉบับที่เก็บในเครื่อง');
    const versionNote=el('output','ยังไม่ได้ตรวจรายการ');gSave.append(storageNote,versions,versionNote);
    async function refreshVersions(){
      const key=station;
      try{const results=await tx('readonly',(_store,meta)=>meta.index('station').getAll(key));if(station!==key)return;
        versions.replaceChildren(new Option('เลือกฉบับที่บันทึก',''));for(const v of results.sort((a,b)=>b.savedAt.localeCompare(a.savedAt)))versions.add(new Option(new Date(v.savedAt).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})+' ICT · '+v.editsCount+' edits · '+v.title,v.id));
        versionNote.textContent=results.length+' ฉบับในเครื่องนี้';
      }catch(e){if(station===key)versionNote.textContent='ไม่สามารถอ่านที่เก็บในเครื่อง: '+e.message;}
    }
    const localSave=button('บันทึกฉบับใหม่ในเครื่อง',async()=>{
      localSave.disabled=true;const key=station;
      try{const p=need(),o=snapshot(p,key);
        const v={id:root.crypto.randomUUID(),station:key,savedAt:new Date().toISOString(),title:o.metadata.name||'DTM',editsCount:o.edits.length,project:o};
        await tx('readwrite',(store,meta)=>{const {project,...info}=v;meta.add(info);return store.add(v);});
        if(station===key){await refreshVersions();versions.value=v.id;say('บันทึกฉบับใหม่ในเครื่องแล้ว · SHA-256 '+o.sourceHash.slice(0,12));}
      }catch(e){say('บันทึกไม่ได้: '+e.message,true);}finally{localSave.disabled=false;}
    });
    const localOpen=button('เปิดฉบับจากเครื่อง',async()=>{
      const key=station,id=versions.value;try{if(!id)throw Error('เลือกฉบับก่อน');const result=await tx('readonly',store=>store.get(id));
        if(!result||result.station!==key)throw Error('ไม่พบฉบับของสถานีนี้');
        const o=await validated(result.project,key);if(station!==key)return;
        if(current()&&!root.confirm('เปิดฉบับที่เลือกแทนโครงการในหน่วยความจำหรือไม่? ข้อมูลที่บันทึกไว้ยังคงอยู่'))return;
        setProject(o.source,o.original,o.metadata,o.edits,o.sensors);say(o.hashVerified?'เปิดฉบับจากเครื่องแล้ว · ตรวจ SHA-256 ตรงกัน':'เปิดฉบับเก่าจากเครื่องแล้ว · ไม่มี hash ต้นฉบับ');
      }catch(e){say(e.message,true);}
    });
    const erase=button('ลบฉบับที่เลือกในเครื่อง',async()=>{
      const key=station,id=versions.value;try{if(!id)throw Error('เลือกฉบับก่อน');
        const v=await tx('readonly',store=>store.get(id));if(!v||v.station!==key||station!==key)throw Error('ไม่พบฉบับของสถานีนี้');
        if(!root.confirm('ลบเฉพาะฉบับที่เลือกจากเบราว์เซอร์นี้หรือไม่? ไม่กระทบ JSON สำรองหรือข้อมูลตรวจวัด'))return;
        await tx('readwrite',(store,meta)=>{meta.delete(id);return store.delete(id);});if(station===key){await refreshVersions();say('ลบฉบับในเครื่องแล้ว');}
      }catch(e){say(e.message,true);}
    });
    gSave.append(localSave,localOpen,erase);
    const save=button('ส่งออกโครงการ JSON',async()=>{
      try{const p=need(),data=snapshot(p,station);const u=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=el('a');a.href=u;a.download='GGS-'+data.station+'-ground.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);say('ส่งออกไฟล์พร้อม SHA-256 ต้นฉบับ');
      }catch(e){say(e.message,true);}
    });
    const restore=field(gSave,'project','เปิดโครงการที่บันทึก (.json)','file');restore.accept='.json';
    const reopen=button('เปิดโครงการ',async()=>{
      const key=station;try{const f=restore.files[0];if(!f||f.size>80*1024*1024)throw Error('เลือกไฟล์โครงการขนาดไม่เกิน 80 MB');const o=await validated(JSON.parse(await f.text()),key);if(station!==key)return;
        if(current()&&!root.confirm('แทนที่โครงการชั่วคราวของสถานีนี้หรือไม่?'))return;
        setProject(o.source,o.original,o.metadata,o.edits,o.sensors);say('เปิดโครงการที่บันทึกแล้ว'+(o.hashVerified?' · ตรวจ SHA-256 ตรงกัน':' · ไฟล์เก่าที่ไม่มี hash'));
      }catch(e){say(e.message,true);}
    });gSave.append(save,reopen);
    let station='st1',yaw=-.45,pitch=.60,zoom=1,pan=[0,0],screen=null,frame=0,drag=null;
    function current(){return projects.get(station);}
    function need(){const p=current();if(!p)throw Error('นำเข้า DTM ก่อน');return p;}
    function say(t,bad=false){message.textContent=t;message.dataset.error=String(bad);}
    function setProject(source,original,metadata,edits,sensors){
      if(!metadata.crs||!metadata.verticalDatum||metadata.horizontalUnit!=='m'||metadata.verticalUnit!=='m'||metadata.crs==='UNSPECIFIED'||metadata.verticalDatum==='UNSPECIFIED'||/EPSG\s*:\s*(4326|4258|4269|4979)$/i.test(metadata.crs))throw Error('โครงการต้องมี CRS ฉากและ datum หน่วยเมตร');
      if(edits.length>10000||sensors.length>500)throw Error('โครงการเกินขีดจำกัดรุ่นทดลอง');
      const derived=T.derive(original,edits);
      const ids=new Set();for(const s of sensors){if(s.station!==station||s.crs!==metadata.crs||s.verticalDatum!==metadata.verticalDatum||!Number.isFinite(s.sensorZ)||!s.instrumentId||!s.installationId||ids.has(s.installationId)||!Number.isFinite(T.sample(original,s.x,s.y)))throw Error('ข้อมูลเซ็นเซอร์ไม่ตรงกับโครงการ');ids.add(s.installationId);}
      projects.set(station,{source,metadata,original,grid:derived,edits:[...edits],sensors:[...sensors],renderMesh:null});
      crs.value=metadata.crs;datum.value=metadata.verticalDatum;units.checked=true;col.max=original.nx-1;row.max=original.ny-1;col.value=Math.floor(original.nx/2);row.value=Math.floor(original.ny/2);refreshCell();renderSensorList();fit();render();
    }
    function refreshCell(){
      const p=current(),i=num(col.value),j=num(row.value);
      if(!p||!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=p.grid.nx||j>=p.grid.ny){currentZ.textContent='เลือกแถวและคอลัมน์ที่อยู่ใน DTM';return;}
      const k=j*p.grid.nx+i;currentZ.textContent='X '+fmt(p.grid.x0+i*p.grid.cell)+' · Y '+fmt(p.grid.y0+j*p.grid.cell)+' · Z '+fmt(p.grid.z[k])+' m (เดิม '+fmt(p.original.z[k])+')';newZ.value=Number.isFinite(p.grid.z[k])?p.grid.z[k]:'';
    }
    function renderSensorList(){
      senList.replaceChildren();const p=current();if(!p?.sensors.length){senList.append(el('p','ยังไม่มีตำแหน่งที่ยืนยัน'));return;}
      for(const s of p.sensors){
        const label=el('div',s.channel+' · '+s.installationId+' · Z '+fmt(s.sensorZ)+' m');
        const gz=T.sample(p.grid,s.x,s.y),changed=!Number.isFinite(gz)||Math.abs(gz-s.groundZ)>.00001;
        if(changed)label.append(el('small','ระดับ DTM เปลี่ยน; คงค่าเซ็นเซอร์เดิมไว้'));
        label.append(button('แสดง',()=>{mode='plan';xIn.value=s.x;yIn.value=s.y;col.value=Math.round((s.x-p.grid.x0)/p.grid.cell);row.value=Math.round((s.y-p.grid.y0)/p.grid.cell);refreshCell();fit();render();}));senList.append(label);
      }
    }
    function fit(){zoom=1;pan=[0,0];if(mode==='plan'){yaw=0;pitch=Math.PI/2;}else if(mode==='orbit'){yaw=-.45;pitch=.60;}}
    function bounds(p){
      if(p.renderMesh)return p.renderMesh;
      const g=p.grid,stride=Math.max(1,Math.ceil(Math.sqrt(g.nx*g.ny/5500))),m=T.mesh(g,stride);
      let lo=Infinity,hi=-Infinity;for(const z of g.z){if(!Number.isFinite(z))continue;lo=Math.min(lo,z);hi=Math.max(hi,z);}
      const w=(g.nx-1)*g.cell,h=(g.ny-1)*g.cell;
      return p.renderMesh={...m,lo,hi,w,h,center:[g.x0+w/2,g.y0+h/2,(lo+hi)/2]};
    }
    function render(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;paint();});}
    function paint(){
      if(!dialog.open)return;
      const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),dpr=Math.min(2,root.devicePixelRatio||1);
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#f5f7f7';ctx.fillRect(0,0,w,h);
      for(const [k,b] of Object.entries(views))b.setAttribute('aria-pressed',String(k===mode));
      const p=current();if(!p){ctx.fillStyle='#52666b';ctx.font='14px system-ui';ctx.textAlign='center';ctx.fillText('นำเข้าไฟล์ DTM ของสถานีนี้',w/2,h/2);info.textContent='ไม่แสดงพื้นผิวหรือเซ็นเซอร์สมมติ';viewNote.textContent='ยังไม่ได้เลือกไฟล์สำรวจ';screen=null;legend.hidden=true;return;}
      const g=p.grid,m=bounds(p);legend.hidden=mode==='section';const legendKey=fmt1(m.lo)+'|'+fmt1(m.hi);if(legend.dataset.range!==legendKey){legend.replaceChildren(el('span',fmt1(m.lo)+' m'),el('span',null,'gw-elevation-ramp'),el('span',fmt1(m.hi)+' m'));legend.dataset.range=legendKey;}viewNote.textContent=mode==='section'?'Section ตามแถว Y ที่เลือก; เส้นประคือผิวเดิม ไม่ขยายแกนตั้ง':mode==='plan'?'Plan: คลิกเลือกเซลล์ และกรอก X/Y ให้เซ็นเซอร์':'3D orthographic: ลากหมุน • Shift / Pan ลากเลื่อน • เลื่อนล้อซูม';
      info.textContent=g.name+' · '+g.sourceKind+' · '+g.sourceConvention+' · SHA '+p.source.hash.slice(0,12)+' · '+g.nx+' × '+g.ny+' · cell '+g.cell+' m · '+g.crs+' · datum '+g.verticalDatum+' · edits '+p.edits.length+' · sensors '+p.sensors.length+' · '+(m.previewOnly?'preview stride '+m.stride:'full grid render')+' · Z '+fmt1(m.lo)+'–'+fmt1(m.hi)+' m';
      let scale=Math.max(.001,Math.min(w,h)*.78/Math.max(Math.hypot(m.w,m.h,m.hi-m.lo),g.cell))*zoom;
      if(mode==='section'){paintSection(ctx,w,h,p,m);return;}
      const yy=mode==='plan'?0:yaw,pp=mode==='plan'?Math.PI/2:pitch,cy=Math.cos(yy),sy=Math.sin(yy),cp=Math.cos(pp),sp=Math.sin(pp);
      function project(x,y,z){
        const a=x-m.center[0],b=y-m.center[1],c=z-m.center[2],u=cy*a-sy*b,v=sy*a+cy*b;
        return [w/2+pan[0]+u*scale,h/2+pan[1]-(sp*v+cp*c)*scale,cp*v-sp*c];
      }
      screen={w,h,scale,center:m.center,pan:[...pan],mode};
      const verts=[];for(let i=0;i<m.positions.length;i+=3)verts.push(project(m.positions[i],m.positions[i+1],m.positions[i+2]));
      const ts=[];for(let i=0;i<m.triangles.length;i+=3){const a=m.triangles[i],b=m.triangles[i+1],c=m.triangles[i+2];ts.push([a,b,c,(verts[a][2]+verts[b][2]+verts[c][2])/3]);}ts.sort((a,b)=>b[3]-a[3]);
      for(const [a,b,c] of ts){
        const alt=(m.positions[a*3+2]+m.positions[b*3+2]+m.positions[c*3+2])/3,u=(alt-m.lo)/Math.max(.000001,m.hi-m.lo);
        const rgb=[Math.round(70+u*110),Math.round(117+u*43),Math.round(105-u*28)];
        ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.strokeStyle='rgba(43,72,71,.28)';ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(...verts[a].slice(0,2));ctx.lineTo(...verts[b].slice(0,2));ctx.lineTo(...verts[c].slice(0,2));ctx.closePath();ctx.fill();if(ts.length<10000)ctx.stroke();
      }
      const i=num(col.value),j=num(row.value);if(Number.isInteger(i)&&Number.isInteger(j)&&i>=0&&j>=0&&i<g.nx&&j<g.ny&&Number.isFinite(g.z[j*g.nx+i])){
        const a=project(g.x0+i*g.cell,g.y0+j*g.cell,g.z[j*g.nx+i]);ctx.strokeStyle='#f5a623';ctx.lineWidth=3;ctx.beginPath();ctx.arc(a[0],a[1],6,0,Math.PI*2);ctx.stroke();
      }
      for(const s of p.sensors){const a=project(s.x,s.y,s.sensorZ),z=T.sample(g,s.x,s.y),b=project(s.x,s.y,Number.isFinite(z)?z:s.groundZ);ctx.strokeStyle='#164e87';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();ctx.fillStyle='#164e87';ctx.beginPath();ctx.arc(a[0],a[1],4.5,0,Math.PI*2);ctx.fill();label(ctx,s.channel,a[0]+7,a[1]-5);}
      // Plan coordinate grid ticks and axis labels are in actual metres.
      if(mode==='plan'){
        ctx.save();ctx.font='10px system-ui';ctx.fillStyle='#283d43';ctx.strokeStyle='#667b80';ctx.lineWidth=.7;
        const step=tickStep(Math.max(m.w,m.h),Math.min(w,h)*.78*zoom);
        for(const x of ticks(g.x0,g.x0+m.w,step)){const q=project(x,g.y0,m.lo);ctx.beginPath();ctx.moveTo(q[0],q[1]);ctx.lineTo(q[0],q[1]+5);ctx.stroke();ctx.textAlign='center';ctx.fillText(Number(x.toFixed(3)),q[0],q[1]+16);}
        for(const y of ticks(g.y0,g.y0+m.h,step)){const q=project(g.x0,y,m.lo);ctx.beginPath();ctx.moveTo(q[0],q[1]);ctx.lineTo(q[0]-5,q[1]);ctx.stroke();ctx.textAlign='right';ctx.fillText(Number(y.toFixed(3)),q[0]-7,q[1]+3);}
        ctx.textAlign='right';ctx.fillText('X (m)',w-10,h-12);ctx.fillText('Y (m)',55,15);ctx.restore();
      }
      // Axis triad has equal engineering lengths in all directions.
      const anchor=[g.x0,g.y0,m.lo],a=project(...anchor),len=Math.max(g.cell,Math.min(Math.max(m.w,g.cell),Math.max(m.h,g.cell))*.18);
      const vecs=[[len,0,0,'X','#9d3838'],[0,len,0,'Y','#2e7654'],[0,0,len,'Z','#2c6093']];ctx.font='12px system-ui';
      for(const [x,y,z,l,c] of vecs){const b=project(anchor[0]+x,anchor[1]+y,anchor[2]+z);ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();ctx.fillText(l,b[0]+4,b[1]-3);}
      ctx.fillStyle='#233c42';ctx.font='11px system-ui';ctx.fillText('Equal axis scale • metre',12,18);
      ctx.fillRect(12,h-18,Math.min(140,len*scale),2);ctx.fillText(fmt1(Math.min(140/scale,len))+' m',12,h-24);
    }
    function tickStep(span,pixels){const raw=Math.max(span,1e-9)/Math.max(2,Math.floor(pixels/75)),pow=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/pow;return (f<=1?1:f<=2?2:f<=5?5:10)*pow;}
    function ticks(lo,hi,step){const a=[];for(let n=Math.ceil(lo/step)*step;n<=hi+step*1e-8&&a.length<100;n+=step)a.push(n);return a;}
    function label(ctx,text,x,y){ctx.save();ctx.font='11px system-ui';ctx.textBaseline='middle';const tw=ctx.measureText(text).width;ctx.fillStyle='#fff';ctx.fillRect(x-3,y-8,tw+6,16);ctx.fillStyle='#123a64';ctx.fillText(text,x,y);ctx.restore();}
    function paintSection(ctx,w,h,p,m){
      const g=p.grid,j=Math.max(0,Math.min(g.ny-1,Math.round(num(row.value)||0)));
      const extentX=Math.max(g.cell,m.w),extentZ=Math.max(g.cell,m.hi-m.lo);
      const left=62,bottom=h-38,right=w-18,top=28;
      const scale=Math.min((right-left)/extentX,(bottom-top)/extentZ)*zoom;
      const mx=(left+right)/2,mz=(bottom+top)/2;
      const px=x=>mx+(x-m.center[0])*scale+pan[0],py=z=>mz-(z-m.center[2])*scale+pan[1];
      const step=tickStep(Math.max(extentX,extentZ),Math.min(right-left,bottom-top)*zoom);
      ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();ctx.strokeStyle='#d3dfe1';ctx.lineWidth=.8;
      const xs=ticks(m.center[0]+(left-mx-pan[0])/scale,m.center[0]+(right-mx-pan[0])/scale,step);
      const zs=ticks(m.center[2]-(bottom-mz-pan[1])/scale,m.center[2]-(top-mz-pan[1])/scale,step);
      for(const x of xs){ctx.beginPath();ctx.moveTo(px(x),top);ctx.lineTo(px(x),bottom);ctx.stroke();}
      for(const z of zs){ctx.beginPath();ctx.moveTo(left,py(z));ctx.lineTo(right,py(z));ctx.stroke();}
      ctx.restore();ctx.font='10px system-ui';ctx.fillStyle='#465d62';ctx.textAlign='center';
      for(const x of xs)ctx.fillText(Number(x.toFixed(3)),px(x),bottom+14);
      ctx.textAlign='right';for(const z of zs)ctx.fillText(Number(z.toFixed(3)),left-7,py(z)+3);
      ctx.textAlign='left';ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();
      function line(z,colour,dash){ctx.strokeStyle=colour;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.beginPath();let start=true;
        for(let i=0;i<g.nx;i++){const v=z[j*g.nx+i];if(!Number.isFinite(v)){start=true;continue;}if(start){ctx.moveTo(px(g.x0+i*g.cell),py(v));start=false;}else ctx.lineTo(px(g.x0+i*g.cell),py(v));}ctx.stroke();ctx.setLineDash([]);}
      line(p.original.z,'#687b82',[5,4]);line(g.z,'#1f5e4e',[]);
      for(const s of p.sensors.filter(s=>Math.abs(s.y-(g.y0+j*g.cell))<=g.cell/2)){ctx.fillStyle='#164e87';ctx.beginPath();ctx.arc(px(s.x),py(s.sensorZ),4.5,0,Math.PI*2);ctx.fill();label(ctx,s.channel,px(s.x)+7,py(s.sensorZ)-5);}
      ctx.restore();ctx.strokeStyle='#8da3a8';ctx.strokeRect(left,top,right-left,bottom-top);
      ctx.fillStyle='#304b50';ctx.font='11px system-ui';ctx.fillText('Z (m) · Y = '+fmt(g.y0+j*g.cell),12,18);ctx.fillText('X (m) · equal scale',left,h-8);
      screen=null;
    }
    canvas.onpointerdown=e=>{if(!current())return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw,pitch,pan:[...pan],moved:false,translate:panMode||e.shiftKey||mode==='section'||mode==='plan'};};
    canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(drag.translate){pan=[drag.pan[0]+dx,drag.pan[1]+dy];}else{yaw=drag.yaw+dx*.012;pitch=Math.max(.12,Math.min(1.50,drag.pitch-dy*.009));}render();};
    canvas.onpointerup=e=>{if(drag&&!drag.moved&&mode==='plan'&&screen){const p=current(),g=p.grid,r=canvas.getBoundingClientRect();const x=(e.clientX-r.left-screen.w/2-screen.pan[0])/screen.scale+screen.center[0],y=-(e.clientY-r.top-screen.h/2-screen.pan[1])/screen.scale+screen.center[1];const i=Math.round((x-g.x0)/g.cell),j=Math.round((y-g.y0)/g.cell);if(i>=0&&j>=0&&i<g.nx&&j<g.ny){col.value=i;row.value=j;xIn.value=g.x0+i*g.cell;yIn.value=g.y0+j*g.cell;refreshCell();render();}}drag=null;};
    canvas.onpointercancel=()=>{drag=null;};
    canvas.addEventListener('wheel',e=>{if(current()){e.preventDefault();zoom=Math.max(.2,Math.min(10,zoom*Math.exp(-e.deltaY*.001)));render();}},{passive:false});
    new ResizeObserver(render).observe(canvas);
    return {open(){
      station=getStation();status.textContent=station.toUpperCase()+' · Local preview';channel.replaceChildren();getChannels(station).forEach(c=>channel.add(new Option(c,c)));
      const p=current();crs.value=p?.metadata.crs||'';datum.value=p?.metadata.verticalDatum||'';units.checked=!!p;file.value='';groundLabel.hidden=true;groundConfirmed.checked=false;restore.value='';
      if(p){col.max=p.grid.nx-1;row.max=p.grid.ny-1;col.value=Math.floor(p.grid.nx/2);row.value=Math.floor(p.grid.ny/2);}
      refreshCell();renderSensorList();message.textContent='';dialog.showModal();fit();render();refreshVersions();
    },inspect(){const p=current();return p?{station:station,mode,sourceKind:p.source.kind,sourceHash:p.source.hash,metadata:structuredClone(p.metadata),x0:p.original.x0,y0:p.original.y0,cell:p.original.cell,original: p.original.z.slice(),grid:p.grid.z.slice(),sensors:[...p.sensors],edits:[...p.edits],mesh:bounds(p)}:null;}};
  }
  root.PSWGroundWorkspace={mount};
})(window);
