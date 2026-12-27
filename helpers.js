const TM_COLOR=(()=>{// A photograph's most common color is not automatically its object's color.
function colorEvidence(record,card){
 const subjects=(record.elements||[]).filter(e=>e.cardId===card.id&&e.scope==='subject'&&e.keep!==false&&e.objectPalette?.length&&e.objectCutout&&
  (e.objectConfirmed||e.segmentation?.quality==='usable')&&(!e.sampleHash||!card.sampleHash||e.sampleHash===card.sampleHash))
 const preferred=subjects.find(e=>e.id===card.colorSubjectId)
 if(!preferred&&card.region&&card.palette?.length)return {palette:card.palette,scope:'selection',label:'用户选区像素',elementId:null}
 const subject=preferred||subjects[0]
 if(subject)return {palette:subject.objectPalette,scope:'subject',label:'主体「'+subject.name+'」可见像素',elementId:subject.id}
 return {palette:[],scope:'unseparated',label:'尚未分离主体；整图色卡包含背景',elementId:null}
}
function colorCard(record,card){const evidence=colorEvidence(record,card);return {...card,palette:evidence.palette,colorScope:evidence.scope,colorLabel:evidence.label,colorElementId:evidence.elementId,framePalette:card.palette||[]}}
;return {colorEvidence,colorCard}})();
const TM_DEDUPE=(()=>{// Identity is restricted to exact files and nearly identical complete images.
function imageIdentity(value){
 try{const u=new URL(value);if(/(^|\.)wikimedia\.org$/.test(u.hostname)){
 const p=u.pathname.split('/').filter(Boolean),start=p.indexOf('commons');if(start>=0){let parts=p.slice(start+1);if(parts[0]==='thumb')parts=parts.slice(1);if(/^[a-f0-9]$/.test(parts[0])&&/^[a-f0-9]{2}$/.test(parts[1]))return 'commons:'+decodeURIComponent(parts[2])}
 }for(const k of [...u.searchParams.keys()])if(/^utm_|^fbclid$|^gclid$/.test(k))u.searchParams.delete(k);u.hash='';return u.href}catch{return value||''}
}
function sameImage(a,b){
 if(a.region||b.region)return false
 if(a.hash&&a.hash===b.hash||a.sampleHash&&a.sampleHash===b.sampleHash)return true
 if(a.imageUrl&&imageIdentity(a.imageUrl)===imageIdentity(b.imageUrl))return true
 const x=a.fingerprint,y=b.fingerprint
 if(!x||!y||Math.abs(x.aspect-y.aspect)>.01||x.rgb.length!==y.rgb.length)return false
 let sum=0;for(let i=0;i<x.rgb.length;i++)sum+=(x.rgb[i]-y.rgb[i])**2
 return Math.sqrt(sum/x.rgb.length)<5
}
function mergeImageEvidence(card,source,picture={}){
 card.alternateSources||=[]
 const item={sourceId:source.sourceId||source.id,url:source.sourceUrl||source.url,title:source.title,caption:picture.caption||picture.alt||source.caption||'',imageUrl:picture.imageUrl||source.imageUrl}
 if(item.url&&item.url!==card.sourceUrl&&!card.alternateSources.some(s=>s.url===item.url))card.alternateSources.push(item)
}
function dedupeCards(report){
 const representatives=[];let changed=false
 const rank=c=>(c.keep&&c.matches?100:0)+(c.visualAnalyzed?10:0)+Math.log10(Math.max(1,(c.originalWidth||c.width||1)*(c.originalHeight||c.height||1)));
 for(const card of [...report.cards||[]].sort((a,b)=>rank(b)-rank(a))){
  const duplicate=representatives.find(c=>sameImage(c,card))
  if(duplicate){if(card.duplicateOf!==duplicate.id){card.duplicateOf=duplicate.id;changed=true}mergeImageEvidence(duplicate,card)}
  else{if(card.duplicateOf){delete card.duplicateOf;changed=true}representatives.push(card)}
 }
 return changed
}
function uniqueCards(cards){
 const allowed=new Set(cards.map(c=>c.id))
 return cards.filter(c=>!c.duplicateOf||!allowed.has(c.duplicateOf))
}
;return {uniqueCards,sameImage,dedupeCards}})();
const TM_ISSUES=(()=>{function readableTitle(value,url=''){
 const title=String(value||'').trim()
 if(title&&(title.match(/\uFFFD/g)||[]).length<2)return title
 try{return new URL(url).hostname+' 的资料'}catch{return '来源资料'}
}
function collectIssues(report){
 const lensKey=value=>value==='east'?'eastern':value==='west'?'western':value
 const sources=report.sources||[],cards=report.cards||[],issues=[]
 const serviceErrors=[report.error,report.improvementError,...Object.values(report.sectionErrors||{})].filter(Boolean)
 const hadCredit=serviceErrors.some(e=>e.httpStatus===402)||report.warnings?.some(w=>/HTTP 402/.test(w)),latest=(report.cost?.calls||[]).filter(c=>['model','web','search'].includes(c.type)).at(-1),credit=hadCredit&&(!latest||latest.httpStatus===402||latest.error?.httpStatus===402)
 if(hadCredit&&!credit)issues.push({id:'provider-credit-history',type:'service-history',status:'covered',title:'此前账户预留不足的记录',message:'之后已有模型调用成功；未完成的栏目按当前资料覆盖单独记录。'})
 if(credit)issues.push({id:'provider-credit',type:'service',status:'open',title:'模型账户暂时无法继续调用（HTTP 402）',message:'平台提示余额或并发预留不足，已保存现有检索和分析。账户恢复后可从已保存进度继续。'})
 const pendingImages=cards.filter(c=>!c.duplicateOf&&c.sampled&&!c.features?.subject&&(!c.visualAnalyzed||c.analysisAttempts===undefined)).length
 if(pendingImages)issues.push({id:'image-receipt-gap',type:'image',status:'open',section:'visuals',title:'部分图片仍需核对',message:pendingImages+' 张已取色图片没有可核对的主体描述，可在视觉资料中复查。'})
 const outputError=serviceErrors.find(e=>['OUTPUT_INCOMPLETE','OUTPUT_TRUNCATED','INVALID_MODEL_JSON','EMPTY_MODEL_OUTPUT'].includes(e.errorCode))
 if(outputError){const truncated=outputError.finishReason==='length'||outputError.errorCode==='OUTPUT_TRUNCATED';issues.push({id:'provider-output',type:'service',status:'open',title:truncated?'模型输出被截断':'模型返回格式不完整',message:(report.failedStage==='plan'?'研究尚未进入检索。':'当前阶段尚未完成。')+(truncated?'接口已响应，但结果达到输出上限，未取得完整JSON；请使用修复后的设置继续。':'接口返回内容未通过格式核验，已保留真实错误。')+'已发生的模型费用仍按平台回执保留。',detail:'HTTP '+(outputError.httpStatus||200)+' · '+outputError.errorCode+(outputError.outputLimit?' · 输出上限 '+outputError.outputLimit+' token':'')+(Number.isFinite(outputError.reasoningTokens)?' · 推理 '+outputError.reasoningTokens+' token':'')})}
 if(!credit&&!outputError&&report.state==='failed'&&report.error?.message)issues.push({id:'provider-failure',type:'service',status:'open',title:report.error.errorCode==='PT402'?'本单可用预算不足':'研究接口暂未完成',message:report.error.message,detail:(report.error.httpStatus?'HTTP '+report.error.httpStatus+' · ':'')+(report.error.errorCode||report.failedStage||'')})
 if(report.elementServiceError)issues.push({id:'element-provider-failure',type:'service',section:'elements',status:'open',title:'局部纹样识别暂不可用',message:report.elementServiceError.message,detail:(report.elementServiceError.model||'局部识别模型')+' · HTTP '+(report.elementServiceError.httpStatus||403)+'；其他研究结果继续保留。'})
 const unique=items=>typeof TM_DEDUPE!=='undefined'?TM_DEDUPE.uniqueCards(items):items.filter(c=>!c.duplicateOf);
 const active=unique(cards.filter(c=>c.keep&&c.matches&&c.visualAnalyzed&&c.features?.subject))
 const coverage=source=>source.group==='direct'?active.filter(c=>c.group==='direct').length>=2&&report.report?.culture?.length>0:source.group==='case'?active.some(c=>c.group==='case')&&report.report?.cases?.length>0:source.group==='inspiration'?source.referenceLens?active.some(c=>lensKey(c.referenceLens)===lensKey(source.referenceLens)):['eastern','western'].every(lens=>active.some(c=>lensKey(c.referenceLens)===lens)):false
 const failedPages=[...new Map((report.retrievalLog||[]).filter(e=>e.stage==='read'&&e.outcome==='unreadable').map(e=>[e.url,e])).values()]
 if(failedPages.length)issues.push({id:'unreadable-pages',type:'source',status:active.filter(c=>c.group==='direct').length>=2&&report.report?.culture?.length?'restricted':'open',
  title:failedPages.length+' 个原页暂未读到',message:report.report?.culture?.length?'已用可读取的来源整理结果；这些原页保留为补查线索。':'已找到网页链接，但原文读取仍受限，暂不能据此下结论。',
  detail:failedPages.map(e=>{try{return new URL(e.url).hostname+' · '+e.reason}catch{return e.reason}}).join('\n')})
 for(const source of sources){
 if(source.keep===false)continue
 const title=readableTitle(source.title,source.url),related=cards.filter(c=>c.sourceId===source.id&&c.matches&&c.visualAnalyzed),alternatives=sources.filter(s=>s.replacementFor?.includes(source.id)&&!s.readError)
 if(source.readError)issues.push({id:source.id+':read',type:'source',sourceId:source.id,title,url:source.url,status:alternatives.length?'alternative':coverage(source)?'restricted':'open',message:alternatives.length?'原页仍受限，已找到相关公开替代资料。':coverage(source)?'该原页仍无法读取；同类研究内容已有其他公开来源，本页仅保留检索摘要。':'原页暂时无法读取，可以继续寻找公开替代来源。',detail:source.readError})
 if((source.title?.match(/\uFFFD/g)||[]).length>=2)issues.push({id:source.id+':encoding',type:'encoding',sourceId:source.id,title,url:source.url,status:coverage(source)?'restricted':'open',message:'这一旧来源的标题编码尚未完全恢复，保留原链接供核查。',detail:source.lastReadError||source.readError||'需要重新读取声明编码'})
 const failures=(report.assetIssues||[]).filter(x=>x.sourceId===source.id),legacy=(report.warnings||[]).filter(x=>x.startsWith(source.title+' 的一张图片未能分析'))
 const count=failures.reduce((sum,issue)=>sum+(issue.count||1),0)||legacy.length
 if(count)issues.push({id:source.id+':images',type:'image',sourceId:source.id,title,url:source.url,status:related.length||coverage(source)?'covered':'open',message:related.length?'已采用 '+related.length+' 张清晰且相关的图片；'+count+' 张缩略图或不可读图片未采用。':coverage(source)?'此页 '+count+' 张候选图未采用，同类参考已有其他清晰图片。':count+' 张候选图过小或无法读取，需要寻找清晰原图。',detail:failures.map(x=>x.reason).join('；')||legacy.map(x=>x.split('图片未能分析，')[1]).filter(Boolean).join('；')})
 }
 if(!sources.length&&(report.candidateSources?.length||report.queries?.length||report.failedStage)){
  const n=report.candidateSources?.length||0,qs=(report.queries||[]).filter(q=>!q.cross),total=qs.reduce((sum,q)=>sum+(Number(q.count)||0),0)
  const limited=report.error?.httpStatus===429||report.warnings?.some(w=>/HTTP 429/.test(w))
  const message=(qs.length?qs.length+' 次检索返回 '+total+' 条结果（含重复），已保留 '+n+' 条候选。':'')+(limited?'模型服务暂时限流，请稍后继续。':n?'目前还没有通过主题和原文核对的资料。补查会先复核已有候选。':'暂未取得可用来源，补查时会尝试新的检索词。')
  if(!credit&&!outputError)issues.push({id:'retrieval',type:'retrieval',status:'open',title:limited?'模型服务限流（HTTP 429）':n?'已搜到资料，筛选尚未完成':'尚未取得可用资料',message})
  for(const warning of new Set(report.warnings||[]))if(!/未获得能支持当前主题|尚无通过主题|没有返回可用链接|HTTP (?:429|402)/.test(warning)&&!(failedPages.length&&warning.includes('原页暂受限，保留检索线索')))issues.push({id:'other:'+issues.length,type:'analysis',title:'研究待核',message:warning,status:'open'})
  return issues
 }
 if(report.report){
 const checks=[['culture','文化特点',report.report.culture?.length>0],['visuals','直接相关的多图素材',active.filter(c=>c.group==='direct').length>=2],['palettes','有来源的推荐配色',report.report.palettes?.length>0],['cases','已有设计案例',report.report.cases?.length>0],['directions','三种设计方向',report.report.directions?.length>=3]]
 for(const [key,label,ok] of checks)if(!ok)issues.push({id:'coverage:'+key,type:'coverage',section:key,title:label,status:'open',message:'这一部分尚缺足够材料，可以补查后继续分析。'})
 const references=active.filter(c=>c.group==='inspiration')
 for(const [lens,label] of [['eastern','东方'],['western','西方']])if(!references.some(c=>lensKey(c.referenceLens)===lens))issues.push({id:'reference:'+lens,type:'reference',section:'comparisons',lens,title:label+'主题设计参考',status:'open',message:'继续寻找与当前主题有关、有图和出处的'+label+'设计或艺术作品。'})
 }
 const known=warning=>failedPages.length&&warning.includes('原页暂受限，保留检索线索')||sources.some(s=>warning.startsWith(s.title+' 原页读取受限')||warning.startsWith(s.title+' 的一张图片未能分析'))||/尚缺足够材料或有效引用/.test(warning)
 for(const warning of new Set(report.warnings||[]))if(!known(warning)&&!(hadCredit&&/HTTP 402/.test(warning)))issues.push({id:'other:'+issues.length,type:'analysis',title:'研究待核',message:warning,status:'open'})
 return issues
}
;return {collectIssues,readableTitle}})();