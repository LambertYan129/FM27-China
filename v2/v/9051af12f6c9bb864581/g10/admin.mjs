import {entryButton,entryLog} from './entry-mode.mjs'
import {panel} from '../g11/panel.mjs'
import {el,btn} from '../detail/forms.mjs'
import {code} from '../g09/common.mjs'
const tabs={directory:'成员管理',ledger:'定档记录',auditPage:'管理日志'}
const roles={owner:'所有者',admin:'管理员',member:'成员',observer:'观察员',pending:'待审核',disabled:'已停用',rejected:'已拒绝'}
const actions={...roles,apply_signup:'提交新版注册申请',approve_observer:'批准为观察员',approve_member:'批准为成员',reject_signup:'拒绝注册',
 accept_name:'批准改名',deny_name:'拒绝改名',rename:'修改昵称',disable:'停用',reopen:'恢复为观察员',undo:'撤销修改'}
const labels={'ability.ca':'CA','ability.pa':'PA','timeline.2026':'转会与登记','registration.2026':'名单登记','registration.collection':'档案归属','registration.mergedInto':'身份合并','identity.uid':'绑定 UID','roster.2026':'名单状态',status:'状态'}
const small=t=>el('small','',t)
const time=t=>t?new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'时间缺失'
const pair=v=>v?v.map(n=>n==null?'–':code(n)).join(' / '):'前值缺失'
const line=(...nodes)=>el('div','mg-line',...nodes)
const options=(placeholder,list)=>[['',placeholder],...list]
function formField(key,title,values,type='search'){
 const input=el(values?'select':'input')
 input.name=key;input.setAttribute('aria-label',title)
 if(values)for(const [v,text] of values)input.add(new Option(text,v))
 else{
  input.type=type;input.placeholder=title
  if(type==='number'){input.min=0;input.max=150}
 }
 return el('label','',small(title),input)
}
function pager(r,go){
 const n=Math.max(1,Math.ceil(r.total/r.size))
 const button=(text,to,off=false)=>{
  const b=btn(text,()=>go(to));b.disabled=off
  if(to===r.page){b.className='primary';b.setAttribute('aria-current','page')}
  return b
 }
 const bar=el('div','mg-pages',el('span','','共 '+r.total+' 条 · 第 '+r.page+' / '+n+' 页'),button('上一页',r.page-1,r.page<=1))
 for(let i=Math.max(1,r.page-2);i<=Math.min(n,r.page+2);i++)bar.append(button(String(i),i))
 bar.append(button('下一页',r.page+1,r.page>=n))
 const jump=el('input');jump.type='number';jump.min=1;jump.max=n;jump.placeholder='页码';jump.setAttribute('aria-label','跳至页码')
 const move=()=>{if(jump.value&&jump.checkValidity())go(Number(jump.value))}
 jump.onkeydown=e=>{if(e.key==='Enter')move()}
 bar.append(jump,btn('跳转',move))
 return bar
}
function avatar(m){
 const alt=el('span','mg-avatar',(m.nick||'未').slice(0,1))
 if(!m.photo)return alt
 const img=el('img','mg-avatar');img.alt=(m.nick||'成员')+'的头像';img.src=m.photo
 img.onerror=()=>img.replaceWith(alt)
 return img
}
export function adminPanel(rpc,tier,fields,refresh){
 const box=el('dialog','management'),body=el('div','mg-body'),notice=el('div','mg-note')
 const nav=el('nav'),bar=el('div','mg-bar'),filters=el('div','mg-filters')
 const state={directory:{},ledger:{scope:'edits'},auditPage:{}}
 let tab='directory',ticket=0,teams=[],nations=[]
 box.setAttribute('aria-label','管理后台')
 notice.setAttribute('role','status')
 box.append(el('div','mg-top',el('h2','','管理后台'),nav,btn('关闭',()=>box.close())),filters,notice,body,bar)
 box.onclose=()=>{ticket++;body.replaceChildren();box.remove()}
 const run=async(fn,target=notice)=>{
  try{await fn()}catch(e){target.textContent=e.message;target.classList.add('mg-error')}
 }
 function reset(key=tab){
  state[key]=key==='ledger'?{scope:'edits'}:{}
 }
 function record(r,response,panel){
  const who=el('div','mg-who',el('strong','',r.name),small((r.uid?'UID '+r.uid:'无 FM UID')+(r.unlisted?' · 未收录':'')))
  const identity=el('details','mg-id',el('summary','','站内 ID'),small(r.pid))
  if(r.root!==r.pid)identity.append(small('主档 '+r.root))
  if(r.batch_id)identity.append(small('批次 '+r.batch_id))
  if(r.oldName!==r.name)identity.append(small('当时姓名 '+r.oldName))
  who.append(identity)
  const tags=r.fields.map(k=>labels[k]||fields[k]?.label||k)
  const what=r.snapshot?'旧站快照 · 与原库差异':r.imported?'历史导入':r.binding?'身份关联':r.undone?'撤销 #'+r.undone:r.kind==='create'?'新建 · 无前值':r.first?'首次定档 · 无前值':null
  const changes=el('div','mg-change',el('b','',pair(r.before)+' → '+pair(r.after)),small([what,...tags].filter(Boolean).join(' · ')||'无净变化'))
  const version=el('div','mg-status',el('strong',r.latest?'mg-latest':'',r.latest?'全局最新':'已更新至 #'+r.globalID))
  if(r.undoable&&!panel)version.append(btn('撤销此修改',()=>run(async()=>{
   if(!confirm('撤销 '+r.name+' 的 #'+r.id+' 修订？将追加一条记录并保留历史。'))return
   await rpc('reverseEntry',{epoch:response.epoch,pid:r.pid,id:r.id})
   await refresh()
   for(const key of ['directory','ledger'])delete state[key].head
   await load(1,true)
  }),'mg-danger entry-write'))
  return el('div','mg-entry',el('div','',el('b','','#'+r.id+' · v'+r.rev),small(r.nick||'作者缺失'),small(time(r.at))),who,changes,
   el('div','',el('span','',r.then||'缺失 · 参考当前'),r.then?small(r.day):null,r.via?small('入口 '+r.via):null),
   el('div','',r.now||'待核'),version)
 }
 function entries(r,panel=false){
  const wrap=el('div','mg-list')
  if(!r.rows.length)return el('div','mg-empty',panel?'暂无可归属的定档修订':'没有符合条件的修订')
  wrap.append(el('div','mg-entry mg-head',...['记录 / 修改成员','球员','CA / PA 修改前 → 修改后','修改时球队','当前球队','版本状态'].map(s=>el('b','',s))))
  for(const row of r.rows)wrap.append(record(row,r,panel))
  return wrap
 }
 function showContributions(m){
  const drawer=el('dialog','management mg-drawer')
  drawer.setAttribute('aria-label','成员贡献')
  const rows=el('div','mg-body'),pages=el('div','mg-bar'),status=el('div','mg-note')
  const heading=el('h2','',(m.nick||'成员')+' · 最近修改')
  drawer.append(el('div','mg-top',avatar(m),heading,btn('返回成员管理',()=>drawer.close())),status,rows,pages)
  box.append(drawer)
  drawer.onclose=()=>drawer.remove()
  drawer.showModal()
  let head=state.directory.head
  const go=page=>run(async()=>{
   pages.inert=true
   const r=await rpc('ledger',{contributor:m.actor,head,page,epoch:state.directory.epoch,linkVersion:state.directory.linkVersion})
   head=r.head
   const nick=r.rows[0]?.nick
   if(nick){
    heading.textContent=nick+' · 最近修改'
    heading.previousElementSibling.replaceWith(avatar({...m,nick}))
   }
   status.textContent='每人仅列最后一次定档 · 截至 #'+head+' · 身份关联、导入及无作者快照不计贡献'
   rows.replaceChildren(entries(r,true));rows.scrollTop=0
   pages.replaceChildren(pager(r,go));pages.inert=false
  },status)
  go(1)
 }
 function member(m){
  const pending=m.tier==='pending'
  const label=(m.nick||'尚未设置昵称')+(pending?' · 申请 '+m.actor.slice(0,8):'')
  const controls=line(btn('贡献 '+(m.players??'待核')+' 人',()=>showContributions(m),'mg-contribution'))
  if(m.self&&!m.proposal)controls.append(btn('改名',()=>run(async()=>{
   const nick=prompt('新昵称（2–24 字）',m.nick)
   if(!nick)return
   const result=await rpc('myName',{nick})
   await load(state.directory.page,true)
   if(result.pending)notice.textContent='改名申请已提交，待所有者审核。'
  })))
  else if(!m.self&&['admin','owner'].includes(tier)&&m.tier!=='owner'&&(tier==='owner'||m.tier!=='admin')){
   const choices=pending?['approve_observer','approve_member','reject_signup']:['disabled','rejected'].includes(m.tier)?['reopen']:[
    ...(m.proposal?['accept_name','deny_name']:[]),...['member','observer',...(tier==='owner'?['admin']:[])].filter(k=>k!==m.tier),'disable']
   for(const action of choices){
    const text=roles[action]?'设为'+roles[action]:actions[action]
    controls.append(btn(text,()=>run(async()=>{
     const subject=action.endsWith('_name')?m.nick+' → '+m.proposal:label
     if(!confirm('对 '+subject+' 执行「'+text+'」？'))return
     controls.inert=true
     try{
      await rpc('reviewMember',{actor:m.actor,version:m.version,action})
      await load(state.directory.page,true)
     }finally{controls.inert=false}
    }),['disable','reject_signup'].includes(action)?'mg-danger':''))
   }
  }
  return el('div','mg-member',avatar(m),el('div','',el('strong','',label+(m.self?' · 我':'')),small(roles[m.tier]),
   m.proposal?small('申请改名为 '+m.proposal):null),controls)
 }
 function buildForm(){
  const f=el('form','mg-form')
  const field=(...args)=>f.append(formField(...args))
  if(tab==='directory'){
   field('search','搜索昵称');field('tier','成员状态',options('全部角色',[['rename','改名待审核'],...Object.entries(roles)]))
  }
  if(tab==='ledger'){
   field('term','姓名、UID、站内 ID 或 #记录号')
   field('author','修改成员昵称')
   field('team','球队',options('全部球队',teams))
   field('current','球队口径',[['','修改时及入口'],['1','当前球队']])
   field('min','最小年龄',null,'number');field('max','最大年龄',null,'number')
   field('nation','国籍',options('全部国籍',nations.map(n=>[n,n])))
   field('from','开始日期',null,'date');field('to','结束日期',null,'date')
   field('scope','记录范围',[['edits','定档及旧站快照'],['','全部修订含导入'],['unlisted','未收录']])
  }
  for(const [k,v] of Object.entries(state[tab]))if(f.elements.namedItem(k))f.elements.namedItem(k).value=v
  if(tab!=='auditPage'){
   const submit=el('button','primary','查询');submit.type='submit'
   f.append(line(submit,btn('清空',()=>{reset();load(1,true)})))
   f.onsubmit=e=>{e.preventDefault();state[tab]=Object.fromEntries(new FormData(f));load(1,true)}
  }
  f.append(btn('刷新最新',()=>load(1,true)))
  if(tab==='ledger'&&matchMedia('(max-width:800px)').matches){
   const active=Object.entries(Object.fromEntries(new FormData(f))).filter(([k,v])=>v&&k!=='scope').length
   const toggle=el('details','mg-mobile',el('summary','','筛选记录'+(active?' · 已选 '+active+' 项':'')),f)
   filters.replaceChildren(toggle)
  }else filters.replaceChildren(f)
 }
 function load(page=1,fresh=false){
  const key=++ticket,query=state[tab]
  if(fresh){delete query.head;delete query.epoch;delete query.linkVersion}
  nav.replaceChildren(...Object.entries(tabs).map(([k,t])=>btn(t,()=>{tab=k;load(state[k].page)},k===tab?'active':'')),btn('导出记录',()=>panel(box,rpc,fields,{...state.ledger},async()=>{
   for(const key of ['ledger','directory']){delete state[key].head;delete state[key].linkVersion}
   await refresh();await load(1,true)
  })))
  if(tier==='owner')nav.append(entryButton(rpc))
  notice.classList.remove('mg-error');notice.textContent='正在读取…'
  body.replaceChildren();bar.replaceChildren()
  buildForm()
  return run(async()=>{
   const r=await rpc(tab,{...query,page})
   if(key!==ticket)return
   Object.assign(query,{page:r.page,head:r.head,epoch:r.epoch,linkVersion:r.linkVersion})
   if(r.teams){teams=r.teams.sort((a,b)=>a[1].localeCompare(b[1],'zh'));nations=r.nations;buildForm()}
   const stamp=r.head?'截至 #'+r.head+(r.newer?' · 有新记录，请刷新':'')+'　':''
   notice.textContent=stamp+({directory:'成员 · 按球员去重统计，点击贡献查看最近修改',ledger:'北京时间 · 年龄按 2026-01-01，当前球队按 11-01。修改时归属缺失时按当前队筛选。',auditPage:'北京时间 · 仅列管理操作'})[tab]
   if(tab==='ledger')body.append(entries(r))
   else if(tab==='directory')body.append(...r.rows.map(member))
   else for(const row of r.rows)body.append(row.entry?entryLog(row):el('div','mg-audit',small('#'+row.id+' · '+time(row.at)),el('b','',actions[row.action]||row.action),el('span','',(row.by||'未知')+' → '+(row.subject||'未知'))))
   if(!body.childElementCount)body.append(el('div','mg-empty','暂无结果'))
   body.scrollTop=0;bar.append(pager(r,p=>load(p)))
  })
 }
 matchMedia('(max-width:800px)').addEventListener('change',()=>{if(box.open&&tab==='ledger')buildForm()})
 return ()=>{document.body.append(box);box.showModal();load(state[tab].page,true)}
}
