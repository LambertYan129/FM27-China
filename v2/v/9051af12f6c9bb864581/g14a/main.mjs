import * as board from '../g09/board.mjs'
import * as detail from '../detail/ui.mjs'
import {adapter,roster} from './adapter.mjs'
import {DAY} from '../timeline/model.mjs'
import {modelsFor,project,view,pairs,pairOf,DEFAULT_MODE} from '../squads/model.mjs'
const $=id=>document.getElementById(id)
const node=(tag,text,cls)=>{
 const e=document.createElement(tag)
 if(text!=null)e.textContent=text
 if(cls)e.className=cls
 return e
}
const say=text=>$('notice').textContent=text
const button=(text,fn,cls)=>{
 const b=node('button',text,cls)
 b.onclick=async()=>{
  b.disabled=true
  try{await fn()}catch(e){if(!$('notice'))return;if($('detail')?.open)$('error').textContent=e.message;else say(e.message)}
  finally{b.disabled=false}
 }
 return b
}
const choices=(id,items,value)=>{
 const select=$(id)
 select.replaceChildren(...items.map(([v,t])=>new Option(t,v)))
 select.value=value
}
export async function start(client){
 const rpc=adapter(client)
 const source=roster(rpc)
 const {cards}=source
 let data,teams,ctx,projection,epoch,tier,ranking,anchor,head,linkVersion
 let state={day:DAY,mode:DEFAULT_MODE,scope:'main',q:'',filter:'',tab:'联赛对比',depth:0}
 const name=id=>id?teams.name(id):'待核'
 const team=id=>ranking.find(t=>t.id===id)
 async function sync(periodic=false){
   const page=await source.sync(periodic)
   ;({data,epoch,tier,head,linkVersion}=page)
   if(!page.changed&&ctx)return false
   ranking=data.ranking
   if(!state.team)state.team=team('131229')?'131229':ranking[0].id
   if(state.team!=='pool'&&!team(state.team))state.team=ranking[0].id
   ctx=modelsFor(data,cards.values())
   teams=ctx.teams
   anchor=project(ctx)
   projection=state.day===DAY?anchor:project(ctx,state.day)
   $('role').textContent=({admin:'管理员',member:'成员',observer:'观察员',owner:'所有者',guest:'游客只读'})[tier]
   return true
 }
const jump=(id,tab='单队名单',options={})=>{
 history.replaceState({...state,y:scrollY,scroll:$('body').scrollTop,left:$('body').scrollLeft},'')
 state={...state,team:id,tab,q:'',filter:'',depth:state.depth+1,y:0,scroll:0,left:0,expanded:[],...options}
 history.pushState(state,'')
 render();scrollTo(0,0);$('body').scrollTo(0,0)
}
const listFor=id=>view(projection,id,state.mode,state.scope)
function grid(cls,labels,values){
 const line=node('div',null,'grid '+cls+(values?'':' head'))
 for(const [i,v] of (values||labels).entries()){
  const cell=node('div')
  if(values)cell.append(node('span',labels[i],'mobile'))
  for(const item of Array.isArray(v)?v:[v])cell.append(item??'—')
  line.append(cell)
 }
 $('body').append(line)
 return line
}
const small=t=>node('small',t)
const bold=t=>node('b',t)
function comparison(group){
 const columns=['球队','胜 / 平 / 负','进 / 失','已核罚分','无罚分','同分依据']
 $('title').textContent=group[0].league+' '+group[0].zone+' · 无罚分积分'
 $('sub').textContent=(group[0].zone?'预赛':'联赛')+' '+group[0].rounds+' 轮 · 截至 '+group[0].cut+' · 名单日 '+state.day
 grid('rank',columns)
 for(const t of group){
  const v=listFor(t.id)
  grid('rank',columns,[[button((t.rank??'待核')+'　'+t.name,()=>jump(t.id)),small((state.mode==='current'?'动态分队 '+v.count+' · ':'')+'在队 '+v.actual+' · 可见 '+v.rows.length)],
   [t.w+' / '+t.d+' / '+t.l],t.gf+' / '+t.ga,t.deduction,bold(t.points??'待核'),[t.tie||'—',small(t.review||'')]])
 }
}
function difference(){
 $('title').textContent='五对球队 · 11 月 1 日分组差异'
 const players=anchor.people.filter(a=>a.eligible&&pairOf(a.s.actual))
 const columns=['球队','实际在队','旧固定组¹','原库 CA','当前 CA','两种 CA 间变动的 UID']
 const sum=key=>players.filter(x=>x[key].id===pairOf(x.s.actual)[1]).length
 $('sub').textContent='在队 '+players.length+' 人　原库 B 队 '+sum('raw')+' 人　当前 B 队 '+sum('current')+' 人　换组 '+players.filter(x=>x.changed).length+' 人　待核 '+players.filter(x=>!x.current.id).length+' 人'
 grid('delta',columns)
 for(const id of pairs.flat()){
  const a=view(anchor,id,'raw'),b=view(anchor,id,'current')
  const changed=players.filter(x=>x.changed&&[x.raw.id,x.current.id].includes(id))
  grid('delta',columns,[button(name(id),()=>jump(id)),[a.actual,small('待核 '+b.pending)],
   players.filter(x=>x.p.fixed===id).length,[bold(a.count),small('可见 '+a.rows.length)],[bold(b.count),small('可见 '+b.rows.length)],
   changed.map(x=>small((x.current.id===id?'转入 ':'转出 ')+(x.p.uid||x.p.key)))])
 }
 $('body').append(node('div','¹ 仅统计基准日在这五家俱乐部的旧固定组记录。新增无原库档案用首次确认值。','group'))
}
function render(){
 say('')
 const {tab}=state,t=team(state.team),group=t||ranking[0]
 const one=tab==='单队名单',compareTab=tab==='积分核对',delta=tab==='分组差异'
 const compact=one||tab==='联赛对比'||tab==='全联赛名单'
 const views=['全联赛名单','联赛对比','单队名单',...(data.standings?['积分核对']:[])]
 $('tabs').replaceChildren(...views.map(v=>
  button(v,()=>jump(['联赛对比','积分核对'].includes(v)?group.id:state.team,v,{source:state.source,q:state.q,filter:state.filter}),v===tab?'active':'')))
 $('actions').replaceChildren()
 if(!state.source&&['admin','owner'].includes(tier)&&one&&t)$('actions').append(button('新建',()=>detail.create(context(),t)))
 if(state.depth)$('actions').append(button('返回上页',()=>history.back()))
 $('actions').append(button('重新同步',async()=>{await sync();render()}))
 const items=ranking.filter(x=>x.league===group.league&&x.zone===group.zone)
 choices('league',[...new Set(ranking.map(x=>x.league).concat(one?['补充库']:[]))].map(l=>[l,l]),t?group.league:'补充库')
 choices('team',items.map(x=>[x.id,x.name+' · '+(x.points??'待核')+' 分']),group.id)
 $('zone').value=group.zone
 $('area').hidden=tab==='全联赛名单'||!group.zone||!t
 $('choose').hidden=!one||!t
 $('league').parentElement.hidden=!(one||compareTab||compact)
 $('mode').parentElement.hidden=delta||compareTab||one&&!t
 $('day').parentElement.hidden=delta
 $('scopeLabel').hidden=compareTab||delta
 document.querySelector('.filters').hidden=delta
 $('search').hidden=true
 for(const k of ['q','filter','mode','scope','day'])$(k).value=state[k]
 $('body').replaceChildren()
 {
  board.setup({rpc,fields:data.detail,refresh:async()=>{await sync();render()},state,tier,compact,ranking,jump,render,team:t,group,items})
  if(compact){
   board.draw({ranking,projection,ctx,rpc,epoch,refresh:async()=>{await sync();render()},data,state,tier,items,t,listFor,cards,openPlayer,name,say,jump,render,pair:pairOf(t?.id)})
   return
  }
 }
 if(compareTab){
  document.querySelector('.filters').hidden=true
  if(data.standings)comparison(items)
  else say('服务尚未提供核准积分表')
 }
 else if(delta)difference()

}
function context(){
 return {flag:(flags,n)=>{const icon=board.flag(flags,n);return icon.nodeType===1?icon:""},flags:data.flags,g09:data.g09,tier,epoch,rpc,name,teams,kits:data.kits,listing:data.listing,clubs:ranking,fields:data.detail,day:state.day,
  async created(params){
   await sync()
   jump(params.team,'单队名单',{q:params.pid||params.name,filter:'',options:{},scope:'season'})
   say('档案已建立，已定位到登记球队。')
  },
  async refresh(row,message){
   const y=scrollY,key=row?.p.key,scroll=$('body').scrollTop,left=$('body').scrollLeft
   await sync()
   render();scrollTo(0,y);$('body').scrollTo(left,scroll)
   if(message)say(message)
   const fresh=projection.people.find(x=>x.p.key===key)
   if(!fresh)return
   if(row.current.id!==fresh.current.id&&team(fresh.current.id)){
    $('notice').append(' 动态分队 '+name(row.current.id)+' → '+name(fresh.current.id)+' ',
     button('定位到'+name(fresh.current.id),()=>jump(fresh.current.id,'单队名单',{mode:'current',q:fresh.p.uid||fresh.p.name,filter:'counted'})))
   }
   const updated=listFor(row.team).rows.find(x=>x.p.key===key)
   return describe(updated||{...fresh,team:row.team,status:'已移出本视图'})
  }}
}
function describe(row){
 const card=cards.get(row.p.key),ref=data.references?.[row.p.uid]
 const displayed=card?.original&&ref?{...card,current:{...ref,...card.current},original:{...ref,...card.original}}:card
 return {...context(),row,model:ctx.models.find(m=>m.p.key===row.p.key),card:displayed,
  second:data.legacySecond?.[row.p.uid],reference:!!ref}
}
function openPlayer(r,firstKey){
 return detail.open({...describe(r),firstKey,source:state.source,readOnly:state.source})
}
 await sync()
 if(history.state?.day&&history.state.viewVersion===2){
   state={...state,...history.state}
   if(tier==='guest')state.source=false
   projection=state.day===DAY?anchor:project(ctx,state.day)
 }
 $('close').onclick=()=>$('detail').close()
 $('team').onchange=e=>jump(e.target.value)
 $('league').onchange=e=>jump(ranking.find(t=>t.league===e.target.value)?.id||'pool',state.tab)
 $('zone').onchange=e=>jump(ranking.find(t=>t.league===team(state.team)?.league&&t.zone===e.target.value).id,state.tab)
 const update=()=>{
  state.viewVersion=2
  history.replaceState(state,'')
  render()
 }
 $('clear').onclick=()=>{state.q=state.filter='';state.options={};state.expanded=[];state.loaded=0;update();$('body').scrollTo(0,0)}
 for(const k of ['filter','scope','mode','day','q'])$(k)[k==='q'?'oninput':'onchange']=e=>{
  const el=e.target
  if(!el.validity.valid)return say('请选择 2026 年的日期')
  state[k]=el.value
  if(k==='q'||k==='filter'){state.loaded=0;$('body').scrollTo(0,0)}
  if(k==='day')projection=el.value===DAY?anchor:project(ctx,el.value)
  update()
 }
 history.scrollRestoration='manual'
 window.onpopstate=e=>{
  if(!e.state)return
  if(detail?.leave()===false){history.forward();return}
  state=e.state;projection=state.day===DAY?anchor:project(ctx,state.day)
  if($('detail').open)$('detail').close()
  render();scrollTo(0,state.y||0);$('body').scrollTo(state.left||0,state.scroll||0)
 }
 update()
 $('body').scrollTo(state.left||0,state.scroll||0)
 return {async poll(periodic=false){if(await sync(periodic))render()},current:()=>({head,epoch,linkVersion})}
}
