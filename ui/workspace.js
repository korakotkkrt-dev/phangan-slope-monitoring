/* Workspace shell calls the original application through a narrow adapter.
   It changes navigation/display only; source arrays, fault criteria and alert formulas remain intact. */
(function(){
  'use strict';
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const btn=(text,fn,cls='ws-action')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
  const stations=[['st1','ST1 · สฎ.6063'],['st2','ST2 · สฎ.6064']];
  const categories=[['rainfall','น้ำฝน'],['tilt','การเอียง'],['soil','ความชื้นดิน'],['weather','อากาศ']];
  const fmt=t=>Number.isFinite(t)?new Date((t+25200)*1000).toISOString().slice(0,16).replace('T',' '):'ไม่มีข้อมูล';
  let attempts=0;
  function boot(){
    if(!window.PSWWorkspaceNative||!document.getElementById('home')||!document.getElementById('rb')){
      if(++attempts<500)setTimeout(boot,100);return;
    }
    install(window.PSWWorkspaceNative);
  }
  function install(native){
    const app=document.getElementById('app'),rb=document.getElementById('rb');
    const shell=el('section');shell.id='psw-workspace';shell.setAttribute('aria-label','พื้นที่ทำงาน Monitoring');
    const head=el('div','ws-head');head.append(el('div','ws-title','GGS / Slope monitoring'),el('div','ws-sub','เกาะพะงัน · Workspace preview'));
    const nav=el('nav','ws-nav');nav.setAttribute('aria-label','หน้าหลัก');
    const controls=el('div','ws-controls');const ctx=el('div','ws-context');
    shell.append(head,nav,controls,ctx);
    app.parentNode.insertBefore(shell,document.getElementById('home'));
    const stationField=el('label','ws-field','สถานี');const select=el('select');
    stations.forEach(([value,label])=>select.add(new Option(label,value)));stationField.append(select);
    const timeField=el('label','ws-field','ช่วงเวลา (อิงข้อมูลล่าสุด)');const range=el('select');
    [['24','24 ชั่วโมง'],['72','3 วัน'],['168','7 วัน'],['720','30 วัน'],['0','ทั้งหมด']].forEach(([v,l])=>range.add(new Option(l,v)));range.value='168';timeField.append(range);
    const sub=el('div','ws-segments');const subButtons={};
    const filters=el('div','ws-filter');filters.setAttribute('aria-label','ประเภทกราฟ');const checks={};
    categories.forEach(([id,label])=>{const l=el('label'); const c=el('input'); c.type='checkbox';c.checked=id==='tilt'||id==='rainfall';c.onchange=()=>native.category(id,c.checked);l.append(c,document.createTextNode(label));filters.append(l);checks[id]=c;});
    const actions=el('div','ws-actions');const advanced=btn('เครื่องมือขั้นสูง',()=>{ const on=rb.classList.toggle('ws-advanced');advanced.setAttribute('aria-expanded',String(on)); });advanced.setAttribute('aria-expanded','false');
    const reset=btn('คืนค่า Filter',()=>{range.value='168';native.resetView();if(view==='readings'){categories.forEach(([id])=>{checks[id].checked=id==='tilt'||id==='rainfall';native.category(id,checks[id].checked);});}if(view!=='data')native.range(168);refresh();});
    const trend=btn('Auto trend',()=>{if(window.PSWTrendsUI)window.PSWTrendsUI.open();});
    const maintenance=window.PSWMaintenance.mount(()=>select.value,id=>native.channels(id));
    document.addEventListener('maintenance-saved',()=>native.redraw());
    const maintenanceBtn=btn('บันทึกซ่อมบำรุง',()=>maintenance.open());
    const assistantBtn=btn('ผู้ช่วย',()=>document.getElementById('chat-toggle')?.click());assistantBtn.classList.add('ws-assist');
    head.append(assistantBtn);
    const ground=window.PSWGroundWorkspace.mount(()=>select.value,id=>native.channels(id));
    const groundBtn=btn('โมเดล 3D / DTM',()=>ground.open());
    window.PSWGroundPreview=ground;
    actions.append(reset,trend,maintenanceBtn,groundBtn,advanced);controls.append(stationField,timeField,sub,filters,actions);
    const latest=el('output'),quality=el('output'),rangeHint=el('span','ws-range-hint','Rainfall Envelope ใช้ช่วงวันที่ในกราฟ 24/72 ชม. เกณฑ์ AP-Model เป็นเกณฑ์เดิมของเว็บ ยังไม่ได้ยืนยันตรงกับเกณฑ์โครงการ');rangeHint.hidden=true;ctx.append(latest,quality,el('span',null,'สถานะเดิมของเซ็นเซอร์ไม่ใช่คำรับรองเสถียรภาพของลาด'),rangeHint);
    let view='map';
    const nbuttons={};
    const primary=[['map','ภาพรวมพื้นที่'],['overview','สถานี'],['analysis','วิเคราะห์'],['data','ข้อมูล / รายงาน']];
    for(const [id,label] of primary){const b=btn(label,()=>open(id),'');nbuttons[id]=b;nav.append(b);}
    for(const [id,label] of [['overview','สถานะล่าสุด'],['readings','กราฟตรวจวัด']]){const b=btn(label,()=>open(id));subButtons[id]=b;sub.append(b);}
    function setHash(id){if(location.hash!=='#'+id){window.history.replaceState(null,'','#'+id);}}
    function open(id){
      view=id;rb.classList.remove('ws-advanced');advanced.setAttribute('aria-expanded','false');
      if(id==='map'){location.hash='map';document.body.classList.add('home-on');}
      else{
        document.body.classList.remove('home-on');setHash(select.value);
        native.station(select.value);native.page(id);
        if(id==='readings'||id==='analysis')native.range(+range.value);
      }
      refresh();window.scrollTo({top:0,behavior:'instant'});
    }
    function refresh(){
      document.body.classList.add('ws-ready');document.body.classList.toggle('ws-data',view==='data');
      for(const [id,b] of Object.entries(nbuttons)){const yes=id===(view==='readings'?'overview':view);if(yes)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
      rangeHint.hidden=!(view==='overview'||(view==='analysis'&&native.analysisCategory()==='rainfall'));controls.hidden=view==='map';stationField.hidden=view==='map';timeField.hidden=!['readings','analysis'].includes(view)||(view==='analysis'&&native.analysisCategory()==='rainfall');
      sub.hidden=!['overview','readings'].includes(view);filters.hidden=view!=='readings';actions.hidden=view==='map';reset.hidden=view==='data'||view==='overview'||(view==='analysis'&&native.analysisCategory()==='rainfall');trend.hidden=view!=='analysis';
      for(const [id,b] of Object.entries(subButtons))b.setAttribute('aria-pressed',String(id===view));
      if(view==='analysis'){
        // Native categories stay visible within the shell, not a second ribbon.
        const ct=native.analysisControls();if(ct){sub.hidden=false;sub.replaceChildren(ct);}
      }else if(!sub.contains(subButtons.overview)){sub.replaceChildren(subButtons.overview,subButtons.readings);}
      const meta=native.info(select.value);latest.textContent=view==='map'?'เลือกสถานีเพื่อตรวจวัดรายจุด':'ข้อมูลล่าสุด: '+fmt(meta.time)+' ICT';
      const dq=window.PSWDataQuality?.(select.value);
      quality.textContent=view==='map'?'':dq?.label||'ตรวจเวลาและความถูกต้องของเซ็นเซอร์ก่อนใช้';quality.dataset.warn=String(view!=='map'&&!!dq?.flag);
      if(view==='readings')categories.forEach(([id])=>checks[id].checked=native.hasCategory(id));
    }
    select.onchange=()=>open(view==='map'?'overview':view);
    range.onchange=()=>{native.range(+range.value);refresh();};
    window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(stations.some(s=>s[0]===id)){select.value=id;view='overview';}else view='map';refresh();});
    const initial=location.hash.slice(1);if(stations.some(s=>s[0]===initial)){select.value=initial;view='overview';}
    refresh();setInterval(refresh,60000);
    window.PSWWorkspace={open,refresh};
  }
  boot();
})();
