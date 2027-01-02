"""Generate public synthetic QA fixtures with GDAL independently of JS reader.
Run /usr/bin/python3 qa/make_geotiff_fixtures.py (OSGeo GDAL + NumPy).
No actual survey data. File hashes and expected original grid orientation from
GDAL's readback, not from JS under test. Base64 text permits small fixtures in Git.
"""
import base64,hashlib,json,tempfile,pathlib
from osgeo import gdal,osr
import numpy as np
gdal.UseExceptions()
out={}
def fixture(key,epsg=32647,area='Area',transform=(452000,0.5,0,1070000,0,-0.5),bands=1,nodata=-9999,compression='DEFLATE',scale=None,tile=True,mask=False):
 with tempfile.TemporaryDirectory() as tmp:
  p=pathlib.Path(tmp)/'fixture.tif'
  nx,ny=17,13
  opts=['COMPRESS='+compression]+(['TILED=YES','BLOCKXSIZE=16','BLOCKYSIZE=16'] if tile else [])
  d=gdal.GetDriverByName('GTiff').Create(str(p),nx,ny,bands,gdal.GDT_Float32,opts)
  d.SetGeoTransform(transform)
  if epsg is not None:
   s=osr.SpatialReference();s.ImportFromEPSG(epsg);d.SetProjection(s.ExportToWkt())
  d.SetMetadataItem('AREA_OR_POINT',area)
  a=np.array([[20+0.25*x+.5*(ny-1-y)+1*(x>=8)+.5*((ny-1-y)>=7) for x in range(nx)] for y in range(ny)],dtype='float32')
  if nodata is not None:a[2,2]=nodata
  for b in range(1,bands+1):
   rb=d.GetRasterBand(b);rb.WriteArray(a+b-1)
   if nodata is not None:rb.SetNoDataValue(nodata)
   if scale is not None:rb.SetScale(scale)
   rb=None
  if mask:
   gdal.SetConfigOption('GDAL_TIFF_INTERNAL_MASK','YES');d.CreateMaskBand(gdal.GMF_PER_DATASET);mb=d.GetRasterBand(1).GetMaskBand();m=np.ones((ny,nx),dtype='uint8')*255;m[5,5]=0;mb.WriteArray(m);mb=None;gdal.SetConfigOption('GDAL_TIFF_INTERNAL_MASK',None)
  d.FlushCache();d=None
  ds=gdal.Open(str(p));gt=ds.GetGeoTransform();arr=ds.GetRasterBand(1).ReadAsArray()
  nd=ds.GetRasterBand(1).GetNoDataValue();valid=[None if (not np.isfinite(v) or (nd is not None and v==nd)) else float(v) for v in arr[::-1].ravel()]
  raw=p.read_bytes()
  out[key]={'name':f'QA_FIXTURE_{key}.tif','base64':base64.b64encode(raw).decode(),'sha256':hashlib.sha256(raw).hexdigest(),'nx':nx,'ny':ny,'expected':valid,'x0':gt[0]+.5*gt[1]+(ny-.5)*gt[2],'y0':gt[3]+.5*gt[4]+(ny-.5)*gt[5],'cell':gt[1],'epsg':epsg,'convention':area,'gdal_geotransform':list(gt)}
  ds=None
fixture('area')
fixture('point',area='Point',transform=(-120,2,0,-60,0,-2),compression='LZW',tile=False)
fixture('geographic',epsg=4326)
fixture('rectangle',transform=(100,1,0,200,0,-2))
fixture('rotated',transform=(100,1,.2,200,.2,-1))
fixture('multiband',bands=3)
fixture('scaled',scale=2)
fixture('mask',mask=True)
fixture('unknown',epsg=None)
fixture('feet',epsg=2263)
fixture('nonodata',nodata=None)
path=pathlib.Path(__file__).parent/'geotiff_fixtures.json';path.write_text(json.dumps(out,separators=(',',':'))+'\n')
print('GDAL',gdal.VersionInfo(),'fixtures',len(out),'bytes',path.stat().st_size)
