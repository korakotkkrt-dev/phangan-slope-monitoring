/* GeoTIFF.js 2.1.3, limited local DTM import. No network requests. */
(function(root){
'use strict';
const MAX_TIFF_BYTES=24*1024*1024,MAX_CELLS=4000000;
const fail=s=>{throw Error(s)};
function rawBytes(source){
 if(source instanceof ArrayBuffer)return new Uint8Array(source);
 if(ArrayBuffer.isView(source))return new Uint8Array(source.buffer,source.byteOffset,source.byteLength);
 fail('ไฟล์ TIFF ไม่ถูกต้อง');
}
function toBase64(source){
 const bytes=rawBytes(source);if(bytes.length>MAX_TIFF_BYTES)fail('GeoTIFF เกิน 24 MB');
 let result=''; // chunk at a multiple of 3, no padding between chunks
 for(let i=0;i<bytes.length;i+=24576)result+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
 return result;
}
function fromBase64(s){
 if(typeof s!=='string'||s.length===0||s.length>Math.ceil(MAX_TIFF_BYTES/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))fail('ข้อมูล TIFF base64 ไม่ถูกต้องหรือเกินขนาด');
 const b=atob(s),out=new Uint8Array(b.length);for(let i=0;i<b.length;i++)out[i]=b.charCodeAt(i);
 if(out.length>MAX_TIFF_BYTES)fail('GeoTIFF เกิน 24 MB');
 return out;
}
async function read(source,metadata,api=root.GeoTIFF){
 if(!api?.fromArrayBuffer)fail('GeoTIFF reader ไม่พร้อม');
 const b=rawBytes(source);
 if(!b.length||b.length>MAX_TIFF_BYTES)fail('GeoTIFF เกิน 24 MB หรือไฟล์ว่าง');
 if(!metadata?.groundConfirmed||metadata.horizontalUnit!=='m'||metadata.verticalUnit!=='m'||!String(metadata.verticalDatum||'').trim()||String(metadata.verticalDatum).toUpperCase()==='UNSPECIFIED')fail('ยืนยันว่าเป็น DTM ภาคพื้นดินและระดับอ้างอิงเป็นเมตรก่อน');
 if(/(?:^|[_.\s-])(dsm|orthophoto|ortho)(?:[_.\s-]|$)/i.test(metadata.name||''))fail('ไฟล์ชื่อ DSM หรือ orthophoto ไม่ใช่ DTM');
 const tiff=await api.fromArrayBuffer(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 const count=await tiff.getImageCount();if(count<1||count>16)fail('จำนวนภาพใน GeoTIFF ไม่รองรับ');
 const im=await tiff.getImage(0),d=im.getFileDirectory(),keys=im.getGeoKeys()||{};
 const nx=im.getWidth(),ny=im.getHeight();
 if(!Number.isInteger(nx)||!Number.isInteger(ny)||nx<2||ny<2||nx*ny>MAX_CELLS)fail('ขนาด GeoTIFF เกิน 4 ล้านเซลล์ หรือเล็กเกินไป');
 if(im.getSamplesPerPixel()!==1||![0,1].includes(d.PhotometricInterpretation??1))fail('GeoTIFF ต้องเป็น raster ระดับ 1 แถบ ไม่ใช่ RGB/ภาพถ่าย');
 if(![1,5,8,32946].includes(d.Compression??1))fail('รองรับ GeoTIFF แบบ uncompressed, LZW หรือ DEFLATE เท่านั้น');
 const tileW=d.TileWidth??nx,tileH=d.TileLength??Math.min(ny,d.RowsPerStrip??ny);
 if(!Number.isInteger(tileW)||!Number.isInteger(tileH)||tileW<=0||tileH<=0||tileW*tileH>MAX_CELLS)fail('ขนาด strip/tile TIFF เกินขีดจำกัด');
 if(![1,2,3].includes(d.SampleFormat?.[0]??1)||![8,16,32,64].includes(d.BitsPerSample?.[0]??0))fail('ชนิดข้อมูลระดับ TIFF ยังไม่รองรับ');
 if((d.Orientation??1)!==1||d.ModelTransformation)fail('รองรับเฉพาะ north-up ไม่หมุนและไม่เอียง');
 if((d.NewSubfileType??0)!==0||d.SubIFDs)fail('ไม่รองรับภาพ mask หรือ SubIFD ที่ไม่ทราบชนิด');
 // Only ordinary reduced-resolution overviews allowed. Never ignore a mask.
 for(let i=1;i<count;i++){const q=await tiff.getImage(i),f=q.getFileDirectory();if((f.NewSubfileType??0)!==1||q.getWidth()>nx||q.getHeight()>ny)fail('GeoTIFF มี mask/หลายแถบภาพที่ยังไม่รองรับ');}
 const epsg=keys.ProjectedCSTypeGeoKey;
 if(keys.GTModelTypeGeoKey!==1||!Number.isInteger(epsg)||epsg<=0||epsg===32767||keys.ProjLinearUnitsGeoKey!==9001)fail('GeoTIFF ต้องมี projected EPSG และหน่วยราบเป็นเมตร (ไม่ใช่องศาหรือฟุต)');
 const requested=/^EPSG\s*:\s*(\d+)$/i.exec(String(metadata.crs||'').trim());
 if(!requested||Number(requested[1])!==epsg)fail('EPSG ในไฟล์ '+epsg+' ไม่ตรงกับ CRS ที่ระบุ');
 if(keys.VerticalUnitsGeoKey!==undefined&&keys.VerticalUnitsGeoKey!==9001)fail('ระดับใน GeoTIFF ไม่ใช่เมตร');
 const embeddedVertical=keys.VerticalCSTypeGeoKey??keys.VerticalGeoKey;
 const dv=/^EPSG\s*:\s*(\d+)$/i.exec(String(metadata.verticalDatum).trim());
 if(embeddedVertical&&embeddedVertical!==32767&&(!dv||Number(dv[1])!==embeddedVertical))fail('ไฟล์มี vertical CRS EPSG:'+embeddedVertical+' ต้องระบุตรงกัน');
 const convention=keys.GTRasterTypeGeoKey;
 if(convention!==1&&convention!==2)fail('ไม่พบ PixelIsArea/PixelIsPoint ที่ตรวจสอบได้');
 const tie=Array.from(d.ModelTiepoint||[]),scale=Array.from(d.ModelPixelScale||[]);
 if(tie.length!==6||scale.length!==3||!tie.every(Number.isFinite)||!scale.every(Number.isFinite)||tie[0]!==0||tie[1]!==0||tie[2]!==0||scale[0]<=0||scale[1]<=0||Math.abs(scale[0]-scale[1])>1e-9*Math.max(scale[0],scale[1]))fail('รองรับเฉพาะ square-pixel GeoTIFF ที่มี origin ชัดเจน');
 const cell=scale[0],area=convention===1;
 const x0=tie[3]+(area?cell/2:0),y0=tie[4]-(ny-1+(area?.5:0))*cell;
 const tag=String(d.GDAL_METADATA||'');
 // Scale/offset/mask or units cannot be silently ignored.
 const md=[im.getGDALMetadata(),im.getGDALMetadata(0)].filter(Boolean);
 for(const m of md){for(const [k,v] of Object.entries(m)){
  const key=k.toUpperCase();if(key==='SCALE'&&Number(v)!==1||key==='OFFSET'&&Number(v)!==0)fail('ไฟล์มี scale/offset ต้องแปลงระดับจริงก่อน');
  if(/^(UNITTYPE|UNIT|UNITS)$/.test(key)&&!/^(m|metre|meter|metres|meters)$/i.test(v))fail('หน่วยระดับที่ฝังใน GeoTIFF ไม่ใช่เมตร');
 }}
 if(/(?:name|role)=["'](?:mask|scale|offset)["']/i.test(tag)&&md.length===0)fail('metadata scale/offset/mask ไม่รองรับ');
 const nd=im.getGDALNoData();if(nd!==null&&!Number.isFinite(nd)&&!Number.isNaN(nd))fail('NoData ไม่รองรับ');
 const raster=await im.readRasters({samples:[0],interleave:true});if(raster.length!==nx*ny)fail('จำนวนเซลล์ TIFF ไม่ตรง');
 const z=new Float64Array(nx*ny);let valid=0;
 const sentinel=raster instanceof Float32Array&&Number.isFinite(nd)&&nd!==null?Math.fround(nd):nd;
 for(let r=0;r<ny;r++)for(let c=0;c<nx;c++){
  const e=Number(raster[r*nx+c]),i=(ny-1-r)*nx+c;
  if(Number.isNaN(e)||e===sentinel){z[i]=NaN;continue;}if(!Number.isFinite(e))fail('ระดับ TIFF ไม่เป็นจำนวนจำกัด');z[i]=e;valid++;
 }
 if(!valid)fail('ไม่มีระดับดินจริงใน GeoTIFF');
 return {schema:1,nx,ny,cell,x0,y0,z,nodata:nd,valid,sourceConvention:area?'PixelIsArea':'PixelIsPoint',crs:'EPSG:'+epsg,verticalDatum:String(metadata.verticalDatum),horizontalUnit:'m',verticalUnit:'m',name:String(metadata.name||'GeoTIFF DTM'),sourceKind:'GeoTIFF DTM raster',geoMetadata:{epsg,embeddedVertical:embeddedVertical??null,linearUnits:keys.ProjLinearUnitsGeoKey,rasterType:convention,tiePoint:tie,pixelScale:scale,overviewCount:count-1}};
}
const api={read,toBase64,fromBase64,MAX_TIFF_BYTES};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PSWGeoTIFF=api;
})(typeof window==='object'?window:globalThis);
