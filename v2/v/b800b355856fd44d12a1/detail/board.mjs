import {el,btn} from './forms.mjs'
import {ageAtStart,nameMatches} from '../squads/model.mjs'
const $=id=>document.getElementById(id)
const wrap=(...args)=>el('div','line',...args)
const tiny=t=>el('small','',t)
const choice=(id,label,items)=>{
 const e=el('select')
 e.id=id;e.setAttribute('aria-label',label)
 e.replaceChildren(...items.map(([v,t])=>new Option(t,v)))
 return e
}
const update=(state,render)=>{history.replaceState(state,'');render()}
export function mount(){
 document.body.classList.add('studio')
 document.querySelector('header b').replaceChildren(el('i','','P'),' 补丁制作组',el('span','','中国联赛球员定档'))
 const more=choice('tools','其他视图',[['','核对工具'],...['积分核对','全联赛名单','分组差异'].map(k=>[k,k])])
 $('role').before(more)
 const origin=el('nav');origin.id='origin'
 const nav=$('tabs')
 nav.before(wrap(origin))
 origin.parentNode.append(nav)
 const ttl=document.querySelector('.top h1')
 ttl.before(wrap(ttl.cloneNode(),tiny('年龄基准日　2026-01-01')))
 ttl.remove()
 const leagues=el('div','leagues');leagues.id='leagues'
 const filters=document.querySelector('.filters')
 const search=$('search')
 const area=$('area'),choose=$('choose')
 choose.firstChild.remove();area.firstChild.remove()
 const head=el('div','line pick',leagues,area,choose,$('q'),
  choice('country','国籍/地区籍',[]),choice('potential','潜力',[['','全部潜力'],['fixed','固定潜力'],['range','负潜区间'],['unknown','潜力未设']]))
 filters.before(head)
 $('mode').parentElement.firstChild.remove()
 $('mode').options[0].text='动态分队';$('mode').options[1].text='固定分队'
 $('scopeLabel').firstChild.remove()
 const day=$('day')
 day.parentElement.firstChild.textContent='归属日'
 day.parentElement.className='date'
 filters.prepend($('mode').parentElement)
 filters.append($('filter'))
 for(const [key,label] of [['loan','仅租借'],['modified','只看已修改']]){
  const e=el('input');e.type='checkbox';e.id=key
  filters.append(el('label','check',e,label))
 }
 for(const [key,label] of [['age','年龄'],['ca','CA'],['pa','PA']]){
  const group=el('div','range',label)
  for(const [suffix,title] of [['Min','最低'],['Max','最高']]){
   const e=el('input');e.type='number';e.min=0;e.max=200;e.id=key+suffix;e.placeholder=title;e.setAttribute('aria-label',label+title)
   group.append(e)
  }
  $('modified').parentElement.before(group)
 }
 filters.append($('clear'))
 search.hidden=true
 $('league').parentElement.hidden=true
 $('title').hidden=true
}
export function setup({state,tier,compact,ranking,jump,render,team,group}){
 if(!$('origin'))mount()
 document.body.classList.toggle('compact',!!compact)
 document.querySelector('.top h1').textContent=state.tab
 $('league').parentElement.hidden=true
 $('title').hidden=!!compact
 $('tools').value=compact?'':state.tab
 $('tools').onchange=e=>{if(e.target.value)jump(group.id,e.target.value,{source:false})}
 const one=state.tab==='单队名单'
 $('origin').hidden=tier==='guest'||!compact
 $('origin').replaceChildren(...['当前定档','原始源库'].map((t,i)=>btn(t,()=>{
  state.source=!!i;update(state,render)
 },!!state.source===!!i?'active':'')))
 const active=team?group.league:'补充库'
 const leagues=[...new Set(ranking.map(t=>t.league))]
 if(one)leagues.push('补充库')
 $('leagues').replaceChildren(...leagues.map(v=>btn(v,()=>jump(ranking.find(t=>t.league===v)?.id||'pool',state.tab),active===v?'on':'')))
 document.querySelector('.pick').hidden=!compact&&state.tab!=='积分核对'
 $('team').onchange=e=>jump(e.target.value)
 for(const option of $('team').options)option.textContent=ranking.find(t=>t.id===option.value)?.name||option.text
 $('q').hidden=!compact
 $('country').hidden=$('potential').hidden=!compact
 $('mode').parentElement.hidden=!compact||!team
 $('scopeLabel').hidden=!compact
 $('filter').hidden=!compact
 $('clear').hidden=!compact
 $('search').hidden=true
 if(!compact)return
 const opts=state.options??={}
 for(const e of document.querySelectorAll('.range input,.check input,#country,#potential')){
  const k=e.id,check=e.type==='checkbox'
  if(check)e.checked=!!opts[k];else e.value=opts[k]??''
  e.oninput=()=>{opts[k]=check?e.checked:e.value;update(state,render)}
 }
}
const code=v=>v<-10?v/10:v
function range(v){
 const hi=-20*code(v)
 return [Math.max(0,hi-30),hi]
}
const mid=v=>v<0?range(v).reduce((a,b)=>a+b)/2:v
const shade=v=>v>0?'ca c'+Math.min(9,Math.max(0,Math.ceil(v/10)-5)):'ca'
const format=v=>v??'—'
function emblem(kit){
 const dot=el('i','swatch')
 if(kit)dot.style.backgroundColor=kit.base
 return dot
}
export function draw({data,state,tier,items,t,listFor,cards,openPlayer,name,say,jump,render,pair}){
 const source=!!state.source,opts=state.options,one=state.tab==='单队名单'
 const canEdit=!source&&['admin','owner','member'].includes(tier)
 const teams=one?[t||{id:'pool',name:'补充库'}]:items
 const kit=id=>data.kits?.[id]
 const countries=new Set()
 function info(r){
  const {p}=r,card=cards.get(p.key),base=card?.original,cur=source?base:card?.current
  const ca=cur?.['ability.ca'],pa=cur?.['ability.pa'],raw=base?.['ability.ca'],old=base?.['ability.pa']
  const second=cur?.['nation.secondLabel']??(!source&&cur&&!Object.hasOwn(cur,'nation.secondLabel')?data.legacySecond?.[p.uid]:null)
  const nations=[...new Set([cur?.['nation.label'],second].filter(Boolean))]
  for(const v of nations)countries.add(v)
  const dob=cur?.['birth.date']||(!card?p.dob:null),age=ageAtStart(dob)
  const title=cur?.['name.zh']||cur?.['name.display']||(!card?p.name:null)||'—'
  return {r,card,title,en:cur?.['name.display']||base?.['name.display']||(!card?p.en:null),uid:p.uid,dob,age,nations,
   ca,pa,raw,old,delta:ca&&raw?ca-raw:null,modified:!!card&&(!base||ca!==raw||pa!==old||cur?.['name.zh']!==base['name.zh'])}
 }
 const query=state.q.trim().toLowerCase()
 function accept(a){
  const {r,card}=a
  if(source&&!card?.original)return false
  if(!nameMatches(r.p,query,[a.title,a.en,card?.original?.['name.display']]))return false
  if(state.filter&&!({changed:r.changed,gray:r.gray,counted:r.counted,loan:r.s.loan,pending:r.pending||r.status==='请核实'||!r.p.site})[state.filter])return false
  if(opts.modified&&!a.modified||opts.loan&&!r.s.loan||opts.country&&!a.nations.includes(opts.country))return false
  if(opts.potential&&opts.potential!==(a.pa>0?'fixed':a.pa<0?'range':'unknown'))return false
  for(const k of ['age','ca','pa']){
   const v=a[k],lo=opts[k+'Min'],hi=opts[k+'Max']
   if((lo||hi)&&(v==null||lo&&(v<0?range(v)[1]:v)<+lo||hi&&(v<0?range(v)[0]:v)>+hi))return false
  }
  return true
 }
 const columns=teams.map(team=>{
  const v=listFor(team.id)
  return {team,v,rows:v.rows.map(info).filter(accept)}
 })
 const country=$('country')
 country.replaceChildren(new Option('全部国籍/地区籍',''),...[...countries].sort((a,b)=>a.localeCompare(b,'zh')).map(v=>new Option(v,v)))
 if(opts.country&&!countries.has(opts.country))country.add(new Option(opts.country,opts.country))
 country.value=opts.country||''
 const body=$('body'),table=el('table',one?'roster':'matrix')
 body.append(table)
 const tr=table.createTHead().insertRow()
 const tbody=table.createTBody()
 const mark=(a,e)=>{
  e.dataset.uid=a.uid||a.r.p.key;e.dataset.counted=String(a.r.counted)
  if(a.r.gray)e.classList.add('gray')
 }
 const status=r=>r.gray?r.status:r.s.registration==='养伤未注册'?r.s.registration:r.s.loan?'租借 · '+name(r.s.contract):!r.counted&&r.team!=='pool'?r.status==='在队'?'在队 · 未计入分队':r.status:''
 const missing=a=>!a.card&&!a.uid?'身份待核':!a.card?'站外 UID':a.ca==null?'CA 待定':''
 if(!one){
  const levels=new Set()
  tr.append(el('th','','CA'))
  for(const col of columns){
   const {team,rows}=col
   const b=btn(team.name,()=>jump(team.id))
   b.prepend(emblem(kit(team.id)))
   tr.append(el('th','',b,tiny(rows.filter(a=>a.r.counted&&!a.r.gray).length+' 人')))
   col.groups=new Map()
   for(const a of rows){
    const v=missing(a)||a.ca
    levels.add(v)
    if(!col.groups.has(v))col.groups.set(v,[])
    col.groups.get(v).push(a)
   }
  }
  const order=v=>typeof v==='number'?v:({'CA 待定':-1,'站外 UID':-2,'身份待核':-3})[v]
  for(const v of [...levels].sort((a,b)=>order(b)-order(a))){
   const height=typeof v==='number'?1:Math.max(...columns.map(c=>c.groups.get(v)?.length||0))
   for(let i=0;i<height;i++){
    const row=tbody.insertRow()
    if(typeof v==='number')row.append(el('th',shade(v),format(v)))
    else{
     row.className='unrated'
     row.append(el('th','',v,tiny((i+1)+' / '+height)))
    }
    for(const col of columns){
     const cell=row.insertCell()
     const group=col.groups.get(v)||[]
     for(const a of typeof v==='number'?group:group.slice(i,i+1)){
      const b=btn(a.title,()=>openPlayer(a.r))
      mark(a,b)
      if(a.r.gray)b.append(tiny(a.r.status))
      else if(typeof v!=='number')b.append(tiny(a.r.counted?'计入人数':a.r.actual?'在队 · 未分组':a.r.status))
      b.title=[a.en,a.uid,a.pa!=null?'PA '+code(a.pa):null].filter(Boolean).join(' · ')
      cell.append(b)
     }
    }
   }
  }
  $('sub').textContent=teams.length+' 队　按 CA 对齐 · 灰色经历不计人数　点击队名看名单，点击球员看详情'
  for(const [dir,label] of [[1,'向右'],[-1,'向左']])$('actions').prepend(btn(label,()=>body.scrollBy({left:dir*body.clientWidth*.72})))
  if(!levels.size)say('没有匹配的球员，请清空筛选。')
  return
 }
 const [{v,rows,team}]=columns
 const [sort,sign]=state.order||['ca',-1]
 const cols=[['title','球员 / 英文名'],['uid','UID'],['nations','国籍'],['dob','生日'],['age','年龄'],['raw','原库 CA'],['old','原库 PA'],['ca','CA'],['delta','CA 变化'],['pa','PA / 范围']]
 const value=(a,k)=>k==='pa'||k==='old'?mid(a[k]):k==='uid'&&a.uid?Number(a.uid):a[k]
 rows.sort((a,b)=>{
  const x=value(a,sort),y=value(b,sort)
  return x==null||y==null?Number(x==null)-Number(y==null):sign*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh'))
 })
 for(const [k,label] of cols){
  if(source&&['raw','old','delta'].includes(k))continue
  tr.append(el('th',k,btn(label+(sort===k?sign>0?' ↑':' ↓':' ↕'),()=>{
   state.order=[k,sort===k?-sign:-1];update(state,render)
  },sort===k?'sorted':'')))
 }
 tr.append(el('th','more',''))
 const flag=n=>{
  const src=data.flags?.[n]
  if(!src)return tiny(n)
  const img=el('img');img.src=src;img.alt=img.title=n;return img
 }
 for(const a of rows){
  const {r,card,ca,pa,delta}=a
  const line=tbody.insertRow();mark(a,line);line.classList.add('person')
  const add=(cls,...things)=>line.append(el('td',cls,...things))
  const b=btn(a.title,()=>openPlayer(r),'player')
  const tag=[missing(a),status(r)].filter(Boolean).join(' · ')
  add('title',b,a.en&&a.en!==a.title?tiny(a.en):null,tag?el('small','status',tag):null)
  add('uid',a.uid||'—');add('nations',...a.nations.map(flag));add('dob',format(a.dob));add('age',format(a.age))
  if(!source){add('raw',format(a.raw));add('old',format(code(a.old)))}
  const metric=(k,v,cls)=>canEdit&&card?btn(format(v),()=>openPlayer(r,'ability.'+k),cls):el('b',cls,format(v))
  add('current',metric('ca',ca,shade(ca)))
  if(!source)add('delta',delta?el('b',delta>0?'up':'down',(delta>0?'+':'')+delta):'')
  const p=metric('pa',code(pa),'potential')
  if(pa<0)p.append(tiny(range(pa).join('–')))
  add('pa',p)
  const edit=btn(canEdit&&card?'✎':'›',()=>openPlayer(r))
  edit.setAttribute('aria-label',(canEdit&&card?'编辑':'查看')+a.title)
  add('more',edit)
 }
 const countLabel=state.mode==='contract'?'合同人数 ':state.mode==='actual'?'实际口径 ':'已分组 '
 const infoLine=[team.name,team.id==='pool'?'补充库':('在队 '+v.actual+'　'+countLabel+v.count+'　灰色 '+v.gray),'显示 '+rows.length+' 人',canEdit?'单击 CA 或 PA 定档':'只读']
 $('sub').replaceChildren(emblem(kit(team.id)),...infoLine.map(t=>el('span','',t)))
 if(pair){
  const other=pair.find(id=>id!==t.id)
  $('actions').prepend(btn(name(other),()=>jump(other),'primary'))
 }
 if(!rows.length)say('没有匹配的球员，请清空筛选或切换球队。')
}
