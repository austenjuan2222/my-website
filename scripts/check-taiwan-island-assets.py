#!/usr/bin/env python3
"""Validate the full static dataset, source hashes and island control points."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

POINTS={'臺北':(121.565,25.035),'臺中':(120.68,24.15),'臺南':(120.22,23.0),
        '高雄':(120.31,22.63),'墾丁':(120.79,21.95),'臺東':(121.12,22.76),
        '花蓮':(121.6,23.98),'玉山':(120.958,23.47),'澎湖':(119.565,23.567),
        '金門':(118.35,24.45),'南竿':(119.936,26.153),'北竿':(120.0,26.22),
        '東引':(120.49,26.37),'蘭嶼':(121.55,22.04),'綠島':(121.49,22.66),
        '花嶼':(119.321,23.402),'七美':(119.429,23.209),'莒光':(119.956,25.968)}


def check(data):
    index=json.loads((data/'index.json').read_text(encoding='utf-8'))
    bounds=json.loads((data/'meta.json').read_text(encoding='utf-8'))['inner']
    report=json.loads((data/'build-report.json').read_text())
    for name,expected in report['sha256'].items():
        if hashlib.sha256((data/name).read_bytes()).hexdigest()!=expected:
            raise ValueError(f'File hash differs: {name}')
    with Image.open(data/index['parentHeight']) as image:
        parent=np.asarray(image.convert('RGB'))
    dx=(parent.shape[1]-1)//index['cols']
    dy=(parent.shape[0]-1)//index['rows']
    ratio=index['detailRatio']
    samples={}
    land_count=missing_count=0
    missing_tiles=[]
    for tile in index['tiles']:
        for key in ('height','map','mobileMap'):
            with Image.open(data/tile[key]) as image:
                image.verify()
        with Image.open(data/tile['height']) as image:
            fine=np.asarray(image.convert('RGB'))
        if fine.shape[:2]!=(dy*ratio+1,dx*ratio+1):
            raise ValueError(f"Incorrect tile grid: {tile['id']}")
        c,r=tile['c'],tile['r']
        if not np.array_equal(fine[::ratio,::ratio],parent[r*dy:(r+1)*dy+1,c*dx:(c+1)*dx+1]):
            raise ValueError(f"Parent and fine lattice differ: {tile['id']}")
        samples[c,r]=fine
        # Check the full mainland and named island envelopes, not only points.
        longitude=np.linspace(bounds['w']+(bounds['e']-bounds['w'])*c/index['cols'],
                              bounds['w']+(bounds['e']-bounds['w'])*(c+1)/index['cols'],fine.shape[1])[None,:]
        latitude=np.linspace(bounds['n']-(bounds['n']-bounds['s'])*r/index['rows'],
                             bounds['n']-(bounds['n']-bounds['s'])*(r+1)/index['rows'],fine.shape[0])[:,None]
        selected=np.zeros(fine.shape[:2],dtype=bool)
        for w,e,s,n in [(120,122.2,21.85,25.4),(119.25,119.75,23.2,23.85),
                        (118.15,118.55,24.35,24.58),(119.88,120.6,25.9,26.45),
                        (121.45,121.65,21.9,22.12),(121.45,121.55,22.6,22.75)]:
            selected|=(longitude>=w)&(longitude<=e)&(latitude>=s)&(latitude<=n)
        metres=(fine[...,0].astype(np.uint16)*256+fine[...,1])/10
        land=selected&(metres>20)
        with Image.open(data/tile['map']) as image:
            rgb=np.asarray(image.resize((fine.shape[1],fine.shape[0]),Image.Resampling.BILINEAR))
        land_count+=int(land.sum())
        missing=land&(rgb.max(axis=2)<3)
        count=int(missing.sum())
        missing_count+=count
        if count:
            rr,cc=np.where(missing)
            missing_tiles.append({'tile':tile['id'],'samples':count,
                                  'lon':float(longitude[0,cc].mean()),'lat':float(latitude[rr,0].mean())})
    for (c,r),fine in samples.items():
        if (c+1,r) in samples and not np.array_equal(fine[:,-1],samples[c+1,r][:,0]):
            raise ValueError(f'Horizontal seam {c},{r}')
        if (c,r+1) in samples and not np.array_equal(fine[-1],samples[c,r+1][0]):
            raise ValueError(f'Vertical seam {c},{r}')
    controls={}
    lookup={(t['c'],t['r']):t for t in index['tiles']}
    for name,(lon,lat) in POINTS.items():
        u=(lon-bounds['w'])/(bounds['e']-bounds['w'])*index['cols']
        v=(bounds['n']-lat)/(bounds['n']-bounds['s'])*index['rows']
        c,r=int(u),int(v)
        tile=lookup.get((c,r))
        if tile is None:
            raise ValueError(f'Missing terrain coverage: {name}')
        with Image.open(data/tile['map']) as image:
            x,y=int((u-c)*image.width),int((v-r)*image.height)
            rgb=np.asarray(image.crop((max(0,x-2),max(0,y-2),min(image.width,x+3),min(image.height,y+3))))
        mean=rgb.mean(axis=(0,1)).round(1).tolist()
        if max(mean)<5:
            raise ValueError(f'Imagery is missing at {name}: {mean}')
        controls[name]={'tile':tile['id'],'meanRGB':mean}
    # Regression: the rejected Terrarium source placed a >1,000 m needle in
    # this coastal water pixel. Copernicus identifies the water as sea level.
    lon,lat=121.7504,25.1541
    u=(lon-bounds['w'])/(bounds['e']-bounds['w'])*index['cols']
    v=(bounds['n']-lat)/(bounds['n']-bounds['s'])*index['rows']
    fine=samples[int(u),int(v)]
    pixel=fine[round((v-int(v))*dy*ratio),round((u-int(u))*dx*ratio)]
    sea_height=(int(pixel[0])*256+int(pixel[1]))/10
    if sea_height>10:
        raise ValueError(f'Coastal sea needle returned: {sea_height} m')
    if not land_count or missing_count/land_count>.001:
        raise ValueError(f'Imagery holes over land: {missing_count}/{land_count}')
    return {'status':'pass','tiles':len(samples),'hashedFiles':len(report['sha256']),
            'bytes':report['bytes'],'controlPoints':controls,'coastalRegressionHeightMetres':sea_height,
            'landCoverage':{'samples':land_count,'missing':missing_count,'coveredFraction':1-missing_count/land_count},
            'missingTiles':sorted(missing_tiles,key=lambda t:t['samples'],reverse=True)[:10],
            'checks':['all file hashes match','images decode','parent/fine grid exact',
                      'adjacent edges exact','18 mainland/island image control points covered']}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data',type=Path,default=Path(__file__).resolve().parents[1]/'data/taiwan/island-v1')
    parser.add_argument('--report',type=Path)
    args=parser.parse_args()
    result=check(args.data)
    if args.report:
        args.report.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False))
