  function buildData(dat){
    const ICT=25200, RH=29, TW=150, CW=148, MAX_ROWS=30000;
    const st=()=>STATIONS.find(s=>s.id===activeStation);
    const key=id=>'psw_data_view_v1_'+id;
    const defaults=s=>['rain_mm','tilt_5','tilt_6','tilt_7','tilt_1_x','soil_moisture_1','soil_moisture_2'].filter(n=>n==='rain_mm'?s.CH.rainfall_rate:s.CH[n]);
    const all=s=>[...(s.CH.rainfall_rate?['rain_mm']:[]),...Object.keys(s.CH)];
    const unit=n=>n==='rain_mm'||n==='rainfall'?'mm':n==='rainfall_rate'?'mm/h':/^tilt_.*_rate$/.test(n)?'°/h':/^tilt_/.test(n)?'°':/humidity|moisture/.test(n)?'%':/temp/.test(n)?'°C':n==='wind_speed'?'m/s':n==='wind_direction'?'°':'';
    const title=n=>n==='rain_mm'?'ฝนสะสม':dispName(n,activeStation);
    const label=n=>title(n)+(unit(n)?' ('+unit(n)+')':'');
    const fresh=s=>({res:3600,days:7,from:'',to:'',cols:defaults(s),sort:'time',dir:-1,filters:{}});
    let V=null, owner=null, rows=[], values={}, flags={}, b0=0,M=0,anchor=null,focus=null,problem='';
    const mk=(tag,cls,content)=>el(tag,cls,content);
    const button=(name,fn)=>{const b=mk('button','gd-action',name);b.type='button';b.onclick=fn;return b;};
    const field=(name,input)=>{const l=mk('label','gd-field',name);l.append(input);return l;};
    const input=(id,type)=>{const x=mk('input');x.id=id;x.type=type;return x;};
    const select=(id,opts)=>{const x=mk('select');x.id=id;opts.forEach(([v,t])=>x.add(new Option(t,v)));return x;};
    const wrap=mk('div','gd-wrap'), bar=mk('section','gd-tools');
    const heading=mk('div','gd-heading');heading.append(mk('strong',null,'ตารางข้อมูลตรวจวัด'),mk('small',null,'เฉพาะมุมมอง · ไม่แก้ข้อมูลต้นฉบับ'));
    const dates=mk('div','gd-controls');
    const period=select('gd-period',[['1','24 ชั่วโมง'],['3','3 วัน'],['7','7 วัน'],['30','30 วัน'],['0','ทั้งหมด'],['custom','กำหนดเอง']]);
    const from=input('gd-from','datetime-local'),to=input('gd-to','datetime-local');
    const res=select('gd-resolution',[['60','1 นาที'],['600','10 นาที'],['3600','1 ชั่วโมง'],['21600','6 ชั่วโมง'],['86400','1 วัน']]);
    const apply=button('ใช้ช่วงเวลา',()=>{
      V.days=period.value==='custom'?'custom':+period.value;V.from=from.value;V.to=to.value;V.res=+res.value;rebuild();
    });
    dates.append(field('ช่วงเวลา',period),field('จาก (ICT)',from),field('ถึง (รวมเวลาที่ระบุ)',to),field('ความละเอียด',res),apply);
    const second=mk('div','gd-controls');
    const colBtn=button('เลือกคอลัมน์',()=>togglePop(colBtn));colBtn.dataset.colsbtn='1';
    const sort=select('gd-sort',[]),dir=select('gd-dir',[['-1','มาก / ใหม่ก่อน'],['1','น้อย / เก่าก่อน']]);
    const reset=button('ล้างตัวกรองทั้งหมด',()=>{V.filters={};V.sort='time';V.dir=-1;makeView();syncTools();});
    const copyBtn=button('คัดลอกเซลล์',()=>copy()), csvBtn=button('CSV ตามตัวกรอง',()=>csv());
    second.append(colBtn,field('เรียงตาม',sort),field('ลำดับ',dir),reset,copyBtn,csvBtn);
    const filters=mk('details','gd-filter-panel');filters.append(mk('summary',null,'กรองค่าและคุณภาพข้อมูล'));
    const filterRow=mk('div','gd-controls'), channel=select('gd-channel',[]),min=input('gd-min','number'),max=input('gd-max','number');
    min.step=max.step='any';min.placeholder='ไม่จำกัด';max.placeholder='ไม่จำกัด';
    const quality=select('gd-quality',[['all','ทุกค่า'],['present','มีค่า / ไม่ติดธง'],['missing','ไม่มีค่า'],['flagged','ติดธง Fault']]);
    const filterMsg=mk('output','gd-error');
    filterRow.append(field('ช่องวัด',channel),field('ต่ำสุด',min),field('สูงสุด',max),field('คุณภาพ',quality),button('ใช้ตัวกรอง',()=>{
      if(!channel.value)return;
      const lo=min.value===''?null:Number(min.value),hi=max.value===''?null:Number(max.value);
      if(min.validity.badInput||max.validity.badInput||lo!==null&&!Number.isFinite(lo)||hi!==null&&!Number.isFinite(hi)||lo!==null&&hi!==null&&lo>hi){filterMsg.textContent='ช่วงค่าไม่ถูกต้อง';return;}
      if(lo===null&&hi===null&&quality.value==='all')delete V.filters[channel.value];else V.filters[channel.value]={lo,hi,q:quality.value};
      filterMsg.textContent='';makeView();syncTools();
    }),button('ล้างช่องนี้',()=>{delete V.filters[channel.value];loadFilter();makeView();syncTools();}));
    filters.append(filterRow,filterMsg);
    const chips=mk('div','gd-chips'),status=mk('output','gd-status'),stat=mk('div','gd-stat');
    const hint=mk('p','gd-hint','ค่าตามช่วงเวลา: ค่าเฉลี่ยของตัวอย่างที่มีค่า (รวมค่าติดธง); ฝนสะสม = อัตราฝน × ช่วงเวลาตัวอย่างตามสูตรเดิม (<1 ชม.) · ช่องว่างคือไม่มีค่า · Fault เป็นธงจากระบบเดิม ไม่ยืนยันความถูกต้อง');
    bar.append(heading,dates,second,filters,chips,status,hint);
    const scroll=mk('div','gd-scroll');scroll.tabIndex=0;const inner=mk('div','gd-inner'),hrow=mk('div','gd-hrow'),rowsEl=mk('div');
    inner.append(hrow,rowsEl);scroll.append(inner);wrap.append(bar,scroll,stat);pageData.append(wrap);
    const pop=mk('div','gd-cols');document.body.append(pop);
    const duplicate=grp(dat,'Data');btn(duplicate,'','Pick columns',()=>togglePop(colBtn),'choose columns');btn(duplicate,'','CSV',()=>csv(),'export filtered view');
    const save=()=>{try{localStorage.setItem(key(owner),JSON.stringify(V));}catch(e){status.title='ไม่สามารถบันทึกมุมมองในเบราว์เซอร์';}};
    function load(s){
      const base=fresh(s);let a;try{a=JSON.parse(localStorage.getItem(key(s.id))||'null');}catch{}
      V=Object.assign(base,a||{});if(![60,600,3600,21600,86400].includes(V.res))V.res=3600;
      if(![0,1,3,7,30,'custom'].includes(V.days))V.days=7;
      const names=all(s);V.cols=Array.isArray(V.cols)?[...new Set(V.cols.filter(n=>names.includes(n)))]:defaults(s);
      V.filters=Object.fromEntries(Object.entries(V.filters||{}).filter(([n,f])=>V.cols.includes(n)&&f&&[null,'number'].includes(f.lo===null?null:typeof f.lo)&&[null,'number'].includes(f.hi===null?null:typeof f.hi)&&['all','present','missing','flagged'].includes(f.q)));
      if(!V.cols.includes(V.sort))V.sort='time';V.dir=V.dir===1?1:-1;owner=s.id;
    }
    const tf=t=>new Date((t+ICT)*1000).toISOString().slice(0,16).replace('T',' ');
    const parse=s=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)?Date.parse(s+':00+07:00')/1000:NaN;
    function range(s){
      if(!s.n)return [NaN,NaN];
      const end=s.xs[s.n-1];return V.days==='custom'?[parse(V.from),parse(V.to)+59]:[V.days?end-V.days*86400:s.xs[0],end];
    }
    function syncTools(){
      const s=st();if(!s||!V)return;
      const [a,b]=range(s);period.value=String(V.days);res.value=String(V.res);
      from.value=V.days==='custom'?V.from:Number.isFinite(a)?tf(a).replace(' ','T'):'';
      to.value=V.days==='custom'?V.to:Number.isFinite(b)?tf(b).replace(' ','T'):'';
      from.disabled=to.disabled=period.value!=='custom';
      const options=(element,entries,wanted)=>{element.replaceChildren();entries.forEach(([v,t])=>element.add(new Option(t,v)));if(entries.some(e=>e[0]===wanted))element.value=wanted;};
      options(sort,[['time','เวลา'],...V.cols.map(n=>[n,label(n)])],V.sort);dir.value=String(V.dir);
      options(channel,V.cols.map(n=>[n,label(n)]),channel.value);loadFilter();
      colBtn.textContent='เลือกคอลัมน์ ('+V.cols.length+')';
      chips.replaceChildren();Object.entries(V.filters).forEach(([n,f])=>{const b=button(label(n)+' · '+[f.lo!==null?'≥ '+f.lo:'',f.hi!==null?'≤ '+f.hi:'',f.q!=='all'?quality.querySelector('option[value="'+f.q+'"]').textContent:''].filter(Boolean).join(' ')+' ×',()=>{delete V.filters[n];makeView();syncTools();});chips.append(b);});
    }
    function loadFilter(){const f=V.filters[channel.value]||{lo:null,hi:null,q:'all'};min.value=f.lo??'';max.value=f.hi??'';quality.value=f.q;filterMsg.textContent='';}
    channel.onchange=loadFilter;
    period.onchange=()=>{from.disabled=to.disabled=period.value!=='custom';};
    sort.onchange=()=>{V.sort=sort.value;makeView();};dir.onchange=()=>{V.dir=+dir.value;makeView();};
    function togglePop(b){
      if(!V)return;if(pop.classList.contains('show')){pop.classList.remove('show');return;}
      pop.replaceChildren();const search=input('gd-search','search');search.placeholder='ค้นหาชื่อช่องวัด';pop.append(search);
      const controls=mk('div','gd-controls'),list=mk('div','gd-pick-list');const s=st();
      const visible=()=>all(s).filter(n=>(n+' '+label(n)).toLowerCase().includes(search.value.toLowerCase()));
      const change=cols=>{V.cols=cols;Object.keys(V.filters).filter(n=>!cols.includes(n)).forEach(n=>delete V.filters[n]);if(V.sort!=='time'&&!cols.includes(V.sort))V.sort='time';rebuild();render();};
      controls.append(button('เลือกที่ค้นพบ',()=>change([...new Set([...V.cols,...visible()])])),button('ล้างที่ค้นพบ',()=>change(V.cols.filter(n=>!visible().includes(n)))),button('ปิด',()=>pop.classList.remove('show')));
      pop.append(controls,list);
      function render(){list.replaceChildren();const names=visible();const groups=[['น้ำฝน',n=>n.startsWith('rain')],['การเอียง',n=>n.startsWith('tilt')],['ความชื้นและอุณหภูมิดิน',n=>n.startsWith('soil_')],['อากาศ / อื่น ๆ',()=>true]];
        let used=new Set();groups.forEach(([g,test])=>{const ns=names.filter(n=>!used.has(n)&&test(n));if(!ns.length)return;list.append(mk('h4',null,g));ns.forEach(n=>{used.add(n);const l=mk('label'),cb=input('gd-col-'+n,'checkbox');cb.checked=V.cols.includes(n);cb.onchange=()=>change(cb.checked?[...V.cols,n]:V.cols.filter(x=>x!==n));l.append(cb,document.createTextNode(label(n)));list.append(l);});});}
      search.oninput=render;render();const r=b.getBoundingClientRect();pop.style.left=Math.max(8,Math.min(innerWidth-342,r.left))+'px';pop.style.top=Math.max(8,Math.min(innerHeight-280,r.bottom+6))+'px';pop.classList.add('show');
    }
    function lb(xs,v,n){let lo=0,hi=n;while(lo<hi){const m=(lo+hi)>>1;if(xs[m]<v)lo=m+1;else hi=m;}return lo;}
    function rebuild(){
      const s=st();if(!s)return;if(owner!==s.id){load(s);pop.classList.remove('show');}
      anchor=focus=null;problem='';values={};flags={};M=0;
      const [a,b]=range(s);
      if(!Number.isFinite(a)||!Number.isFinite(b)||a>b)problem='ช่วงเวลาไม่ถูกต้องหรือไม่มีข้อมูล';
      else if(s.n){
        const i0=lb(s.xs,a,s.n),i1=lb(s.xs,b+0.001,s.n),bucket=t=>Math.floor((t+ICT)/V.res)*V.res-ICT;
        if(i0<i1){
          b0=bucket(s.xs[i0]);M=Math.round((bucket(s.xs[i1-1])-b0)/V.res)+1;
          if(M>MAX_ROWS||M*Math.max(1,V.cols.length)>3000000){problem='ช่วงข้อมูลใหญ่เกินกำหนด ('+M.toLocaleString()+' ช่วงเวลา) · ลดช่วงเวลาหรือเลือกความละเอียดสูงขึ้น';M=0;}
          else for(const n of V.cols){
            const src=s.CH[n==='rain_mm'?'rainfall_rate':n],fault=s.FAULT?.[n==='rain_mm'?'rainfall_rate':n],v=new Float64Array(M),cnt=new Uint32Array(M),f=new Uint8Array(M);
            for(let i=i0;i<i1;i++){const k=Math.round((bucket(s.xs[i])-b0)/V.res),x=src[i];if(fault?.[i])f[k]=1;if(!Number.isFinite(x))continue;
              if(n==='rain_mm'){const dt=i?(s.xs[i]-s.xs[i-1])/3600:0;if(dt>0&&dt<1){v[k]+=x*dt;cnt[k]++;}}
              else{v[k]+=x;cnt[k]++;}}
            for(let k=0;k<M;k++)v[k]=cnt[k]?(n==='rain_mm'?v[k]:v[k]/cnt[k]):NaN;values[n]=v;flags[n]=f;
          }
        }
      }
      syncTools();makeView();
    }
    function makeView(){
      anchor=focus=null;rows=[];for(let k=0;k<M;k++){
        if(Object.entries(V.filters).every(([n,f])=>{const x=values[n]?.[k],flag=flags[n]?.[k];return (f.lo===null||x>=f.lo)&&(f.hi===null||x<=f.hi)&&(f.q==='all'||f.q==='missing'&&!Number.isFinite(x)||f.q==='present'&&Number.isFinite(x)&&!flag||f.q==='flagged'&&!!flag);}))rows.push(k);
      }
      if(V.sort==='time'){if(V.dir<0)rows.reverse();}
      else {const v=values[V.sort];rows.sort((a,b)=>{const x=v[a],y=v[b];return !Number.isFinite(x)?(!Number.isFinite(y)?b-a:1):!Number.isFinite(y)?-1:V.dir*(x-y)||b-a;});}
      status.textContent=problem||rows.length.toLocaleString()+' / '+M.toLocaleString()+' แถว · '+V.cols.length+' ช่อง'+(M?' · '+tf(b0)+' ถึง '+tf(b0+(M-1)*V.res)+' ICT (ต้นช่วง)':' · ไม่มีข้อมูลในช่วง');
      scroll.scrollTop=0;save();draw(true);
    }
    const fmt=n=>Number.isFinite(n)?String(+n.toFixed(5)):'';
    const selection=()=>anchor&&focus&&rows.length?{r1:Math.min(anchor.r,focus.r),r2:Math.max(anchor.r,focus.r),c1:Math.min(anchor.c,focus.c),c2:Math.max(anchor.c,focus.c)}:null;
    function draw(full){
      if(!V)return;const width=TW+CW*V.cols.length;
      if(full){hrow.replaceChildren();const headers=['time',...V.cols];headers.forEach((n,c)=>{const h=mk('div','gd-c'+(c===0?' gd-t':''), (c===0?'เวลา (ICT)':label(n))+(V.sort===n?(V.dir>0?' ↑':' ↓'):''));h.dataset.sort=n;h.title=c===0?'เรียงตามเวลา':label(n);hrow.append(h);});inner.style.width=hrow.style.width=width+'px';inner.style.height=(rows.length*RH+RH)+'px';}
      const first=Math.max(0,Math.floor(scroll.scrollTop/RH)-4),last=Math.min(rows.length,first+Math.ceil(scroll.clientHeight/RH)+9),frag=document.createDocumentFragment(),sel=selection();
      for(let p=first;p<last;p++){const k=rows[p],r=mk('div','gd-row');r.style.top=(RH+p*RH)+'px';r.append(mk('div','gd-c gd-t',tf(b0+k*V.res)));V.cols.forEach((n,c)=>{const x=values[n][k],f=flags[n][k],cell=mk('div','gd-c'+(f?' flt':'')+(!Number.isFinite(x)?' nan':'')+(sel&&p>=sel.r1&&p<=sel.r2&&c>=sel.c1&&c<=sel.c2?' sel':''),fmt(x)||(f?'—':'·'));cell.dataset.p=p;cell.dataset.c=c;if(f)cell.title='Fault flag';r.append(cell);});frag.append(r);}
      rowsEl.replaceChildren(frag);
      if(!sel)stat.textContent='แตะเซลล์เพื่อเลือก · Shift+คลิกเลือกช่วง · คลิกหัวตารางเพื่อเรียง';
      else if(sel.c1!==sel.c2)stat.textContent=(sel.r2-sel.r1+1)+' แถว × '+(sel.c2-sel.c1+1)+' ช่อง · ไม่รวม/เฉลี่ยค่าคนละช่องวัด';
      else {const n=V.cols[sel.c1];let count=0,sum=0,lo=Infinity,hi=-Infinity;for(let p=sel.r1;p<=sel.r2;p++){const x=values[n][rows[p]];if(Number.isFinite(x)){count++;sum+=x;lo=Math.min(lo,x);hi=Math.max(hi,x);}}
        stat.textContent=count?label(n)+' · Count '+count+' · Min '+fmt(lo)+' · Max '+fmt(hi)+' · Mean '+fmt(sum/count)+(n==='rain_mm'?' · Sum '+fmt(sum)+' mm':''):'ไม่มีค่าในส่วนที่เลือก';}
    }
    function copy(){
      const s=selection();if(!s)return say('เลือกเซลล์ก่อน','bad');const ns=V.cols.slice(s.c1,s.c2+1),lines=[['time_ict',...ns].join('\t')];for(let p=s.r1;p<=s.r2;p++){const k=rows[p];lines.push([tf(b0+k*V.res),...ns.map(n=>fmt(values[n][k]))].join('\t'));}
      const t=lines.join('\n');const done=()=>say('คัดลอก '+(lines.length-1)+' แถว','ok');const fallback=()=>{const a=mk('textarea');a.value=t;document.body.append(a);a.select();if(document.execCommand('copy'))done();else say('เบราว์เซอร์ไม่อนุญาตให้คัดลอก','bad');a.remove();};
      if(navigator.clipboard)navigator.clipboard.writeText(t).then(done,fallback);else fallback();
    }
    function csv(){
      if(problem)return say(problem,'bad');const ns=V.cols,lines=[['time_ict',...ns.flatMap(n=>[n,n+'__fault'])].join(',')];for(const k of rows)lines.push([tf(b0+k*V.res),...ns.flatMap(n=>[fmt(values[n][k]),flags[n][k]])].join(','));
      const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\n')],{type:'text/csv;charset=utf-8'})),a=mk('a');a.href=url;a.download='phangan_'+owner+'_'+V.res+'s_filtered.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
    }
    scroll.addEventListener('scroll',()=>draw(false));
    scroll.addEventListener('click',e=>{const h=e.target.closest('[data-sort]');if(h){const n=h.dataset.sort;if(n===V.sort)V.dir*=-1;else{V.sort=n;V.dir=n==='time'?-1:1;}syncTools();makeView();return;}const td=e.target.closest('[data-p]');if(!td)return;focus={r:+td.dataset.p,c:+td.dataset.c};if(!e.shiftKey||!anchor)anchor=focus;draw(false);});
    scroll.addEventListener('dblclick',e=>{const h=e.target.closest('[data-sort]');if(h&&V.cols.includes(h.dataset.sort)&&rows.length){const c=V.cols.indexOf(h.dataset.sort);anchor={r:0,c};focus={r:rows.length-1,c};draw(false);}});
    scroll.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'){e.preventDefault();copy();}});
    new ResizeObserver(()=>{if(dataOn)draw(false);}).observe(scroll);
    G={rebuild,copy,csv,colsPop:pop};
  }
