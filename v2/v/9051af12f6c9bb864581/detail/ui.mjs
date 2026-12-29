import {ageAtStart} from '../squads/model.mjs'
import {shirtFor,revision,transferDiff,available,traits,traitLabels,gk,positions,draft,display,admin,parse,tone,departure,career,equal,displayShirt,rosterPositions,shirtNote} from './model.mjs'
import {btn,el,popup,transfer} from './forms.mjs'
export {create} from './forms.mjs'

let active
export const leave=()=>active?.()
const span=(...v)=>el('span','',...v)
const note=t=>el('small','',t)
const label=(t,v)=>el('div','pair',span(t),el('b','',v))
const block=(title,...content)=>el('div','panel',el('h3','',title),...content)
const fold=(title,...content)=>el('details','',el('summary','',title),...content)
const lookup={admin:'管理员',owner:'所有者',member:'成员',guest:'游客',observer:'观察员'}
const foot=['foot.left','foot.right'],ability=['ability.ca','ability.pa']
const tabs=['概况','属性','习惯和隐藏']
const err=e=>({'invalid ability pair':'能力值组合无效，请核对 CA、PA','denied':'无权编辑此字段','unchanged':'没有可保存的变化'}[e.message]||e.message)
export function open(initial){
 let ctx=initial,tab=0,original=!!initial.source,busy=false,editor,message='',conflict=false
 const box=el('dialog','profile')
 const unlisted=initial.card?.unlisted,blank=initial.g09?'-':'—'
 box.setAttribute('aria-label','球员详情')
 const dirty=()=>!!editor?.changed().length
 const guard=e=>{if(box.isConnected&&dirty()){e.preventDefault();e.returnValue=true}}
 const close=()=>{
  if(busy||dirty()&&!confirm('放弃这份草稿并返回名单？'))return false
  box.close();box.remove();active=null;window.removeEventListener('beforeunload',guard)
  return true
 }
 active=close
 box.oncancel=e=>{e.preventDefault();close()}
 window.addEventListener('beforeunload',guard)
 function reset(){
  editor=ctx.card?draft(ctx.card,ctx.fields,ctx.tier):null
  conflict=false
 }
 reset()
 async function reload(text){
  const next=await ctx.refresh(ctx.row,text)
  if(!next){busy=false;editor=null;close();return}
  ctx=next;reset();message=text
 }
 async function run(fn){
  if(busy)return
  busy=true
  box.inert=true
  try{await fn()}catch(e){
   message=err(e)
   if(e.committed||e.network||/冲突|种子已更新/.test(message))conflict=true
  }finally{busy=false;box.inert=false;if(box.open)render()}
 }
 const fmt=(k,v)=>unlisted&&v==null?'-':display(ctx.fields,k,v)
 function field(k){
  const {fields}=ctx,f=fields[k],old=editor.current[k],raw=editor.base[k],v=editor.data[k]
  const {box:dialog,body,action}=popup(f.label+(positions.includes(k)?' · '+f.alt:''))
  body.append(el('div','samples',label(ctx.card.original?'原值':'建档值',fmt(k,raw)),label('当前值',fmt(k,old)),label('草稿',fmt(k,v))))
  const done=()=>{
   dialog.close();message='';render()
   box.querySelector('[data-key="'+k+'"]')?.focus({preventScroll:true})
  }
  {
   const input=el('input')
   input.setAttribute('aria-label',f.label+'草稿')
   input.type=f.domain==='date'?'date':'text'
   input.value=Array.isArray(v)?v.join('、'):v?.raw?'':v??''
   const tip=foot.includes(k)?'0 为随机，1–20 为评分。把 20 调低时，另一只脚会自动升到 20。':positions.includes(k)?k===gk?'切换门将将设为 20，其他位置为 1。':'1–20，编辑外场将把门将设为 1。联动结果会计入草稿。':
    ({rating:'0 为未设，1–20 为评分',height:'请输入 1–210 之间的整数，单位为厘米。',ca:'1–200，原值未设时可保留 0',pa:'填写整数原码，如 -65 表示 -6.5，合法负潜为 '+(f.codes||[]).join('、'),
     shirt:'1–99，日期号码优先使用比赛或登记证据',labels:'多项用顿号分隔。独立注册字段待核，仅站内记录。',uids:'多项用顿号分隔，保留十进制 UID'})[f.domain]
   if(['rating','height','ca','shirt'].includes(f.domain))input.inputMode='numeric'
   body.append(input,note(tip||'站内资料 · 不写入游戏'))
   if(foot.includes(k)){
    const other=foot.find(key=>key!==k),hint=note('')
    hint.setAttribute('aria-live','polite')
    input.oninput=()=>{
     const t=input.value.trim()
     hint.textContent=v===20&&/^\d+$/.test(t)&&Number(t)<20&&editor.data[other]!==20?
      fields[other].label+'将从 '+fmt(other,editor.data[other])+' 自动升到 20':''
    }
    body.append(hint)
   }
   const submit=action('更新草稿',()=>{editor.set(k,parse(f,k,input.value));done()})
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}}
   if(!positions.includes(k)&&!ability.includes(k)&&!foot.includes(k)&&k!=='body.height'&&k!=='name.zh')action('清空字段',()=>{editor.set(k,null);done()},'')
  }
  if(!unlisted)
   action(foot.includes(k)?'恢复双脚原值':positions.includes(k)?'恢复整组位置':ctx.card.original?'恢复原值':'恢复建档值',()=>{editor.reset(k);done()},'')
  dialog.showModal()
  const input=body.querySelector('input')
  input?.focus();if(input?.type==='text')input.select()
 }
 function render(){
  const {row,card,tier,name,model,fields}=ctx,{p,s,team}=row
  const scroll=box.scrollTop
  const ref=!card&&p.fmReference
  const doc=ref||(original?editor?.base:editor?.data)||{
   'name.zh':p.name||undefined,'name.display':p.en||undefined,'birth.date':p.dob||undefined
  }
  const locked=original||initial.readOnly||tier==='guest'||!card||unlisted&&!admin(tier)&&tier!=='member'
  const can=k=>!locked&&available(k)&&editor.editable(k)
  const changes=editor?.changed()||[]
  const n=(k)=>fields[k]?.label||k
  const rawName=ref||card?.original?'原始值':'建档值'
  const show=(k)=>k==='name.zh'&&!doc[k]&&p.displayZh?p.displayZh+'（名单）':doc[k]===undefined?blank:fmt(k,doc[k])
  function cell(k,kind='stat'){
   const v=doc[k],compact=['stat','metric'].includes(kind)
   const text=compact?(v===undefined?blank:v===null?'空':show(k)):show(k)
   const style=kind+' '+(changes.includes(k)&&!original?'changed':'')
   const content=can(k)?btn('',()=>field(k),style):el('div',style)
   content.dataset.key=k
   const title=n(k)+' · '+(fields[k].alt||'')+'　'+show(k)+(kind==='plain'&&editor&&tier!=='guest'&&!ctx.source?'　'+rawName+' '+fmt(k,editor.base[k]):'')
   content.title=title
   if(can(k))content.setAttribute('aria-label','编辑'+n(k)+' '+show(k))
   if(kind==='stat'&&Number.isInteger(v)&&v>=1&&v<=20)content.dataset.band=v<=5?1:v<=10?2:v<=14?3:v<=17?4:5
   const risk=/dirtiness|injury_proneness|controversy/.test(k)
   content.append(span(n(k)+(risk?' ↓':'')),el('b',kind==='plain'?'':tone(k,v),text+(k==='body.height'&&v>0?' cm':'')))
   if(kind==='plain'&&editor&&tier!=='guest'&&!original&&!equal(doc[k],editor.base[k]))content.lastChild.append(note(rawName+' '+fmt(k,editor.base[k])))
   return content
  }
  const back=btn('关闭  ×',close,'back')
  const head=el('div','titlebar',el('strong','','球员详情'),note(lookup[tier]+' · '+s.day),back)
  const listed=ctx.listing?.[p.uid]
  const number=ctx.g09?displayShirt(row,listed,model):shirtFor(s,listed)
  const identity=el('div','identity',el('div','jersey',number||(unlisted?'-':'–')),el('div','',
   note((card?.matched?'已匹配':unlisted?'未收录':p.uid?(card?'UID ':ref?'FM UID ':'站外 UID ')+p.uid:card?'无原库 UID':'身份待核')+'  ·  '+(p.pool||s.pool?'补充库':'2026 赛季')),
   el('h1','',doc['name.zh']||p.displayZh||(ref&&p.name)||doc['name.display']||p.name||p.en||'姓名待核'),
   el('div','en',doc['name.display']||(!card?p.en:null)||'英文名待核')))
  if(unlisted)identity.lastChild.append(note('中足联 '+p.cfl),note('站内 '+p.key),note('FM UID '+(card?.link?.fmUid||'-')+' · 补丁 ID '+(card?.link?.patchPlayerId||'-')))
  const jersey=identity.firstChild
  if(ctx.g09&&number)jersey.title=shirtNote(row,number,name)
  const kitTeam=s.actual||team,kit=ctx.kits?.[kitTeam]
  if(kit){
   const [r,g,b]=kit.base.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+.055)/1.055)**2.4)
   jersey.style.setProperty('--home',kit.base)
   jersey.style.setProperty('--trim',kit.trim)
   jersey.style.color=.2126*r+.7152*g+.0722*b>.179?'#000':'#fff'
   jersey.title=[name(kitTeam),jersey.title].filter(Boolean).join(' · ')
  }
  const record=listed?.[team]||listed?.[s.actual]
  const age=ageAtStart(doc['birth.date']||(!card?p.dob:null))
  const familiar=positions.filter(k=>doc[k]>=15&&doc[k]<=20).sort((a,b)=>doc[b]-doc[a]).map(n)
  const reg=ctx.g09?rosterPositions(doc,row,listed).join(' / '):doc['position.registered']?.join(' / ')||record?.position||''
  const cm=doc['body.height']
  const summary=el('div','summary',identity,el('div','brief',
   familiar.length?el('div','familiar','擅长 ',...familiar.map(t=>el('span','',t))):null,
   [reg,age==null?'年龄待核':age+' 岁',cm>0?cm+' cm':null].filter(Boolean).join('  ·  ')))
  const metrics=el('div','metrics')
  const sourceOnly=initial.source
  const both=!unlisted&&editor&&tier!=='guest'&&!sourceOnly
  if(both){
   const sourceBox=el('div','mobile-original',el('span','',card.original?'原库':'建档'))
   for(const [i,k] of ability.entries())sourceBox.append(el('span','',(i?'PA  ':'CA  ')+(editor.base[k]==null?blank:fmt(k,editor.base[k]))))
   identity.append(sourceBox)
  }
  const metricLabel=(label,cls='')=>el('span',cls,label)
  metrics.append(el('div','axis',metricLabel('项目'),metricLabel(both?(dirty()?'草稿':'当前值'):sourceOnly||ref?rawName:'当前值'),both?metricLabel(rawName):null))
  for(const k of [...ability,...foot]){
   const c=cell(k,'metric')
   if(both){
    const print=v=>v==null?blank:fmt(k,v)
    c.lastChild.textContent=print(editor.data[k])
    c.append(metricLabel(print(editor.base[k]),'baseline'))
   }
   metrics.append(c)
  }
  if(both)metrics.append(btn(original?'返回当前':rawName,()=>{original=!original;message='';render()},'compare'+(original?' primary':'')))
  summary.append(metrics)
  if(card?.origin==='new')summary.append(note('站内新建 · 无原库，以首次建档值对照'))
  if(original)summary.append(el('div','banner',rawName+'只读 · 赛季履历按所选日显示'))
  const nav=el('div','pnav',...tabs.map((t,i)=>{
   const b=btn(t,()=>{tab=i;render();box.querySelector('.pnav .active').focus({preventScroll:true});box.scrollTop=0},i===tab?'active':'')
   b.setAttribute('aria-pressed',String(i===tab));return b
  }))
  const base=el('div','bio',...['name.zh','name.display','birth.date','body.height','nation.label','nation.secondLabel','shirt.preferred'].map(k=>cell(k,'plain')))
  if(!original&&ctx.second&&!Object.hasOwn(doc,'nation.secondLabel'))base.querySelector('[data-key="nation.secondLabel"] b').textContent=ctx.second
  if(ctx.flag)for(const k of ['nation.label','nation.secondLabel']){
   const field=base.querySelector('[data-key="'+k+'"] b')
   const value=doc[k]||(!original&&k==='nation.secondLabel'&&!Object.hasOwn(doc,k)&&ctx.second)
   if(value)field.prepend(ctx.flag(ctx.flags,value),' ')
  }
  const pitch=el('div','pitch',el('div','half'),el('div','circle'),el('div','goal a'),el('div','goal b'))
  for(const [i,k] of positions.entries()){
   const value=doc[k]
   if(!Number.isInteger(value)||value<1||value>20)continue
   const spot=el('span','spot'+(value===20?' natural':value<10?' low':''),String(value))
   spot.dataset.key=k
   spot.dataset.pos=k.slice(9)
   spot.style.gridColumn=String(i===0||i===13?2:(i-1)%3+1)
   spot.style.gridRow=String(Math.floor((i+2)/3)+1)
   spot.title=n(k)+' · '+fields[k].alt+' '+value
   spot.setAttribute('aria-label',spot.title)
   pitch.append(spot)
  }
  const who=team==='pool'?'补充库':name(team)
  const season=el('div','season',el('div','stamp',s.day+' · '+who),el('strong','',[row.status,departure(row,model)].filter(Boolean).join(' · ')),
   label('原库俱乐部',unlisted?'-':card?.origin==='new'?'无原库':p.originalLabel||name(p.original)),
   label('当前俱乐部',unlisted&&row.displayTeam?'在队 · '+name(row.displayTeam):s.contract==='free'&&!s.actual?'自由身':name(s.actual)),
   label('合同母队',unlisted&&!s.contract?'在队（默认）':name(s.contract)),label('联赛',unlisted&&row.displayTeam?ctx.teams.league(row.displayTeam):s.league||'待核'),
   ['养伤未注册','撤报'].includes(s.registration)?label('报名情况',s.registration):null,
   label('球衣号码',[number?'#'+number:blank,shirtNote(row,number,name)].filter(Boolean).join(' · ')),
   label('当前分队',name(row.current.id)),
   s.contractStart||s.expires?label('母队合同',(s.contractStart||'—')+' 至 '+(s.expires||'—')):null)
  if(unlisted){
   season.append(note('未收录 · 在队为默认显示，未补填合同。'),label('赛季记录',[...model.membership.keys()].map(name).join(' / ')))
   if(row.ambiguous)season.append(note('跨队归属待核，不计入当天人数'))
  }
  const story=el('div','career')
  for(const [phase,day] of [['夏窗前','2026-06-17'],['夏窗后','2026-07-23']]){
   const a=model.at(day)
   story.append(label(phase+' '+day.slice(5),name(a.actual)+' · '+(a.league||'待核')))
  }
  for(const [date,text] of career(model,name)){
   const end=text.match(/ 至 (\d{4}-\d{2}-\d{2}|待核)$/)
   const dates=el('div','dates',el('time','',date),end?el('span','','至 '+end[1]):null)
   story.append(el('div','move',dates,el('b','',end?text.slice(0,end.index):text)))
  }
  const transfers=el('div','panel transfers',el('strong','','转会记录'),fold('夏窗前后与履历',story))
  if(!unlisted&&!locked&&admin(tier)){
   const b=btn('转会与登记',()=>transfer(ctx,()=>run(()=>reload('已登记，名单已同步'))))
   b.disabled=dirty();transfers.append(b)
  }
  const pitchPanel=block('FM27 位置',pitch)
  if(!pitch.querySelector('.spot'))pitchPanel.hidden=true
  pitchPanel.classList.add('pitch-panel')
  const overview=el('div','overview pane'+(tab===0?' on':''),pitchPanel,block('基本资料',base),season,transfers)
  const group=(prefix,title)=>block(title,el('div','ratings',...Object.keys(fields).filter(k=>k.startsWith(prefix+'.')).map(k=>cell(k))))
  const skills=el('div','skills pane'+(tab===1?' on':''),el('div','columns',group('technical','技术'),group('mental','精神'),group('physical','身体')))
  if(doc[gk]===20||doc['position.registered']?.some(t=>/门将|GK|守门员/i.test(t)))skills.append(group('keeper','门将专属'))
  const ppm=el('div','tags')
  if(tier==='guest')ppm.append(note('登录后可见'))
  else{
   const labels=traitLabels(card?.traitStatus??p.traitStatus,card?card.original?.[traits]:p.originalTraits,fields)
   for(const text of labels)ppm.append(el('span',text.includes('待核')?'tag pending':'tag',text))
  }
  const hidden=admin(tier)&&(card||ref)?group('hidden','隐藏属性'):block('隐藏属性',note('仅管理员可见'))
  const extra=el('div','extra pane'+(tab===2?' on':''),block('球员习惯 · FM27 原库',ppm),hidden)
  const ledger=el('div','ledger')
  const log=fold('修改历史',ledger)
  let loaded=false
  async function records(before,head){
   try{
    const page=await ctx.rpc('history',{pid:card.pid,before,head})

    for(const r of page.rows){
     const [title,stamp]=revision(r)
     const entry=el('div','entry',el('div','revision',el('strong','',title),stamp?note(stamp):null))
     for(const [k,f] of Object.entries(r.fields)){
      if(fields[k]){
       const pair=label(n(k),fmt(k,f.had?f.old:undefined)+' → '+fmt(k,f.has?f.new:undefined))
       if(ctx.flag&&k.startsWith('nation.')){
        for(const val of [f.old,f.new].filter(Boolean))pair.lastChild.append(' ',ctx.flag(ctx.flags,val))
       }
       entry.append(pair)
      }
      else if(k==='timeline.2026')for(const item of transferDiff(f,name))entry.append(label(item.label,item.text))
     }
     if(entry.children.length===1)continue
     if(admin(tier)&&r.batch_id)entry.append(note('批次 ID '+r.batch_id))
     if(!locked&&admin(tier)&&r.undoable){
      const undo=btn('撤销最新修订',()=>{if(confirm('按当前版本追加一条撤销记录？'))run(async()=>{
       await ctx.rpc('revert',{pid:card.pid,id:r.id,epoch:ctx.epoch});await reload('已撤销，名单已同步')
      })})
      undo.classList.add('entry-write');undo.disabled=conflict||dirty()||r.id!==card.id;entry.append(undo)
     }
     ledger.append(entry)
    }
    if(!ledger.children.length&&!page.next)ledger.append(note('暂无修改'))
    if(page.next){
     const more=btn('更早记录',()=>{more.remove();records(page.next,page.head)})
     ledger.append(more)
    }
   }catch(e){ledger.append(note(err(e)))}
  }
  log.ontoggle=()=>{if(log.open&&!loaded){loaded=true;records()}}
  const right=el('div','right',skills,extra)
  if(card&&tier!=='guest'&&!ctx.source&&(!unlisted||!locked))right.append(log)
  box.classList.toggle('source-view',original)
  const main=el('div','layout',summary,nav,overview,right)
  if(locked&&(!card||tier==='guest'))summary.append(note(ref?'FM 原库已收录 · 站外 UID · 只读':!card?'尚无站内档案 · 只读':'游客只读 · 仅公开字段'))
  const status=el('div','feedback',message)
  status.setAttribute('role','status')
  const bar=el('div','savebar',status)
  if(conflict)bar.append(btn('读取最新版并对照',()=>run(async()=>{
   const next=await ctx.refresh(row)
   if(!next)throw Error('档案已移出，需要重新打开')
   const diff=popup('核对最新值与草稿')
   diff.body.append(note('最新值 → 我的草稿。可保留草稿继续查看，或放弃后载入最新版。'))
   for(const k of changes)diff.body.append(label(n(k),fmt(k,next.card.current[k])+' → '+fmt(k,editor.data[k])))
   diff.action('放弃草稿并载入',()=>{ctx=next;reset();message='已载入最新版';diff.box.close();render()})
   diff.box.showModal()
  })))
  if(dirty()&&!original){
   const changesList=el('div','changes',...changes.map(k=>label(n(k),fmt(k,editor.base[k])+' / '+fmt(k,editor.current[k])+' → '+fmt(k,doc[k]))))
   const review=fold('草稿 '+changes.length+' 项',note((card.original?'原值':'建档值')+' / 当前值 → 草稿'),changesList)
   const save=btn('保存',()=>run(async()=>{
    const args=editor.request(ctx.epoch)
    if(initial.g09)args.context={team:row.team,day:row.s.day}
    await ctx.rpc('player',args)
    reset()
    await reload('已保存，名单已同步')
   }),'primary')
   save.classList.add('entry-write');save.disabled=conflict
   bar.append(review,btn('取消',()=>{if(conflict)return run(()=>reload('已载入最新版'));reset();message='已取消草稿';render()}),save)
  }else if(!message&&!locked)status.textContent=unlisted?(card?.matched?'已匹配':'未收录')+' · 首次须同时填写 CA 和 PA':editor.editable('ability.ca')?'点击 CA、PA、身高或左右脚修改':'只读'
  box.replaceChildren(head,main,bar)
  box.scrollTop=scroll
 }
 render();document.body.append(box);box.showModal()
 if(initial.firstKey)box.querySelector('button[data-key="'+initial.firstKey+'"]')?.click()
}
