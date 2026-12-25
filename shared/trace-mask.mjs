export function traceMask(mask,width,height){
 const edges=new Map(),key=(x,y)=>y*(width+1)+x
 const add=(x,y,a,b)=>{const k=key(x,y);if(!edges.has(k))edges.set(k,[]);edges.get(k).push(key(a,b))}
 const has=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&mask[y*width+x]
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(has(x,y)){
  if(!has(x,y-1))add(x,y,x+1,y)
  if(!has(x+1,y))add(x+1,y,x+1,y+1)
  if(!has(x,y+1))add(x+1,y+1,x,y+1)
  if(!has(x-1,y))add(x,y+1,x,y)
 }
 const paths=[];let vertices=0
 while(edges.size){
  const first=edges.keys().next().value,loop=[first];let at=first
  do{const list=edges.get(at);if(!list?.length)break;const next=list.pop();if(!list.length)edges.delete(at);at=next;loop.push(at)}while(at!==first&&loop.length<=mask.length*4+1)
  if(loop.at(-1)!==first||loop.length<5)continue
  const xy=n=>[n%(width+1),Math.floor(n/(width+1))]
  const points=loop.slice(0,-1).map(xy).filter((p,i,all)=>{const a=xy(loop[(i+loop.length-2)%(loop.length-1)]),b=xy(loop[(i+1)%(loop.length-1)]);return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0])})
  if(points.length<3)continue
  const area=Math.abs(points.reduce((n,p,i)=>{const q=points[(i+1)%points.length];return n+p[0]*q[1]-q[0]*p[1]},0))/2
  if(area<1)continue
  vertices+=points.length
  if(vertices>30000)break
  paths.push('M'+points.map(p=>p.join(' ')).join('L')+'Z')
 }
 return {d:paths.join(''),contours:paths.length,truncated:edges.size>0}
}
