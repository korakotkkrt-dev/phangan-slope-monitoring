/* Ground-model core for local-only survey imports. Preview topology is
   independent of geotechnical solver and never changes original elevations. */
(function(root){
  'use strict';
  const int=(x,n)=>{const v=Number(x);if(!Number.isInteger(v)||v<1)throw Error('Invalid '+n);return v;};
  const finite=(x,n)=>{const v=Number(x);if(!Number.isFinite(v))throw Error('Invalid '+n);return v;};
  function parseAsc(text,metadata={}){
    const lines=String(text).trim().split(/\r?\n/).filter(x=>x.trim());
    const header={};let r=0;
    const allowed=/^(ncols|nrows|xllcorner|xllcenter|yllcorner|yllcenter|cellsize|nodata_value)$/i;
    for(;r<lines.length;r++){const [k,v,...more]=lines[r].trim().split(/\s+/);if(!allowed.test(k))break;if(more.length||v===undefined||Object.hasOwn(header,k.toLowerCase()))throw Error('Invalid or duplicate header '+k);header[k.toLowerCase()]=v;}
    const nx=int(header.ncols,'ncols'),ny=int(header.nrows,'nrows'),cell=finite(header.cellsize,'cellsize');
    if(cell<=0||nx*ny>4000000)throw Error('Grid size or cell spacing outside preview limits');
    const xc=Object.hasOwn(header,'xllcenter'),yc=Object.hasOwn(header,'yllcenter');
    if(xc===Object.hasOwn(header,'xllcorner')||yc===Object.hasOwn(header,'yllcorner')||xc!==yc)throw Error('Coordinate header must use matching corner or center convention');
    const x=finite(xc?header.xllcenter:header.xllcorner,'xll'),y=finite(yc?header.yllcenter:header.yllcorner,'yll');
    const x0=x+(xc?0:cell/2),y0=y+(yc?0:cell/2);
    const nodata=header.nodata_value===undefined?-9999:finite(header.nodata_value,'nodata_value');
    if(lines.length-r!==ny)throw Error('Row count does not match ASC header');
    const z=new Float64Array(nx*ny);let valid=0;
    for(let row=0;row<ny;row++){
      const vals=lines[r+row].trim().split(/\s+/);if(vals.length!==nx)throw Error('Column count differs at row '+(row+1));
      vals.forEach((v,col)=>{const f=finite(v,'elevation');z[(ny-1-row)*nx+col]=f===nodata?NaN:f;if(f!==nodata)valid++;});
    }
    if(!valid)throw Error('No valid elevation cells');
    return {schema:1,nx,ny,cell,x0,y0,z,nodata,valid,sourceConvention:xc?'center':'corner',crs:String(metadata.crs||'UNSPECIFIED'),verticalDatum:String(metadata.verticalDatum||'UNSPECIFIED'),horizontalUnit:String(metadata.horizontalUnit||'UNSPECIFIED'),verticalUnit:String(metadata.verticalUnit||'UNSPECIFIED'),name:String(metadata.name||'Survey ASC'),sourceKind:'DTM raster'};
  }
  function sample(g,x,y){
    const a=(x-g.x0)/g.cell,b=(y-g.y0)/g.cell;
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0||a>g.nx-1||b>g.ny-1)return NaN;
    const i=Math.min(Math.floor(a),g.nx-1),j=Math.min(Math.floor(b),g.ny-1),i1=Math.min(i+1,g.nx-1),j1=Math.min(j+1,g.ny-1),u=a-i,v=b-j;
    const a0=g.z[j*g.nx+i],b0=g.z[j*g.nx+i1],c0=g.z[j1*g.nx+i1],d0=g.z[j1*g.nx+i];
    // Exact grid nodes/edges are sampled directly; interior uses the same
    // SW–NE diagonal as the full-resolution preview mesh. NoData holes are not bridged.
    if(u===0&&v===0)return a0;
    if(u===0)return Number.isFinite(a0)&&Number.isFinite(d0)?a0*(1-v)+d0*v:NaN;
    if(v===0)return Number.isFinite(a0)&&Number.isFinite(b0)?a0*(1-u)+b0*u:NaN;
    if(![a0,b0,c0,d0].every(Number.isFinite))return NaN;
    return v<=u?a0*(1-u)+b0*(u-v)+c0*v:a0*(1-v)+c0*u+d0*(v-u);
  }
  function mesh(g,stride=1){
    stride=int(stride,'preview stride');const ix=[],iy=[];
    for(let k=0;k<g.nx;k+=stride)ix.push(k);if(ix.at(-1)!==g.nx-1)ix.push(g.nx-1);
    for(let k=0;k<g.ny;k+=stride)iy.push(k);if(iy.at(-1)!==g.ny-1)iy.push(g.ny-1);
    const positions=[],triangles=[];
    const map=new Map();
    function point(i,j){const k=j*g.nx+i,z=g.z[k];if(!Number.isFinite(z))return -1;if(map.has(k))return map.get(k);const n=positions.length/3;positions.push(g.x0+i*g.cell,g.y0+j*g.cell,z);map.set(k,n);return n;}
    for(let j=0;j<iy.length-1;j++)for(let i=0;i<ix.length-1;i++){
      const a=ix[i],b=ix[i+1],c=iy[j],d=iy[j+1];
      // Never bridge a missing cell when decimating.
      let complete=true;for(let y=c;y<=d&&complete;y++)for(let x=a;x<=b;x++)if(!Number.isFinite(g.z[y*g.nx+x])){complete=false;break;}
      if(!complete)continue;
      const v=[point(a,c),point(b,c),point(b,d),point(a,d)];triangles.push(v[0],v[1],v[2],v[0],v[2],v[3]);
    }
    return {positions,triangles,stride,previewOnly:stride!==1,sourceConvention:g.sourceConvention};
  }
  function derive(g,edits){
    const z=g.z.slice(),audit=[];
    for(const {col,row,value,reason} of edits){
      if(!Number.isInteger(col)||!Number.isInteger(row)||col<0||row<0||col>=g.nx||row>=g.ny||!Number.isFinite(value)||!String(reason||'').trim())throw Error('Invalid terrain edit; explicit reason required');
      const k=row*g.nx+col;if(!Number.isFinite(z[k]))throw Error('NoData interpolation requires separate workflow');
      audit.push({col,row,before:z[k],after:value,reason:String(reason)});z[k]=value;
    }
    return {...g,z,derived:true,audit};
  }
  function placement(grid,p){
    if(grid.crs==='UNSPECIFIED'||grid.verticalDatum==='UNSPECIFIED')throw Error('Confirm survey CRS and vertical datum before placing sensors');
    if(p.crs!==grid.crs||p.verticalDatum!==grid.verticalDatum)throw Error('Sensor and surface coordinate reference must match');
    if(grid.horizontalUnit!=='m'||grid.verticalUnit!=='m')throw Error('Confirm projected horizontal and elevation units in metres');
    const ground=sample(grid,p.x,p.y);if(!Number.isFinite(ground))throw Error('Outside valid survey or NoData');
    if(!p.installationId||!p.instrumentId||!p.station)throw Error('Station, instrument and installation identity are required');
    if(p.measuredZ!==undefined&&String(p.measuredZ).trim()!==''){const z=finite(p.measuredZ,'surveyed elevation');return {...p,groundZ:ground,sensorZ:z,zSource:'surveyed sensor elevation'};}
    if(p.depthBelowGround===undefined||String(p.depthBelowGround).trim()==='')throw Error('Enter measured depth or surveyed elevation');
    const depth=finite(p.depthBelowGround,'depth');if(depth<0)throw Error('Depth below ground must be non-negative');
    return {...p,groundZ:ground,sensorZ:ground-depth,zSource:'DTM plus measured depth'};
  }
  const api={parseAsc,sample,mesh,derive,placement};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PSWTerrain=api;
})(typeof window==='object'?window:globalThis);
