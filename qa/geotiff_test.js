const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const T=require('../ui/terrain.js'),G=require('../ui/geotiff-dtm.js'),fixtures=JSON.parse(fs.readFileSync(__dirname+'/geotiff_fixtures.json','utf8'));
(async()=>{
const reader=await import('geotiff');
const md=(f,e=f.epsg)=>({name:f.name,crs:'EPSG:'+e,verticalDatum:'QA datum, not a surveyed site',horizontalUnit:'m',verticalUnit:'m',groundConfirmed:true});
for(const key of ['area','point','nonodata']){
 const f=fixtures[key],bytes=G.fromBase64(f.base64);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),f.sha256);
 assert.equal(G.toBase64(bytes),f.base64);
 const grid=await G.read(bytes,md(f),reader);
 assert.equal(grid.nx,f.nx);assert.equal(grid.ny,f.ny);assert.equal(grid.x0,f.x0);assert.equal(grid.y0,f.y0);assert.equal(grid.cell,f.cell);
 assert.equal(grid.sourceConvention,'PixelIs'+f.convention);
 assert.deepEqual(Array.from(grid.z,v=>Number.isNaN(v)?null:v),f.expected);
 assert.equal(grid.valid,f.expected.filter(v=>v!==null).length);
 for(let j=0;j<grid.ny;j++)for(let i=0;i<grid.nx;i++){
  const v=T.sample(grid,grid.x0+i*grid.cell,grid.y0+j*grid.cell);
  const expected=f.expected[j*grid.nx+i];assert.equal(Number.isNaN(v)?null:v,expected);
 }
 if(key!=='nonodata'){const k=(grid.ny-1-2)*grid.nx+2;assert.ok(Number.isNaN(grid.z[k]));assert.throws(()=>T.derive(grid,[{col:2,row:grid.ny-3,value:0,reason:'test'}]),/NoData/);}
 console.log('PASS GDAL exact',key,grid.nx*grid.ny,'centres, SHA-256, orientation, sample');
}
for(const key of ['geographic','rectangle','rotated','multiband','scaled','mask','unknown','feet']){
 const f=fixtures[key];await assert.rejects(G.read(G.fromBase64(f.base64),md(f),reader));console.log('PASS rejected',key);
}
const f=fixtures.area,b=G.fromBase64(f.base64);
await assert.rejects(G.read(b,md(f,32648),reader),/EPSG/);
await assert.rejects(G.read(b,{...md(f),groundConfirmed:false},reader),/DTM/);
await assert.rejects(G.read(b,{...md(f),name:'dsm.tif'},reader),/DSM/);
assert.throws(()=>G.fromBase64('!bad'),/base64/);
const long=Uint8Array.from({length:100027},(_,i)=>i%251);assert.deepEqual(G.fromBase64(G.toBase64(long)),long);
console.log('PASS reject mismatched EPSG, unconfirmed DTM, DSM filename, corrupt base64; lossless chunked binary');
})().catch(e=>{console.error(e);process.exit(1)});
