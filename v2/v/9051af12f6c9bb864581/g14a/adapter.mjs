import {localFlags} from './flags.mjs'
import {importItems} from '../g09/common.mjs'
import {available} from '../detail/model.mjs'
import {fields} from './schema.mjs'

// A roster edit must never be used to undo an import, identity link or reversal.
export function canReverse(r){
  const keys=Object.keys(r.fields||{})
  const ref=r.source?.ref
  return r.latest&&['write','save','batch','legacy'].includes(r.kind)&&
    !(r.kind==='legacy'&&Number(r.at)===0)&&ref!=='B05-2/G06'&&!ref?.startsWith('B05-2 ')&&
    keys.length>0&&!keys.some(k=>k==='traits.ppm'||/^(identity|registration)\./.test(k))&&
    (keys.includes('timeline.2026')||keys.every(k=>fields[k]&&available(k)))
}

export function adapter(client){
  return async function rpc(op,args={}){
    const {epoch,pid,id,rev,edits,restore,context}=args
    if(op==='player')return client.rpc('write',{epoch,items:[{pid,rev,edits,restore,context}]})
    if(op==='importRatings')return client.rpc('write',{epoch,items:importItems(args.items)})
    if(op==='revert'||op==='reverseEntry')return client.rpc('reverse',{epoch,ids:[id],...(op==='reverseEntry'?{pid}:{})})
    if(op==='history'){
      const page=await client.rpc('records',{pid,before:args.before??undefined,head:args.head??undefined})
      const next=page.rows.length===60?page.rows.at(-1).id:null
      const rows=page.rows.filter(r=>r.source?.ref!=='B05-2/G06').map(r=>({
        ...r,at:/^\d+$/.test(r.at)?Number(r.at):Date.parse(r.at),undoable:r.kind==='write'&&canReverse(r)
      }))
      return {rows,next,head:page.head}
    }
    return client.rpc(op,args)
  }
}

function catalog(page){
  // A G03-only server supplies clubs, but no verified standings or evidence supplements.
  const extra=page.roster||{}
  const teams=new Map()
  for(const row of [...page.base.clubs,...(page.fixed?.clubs||[])]){
    const id=String(row.id)
    if(!teams.has(id))teams.set(id,{...row,id,zone:row.zone||''})
  }
  const clubs=[...teams.values()]
  if(!clubs.length)throw Error('未取得球队目录')
  const ranking=extra.ranking?.length?extra.ranking:clubs.filter(t=>t.league)
  if(!ranking.length)throw Error('请核对联赛目录')
  return {clubs,ranking:ranking.map(t=>({...t,id:String(t.id),zone:t.zone||''})),
    external:{...page.season?.external,...extra.clubNames},detail:fields,g09:true,
    people:extra.people||[],identity:extra.identity||{},review:extra.review||[],
    flags:localFlags,icons:{clubs:{},leagues:{},...extra.icons},
    kits:extra.kits,listing:extra.listing,legacySecond:extra.legacySecond,
    season:extra.season,references:extra.references,standings:!!extra.ranking?.length&&ranking.every(t=>
      ['w','d','l','gf','ga','rounds','deduction'].every(k=>Number.isInteger(t[k]))&&
      t.cut&&Object.hasOwn(t,'points')&&Object.hasOwn(t,'rank'))}
}

export function roster(rpc){
  const cards=new Map()
  let data,head,epoch,tier,account,linkVersion,revoked=false,queue=Promise.resolve()
  // SQL sends bigint cursors as decimal text. Never compare rounded JSON numbers.
  const cursor=v=>typeof v==='string'&&/^\d+$/.test(v)
  const invalid=()=>Error('名单版本异常，请刷新')
  function revoke(error){
    revoked=true
    cards.clear()
    data=head=epoch=tier=account=linkVersion=undefined
    throw error
  }
  async function read(after,version=null,periodic=false){
    if(revoked)throw Error('权限已变更，请重新登录')
    let page
    try{page=await rpc('sync',{after,epoch:version,linkVersion,periodic})}
    catch(e){
      if(e?.expired||e?.denied)revoke(e)
      throw e
    }
    if(tier&&page.profile&&(page.profile.tier!==tier||page.profile.account!==account))
      revoke(Error('权限已变更，请重新登录'))
    return page
  }
  async function load(periodic){
    let page=await read(head??'-1',epoch,periodic)
    const retry=page.reload||(epoch!=null&&page.epoch!==epoch)
    const announced=retry&&!page.reload?page.epoch:null
    if(retry)page=await read('-1')
    const full=!!page.base
    // Check the final response against the last committed state before replacing anything.
    if(page.reload||(!full&&(retry||!data||page.epoch!==epoch))||
       !cursor(page.head)||!cursor(page.epoch)||page.epoch.startsWith('0')||
       !Array.isArray(page.changes)||!page.profile?.tier||
       (page.links&&!cursor(page.links.version)))throw invalid()
    if(announced!=null&&(!cursor(announced)||BigInt(page.epoch)<BigInt(announced)))throw invalid()
    if(epoch!=null&&BigInt(page.epoch)<BigInt(epoch))throw invalid()
    if(page.epoch===epoch){
      if(BigInt(page.head)<BigInt(head))throw invalid()
      if(linkVersion!=null&&full&&!page.links)throw invalid()
      if(linkVersion!=null&&page.links&&BigInt(page.links.version)<BigInt(linkVersion))throw invalid()
    }
    const fresh=full?catalog(page):data
    const ids=new Set()
    for(const c of page.changes){
      if(!c.pid||!c.current||ids.has(c.pid))throw Error('档案不完整或重复，停止同步')
      ids.add(c.pid)
      if(page.profile.tier==='guest'&&(['rev','source','original','actor','baseline','net','link','photo'].some(k=>k in c)||
         Object.keys(c.current).some(k=>/^(hidden|identity|registration|contract)\./.test(k))))throw Error('游客响应超出约定范围')
      if(c.origin==='unlisted')c.unlisted=true
      c.category??=c.unlisted?'unlisted':c.origin==='new'?'new':'fm'
      c.modified??=Object.keys(c.net||{}).length>0
    }
    if(full)cards.clear()
    data=fresh
    tier=page.profile.tier
    account=page.profile.account
    if(full)linkVersion=undefined
    epoch=page.epoch
    head=page.head
    for(const c of page.changes)cards.set(c.pid,c)
    if(page.order)data.order=new Map(page.order.map((pid,i)=>[pid,i]))
    const linksChanged=page.links&&page.links.version!==linkVersion
    if(page.links)linkVersion=page.links.version
    for(const link of page.links?.rows||[]){
      const card=cards.get(link.pid)
      if(card)Object.assign(card,{link,matched:link.matched})
    }
    return {data,head,epoch,tier,linkVersion,changed:full||!!page.changes.length||!!linksChanged}
  }
  return {cards,sync(periodic=false){queue=queue.catch(()=>{}).then(()=>load(periodic));return queue}}
}
