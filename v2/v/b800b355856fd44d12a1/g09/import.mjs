import {popup,el,btn} from '../detail/forms.mjs'
import {draft,parse} from '../detail/model.mjs'
import {importItems,code} from './common.mjs'

export function splitLine(line){
 if(/[,\t]/.test(line))return line.split(/[,\t]/).map(s=>s.trim())
 const hit=line.trim().match(/^(.+?)(?:\s+|(?<=[^\d\s]))(\d{1,3})\s*(?:[（(]\s*(-?\d+(?:\.5)?)\s*[）)])?$/)
 if(!hit)return []
 return [hit[1].trim(),hit[2],hit[3]||'']
}
export function batchDialog({rpc,cards,epoch,data,refresh,tier,state,listFor}){
 const {box,body,action,error,bar}=popup('批量导入')
 const area=el('textarea'),file=el('input'),preview=el('div','batch-preview')
 area.placeholder='姓名90（-6.5）\nUID 90\n中足联ID,82,-65';area.rows=5;area.setAttribute('aria-label','导入内容')
 file.type='file';file.accept='.csv,.tsv,.txt'
 const single=state.tab==='单队名单'
 body.append(el('p','',single?'仅匹配本队。':'跨队同名请用 ID。','每行姓名或 UID 加 CA，括号内可填 PA。也可用 CSV 或制表符分隔标识、CA、PA，支持站内 pid 和中足联 ID。最多 200 行，未收录首次须双填。'),file,area,preview)
 let rows=[]
 const reset=()=>{rows=[];submit.disabled=true;preview.replaceChildren();error.textContent=''}
 area.oninput=reset
 file.onchange=async()=>{reset();area.value=await file.files[0]?.text()||''}
 const pool=single?new Set(listFor(state.team).rows.map(r=>r.p.key)):null
 const index=new Map(),choices=[]
 const title=c=>c.current['name.zh']||data.season?.names[c.uid]||c.current['name.display']
 const name=c=>title(c)+' · '+(c.uid||c.link?.cfl||c.pid)
 for(const c of cards.values()){
  if(pool&&!pool.has(c.pid))continue
  choices.push(c)
  for(const id of [c.uid,c.pid,c.link?.cfl,data.identity[c.uid]?.cfl,...(!c.unlisted?[title(c),c.current['name.display'],...data.identity[c.uid]?.aliases||[]]:[title(c)])]){
   if(!id)continue
   const key=String(id).trim()
   index.set(key,index.has(key)&&index.get(key)!==c?null:c)
  }
 }
 function validate(){
  const seen=new Set(),list=[]
  for(const {who,on,ca,pa} of rows){
   if(!on.checked)continue
   const card=cards.get(who.value)
   if(!card||seen.has(card.pid))throw Error('请核对重复或未匹配的球员')
   seen.add(card.pid)
   const editor=draft(card,data.detail,tier)
   const raw=/^-\d\.5$/.test(pa.value)?String(Number(pa.value)*10):pa.value
   for(const [k,v] of [['ability.ca',ca.value],['ability.pa',raw]])if(v)editor.set(k,parse(data.detail[k],k,v))
   const {pid,rev,edits}=editor.request(epoch)
   list.push({pid,rev,edits})
  }
  return importItems(list)
 }
 function review(){
  error.textContent='';submit.disabled=true
  try{validate();submit.disabled=false}catch(e){error.textContent=e.message}
 }
 const check=action('核对名单',()=>{
  reset()
  const lines=area.value.trim().split(/\r?\n/).filter(Boolean)
  if(/^(标识|UID|pid|中足联ID)[,\t]CA[,\t]PA$/i.test(lines[0]))lines.shift()
  if(lines.length>200||!lines.length)throw Error('每批 1–200 行')
  for(const [i,line] of lines.entries()){
   const [id,x,y,...extra]=splitLine(line)
   if(extra.length||y===undefined)throw Error('第 '+(i+1)+' 行格式有误')
   const card=index.get(id),who=el('select'),on=el('input'),ca=el('input'),pa=el('input'),current=el('small')
   who.add(new Option('请选择球员',''))
   for(const c of single?choices:card?[card]:[])who.add(new Option(name(c),c.pid))
   who.value=card?.pid||''
   on.type='checkbox';on.checked=true;ca.value=x;pa.value=y
   for(const [node,label] of [[who,'匹配'],[on,'选择'],[ca,'CA'],[pa,'PA']]){
    node.setAttribute('aria-label',label+'第'+(i+1)+'行');node.oninput=review
   }
   const describe=()=>{
    const c=cards.get(who.value)?.current
    current.textContent=c?'当前 '+(c['ability.ca']??'-')+' / '+(code(c['ability.pa'])??'-'):'同名或未匹配，请核实 ID'
   }
   describe()
   who.onchange=()=>{on.checked=true;describe();review()}
   preview.append(el('div','import-line',el('label','',on,line),who,current,el('label','','CA',ca),el('label','','PA',pa)))
   rows.push({who,on,ca,pa,current})
  }
  review()
 })
 let blocked=false
 const reconcile=async()=>{
  await refresh()
  for(const r of rows){
   const current=cards.get(r.who.value)
   r.current.textContent=current?'最新 '+(current.current['ability.ca']??'-')+' / '+(code(current.current['ability.pa'])??'-'):'档案已移出，请关闭后重选'
  }
  blocked=false
  check.disabled=false
  retry.hidden=true
  body.inert=false
  error.textContent='已同步。请核对最新值，重新勾选仍需提交的草稿。'
 }
 const retry=action('重新同步并核对',reconcile)
 retry.hidden=true
 async function submitRows(){
  const items=validate()
  try{await rpc('importRatings',{epoch,items})}catch(e){
   if(!e.network&&!e.committed&&!/冲突/.test(e.message))throw e
   blocked=true
   for(const r of rows)r.on.checked=false
   try{await reconcile()}catch{
    retry.hidden=false
    throw Error((e.committed?'该操作已提交。':e.network?'写入结果未知。':'版本冲突，整批未写入。')+'请恢复连接后重新同步并核对。')
   }
   throw Error((e.committed?'该操作已提交。':e.network?'写入结果未知，已重新同步。':'版本冲突，整批未写入。')+'核对最新值后重新勾选要保留的草稿。')
  }
  box.close()
  const saved='已导入 '+items.length+' 人'
  try{
   await refresh()
   document.getElementById('notice').textContent=saved+'，名单已同步'
  }catch{
   const notice=document.getElementById('notice')
   if(notice)notice.textContent=saved+'，名单刷新失败，请重新同步，勿重复导入。'
  }
 }
 const submit=btn('确认导入',async()=>{
  if(blocked)return
  error.textContent=''
  submit.disabled=true
  body.inert=true
  check.disabled=true
  try{await submitRows()}catch(e){error.textContent=e.message}
  finally{
   body.inert=blocked
   check.disabled=blocked
   submit.disabled=blocked||!rows.some(r=>r.on.checked)
  }
 },'primary')
 submit.classList.add('entry-write')
 bar.append(submit)
 reset();box.showModal()
}