const a=require('node:assert/strict');
const T=require('../ui/terrain.js');
// Synthetic QA surface only, never represented as a measured GGS site.
const asc='ncols 3\nnrows 3\nxllcorner 100\nyllcorner 200\ncellsize 2\nNODATA_value -9999\n7 9 11\n3 5 7\n-1 1 3';
const g=T.parseAsc(asc,{crs:'EPSG:32647',verticalDatum:'QA datum',horizontalUnit:'m',verticalUnit:'m'});
a.equal(g.x0,101);a.equal(g.y0,201);a.equal(T.sample(g,101,201),-1);a.equal(T.sample(g,105,205),11);a.equal(T.sample(g,102,202),2);
a.equal(T.mesh(g).triangles.length/3,8);
const pyramid=T.parseAsc('ncols 2\nnrows 2\nxllcenter 0\nyllcenter 0\ncellsize 1\n0 4\n0 0');
a.equal(T.sample(pyramid,.5,.5),2); // Same SW–NE triangulation, not bilinear 1
const center=T.parseAsc(asc.replace('xllcorner 100','xllcenter 101').replace('yllcorner 200','yllcenter 201'));
a.deepEqual([...center.z],[...g.z]);a.equal(center.x0,g.x0);
const hole=T.parseAsc(asc.replace('3 5 7','3 -9999 7'));
a.ok(Number.isNaN(T.sample(hole,103,203)));a.equal(T.mesh(hole,2).triangles.length,0);
const changed=T.derive(g,[{col:1,row:1,value:8,reason:'QA'}]);
a.equal(changed.z[4],8);a.equal(g.z[4],5);a.equal(changed.audit[0].before,5);
a.throws(()=>T.derive(hole,[{col:1,row:1,value:8,reason:'QA'}]),/NoData/);
const sensor={station:'st1',instrumentId:'fixture',installationId:'I1',crs:g.crs,verticalDatum:g.verticalDatum,x:103,y:203,depthBelowGround:0.3};
a.equal(T.placement(g,sensor).sensorZ,4.7);
a.equal(T.placement(g,{...sensor,measuredZ:6}).sensorZ,6);
a.throws(()=>T.placement({...g,horizontalUnit:'degree'},sensor),/metres/);
a.throws(()=>T.placement(g,{...sensor,crs:'EPSG:4326'}),/coordinate/);
a.throws(()=>T.placement(center,sensor),/Confirm/);
a.throws(()=>T.parseAsc(asc.replace('7 9 11','7 9')),/Column count/);
console.log('PASS ASC corner/center, north-south row orientation, NoData, interpolation, immutable edit, sensor depth and CRS');
