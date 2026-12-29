import {safeMember} from './landing.mjs'
import {commits} from './mutations.mjs'
import {together} from './sync.mjs'
// Keys and destinations are build inputs. No authority is taken from the URL or storage.
import {applyEntry} from '../g10/entry-mode.mjs'
const tiers = ['observer','member','admin','owner']
const reads = new Set(['sync','records','directory','ledger','auditPage','snapshot','export','members','photo'])
const denied = () => Error('当前账号无此权限')
const expired = () => Object.assign(Error('登录已失效或权限已变更，请重新登录'),{expired:true})
const path = '/fm27/v2/business/'
const auth = '/fm27/v2/auth/'
const keyFor = config => config.scope+'.tab.v1'
const ttl = 7*86400000
export function client(config, onExpire, timeout=20000){
  const key=keyFor(config)
  let token, windowInfo, generation=0, renewing
  const storage=()=>sessionStorage
  const valid=()=>windowInfo && Math.min(windowInfo.deadline,windowInfo.last+ttl)>Date.now()
  function clear(){
    generation++
    const sid=windowInfo?.sid
    token=windowInfo=renewing=null
    let stored
    try{stored=JSON.parse(storage().getItem(key))}catch{}
    if(!stored?.sid||stored.sid===sid)storage().removeItem(key)
  }
  function invalidate(){
    clear()
    onExpire()
    throw expired()
  }
  async function post(route,body,bearer){
    if(!await safeMember(config))throw Error('未配置可信登录来源')
    const headers={'Content-Type':'application/json',apikey:config.publishableKey}
    if(bearer)headers['x-fm27-session']=bearer
    let response,data
    try{
      response=await fetch(config.url+'/functions/v1/fm27-v2'+route,{method:'POST',headers,body:JSON.stringify(body),
        signal:AbortSignal.timeout(body.op==='sync'&&body.args?.after==='-1'?Math.max(timeout,60000):timeout),cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'})
      if(response.status===204)return {}
      data=await response.json()
    }catch{
      throw Object.assign(Error('连接中断或超时。写入结果未知，请同步核对后再操作。'),{network:true})
    }
    if(response.status===429)throw Error('请求过于频繁，请稍后再试')
    if(!response.ok || data?.error && !data.reload){
      const reason=String(data?.message||data?.error||'')
      if(data?.code==='V2_PENDING')throw Error('新版账号待审核，请稍后再登录。')
      if(route.startsWith(auth)){
        if(route.endsWith('refresh_token') && [400,401,403].includes(response.status))throw expired()
        throw Error('认证失败，请核对邮箱、验证状态和密码')
      }
      if(response.status===401||/session (expired|required)|account disabled/.test(reason))throw expired()
      if(data?.code==='FM27_INPUT')throw Object.assign(Error(reason.slice(0,240)),{entry:data.entry,committed:reason==='该操作已提交，请同步核对'})
      if(data?.conflicts||/冲突|conflict/.test(reason))throw Error('版本冲突，请对照最新数据')
      if(response.status===403||reason==='denied')throw Object.assign(denied(),{denied:true})
      if(/未开放|升级客户端/.test(reason)||data?.code==='PGRST202')throw Error('当前服务未开放该接口，请核对版本')
      throw Error('请求未通过，请检查输入、权限与数据版本')
    }
    if(!data)throw Error('服务响应不完整')
    if(data.packed===1&&body.op==='sync'){
      for(const row of data.changes){
        for(const k of ['baseline','original']){
          const d=row[k]
          if(!Array.isArray(d))continue
          const m={...row.current,...d[0]}
          for(const name of d[1])delete m[name]
          row[k]=m
        }
      }
      delete data.packed
    }
    return data
  }
  function accept(data){
    if(!data.access_token||!data.refresh_token||!Number.isFinite(data.expires_in))throw expired()
    token={access:data.access_token,refresh:data.refresh_token,expires:Date.now()+1000*data.expires_in}
  }
  function persist(){
    storage().setItem(key,JSON.stringify({refresh:token.refresh,sid:windowInfo.sid}))
  }
  async function refresh(){
    if(!token)throw expired()
    if(token.expires>Date.now()+60000)return
    if(!renewing){
      const version=generation
      const rotate=async()=>{
        if(version!==generation)throw expired()
        const cached=JSON.parse(storage().getItem(key)||'null')
        if(!cached||cached.sid!==windowInfo.sid)throw expired()
        const result=await post(auth+'token?grant_type=refresh_token',{refresh_token:cached.refresh})
        if(version!==generation)throw expired()
        accept(result)
        persist()
      }
      renewing=(navigator.locks?navigator.locks.request(key,rotate):rotate()).finally(()=>{if(version===generation)renewing=null})
    }
    await renewing
  }
  const profileListeners=new Set()
  function check(profile){
    const old=windowInfo?.profile
    if(!profile?.account||profile.version==null||!tiers.includes(profile.tier)||
      old&&['tier','account'].some(k=>profile[k]!==old[k]))throw expired()
    if(old&&profile.version!==old.version){
      // Only the adjacent self-profile change can survive a version bump.
      // Role changes also revoke the session in the database.
      if(profile.version!==old.version+1||!Object.hasOwn(profile,'proposal')||
        profile.nick===old.nick&&profile.proposal===old.proposal)throw expired()
      windowInfo.profile=profile
      for(const update of profileListeners)update(profile,old)
    }
  }
  function bind(result){
    check(result.profile)
    if(!result.sid||windowInfo && windowInfo.sid!==result.sid)throw expired()
    windowInfo=result
    if(!valid())throw expired()
  }
  async function raw(op,args={}){
    if(op==='sync'&&args.after==='-1')args={...args,compactV1:true}
    const requestId=commits(op,args)?crypto.randomUUID():undefined
    const body=op==='avatar'?{photo_in:args.photo_in??null,requestId}:{op,args,requestId}
    const access=token?.access
    try{return await post(path+(op==='avatar'?'avatar':'call'),body,access)}
    catch(e){
      if(requestId&&e.network){
        const receipt=await post(path+'receipt',{requestId},access).catch(()=>null)
        if(receipt?.committed)throw Object.assign(Error('该操作已提交，请同步核对'),{committed:true})
      }
      throw e
    }
  }
  async function login({email,password}){
    if(sessionStorage.getItem(key))throw Error('已有会话，请刷新后先退出原账号。')
    clear()
    accept(await post(auth+'token?grant_type=password',{email,password}))
    try{
      bind(await raw('start',{remember:false}))
      persist()
    }catch(e){
      await logout()
      throw e
    }
  }
  async function restore(){
    // An existing tab-only login must not change identity on reload.
    const stored=storage().getItem(key)
    if(!stored)return false
    try{
      const {refresh:rt,sid}=JSON.parse(stored)||{}
      windowInfo={sid}
      if(!rt||!sid)throw expired()
      token={refresh:rt,expires:0}
      await refresh()
      bind(await raw('resume'))
      return true
    }catch(e){
      if(e.expired||e.denied||e instanceof SyntaxError)clear()
      else token=windowInfo=null
      throw e
    }
  }
  async function logout(){
    const old=token?.access
    clear()
    if(!old)return true
    let ok=true
    try{await post(path+'call',{op:'end',args:{}},old)}catch{ok=false}
    try{await post(auth+'logout?scope=local',{},old)}catch{ok=false}
    return ok
  }
  // Mutations are never replayed after an ambiguous network failure.
  async function rpc(op,args={}){
    const version=generation
    const tier=windowInfo?.profile?.tier||'guest'
    const level=tiers.indexOf(tier)
    if(op!=='sync'){
      if(level<0)throw denied()
      if(['avatar','records','touch','resume','myName'].includes(op)){
        if((op==='avatar'&&args.photo_in!=null||op==='myName')&&level<1)throw denied()
      }else if(op==='write'){
        if(level<1)throw denied()
      }else if(level<2||!['reverse','freeze','snapshot','export','directory','reviewMember','auditPage','ledger',
        'setEntry','exchange','newPlayer','preview','commit','publish','members','photo','disable'].includes(op)||
        ['publish','setEntry'].includes(op)&&tier!=='owner')throw denied()
    }
    for(let attempt=0;;attempt++){
      try{
        let result
        if(version!==generation)throw expired()
        if(level<0)throw denied()
        else{
          if(!valid())throw expired()
          const {periodic,...params}=args
          const scope=periodic&&['sync','resume'].includes(op)?JSON.stringify([config.scope,windowInfo.sid,tier,windowInfo.profile.version,op,params]):null
          result=await together(scope,async()=>{
            await refresh()
            if(version!==generation)throw expired()
            return raw(op,params)
          })
        }
        if(version!==generation)throw expired()
        if(op==='myName'&&result.ok)await rpc('resume')
        if(op==='resume'||op==='touch')bind(result)
        if(op==='sync'&&!result.reload){
          if(level>=0)check(result.profile)
          else result.profile={tier:'guest'}
        }
        if(['sync','touch','resume','setEntry'].includes(op)&&!result.reload)applyEntry(result.entry,tier)
        if(result.reload&&op!=='sync')throw Error('种子已更新，请重新同步')
        return result
      }catch(e){
        if(version!==generation)throw expired()
        if(e.entry)applyEntry(e.entry,tier)
        if(level>=0&&(e.expired||e.denied&&['sync','resume','touch'].includes(op)))invalidate()
        if(!e.network||attempt||!reads.has(op)||navigator.onLine===false)throw e
      }
    }
  }
  function observe(){
    setInterval(()=>{if(windowInfo?.profile&&!valid()){clear();onExpire()}},1000)
  }
  return {rpc,login,restore,logout,observe,onProfile(fn){profileListeners.add(fn);return ()=>profileListeners.delete(fn)},profile:()=>windowInfo?.profile}
}
