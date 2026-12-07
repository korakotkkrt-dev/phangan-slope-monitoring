/* V2 experimental navigation and command assistant. No raw data writes. */
(function(){
'use strict';
function start(){
 const rb=document.getElementById('rb'); if(!rb || document.getElementById('psw-v2')) return;
 const root=document.createElement('section'); root.id='psw-v2';
 root.innerHTML='<style>#psw-v2{padding:10px;display:grid;gap:8px;background:var(--panel);color:var(--ink)}#psw-v2 button,#psw-v2 input{font:inherit;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--panel-2);color:var(--ink)}#psw-v2 .v2-row{display:flex;gap:6px;flex-wrap:wrap}#psw-v2 input{flex:1;min-width:150px}#psw-v2 [aria-pressed=true]{border-color:var(--accent);color:var(--accent)}#psw-v2-msg{white-space:pre-wrap}#rb.v2-collapsed .rb-body,#rb.v2-collapsed #rb-top{display:none!important}</style><div class="v2-row"><button data-page="overview">ค่าปัจจุบัน</button><button data-page="readings">Monitoring</button><button data-page="analysis">โมเดลวิเคราะห์</button><button id="v2-tools">เครื่องมือเดิม</button></div><div class="v2-row"><button data-cat="rain">น้ำฝน</button><button data-cat="soilm">ความชื้น</button><button data-cat="temp">อุณหภูมิ</button><button data-cat="tilt">การเอียง</button><button data-cat="all">ทุกกราฟ</button></div><form class="v2-row"><input aria-label="คำสั่งผู้ช่วย" placeholder="เช่น เปิดกราฟความชื้น ST1 หรือ บันทึกซ่อมบำรุง"><button>สั่งงาน</button></form><div id="psw-v2-msg" role="status">ผู้ช่วยคำสั่งทดลอง — ไม่แก้ข้อมูลดิบ</div>';
 rb.before(root); rb.querySelectorAll('.rb-grp').forEach(g=>{if(/^(Station|Time range)$/.test(g.querySelector('.rb-lbl')?.textContent.trim()||''))g.classList.add('v2-essential');}); rb.classList.add('v2-collapsed'); root.style.position='relative'; root.style.zIndex='65';
 const msg=t=>root.querySelector('#psw-v2-msg').textContent=t;
 function button(label){return [...rb.querySelectorAll('button')].find(b=>b.textContent.trim().toLowerCase()===label.toLowerCase());}
 function click(label){const b=button(label);if(!b)return false;b.click();return true;}
 function page(p){const ok=click({overview:'Overview',readings:'Readings',analysis:'Analysis'}[p]);if(ok)root.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.page===p)));return ok;}
 let cat='all';
 function filterView(){if(typeof activePage==='undefined'||activePage!=='readings')return;document.querySelectorAll('#charts .chart').forEach(c=>{const s=(c.id+' '+(c.querySelector('h3')?.textContent||'')).toLowerCase();const rain=/rain|น้ำฝน/.test(s);const match={rain:rain,soilm:/soilm|moisture|ความชื้น/.test(s),temp:/temp|อุณหภูมิ/.test(s),tilt:/tilt|เอียง/.test(s),all:true}[cat];c.classList.toggle('v2-hide',!(rain||match));});}
 const style=document.createElement('style');style.textContent='#charts .v2-hide{display:none!important}';document.head.append(style);
 function category(c){cat=c;page('readings');filterView();root.querySelectorAll('[data-cat]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cat===c)));msg('เลือกหมวดกราฟแล้ว: '+c+' (เฉพาะการแสดงผล)');}
 root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{cat='all';document.querySelectorAll('.v2-hide').forEach(c=>c.classList.remove('v2-hide'));page(b.dataset.page);});
 root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>category(b.dataset.cat));
 root.querySelector('#v2-tools').onclick=()=>rb.classList.toggle('v2-collapsed');
 function openTool(tab,label){rb.classList.remove('v2-collapsed');if(!click(tab))return false;return click(label);}
 root.querySelector('form').onsubmit=e=>{e.preventDefault();const q=root.querySelector('input').value.trim();if(!q)return;
 if(/ซ่อม|เปลี่ยนเซนเซอร์|maintenance/.test(q)){rb.classList.remove('v2-collapsed');click('Fix data');const b=[...rb.querySelectorAll('button')].find(b=>/^notes$/i.test(b.textContent.trim()));if(b){b.click();msg('เปิดเครื่องมือบันทึกเดิม กรุณาระบุสถานี วันเวลา และรายละเอียดก่อนบันทึก');}else msg('เปิด Fix data เพื่อบันทึก field notes; ยังไม่บันทึกอัตโนมัติ');return;}
 if(/กรอง|filter/.test(q)){page('readings');openTool('Fix data','Filter');msg('เปิดเครื่องมือกรองเดิม โปรดตรวจสอบช่องข้อมูลและเงื่อนไขก่อนยืนยัน ยังไม่ได้เปลี่ยนข้อมูล');return;}
 if(/st[12]/i.test(q)){const id=q.match(/st[12]/i)[0].toLowerCase();const b=typeof stationBtns!=='undefined'&&stationBtns.find(b=>b.textContent.toLowerCase().includes(id));if(!b){msg('ไม่พบปุ่มสถานีที่ระบุ');return;}b.click();}
 if(/ความชื้น|moisture/.test(q))category('soilm');else if(/อุณหภูมิ|temp/.test(q))category('temp');else if(/เอียง|tilt/.test(q))category('tilt');else if(/envelope|tpm|วิเคราะห์/.test(q)){cat='all';page('analysis');document.querySelectorAll('.v2-hide').forEach(c=>c.classList.remove('v2-hide'));msg('เปิดหน้าโมเดลเดิม');}else if(/น้ำฝน|rain/.test(q))category('rain');else if(/ปัจจุบัน|realtime/.test(q)){page('overview');msg('เปิดค่าปัจจุบัน');}else{msg('ยังไม่รองรับคำสั่งนี้ ลองระบุหมวดกราฟหรือเปิดเครื่องมือเดิม');return;}
 if(/ย้อนหลัง|วันที่|วันก่อน/.test(q))msg('เลือกหมวดแล้ว แต่ยังไม่รองรับช่วงเวลาจากข้อความ กรุณาใช้ตัวเลือกเวลาเดิม');
 };
 const charts=document.getElementById('charts');if(charts)new MutationObserver(filterView).observe(charts,{childList:true,subtree:true}); filterView();
}
const timer=setInterval(()=>{start();if(document.getElementById('psw-v2'))clearInterval(timer);},300);
})();
