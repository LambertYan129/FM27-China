// These are UI guards. All authority remains in Edge and the database.
export function atSite(config,member){
 const path=config.publicPath+(member?'member/':'')
 return !!config.url&&window===top&&isSecureContext&&location.origin===(member?config.origin:config.pages)&&
   location.pathname===path&&!location.username&&!location.password&&
   (!member||!!navigator.serviceWorker&&!navigator.serviceWorker.controller)
}
export async function safeMember(config){
 if(!atSite(config,true))return false
 try{return !(await navigator.serviceWorker.getRegistration(location.href))&&atSite(config,true)}
 catch{return false}
}
export function mailLanding(location,history){
 const suffix=location.href.slice((location.origin+location.pathname).length)
 if(!suffix)return ''
 history.replaceState(null,'',location.pathname)
 if(!/^\?fm27=signup(?:&code=[A-Za-z0-9_~-]{1,512})?$/.test(suffix))
  return '验证链接无效或已过期，请核对后重新登录。'
 return '已返回登录页。请手工登录，邮箱验证与审核以服务端结果为准。'
}
