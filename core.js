const TM=(()=>{
  function esc(s){return String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))}
  function link(s){try{const u=new URL(s);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href}catch{}return ''}
  function rgbaColor(r,g,b) {return '#'+[r,g,b].map(i=>i.toString(16).padStart(2,'0')).join('').toUpperCase()}
  function colors(data,limit=5){
    const points=new Map();let total=0
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<128)continue
      const rgb=[data[i],data[i+1],data[i+2]],key=rgb.map(v=>v>>3).join(',')
      if(!points.has(key))points.set(key,{sum:[0,0,0],n:0})
      const p=points.get(key);p.n++;total++;rgb.forEach((v,j)=>p.sum[j]+=v)
    }
    if(!total)return []
    const lab=rgb=>{
      const [r,g,b]=rgb.map(v=>{v/=255;return v>.04045?((v+.055)/1.055)**2.4:v/12.92})
      const f=x=>x>.008856?Math.cbrt(x):7.787*x+16/116
      const x=f((r*.4124564+g*.3575761+b*.1804375)/.95047),y=f(r*.2126729+g*.7151522+b*.072175),z=f((r*.0193339+g*.119192+b*.9503041)/1.08883)
      return [116*y-16,500*(x-y),200*(y-z)]
    }
    const distance=(a,b)=>a.reduce((n,v,i)=>n+(v-b[i])**2,0)
    const ps=[...points.values()].map(p=>({...p,rgb:p.sum.map(v=>v/p.n)}));ps.forEach(p=>p.lab=lab(p.rgb));ps.sort((a,b)=>b.n-a.n)
    const centers=[ps[0].lab.slice()]
    while(centers.length<Math.max(1,Math.min(8,limit))){
      let chosen,score=0,far=0
      for(const p of ps){const d=Math.min(...centers.map(c=>distance(c,p.lab))),s=d*Math.sqrt(p.n);if(s>score){score=s;chosen=p;far=d}}
      if(!chosen||far<100)break
      centers.push(chosen.lab.slice())
    }
    let groups
    for(let iteration=0;iteration<12;iteration++){
      groups=centers.map(()=>({sum:[0,0,0],ls:[0,0,0],n:0}))
      for(const p of ps){let at=0,best=Infinity;centers.forEach((c,j)=>{const d=distance(c,p.lab);if(d<best){best=d;at=j}});const g=groups[at];g.n+=p.n;for(let j=0;j<3;j++){g.sum[j]+=p.sum[j];g.ls[j]+=p.lab[j]*p.n}}
      groups.forEach((g,j)=>{if(g.n)centers[j]=g.ls.map(v=>v/g.n)})
    }
    return groups.filter(g=>g.n).sort((a,b)=>b.n-a.n).map((g,i)=>{
      const rgb=g.sum.map(v=>Math.round(v/g.n)),hex='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()
      return {rgb,hex,count:g.n,ratio:g.n/total,role:i===0?'主色':i===1?'辅助色':'点缀色'}
    })
  }
  function card(v={}){
    const c={id:crypto.randomUUID(),kind:'未知',title:'',excerpt:'',publisher:'',credit:'',sourceUrl:'',imageUrl:'',imagePage:'',license:'',date:'',textLicense:'',licenseUrl:'',caption:'',provider:'manual',observation:'',inference:'',suggestion:'',feedback:'',region:null,palette:[],fact:false,checked:false,include:false,allow:false,private:false,adopt:false,stale:false,added:new Date().toISOString().slice(0,10)}
    for(const k of ['title','kind','excerpt','publisher','credit','sourceUrl','imageUrl','imagePage','license','date','textLicense','licenseUrl','caption','provider'])if(typeof v[k]==='string'&&v[k].trim())c[k]=v[k].trim()
    c.sourceUrl=link(c.sourceUrl);c.imageUrl=link(c.imageUrl);c.imagePage=link(c.imagePage);c.licenseUrl=link(c.licenseUrl)
    return c
  }
  function task(seed){
    const {topic,purpose=''}=seed
    const cards=(seed.cards||[]).map(card)
    return {id:seed.id||crypto.randomUUID(),created:seed.created||new Date().toISOString(),topic,purpose,
     keywords:seed.keywords?.length?seed.keywords:[topic], questions:seed.questions?.length?seed.questions:[
     '哪些记录能确认「'+topic+'」的对象、地点和年代？先排除同名或异地资料。',
     '原图中哪些局部最能辨认「'+topic+'」？保留图注和选区，便于回查。',
     purpose?'哪些可见特征适用于「'+purpose+'」？说明取舍和具体用法。':'哪些线索还有争议？保留待查问题，避免推断文化含义。'],
     cards,warnings:seed.warnings||[],active:cards[0]?.id,tab:seed.cards?1:0,queries:[],usage:[]}
  }
  function verifiedText(c){return !!(c.fact&&link(c.sourceUrl)&&c.excerpt.trim())}
  function verifiedImage(c){return !!(c.checked&&c.include&&c.imageReady&&(c.private?c.allow:link(c.imagePage)))}
  function accepted(c){return verifiedText(c)||verifiedImage(c)}
  function embed(c){return verifiedImage(c)&&c.allow&&(c.private||['CC0','Public Domain'].includes(c.license))}
  function invalidate(c,clear=true){
    if(clear){c.observation='';c.inference='';c.region=null;c.palette=[]}
    if(c.suggestion)c.stale=true
    c.adopt=false
  }
  function replacePhoto(c,data){
    invalidate(c); Object.assign(c,{imageUrl:'',imagePage:'',kind:'未知',caption:'',credit:'',private:true,allow:false,checked:false,include:false,imageReady:true,license:'用户提供',licenseUrl:'',data})
  }
  function changePurpose(t,s){
    if(t.purpose===s)return
    t.purpose=s
    for(const c of t.cards)invalidate(c,false)
  }
  function merge(t,res){
    const key=c=>(c.imagePage||c.sourceUrl||c.imageUrl).replace(/#.*$/,'')+'|'+c.imageUrl
    const seen=new Set(t.cards.map(key))
    let n=0
    for(const entry of res.cards||[]){const c=card(entry),k=key(c);if(k==='|'||seen.has(k))continue;seen.add(k);t.cards.push(c);n++}
    t.active=t.active||t.cards[0]?.id
    t.warnings=res.warnings||[]
    t.keywords=[...new Set([...t.keywords,...res.keywords||[]])]
    return n
  }
  const anchor=(url,label)=>link(url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(link(url))+'">'+esc(label)+' ↗</a>':''
  function region(c){const r=c.region;return r?'取样 x '+r.x+' · y '+r.y+' · '+r.w+' × '+r.h+' px，画布 '+r.width+' × '+r.height+' px':''}
  function validData(v){return typeof v==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(v)}
  function board(t,pics={}){
    const part=(title,body)=>body?'<h3>'+title+'</h3><p>'+esc(body)+'</p>':''
    const contents=t.cards.filter(accepted).map((c,i)=>{
      const v=verifiedImage(c),f=verifiedText(c)
      const photo=embed(c)&&validData(pics[c.id])?'<img src="'+pics[c.id]+'" alt="'+esc(c.caption||c.title)+'">':''
      const fields=f?part('资料事实 · 用户核对',c.excerpt)+'<small>'+esc([c.publisher,c.date,c.textLicense].filter(Boolean).join(' · '))+' '+anchor(c.sourceUrl,'原文')+'</small>':''
      const palette=c.palette.map(p=>'<div><b style="background:'+(/^#[0-9A-F]{6}$/i.test(p.hex)?p.hex:'#fff')+'"></b>'+esc(p.role)+' '+esc(p.hex)+' · RGB '+esc(p.rgb.join(', '))+' · '+(p.ratio*100).toFixed(1)+'%</div>').join('')
      const visuals=v?'<figure>'+photo+(photo?'':'<p>原图请到来源页查看</p>')+'<figcaption>'+esc([c.kind,c.caption,c.credit,c.license].filter(Boolean).join(' · '))+' '+anchor(c.imagePage,'图片出处')+' '+anchor(c.licenseUrl,'许可')+'</figcaption></figure>'+part('视觉观察',c.observation)+part('推断 · 尚待验证',c.inference)+(palette?'<h3>选区色板</h3>'+palette+'<small>'+esc(region(c))+'。像素占比受光照、拍摄与缩放影响。</small>':''):''
      return '<article id="ref-'+(i+1)+'"><em>REF / '+String(i+1).padStart(2,'0')+'</em><h2>'+esc(c.title)+'</h2>'+fields+visuals+(c.adopt&&!c.stale?part('设计建议 · 创意推演',c.suggestion):'')+'<footer>收录于 '+esc(c.added)+'</footer></article>'
    }).join('')
    return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(t.topic)+' · TraceMuse</title><style>body{margin:5% auto;padding:0 6%;max-width:1180px;color:#203229;background:#f6f5ef;font:16px/1.7 system-ui,sans-serif}header{border-bottom:2px solid #215748;padding-bottom:22px}main{columns:2 380px;column-gap:22px;margin:28px 0}article{background:white;display:inline-block;box-sizing:border-box;padding:26px;width:100%;margin:0 0 22px;break-inside:avoid;overflow-wrap:anywhere}a,h3{color:#19634f}em,footer{font:13px monospace;color:#995132}img{width:100%;max-height:510px;object-fit:contain}p{white-space:pre-line}small,figcaption{color:#5c675e;font-size:13px}figure{margin:18px 0}h1{font:700 clamp(29px,5vw,54px) serif;overflow-wrap:anywhere}h3{margin:20px 0 5px;font-size:14px}b{display:inline-block;width:36px;height:20px;margin-right:10px;vertical-align:middle}footer{margin-top:25px}@media print{*{print-color-adjust:exact}main{columns:1}}</style><header>TraceMuse　/　视觉调研板<h1>'+esc(t.topic)+'</h1>'+esc(t.purpose)+'</header><main>'+contents+'</main></html>'
  }
  return {esc,link,anchor,colors,card,task,merge,changePurpose,verifiedText,verifiedImage,accepted,embed,invalidate,replacePhoto,region,board}
})()
if(typeof module!=='undefined')module.exports=TM