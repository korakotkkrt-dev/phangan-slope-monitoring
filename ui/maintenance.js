/* Maintenance records are scoped to an installation, not an edited reading.
   Local prototype: no telemetry, shared configuration or network writes. */
(function(root){
  'use strict';
  const KEY='ggs.maintenance.v1';
  const TYPES={inspection:'ตรวจสอบ',repair:'ซ่อม',reinstall:'ติดตั้งใหม่ / ตั้งศูนย์',relocate:'ย้ายตำแหน่ง',replace:'เปลี่ยนอุปกรณ์',correction:'แก้บันทึกเดิม'};
  function normalize(input,makeId,now){
    const s=v=>String(v??'').trim();
    const type=s(input.type),station=s(input.station),channel=s(input.channel);
    const eventTime=s(input.eventTime);
    if(!['st1','st2'].includes(station))throw Error('เลือกสถานี');
    if(!Object.hasOwn(TYPES,type))throw Error('เลือกประเภทงาน');
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(eventTime)||!Number.isFinite(Date.parse(eventTime+'+07:00'))||new Date(Date.parse(eventTime+'+07:00')+25200000).toISOString().slice(0,16)!==eventTime)throw Error('ระบุวันเวลา ICT ที่ถูกต้อง');
    if(!channel)throw Error('เลือกเซ็นเซอร์หรือทั้งสถานี');
    const before=s(input.before),after=s(input.after),oldInstallation=s(input.oldInstallation),newInstallation=s(input.newInstallation);
    if(type==='relocate'&&(!before||!after||before===after))throw Error('ระบุตำแหน่งเดิมและใหม่ที่แตกต่างกัน');
    if(['relocate','replace','reinstall'].includes(type)&&channel==='station')throw Error('ระบุช่องเซ็นเซอร์ที่ดำเนินการ');
    if(['relocate','replace'].includes(type)&&(!newInstallation||newInstallation===oldInstallation))throw Error('ระบุรหัสการติดตั้งใหม่ที่แตกต่างจากเดิม');
    if(type==='correction'&&!s(input.supersedes))throw Error('ระบุรหัสบันทึกเดิม');
    const baselineBefore=s(input.baselineBefore),baselineAfter=s(input.baselineAfter);
    if([baselineBefore,baselineAfter].some(v=>v!==''&&!Number.isFinite(Number(v))))throw Error('ค่าอ้างอิงต้องเป็นตัวเลข');
    return {schema:1,id:makeId(),createdAt:now(),eventTimeICT:eventTime,eventTimeUTC:new Date(eventTime+'+07:00').toISOString(),station,channel,type,before,after,oldInstallation,newInstallation,baselineBefore,baselineAfter,note:s(input.note),supersedes:s(input.supersedes)};
  }
  function store(storage,makeId=()=>root.crypto.randomUUID(),now=()=>new Date().toISOString()){
    const read=()=>{const raw=storage.getItem(KEY);if(!raw)return [];const records=JSON.parse(raw);if(!Array.isArray(records))throw Error('ประวัติในเครื่องอ่านไม่ได้');return records;};
    function append(input){
      const records=read(),r=normalize(input,makeId,now);
      if(r.supersedes&&!records.some(x=>x.id===r.supersedes&&x.station===r.station&&x.channel===r.channel))throw Error('ไม่พบบันทึกเดิมของสถานี/เซ็นเซอร์นี้');
      storage.setItem(KEY,JSON.stringify([...records,r]));
      return r;
    }
    return {read,append,forStation:id=>read().filter(r=>r.station===id).sort((a,b)=>b.eventTimeUTC.localeCompare(a.eventTimeUTC))};
  }
  function mount(getStation,getChannels){
    const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
    const db=store(root.localStorage);
    const dialog=el('dialog');dialog.id='maintenance-log';
    const head=el('header');head.append(el('h2','ประวัติตรวจและซ่อมบำรุง'));const close=el('button','ปิด');close.type='button';close.onclick=()=>dialog.close();head.append(close);
    const detail=el('p','ข้อมูลบันทึกในเบราว์เซอร์นี้เท่านั้น • ไม่แก้ค่าตรวจวัดดิบ • การย้าย/เปลี่ยนต้องเป็นการติดตั้งคนละชุด');detail.className='ml-note';
    const form=el('form');const fields={};
    function field(key,label,tag='input',options=[]){
      const wrap=el('label',label);const input=el(tag);input.name=key;input.id='ml-'+key;
      if(tag==='select')options.forEach(([v,t])=>input.add(new Option(t,v)));
      wrap.htmlFor=input.id;wrap.append(input);form.append(wrap);fields[key]=input;return input;
    }
    const station=field('station','สถานี','select',[['st1','ST1 · สฎ.6063'],['st2','ST2 · สฎ.6064']]);
    const channel=field('channel','เซ็นเซอร์ / ช่องวัด','select');
    const time=field('eventTime','วันที่และเวลา (ICT)');time.type='datetime-local';time.required=true;
    const type=field('type','ประเภทงาน','select',Object.entries(TYPES));
    field('before','ตำแหน่งเดิม / ระดับ / ความลึก');field('after','ตำแหน่งใหม่ / ระดับ / ความลึก');
    field('oldInstallation','รหัสการติดตั้งเดิม (ถ้าทราบ)');field('newInstallation','รหัสการติดตั้งใหม่ (ถ้ามี)');
    field('baselineBefore','ค่าอ้างอิงเดิม (หน่วยเดิม)');field('baselineAfter','ค่าอ้างอิงใหม่ (หน่วยเดิม)');
    field('supersedes','รหัสบันทึกที่แก้ไข (เฉพาะกรณีแก้บันทึก)');
    field('note','รายละเอียด / หลักฐานอ้างอิง','textarea');
    const action=el('div');action.className='ml-actions';
    const save=el('button','บันทึกเหตุการณ์');save.type='submit';const download=el('button','ส่งออกประวัติ JSON');download.type='button';action.append(save,download);form.append(action);
    const msg=el('output');msg.setAttribute('role','status');form.append(msg);
    const listing=el('section');listing.className='ml-records';dialog.append(head,detail,form,listing);document.body.append(dialog);
    function fillChannels(){
      channel.replaceChildren(new Option('ทั้งสถานี / ไม่เฉพาะอุปกรณ์','station'));
      getChannels(station.value).forEach(c=>channel.add(new Option(c,c)));
    }
    function refresh(){
      listing.replaceChildren(el('h3','ประวัติของสถานี'));
      const rows=db.forStation(station.value);
      if(!rows.length)listing.append(el('p','ยังไม่มีบันทึกในเครื่องนี้'));
      for(const r of rows){
        const row=el('details');const name=el('summary',r.eventTimeICT.replace('T',' ')+' ICT · '+(TYPES[r.type]||r.type)+' · '+r.channel);row.append(name);
        row.append(el('p','การติดตั้ง: '+(r.oldInstallation||'ไม่ระบุ')+' → '+(r.newInstallation||'ไม่ระบุ')));
        row.append(el('p','ตำแหน่ง: '+(r.before||'ไม่ระบุ')+' → '+(r.after||'ไม่ระบุ')));
        row.append(el('p','ค่าอ้างอิง: '+(r.baselineBefore||'ไม่ระบุ')+' → '+(r.baselineAfter||'ไม่ระบุ')));
        row.append(el('p',r.note||'ไม่มีหมายเหตุ'),el('small','ID: '+r.id+(r.supersedes?' · อ้างอิง '+r.supersedes:'')));listing.append(row);
      }
    }
    function typeChange(){
      const moving=['relocate','replace'].includes(type.value);
      fields.newInstallation.required=moving;
      fields.before.required=fields.after.required=type.value==='relocate';
      fields.supersedes.required=type.value==='correction';
      fields.supersedes.parentElement.hidden=type.value!=='correction';
    }
    station.onchange=()=>{fillChannels();refresh();};type.onchange=typeChange;
    form.onsubmit=e=>{e.preventDefault();try{
      const data=Object.fromEntries(new FormData(form).entries());db.append(data);
      for(const name of ['before','after','oldInstallation','newInstallation','baselineBefore','baselineAfter','note','supersedes'])fields[name].value='';
      msg.textContent='บันทึกแล้ว (ข้อมูลต้นฉบับไม่ถูกแก้ไข)';refresh();
      dialog.dispatchEvent(new CustomEvent('maintenance-saved',{bubbles:true}));
    }catch(err){msg.textContent=err.message;}};
    download.onclick=()=>{const blob=new Blob([JSON.stringify(db.forStation(station.value),null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=el('a');a.href=u;a.download='maintenance-'+station.value+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
    return {open(){station.value=getStation();fillChannels();typeChange();time.value=new Date(Date.now()+25200000).toISOString().slice(0,16);msg.textContent='';refresh();dialog.showModal();},records:()=>db.forStation(getStation())};
  }
  function markerRecords(station,names){
    try{return store(root.localStorage).forStation(station).filter(r=>r.channel==='station'||names.includes(r.channel));}
    catch(e){return [];}
  }
  function draw(u,station,names){
    const rec=markerRecords(station,names);
    if(!rec.length||!u.bbox||!u.ctx)return;
    const {left,top,width,height}=u.bbox;if(width<=0||height<=0)return;
    const c=u.ctx,dpr=root.devicePixelRatio||1;
    c.save();c.beginPath();c.rect(left,top,width,height);c.clip();
    c.font=(10*dpr)+'px sans-serif';c.lineWidth=1.5*dpr;
    let row=0;
    rec.forEach(r=>{
      const x=u.valToPos(Date.parse(r.eventTimeUTC)/1000,'x',true);
      if(!Number.isFinite(x)||x<left||x>left+width)return;
      c.strokeStyle='#075985';c.setLineDash([4*dpr,3*dpr]);c.beginPath();c.moveTo(x,top);c.lineTo(x,top+height);c.stroke();c.setLineDash([]);
      const text='M · '+(TYPES[r.type]||r.type),w=c.measureText(text).width+8*dpr,y=top+4*dpr+(row++%3)*14*dpr;
      const xx=Math.max(left,Math.min(left+width-w,x+3*dpr));
      c.fillStyle='#e4f1f7';c.fillRect(xx,y,w,13*dpr);c.fillStyle='#075985';c.textBaseline='top';c.fillText(text,xx+4*dpr,y+1*dpr);
    });c.restore();
  }
  const api={normalize,store,mount,TYPES,markerRecords,draw};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PSWMaintenance=api;
})(typeof window==='object'?window:globalThis);
