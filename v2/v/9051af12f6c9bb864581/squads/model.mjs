import {DAY,shift,gray,catalog,compile,fromCard} from '../timeline/model.mjs'

export const AGE_DAY='2026-01-01'
// Search equivalence is never used to infer an identity.
export function nameMatches(p,query,extra=[]){
 const fold=s=>String(s??'').normalize('NFC').toLowerCase().replace(/\s+/gu,'')
 const term=fold(query)
 return !term||[p.name,p.uid,p.en,p.cfl,...(p.aliases||[]),...extra].some(s=>fold(s).includes(term))
}
export const pairs=[['23292170','-23292170'],['23447397','-23447397'],['116403','-116403'],
 ['23487243','-23487243'],['2000337865','-2000337865']]
const exceptions=new Map([['23109130','23292170'],['23096860','23292170']])
export const pairOf=id=>pairs.find(pair=>pair.includes(id))
export function ageAtStart(dob){
 if(!dob||dob>AGE_DAY)return null
 try{shift(dob)}catch{return null}
 return 2026-Number(dob.slice(0,4))-Number(dob.slice(5)>'01-01')
}
export function assign(p,state,policy,teams){
 const pair=pairOf(state.actual),forced=exceptions.get(String(p.uid))
 const age=ageAtStart(p.dob),ca=policy==='raw'?(p.created?p.first:p.raw):p.ca
 const pick=(id,reason)=>({id,reason,age,ca})
 if(p.identityConflict||!state.known||state.problems.some(x=>/母队冲突|效力队冲突|重叠|多队|离队证据冲突|登记与租借冲突|自由身与在队冲突/.test(x)))
  return pick(null,'身份或效力待核')
 if(forced&&pair?.[0]!==forced)return pick(null,'特例归属冲突')
 if(!pair)return pick(state.actual,'无 B 队')
 if(!pair.every(id=>teams.inside(id)))return pick(null,'映射待核')
 if(!p.site||!p.uid&&!p.created)return pick(null,'身份待核')
 if(forced)return pick(pair[1],'固定例外')
 const missing=[age===null&&'年龄未知',(!Number.isInteger(ca)||ca<1||ca>200)&&(ca===0?'CA 未设 0':'CA 未知')].filter(Boolean)
 if(missing.length)return pick(null,missing.join('、'))
 return age<26&&ca<79?pick(pair[1],'年龄与 CA 均达标'):pick(pair[0],age>=26?'年龄 ≥ 26':'CA ≥ 79')
}
// Only use an observed League Two number as a display reference. Reserve numbers
// across the entire season, including other players' registrations and edits.
export function indexShirtReferences(models,teams){
 const owners=new Map()
 const claim=(m,id,n)=>{
  if(!id||!n)return
  const key=id+'/'+n
  owners.set(key,!owners.has(key)||owners.get(key)===m?m:null)
 }
 for(const m of models){
  const {p}=m
  delete m.shirtReference
  for(const [team,e] of Object.entries(p.seasonShirts||{}))claim(m,team,e.number)
  claim(m,p.supplement?.team,p.supplement?.number)
  claim(m,p.original,p.shirt)
  for(const l of m.loans)if(!l.void)claim(m,l.dest,l.shirt)
  for(const e of m.events)if(e.number&&e.date?.startsWith('2026-'))claim(m,e.team,e.number)
 }
 for(const m of models){
  const entries=Object.entries(m.p.seasonShirts||{})
  if(entries.length!==1)continue
  const [[team,e]]=entries
  if(teams.league(team)!=='中乙'||e.source!=='赛季分段记录'||e.end>='2026-12-31'||
     owners.get(team+'/'+e.number)!==m)continue
  const matches=m.events.filter(a=>a.kind==='match'&&a.date?.startsWith('2026-'))
  if(!matches.length||matches.some(a=>a.team!==team||a.number!==e.number||a.date>e.end))continue
  m.shirtReference={team,number:e.number,last:matches.at(-1).date}
 }
}
export function modelsFor(data,cards){
 const teams=catalog(data.clubs,data.external)
 const unresolved=new Map(data.people.filter(p=>p.unlisted).map(p=>[p.key,p]))
 const models=data.people.filter(p=>!cards||!p.site).map(p=>compile(p,teams))
 if(cards)for(const card of cards){
  const c=card.current,entry=unresolved.get(card.pid)
  const m=entry?compile({...entry},teams):fromCard(card,teams)
  if(m.p.disabled)continue
  const link=data.identity?.[card.uid]
  if(link)Object.assign(m.p,{cfl:link.cfl,aliases:link.aliases})
  Object.assign(m.p,{site:true,dob:c['birth.date'],raw:card.original?.['ability.ca'],created:card.origin==='new'&&!card.original,
   first:card.baseline?.['ability.ca'],ca:c['ability.ca'],pa:c['ability.pa'],rev:card.rev})
  models.push(m)
 }
 const seen=new Set()
 for(const {p} of models){
  if(data.g09&&data.season){
   p.seasonShirts=data.season.shirts[p.cfl]
   p.supplement=data.season.supplements[p.uid]
   p.displayZh=data.season.names[p.uid]
  }
  for(const k of ['pid/'+p.key,p.uid&&'uid/'+p.uid,p.cfl&&'cfl/'+p.cfl].filter(Boolean)){
   if(seen.has(k))throw Error('身份重复，停止计数，请核实 '+k)
   seen.add(k)
  }
 }
 if(data.g09&&data.season)indexShirtReferences(models,teams)
 return {models,teams,g09:data.g09}
}
// The fixed run is anchored to DAY. On other dates never move an arrival, exit
// or a different employer into that run. Retain G06 membership and status.
// The season evidence remains intact. Loan destinations take precedence for
// the duration of the loan. A match cannot silently replace a contract.
function effective(m,day,teams){
 const s=m.at(day)
 const loan=m.loans.find(l=>!l.void&&l.record===s.loan)
 const club=loan?.dest||s.contract
 if(!club||s.problems.some(x=>/母队冲突|重叠/.test(x)))return s
 const target=club==='free'?null:club
 if(target===s.actual||target&&target.replace(/^-/,'')===s.club)return s
 return {...s,actual:target,known:!!target,club:target?.replace(/^-/,'')||null,league:teams.league(target),
  number:null,numberBasis:null,registration:'请核实',basis:loan?'租借合同':s.contractBasis}
}
function unlistedRows(m,s,teams,people,add){
 const group=id=>pairOf(id)?.[1]||id
 const histories=new Map()
 for(const id of m.membership.keys()){
  if(!teams.inside(id))continue
  const key=group(id)
  if(!histories.has(key))histories.set(key,[])
  histories.get(key).push({id,status:m.status(id,s)})
 }
 const defaults=[...histories].filter(([,items])=>items.some(x=>!gray(x.status)))
 const canDefault=!s.contract&&!s.actual&&!s.problems.length&&defaults.length===1
 const current=s.actual?group(s.actual):canDefault?defaults[0][0]:null
 const pick={id:current,reason:current?'未收录 · 优先 B 队':'跨队归属待核'}
 const person={p:m.p,s,raw:pick,current:pick,age:ageAtStart(m.p.dob),changed:false,
  eligible:!!current,displayTeam:current,defaulted:canDefault}
 people.push(person)
 for(const [team,evidence] of histories){
  const active=team===current,uncertain=!current&&evidence.some(x=>!gray(x.status))
  const status=active?'在队':uncertain?'跨队待核':evidence.find(x=>gray(x.status))?.status||'当日不在队'
  add(team,{...person,team,evidence,history:true,actual:active,contract:active&&!s.loan,
   status,gray:gray(status),ambiguous:uncertain})
 }
}
export function project({models,teams,g09},day=DAY){
 if(!shift(day).startsWith('2026-'))throw Error('只支持 2026')
 const people=[],lists=new Map(),pool=[]
 const add=(id,row)=>{
  if(!lists.has(id))lists.set(id,[])
  lists.get(id).push(row)
 }
 for(const m of models){
  const {p}=m,s=g09?effective(m,day,teams):m.at(day)
  if(p.unlisted){unlistedRows(m,s,teams,people,add);continue}
  const base=day===DAY?s:g09?effective(m,DAY,teams):m.at(DAY)
  const eligible=s.known&&m.status(s.actual,s)==='在队'
  const same=eligible&&(base.actual===s.actual||pairOf(s.actual)?.includes(base.actual))
  const pick=policy=>{
   if(!eligible)return {id:null,reason:'非当日在队'}
   if(!same)return {id:s.actual,reason:'基准日效力不同，按当日实际'}
   if(m.status(base.actual,base)!=='在队')return {id:null,reason:'基准日归属待核'}
   return assign(p,base,policy,teams)
  }
  const raw=pick('raw'),current=pick('current')
  const person={p,s,raw,current,age:ageAtStart(p.dob),changed:raw.id!==current.id,eligible}
  people.push(person)
  if(g09&&!s.pool&&s.contract==='free'&&!s.actual)
   add('free',{...person,status:'自由身',history:true,actual:false,contract:false,gray:false,team:'free'})
  if(s.pool)pool.push({...person,status:'补充库',gray:false,team:'pool'})
  const ids=new Set([...m.membership.keys(),raw.id,current.id,s.contract,...(g09?[s.actual]:[])])
  for(const id of ids){
   if(!teams.inside(id)){
    if(g09&&id&&id!=='free'&&id!=='pool'&&(m.membership.has(id)||id===s.actual||id===s.contract)){
     const status=m.status(id,s)||(s.actual===id?'在队':s.loan&&s.contract===id?'外租中':'仅合同')
     add(id,{...person,team:id,history:true,status,actual:s.actual===id,contract:s.contract===id,gray:gray(status)})
    }
    continue
   }
   const status=m.status(id,s),history=!!status
   const row={...person,team:id,history,status:status||'仅分队',gray:gray(status)}
   row.actual=status==='在队'
   row.contract=s.contract===id
   if(!history&&row.contract)row.status='仅合同'
   add(id,row)
  }
 }
 return {people,lists,pool,g09}
}
export const DEFAULT_MODE='current'
export function view(projection,id,mode=DEFAULT_MODE,scope='main'){
 if(!['main','season'].includes(scope)||!['actual','raw','current','contract'].includes(mode))throw Error('名单参数错误')
 const rows=[]
 const fixed=mode==='raw'||mode==='current'
 // A club has one roster slot per player. Leave the dated evidence in s and
 // membership untouched, including a loan to or from a different club.
 const pair=projection.g09&&pairOf(id)
 const sibling=pair&&pair.find(t=>t!==id)
 const other=pair&&new Map((projection.lists.get(sibling)||[]).map(r=>[r.p.key,r]))
 for(let r of id==='pool'?projection.pool:projection.lists.get(id)||[]){
  if(pair&&!r.p.unlisted){
   const alternate=other.get(r.p.key)
   const active=r.eligible&&pair.includes(r.s.actual)
   const assigned=fixed&&pair.includes(r[mode].id)?r[mode].id:null
   const parent=pair.includes(r.s.contract)?r.s.contract:null
   if(active){
    const target=assigned||(mode==='contract'&&parent)||r.s.actual
    if(id!==target)continue
    r={...r,history:true,actual:true,status:'在队',gray:false,displayTeam:id}
   }else if(alternate?.history){
    // Prefer the parent for outgoing loans. Keep a separate row at the destination.
    const keep=parent||(r.gray!==alternate.gray?(r.gray?id:sibling):pair[0])
    if(id!==keep)continue
   }
  }
  const counted=id==='pool'?false:fixed?r[mode].id===id:!!r[mode]
  if(!r.history&&!counted&&id!=='pool')continue
  const pending=r.ambiguous||fixed&&r.actual&&!r[mode].id
  rows.push({...r,counted,pending})
 }
 return {rows,count:rows.filter(r=>r.counted).length,actual:rows.filter(r=>r.actual).length,
   gray:rows.filter(r=>r.gray).length,pending:rows.filter(r=>r.pending).length}
}
