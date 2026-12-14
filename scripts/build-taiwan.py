#!/usr/bin/env python3
"""Build a static Taiwan/islands flyover from public Sentinel-2 and terrain tiles.

Build-time downloads only. Runtime assets are all same-origin. Source imagery is
cached outside the repository; every selected acquisition is recorded.
Requires rasterio, NumPy, Pillow and requests.
"""
import argparse
import concurrent.futures as cf
import hashlib
import json
import math
import time
from pathlib import Path

import numpy as np
from PIL import Image
import requests
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.warp import reproject

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = dict(w=118.05, e=122.25, s=21.75, n=26.5)
COLS, ROWS, FINE = 16, 24, 256
W, H = COLS * FINE + 1, ROWS * FINE + 1
SEARCH = 'https://earth-search.aws.element84.com/v1/search'
DEM_ROOT = 'https://copernicus-dem-30m.s3.amazonaws.com/'
DEM_CREDIT = ('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and '
              '© Airbus Defence and Space GmbH 2014-2018 provided under '
              'COPERNICUS by the European Union and ESA; all rights reserved.')


def get(url, path):
    if path.exists() and path.stat().st_size:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(4):
        try:
            response = requests.get(url, timeout=90)
            response.raise_for_status()
            temp = path.with_suffix(path.suffix + '.part')
            temp.write_bytes(response.content)
            temp.replace(path)
            return path
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(attempt + 1)


def terrain(cache):
    target = cache / 'height-copdem.npy'
    if target.exists():
        return np.load(target)
    b = BOUNDS
    available=set(get(DEM_ROOT+'tileList.txt',cache/'copdem-tile-list.txt').read_text().split())
    jobs=[]
    for lat in range(math.floor(b['s']),math.ceil(b['n'])):
        for lon in range(math.floor(b['w']),math.ceil(b['e'])):
            name=f'Copernicus_DSM_COG_10_N{lat:02}_00_E{lon:03}_00_DEM'
            if name in available:
                jobs.append(name)
    def download(name):
        path=cache/(name+'-90m.tif')
        if not path.exists():
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY='3'):
                with rasterio.open(DEM_ROOT+name+'/'+name+'.tif') as src:
                    image=src.read(1,out_shape=(1200,1200),resampling=Resampling.average)
                    transform=src.transform*src.transform.scale(src.width/1200,src.height/1200)
                    with rasterio.open(path,'w',driver='GTiff',width=1200,height=1200,count=1,
                                       dtype='float32',crs=src.crs,transform=transform,compress='DEFLATE') as dst:
                        dst.write(image,1)
        print('DEM '+name,flush=True)
        return path
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        paths=list(pool.map(download,jobs))
    height=np.zeros((H,W),dtype=np.float32)
    dx=(b['e']-b['w'])/(W-1);dy=(b['n']-b['s'])/(H-1)
    transform=from_bounds(b['w']-dx/2,b['s']-dy/2,b['e']+dx/2,b['n']+dy/2,W,H)
    for path in paths:
        with rasterio.open(path) as src:
            reproject(source=rasterio.band(src,1),destination=height,src_crs=src.crs,src_transform=src.transform,
                      dst_crs='EPSG:4326',dst_transform=transform,init_dest_nodata=False,
                      resampling=Resampling.bilinear,num_threads=2)
    np.maximum(height, 0, out=height)
    np.save(target, height)
    (cache/'terrain-sources.json').write_text(json.dumps([DEM_ROOT+n+'/'+n+'.tif' for n in jobs],indent=2))
    return height


def scenes(cache):
    target = cache / 'scenes-v4.json'
    if target.exists():
        return json.loads(target.read_text(encoding='utf-8'))
    # Sampling land/corridor points finds actual intersecting acquisitions,
    # rather than accepting a mostly-sea STAC bbox with zero cloud cover.
    points = [(x,y) for x in (120.15,120.65,121.15,121.65,122.0)
              for y in (22.0,22.55,23.1,23.65,24.2,24.75,25.25)]
    points += [(119.5,23.55),(118.35,24.45),(119.95,26.15),(120.5,26.35),
               (121.55,22.04),(121.50,22.00),(121.60,22.08),(121.48,22.67),(119.321,23.402)]
    selected = {}
    jobs=[(lon,lat,None) for lon,lat in points]
    # Explicit neighbours close the UTM-zone swath gap, southern Penghu and
    # Juguang. One lowest-cloud acquisition at each coarse point misses these.
    jobs += [(121.028,23.623,'MGRS-51QTG'),(119.43,23.21,'MGRS-50QQL'),
             (119.956,25.968,'MGRS-50RQP')]
    for lon, lat, required_grid in jobs:
        query = {'collections':['sentinel-2-l2a'],
                 'intersects':{'type':'Point','coordinates':[lon,lat]},
                 'datetime':'2023-01-01T00:00:00Z/2026-12-14T00:00:00Z',
                 'query':{'eo:cloud_cover':{'lt':15}}, 'limit':5 if required_grid else 1,
                 'sortby':[{'field':'properties.eo:cloud_cover','direction':'asc'}]}
        if required_grid:
            query['query']['grid:code']={'eq':required_grid}
        response = requests.post(SEARCH, json=query, timeout=90)
        response.raise_for_status()
        for scene in response.json()['features']:
            grid = scene['properties'].get('grid:code', scene['id'])
            # A zero-cloud partial swath can intersect one corner of an island
            # while leaving its centre nodata. Prefer full grid coverage.
            def area(item):
                w,s,e,n=item['bbox']
                return (e-w)*(n-s)
            if grid not in selected or area(scene)>area(selected[grid])+0.01:
                selected[grid]=scene
    result = list(selected.values())
    target.write_text(json.dumps(result), encoding='utf-8')
    print(f'Selected {len(result)} Sentinel-2 acquisitions', flush=True)
    return result


def imagery(cache, selected):
    target = cache / 'imagery-16384-v4.tif'
    if target.exists():
        return target
    # About 25–30 m on the full region; near-camera tiles use the original
    # sampled mosaic, never a generated or illustrated image.
    width, height = 16384, 24576
    b = BOUNDS
    transform = from_bounds(b['w'],b['s'],b['e'],b['n'],width,height)
    mosaic = np.zeros((3,height,width), dtype=np.uint8)
    for number, scene in enumerate(selected, 1):
        cached = cache / (scene['id'] + '.tif')
        if not cached.exists():
            url = scene['assets']['visual']['href']
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='3'):
                with rasterio.open(url) as src:
                    image = src.read(out_shape=(3,4096,4096), resampling=Resampling.bilinear)
                    t = src.transform * src.transform.scale(src.width/4096,src.height/4096)
                    with rasterio.open(cached,'w',driver='GTiff',width=4096,height=4096,count=3,
                                       dtype='uint8',crs=src.crs,transform=t,compress='JPEG',photometric='YCBCR') as dst:
                        dst.write(image)
        with rasterio.open(cached) as src:
            for band in range(3):
                reproject(source=rasterio.band(src,band+1),destination=mosaic[band],
                          src_transform=src.transform,src_crs=src.crs,src_nodata=0,
                          dst_transform=transform,dst_crs='EPSG:4326',
                          init_dest_nodata=False,resampling=Resampling.bilinear,num_threads=2)
        print(f'Imagery {number}/{len(selected)}: {scene["id"]}', flush=True)
    with rasterio.open(target,'w',driver='GTiff',width=width,height=height,count=3,
                       dtype='uint8',crs='EPSG:4326',transform=transform,compress='JPEG',photometric='YCBCR') as dst:
        dst.write(mosaic)
    return target


def save_height(array, path):
    dm = np.clip(np.rint(array*10),0,65535).astype(np.uint16)
    rgb = np.zeros((*dm.shape,3),dtype=np.uint8)
    rgb[...,0],rgb[...,1] = dm >> 8,dm & 255
    Image.fromarray(rgb).save(path,optimize=True)


def build(cache, out):
    cache.mkdir(parents=True,exist_ok=True)
    out.mkdir(parents=True,exist_ok=True)
    height = terrain(cache)
    selected = scenes(cache)
    photo_path = imagery(cache,selected)
    with rasterio.open(photo_path) as src:
        photo = Image.fromarray(src.read().transpose(1,2,0))
    save_height(height[::8,::8],out/'parent-height.png')
    photo.resize((1536,2304),Image.Resampling.LANCZOS).save(out/'parent-map.jpg',quality=83,optimize=True)
    photo.resize((512,768),Image.Resampling.LANCZOS).save(out/'outer-map.jpg',quality=80,optimize=True)
    index = {'parentHeight':'parent-height.png','parentMap':'parent-map.jpg','outerMap':'outer-map.jpg',
             'cols':COLS,'rows':ROWS,'detailRatio':8,'detailDistance':45000,'tiles':[]}
    for r in range(ROWS):
        for c in range(COLS):
            x,y = c*FINE,r*FINE
            h = height[y:y+FINE+1,x:x+FINE+1]
            # Pure sea needs no detail job. Parent sea remains available.
            if np.max(h) < 2:
                continue
            name=f'r{r}c{c}'
            save_height(h,out/(name+'-height.png'))
            rect=(c*photo.width/COLS,r*photo.height/ROWS,
                  (c+1)*photo.width/COLS,(r+1)*photo.height/ROWS)
            image=photo.resize((1024,1024),Image.Resampling.LANCZOS,box=rect)
            image.save(out/(name+'-map.jpg'),quality=84,optimize=True)
            image.resize((512,512),Image.Resampling.LANCZOS).save(out/(name+'-mobile-map.jpg'),quality=82,optimize=True)
            index['tiles'].append({'id':name,'c':c,'r':r,'height':name+'-height.png',
                                   'map':name+'-map.jpg','mobileMap':name+'-mobile-map.jpg'})
    meta={'inner':dict(BOUNDS),'outer':dict(BOUNDS),'sources':{'terrain':DEM_CREDIT,
          'imagery':'Contains modified Copernicus Sentinel data 2023–2026; Sentinel-2 COGs / Element 84 / AWS'}}
    manifest={'version':'island-v1','built':'2026-12-14','bounds':BOUNDS,
              'terrain':{'sources':json.loads((cache/'terrain-sources.json').read_text()),
                         'attribution':DEM_CREDIT,'license':'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
                         'method':'Copernicus GLO-30 DSM: area-average to 90 m then bilinear sample at shared grid endpoints; sea level zero'},
              'imagery':{'license':'https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice',
                         'catalog':'https://registry.opendata.aws/sentinel-2-l2a-cogs/',
                         'acquisitions':[{'id':s['id'],'date':s['properties']['datetime'],
                           'cloudPercent':s['properties']['eo:cloud_cover'],'url':s['assets']['visual']['href']} for s in selected]},
              'notes':['Satellite acquisitions vary by region and year; not live imagery.',
                       'Overview only: terrain sampled at about 90–120 m; retain Taroko 20 m demonstration for close flight.',
                       'Area includes nearby coasts; view extent does not define an administrative boundary.']}
    for name,value in [('index.json',index),('meta.json',meta),('sources.json',manifest)]:
        (out/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    names={'parent-height.png','parent-map.jpg','outer-map.jpg','index.json','meta.json','sources.json'}
    for tile in index['tiles']:
        names.update(tile[key] for key in ('height','map','mobileMap'))
    files=[out/name for name in sorted(names)]
    report={'tiles':len(index['tiles']),'files':len(files),'bytes':sum(p.stat().st_size for p in files),
            'sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in files}}
    (out/'build-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8',newline='\n')
    print(json.dumps({k:v for k,v in report.items() if k!='sha256'}),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',required=True,type=Path)
    parser.add_argument('--out',type=Path,default=ROOT/'data/taiwan/island-v1')
    parser.add_argument('--terrain-only',action='store_true')
    parser.add_argument('--imagery-only',action='store_true')
    args=parser.parse_args()
    if args.terrain_only:
        args.cache.mkdir(parents=True,exist_ok=True)
        terrain(args.cache)
    elif args.imagery_only:
        args.cache.mkdir(parents=True,exist_ok=True)
        imagery(args.cache,scenes(args.cache))
    else:
        build(args.cache,args.out)
