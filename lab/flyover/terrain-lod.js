// Collapse fine boundary indices onto the exact parent lattice. Return the
// parent's piecewise-triangular surface for a pop-free detail fade.
export function stitchGeometry(geometry, coarse, w, h, ratio = 2) {
  if (!Number.isInteger(ratio) || ratio < 2 || (w-1)%ratio || (h-1)%ratio) {
    throw new Error('Invalid terrain refinement ratio');
  }
  const indices = geometry.index.array;
  const end = w*h-1;
  indices.set([end-w-1,end-1,end,end-w-1,end,end-w],indices.length-6);
  for (let i=0;i<indices.length;i++) {
    const c=indices[i]%w,r=Math.floor(indices[i]/w);
    if (c===0 || c===w-1) indices[i]-=(r%ratio)*w;
    if (r===0 || r===h-1) indices[i]-=c%ratio;
  }
  const heights=new Float32Array(w*h),parent=coarse.attributes.position;
  const stride=(w-1)/ratio+1;
  if (parent.count !== stride*((h-1)/ratio+1)) throw new Error('Parent lattice size mismatch');
  for(let r=0;r<h;r++) for(let c=0;c<w;c++) {
    const x=c/ratio,y=r/ratio,c0=Math.floor(x),r0=Math.floor(y);
    const c1=Math.ceil(x),r1=Math.ceil(y),u=x-c0,v=y-r0;
    const a=r0*stride+c0,b=r0*stride+c1,d=r1*stride+c1,e=r1*stride+c0;
    if(c%ratio===0 && r%ratio===0) geometry.attributes.position.copyAt(r*w+c,parent,a);
    heights[r*w+c]=u+v<=1
      ? parent.getY(a)*(1-u-v)+parent.getY(b)*u+parent.getY(e)*v
      : parent.getY(d)*(u+v-1)+parent.getY(e)*(1-u)+parent.getY(b)*(1-v);
  }
  return heights;
}
