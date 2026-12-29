import {btn,el} from '../detail/forms.mjs'

const fallback='网站正在进行版本更新，暂时停止数据录入，您仍可正常浏览。'
const expected=s=>s.until?'预计恢复 '+s.until.replace('T',' ')+'（北京时间）':'恢复时间待定'
const action=s=>s.paused?'恢复全站录入':'暂停全站录入'
let state,owner=false
const changed=new EventTarget()
let observer
function announce(){
 const paused=state?.paused
 const site=document.getElementById('site')
 if(!site)return
 for(const root of [site,...document.querySelectorAll('dialog[open]:not(.entry-box)')]){
  let bar=root.querySelector(':scope > .entry-notice')
  if(!paused){bar?.remove();continue}
  if(bar?.dataset.version===state.version)continue
  bar?.remove()
  bar=el('div','entry-notice',el('strong','','全站录入已暂停'),el('span','',state.reason),
    el('small','',expected(state)+' · 手动恢复'+(owner?' · 所有者可继续维护':'')))
  bar.dataset.version=state.version
  bar.setAttribute('role','status')
  root.prepend(bar)
 }
 // Keep the form's own disabled state and unsaved values untouched.
 for(const b of document.querySelectorAll('.entry-write')){
  b.inert=!!paused&&!owner
  if(b.inert)b.setAttribute('aria-disabled','true')
  else b.removeAttribute('aria-disabled')
 }
}
export function applyEntry(s,tier){
 if(!s||typeof s.version!=='string'||!/^\d{1,19}$/.test(s.version)||typeof s.paused!=='boolean'||
    typeof s.reason!=='string'||(s.until!==null&&typeof s.until!=='string'))throw Error('录入状态异常，请重新同步')
 if(state&&BigInt(s.version)<=BigInt(state.version))return
 state=s
 owner=tier==='owner'
 observer?.disconnect()
 if(s.paused){
  observer??=new MutationObserver(announce)
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
 }else document.querySelectorAll('.entry-notice').forEach(n=>n.remove())
 announce()
 changed.dispatchEvent(new Event('change'))
}
export function entryButton(rpc){
 const open=()=>{
  const box=el('dialog','entry-box')
  const heading=el('h2','','全站录入管理')
  const badge=el('strong','entry-badge'),content=el('div','entry-content'),status=el('div','entry-status')
  const reason=el('textarea'),until=el('input')
  reason.maxLength=160;reason.rows=3;reason.name='pauseReason';reason.placeholder=fallback
  until.type='datetime-local';until.name='pauseUntil';until.min='2000-01-01T00:00';until.max='2099-12-31T23:59'
  const main=btn('',submit,'primary')
  status.setAttribute('role','status')
  box.setAttribute('aria-label',heading.textContent)
  box.append(el('div','entry-title',heading,badge),content,status,el('div','entry-actions',btn('关闭',()=>box.close()),main))
  function render(){
   const s=state
   badge.textContent=s.paused?'已暂停':'正常录入'
   badge.classList.toggle('paused',s.paused)
   main.textContent=action(s)
   content.replaceChildren()
   if(s.paused)content.append(el('p','',s.reason),el('p','',expected(s)+'。到时不会自动恢复。'))
   else content.append(el('label','','公开暂停原因',reason),el('small','','最多 160 字，留空使用默认公告。请勿填写私人信息。'),
    el('label','','预计恢复时间（选填，北京时间）',until),el('small','','仅供展示，需所有者手动恢复。'))
   content.append(el('p','entry-scope','暂停期间，成员和管理员不能提交数据。所有者仍可维护，浏览和已授权的导出不受影响。'))
  }
  async function submit(){
   const s=state
   if(!s.paused&&!until.reportValidity())return
   const args={version:s.version,paused:!s.paused,reason:s.paused?'':reason.value.trim().replace(/[\r\n\t]+/g,' '),
    until:s.paused?null:until.value||null}
   if(!confirm('确认'+action(s)+'？\n'+(s.paused?'将移除公告，恢复原有录入权限。':
      (args.reason||fallback)+'\n'+expected(args)+' · 需手动恢复')))return
   main.disabled=true;status.textContent='正在提交…'
   try{
    const r=await rpc('setEntry',args)
    status.textContent=r.entry.version===state.version?(args.paused?'已暂停全站录入，公告已生效。':'已恢复全站录入，公告已清除。'):'状态已再次变更，请核对。'
    reason.value=until.value=''
   }catch(e){
    status.textContent=e.message
    try{await rpc('resume')}catch{}
   }finally{main.disabled=false}
  }
  function update(){render();status.textContent='录入状态已更新，请核对。'}
  changed.addEventListener('change',update)
  box.onclose=()=>{changed.removeEventListener('change',update);box.remove()}
  document.body.append(box);render();box.showModal()
  rpc('resume').catch(e=>status.textContent=e.message)
 }
 return btn('全站录入管理',open,'entry-open')
}
export function entryLog(row){
 const {before,after,operator}=row.entry
 const info=after.paused?after:before
 return el('div','mg-audit',el('small','','#'+row.id+' · '+new Date(row.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})),
  el('b','',after.paused?'暂停全站录入':'恢复全站录入'),
  el('div','',operator+' · '+(after.paused?'正常 → 暂停':'暂停 → 正常'),el('small','',info.reason+' · '+expected(info))))
}

