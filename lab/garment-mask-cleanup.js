// Repair enclosed matte pinholes for footwear; do not infer hidden garment pixels.
export function fillMatteHoles(mask,width,height){
  if(!(mask instanceof Uint8Array)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height!==mask.length||mask.length>640*640)throw new TypeError('Invalid matte');
  const outside=new Uint8Array(mask.length),queue=new Int32Array(mask.length);let head=0,tail=0;
  const push=i=>{if(!outside[i]&&mask[i]<128){outside[i]=1;queue[tail++]=i;}};
  for(let x=0;x<width;x++){push(x);push((height-1)*width+x);}for(let y=0;y<height;y++){push(y*width);push(y*width+width-1);}
  while(head<tail){const i=queue[head++],x=i%width,y=Math.floor(i/width);if(x)push(i-1);if(x<width-1)push(i+1);if(y)push(i-width);if(y<height-1)push(i+width);}
  const result=new Uint8Array(mask.length);for(let i=0;i<mask.length;i++)result[i]=!outside[i]?255:mask[i]>=128?mask[i]:0;return result;
}

export function cleanFootwearMatte(mask,width,height){
  const solid=fillMatteHoles(Uint8Array.from(mask,v=>v>=192?255:0),width,height),eroded=new Uint8Array(mask.length),out=new Uint8Array(mask.length);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    let keep=true;for(let dy=-1;dy<=1&&keep;dy++)for(let dx=-1;dx<=1;dx++)if(!solid[(y+dy)*width+x+dx]){keep=false;break;}
    if(keep)eroded[y*width+x]=255;
  }
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++)if(eroded[y*width+x])for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)out[(y+dy)*width+x+dx]=255;
  return out;
}
