export const taipei=n=>/台[湾灣北]|臺[灣湾北]|^(tpe|tw|twn|taiwan|chinese taipei)(\b|$)/i.test(String(n).trim())
export const region=n=>taipei(n)?'中华台北':/香港|^(HKG|Hong Kong)$/i.test(n)?'中国香港':/澳[门門]|^(MAC|Macao|Macau)$/i.test(n)?'中国澳门':n
export function flag(flags,n){
 const key=region(n),src=flags?.[key]
 if(!src)return document.createTextNode(key||'-')
 const img=document.createElement('img')
 img.src=src;img.alt=img.title=key;img.className='flag'
 img.onerror=()=>img.replaceWith(key)
 return img
}
export const code=v=>v<-10?v/10:v
export const range=v=>[Math.max(0,-20*code(v)-30),-20*code(v)]
export const mid=v=>v<0?range(v).reduce((a,b)=>a+b)/2:v
export const limits={age:'年龄',height:'身高 cm',ca:'CA',pa:'PA'}
export function invalid(o){
 for(const [key,label] of Object.entries(limits)){
  const lo=o[key+'Min'],hi=o[key+'Max']
  if([lo,hi].some(v=>v!==''&&v!=null&&(!Number.isInteger(+v)||+v<0)))return label+' 请填非负整数'
  if(lo&&hi&&+lo>+hi)return label+' 最低值不能大于最高值'
 }
}
// Follow the original site's categories. A missing nationality is not evidence of foreign status.
export function nationality(primary,second,id){
 const china=n=>/^(中国|中国大陆|中华人民共和国|CHN|China)$/i.test(n)
 if([111,124,138].includes(+id)||/香港|澳[门門]|^(HKG|MAC|Hong Kong|Macao|Macau)$/i.test(primary)||taipei(primary))return 'hmt'
 if(+id===110||china(primary)||china(second))return 'cn'
 return primary&&!['-','未知','待核','未设'].includes(primary)?'foreign':''
}
// Old browser history stored loan and unlisted twice. Keep those choices on reload.
export function normalizeFilters(state){
 const o=state.options??={}
 if(o.loan||state.filter==='loan')o.contract='loan'
 delete o.loan
 if(state.filter==='unlisted')o.origin='unlisted'
 if(['loan','unlisted'].includes(state.filter))state.filter=''
 if(!['loan','current'].includes(o.contract)||o.contract==='current'&&state.filter==='gray')delete o.contract
 return o
}
export function contractMatches(a,choice){
 if(choice==='loan')return !!a.loan
 if(choice==='current')return !!a.r.actual&&!a.r.gray&&!a.r.ambiguous
 return true
}
export function accepts(a,o){
 if(o.modified&&a.modified!==(o.modified==='yes')||o.origin&&o.origin!==a.origin&&!(o.origin==='fm'&&a.r?.p?.fmReference))return false
 if(o.country&&a.category!==o.country&&!(o.country==='foreign'&&a.category==='hmt'))return false
 if(!contractMatches(a,o.contract))return false
 if(o.position&&!(o.position==='?'?!a.positions.length:a.positions.includes(o.position)))return false
 if(a.mask&&(o.potential||o.paMin||o.paMax||o.caMin||o.caMax))return false
 if(o.potential&&o.potential!==(a.pa>0?'fixed':a.pa<0?'range':'unknown'))return false
 for(const k of Object.keys(limits)){
  const v=a[k],lo=o[k+'Min'],hi=o[k+'Max']
  if((lo||hi)&&(v==null||lo&&(v<0?range(v)[1]:v)<+lo||hi&&(v<0?range(v)[0]:v)>+hi))return false
 }
 return true
}
export function importItems(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>200)throw Error('每批 1–200 人')
 return rows.map(({pid,rev,edits,...rest})=>{
  if(Object.keys(rest).length||!Array.isArray(edits)||!edits.length||edits.length>2||
   new Set(edits.map(e=>e.key)).size!==edits.length||
   edits.some(e=>!['ability.ca','ability.pa'].includes(e.key)||!Number.isInteger(e.value)||Object.keys(e).length!==2))
   throw Error('批量导入仅限 CA、PA')
  return {pid,rev,edits}
 })
}