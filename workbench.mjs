;(async()=>{
'use strict'
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],e=TM.esc,a=TM.anchor,B=TM_REPORT
const root=$('#root'),hosted=!!TM_CONFIG.token,cache=new Map()
const assetPending=new Map(),previewCache=new Map(),previewBlobs=new Map()
let assetActive=0;const assetQueue=[]
function cachedAsset(cardId,taskId){
 if(previewCache.has(cardId))return Promise.resolve(previewCache.get(cardId))
 if(assetPending.has(cardId))return assetPending.get(cardId)
 const pending=new Promise((resolve,reject)=>{assetQueue.push(async()=>{try{const blob=await post('asset',{id:taskId,cardId,preview:true}),url=URL.createObjectURL(blob);previewBlobs.set(cardId,blob);previewCache.set(cardId,url);resolve(url)}catch(error){reject(error)}finally{assetPending.delete(cardId)}});pumpAssets()});assetPending.set(cardId,pending);return pending
}
function pumpAssets(){while(assetActive<3&&assetQueue.length){assetActive++;assetQueue.shift()().finally(()=>{assetActive--;pumpAssets()})}}
function hydrateImages(){if(!hosted||!r)return;const taskId=r.id;for(const img of root.querySelectorAll('img[data-card-id]')){const cardId=img.dataset.cardId;cachedAsset(cardId,taskId).then(url=>{if(img.isConnected)img.src=url}).catch(()=>{if(img.isConnected){img.alt='原图暂时无法读取，请打开原始页面';img.closest('.photo,.art')?.classList.add('image-unavailable')}})}}
const generatedCache=new Map(),generatedDataCache=new Map();
function generatedData(runId,taskId){const key=taskId+':'+runId;if(!generatedDataCache.has(key))generatedDataCache.set(key,post('generated-asset',{id:taskId,runId,preview:true}).catch(error=>{generatedDataCache.delete(key);throw error}));return generatedDataCache.get(key)}

async function generatedBlob(runId,taskId){const key=taskId+':'+runId;if(!generatedCache.has(key))generatedCache.set(key,generatedData(runId,taskId).then(blob=>URL.createObjectURL(blob)).catch(error=>{generatedCache.delete(key);throw error}));return generatedCache.get(key)}
function hydrateGenerated(){if(!hosted||!r)return;for(const img of root.querySelectorAll('img[data-generated-id]')){generatedBlob(img.dataset.generatedId,r.id).then(url=>{if(img.isConnected){img.src=url;img.hidden=false;img.previousElementSibling?.remove()}}).catch(()=>{if(img.isConnected)img.parentElement.innerHTML='<p class="tiny">本机图片暂时未读取到，可尝试下载原图。</p>'})}}
const tabs=['研究概览','视觉资料','综合分析','设计方向','导出']
let analysisPart='elements';
let detailCardId=null,galleryScroll=0;let config={enabled:false},records=[],r=null,db,tab=0,group='all',busy=false,progress,revision=0,timer,canvasAction,undo=[]
function toast(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').style.display='block';timer=setTimeout(()=>$('#toast').style.display='none',4200)}
const button=(act,label,cls='',id='')=>`<button type="button" data-act="${act}" data-id="${e(id)}" class="${cls}">${label}</button>`
const req=p=>new Promise((yes,no)=>{p.onsuccess=()=>yes(p.result);p.onerror=()=>no(p.error)})
async function post(path,data={}){return TM_CLOUD.post(path,data)}
let saveTimer,cloudSave=Promise.resolve()
const publicationStates=new Map(),publicationLoads=new Map(),feedbackDrafts=new Map()
const publicURL=id=>new URL('./',location.href).href+'#public='+id
function sharingHTML(state){return `<h3>让大家看到这份研究</h3><p>${state?.published?'已公开，访客可在公共研究中浏览。':'当前仅本人和管理员可见。'}</p><p class="tiny">公开内容包括保留的资料、分析、设计方向与概念图；不展示账号信息、费用账单、原始补充信息、反馈和错误日志。取消公开后，原公开链接停止访问。</p><div class="row">${button(state?.published?'unpublishRecord':'publishRecord',state?.published?'取消公开':'公开这份研究',state?.published?'outline':'solid')}${state?.published?a(publicURL(state.id),'查看公共版本'):''}</div>`}
function renderSharing(){if(!r||!config.cloud)return;const s=publicationStates.get(r.id);for(const b of $$('[data-act=visibilityRecord]')){b.textContent=s?.published?'已公开 · 管理':'私密 · 公开设置';b.disabled=busy}const box=$('#sharingControls');if(box)box.innerHTML=s?sharingHTML(s):'<p class="tiny">正在读取公开状态…</p>'}
async function loadSharing(){if(!r||!config.cloud)return;const id=r.id;if(publicationStates.has(id)){renderSharing();return}if(publicationLoads.has(id))return;const promise=post('cloud/publication-status',{id}).then(s=>{publicationStates.set(id,s);if(r?.id===id)renderSharing()}).catch(error=>{if(r?.id===id&&$('#sharingControls'))$('#sharingControls').textContent='公开状态暂未读取到：'+error.message}).finally(()=>publicationLoads.delete(id));publicationLoads.set(id,promise);await promise}
function feedbackHTML(){const d=feedbackDrafts.get(r.id)||{},labels={search:'检索资料',image:'图片与纹样',analysis:'分析内容',design:'设计方向与生图',experience:'操作体验',other:'其他'};return `<section class="panel feedback-panel"><h2>这次研究哪里可以更好？</h2><p class="sub">写下不准确的地方、缺少的资料或使用感受。反馈只发送给你和管理员，不会随公开报告展示。</p><form id="researchFeedback"><label>反馈哪一部分<select name="category">${Object.entries(labels).map(([k,v])=>'<option value="'+k+'" '+(d.category===k?'selected':'')+'>'+v+'</option>').join('')}</select></label><label>整体帮助程度 <small>可选</small><select name="rating"><option value="">不评分</option>${[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(Number(d.rating)===n?'selected':'')+'>'+n+' / 5</option>').join('')}</select></label><label>具体反馈<textarea name="message" rows="4" minlength="2" maxlength="3000" required placeholder="例如：哪条资料不相关、哪个花纹没提取对，或者你希望增加什么。">${e(d.message||'')}</textarea></label><button class="solid" type="submit">提交反馈</button><p id="feedbackState" class="tiny" role="status"></p></form><details><summary>我的反馈与处理状态</summary><div id="feedbackHistory" class="tiny">正在读取…</div></details></section>`}
function bindFeedback(){const form=$('#researchFeedback');if(!form||!r)return;const id=r.id;const draft=()=>{const old=feedbackDrafts.get(id)||{},next={...old,category:form.elements.category.value,rating:form.elements.rating.value,message:form.elements.message.value};if(next.category!==old.category||next.rating!==old.rating||next.message!==old.message)delete next.requestId;feedbackDrafts.set(id,next)};form.oninput=draft;form.onchange=draft;form.onsubmit=async ev=>{ev.preventDefault();draft();const d=feedbackDrafts.get(id),b=form.querySelector('button'),status=$('#feedbackState');d.requestId||=crypto.randomUUID();b.disabled=true;status.textContent='正在提交…';try{await post('feedback/submit',{id,...d});feedbackDrafts.delete(id);form.reset();status.textContent='已收到，谢谢。你可以在下方查看处理状态。';await loadFeedback(id)}catch(error){status.textContent='尚未提交成功，内容已保留：'+error.message}finally{b.disabled=false}};void loadFeedback(id)}
async function loadFeedback(id){try{const data=await post('feedback/history',{id});if(r?.id!==id||!$('#feedbackHistory'))return;const names={new:'已收到',reviewed:'已查看',resolved:'已处理'};$('#feedbackHistory').innerHTML=data.items.length?data.items.map(x=>'<article class="feedback-entry"><b>'+e(names[x.status]||x.status)+'</b><p>'+e(x.message)+'</p>'+(x.adminNote?'<p class="note">管理员回复：'+e(x.adminNote)+'</p>':'')+'</article>').join(''):'还没有提交反馈。'}catch(error){if(r?.id===id&&$('#feedbackHistory'))$('#feedbackHistory').textContent=error.message}}
function saveEdits(){if(!config.cloud||!r||busy)return;const target=r,payload={id:r.id,purpose:r.purpose,sections:r.sections,cards:r.cards.map(c=>({id:c.id,keep:c.keep,region:c.region})),directions:r.report?.directions};$('#saved').textContent='正在保存…';cloudSave=cloudSave.catch(()=>{}).then(async()=>{try{await post('research-edit',payload);if(r===target)$('#saved').textContent='已保存到账号'}catch(error){if(r===target)$('#saved').textContent='保存未完成';toast('修改尚未保存：'+error.message)}})}
function store(edited=false){if(!r)return;if(config.cloud){if(edited){clearTimeout(saveTimer);saveTimer=setTimeout(saveEdits,350)}return}r.updated=Date.now();if(db){const tx=db.transaction('tasks','readwrite');tx.objectStore('tasks').put(r);tx.oncomplete=()=>$('#saved').textContent='已保存到本机';tx.onabort=()=>toast('浏览器未能保存，请先导出本机副本')}}
function snap(){if(r){undo.push(structuredClone(r));if(undo.length>8)undo.shift()}}
function dialog(title,html){$('#dlgtitle').textContent=title;$('#dlgbody').innerHTML=html;$('#dialog').showModal()}
function close(){$('#dialog').close();$('#dialog').classList.remove('image-dialog')}
function mergeResult(target,result){
 const editedDirections=target.report?.directions?.filter(d=>d.edited||d.keep===false)||[]
 if(result.report&&editedDirections.length)result.report.directions=[...result.report.directions.map(d=>editedDirections.find(old=>old.id===d.id)||d),...editedDirections.filter(old=>!result.report.directions.some(d=>d.id===old.id))]
 for(const old of target.elements||[])if(old.edited){const at=result.elements?.findIndex(e=>e.id===old.id)??-1;if(at>=0&&(old.updated||0)>(result.elements[at].updated||0))result.elements[at]=old}
 if(result.migrationOnly){for(const card of result.cards||[]){const old=target.cards?.find(c=>c.id===card.id);if(old){card.keep=old.keep;if(old.region){card.region=old.region;card.analysisStale=old.analysisStale}}}if(target.sections)result.sections=target.sections}

 for(const card of result.cards||[])if(target.cards?.find(c=>c.id===card.id)?.imageUrl!==card.imageUrl){previewCache.delete(card.id);previewBlobs.delete(card.id);cache.delete(card.id)}

 for(const key of ['error','failedStage','improvementError','sectionErrors'])if(!Object.hasOwn(result,key))delete target[key]
 Object.assign(target,result)
 target.state=result.status
}
function facts(){return (r?.sources||[]).filter(s=>s.keep!==false)}
function cards(){return r?.cards||[]}
function usable(){return TM_DEDUPE.uniqueCards(cards().filter(B.active))}
function current(){return cards().find(c=>c.id===r?.active)||cards()[0]}
function source(id){return facts().find(s=>s.id===id)}
async function settings(){
 if(config.cloud&&config.auth?.role!=='admin')return toast('模型设置由管理员管理')
 dialog('模型与联网搜索',`<form id="settings"><p class="sub">密钥由服务端加密保存，不写入浏览器记录或导出文件。</p>
 <label>服务<select name="provider"><option value="deepseek">DeepSeek 官方 · 模型与搜索</option><option value="openrouter">OpenRouter · 图文模型与联网搜索</option></select></label>
 <label>Base URL<input name="baseUrl"></label>
 <label for="researchModel">研究与分析模型</label><div class="model-picker"><input type="search" id="researchModelSearch" aria-label="搜索研究与分析模型" placeholder="搜索模型名称或 ID，如 Gemini、Qwen" autocomplete="off"><select id="researchModel" name="model" aria-describedby="researchModelNote" required></select><p id="researchModelNote" class="tiny" role="status" aria-live="polite"></p></div>
 ${config.cloud?`<details><summary>按任务分配模型</summary><label><input type="checkbox" name="routed" ${config.routed?'checked':''}> 启用轻量模型与关键判断模型</label><label for="lightModel">轻量图文模型</label><div class="model-picker"><input type="search" id="lightModelSearch" aria-label="搜索轻量图文模型" placeholder="按名称或编号搜索"><select id="lightModel" name="lightModel" aria-describedby="lightModelNote"></select><p id="lightModelNote" class="tiny" role="status"></p></div><label>轻量模型服务端点 <input name="lightEndpoint" value="${e(config.lightEndpoint||'wafer/fp8')}"></label><label>关键判断服务端点 <input name="judgmentEndpoint" value="${e(config.judgmentEndpoint||'alibaba')}"></label><label><input type="checkbox" name="searchTool" ${config.searchTool?'checked':''}> 使用限一次调用的联网工具</label><p class="tiny">选定端点后，文字、识图和生图须分别验证。</p></details>`:''}
 <label for="elementModel">局部纹样识别模型</label><div class="model-picker"><input type="search" id="elementModelSearch" aria-label="搜索局部纹样识别模型" placeholder="搜索模型名称或 ID，如 Gemini、Qwen" autocomplete="off"><select id="elementModel" name="elementModel" aria-describedby="elementModelNote" required></select><p id="elementModelNote" class="tiny" role="status" aria-live="polite"></p></div>
 <button id="refreshModels" type="button" class="outline">刷新模型列表</button><p class="tiny">列表仅显示支持读图、结构化输出且上下文不少于 128K 的研究模型。加载、搜索和选择模型不会产生模型调用费用。</p>
 <label>生图模型 · 支持参考图<select name="imageModel"></select></label><label>单次生图预算上限 · 美元<input name="imageBudget" type="number" min=".005" max="2" step=".005"></label><p id="imageModelNote" class="tiny">生图复用 OpenRouter 连接，单独选择模型。预算包含本次提示词整理和图片生成；此处加载目录不生成图片。</p>
 <label>API Key<input name="key" type="password" autocomplete="off" placeholder="${config.enabled?'已配置，留空保留当前密钥':'仅在模型设置中填写'}"></label><label>单次研究预算上限<input name="budget" type="number" min="0.01" step="0.01"></label><p id="currency" class="tiny"></p><p class="tiny">点击“开始研究”后，自动执行规划、联网、读图和综合分析，按接口实际用量计费。达到预算会保留已完成部分。</p>
 <p class="tiny">保存检测只发送“Reply OK.”，最多生成 8 个 token，不搜索、不读图。</p><label class="check"><input type="checkbox" name="remember">保存到本机加密配置，下次启动自动读取（可选）</label><button class="solid" type="submit">保存并检测连通</button><div id="connectionResult"></div></form>`)
 const f=$('#settings');if(config.cloud){f.elements.remember.closest('label').hidden=true;const official=f.elements.provider.querySelector('[value=deepseek]');if(official)official.disabled=true}
 const mainPicker=TM_MODEL_PICKER.mount(f.elements.model,$('#researchModelSearch'),$('#researchModelNote')),localPicker=TM_MODEL_PICKER.mount(f.elements.elementModel,$('#elementModelSearch'),$('#elementModelNote')),refresh=$('#refreshModels'),imageSelect=f.elements.imageModel,result=$('#connectionResult'),submit=f.querySelector('button[type=submit]')
 const lightPicker=config.cloud?TM_MODEL_PICKER.mount(f.elements.lightModel,$('#lightModelSearch'),$('#lightModelNote')):null
 const lightCatalog=rows=>rows.filter(row=>Number(row.pricing?.prompt)*1e6<=.06&&Number(row.pricing?.completion)*1e6<=.36)
 const drafts={openrouter:{model:config.provider==='openrouter'?config.model:'google/gemini-3.5-flash-lite',elementModel:config.provider==='openrouter'?config.elementModel||config.model:'google/gemini-3.5-flash-lite',base:config.provider==='openrouter'?config.baseUrl:'https://openrouter.ai/api/v1',budget:config.provider==='openrouter'?config.budget:.5},deepseek:{model:'deepseek-flash',elementModel:'deepseek-flash',base:config.provider==='deepseek'?config.baseUrl:'https://api.deepseek.com',budget:config.provider==='deepseek'?config.budget:1}}
 let activeProvider=null,catalog=null,catalogRequest=null,catalogVersion=0
 const connected=()=>f.isConnected
 async function loadModels(force=false){
  if(!hosted){mainPicker.failed('请在本机启动版中加载模型列表。');localPicker.failed('请在本机启动版中加载模型列表。');return}
  if(catalog&&!force){if(activeProvider==='openrouter'){mainPicker.loaded(catalog);localPicker.loaded(catalog);lightPicker?.loaded(lightCatalog(catalog))}return}
  if(catalogRequest&&!force)return catalogRequest
  const version=++catalogVersion
  if(activeProvider==='openrouter'){mainPicker.loading();localPicker.loading();lightPicker?.loading();refresh.disabled=true}
  catalogRequest=(async()=>{try{const models=await post('models');if(version!==catalogVersion||!connected())return;if(!Array.isArray(models)||!models.length)throw Error('当前没有符合要求的模型');catalog=models;if(activeProvider==='openrouter'){mainPicker.loaded(models);localPicker.loaded(models);lightPicker?.loaded(lightCatalog(models))}}catch(error){if(version===catalogVersion&&connected()&&activeProvider==='openrouter'){mainPicker.failed(error.message);localPicker.failed(error.message);lightPicker?.failed(error.message)}}finally{if(version===catalogVersion){catalogRequest=null;if(connected())refresh.disabled=activeProvider!=='openrouter'}}})()
  return catalogRequest
 }
 function provider(){
  if(activeProvider)drafts[activeProvider]={model:mainPicker.value(),elementModel:localPicker.value(),base:f.elements.baseUrl.value,budget:Number(f.elements.budget.value)}
  activeProvider=f.elements.provider.value;const d=drafts[activeProvider],ds=activeProvider==='deepseek'
  mainPicker.setProvider(activeProvider,d.model);localPicker.setProvider(activeProvider,d.elementModel);lightPicker?.setProvider(activeProvider,lightPicker.value()||config.lightModel||'qwen/qwen4-35b-a3b');f.elements.baseUrl.value=d.base||'';f.elements.budget.value=d.budget
  $('#currency').textContent=ds?'单位为人民币。联网搜索和模型费用一并记录。':'单位为美元。联网搜索另有费用，已纳入预算预留。'
  refresh.hidden=ds;refresh.disabled=ds
  if(!ds)loadModels()
 }
 f.elements.provider.value=config.provider||'openrouter';provider();f.elements.provider.onchange=provider;refresh.onclick=()=>loadModels(true)
 imageSelect.add(new Option(config.imageModel||'bytedance-seed/seedream-5-0-flash',config.imageModel||'bytedance-seed/seedream-5-0-flash'));f.elements.imageBudget.value=config.imageBudget||.15
 if(hosted)post('image-models').then(models=>{if(!connected())return;const chosen=imageSelect.value;imageSelect.replaceChildren(...models.map(m=>{const option=new Option(m.name+' · '+(m.quote?'图片预留 $'+m.quote.reservationUSD.toFixed(4):'报价上限待核'),m.id);option.disabled=!m.quote;return option}));if(!models.some(m=>m.id===chosen))imageSelect.prepend(new Option(chosen+' · 当前选择，发送前核对',chosen));imageSelect.value=chosen}).catch(()=>{if(connected())$('#imageModelNote').textContent='当前生图目录暂不可用，保留现有配置，开始生图前会重新核对能力和报价。'})
 if(config.key?.present)result.innerHTML=`<p class="tiny">当前后端密钥 ${e(config.key.mask)} · ${e(config.key.source)}  </p>`
 f.elements.key.oninput=()=>{if(f.elements.key.value.trim().startsWith('sk-or-')&&f.elements.provider.value!=='openrouter'){f.elements.provider.value='openrouter';provider();toast('识别为 OpenRouter Key，已改用 OpenRouter 服务')}}
 f.onsubmit=async ev=>{ev.preventDefault();submit.disabled=true;result.textContent='正在执行最小真实请求…';try{
  config={...config,...await post('configure',{provider:f.elements.provider.value,baseUrl:f.elements.baseUrl.value,model:mainPicker.value(),elementModel:localPicker.value(),imageModel:imageSelect.value,imageBudget:Number(f.elements.imageBudget.value),key:f.elements.key.value,budget:Number(f.elements.budget.value),vision:true,test:true,remember:f.elements.remember.checked,...(config.cloud?{routed:f.elements.routed.checked,lightModel:lightPicker.value(),lightEndpoint:f.elements.lightEndpoint.value,judgmentEndpoint:f.elements.judgmentEndpoint.value,searchTool:f.elements.searchTool.checked}:{})})};f.elements.key.value=''
  const d=config.diagnostic;result.innerHTML=`<p class="${d?.ok?'note':'warning'}">${d?.ok?'主要模型的文字连通测试已通过。':e(d?.error||'接口尚未通过检测')}</p><details open><summary>实际请求与原始响应 · 已脱敏</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px">${e(JSON.stringify(d,null,2))}</pre></details>${d?.ok?button('finishSettings','返回工作台','solid'):''}`
 }catch(error){result.innerHTML=`<p class="warning">${e(error.message)}</p>`}finally{submit.disabled=false}}
}

function home(){root.innerHTML=`<section class="intro"><div class="hero"><div class="eyebrow">CULTURAL VISUAL RESEARCH</div><h1>发现文化线索，<br><span>形成设计方向。</span></h1><p>从原始资料、真实图像和已有作品开始，自动研究视觉特征、比较跨文化参考，整理成带出处的设计调研板。</p><form id="start"><label>研究主题<input name="topic" required maxlength="180" placeholder="输入文化、地域、传统或艺术主题"></label><label>设计用途 <small>可选</small><input name="purpose" maxlength="240" placeholder="如展览、品牌、包装或海报"></label><label>对象补充 / 已知信息 <small>可选</small><textarea name="context" maxlength="3000" rows="3" placeholder="定位、主要媒介、已知受众，以及你掌握的项目事实。AI会区分用户补充与来源资料。"></textarea></label><div class="actions"><button class="solid" type="submit">开始研究 →</button>${button('settings','模型设置','outline')}</div><p class="tiny">${config.enabled?config.cloud?'每份研究与首张概念图合计最多放行 '+(config.studyBudget?.total??.25).toFixed(2)+' 美元':'使用 '+e(config.model)+' · 本次预算上限 '+config.budget+' '+config.currency:'尚未配置真实图文模型与联网搜索，设置后即可开始。'}</p></form></div><div class="panel"><h3>一次研究自动完成</h3>${[['01','明确主题与检索方向'],['02','寻找历史、实物、符号与已有设计'],['03','批量分析图像与客观取色'],['04','对比跨文化参考与成品案例'],['05','提出配色和多种创意方向']].map(([n,s])=>`<div class="mini"><span class="step">${n}</span><div>${s}</div></div>`).join('')}<p class="note">你负责挑选、修改和补充。每项设计建议都保留所依据的资料和图像。</p></div></section>${records.length?`<section class="recent"><div class="eyebrow">我的调研</div>${list(4)}</section>`:''}`;$('#start').onsubmit=ev=>{ev.preventDefault();const f=ev.currentTarget;begin(f.elements.topic.value,f.elements.purpose.value,null,f.elements.context.value)}}
function applyCloudUI(){
 if(!config.cloud)return
 if(r?.publicOrigin)for(const b of root.querySelectorAll('[data-act=improve],[data-act=improveReferences],[data-act=refresh],[data-act=updateCore],[data-act=coreContext]'))b.hidden=true
 document.body.classList.add('cloud')
 if(!config.enabled&&config.auth?.role!=='admin'){const note=document.querySelector('#start .tiny');if(note)note.textContent='管理员尚未配置可用模型，请稍后再试'}
 for(const button of document.querySelectorAll('[data-act=settings],[data-act=imageSettings],[data-act=acknowledgeImageBilling]'))if(config.auth?.role!=='admin')button.hidden=true
 if(!document.querySelector('#cloudAccount')){const span=document.createElement('span');span.id='cloudAccount';span.className='tiny';span.textContent=config.auth.username+' · '+(config.auth.role==='admin'?'管理员':'研究剩余 '+config.quota.research.remaining+' / 3 · 生图剩余 '+config.quota.images.remaining+' / 8');document.querySelector('.headright').prepend(span);if(config.auth.role==='admin'){const link=document.createElement('a');link.href='#admin';link.textContent='管理后台';document.querySelector('.headright').append(link)}const logout=document.createElement('button');logout.textContent='退出';logout.dataset.act='cloudLogout';document.querySelector('.headright').append(logout)}
}
async function updateQuota(){if(!config.cloud)return;try{const data=await TM_CLOUD.me();if(data){config.quota=data.quota;const label=document.querySelector('#cloudAccount');if(label)label.textContent=config.auth.username+' · '+(config.auth.role==='admin'?'管理员':'研究剩余 '+data.quota.research.remaining+' / 3 · 生图剩余 '+data.quota.images.remaining+' / 8')}}catch{}}
function list(max,query=''){return records.filter(x=>!query||String(x.topic+' '+x.purpose).toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort((a,b)=>(b.updated||0)-(a.updated||0)).slice(0,max).map(x=>`<div class="mini"><div><b>${e(x.topic)}</b><br><small>${new Date(x.created).toLocaleDateString()} · ${x.report||x.hasReport?'已有综合分析':'待继续研究'}${x.imagesCount?' · '+x.imagesCount+' 张采用图片':''}</small></div>${button('open','打开','outline',x.id)}</div>`).join('')}
async function begin(topic,purpose,resumeId=null,context=''){
 detailCardId=null
 if(!hosted)return toast('请用本机启动版连接模型，独立文件可查看已有报告')
 if(!config.enabled)return settings()
 if(busy)return toast('请先等待或停止当前研究')
 r={id:crypto.randomUUID(),topic:topic.trim(),purpose:purpose.trim(),context:{userFacts:context.trim()},created:new Date().toISOString(),cards:[],sources:[],queries:[],warnings:[],report:null,sections:{},state:'running'}
 if(!r.topic)return toast('请填写主题')
 records.push(r);history.replaceState(null,'','#task='+r.id);tab=0;undo=[];const target=r;busy=true;progress={message:'准备自动研究',percent:0};store();draw()
 try{
 const job=await post('research',{id:r.id,topic:r.topic,purpose:r.purpose,resumeId,context});target.jobId=job.id
 while(true){await new Promise(yes=>setTimeout(yes,1700));const status=await post('research-advance',{id:target.id});if(status.result)mergeResult(target,status.result);if(r===target){progress=status.progress;draw()}
 if(status.state!=='running'){if(status.result){Object.assign(target,status.result);target.state=status.result.status;target.active=target.cards[0]?.id}else {target.warnings.push(status.error||'研究中断，请重试');target.state='failed'}break}}
 }catch(err){target.warnings.push(err.message);target.state='failed'}
 finally{busy=false;progress=null;await updateQuota();if(r===target){store();draw()}}
}
function studyCost(record){
 const cost=record.studyCost
 if(!cost)return ''
 return `<p class="tiny">研究与首图已确认 ${cost.actual.toFixed(4)} 美元 · 放行上限 ${cost.limit.toFixed(2)} 美元<br>预估与待核 ${(cost.estimated+cost.uncertain).toFixed(4)} 美元 · 额外生图 ${cost.extraActual.toFixed(4)} 美元</p>`
}
function directionPreview(record){
 const directions=(record.report?.directions||[]).filter(d=>d.keep!==false).slice(0,3)
 if(!directions.length)return ''
 return `<section class="panel design-preview"><div class="spread"><h2>可以怎么设计${record.report?.draft?' · 草稿':''}</h2><button class="outline" data-act="openDirections">查看设计方向</button></div><div class="report-grid">${directions.map(d=>`<article><h3>${e(d.title)}</h3><p>${e(d.concept)}</p><p class="tiny">${e(d.rationale||'')}</p></article>`).join('')}</div></section>`
}
function overview(){
 if(busy)return `${directionPreview(r)}<div class="panel"><div class="eyebrow">正在自动研究</div><h2>${e(progress?.message||'整理研究结果')}</h2><progress style="width:100%" max="100" value="${progress?.percent||0}"></progress><p class="sub">正在调用真实搜索与模型。关闭页面后保留进度，下次打开会继续。可以随时停止并保留已完成部分。</p>${r.sources?.length?`<p class="tiny">已取得 ${facts().length} 个核对来源 · ${usable().length} 张已采用图片</p>`:''}${studyCost(r)}${button('cancel','停止研究','outline')}</div>`
 if(r.clarification)return `<section class="panel"><h2>先明确研究对象</h2><label>${e(r.clarification.question)}<input id="clarificationAnswer" maxlength="700" placeholder="补充地区、项目全名或原始链接"></label><p class="tiny">${e((r.clarification.alternatives||[]).join(' · '))}</p>${button('submitClarification','补充并继续','solid')}</section>`
 const plan=r.plan
 return `${directionPreview(r)}${TM_CORE_VALUE.panel(r,{budget:Math.min(.2,config.budget||.6)})}<div class="columns"><section class="panel"><h2>${r.report?'研究概览':'这次研究还没有完整结果'}</h2><p>${e(r.report?.summary||plan?.scope||(r.state==='failed'||r.status==='failed'?'本次自动研究在 '+({plan:'研究规划',search:'联网检索',relevance:'相关性核对',vision:'多图分析',synthesis:'综合分析'}[r.failedStage]||r.failedStage||'规划或接口请求')+' 阶段停止。上方保留真实错误，已产生的接口费用在右侧单列。':'已有本地记录尚未完成自动研究。重新研究会保留旧记录，并创建新任务。'))}</p>${plan?`<h3>本次理解的对象</h3><p>${e(plan.object)}</p><p class="tiny">${e(plan.scope)}</p>${plan.questions?.length?`<h3>研究问题</h3>${plan.questions.map(s=>`<p>${e(s)}</p>`).join('')}`:''}${plan.visualTypes?.length?`<h3>主动寻找的素材</h3><p>${e(plan.visualTypes.join('、'))}</p>`:''}`:''}${!r.report&&r.candidateSources?.length?button('resume','从已搜资料继续','solid'):''}${button('recheckObject','重新核实研究对象','outline')}${button('rerun','重新研究','outline')}</section><section class="panel"><h3>研究覆盖</h3>${studyCost(r)}${r.plan?.tracks?.length?'<div class="research-tracks">'+r.plan.tracks.map(t=>'<span class="tag">'+e(t.name)+'</span>').join('')+'</div>':''}${r.queries?.length&&r.candidateSources?.length?'<p class="tiny">'+r.queries.length+' 次检索 · '+(r.candidateSources?.length||0)+' 条原题候选 · '+facts().length+' 个已采用来源</p>':''}<div class="mini"><div>${facts().length} 个来源 · ${usable().length} 张已分析图片<br>${r.report?.directions?.length||0} 个设计方向 · ${r.report?.comparisons?.length||0} 组跨文化比较</div></div>${r.cost?`<p class="tiny">实际模型 ${e(r.model?.models?.join('、')||r.model?.name)}<br>接口确认金额 ${(r.cost.actual||0).toFixed(6)} ${e(r.cost.currency)}<br>成功调用估算 ${(r.cost.estimated||0).toFixed(6)} · 失败待确认 ${(r.cost.uncertain||0).toFixed(6)}<br>预算上限 ${r.cost.limit} · ${r.cost.calls.length} 次接口记录</p>`:''}${hosted&&r.cost?.uncertain?button('billingReconcile','核对待确认费用','outline'):''}<h3>文化特点</h3>${B.section(r,'culture')||'<p class="sub">暂无足够原文依据，保留资料缺口。</p>'}</section></div>`
}
function gallery(){return detailCardId?TM_VIEW.cardDetail(r,cards().find(c=>c.id===detailCardId)):TM_VIEW.gallery(r,group)}
function openCard(id){if(!cards().some(c=>c.id===id))return;galleryScroll=window.scrollY;detailCardId=id;r.active=id;tab=1;history.pushState(null,'','#task='+r.id+'&card='+id);draw();window.scrollTo({top:0})}
function backGallery(){detailCardId=null;tab=1;history.replaceState(null,'','#task='+r.id);draw();requestAnimationFrame(()=>window.scrollTo({top:galleryScroll}))}
async function extractElements(cardId,elementId=null){
 if(busy)return toast('请等待当前操作完成')
 if(!hosted)return toast('自动识别需要连接本机工作台')
 const target=r;busy=true
 const status=document.createElement('p');status.className='note';status.id='elementProgress';status.textContent='正在定位局部纹样…';root.prepend(status)
 try{
  await post('elements',{id:r.id,cardId:cardId||undefined,elementId:elementId||undefined})
  for(;;){await new Promise(resolve=>setTimeout(resolve,1400));const job=await post('research-advance',{id:target.id});status.textContent=job.progress?.message||'正在提取局部'
   if(job.state!=='running'){if(job.state==='failed')throw Error(job.error||'局部提取未完成');if(!job.result)throw Error(job.error||'提取中断');snap();mergeResult(target,job.result);store();break}}
 }catch(error){toast(error.message)}finally{busy=false;status.remove();draw()}
}
async function elementEditor(id,manualCardId=null){
 if(!hosted)return toast('调整选区需要本机工作台，已有 PNG 与 SVG 可直接导出')
 if(busy)return toast('请等待当前操作完成')
 const old=r.elements?.find(x=>x.id===id),c=cards().find(c=>c.id===(old?.cardId||manualCardId))
 if(!c)return
 dialog(old?'调整元素选区与色层':'手动提取局部',`<p class="sub">在原图拖动框选。取消背景色层可获得透明局部和轮廓。调整选区后，原有文字分析需要重新核对。</p><label>提取用途<select id="elementScope"><option value="subject" ${old?.scope==='subject'?'selected':''}>主体取色 · 排除展示背景</option><option value="motif" ${old?.scope!=='subject'?'selected':''}>具体纹样与形状</option></select></label><label>元素名称<input id="elementName" maxlength="90" value="${e(old?.name||'局部元素')}"></label><div id="elementCanvas" class="picker">正在读取图片…</div><p id="elementRect" class="tiny"></p><div id="elementLayers">${old?old.palette.map((p,i)=>`<label class="layer-choice"><input type="checkbox" data-layer="${i}" ${old.layers.includes(i)?'checked':''}><span style="background:${p.hex}"></span>${p.hex} ${(p.ratio*100).toFixed(1)}%</label>`).join(''):''}</div><p class="tiny">修改选区后会重新计算颜色，默认保留全部色层，不按最大色块猜背景。请用主体分割排除背景。颜色占比始终以完整选区为分母。</p><button id="saveElement" class="solid">保存并提取</button><p id="elementError" role="status"></p>`)
 try{
  const src=await cachedAsset(c.id,r.id),img=new Image();img.src=src;await img.decode()
  const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;$('#elementCanvas').replaceChildren(canvas)
  const g=canvas.getContext('2d'),toPixel=b=>({x:b.x/1000*canvas.width,y:b.y/1000*canvas.height,w:b.w/1000*canvas.width,h:b.h/1000*canvas.height})
  let box=old?.box||null,start,changed=false
  const paint=()=>{g.clearRect(0,0,canvas.width,canvas.height);g.drawImage(img,0,0);if(box){const p=toPixel(box);g.fillStyle='#154f3c33';g.fillRect(p.x,p.y,p.w,p.h);g.lineWidth=2;g.strokeStyle='#fff';g.strokeRect(p.x,p.y,p.w,p.h);$('#elementRect').textContent=`位置 ${Math.round(box.x/10)}%, ${Math.round(box.y/10)}% · 宽 ${Math.round(box.w/10)}% · 高 ${Math.round(box.h/10)}%`}}
  const point=ev=>{const rect=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(1000,(ev.clientX-rect.left)/rect.width*1000)),y:Math.max(0,Math.min(1000,(ev.clientY-rect.top)/rect.height*1000))}}
  canvas.onpointerdown=ev=>{start=point(ev);canvas.setPointerCapture(ev.pointerId)}
  canvas.onpointermove=ev=>{if(!start)return;const p=point(ev);box={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)};paint()}
  canvas.onpointerup=ev=>{if(!start)return;canvas.onpointermove(ev);start=null;changed=true;$('#elementLayers').innerHTML='新选区将在保存后重新计算色层。'}
  paint()
  $('#saveElement').onclick=async()=>{
   if(!box||box.w<1||box.h<1){$('#elementError').textContent='请拖动框选清楚的局部。';return}
   const save=$('#saveElement');save.disabled=true
   try{
    const layers=old&&!changed?[...$('#elementLayers').querySelectorAll('input:checked')].map(n=>+n.dataset.layer):null
    if(layers?.length===0)throw Error('至少保留一个颜色层。')
    const next=await post('element-edit',{id:r.id,elementId:old?.id,cardId:c.id,box,layers,scope:$('#elementScope').value,name:$('#elementName').value})
    snap();r.elements=next.elements;r.updated=next.updated;close();store();draw()
   }catch(error){$('#elementError').textContent=error.message}finally{save.disabled=false}
  }
 }catch(error){$('#elementError').textContent=error.message}
}
function elementDownload(id,format){
 const element=r.elements?.find(x=>x.id===id);if(!element)return
 const payload=format==='svg'?element.svg:element[format==='crop'?'crop':'cutout']
 if(!payload)return toast('没有可导出的局部')
 const name=(element.name||'局部元素').replace(/[<>:"/\\|?*]/g,'_'),anchor=document.createElement('a')
 anchor.href=format==='svg'?URL.createObjectURL(new Blob([payload],{type:'image/svg+xml'})):payload
 anchor.download=name+(format==='svg'?'-像素轮廓.svg':format==='crop'?'-原图局部.png':'-色层.png');anchor.click()
 if(format==='svg')setTimeout(()=>URL.revokeObjectURL(anchor.href),5000)
}

function analysisView(){const parts=[['coreValue','核心价值'],['competitors','竞品对照'],['elements','纹样与形状'],['visuals','多图分析'],['palettes','推荐配色'],['comparisons','跨文化参考'],['cases','设计案例']];return '<nav class="analysis-nav" aria-label="综合分析栏目">'+parts.map(([key,label])=>'<button type="button" data-act="analysisPart" data-id="'+key+'" aria-pressed="'+(key===analysisPart)+'" class="'+(key===analysisPart?'on':'')+'">'+label+'</button>').join('')+'</nav><div id="analysis-content">'+(analysisPart==='elements'?TM_ELEMENTS.view(r):sectionBlock(analysisPart))+'</div>'}
function downloadObject(id,svg){const item=r.elements?.find(e=>e.id===id);if(!item?.objectCutout)return;const url=svg?URL.createObjectURL(new Blob([item.objectSvg],{type:'image/svg+xml'})):item.objectCutout,link=document.createElement('a');link.href=url;link.download=item.name+(svg?'-对象轮廓.svg':'-对象.png');link.click();if(svg)setTimeout(()=>URL.revokeObjectURL(url),5000)}
async function refineObject(id){
 const item=r.elements?.find(e=>e.id===id);if(!item||busy)return
 dialog('分离具体纹样或形状','<p class="sub">在要保留的纹样上点一下；切换“排除”后可点掉背景。边界不合适时可继续加点修正。</p><div class="row"><label><input type="radio" name="pointMode" value="keep" checked>保留</label><label><input type="radio" name="pointMode" value="remove">排除</label><label><input type="radio" name="pointMode" value="box">框住单个纹样</label><button type="button" id="clearPoints">清除点</button></div><canvas id="segmentPicker" style="width:100%;touch-action:none"></canvas><p id="pointStatus" class="tiny"></p><button id="applySegment" class="solid">开始本机分割</button><p class="tiny">处理原图中的可见部分。不会补画遮挡内容。</p>')
 const canvas=$('#segmentPicker'),ctx=canvas.getContext('2d'),image=new Image(),points=[...(item.segmentationPoints||[])];let promptBox=item.segmentationBox||null,boxStart=null;image.src=item.crop
 await image.decode();canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
 const paint=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);if(promptBox){ctx.strokeStyle='#16815e';ctx.lineWidth=3;ctx.strokeRect(promptBox.x/1000*canvas.width,promptBox.y/1000*canvas.height,promptBox.w/1000*canvas.width,promptBox.h/1000*canvas.height)}for(const p of points){ctx.beginPath();ctx.arc(p.x/1000*canvas.width,p.y/1000*canvas.height,Math.max(4,canvas.width/100),0,Math.PI*2);ctx.fillStyle=p.positive?'#0d8765':'#cf472c';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()}$('#pointStatus').textContent=points.length+' 个标记点'};paint()
 const toPoint=ev=>{const rect=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(1000,(ev.clientX-rect.left)/rect.width*1000)),y:Math.max(0,Math.min(1000,(ev.clientY-rect.top)/rect.height*1000))}};canvas.onpointerdown=ev=>{if(document.querySelector('[name=pointMode]:checked').value==='box'){boxStart=toPoint(ev);canvas.setPointerCapture(ev.pointerId)}};canvas.onpointermove=ev=>{if(boxStart){const p=toPoint(ev);promptBox={x:Math.min(p.x,boxStart.x),y:Math.min(p.y,boxStart.y),w:Math.abs(p.x-boxStart.x),h:Math.abs(p.y-boxStart.y)};paint()}};canvas.onpointerup=()=>{boxStart=null};
 canvas.onclick=ev=>{if(document.querySelector('[name=pointMode]:checked').value==='box')return;if(points.length>=32)return toast('最多32个标记点');const rect=canvas.getBoundingClientRect();points.push({x:Math.max(0,Math.min(1000,(ev.clientX-rect.left)/rect.width*1000)),y:Math.max(0,Math.min(1000,(ev.clientY-rect.top)/rect.height*1000)),positive:document.querySelector('[name=pointMode]:checked').value==='keep'});paint()}
 $('#clearPoints').onclick=()=>{points.splice(0);promptBox=null;paint()}
 $('#applySegment').onclick=async()=>{if(!points.some(p=>p.positive))return toast('请先在要保留的对象上点一下');const target=r;busy=true;close();toast('正在本机分割，结果会保留原图出处');try{await post('element-segment',{id:target.id,elementId:id,points,promptBox});for(;;){await new Promise(resolve=>setTimeout(resolve,1200));const job=await post('research-advance',{id:target.id});if(job.state==='failed')throw Error(job.error);if(job.state==='done'){snap();mergeResult(target,job.result);store();draw();break}}}catch(error){toast(error.message)}finally{busy=false}}
}
async function showDirectionPrompt(id){
 const direction=r.report?.directions?.find(d=>d.id===id);if(!direction)return
 if(busy)return toast('请等待当前操作完成');if(!hosted)return toast('请在本机工作台查看和编辑生图提示词')
 let pool=[];try{const context=await post('design-image-context',{id:r.id,directionId:id,direction,selected:r.cards.filter(c=>c.keep).map(c=>c.id)});pool=context.pool;r.imagePlans||={};if(context.plan)r.imagePlans[id]=context.plan;else delete r.imagePlans[id];r.updated=context.updated;store()}catch(error){return toast(error.message)}
 dialog('提示词与参考图 · '+direction.title,TM_IMAGES.promptEditor(r,direction,pool))
 const form=$('#designPromptForm');if(form)form.onsubmit=async ev=>{ev.preventDefault();const errorBox=$('#designPromptError'),submit=form.querySelector('button[type=submit]');submit.disabled=true;try{const result=await post('design-image-edit',{id:r.id,directionId:id,prompt:form.elements.prompt.value,avoid:form.elements.avoid.value,referenceIds:[...form.querySelectorAll('[name=referenceIds]:checked')].map(n=>n.value)});r.imagePlans||={};r.imagePlans[id]=result.plan;r.updated=result.updated;store();close();draw()}catch(error){errorBox.hidden=false;errorBox.textContent=error.message;submit.disabled=false}}
 for(const img of $('#dlgbody').querySelectorAll('img[data-card-id]'))cachedAsset(img.dataset.cardId,r.id).then(url=>{if(img.isConnected)img.src=url}).catch(()=>{})
}
async function directionImage(id,planOnly=false){
 if(busy)return toast('请等待当前操作完成');if(!hosted)return toast('请在本机工作台中使用生图功能');if(!config.imageEnabled)return settings()
 const target=r,direction=target.report?.directions?.find(d=>d.id===id);if(!direction)return
 busy=true;close();tab=3;progress={stage:'image-plan',message:'准备这个方向的提示词与参考图'};draw();const requestId=crypto.randomUUID()
 try{
  const job=await post(planOnly?'design-image-plan':'design-image',{id:target.id,directionId:id,requestId,direction,selected:target.cards.filter(c=>c.keep).map(c=>c.id),aspectRatio:target.imageAspectRatio||'1:1'})
  for(;;){await new Promise(resolve=>setTimeout(resolve,1400));const state=await post('research-advance',{id:target.id});if(state.result)mergeResult(target,state.result);progress=state.progress;if(r===target)draw();if(state.state==='failed')throw Error(state.error||'本次生图未完成');if(!['running','refreshing'].includes(state.state))break}
  store();const run=target.imageRuns?.find(x=>x.requestId===requestId);if(run?.error)toast(run.error);if(planOnly&&run?.status==='plan-ready'){busy=false;await showDirectionPrompt(id)}
 }catch(error){toast(error.message)}finally{busy=false;progress=null;await updateQuota();if(r===target){store();draw()}}
}
async function downloadGenerated(id){try{const blob=await post('generated-asset',{id:r.id,runId:id}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='TraceMuse-'+id+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}catch(error){toast(error.message)}}
function sectionBlock(key){const html=B.section(r,key),references=key==='comparisons',coreRelated=['coreValue','competitors'].includes(key);return `<section class="panel" style="margin-bottom:20px"><div class="spread"><h2>${B.headings[key]}</h2><div class="row"><label style="margin:0;font-weight:400"><input type="checkbox" data-section="${key}" ${r.sections?.[key]!==false?'checked':''}>保留</label>${coreRelated?button('updateCore','按拆解更新分析','outline'):references?button('improveReferences','补充东西方相关设计','outline'):button('refresh','重新生成这一部分','outline',key)}</div></div>${references?`<p class="sub">从“${e(r.referencePlan?.theme||r.topic)}”的共同创作主题出发，比较东方与西方有出处的作品，关注构图、造型、色彩和文化元素的转化。</p>`:''}<div class="report-grid">${html||'<p class="sub">当前材料不足，可继续补查相关作品与清晰原图。</p>'}</div></section>`}
async function coreContextEditor(){
 if(busy)return toast('请等待当前操作完成')
 dialog('补充对象信息','<form id="coreContextForm"><p>填写你掌握的项目定位、媒介、受众和事实。这里的信息会标为“用户提供”，不会冒充外部资料。</p><label>已知信息<textarea name="context" rows="7" maxlength="3000">'+e(r.context?.userFacts||'')+'</textarea></label><p class="tiny">保存并分析会复用现有资料，更新核心价值、竞品对照与设计建议，单次费用上限 $'+Math.min(.2,config.budget||.6).toFixed(2)+'，不会新占研究次数。</p><div class="row"><button type="submit" class="solid">保存并更新分析</button><button type="button" id="saveContextOnly" class="outline">只保存信息</button></div><p id="coreContextError" role="status"></p></form>')
 const form=$('#coreContextForm')
 const save=async analyze=>{try{const value=form.elements.context.value;await post('research-edit',{id:r.id,context:value});r.context={userFacts:value};r.coreValueStale=true;close();draw();if(analyze)await updateCoreValue()}catch(error){const node=$('#coreContextError');if(node)node.textContent=error.message;else toast(error.message)}}
 form.onsubmit=event=>{event.preventDefault();save(true)};$('#saveContextOnly').onclick=()=>save(false)
}
async function updateCoreValue(){
 if(busy)return toast('请等待当前操作完成');if(!hosted)return toast('请连接云端工作台')
 const target=r;busy=true;tab=0;progress={stage:'core-value',message:'拆解定位、媒介、受众与核心价值',percent:10};draw()
 try{const job=await post('core-value',{id:r.id,context:r.context?.userFacts||''});for(;;){await new Promise(resolve=>setTimeout(resolve,1700));const state=await post('research-advance',{id:target.id});if(state.result)mergeResult(target,state.result);progress=state.progress;if(r===target)draw();if(state.state==='failed')throw Error(state.error||'更新尚未完成');if(state.state!=='running')break}}catch(error){toast(error.message)}finally{busy=false;progress=null;if(r===target){store();draw()}}
}

async function improve(mode='gaps'){
 if(busy)return toast('请等待当前操作完成');if(!hosted)return toast('补查需要本机启动版');if(!config.enabled)return settings()
 const target=r,previousTab=tab;busy=true;detailCardId=null;tab=0;progress={message:mode==='references'?'寻找东西方主题设计参考':'准备补充资料',percent:0};draw()
 try{const job=await post('improve',{id:target.id,mode,purpose:target.purpose,selected:cards().filter(c=>c.keep).map(c=>c.id),sections:target.sections,regions:cards().filter(c=>c.region).map(c=>({id:c.id,region:c.region})),directionEdits:target.report?.directions||[]});for(;;){await new Promise(resolve=>setTimeout(resolve,1700));const state=await post('research-advance',{id:target.id});progress=state.progress;draw();if(!['running','refreshing'].includes(state.state)){if(!state.result)throw Error(state.error||'补查未完成');snap();mergeResult(target,state.result);break}}}
 catch(error){toast(error.message)}finally{busy=false;progress=null;tab=previousTab;if(r===target){store();draw()}}
}
async function zoom(id){const c=cards().find(c=>c.id===id);if(!c)return;dialog('查看原图','<p>正在读取清晰原图…</p>');$('#dialog').classList.add('image-dialog');try{let url=c.imageUrl;if(hosted){if(!cache.has(id))cache.set(id,URL.createObjectURL(await post('asset',{id:r.id,cardId:id})));url=cache.get(id)}if($('#dialog').open)$('#dlgbody').innerHTML=`<img class="zoom-image" src="${e(url)}" alt="${e(TM_VIEW.title(c))}"><p>${a(c.imagePage,'查看来源页面')}</p>`}catch(error){$('#dlgbody').textContent='原图暂时无法读取，可打开原始图文页面查看。'}}
function exportView(){return `<div class="panel"><div class="spread"><div><h2>你的视觉调研报告</h2><p class="sub">已选的栏目、素材与设计方向会出现在报告里。</p></div><div class="row">${button('download','下载 HTML','solid')}${hosted?button('saveLocal','保存本机副本','outline'):''}</div></div><p class="tiny">公开参考图保留在线原图和出处，需要网络显示。使用条件不明时不打包原图。私人图片仍需单独授权。</p>${config.cloud?'<section id="sharingControls" class="sharing-controls"></section>':''}<iframe id="preview" class="report" title="报告预览" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe></div>${config.cloud?feedbackHTML():''}`}
function draw(){
 revision++;canvasAction=null;if(!r){home();applyCloudUI();return}
 r.sections||={};r.warnings||=[];r.cards||=[];r.sources||=[];TM_DEDUPE.dedupeCards(r);TM_IMAGES.setConfig({...config,busy,progress:progress?.message})
 document.title=r.topic+' · TraceMuse'
 root.innerHTML=`<div class="title"><div><div class="eyebrow">CULTURAL VISUAL RESEARCH</div><h1>${e(r.topic)}</h1><div class="sub">${e(r.purpose||'文化视觉研究')}</div></div><div class="row">${r.publicOrigin?'<span class="tag">公共方向 · 我的设计副本</span>':''}${button('undo','撤销','outline')}${button('purpose','调整用途','outline')}${button('settings','模型设置')}</div></div><nav class="tabs">${tabs.map((s,i)=>button('tab',`<span>0${i+1}</span>${s}`,i===tab?'on':'',i)).join('')}</nav>${TM_VIEW.gaps(r,{hosted,busy})}${r.elementUsage?'<p class="tiny">单独主体／纹样识别累计：$'+Number(r.elementUsage.actual||0).toFixed(5)+'；未确认 $'+Number((r.elementUsage.estimated||0)+(r.elementUsage.uncertain||0)).toFixed(5)+'</p>':''}${[()=>overview(),()=>gallery(),()=>analysisView(),()=>((busy&&progress?.stage?.startsWith('image'))?'<div class="note" role="status">'+e(progress.message)+' '+button('cancel','停止并保留已有结果','outline')+'</div>':'')+sectionBlock('directions')+TM_IMAGES.archive(r),()=>exportView()][tab]()}`
 applyCloudUI()
 if(tab===4&&$('#preview')){previewReport();bindFeedback()}
 if(config.cloud){const titleRow=root.querySelector('.title > .row');if(titleRow)titleRow.insertAdjacentHTML('afterbegin',button('visibilityRecord','私密 · 公开设置','outline'));void loadSharing()}
 hydrateImages();hydrateGenerated()
}
async function previewReport(){
 const target=r,embedded={},currentFrame=$('#preview')
 if(hosted)await Promise.allSettled(usable().map(async c=>{
  await cachedAsset(c.id,target.id);const blob=previewBlobs.get(c.id);if(!blob)throw Error('图片缓存尚未就绪')
  embedded[c.id]=await new Promise((yes,no)=>{const reader=new FileReader();reader.onload=()=>yes(reader.result);reader.onerror=no;reader.readAsDataURL(blob)})
 }))
 if(hosted)await Promise.allSettled((target.imageRuns||[]).filter(run=>run.asset&&run.keep!==false).map(async run=>{const blob=await generatedData(run.id,target.id);embedded['generated:'+run.id]=await new Promise((yes,no)=>{const reader=new FileReader();reader.onload=()=>yes(reader.result);reader.onerror=no;reader.readAsDataURL(blob)})}));
 if(r===target&&tab===4&&currentFrame===$('#preview'))currentFrame.srcdoc=B.board(target,embedded)
}
async function refresh(section){
 if(busy)return toast('请等待当前研究完成')
 if(!r.report)return toast('先完成一次自动研究')
 const target=r;busy=true;toast('正在重新生成，使用现有资料与图像分析')
 try{const next=await post('refresh',{id:r.id,section,purpose:r.purpose,selected:cards().filter(c=>c.keep).map(c=>c.id),regions:cards().filter(c=>c.region).map(c=>({id:c.id,region:c.region}))});snap();Object.assign(target,next);store();draw()}catch(err){toast(err.message)}finally{busy=false}
}
async function crop(id){
 const c=cards().find(c=>c.id===id);if(!c)return
 dialog('局部取色',`<p class="sub">拖动框选，或选择整图取色。原始像素比例和 AI 建议比例分别记录。</p><div id="picker" class="picker">正在读取图片…</div><div class="row">${button('full','整图取色','solid')}${button('applyCrop','保留这个选区','outline')}</div><div id="cropPalette"></div>`)
 try{
 let src=c.imageUrl
 if(hosted){if(!cache.has(id))cache.set(id,URL.createObjectURL(await post('asset',{id:r.id,cardId:id})));src=cache.get(id)}
 const image=new Image();image.crossOrigin='anonymous';image.src=src;await image.decode()
 const factor=Math.min(1,1000/Math.max(image.width,image.height)),base=document.createElement('canvas');base.width=Math.round(image.width*factor);base.height=Math.round(image.height*factor)
 const g=base.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,base.width,base.height)
 const cvs=document.createElement('canvas');cvs.width=base.width;cvs.height=base.height;$('#picker').replaceChildren(cvs);const draw=cvs.getContext('2d');let start,selected
 const paint=rect=>{draw.clearRect(0,0,cvs.width,cvs.height);draw.drawImage(base,0,0);if(rect){draw.strokeStyle='#fff';draw.lineWidth=3;draw.strokeRect(rect.x,rect.y,rect.w,rect.h)}}
 const sample=rect=>{const palette=TM.colors(g.getImageData(rect.x,rect.y,rect.w,rect.h).data);if(!palette.length)return toast('选区没有可见像素');selected={rect,palette};$('#cropPalette').innerHTML=palette.map(p=>`<div class="swatch"><b style="background:${p.hex};width:35px;height:25px"></b>${p.hex} · RGB ${p.rgb.join(', ')} · ${(p.ratio*100).toFixed(1)}%</div>`).join('');paint(rect)}
 const point=ev=>{const b=cvs.getBoundingClientRect();return [Math.max(0,Math.min(cvs.width,Math.round((ev.clientX-b.left)*cvs.width/b.width))),Math.max(0,Math.min(cvs.height,Math.round((ev.clientY-b.top)*cvs.height/b.height)))]}
 cvs.onpointerdown=ev=>{start=point(ev);cvs.setPointerCapture(ev.pointerId)}
 cvs.onpointerup=ev=>{if(!start)return;const p=point(ev),rect={x:Math.min(start[0],p[0]),y:Math.min(start[1],p[1]),w:Math.abs(start[0]-p[0]),h:Math.abs(start[1]-p[1])};start=null;if(rect.w&&rect.h)sample(rect)}
 paint();canvasAction={c,full:()=>sample({x:0,y:0,w:cvs.width,h:cvs.height}),apply:()=>{if(!selected)return toast('请先选择区域');snap();c.palette=selected.palette;c.region=selected.rect;c.width=cvs.width;c.height=cvs.height;c.analysisStale=true;c.features={subject:c.features.subject,conflict:'选区已经改变，旧的整体视觉说明已停止采用。'};close();store(true);draw();toast('已保存选区。请重新生成相关配色或设计方向。')}}
 }catch{if($('#picker'))$('#picker').textContent='该图片暂时不能读取像素，可以回原始页面查看。'}
}
async function generatedEmbeddings(target){const embedded={};if(hosted)await Promise.all((target.imageRuns||[]).filter(run=>run.asset&&run.keep!==false).map(async run=>{const blob=await generatedData(run.id,target.id);embedded['generated:'+run.id]=await new Promise((yes,no)=>{const reader=new FileReader();reader.onload=()=>yes(reader.result);reader.onerror=no;reader.readAsDataURL(blob)})}));return embedded}
async function saveFile(local){if(!r?.report)return toast('先完成研究以生成报告');const target=r;let embedded;try{embedded=await generatedEmbeddings(target)}catch(error){return toast('生成图片未读取完整，请重新下载或取消保留后导出：'+error.message)}const html=B.board(target,embedded);if(local){try{const saved=await post('save',{html});dialog('已保存本机副本',`<p>在文件资源管理器中打开以下文件。</p><textarea rows="3" readonly>${e(saved.path)}</textarea>`)}catch(err){toast(err.message)}}else{const href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),link=document.createElement('a');link.href=href;link.download=r.topic.replace(/[<>:"/\\|?*]/g,'_').slice(0,60)+'-调研报告.html';link.click();setTimeout(()=>URL.revokeObjectURL(href),5000)}}
$('#close').onclick=close;$('#dialog').onclick=ev=>{if(ev.target===$('#dialog'))close()}
$('#logo').onclick=()=>{if(busy)return toast('正在研究，可先停止');r=null;draw()}
$('#fresh').onclick=()=>{if(busy)return toast('正在研究，可先停止');r=null;draw()}
$('#library').onclick=showHistory
document.addEventListener('change',async ev=>{
 const node=ev.target;
 if(node.dataset.elementKeep){if(busy){node.checked=!node.checked;return}const el=r.elements?.find(x=>x.id===node.dataset.elementKeep);if(el)try{const next=await post('element-edit',{id:r.id,elementId:el.id,keep:node.checked});r.elements=next.elements;store()}catch(error){node.checked=!node.checked;toast(error.message)}return}
 if(node.dataset.keep){snap();const c=cards().find(c=>c.id===node.dataset.keep);if(c)c.keep=node.checked;store(true);draw()}
 if(node.dataset.section){snap();r.sections[node.dataset.section]=node.checked;store(true);draw()}
 if(node.dataset.imageKeep){if(busy){node.checked=!node.checked;return}try{const next=await post('design-image-keep',{id:r.id,runId:node.dataset.imageKeep,keep:node.checked});r.imageRuns=next.imageRuns;r.updated=next.updated;store()}catch(error){toast(error.message);node.checked=!node.checked}}
 if(node.dataset.direction){snap();const direction=r.report?.directions.find(x=>x.id===node.dataset.direction);if(direction)direction.keep=node.checked;store(true)}
})
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,id=b.dataset.id
 if(act==='cloudLogout'){clearTimeout(saveTimer);saveEdits();await cloudSave;await TM_CLOUD.logout();return}
 if(act==='visibilityRecord'){await loadSharing();dialog('研究公开设置',sharingHTML(publicationStates.get(r.id)));return}
 if(act==='publishRecord'||act==='unpublishRecord'){if(busy)return toast('请等待研究结束后再更改公开状态');b.disabled=true;try{const id=r.id;clearTimeout(saveTimer);saveEdits();await cloudSave;const result=await post(act==='publishRecord'?'cloud/publish':'cloud/unpublish',{id});publicationStates.set(id,result);if($('#dialog').open)close();if(r?.id===id)renderSharing();toast(result.published?'已公开，大家可以在公共研究中浏览':'已取消公开，个人档案仍保留')}catch(error){toast(error.message)}finally{b.disabled=false}return}
 if(act==='useSubjectColors'){try{const next=await post('element-edit',{id:r.id,elementId:id,useForColor:true});r.elements=next.elements;const item=r.elements.find(x=>x.id===id);r.cards.find(c=>c.id===item.cardId).colorSubjectId=id;draw();toast('已切换主体配色；配色建议可重新生成')}catch(error){toast(error.message)}return}
 if(act==='confirmObject'){const item=r.elements?.find(x=>x.id===id);if(!item)return;b.disabled=true;try{const next=await post('element-edit',{id:r.id,elementId:id,objectConfirmed:!item.objectConfirmed});snap();r.elements=next.elements;r.updated=next.updated;store();draw()}catch(error){toast(error.message);b.disabled=false}return}
 if(act==='refineElement')return refineObject(id)
 if(act==='downloadObject')return downloadObject(id,false)
 if(act==='downloadObjectShape')return downloadObject(id,true)
 if(act==='billingReconcile'){b.disabled=true;try{const next=await post('billing-reconcile',{id:r.id});r.cost=next.cost;store();draw();toast(next.missingIds&&!next.checked?'待核记录缺少平台生成编号，需对照 OpenRouter 账单；原预留继续保留':'核对 '+next.checked+' 笔，可确认 '+next.reconciled+' 笔')}catch(error){toast(error.message);b.disabled=false}return}
 if(act==='startDirectionImage')return directionImage(id)
 if(act==='directionImagePrompt')return showDirectionPrompt(id)
 if(act==='prepareDirectionPrompt')return directionImage(id,true)
 if(act==='imageSettings')return settings()
 if(['reconcileImageBilling','acknowledgeImageBilling'].includes(act)){if(busy)return toast('请等待当前操作完成');b.disabled=true;try{const next=await post(act==='reconcileImageBilling'?'design-image-reconcile':'design-image-acknowledge',{id:r.id,runId:id});const at=r.imageRuns.findIndex(x=>x.id===id);r.imageRuns[at]=next.run;r.updated=next.updated;store();draw()}catch(error){toast(error.message);b.disabled=false}return}
 if(act==='downloadGenerated')return downloadGenerated(id)
 if(act==='retryGeneratedDownload'){if(busy)return toast('请等待当前操作完成');b.disabled=true;try{const next=await post('design-image-download',{id:r.id,runId:id});const at=r.imageRuns.findIndex(x=>x.id===id);r.imageRuns[at]=next.run;r.updated=next.updated;generatedCache.delete(r.id+':'+id);generatedDataCache.delete(r.id+':'+id);store();draw()}catch(error){toast(error.message);b.disabled=false}return}
 if(act==='reviewElement')return extractElements('',id)
 if(act==='extractElements')return extractElements(id)
 if(act==='editElement')return elementEditor(id)
 if(act==='manualElement')return elementEditor(null,id)
 if(act==='downloadCrop')return elementDownload(id,'crop')
 if(act==='downloadCutout')return elementDownload(id,'cutout')
 if(act==='downloadShape')return elementDownload(id,'svg')
 if(act==='settings')return settings()
 if(act==='finishSettings'){close();draw();return}
 if(act==='open')return openRecord(id)
 if(act==='backupArchive')return backupArchive()
 if(!r)return
 if(act==='tab'){detailCardId=null;tab=+id;window.scrollTo({top:0});if(r)history.replaceState(null,'','#task='+r.id);draw();return}
 if(act==='analysisPart'){analysisPart=id;draw();document.querySelector('.analysis-nav')?.scrollIntoView({block:'start'});return}
 if(act==='group'){detailCardId=null;group=id;draw();return}
 if(act==='card')return openCard(id)
 if(act==='backGallery')return backGallery()
 if(act==='zoom')return zoom(id)
 if(act==='coreContext')return coreContextEditor()
 if(act==='updateCore')return updateCoreValue()
 if(act==='improve')return improve('gaps')
 if(act==='improveReferences')return improve('references')
 if(act==='showRejected'){detailCardId=null;group='unverified';tab=1;draw();return}
 if(act==='crop')return crop(id)
 if(act==='full')return canvasAction?.full()
 if(act==='applyCrop')return canvasAction?.apply()
 if(act==='refresh')return refresh(id)
 if(act==='editDirection'){
 const direction=r.report?.directions.find(x=>x.id===id);if(!direction)return
 dialog('修改创意方向',`<form id="direction"><label>方向名称<input name="title" value="${e(direction.title)}"></label><label>创意说明<textarea name="concept" rows="4">${e(direction.concept)}</textarea></label><label>选择依据<textarea name="rationale">${e(direction.rationale)}</textarea></label><label>具体应用 · 每行一项<textarea name="applications" rows="4">${e(TM_IMAGES.applications(direction).join('\n'))}</textarea></label><button class="solid">保存修改</button></form>`)
 $('#direction').onsubmit=ev=>{ev.preventDefault();snap();const form=ev.currentTarget;for(const k of ['title','concept','rationale'])direction[k]=form.elements[k].value.trim().slice(0,1200);direction.applications=form.elements.applications.value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,8);direction.edited=true;close();store(true);draw()};return
 }
 if(act==='download')return saveFile(false)
 if(act==='saveLocal')return config.cloud?backupArchive():saveFile(true)
 if(act==='cancel')return post('cancel',{id:r.id})
 if(act==='resume')return improve('gaps')
 if(act==='submitClarification'){const answer=document.querySelector('#clarificationAnswer')?.value?.trim();if(!answer)return toast('请补充一个区分线索');const target=r;busy=true;try{const job=await post('improve',{id:r.id,clarification:answer});await followActiveTask(job,target)}catch(error){toast(error.message)}finally{busy=false;draw()}return}
 if(act==='recheckObject'){const target=r;busy=true;try{const job=await post('improve',{id:r.id,recheckObject:true});await followActiveTask(job,target)}catch(error){toast(error.message)}finally{busy=false;draw()}return}
 if(act==='rerun')return begin(r.topic,r.purpose,null,r.context?.userFacts||'')
 if(act==='undo'){if(busy)return toast('请先等待当前操作完成');const last=undo.pop();if(last){const paidCost=r.cost,models=r.model,imageRuns=r.imageRuns,imageUsage=r.imageUsage;Object.assign(r,last);r.cost=paidCost;r.model=models;if(imageRuns)r.imageRuns=imageRuns;if(imageUsage)r.imageUsage=imageUsage;store(true);draw()}return}
 if(act==='openDirections'){tab=3;draw();window.scrollTo({top:0,behavior:'smooth'});return}
 if(act==='purpose'){dialog('调整设计用途',`<form id="purpose"><label>新的用途<input maxlength="240" value="${e(r.purpose)}"></label><p class="tiny">资料和图片会保留，设计方向和推荐配色需按新用途重新生成。</p><button class="solid">保存用途</button></form>`);$('#purpose').onsubmit=ev=>{ev.preventDefault();snap();r.purpose=$('#purpose input').value.trim();if(r.report){if(!r.publicOrigin)r.report.directions=[];r.report.palettes=[]}close();store(true);draw()};return}
})
if(!TM_CONFIG.model.cloud)try{const open=indexedDB.open('trace-muse-research-v1',1);open.onupgradeneeded=()=>open.result.createObjectStore('tasks',{keyPath:'id'});db=await req(open);records=await req(db.transaction('tasks').objectStore('tasks').getAll())
for(const item of records){if(item.cost?.calls?.length===1&&item.cost.calls[0].status==='failed'&&item.warnings?.some(s=>/HTTP\s*401|接口返回\s*401/.test(s))){const call=item.cost.calls[0];Object.assign(call,{httpStatus:401,cost:0,estimated:undefined,uncertain:0,billing:'rejected_without_model_execution'});Object.assign(item.cost,{spent:0,actual:0,estimated:0,uncertain:0,accountingCorrection:'历史401预留已释放，不表示平台退款'});db.transaction('tasks','readwrite').objectStore('tasks').put(item)}}
}catch{}
if(hosted)try{config=await post('capabilities');await refreshHistory()}catch{}
async function refreshHistory(){
 if(!hosted)return
 const history=await post('research-history')
 for(const row of history.items){const old=records.find(x=>x.id===row.id);if(!old)records.push(row);else{old.hasReport=row.hasReport;old.sourcesCount=row.sourcesCount;old.imagesCount=row.imagesCount;old.generatedCount=row.generatedCount;if(!old.report&&row.hasReport)old.serverOnly=true}}
 return history
}
async function showHistory(){
 let history;try{history=await refreshHistory()}catch(error){toast('服务器档案暂未读取到，仍可查看浏览器记录：'+error.message)}
 const content=()=>`<p class="sub">${history?history.total+' 份云端档案，应用不设自动到期时间。请定期下载备份。':'浏览器中的调研记录。'}${history?.damaged?.length?' '+history.damaged.length+' 份文件需检查，未自动删除。':''}</p><input id="historySearch" type="search" placeholder="搜索主题或用途" aria-label="搜索调研记录"><div id="historyRows" class="scroll">${list(1000)||'<p>还没有研究记录。</p>'}</div>${hosted?'<button type="button" data-act="backupArchive" class="outline">下载全部档案备份</button><p class="tiny">备份包括调研内容和已生成的图片，不包含 API Key。请保存到自己的网盘或磁盘。</p>':''}`
 dialog('我的调研',content());$('#historySearch').oninput=event=>$('#historyRows').innerHTML=list(1000,event.target.value)||'<p>没有匹配的调研。</p>'
}
async function openRecord(id){
 if(busy)return toast('请先等待或停止当前研究')
 clearTimeout(saveTimer);saveEdits();await cloudSave
 const saved=records.find(x=>x.id===id)
 if(hosted){history.replaceState(null,'','#task='+id);r=null;close();await openServerTask();return}
 if(!saved)return toast('没有找到这份调研');r=saved;detailCardId=null;tab=0;undo=[];close();draw()
}
async function backupArchive(){try{await TM_CLOUD.backup()}catch(error){toast(error.message)}}

async function followActiveTask(job,target){
 busy=true;progress=job.progress;draw()
 try{while(['running','refreshing'].includes(job.state)){
  await new Promise(resolve=>setTimeout(resolve,1500));job=await post('research-advance',{id:target.id});if(job.result)mergeResult(target,job.result);progress=job.progress;if(r===target)draw()
 }
 if(job.state==='failed')toast(job.error||'研究未完成，已有记录已保存')
 }catch(error){toast(error.message)}finally{busy=false;progress=null;await updateQuota();if(r===target){store();draw()}}
}
const taskLoads=new Map()
async function openServerTask(){
 const id=new URLSearchParams(location.hash.slice(1)).get('task');if(!id)return
 if(taskLoads.has(id))return taskLoads.get(id)
 const work=loadServerTask();taskLoads.set(id,work);try{return await work}finally{taskLoads.delete(id)}
}
async function loadServerTask(){
 const route=new URLSearchParams(location.hash.slice(1)),id=route.get('task'),cardId=route.get('card');
 if(!hosted||!id||!/^[\w-]{1,80}$/.test(id))return
 const wasDetail=!!detailCardId
 if(r?.id===id){detailCardId=cardId&&cards().some(c=>c.id===cardId)?cardId:null;if(detailCardId||wasDetail)tab=1;draw();await publicDesignIntent();if(!detailCardId&&wasDetail)requestAnimationFrame(()=>window.scrollTo({top:galleryScroll}));return}
 try{const job=await post('research-status',{id});if(job.result){const saved=records.find(x=>x.id===job.result.id);if(saved&&(saved.serverOnly||job.result.updated>saved.updated||(!saved.sources?.length&&job.result.sources?.length&&job.result.cost?.calls?.length>=(saved.cost?.calls?.length||0))))mergeResult(saved,job.result);r=saved||job.result;delete r.serverOnly;if(!saved)records.push(r);detailCardId=cardId&&r.cards.some(c=>c.id===cardId)?cardId:null;r.active=detailCardId||r.active||r.cards?.[0]?.id;tab=detailCardId?1:0;store();draw();if(['running','refreshing'].includes(job.state))followActiveTask(job,r);else await publicDesignIntent()}else toast('这次研究仍在运行，完成后再打开')}catch(error){toast(error.message)}
}
async function publicDesignIntent(){const intent=TM_CLOUD.takePublicDesignIntent?.(r?.id);if(!intent)return;tab=3;draw();await directionImage(intent.directionId)}
addEventListener('hashchange',openServerTask)
addEventListener('popstate',openServerTask)
if(TM_CONFIG.seed?.sources){r=records.find(x=>x.id===TM_CONFIG.seed.id)||TM_CONFIG.seed;if(!records.includes(r))records.push(r);store()}
draw()
await openServerTask()
})().catch(err=>{console.error('TraceMuse initialization',err);document.querySelector('#root').textContent='工作台暂未正常打开，请刷新网页重试；云端已保存的记录仍保留。'})
