import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stitchGeometry} from '../lab/flyover/terrain-lod.js';

function geometry(w,h,ratio=1) {
  const values=new Float32Array(w*h*3),indices=[];
  for(let r=0;r<h;r++) for(let c=0;c<w;c++) {
    const i=(r*w+c)*3;
    values[i]=c*ratio;values[i+1]=(c*ratio)**2+(r*ratio)**2;values[i+2]=r*ratio;
  }
  for(let r=0;r<h-1;r++) for(let c=0;c<w-1;c++) {
    const a=r*w+c,b=a+1,e=a+w,d=e+1;
    indices.push(a,e,b,b,e,d);
  }
  return {index:{array:new Uint32Array(indices)},attributes:{position:{count:w*h,
    array:values,getY(i){return this.array[i*3+1]},
    copyAt(i,source,j){this.array.set(source.array.subarray(j*3,j*3+3),i*3)}}}};
}

for(const ratio of [2,8]) test(`LOD ${ratio}: exact boundary, complete area, parent fade`,()=>{
  const w=4*ratio+1,h=3*ratio+1;
  const fine=geometry(w,h),coarse=geometry(5,4,ratio);
  const heights=stitchGeometry(fine,coarse,w,h,ratio);
  let area=0;
  const boundary=new Set();
  for(let i=0;i<fine.index.array.length;i+=3) {
    const triangle=[...fine.index.array.subarray(i,i+3)];
    for(const v of triangle) {
      const x=v%w,y=Math.floor(v/w);
      if(x===0||y===0||x===w-1||y===h-1) {
        assert.equal(x%ratio,0);assert.equal(y%ratio,0);boundary.add(v);
      }
    }
    const [a,b,c]=triangle.map(v=>[v%w,Math.floor(v/w)]);
    const signed=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    assert.ok(signed<=0,'triangle winding remains consistent');
    area-=signed/2;
  }
  assert.equal(area,(w-1)*(h-1),'no area lost or duplicated at stitched corners');
  assert.equal(boundary.size,2*(4+3));
  for(let r=0;r<h;r+=ratio) for(let c=0;c<w;c+=ratio) {
    const a=(r/ratio)*5+c/ratio;
    assert.equal(heights[r*w+c],coarse.attributes.position.getY(a));
  }
  // Both fractional coordinates straddle the parent's NE–SW diagonal.
  const c=ratio-1,r=ratio-1;
  const u=c/ratio,v=r/ratio;
  const expected=coarse.attributes.position.getY(6)*(u+v-1)
    +coarse.attributes.position.getY(5)*(1-u)+coarse.attributes.position.getY(1)*(1-v);
  assert.equal(heights[r*w+c],expected);
});

test('LOD rejects incompatible parent grid',()=>{
  assert.throws(()=>stitchGeometry(geometry(9,9),geometry(3,3),9,9,2),/Parent lattice/);
});
