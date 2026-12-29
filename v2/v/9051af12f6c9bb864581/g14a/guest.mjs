import {atSite} from './landing.mjs'
import {applyEntry} from '../g10/entry-mode.mjs'
import {together} from './sync.mjs'
export function visitor(config){
 let entry
 async function post(path,body){
  if(!atSite(config,false))throw Error('公开浏览未启用')
  const r=await fetch(config.url+path,{method:'POST',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},
   body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(String(body.since_id)==='-1'?60000:20000)})
  if(!r.ok)throw Error('同步未完成，请重新连接')
  return r.json()
 }
 return {async rpc(op,{after,epoch=null,linkVersion,periodic}={}){
  if(op!=='sync')throw Error('游客只读')
  const stamp=[epoch,after,linkVersion,entry?.version].join('/')
  const page=await together(periodic?'guest/'+config.scope+'/'+stamp:null,async()=>{
   if(after!=='-1'&&entry&&linkVersion!=null){
    const v=await post('/rest/v1/rpc/fm27_v2_version',{})
    if(typeof v!=='string'||!/^\d+\/\d+\/\d+\/\d+$/.test(v))throw Error('公开版本无效')
    if(v===stamp)return {head:after,epoch,entry,changes:[],unchanged:true}
   }
   return post('/functions/v1/fm27-v2/fm27/v2/business/guest',{since_id:after,seed_version:epoch})
  })
  if(!page.reload){
   applyEntry(page.entry,'guest')
   entry=page.entry
   page.profile={tier:'guest'}
  }
  return page
 }}
}
