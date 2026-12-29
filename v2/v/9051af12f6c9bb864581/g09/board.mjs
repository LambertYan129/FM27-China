import {config} from '../g14a/config.mjs'
import {adminPanel} from '../g10/admin.mjs'
import {mount} from '../detail/board.mjs'
import {el,btn} from '../detail/forms.mjs'
import {ageAtStart,nameMatches} from '../squads/model.mjs'
import {departure,displayShirt,rosterPositions,positionOrder,shirtNote} from '../detail/model.mjs'
import {accepts,normalizeFilters,contractMatches,nationality,invalid,flag,region,range,code,mid} from './common.mjs'
import {batchDialog} from './import.mjs'
export {flag}
const $=id=>document.getElementById(id)
const tiny=t=>el('small','',t)
const fmt=v=>v??'-'
const allTab='全联赛名单',oneTab='单队名单'
const statuses=[['','全部状态'],['counted','计入统计'],['gray','灰色经历'],['pending','待核']]
const checks=[['changed','CA 分组不同'],['english','英文待核'],['noCA','站内缺 CA']]
function select(id,label,values){
 const s=el('select');s.id=id;s.setAttribute('aria-label',label)
 for(const [v,t] of values)s.add(new Option(t,v))
 return s
}
function init(rpc){
 mount()
 $('tools').querySelector('[value="全联赛名单"]').remove()
 $('modified').parentElement.remove()
 const height=el('div','range','身高 cm')
 for(const [k,t] of [['Min','最低'],['Max','最高']]){
  const input=el('input');input.type='number';input.id='height'+k;input.placeholder=t;input.min=0
  input.setAttribute('aria-label','身高'+t);height.append(input)
 }
 $('ageMin').parentElement.after(height)
 $('country').before(select('position','注册位置',[]))
 $('potential').after(select('modified','修改状态',[['','修改状态'],['yes','仅已修改'],['no','仅未修改']]),
 select('originFilter','球员来源',[['','全部来源'],['new','仅新增'],['fm','仅原库'],['unlisted','仅未收录'],['linked','已匹配'],['outside','站外 UID']]))
 const contract=select('contract','合同',[['','全部'],['loan','仅租借'],['current','仅当前在队']])
 contract.title='按归属日筛选。仅租借含租入和租出，仅当前在队含租入，不含外租和灰色经历。'
 contract.setAttribute('aria-description',contract.title)
 $('loan').parentElement.replaceWith(el('label','contract-choice','合同',contract))
 $('filter').setAttribute('aria-label','名单状态')
 $('filter').title='计入统计按所选分队或归属口径判断。更多专项筛选见核对工具。'
 const group=el('optgroup')
 group.label='名单筛选'
 for(const [value,label] of checks)group.append(new Option(label,value))
 $('tools').append(group)
 $('tools').setAttribute('aria-label','核对工具')
 const toggle=btn('筛选')
 toggle.id='toggle';toggle.setAttribute('aria-expanded','false')
 $('q').after(toggle)
 $('q').placeholder='姓名、UID 或中足联 ID'
 $('position').title='按熟练度 20 的位置归类，AM 左右路归前锋，DM 左右路归后卫。没有 20 时参考登记或名单位置。'
 $('position').setAttribute('aria-description',$('position').title)
 $('country').replaceChildren(...[['','全部国籍/地区籍'],['foreign','仅外援'],['cn','仅国内'],['hmt','仅港澳台']].map(([v,t])=>new Option(t,v)))
 $('country').title='外援包含港澳台，国内排除港澳台。其余主次国籍任一为中国归国内，未知仅在“全部国籍/地区籍”中显示'
 const zoom=select('zoom','页面缩放',Array.from({length:11},(_,i)=>[String((60+10*i)/100),(60+10*i)+'%']))
 zoom.onchange=()=>{document.body.style.zoom=zoom.value;document.body.style.setProperty('--page-height',(100/Number(zoom.value))+'dvh');document.body.dataset.scale=zoom.value;sessionStorage.setItem(config.scope+'.zoom',zoom.value)}
 zoom.value=sessionStorage.getItem(config.scope+'.zoom')||'1';if(!zoom.value)zoom.value='1';zoom.onchange()
 $('tools').before(zoom)
 document.querySelector('footer').prepend('注册位置优先按熟练度 20 归类，多个位置命中其一即可。无 20 时参考登记或名单。身高含端点。未收录默认在队不代表已核实合同。')
}
export function setup({rpc,fields,refresh,state,tier,compact,ranking,jump,render,team,group}){
 if(!$('origin')){
  init(rpc)
  if(['owner','admin'].includes(tier)){
   const open=adminPanel(rpc,tier,fields,refresh)
   $('tools').after(btn('管理后台',open,'manage-button'))
  }
 }
 document.body.classList.toggle('compact',!!compact)
 const all=state.tab===allTab,one=state.tab===oneTab
 const opts=normalizeFilters(state)
 if(opts.country&&!['cn','foreign','hmt'].includes(opts.country))delete opts.country
 const update=()=>{state.loaded=0;history.replaceState(state,'');render();$('body').scrollTo(0,0)}
 document.querySelector('.top h1').textContent=state.tab
 $('title').hidden=!!compact
 $('tools').value=compact?'':state.tab
 $('tools').querySelector('optgroup').disabled=!compact
 $('tools').onchange=e=>{
  const value=e.target.value
  if(checks.some(([key])=>key===value)){state.filter=value;update()}
  else if(value)jump(group.id,value,{source:false})
 }
 $('origin').hidden=tier==='guest'||!compact
 $('origin').replaceChildren(...['当前定档','原始源库'].map((v,i)=>btn(v,()=>{state.source=!!i;update()},!!i===!!state.source?'active':'')))
 $('league').parentElement.hidden=true
 $('toggle').onclick=()=>{const on=document.body.classList.toggle('filtering');$('toggle').setAttribute('aria-expanded',String(on));$('toggle').textContent=on?'收起筛选':'筛选'}
 const active=all?state.league||'全部':team?group.league:'补充库'
 const leagues=[...new Set(ranking.map(t=>t.league))]
 if(all)leagues.unshift('全部')
 if(one||all)leagues.push('其他','补充库')
 $('leagues').replaceChildren(...leagues.map(v=>btn(v,()=>{
  const id=ranking.find(t=>t.league===v)?.id
  if(all||v==='其他')jump(id||ranking[0].id,allTab,{league:v,q:state.q,filter:state.filter,external:''})
  else jump(id||'pool',state.tab)
 },v===active?'on':'')))
 document.querySelector('.pick').hidden=!compact&&state.tab!=='积分核对'
 for(const k of ['q','toggle','position','country','potential','originFilter','modified'])$(k).hidden=!compact
 $('mode').parentElement.hidden=!compact||one&&!team
 $('scopeLabel').hidden=!compact
 $('contract').parentElement.hidden=!compact
 $('team').onchange=e=>jump(e.target.value)
 for(const option of $('team').options)option.textContent=ranking.find(t=>t.id===option.value)?.name||option.text
 if(!compact)return
 const activeCheck=checks.filter(([key])=>key===state.filter)
 $('filter').replaceChildren(...[...statuses,...activeCheck].map(([value,label])=>new Option(label,value)))
 $('filter').value=state.filter
 for(const e of document.querySelectorAll('.range input,#contract,#country,#potential,#position,#modified,#originFilter')){
  const k=e.id==='originFilter'?'origin':e.id
  e.value=opts[k]??''
  e.oninput=()=>{
   if(k==='contract'&&e.value==='current'&&state.filter==='gray')state.filter=''
   opts[k]=e.value
   update()
  }
 }
 $('toggle').textContent=document.body.classList.contains('filtering')?'收起筛选':('筛选'+(Object.values(opts).some(Boolean)||state.filter?' · 已选':''))
}
function picture(path,name){
 if(!path)return ''
 const img=el('img','logo');img.alt='';img.title=name;img.src=path;img.onerror=()=>img.remove()
 return img
}
const badge=d=>d?el('b',d>0?'up':'down',(d>0?'+':'')+d):null
const shade=n=>n>0?'c'+Math.min(9,Math.max(0,Math.ceil(n/10)-5)):''
const stat=(list,f)=>new Set(list.filter(f).map(a=>a.r.p.key)).size
export function draw(args){
 const {state,items,ranking,projection,t,listFor,ctx,data,tier,cards,openPlayer,jump,render,say,name}=args
 const all=state.tab===allTab,one=state.tab===oneTab,matrix=!all&&!one,source=state.source,o=state.options
 const canEdit=!source&&['admin','owner','member'].includes(tier)
 const action=$('actions'),body=$('body'),sub=$('sub')
 const persist=()=>history.replaceState(state,'')
 const update=()=>{persist();render()}
 const pool={id:'pool',name:'补充库',league:'补充库'}
 let teams=one?[t||pool]:matrix?items:ranking.filter(x=>!state.league||state.league==='全部'||state.league===x.league)
 const external=all&&state.league==='其他'
 if(all&&state.league==='补充库')teams=[pool]
 if(external){
  teams=[...projection.lists.keys()].filter(id=>!ctx.teams.inside(id)).map(id=>({id,name:name(id),league:'其他'})).sort((a,b)=>a.name.localeCompare(b.name,'zh'))
  $('choose').hidden=false
  $('team').replaceChildren(new Option('全部外部队',''),...teams.map(t=>new Option(t.name,t.id)))
  $('team').value=state.external||''
  $('team').onchange=e=>{state.external=e.target.value;update()}
  if(state.external)teams=teams.filter(x=>x.id===state.external)
 }
 let hasUnknown=false
 const models=new Map(ctx.models.map(m=>[m.p.key,m]))
 const logo=x=>picture(data.icons.clubs[x.id],x.name)
 const league=x=>picture(data.icons.leagues[x.league],x.league)
 const info=(r,team)=>{
  const {p,s}=r,card=cards.get(p.key),base=card?.original??p.fmReference,cur=source?base:card?.current??p.fmReference
  if(source&&!base)return null
  const raw=base?.['ability.ca'],old=base?.['ability.pa'],ca=cur?.['ability.ca'],pa=cur?.['ability.pa']
  const mask=!!card?.unlisted&&card.ranked
  const title=cur?.['name.zh']||p.displayZh||(p.fmReference&&p.name)||cur?.['name.display']||p.name||p.en||'-'
  const en=cur?.['name.display']||p.en
  const dob=cur?.['birth.date']||p.dob
  const second=cur?.['nation.secondLabel']??(cur&&!Object.hasOwn(cur,'nation.secondLabel')?data.legacySecond?.[p.uid]:null)
  const primary=cur?.['nation.label']
  const category=nationality(primary,second,cur?.['nation.uid'])
  const nations=[...new Set([primary,second].filter(Boolean).map(region))]
  const listing=data.listing?.[p.uid]
  // Never put the receiving club's shirt number on the gray parent row.
  const shirt=displayShirt(r,listing,models.get(p.key))
  const pos=rosterPositions(cur,r,listing)
  if(!pos.length)hasUnknown=true
  const cm=cur?.['body.height']??data.references?.[p.uid]?.['body.height']
  const m=models.get(p.key),loan=m.loans.find(l=>!l.void&&l.record===s.loan)
  const text=loan?(r.team===loan.source?'租至 '+name(loan.dest):
    r.team===loan.dest||r.counted&&r.team.replace(/^-/,'')===loan.dest.replace(/^-/,'')||r.team==='pool'?'租自 '+name(loan.source):''):''
  const loanStart=r.gray&&loan&&r.team===loan.source?loan.start:null
  const status=r.gray?[r.status,!loanStart&&departure(r,m)].filter(Boolean).join(' · '):
   r.ambiguous?'跨队待核 · 不计':r.defaulted?'在队 · 默认':s.registration==='养伤未注册'?s.registration:
   r.status==='仅分队'?'分队在列':r.status==='在队'&&!r.counted?'在队 · 未计入分队':r.status
  const pending=card?.matched?'已匹配':card?.unlisted?'未收录':!card?(p.fmReference?'FM 原库 · 站外 UID 只读':'站外 UID'):!ca?'CA 待定':data.review.includes(String(p.uid))?'英文待核':''
  return {r,card,team,club:team.name,ca,pa,raw,old,mask,ranked:!!(ca>0||mask),title,en,dob,uid:p.uid,
   nations,category,shirt,age:ageAtStart(dob),positions:pos,height:cm>0?cm:null,modified:p.fmReference?false:card?.modified,
   outgoing:loanStart&&loan.dest&&loan.start<=s.day&&s.day<=loan.last?name(loan.dest):null,
   origin:card?.matched?'linked':card?.category||'outside',loan:text,loanStart,status,pending,delta:raw&&ca?ca-raw:null}
 }
 const columns=teams.map(team=>({team,rows:listFor(team.id).rows.map(r=>info(r,team)).filter(Boolean)}))
 if(o.position&&!positionOrder.includes(o.position)&&!(o.position==='?'&&hasUnknown)){
  delete o.position
  persist()
 }
 $('position').replaceChildren(new Option('全部注册位置',''),...positionOrder.map(k=>new Option(k,k)))
 if(hasUnknown)$('position').add(new Option('位置待核','?'))
 $('position').value=o.position||''
 body.onscroll=null
 sub.replaceChildren()
 if(canEdit)action.prepend(btn('批量导入',()=>batchDialog(args),'primary'))
 if(one&&args.pair){
  const other=args.pair.find(id=>id!==t.id)
  action.prepend(btn(name(other),()=>jump(other),'primary'))
 }
 $('actions').classList.toggle('readonly',!canEdit)
 const error=invalid(o)
 if(error)return say(error)
 function accept(a){
  const {r,card}=a
  if(!nameMatches(r.p,state.q.trim(),[a.title,a.en,r.p.key,card?.original?.['name.display'],card?.link?.fmUid,card?.link?.patchPlayerId]))return false
  if(state.filter&&!({changed:r.changed,gray:r.gray,counted:r.counted,pending:r.pending||r.status==='请核实'||!card&&!r.p.fmReference,
    noCA:card&&!r.p.unlisted&&!a.ca,english:a.pending==='英文待核'})[state.filter])return false
  return accepts(a,o)
 }
 const histories=new Map()
 for(const col of columns){
  for(const a of col.rows){
   if(!contractMatches(a,o.contract))continue
   const key=a.uid||a.r.p.key
   if(!histories.has(key))histories.set(key,[])
   histories.get(key).push(a)
  }
  col.rows=col.rows.filter(accept)
 }
 const filtered=columns.flatMap(c=>c.rows)
 if(state.filter||Object.values(o).some(Boolean))$('clear').classList.add('has-filters')
 else $('clear').classList.remove('has-filters')
 sub.title=o.country?$('country').title:''
 if(!filtered.length)say('没有匹配的球员，请清空筛选或切换球队。')
 const mark=(a,node)=>{
  node.dataset.uid=a.uid||a.r.p.key
  node.dataset.counted=String(a.r.counted)
  if(a.r.gray)node.classList.add('gray')
  if(a.r.p.unlisted&&!a.card?.matched)node.classList.add('unlisted')
  if(a.mask)node.classList.add('masked')
  return node
 }
 const nations=a=>a.nations.map(n=>flag(data.flags,n))
 const tag=a=>a.pending?el('span','tag09',a.pending):null
 const loanLine=a=>{
  if(!a.loan)return null
  const club=el('small',a.loan.startsWith('租自 ')?'loan incoming':'loan',a.loan)
  club.title=a.loan
  if(!a.loanStart)return club
  const date=el('time','loan-start',el('span','loan-prefix','外租起 '+a.loanStart.slice(0,5)),a.loanStart.slice(5))
  date.dateTime=a.loanStart
  date.setAttribute('aria-label','外租起 '+a.loanStart)
  const line=el('span','loan-line',club,date)
  line.title=a.loan+' · 外租起 '+a.loanStart
  return line
 }
 const open=a=>openPlayer(a.r)
 const tie=(a,b)=>(Number(a.uid)||Infinity)-(Number(b.uid)||Infinity)||a.r.p.key.localeCompare(b.r.p.key)
 const compareCA=(a,b)=>data.order&&!source?(data.order.get(a.r.p.key)??Infinity)-(data.order.get(b.r.p.key)??Infinity):b.ca-a.ca||tie(a,b)
 const number=a=>a.r.counted&&!a.r.gray
 const stats=list=>['在队 '+stat(list,a=>a.r.actual),'可见 '+stat(list,()=>true),'排名 '+stat(list,a=>a.ranked),'灰显 '+list.filter(a=>a.r.gray).length]
 const metrics=a=>el('span','numbers','CA ',el('b','',a.mask?'':fmt(a.ca)),'　PA ',el('b','',a.mask?'':fmt(code(a.pa))),!a.mask&&a.pa<0?tiny(range(a.pa).join('–')):null)
 const tile=a=>{
  const b=mark(a,btn('',()=>open(a),'tile '+(!a.mask&&!a.r.gray?shade(a.ca):'')))
  const title=el('span','tile-title',a.title)
  title.title=a.title
  b.title=[a.title,a.r.gray?a.outgoing?'外租至 '+a.outgoing:'已离队':a.loan].filter(Boolean).join(' · ')
  b.append(el('span','tile-name',title,badge(a.delta),tag(a),
   ['foreign','hmt'].includes(a.category)?el('span','flags',flag(data.flags,a.nations[0])):null))
  if(a.r.gray){
   const text=a.outgoing?'外租至 '+a.outgoing:'已离队'
   const status=el('small',a.outgoing?'tile-status loan':'tile-status',text)
   status.title=text
   b.append(status)
  }else{
   if(a.loan)b.append(loanLine(a))
   if(a.r.ambiguous||a.status==='养伤未注册')b.append(tiny(a.status))
  }
  b.append(metrics(a))
  return b
 }
 if(matrix){
  const table=el('table','matrix'),tr=table.createTHead().insertRow(),tbody=table.createTBody()
  table.style.setProperty('--teams',columns.length)
  tr.append(el('th','','CA'))
  const levels=new Map()
  for(const col of columns){
   const {team,rows}=col,b=btn(team.name,()=>jump(team.id))
   b.prepend(logo(team))
   tr.append(el('th','',b,el('small','counts',el('span','','分组 '+stat(rows,number)),el('span','',stats(rows).slice(0,2).join(' · '))),tiny(stats(rows).slice(2).join(' · '))))
   col.groups=new Map()
   for(const a of rows){
    const v=a.mask?'hidden'+a.r.p.key:a.ca>0?a.ca:a.pending
    levels.set(v,a)
    if(!col.groups.has(v))col.groups.set(v,[])
    col.groups.get(v).push(a)
   }
  }
  const order={'CA 待定':1,'站外 UID':2,'未收录':3}
  for(const [v,sample] of [...levels].sort(([,a],[,b])=>Number(b.ranked)-Number(a.ranked)||(a.ranked?compareCA(a,b):order[a.pending]-order[b.pending]))){
   const height=sample.ranked?1:Math.max(...columns.map(c=>c.groups.get(v)?.length||0))
   for(let i=0;i<height;i++){
    const row=tbody.insertRow()
    if(!sample.ranked)row.className='unrated'
    row.append(el('th',typeof v==='number'?shade(v):'',sample.mask?'':v,!sample.ranked?tiny((i+1)+' / '+height):null))
    for(const col of columns){
     const cell=row.insertCell(),group=col.groups.get(v)||[]
     for(const a of sample.ranked?group:group.slice(i,i+1))cell.append(tile(a))
    }
   }
  }
  body.append(table)
  sub.textContent=teams.length+' 队 · 去重 '+stat(filtered,()=>true)+' 人 · 在队 '+stat(filtered,a=>a.r.actual)+' 人 · 灰色经历不计在队人数'
  for(const [dir,label] of [[1,'向右'],[-1,'向左']])action.prepend(btn(label,()=>body.scrollBy({left:dir*body.clientWidth*.72})))
  return
 }
 const primary=new Map()
 const priority=a=>a.r.counted&&!a.r.gray?3:a.r.actual?2:a.r.gray?0:1
 for(const a of filtered){
  const key=a.uid||a.r.p.key
  if(!primary.has(key)||priority(a)>priority(primary.get(key)))primary.set(key,a)
 }
 const rows=[...primary.values()]
 const [sort,sign]=state.order||['ca',-1]
 const value=a=>a.mask&&['pa','old','delta'].includes(sort)?null:sort==='pa'||sort==='old'?mid(a[sort]):sort==='uid'?(Number(a.uid)||null):a[sort]
 rows.sort((a,b)=>{
  const tail=x=>x.r.p.unlisted&&!x.mask?2:!x.ranked?1:0
  if(tail(a)!==tail(b))return tail(a)-tail(b)
  if(sort==='ca'&&a.ranked)return -sign*compareCA(a,b)
  const x=value(a),y=value(b)
  return (x==null||y==null?Number(x==null)-Number(y==null):sign*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh')))||tie(a,b)
 })
 const groupLabel=state.mode==='contract'?'合同 ':state.mode==='actual'?'实际 ':'分组 '
 sub.append(...(one?[logo(teams[0]),el('span','',teams[0].name)]:[]),...stats(filtered).map(v=>el('span','',v)),
  external||teams[0]?.id==='pool'?'':el('span','',groupLabel+stat(filtered,number)),el('span','','未收录 '+stat(rows,a=>a.r.p.unlisted&&!a.card?.matched)))
 if(!source&&rows.some(a=>a.r.defaulted))sub.append(el('span','','含默认在队 '+stat(rows,a=>a.r.defaulted)))
 const changeLayout=btn(state.tiles?'列表':'方格',()=>{state.tiles=!state.tiles;update()})
 action.prepend(changeLayout)
 const table=el('table','roster'),head=table.createTHead().insertRow(),tbody=table.createTBody()
 const grid=el('div','tiles')
 body.append(state.tiles?grid:table)
 const cols=[...(one&&t?[['shirt','号码']]:[]),['title','球员 / 状态'],...(all?[['club','联赛 / 球队']]:[]),['uid','UID'],['nations','国籍'],['dob','生日'],['age','年龄'],['height','身高'],['positions','注册位置'],['raw','原 CA'],['old','原 PA'],['ca','CA'],['delta','变化'],['pa','PA / 范围']]
 for(const [k,label] of cols){
  if(source&&['raw','old','delta'].includes(k))continue
  head.append(el('th',k,btn(label+(sort===k?sign>0?' ↑':' ↓':' ↕'),()=>{state.order=[k,sort===k?-sign:k==='shirt'?1:-1];update()},sort===k?'sorted':'')))
 }
 head.append(el('th','more',''))
 const teamLink=a=>{
  const b=btn('',()=>jumpTo(a),'club-link')
  b.append(el('small','',league(a.team),a.team.league+' '+(a.team.zone||'')),el('span','',logo(a.team),a.team.name))
  return b
 }
 function jumpTo(a){
  if(external)jump(ranking[0].id,allTab,{league:'其他',external:a.team.id,options:{}})
  else jump(a.team.id,oneTab,{options:{}})
 }
 const clubText=a=>'原库 '+(a.r.p.unlisted?'-':a.r.p.originalLabel||name(a.r.p.original))+' · 当前 '+name(a.r.displayTeam||a.r.s.actual||(a.r.s.contract==='free'?'free':null))
 const rowFor=(a,child=false)=>{
  const {r,card,delta}=a
  const line=mark(a,state.tiles?el('article','squad-card'):tbody.insertRow())
  if(state.tiles)grid.append(line)
  line.classList.add('person')
  if(child)line.classList.add('experience')
  const add=(cls,...things)=>line.append(el(state.tiles?'div':'td',cls,...things))
  const b=btn(a.title,()=>open(a),'player')
  const other=histories.get(a.uid||r.p.key).filter(x=>x!==a)
  const expanded=state.expanded?.includes(r.p.key)
  const more=all&&!child&&other.length?btn((expanded?'收起':'展开')+(other.length+1)+' 队',()=>{
   const y=body.scrollTop,left=body.scrollLeft
   state.expanded=expanded?state.expanded.filter(k=>k!==r.p.key):[...state.expanded||[],r.p.key]
   update();body.scrollTo(left,y)
  },'expand'):null
  more?.setAttribute('aria-expanded',String(!!expanded))
  const evidence=shirtNote(r,a.shirt,name)
  if(one&&t){
   add('shirt',fmt(a.shirt))
   line.lastChild.setAttribute('aria-label',['球衣号码 '+(a.shirt??'无当日号码'),evidence].filter(Boolean).join(' · '))
  }
  const [status,...details]=a.status.split(' · ')
  b.title=a.title
  const stateLabel=el('small',status==='在队'?'status present':'status',status)
  const headline=el('div','player-line',b,stateLabel)
  const notes=[...details,a.pending,one&&evidence].filter(Boolean)
  add('title',headline,loanLine(a),notes.length?el('small',a.pending?'roster-note pending-note':'roster-note',notes.join(' · ')):null,
   a.en&&a.en!==a.title?tiny(a.en):null,tiny(clubText(a)),more)
  if(all)add('club',teamLink(a))
  add('uid',a.uid||'-');add('nations',...nations(a));add('dob',fmt(a.dob));add('age',a.age==null?'-':a.age+' 岁')
  add('height',a.height?a.height+' cm':'-');add('positions',a.positions.join(' / ')||'-')
  if(!source){add('raw',fmt(a.raw));add('old',fmt(code(a.old)))}
  const metric=(k,v,cls)=>{
   const text=a.mask?'':fmt(v)
   const node=canEdit&&card?btn(text,()=>openPlayer(r,'ability.'+k),cls):el('b',cls,text)
   node.setAttribute('aria-label',k.toUpperCase()+(a.mask?' 定档':(' '+text)))
   return node
  }
  add('current',metric('ca',a.ca,'ca '+(a.mask?'':shade(a.ca))))
  if(!source)add('delta',badge(delta))
  const pa=metric('pa',code(a.pa),'potential')
  if(!a.mask&&a.pa<0)pa.append(tiny(range(a.pa).join('–')))
  add('pa',pa)
  const edit=btn(canEdit&&card?'✎':'›',()=>open(a))
  edit.setAttribute('aria-label',(canEdit&&card?'编辑':'查看')+a.title)
  add('more',edit)
  if(more&&expanded)for(const x of other)rowFor(x,true)
 }
 let cursor=0
 const next=limit=>{
  while(cursor<rows.length&&cursor<limit)rowFor(rows[cursor++])
  state.loaded=cursor
 }
 next(rows.length<=400?rows.length:Math.max(state.loaded||0,120))
 body.onscroll=()=>{
  if(cursor<rows.length&&body.scrollHeight-body.scrollTop-body.clientHeight<600)next(cursor+120)
 }
}
