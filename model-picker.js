// Search filters choices; it never changes the selected model by itself.
const TM_MODEL_PICKER=(()=>{
 function mount(select,search,note){
  let rows=[],selected='',state='loading',message='',provider='openrouter'
  const normalize=value=>String(value||'').toLocaleLowerCase().trim()
  function render(){
   const query=normalize(search.value),terms=query.split(/\s+/).filter(Boolean),matches=rows.filter(row=>terms.every(term=>normalize(row.name+' '+row.id).includes(term))),chosen=rows.find(row=>row.id===selected)
   const options=[...(chosen&&!matches.includes(chosen)?[chosen]:[]),...matches]
   if(selected&&!chosen)options.unshift({id:selected,name:selected})
   select.replaceChildren(...options.map(row=>{const option=document.createElement('option');option.value=row.id;option.textContent=(query&&row.id===selected?'当前：':'')+row.name+(row.name!==row.id?' · '+row.id:'');return option}))
   if(!selected&&options.length){const empty=document.createElement('option');empty.value='';empty.textContent='请选择模型';select.prepend(empty)}
   select.value=selected
   search.disabled=provider!=='openrouter'
   const info=chosen&&Number.isFinite(chosen.input)&&Number.isFinite(chosen.output)?chosen.id+' · 每百万 token：输入 $'+Number((chosen.input*1e6).toPrecision(5))+' / 输出 $'+Number((chosen.output*1e6).toPrecision(5)):''
   note.textContent=provider==='deepseek'?'DeepSeek 官方目前在本工作台接入 DeepSeek Flash。':state==='loading'?'正在读取可用模型，当前选择已保留。':state==='error'?message+' 当前选择已保留，可重试加载。':!matches.length?'没有匹配的模型，当前选择已保留。':(query?'找到 '+matches.length+' 个匹配模型；打开下拉列表选择。':rows.length+' 个可用模型；可按名称或模型 ID 搜索。')+(info?' '+info:'')+(selected&&!chosen?' 当前模型未列在本次目录中，保存时会重新核查。':'')
  }
  search.oninput=render
  select.onchange=()=>{selected=select.value;render()}
  return {
   value:()=>selected,
   setProvider(next,id){provider=next;selected=id||'';search.value='';rows=next==='deepseek'?[{id:'deepseek-flash',name:'DeepSeek Flash'}]:[];state=next==='deepseek'?'ready':'loading';render()},
   loading(){state='loading';render()},
   loaded(next){rows=next;state='ready';render()},
   failed(error){state='error';message=error;render()}
  }
 }
 return {mount}
})()
