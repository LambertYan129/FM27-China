// Share only an overlapping foreground read. No cache, credentials, persisted data or replay.
export async function together(scope,read){
 if(!scope||!globalThis.navigator?.locks||!globalThis.BroadcastChannel)return read()
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope))
 const channel='fm27.china.v2:sync:'+Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
 let ch
 try{ch=new BroadcastChannel(channel)}catch{return read()}
 let received
 ch.onmessage=event=>{received=event.data}
 try{
  return await navigator.locks.request(channel,{signal:AbortSignal.timeout(21000)},async()=>{
   // Allow an already queued delivery to run after the other tab releases its lock.
   await new Promise(resolve=>setTimeout(resolve,24))
   if(received)return received
   const result=await read()
   if(result&&!result.reload)ch.postMessage(result)
   return result
  })
 }finally{ch.close()}
}
export function foreground(poll){
 let timer
 function schedule(){
  clearTimeout(timer)
  if(!document.hidden)timer=setTimeout(()=>{schedule();poll(true)},12000-Date.now()%12000)
 }
 schedule()
 addEventListener('online',()=>poll(false))
 document.addEventListener('visibilitychange',()=>{schedule();if(!document.hidden)poll(false)})
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
}
