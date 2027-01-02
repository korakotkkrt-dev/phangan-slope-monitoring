"""Build dist/index.html and inject experimental V2 UI."""
import os, sys, hashlib
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
out = Path(ROOT) / "dist" / "index.html"
stamp, size = build_page(os.path.join(ROOT, "template", "index.template.html"), str(out))
js = ""  # Disable disconnected experimental menu; native ribbon handles navigation.
css = (Path(ROOT) / "ui" / "v2-responsive.css").read_text(encoding="utf-8")
html = out.read_text(encoding="utf-8")
# V2 revision 3: responsive styling for legacy dashboard and compact controls.
# Move the existing envelope to Current Status; preserve its own date controls.
def replace_once(old, new):
    global html
    assert html.count(old) == 1, "Unexpected template structure: " + old[:100]
    html = html.replace(old, new, 1)

replace_once("""if (activePage === 'overview'){
    document.querySelectorAll('.chart[data-section="' + activeStation + '"]').forEach(w => { w.style.display = 'none'; });
    return;
  }""", """if (activePage === 'overview'){
    document.querySelectorAll('.chart[data-section="' + activeStation + '"]').forEach(w => {
      w.style.display = w.id.endsWith('-rain-envelope') ? '' : 'none';
    });
    envelopeCharts.filter(c => c.section === activeStation).forEach(c => {
      if (c.wrap.clientWidth > 22) c.u.setSize({width:c.wrap.clientWidth-22,height:c.u.height});
    });
    return;
  }""")
# Keep historical envelope accessible under the existing rainfall analysis.
replace_once("const visibleReadingsCats = new Set(READINGS_CATEGORY_ORDER);",
             "const visibleReadingsCats = new Set(['rainfall', 'tilt']);")

# Data quality is distinct from the existing risk calculation. This is a
# diagnostic of the latest sample, not an engineering threshold or a correction.
replace_once("const WORDS = { ok: 'ปกติ · Normal', warn: 'เฝ้าระวัง · Watch', crit: 'วิกฤต · Critical', stale: 'ข้อมูลล่าช้า · Delayed' };", """const WORDS = { ok: 'ไม่พบค่าข้ามเกณฑ์เดิม', warn: 'เฝ้าระวัง · Watch', crit: 'วิกฤต · Critical', stale: 'ข้อมูลล่าช้า · Delayed' };
""")
# Quality holds the risk interpretation, never changes threshold arithmetic.
replace_once("const RISK_LABEL = { ok: 'normal', warn: 'watch', crit: 'critical' };", """const RISK_LABEL = { ok: 'ไม่พบค่าข้ามเกณฑ์เดิม', warn: 'watch', crit: 'critical' };
window.PSWDataQuality = function(id){
  const st=STATIONS.find(s=>s.id===id); if(!st||!st.n)return {flag:true,label:'ไม่มีข้อมูลให้ตรวจสอบ'};
  const t=st.xs[st.n-1], age=(Date.now()/1000-t)/3600;
  if(!Number.isFinite(t))return {flag:true,label:'ไม่มีเวลาข้อมูลล่าสุด'};
  const group=(rx)=>Object.keys(st.CH).filter(k=>rx.test(k)).map(k=>st.CH[k][st.n-1]);
  const tilt=group(/^tilt_\\d+(?:_[xy])?$/), temp=group(/^soil_temp_\\d+$/), soil=group(/^soil_moisture_\\d+$/);
  const zeros=a=>a.length>=2&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<0.00001);
  const same=a=>a.length>=2&&a.every(v=>Number.isFinite(v)&&Math.abs(v-a[0])<0.001);
  const repeated=zeros(tilt)&&zeros(temp)&&same(soil);
  if(age>24)return {flag:true,label:'ข้อมูลล่าช้า '+(age/24).toFixed(1)+' วัน · ไม่ทราบสถานะปัจจุบัน'};
  if(repeated)return {flag:true,label:'ค่าหลายช่องซ้ำ/เป็นศูนย์ · ควรตรวจสอบเซ็นเซอร์'};
  return {flag:false,label:'ยังต้องตรวจสอบคุณภาพข้อมูล · ไม่ใช่การรับรองความปลอดภัย'};
};""")
replace_once("  if (!healthHtml) healthHtml = '<div class=\"dg-ok\">all channels reporting, no fault flags or gaps in the last 24 h</div>';", """  const qualityReport=window.PSWDataQuality(st.id);
  if (qualityReport.flag) healthHtml += '<div class="dg-warn">'+esc(qualityReport.label)+'</div>';
  if (!healthHtml) healthHtml = '<div class="dg-ok">มีข้อมูลและไม่พบธง Fault/ช่วงขาดใน 24 ชม.ล่าสุดของชุดข้อมูล · ไม่ยืนยันความถูกต้อง</div>';""")
replace_once(": 'All sensors reporting.');", ": (qualityReport.flag ? qualityReport.label : 'มีข้อมูล · ยังต้องตรวจสอบความถูกต้อง'));")
replace_once("(criteriaEnabled ? '<span class=\"pill ' + stationRisk + '\">● ' + RISK_LABEL[stationRisk] + '</span>'", "(criteriaEnabled ? '<span class=\"pill ' + (stationRisk==='ok'&&window.PSWDataQuality(st.id).flag?'none':stationRisk) + '\">● ' + (stationRisk==='ok'&&window.PSWDataQuality(st.id).flag?'ตรวจสอบข้อมูลก่อนประเมิน':RISK_LABEL[stationRisk]) + '</span>'")
replace_once("const lv = d.delayed && d.level === 'ok' ? 'stale' : d.level;", "const lv = d.level === 'ok' && (d.delayed || window.PSWDataQuality(meta.id).flag) ? 'stale' : d.level;")
replace_once("WORDS[lv] + '</span></div>'", "(lv==='stale'?'ตรวจสอบข้อมูล':WORDS[lv]) + '</span></div>'")
replace_once("wrap.className = 'overview-wrap';", "wrap.className = 'overview-wrap' + (window.PSWDataQuality(st.id).flag ? ' dq-hold' : '');")
# Replace the existing data grid, preserving native navigation and export bridge.
begin="  function buildData(dat){"
end="  const helpEl = el('div'); helpEl.id = 'rb-help';"
assert html.count(begin)==1 and html.count(end)==1
i,j=html.index(begin),html.index(end)
assert i<j and "G = { rebuild: rebuild, copy: copy, csv: csv, colsPop: pop };" in html[i:j]
html=html[:i]+(Path(ROOT)/"ui"/"data-workspace.js").read_text(encoding="utf-8")+"\n"+html[j:]
css += "\n"+(Path(ROOT)/"ui"/"data-workspace.css").read_text(encoding="utf-8")
replace_once("    '<div class=\"hm-tiles\">' +", """    '<div class="hm-dq" role="status">' + window.PSWDataQuality(meta.id).label + '</div>' +
    '<div class="hm-tiles">' +""")

replace_once("rain24: dgRainWindow(st, T - 86400, T), rain1: dgRainWindow(st, T - 3600, T),", "rain24: dgRainWindow(st, T - 86400, T), rain72: dgRainWindow(st, T - 259200, T),")
replace_once("ฝน 1 ชม. · Rain 1 h", "ฝน 72 ชม. · Rain 72 h")
replace_once("fmt(d.rain1)", "fmt(d.rain72)")
# One responsive workflow shell over the legacy chart and table engine.
# Native adapter is injected only at a checked anchor; no risk formula or raw data edits.
replace_once("  function dataShow(){", """  window.PSWWorkspaceNative = {
    station(id){ activeStation=id; applyStation(); },
    page(id){
      if(id === 'data'){ dataShow(); showTab('Data'); }
      else { dataOff(); activePage=id; applyPage(); showTab('Home'); }
    },
    category(id,on){ if(on) visibleReadingsCats.add(id); else visibleReadingsCats.delete(id); renderReadingsToggles(); applyCategory(); },
    hasCategory(id){ return visibleReadingsCats.has(id); },
    analysisCategory(){ return activeCategory; },
    channels(id){const st=STATIONS.find(s=>s.id===id);return st?Object.keys(st.CH).filter(k=>/^(tilt_|soil_moisture_|soil_temp_|rainfall|wind_|air_|alarm)/.test(k)):[];},
    redraw(){charts.forEach(c=>c.u.redraw());},
    range(hours){
      const st=STATIONS.find(s=>s.id===activeStation);
      if(!st||!st.n)return;
      const end=st.xs[st.n-1], start=hours?Math.max(st.xs[0],end-hours*3600):st.xs[0];
      if(!(end>start))return;
      pushHistory(); window.__curX={min:start,max:end};
      charts.filter(c=>c.section===activeStation).forEach(c=>c.u.setScale('x',{min:start,max:end}));
    },
    resetView(){ if(dataOn){ G.rebuild(); } else goHome(); },
    info(id){ const st=STATIONS.find(s=>s.id===id);const t=st&&st.n?st.xs[st.n-1]:NaN;return {time:t,ageH:(Date.now()/1000-t)/3600}; },
    analysisControls(){
      const host=document.createElement('span');host.className='ws-segments';
      categoryBtns.forEach(({cat,btn})=>{
        const b=document.createElement('button');b.type='button';b.textContent=btn.textContent;b.setAttribute('aria-pressed',String(cat===activeCategory));
        b.onclick=()=>{activeCategory=cat;applyCategory();window.PSWWorkspace.refresh();};host.appendChild(b);
      });return host;
    }
  };
  function dataShow(){""")
# Maintenance markers on time-series only: a separate canvas overlay, never
# applied to raw readings or the rainfall-envelope coordinate plane.
replace_once("  drawHooks.push(drawNotesHook(spec));", """  drawHooks.push(drawNotesHook(spec));
  drawHooks.push(u=>window.PSWMaintenance?.draw(u,spec.section,primaryNames));""")
replace_once("  wrap.appendChild(apRow);", """  const advEnvelope=document.createElement('details');advEnvelope.className='ws-envelope-advanced';
  const advTitle=document.createElement('summary');advTitle.textContent='แกนกราฟและแก้ไขเกณฑ์เดิม (ขั้นสูง)';
  advEnvelope.append(advTitle,scaleRow,apRow);wrap.appendChild(advEnvelope);""")
css += "\n" + (Path(ROOT) / "ui" / "workspace.css").read_text(encoding="utf-8")
css += "\n" + (Path(ROOT) / "ui" / "maintenance.css").read_text(encoding="utf-8")
css += "\n" + (Path(ROOT) / "ui" / "ground-workspace.css").read_text(encoding="utf-8")
js += "\n" + (Path(ROOT) / "ui" / "maintenance.js").read_text(encoding="utf-8")
js += "\n" + (Path(ROOT) / "ui" / "terrain.js").read_text(encoding="utf-8")
# Official pinned GeoTIFF.js package; embedded, no runtime CDN or network source.
geo_bundle=(Path(ROOT)/"node_modules"/"geotiff"/"dist-browser"/"geotiff.js").read_bytes()
assert hashlib.sha256(geo_bundle).hexdigest()=="cb5c9731bfee1f8bff1728e54e4436ada81ea3258b178a3d6603c61b58d99e6c", "GeoTIFF bundle hash mismatch"
notices=(Path(ROOT)/"THIRD_PARTY_GEOTIFF_NOTICES.txt").read_text(encoding="utf-8")
js += "\n/*\n"+notices.replace("*/","* /").replace("</script","< /script")+"\n*/\n"+geo_bundle.decode("utf-8")+"\n"
js += "\n"+(Path(ROOT)/"ui"/"geotiff-dtm.js").read_text(encoding="utf-8")

js += "\n" + (Path(ROOT) / "ui" / "ground-workspace.js").read_text(encoding="utf-8")
js += "\n" + (Path(ROOT) / "ui" / "workspace.js").read_text(encoding="utf-8")

assert "</body>" in html
i = html.rindex("</body>")
out.write_text(html[:i] + "<style>\n" + css + "\n</style>\n<script>\n" + js + "\n</script>\n" + html[i:], encoding="utf-8")
print("built dist/index.html:", out.stat().st_size, "bytes; data up to", stamp, "ICT")
