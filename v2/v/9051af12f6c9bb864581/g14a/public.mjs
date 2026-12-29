import {atSite} from './landing.mjs'
import {config} from './config.mjs'
import {visitor} from './guest.mjs'
import {start} from './main.mjs'
import {foreground} from './sync.mjs'
const el=id=>document.getElementById(id)
if(location.search||location.hash)history.replaceState(null,'',location.pathname)
if(atSite(config,false)){
 const status=sessionStorage.getItem(config.scope+'.status')
 sessionStorage.removeItem(config.scope+'.status')
 const api=visitor(config)
 try{
  const app=await start(api)
  let busy=false
  foreground(async periodic=>{
   if(busy||document.hidden)return
   busy=true
   try{
    if(document.querySelector('dialog[open]')){
     const {head,epoch,linkVersion}=app.current()
     await api.rpc('sync',{after:head,epoch,linkVersion,periodic})
    }else await app.poll(periodic)
    el('connection').textContent=''
   }catch(e){el('connection').textContent=e.message}finally{busy=false}
  })
  if(config.origin){
   const login=document.createElement('a')
   login.href='./member/'
   login.rel='noreferrer noopener'
   login.textContent='进入成员工作台'
   el('role').after(login)
   if(status)el('connection').textContent=status
  }
 }catch{el('connection').textContent='暂时无法加载公开名单，请刷新重试。'}
}else el('connection').textContent='公开浏览尚未配置。'
