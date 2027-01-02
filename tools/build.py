"""Build dist/index.html and inject experimental V2 UI."""
import os, sys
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
css += "\n" + (Path(ROOT) / "ui" / "workspace.css").read_text(encoding="utf-8")
js += "\n" + (Path(ROOT) / "ui" / "workspace.js").read_text(encoding="utf-8")

assert "</body>" in html
i = html.rindex("</body>")
out.write_text(html[:i] + "<style>\n" + css + "\n</style>\n<script>\n" + js + "\n</script>\n" + html[i:], encoding="utf-8")
print("built dist/index.html:", out.stat().st_size, "bytes; data up to", stamp, "ICT")
