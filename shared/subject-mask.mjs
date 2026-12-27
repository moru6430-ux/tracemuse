// Pixel constraints supplement, rather than replace, semantic object checks.
const index=(p,w,h)=>Math.max(0,Math.min(h-1,Math.round(p.y/1000*h)))*w+Math.max(0,Math.min(w-1,Math.round(p.x/1000*w)))
const distance=(a,b)=>Math.sqrt(a.reduce((s,v,k)=>s+(v-b[k])**2,0))
export function selectMask(candidates,scores,width,height,points=[]){
 const positives=points.filter(p=>p.positive!==false),negatives=points.filter(p=>p.positive===false)
 const ranked=candidates.map((mask,i)=>{
  const count=mask.reduce((n,v)=>n+(v?1:0),0),coverage=count/(width*height),hits=positives.filter(p=>mask[index(p,width,height)]).length,misses=negatives.filter(p=>mask[index(p,width,height)]).length
  return {mask,rawScore:Number(scores[i])||0,coverage,hits,misses,rank:(Number(scores[i])||0)+2*hits-3*misses-(coverage>.97?1:0),valid:(!positives.length||hits===positives.length)&&misses===0&&coverage>.005&&coverage<.98}
 }).sort((a,b)=>Number(b.valid)-Number(a.valid)||b.rank-a.rank)
 const best=ranked[0];if(!best||!best.valid)throw Error('候选蒙版未同时满足保留点与排除点，请增加标记或收紧选区')
 return {...best,score:best.rawScore}
}
export function refineMask(mask,rgba,width,height,points=[]){
 const out=Uint8Array.from(mask,v=>v?1:0),positive=points.filter(p=>p.positive!==false).map(p=>index(p,width,height)),negative=points.filter(p=>p.positive===false).map(p=>index(p,width,height))
 // Only a dominant, connected, contrasting border is eligible as background.
 const histogram=new Map(),border=[]
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(x<2||y<2||x>=width-2||y>=height-2){const i=y*width+x;if(rgba[i*4+3]<128)continue;const rgb=[rgba[i*4],rgba[i*4+1],rgba[i*4+2]],key=rgb.map(v=>v>>4).join(',');border.push(i);const p=histogram.get(key)||{n:0,rgb:[0,0,0]};p.n++;rgb.forEach((v,k)=>p.rgb[k]+=v);histogram.set(key,p)}
 const dominant=[...histogram.values()].sort((a,b)=>b.n-a.n)[0],background=dominant?.rgb.map(v=>v/dominant.n),rgbAt=i=>[rgba[i*4],rgba[i*4+1],rgba[i*4+2]]
 let removed=0,backgroundRefined=false,edgeRecovered=0
 const confidentBackground=background&&dominant.n/Math.max(1,border.length)>=.45&&positive.length&&positive.every(i=>distance(rgbAt(i),background)>55)
 if(confidentBackground){
  const seen=new Uint8Array(out.length),queue=new Int32Array(out.length);let head=0,tail=0
  const add=i=>{if(!seen[i]&&distance(rgbAt(i),background)<38){seen[i]=1;queue[tail++]=i}}
  for(const i of border)add(i)
  const possible=[],radius=Math.max(3,Math.min(6,Math.round(Math.min(width,height)*.02)));let interiorReached=0
  while(head<tail){const i=queue[head++],x=i%width,y=Math.floor(i/width);if(out[i]){possible.push(i);if(x>=radius&&x+radius<width&&y>=radius&&y+radius<height&&out[i-radius]&&out[i+radius]&&out[i-radius*width]&&out[i+radius*width])interiorReached++}if(x)add(i-1);if(x+1<width)add(i+1);if(y)add(i-width);if(y+1<height)add(i+width)}
  // A white card on a white display can share the backdrop color. A flood
  // entering the object's interior is ambiguous, so retain SAM's visible mask.
  const safe=interiorReached<=Math.max(8,out.reduce((n,v)=>n+v,0)*.02)
  if(safe)for(const i of possible){out[i]=0;removed++}
  backgroundRefined=safe&&removed>0
  // Recover only immediately adjacent, visible, contrasting source pixels.
  // This repairs quantized SAM pinholes on a flat backdrop, never painted pixels.
  const excluded=new Set(negative)
  for(let round=0;safe&&round<3;round++){
   const add=[];for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x;if(out[i]||excluded.has(i)||rgba[i*4+3]<128||distance(rgbAt(i),background)<=55)continue;if(out[i-1]||out[i+1]||out[i-width]||out[i+width])add.push(i)}
   for(const i of add)out[i]=1;edgeRecovered+=add.length;if(!add.length)break
  }
 }
 // Keep disconnected islands only when the user/model explicitly points there.
 if(positive.length){const seen=new Uint8Array(out.length),queue=new Int32Array(out.length);let head=0,tail=0;for(const i of positive)if(out[i]&&!seen[i]){seen[i]=1;queue[tail++]=i}
  while(head<tail){const i=queue[head++],x=i%width,y=Math.floor(i/width);for(const j of [x?i-1:-1,x+1<width?i+1:-1,y?i-width:-1,y+1<height?i+width:-1])if(j>=0&&out[j]&&!seen[j]){seen[j]=1;queue[tail++]=j}}
  if(tail)for(let i=0;i<out.length;i++)if(out[i]&&!seen[i]){out[i]=0;removed++}
 }
 if(positive.some(i=>!out[i])||negative.some(i=>out[i]))throw Error('修正后未满足标记点，未采用该主体蒙版')
 const count=out.reduce((n,v)=>n+v,0)
 return {mask:out,coverage:count/out.length,backgroundRefined,removed,edgeRecovered}
}
