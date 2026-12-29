import {labels,shift} from '../timeline/model.mjs'
export const available=k=>['body.height','foot.left','foot.right','ability.ca','ability.pa','name.zh','name.display','nation.label','nation.secondLabel'].includes(k)
export const traits='traits.ppm',gk='position.GK'
export function traitLabels(status,values,fields){
 if(status==='empty'&&Array.isArray(values)&&values.length===0)return ['无']
 if(!['known','partial'].includes(status)||!Array.isArray(values)||!values.length)return ['待核']
 const names=[...new Set(values.filter(k=>typeof k==='string'&&k.startsWith('ppm.')&&Object.hasOwn(fields,k)).map(k=>fields[k].label))]
 if(status==='partial'||names.length!==values.length)names.push(names.length?'另有待核项':'待核')
 return names
}
export const positions='ST AML AMC AMR ML MC MR WBL DM WBR DL DC DR GK'.split(' ').map(k=>'position.'+k)

// FM stores wide DM roles as WBL/WBR. Keep display groups separate from the saved registration.
const groups={
 '门将':['GK'],
 '后卫':['DL','DC','DR','WBL','WBR','DML','DMR','SW'],
 '中场':['DM','DMC','ML','MC','MR','AMC'],
 '前锋':['AML','AMR','ST']
}
export const positionOrder=Object.keys(groups)
export function rosterPositions(doc,row,listing){
 const natural=positionOrder.filter(group=>groups[group].some(code=>doc?.['position.'+code]===20))
 if(natural.length)return natural
 const reg=doc?.['position.registered']
 if(reg?.length){
  const tags=reg.flatMap(label=>label.split(/[,，、/]/).map(tag=>tag.replace(/\s/g,'').toUpperCase()))
  const registered=positionOrder.filter(group=>tags.includes(group)||groups[group].some(code=>tags.includes(code)))
  if(registered.length)return registered
 }
 const label=listing?.[row.team]?.position||listing?.[row.s.actual]?.position||row.p.rosterPosition
 return positionOrder.includes(label)?[label]:[]
}
export const admin=t=>t==='admin'||t==='owner'
export const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
// Signed representation is independent of the game's unverified generation rules.
export const signedRating=(k,v)=>/^(technical|physical|mental|keeper|hidden|foot|position)\./.test(k)&&
 Number.isInteger(v?.raw)&&v.raw>=252&&v.raw<=255?v.raw-256:null
// Preview conventions affect display only. CA, PA, height and position have their own domains.
const intervals={'-1':'1–5','-2':'6–10','-3':'11–15','-4':'16–20'}
// The two 2026/27 ACL rosters were published on 13 September. These
// competition numbers do not imply a domestic registration or a contract date.
// https://m.dongqiudi.com/article/6338907.html
// https://news.zhibo8.com/zuqiu/2026-09-13/6aa69420f084cnative.htm
const aclShirts=new Map([['406/91100312',28],['406/98033347',77],
 ['23292170/55082867',44],['23292170/67216747',16]])
export function shirtFor(state,listing,model){
 const {actual,day,number}=state
 if(!actual||state.problems?.includes('号码冲突'))return null
 if(number)return number
 if(!model||!day?.startsWith('2026-'))return listing?.[actual]?.number||null
 const acl=aclShirts.get(actual+'/'+model.p.uid)
 if(acl)return day>='2026-09-13'?acl:null
 // A season entry may be missing for a player who left in summer. Only
 // interpolate an unambiguous number within the same team and season.
 const numbers=new Set()
 const listed=listing?.[actual]?.number
 if(listed)numbers.add(listed)
 for(const e of model.events){
  if(e.kind==='match'&&e.team===actual&&e.date?.startsWith('2026-')&&Number.isInteger(e.number)&&e.number>0&&e.number<=99)
   numbers.add(e.number)
 }
 return numbers.size===1?[...numbers][0]:null
}
// A roster row belongs to one club, including on the unlisted path where
// we may have a dated shirt observation but no linked FM contract.
// Dynamic grouping can differ from the issuing team. Keep the latter on
// every interval and never project a loan shirt onto the parent club.
export function seasonEntry(row){
 const {p,s,team}=row
 if(!p||!s.day?.startsWith('2026-')||team==='pool')return null
 const sameClub=id=>id.replace(/^-/,'')===team.replace(/^-/,'')
 if(s.actual&&!sameClub(s.actual))return null
 const entries=Object.entries(p.seasonShirts||{}).filter(([id])=>sameClub(id)).map(([id,e])=>({team:id,...e}))
 if(p.supplement&&sameClub(p.supplement.team))entries.push(p.supplement)
 const valid=entries.filter(e=>e.start<=s.day&&s.day<=e.end)
 const pool=valid.length?valid:entries
 return pool.find(e=>e.team===team)||(pool.length===1?pool[0]:null)
}
// A tentative summer cutoff is not proof of departure. Keep reference
// numbers out of the dated registration, history and contract projection.
export function displayShirt(row,listing,model){
 const current=rosterShirt(row,listing,model)
 if(current!=null)return current
 const {s,team}=row,ref=model?.shirtReference
 if(!ref||team!==ref.team||!row.actual||row.gray||row.ambiguous||s.loan||s.number||
    s.registration!=='请核实'||s.problems?.length||!(s.actual||row.defaulted))return null
 const entry=seasonEntry(row)
 if(!entry||entry.team!==team||s.day<=entry.end||entry.number!==ref.number)return null
 if(model.events.some(e=>e.date>=ref.last&&e.date<=s.day&&
    ['absent','exit','release','withdraw','injury','retired','transfer','sign','shirt','register'].includes(e.kind)))return null
 return ref.number
}
export function shirtNote(row,number,name){
 const entry=seasonEntry(row)
 if(!entry||!row.actual||row.gray||row.ambiguous)return ''
 const label=entry.team!==row.team?name(entry.team)+' · ':''
 if(!number&&row.s.day>entry.end)return label+'曾用 #'+entry.number+'（历史）'
 if(number!==entry.number)return ''
 if(!row.s.number&&row.s.day>entry.end)return '本季参考 · 报名待核'
 const phase=entry.phase==='夏入／下半季'?'夏窗补报':entry.phase==='上半季／夏出'?'上半季':''
 return entry.source.includes('参考')?label+phase+' 名单参考':label||phase?label+(phase||entry.source):''
}
export function rosterShirt(row,listing,model){
 const {s,team}=row
 if(team==='pool')return shirtFor(s,listing,model)
 if(!row.actual||row.gray||row.ambiguous||s.problems?.includes('号码冲突'))return null
 if(s.registration==='撤报')return null
 if(s.number&&s.numberBasis!=='FM原库')return s.number
 if(model&&aclShirts.has(s.actual+'/'+model.p.uid))return shirtFor({...s,number:null},listing,model)
 const entry=seasonEntry(row)
 if(entry){
  const loan=model?.loans.find(l=>!l.void&&l.record===s.loan)
  const joined=loan?.start||s.contractStart
  const start=entry.phase==='夏入／下半季'&&joined>='2026-06-18'&&joined<entry.start?joined:entry.start
  if(s.day<start||s.day>entry.end)return null
  if(model?.events.some(e=>e.kind==='match'&&e.team===entry.team&&e.date>=start&&e.date<=entry.end&&
     e.number&&e.number!==entry.number))return null
  return entry.number
 }
 if(s.number)return s.number
 if(team!==s.actual){
  const onTeam=shirtFor({...s,actual:team},listing,model)
  if(onTeam)return onTeam
 }
 return shirtFor(s,listing,model)
}
export function display(fields,k,v){
 if(v===undefined)return '待核'
 if(v===null)return '已清空'
 if(Array.isArray(v))return v.map(t=>fields[t]?.label||t).join('、')||'无'
 if(/^(technical|physical|mental|keeper|hidden|foot)\./.test(k)){
  if(v===0)return '随机'
  const code=signedRating(k,v)
  if(code!==null)return intervals[code]
 }
 if(v?.raw)return '—'
 if(v===0)return '0 未设'
 if(k==='ability.pa'&&v < -10)return String(v/10)
 return v===''?'空字符串':String(v)
}
export function tone(k,v){
 if(signedRating(k,v)!==null)return 'special'
 if(v===0)return 'unset'
 if(!Number.isInteger(v)||v<=0||v>20)return ''
 if(/aggression|ambition|eccentricity|tendency_to_punch|rushing_out/.test(k))return 'tendency'
 if(/dirtiness|injury_proneness|controversy/.test(k))return 'risk'
 return v>=16?'great':v>=11?'good':'low'
}
export function parse(f,k,text){
 const s=text.trim()
 if(f.domain==='zh'||k==='name.zh'){
  if(s.length>90)throw Error('中文名最多 90 字')
  return s
 }
 if(!s)throw Error('请填写数值或选择清空')
 if(['labels','uids'].includes(f.domain)){
  const a=s.split(/[,，、]/).map(x=>x.trim())
  if(new Set(a).size!==a.length||a.some(x=>!x||x.length>90))throw Error('请检查空项或重复项')
  if(f.domain==='uids'&&a.some(x=>!/^\d+$/.test(x)||x[0]==='0'||BigInt(x)>18446744073709551615n))throw Error('请输入有效 UID')
  return a
 }
 if(f.domain==='date'){
  if(shift(s)>='2026-01-01')throw Error('生日需早于年龄基准日')
  return s
 }
 if(f.domain==='text')return s
 if(!/^-?\d+$/.test(s))throw Error('请输入整数，负潜请用原码，如 -65')
 const n=Number(s)
 if(k==='ability.pa'&&f.codes.includes(n))return n
 const max={ca:200,pa:200,height:210,shirt:99,rating:20}[f.domain]
 const min=positions.includes(k)||f.domain==='shirt'||k==='body.height'?1:0
 if(!max||n<min||n>max)throw Error('请填 '+min+'–'+max+(f.codes?' 或有效负潜原码':''))
 if(k===gk&&n!==20)throw Error('切换门将请填 20，改踢外场请选对应位置')
 return n
}
export function draft(card,fields,tier){
 const current=card.current,base=card.original??card.baseline??{}
 const editable=k=>(!card.unlisted||['ability.ca','ability.pa'].includes(k))&&!!fields[k]&&available(k)&&(admin(tier)||tier==='member'&&!fields[k].admin)
 const data={...current},restore=new Set(),moves=[]
 const feet=['foot.left','foot.right']
 const changed=()=>Object.keys(fields).filter(k=>editable(k)&&!equal(current[k],data[k]))
 function reset(k){
  if(feet.includes(k)&&!feet.some(key=>key in base||key in data))throw Error('没有可恢复的原值')
  const keys=positions.includes(k)?positions:feet.includes(k)?feet:[k]
  if(positions.includes(k))moves.length=0
  for(const key of keys){
   if(!editable(key))throw Error('没有可恢复的原始集合')
   restore.add(key)
   if(key in base)data[key]=base[key]
   else delete data[key]
  }
 }
 function set(k,v){
  if(!editable(k))throw Error('该字段只读')
  if(positions.includes(k)){
   moves.push({key:k,value:v})
   if(k===gk)for(const other of positions)data[other]=1
   else{
    if(positions.every(key=>data[key]===0)&&v<20)data[k==='position.DC'?'position.ST':'position.DC']=20
    data[gk]=1
   }
  }else restore.delete(k)
  if(feet.includes(k)&&data[k]===20&&v!==20){
   const other=feet.find(key=>key!==k)
   restore.delete(other)
   data[other]=20
  }
  data[k]=v
 }
 function request(epoch){
  const keys=changed(),edits=[]
  if(!keys.length)throw Error('尚无修改')
  const ca=data['ability.ca'],pa=data['ability.pa']
  if(card.unlisted&&(!ca||!pa))throw Error('首次定档必须同时填写 CA 和 PA，不能为 0')
  if(keys.some(k=>k.startsWith('ability.'))){
   if(pa&&ca>(pa<-10?-2*pa:pa<0?-20*pa:pa))throw Error('CA 超出潜力上限，请同时调整 CA 或 PA')
   for(const k of ['ability.ca','ability.pa'])if(data[k]===0&&base[k]!=null&&base[k]!==0)throw Error('原值非 0，不能改为未设')
  }
  const pos=keys.some(k=>positions.includes(k))
  if(pos)edits.push(...moves)
  for(const k of keys){
   if(positions.includes(k)||restore.has(k))continue
   const v=data[k]
   edits.push(v===null?{key:k,clear:true}:{key:k,value:v})
  }
  const restoringFeet=feet.every(k=>restore.has(k))&&feet.some(k=>keys.includes(k))
  const back=[...restore].filter(k=>positions.includes(k)?pos:feet.includes(k)&&restoringFeet||keys.includes(k))
  return {pid:card.pid,rev:card.rev,epoch,edits,...(back.length?{restore:back}:{})}
 }
 return {current,base,data,changed,editable,request,set,reset}
}
export function departure(row,m){
 const {team,status,s}=row
 if(!row.gray)return ''
 const dates=[]
 for(const l of m.loans.filter(l=>!l.void)){
  if(l.source===team&&l.record===s.loan)return '外租起 '+l.start
  if(l.dest!==team)continue
  if(l.start>s.day)dates.push('到队 '+l.start)
  if(l.last&&l.last<s.day)dates.push('租期末日 '+l.last)
 }
 for(const e of m.events){
  if(!e.date)continue
  if(e.team===team&&e.date>s.day&&['join','sign','transfer','freeTransfer'].includes(e.kind))dates.push('到队 '+e.date)
  if(e.date<=s.day&&(['exit','leave'].includes(e.kind)&&e.team===team||
    ['transfer','release','freeTransfer'].includes(e.kind)&&e.from===team))dates.push('离队 '+e.date)
 }
 return [...new Set(dates)].join(' · ')||(status==='未到队'?'到队日待核':'离队日待核')
}
export function career(m,name){
 const moves=m.events.filter(e=>e.date&&!['season','hint','absent','competition','match','loan'].includes(e.kind))
 const rows=m.loans.filter(l=>!l.void).map(l=>[l.start,'外租 '+name(l.source)+' → '+name(l.dest)+' 至 '+(l.last||'待核')])
 for(const e of moves)rows.push([e.date,[labels[e.kind],e.from&&name(e.from)+' →',e.team&&name(e.team),e.number&&'#'+e.number,e.until&&'至 '+e.until].filter(Boolean).join(' ')])
 return rows.sort((a,b)=>a[0].localeCompare(b[0]))
}

function difference(a,b){
 const rest=[...b],result=[]
 for(const item of a){
  const i=rest.findIndex(x=>equal(x,item))
  if(i<0)result.push(item)
  else rest.splice(i,1)
 }
 return result
}
export function transferDiff(f,name){
 const old=Array.isArray(f.old)?f.old:[],next=Array.isArray(f.new)?f.new:[]
 const rows=[]
 for(const [verb,events] of [['移除',difference(old,next)],['新增',difference(next,old)]]){
  for(const e of events){
   if(!['transfer','correct','sign','loan','recall','release','free','register','injury','withdraw','void','shirt'].includes(e.kind))continue
   const route=[e.from&&name(e.from),e.team&&name(e.team)].filter(Boolean).join(' → ')
   const text=[route,e.date,e.until&&'至 '+e.until,e.number&&'#'+e.number].filter(Boolean).join(' · ')
   rows.push({label:verb+labels[e.kind],text})
  }
 }
 return rows
}
export function revision(r){
 if(r.kind==='legacy')return ['旧站定档','']
 const when=Number.isFinite(new Date(r.at).valueOf())?new Date(r.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'时间待核'
 if(r.undoOf)return ['撤销第 '+r.undoOf+' 号记录',when]
 return [r.kind==='create'?'建档':r.fields['timeline.2026']?'变更效力或报名记录':'修改球员资料',when]
}
