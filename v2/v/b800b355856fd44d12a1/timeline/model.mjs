// All public dates are inclusive civil days. A recall date is the first day back.
export const DAY='2026-11-01'
export const labels={assignment:'名单归属',poolLoan:'外租期间列入补充库',freeTransfer:'免签转会',spell:'正式转入记录',placement:'转会记录',unattached:'公开无队记录',retired:'已退役',competition:'联赛依据',contract:'原有合同',move:'原有转会',correct:'原库纠错',transfer:'真实转会',loan:'外租',recall:'提前回归',release:'解除合同',sign:'自由签约',
 shirt:'号码',register:'注册',withdraw:'撤报',injury:'养伤未注册',match:'比赛在列',season:'全季证据',absent:'已离队观察',
 exit:'离队',hint:'线索',join:'到队',leave:'离队',void:'撤销错误租借',free:'核实自由身'}
export function shift(day,n=0){
 const t=new Date(day+'T00:00:00Z')
 if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(+t)||t.toISOString().slice(0,10)!==day)throw Error('日期无效')
 t.setUTCDate(t.getUTCDate()+n)
 return t.toISOString().slice(0,10)
}
export function catalog(clubs,external={}){
 const entries=new Map(clubs.map(c=>[String(c.id),c]))
 entries.set('1515',{name:'克卢日大学'})
 entries.set('104749',{name:'塞阿拉'})
 for(const [id,name] of Object.entries(external))entries.set(id,{name})
 return {name:id=>id==='free'?'自由身':entries.get(id)?.name||id?.replace(/^ext:/,'')||'请核实',
 league:id=>entries.get(id)?.league||'',inside:id=>!!entries.get(id)?.league}
}
const uniq=a=>[...new Set(a.filter(Boolean))]
const ownerKinds=['assignment','transfer','sign','release','correct','free','unattached','retired','spell','freeTransfer']
const dateOrder=(a,b)=>(a.date||'').localeCompare(b.date||'')
const parent=t=>t?.replace(/^-/,'')
const active=(e,d)=>e.date<=d&&(!e.until||e.until>=d)
const groupByDate=events=>{
 const byDay=new Map()
 for(const e of events){
  if(!byDay.has(e.date))byDay.set(e.date,[])
  byDay.get(e.date).push(e)
 }
 return byDay
}
export function fromCard(card,teams){
 const {uid,pid,original,current:c}=card
 const loans={},contracts={},transfers={}
 for(const [k,v] of Object.entries(c)){
  const m=/^(loan|contract|transfer)\.([^.]+)\.(\w+)$/.exec(k)
  if(m){
   const map=m[1]==='loan'?loans:m[1]==='contract'?contracts:transfers
   ;(map[m[2]]??={record:m[2]})[m[3]]=v
  }
 }
 const reg=c['registration.2026']||c['timeline.roster']||[]
 const facts=[...(c['timeline.2026']||[])]
 // An old signing/joining date is never a contract start. A transfer alone
 // documents a change of team, not the duration of the contract.
 const legacyIssues=[]
 for(const x of Object.values(contracts)){
  if(x.club&&x.start&&(!x.end||x.end>=x.start))
   facts.push({kind:'contract',team:x.club,date:x.start,until:x.end,ref:'G03 contract.'+x.record})
  else legacyIssues.push('原有合同缺有效范围 '+x.record)
 }
 for(const x of Object.values(transfers)){
  if(x.date&&x.dest)facts.push({kind:'move',date:x.date,from:x.source,team:x.dest,ref:'G03 transfer.'+x.record})
  else legacyIssues.push('原有转会缺日期或目标 '+x.record)
 }
 const wrong=[]
 for(const r of reg){
  if(['join','leave'].includes(r.action))facts.push({kind:r.action,team:r.team,date:r.source?.date||r.date,ref:r.source?.ref})
  if(r.action==='observe'){
   if(['wrong','wrongOutside'].includes(r.decision))wrong.push(r.team)
   else if(!facts.some(e=>e.kind==='season'&&e.team===r.team))facts.push({kind:'season',team:r.team,ref:r.source?.ref})
  }
 }
 return compile({uid,key:pid,name:c['name.zh']||c['name.display'],en:c['name.display'],original:original?.['club.uid']||c['club.uid'],originalLabel:original?.['pool.club']||c['pool.club'],
  shirt:c['shirt.current'],fixed:c['squad.2026'],moved:reg.some(e=>['wrongOutside','outside'].includes(e.decision)),pool:(c['registration.collection']||c['timeline.collection']||card.origin)==='pool',
  disabled:c.status==='withdrawn'||c['roster.2026']==='excluded'||!!c['registration.mergedInto'],
  loans:Object.values(loans),facts,wrong,legacyIssues},teams)
}
export function compile(p,teams){
 const original=p.original||null
 const events=p.facts.slice().sort(dateOrder)
 const onDay=groupByDate(events)
 const owners=events.filter(e=>ownerKinds.includes(e.kind))
 const legacy=events.filter(e=>e.kind==='contract')
 const moves=events.filter(e=>['move','join','leave','placement'].includes(e.kind))
 const exits=events.filter(e=>e.kind==='exit')
 const details=events.filter(e=>['shirt','register','withdraw','injury'].includes(e.kind))
 const issues=[...(p.legacyIssues||[])]
 const loans=p.loans.map(l=>({...l,source:String(l.source),dest:String(l.dest),record:String(l.record),ref:'seed #'+l.record}))
 for(const e of events){
  if(e.kind==='loan')loans.push({source:e.from,dest:e.team,record:e.id,start:e.date,end:e.until,planned:e.until,ref:e.ref})
  if(['recall','void'].includes(e.kind)){
   const l=loans.find(x=>x.record===e.target&&!x.void)
   if(!l){issues.push('找不到租借 '+e.target);continue}
   if(e.kind==='void')l.void=true
   else l.recalled=shift(e.date,-1)
  }
 }
 for(const l of loans){
  const context=events.find(e=>e.kind==='competition'&&e.target===l.record)
  l.destLeague=teams.league(l.dest)||(context?.team===l.dest?context.league:'')
  l.sourceLeague=teams.league(l.source)||(context?.team===l.source?context.league:'')
  l.leagueRef=context?.ref
  const listing=events.find(e=>e.kind==='poolLoan'&&e.target===l.record&&e.team===l.dest)
  if(listing){l.listed=true;l.listRef=listing.ref}
  l.last=[l.end||l.planned,l.cut,l.recalled].filter(Boolean).sort()[0]
  if(!l.start||!l.last||l.last<l.start)issues.push('租期无效 #'+l.record)
  if(l.cut&&l.end&&l.end!==l.cut)issues.push('实际末日与提前截止不同 #'+l.record)
  if(original&&l.source!==original)issues.push('租出方与原库不同 #'+l.record)
 }
 const live=loans.filter(l=>!l.void&&l.start&&l.last).sort((a,b)=>a.start.localeCompare(b.start))
 for(let i=1;i<live.length;i++){
  const a=live[i-1],b=live[i]
  if(a.last>=b.start)issues.push((a.last===b.start?'同日新租优先 ':'租借重叠 ')+b.start)
 }
 for(const l of live){
  const contrary=events.find(e=>e.kind==='match'&&e.date>=l.start&&e.date<=l.last&&parent(e.team)!==parent(l.dest))
  if(contrary){l.disputed=contrary.date;issues.push('租期与 '+contrary.date+' 比赛名单不符，待核回归日')}
 }
 const excluded=new Set([...(p.wrong||[]),p.excluded])
 const fmClub=original&&!excluded.has(original)?original:null
 const fmFree=!original&&p.originalLabel==='自由身'
 const membership=new Map()
 function mark(team,day){
  if(!team||excluded.has(team)||p.disabled)return
  if(!membership.has(team))membership.set(team,[])
  if(day)membership.get(team).push(day)
 }
 mark(p.fixed)
 // A fixed assignment is only a list entry. Keep the source club available
 // when it supplies a 2026 playing day outside loan intervals.
 if(fmClub&&teams.inside(fmClub)){
  let freeDay='2026-01-01'
  for(const l of live)if(l.start<=freeDay&&freeDay<=l.last)freeDay=shift(l.last,1)
  if(freeDay<='2026-12-31')mark(fmClub)
 }
 for(const e of events){
  if(e.kind==='hint'||e.kind==='void'||e.date&&e.date.slice(0,4)!=='2026')continue
  if(['assignment','season','match','spell','freeTransfer','placement','join','move','injury','transfer','sign','correct','register','exit'].includes(e.kind))mark(e.team,e.kind==='exit'?shift(e.date,-1):e.date)
  if(['assignment','move','transfer','freeTransfer','release'].includes(e.kind)&&e.from&&e.date>'2026-01-01')mark(e.from,shift(e.date,-1))
 }
 for(const l of live)if(l.start<='2026-12-31'&&l.last>='2026-01-01'){
  mark(l.dest,l.start);mark(l.dest,l.last)
  if(!p.loans.some(x=>String(x.record)===l.record)&&l.start>'2026-01-01')mark(l.source,shift(l.start,-1))
  if(l.recalled)mark(l.source,shift(l.recalled,1))
 }
 for(const dates of membership.values())dates.sort()
 function at(d){
  const today=onDay.get(d)||[],problems=[]
  const obs=[...today.filter(e=>e.kind==='match'),...details.filter(e=>e.kind==='injury'&&active(e,d)&&(e.until||e.date===d))]
  const matches=uniq(obs.map(e=>e.team))
  if(matches.length>1)problems.push('同日多队')
  const owner=owners.findLast(e=>e.date<=d&&(e.kind!=='correct'||active(e,d)))
  const move=moves.findLast(e=>e.date<=d)
  const open=live.filter(l=>l.start<=d&&d<=l.last)
  const loan=open.at(-1)
  const rawLoan=loan&&p.loans.some(l=>String(l.record)===loan.record)
  if(open.length>1){
   if(open.length===2&&open[0].last===d&&loan.start===d&&open[0].start<d)problems.push('同日新租优先')
   else problems.push('租借重叠待核')
  }
  const current=owner&&active(owner,d)
  const legacyActive=legacy.filter(e=>active(e,d))
  if(!owner&&legacyActive.length>1)problems.push('旧合同重叠')
  const oldContract=!owner&&legacyActive.length===1?legacyActive[0]:null
  const unavailable=t=>exits.some(e=>e.team===t&&e.date<=d)||today.some(e=>e.kind==='absent'&&e.team===t)
  const fm=!owner&&!oldContract&&!legacy.length&&!move&&!loan
    ?fmFree?'free':fmClub&&!unavailable(fmClub)?fmClub:null:null
  let contract=current?owner.team||'free':oldContract?.team||fm||null
  let actual=current&&contract!=='free'?contract:null
  let basis=current?labels[owner.kind]:oldContract?'仅有合同':'请核实'
  let contractBasis=current?basis:oldContract?'已有合同':fm?'FM原库':'请核实'
  const refs=[current&&owner.ref,oldContract?.ref]
  if(loan){
   if(contract&&contract!==loan.source)problems.push('母队冲突')
   if(!contract){contract=loan.source;contractBasis=rawLoan?'FM租出方':'外租记录'}
   if(!owner&&!oldContract&&original&&original!==loan.source)problems.push('原库与租出方不同')
   actual=loan.dest
   basis=rawLoan?'FM原库租借':'外租'
   refs.push(loan.ref,loan.leagueRef,loan.listRef)
  }else if(fm){
   actual=fm==='free'?null:fm
   basis='FM原库'
   refs.push('2700_fm')
  }
  const recall=events.findLast(e=>e.kind==='recall'&&e.date<=d)
  if(!loan&&recall&&(!owner||recall.date>=owner.date)&&!live.some(l=>l.start>=recall.date&&l.start<=d)){
   const returned=live.find(l=>l.record===recall.target)
   if(returned&&(!owner?.until||d<=owner.until)){
    actual=contract=returned.source;basis='提前回归';contractBasis='回归记录';refs.push(recall.ref)
   }
  }
  if(move&&(!owner||move.date>owner.date)&&(!loan||move.date>loan.start)){
   if(loan&&move.kind!=='leave'&&parent(move.team)!==parent(loan.dest))problems.push('登记与租借冲突')
   actual=move.kind==='leave'?null:move.team
   basis=labels[move.kind];refs.push(move.ref)
  }
  for(const exit of exits)if(exit.date<=d&&(!owner||owner.date<exit.date)){
   if(contract===exit.team){contract=null;contractBasis='请核实'}
   if(actual===exit.team){actual=null;basis='离队后请核实'}
   refs.push(exit.ref)
  }
  for(const e of today)if(e.kind==='absent'){
   refs.push(e.ref)
   if(actual===e.team)problems.push('离队证据冲突')
  }
  if(obs.length){
   if(actual&&parent(actual)!==parent(matches[0])){
    if(rawLoan)problems.push('当日名单优先于原租期')
    else if(!fm)problems.push('效力队冲突')
   }
   if(contract==='free'){
    if(fm){contract=null;contractBasis='请核实'}
    else problems.push('自由身与在队冲突')
   }
   actual=matches.length===1?matches[0]:null
   basis=labels[obs[0].kind];refs.push(...obs.map(e=>e.ref))
  }
  const block=problems.some(s=>!['同日新租优先','原库与租出方不同','当日名单优先于原租期'].includes(s))
  if(block){actual=null;basis='请核实'}
  if(problems.includes('母队冲突')){contract=null;contractBasis='请核实'}
  const known=!!actual
  const fallback=basis.startsWith('FM')
  const attached=details.filter(e=>active(e,d)&&(e.until||e.date===d)&&e.team===actual)
  const matchNos=uniq(obs.map(e=>e.number))
  const edits=uniq(attached.map(e=>e.number))
  const baseNumber=loan&&actual===loan.dest?loan.shirt:!loan&&actual&&parent(actual)===original?p.shirt:null
  const shirts=uniq([...matchNos,...edits])
  if(shirts.length>1)problems.push('号码冲突')
  const number=!block&&actual&&shirts.length<2?shirts[0]||baseNumber||null:null
  const numberBasis=number?(matchNos.length?'比赛名单':edits.length?attached.some(e=>e.number&&!e.id)?'来源记录':'修订':'FM原库'):null
  const reg=attached.findLast(e=>e.kind!=='shirt')
  let registration=reg?labels[reg.kind]:obs.length?'比赛在列':'待核'
  if(obs.some(e=>e.kind==='match')&&reg&&reg.kind!=='register'){registration='待核';problems.push('报名冲突')}
  refs.push(...attached.map(e=>e.ref))
  const track=owners.filter(e=>e.date<=d&&e.kind!=='correct').at(-1)
  // Public assignments hide event kinds. A temporary correction leaves the collection alone.
  const collection=track?.kind==='assignment'
   ?owners.findLast(e=>e.date<=d&&e.kind!=='correct'&&(e.kind!=='assignment'||!e.team||e.collectionByTeam))
   :track
  const byTeam=collection&&(['sign','transfer'].includes(collection.kind)||collection.collectionByTeam)
  return {day:d,original,originalLabel:p.originalLabel||null,contract,contractBasis,fallback,numberBasis,contractStart:current&&track===owner&&!['spell','freeTransfer'].includes(owner.kind)&&contract!=='free'?owner.date:oldContract?.date||null,
   expires:current&&owner.kind!=='correct'&&contract!=='free'?owner.until||null:oldContract?.until||null,
   actual,club:parent(actual)||null,league:teams.league(actual)||(actual===owner?.team&&owner?.league)||(actual===loan?.dest&&loan?.destLeague)||(actual===move?.team&&move?.league)||null,fixed:p.fixed||null,
   loan:loan?.record||null,number,registration:contract==='free'?'不适用':block||registration==='待核'?'请核实':registration,
   known,basis,loanListed:!!(loan?.listed&&actual===loan.dest),
   pool:!!(loan?.listed&&actual===loan.dest)||(byTeam?!teams.inside(collection.team):!!(p.pool||p.moved)),
   problems,refs:uniq(refs)}
 }
 function status(team,s){
  if(!membership.has(team))return null
  const d=s.day,today=onDay.get(d)||[]
  const absent=today.some(e=>e.kind==='absent'&&e.team===team)
  const dates=membership.get(team)
  const before=dates.some(day=>day<d),after=dates.some(day=>day>d)
  if(absent)return '已离队'
  if(s.actual===team&&s.known)return '在队'
  if(s.known&&parent(s.actual)===parent(team))return '同俱乐部·分队另算'
  if(s.problems.some(x=>/冲突|重叠|多队/.test(x)&&!x.startsWith('号码')&&!x.startsWith('报名')))return '请核实'
  const datedLoans=live.filter(l=>l.dest===team&&!p.loans.some(x=>String(x.record)===l.record))
  if(!before&&datedLoans.some(l=>d<l.start))return '未到队'
  if(datedLoans.some(l=>l.last<d)&&!dates.some(day=>day<=d&&day>datedLoans.filter(l=>l.last<d).at(-1).last))
   return after?'两段间隔':'已离队'
  const left=events.findLast(e=>e.date<=d&&(['exit','leave'].includes(e.kind)&&e.team===team||
    (e.collectionByTeam||['move','transfer','freeTransfer','release'].includes(e.kind))&&e.from===team))
  const loan=live.find(l=>l.dest===team&&l.start<=d&&l.last>=d)
  const next=events.find(e=>e.date>d&&(e.collectionByTeam||['join','sign','move','transfer','freeTransfer'].includes(e.kind))&&e.team===team)
  const returned=left&&dates.some(day=>day>=left.date&&day<=d)
  if(left&&!returned&&!loan||s.contract==='free'||s.known&&s.actual!==team){
   if(s.loan&&live.some(l=>l.record===s.loan&&l.source===team))return before&&after?'两段间隔':'外租中'
   return before&&after?'两段间隔':before||left?'已离队':after?'未到队':'当日不在队'
  }
  if(!before&&next&&d<next.date)return '未到队'
  return '请核实'
 }
 const boundaries=uniq([...events.flatMap(e=>[e.date,e.until,e.until&&shift(e.until,1)]),
  ...loans.flatMap(l=>[l.start,l.planned,l.end,l.cut,l.last,l.last&&shift(l.last,1)])]).sort()
 return {p,at,status,events,loans,membership,boundaries,issues}
}
export const gray=status=>['未到队','已离队','两段间隔','外租中','当日不在队'].includes(status)
export function roster(models,day,team,{mode='main',search='',filter='',league=''}={}){
 shift(day)
 if(!['main','season'].includes(mode))throw Error('名单类型无效')
 const result=[]
 for(const m of models){
  const {p}=m
  if(![p.name,p.en,p.uid,p.key].join(' ').toLowerCase().includes(search.trim().toLowerCase()))continue
  const state=m.at(day)
  if(league&&state.league!==league)continue
  const status=team==='pool'?state.pool?'补充库':null:team?m.status(team,state):state.known?'在队':state.contract==='free'?(state.basis==='已退役'?'已退役':'自由身'):'请核实'
  if(!status||filter==='loan'&&!state.loan||filter==='gray'&&!gray(status)||filter==='pending'&&status!=='请核实'||filter==='fm'&&!state.fallback)continue
  result.push({pid:p.key,uid:p.uid,name:p.name,en:p.en,status,gray:gray(status),state})
 }
 return result
}
