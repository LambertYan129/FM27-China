import {labels} from '../timeline/model.mjs'
export function el(tag,cls='',...nodes){
 const e=document.createElement(tag)
 if(cls)e.className=cls
 e.append(...nodes.filter(x=>x!=null))
 return e
}
export function btn(text,fn,cls=''){
 const b=el('button',cls,text)
 b.type='button'
 b.onclick=fn
 return b
}
export function popup(title){
 const box=el('dialog','sheet'),error=el('div','warning'),body=el('div','content'),bar=el('div','row')
 error.setAttribute('role','alert')
 box.setAttribute('aria-label',title)
 box.append(el('div','row',el('h2','',title),btn('关闭',()=>box.close())),body,error,bar)
 document.body.append(box)
 box.onclose=()=>box.remove()
 const action=(text,fn,style='primary')=>{
  const b=btn(text,async()=>{
   error.textContent=''
   b.disabled=true
   try{await fn()}catch(e){error.textContent=e.message}finally{b.disabled=false}
  },style)
  bar.append(b)
  return b
 }
 return {box,error,body,bar,action}
}
function management(ctx,title,config,done){
 const {box,error,body,bar,action}=popup(title)
 const form=el('div','inputs'),result=el('div','impact')
 const fields={}
 const add=(label,k,type='text',initial='',opts=null)=>{
  const input=opts?el('select'):el('input')
  if(opts)for(const [v,n] of opts)input.add(new Option(n,v))
  else input.type=type
  input.value=initial||''
  input.name=k
  fields[k]=input
  const field=el('label','',label,input)
  form.append(field)
  return field
 }
 const preview=action('预览影响',async()=>{
  const params=Object.fromEntries(Object.entries(fields).filter(([,e])=>!e.parentElement.hidden&&e.value.trim()).map(([k,e])=>[k,e.value.trim()]))
  const {send,describe}=config.request(params)
  const rev=generation,r=await send()
  if(rev!==generation)return
  clear()
  result.append(...describe(r))
  const commit=action('确认提交',async()=>{
   if(!box.open||generation!==rev+1)throw Error('内容已变，请重新预览')
   const saved=await send(r.token)
   box.close()
   await done({...params,pid:saved?.pid})
  })
  commit.classList.add('entry-write')
 })
 preview.classList.add('entry-write')
 let generation=0
 function clear(){generation++;result.replaceChildren();bar.replaceChildren(preview);error.textContent=''}
 const teams=ctx.clubs.map(t=>[t.id,t.name])
 config.form(add,fields,teams)
 form.addEventListener('input',clear)
 body.append(form,result)
 box.showModal()
}
export function create(ctx,team){
 management(ctx,'新建 · 无原库 UID',{
  form(add,fields,teams){
   add('中文名','name');add('生日','dob','date');add('主国籍','nation')
   add('球队','team','',team.id,teams)
   add('到队日','date','date',ctx.day);add('发布日期','published','date')
   add('来源编号','ref');add('查无原库的复核依据','reason')
  },
  request(p){
   const phase=p.date<'2026-06-18'?'first':p.date>'2026-07-22'?'second':'summer'
   const row={...p,action:'new',verified:true,phase}
   return {send:token=>ctx.rpc('newPlayer',{row,token}),
    describe:()=>[el('b','',p.name+' · '+ctx.name(p.team)+' · '+p.date+' · 提交前请核实')]}
  }
 },params=>ctx.created(params))
}
export function transfer(ctx,done){
 const {s}=ctx.row
 management(ctx,'转会与登记',{
  form(add,fields,teams){
   const kinds=['transfer','correct','sign','loan','recall','release','free','register','injury','withdraw','void']
   add('变更类型','kind','','transfer',kinds.map(k=>[k,labels[k]]))
   add('生效日','date','date',s.day)
   const until=add('有效末日（含）','until','date')
   const choices=[['','请选择'],...teams,['external','外部球队']]
   const from=add('合同母队','from','',s.contract,choices)
   const dest=add('目标球队','team','',s.actual,choices)
   const outside=add('外部目标队名','external')
   const source=add('外部母队名','outside')
   const loan=add('租借记录号','target','text',s.loan)
   add('来源编号','ref');add('备注','note')
   function update(){
    const k=fields.kind.value
    until.hidden=['release','recall','void'].includes(k)
    from.hidden=!['transfer','release','loan'].includes(k)
    dest.hidden=['release','free','recall','void'].includes(k)
    outside.hidden=dest.hidden||fields.team.value!=='external'
    source.hidden=from.hidden||fields.from.value!=='external'
    loan.hidden=!['recall','void'].includes(k)
   }
   fields.kind.onchange=fields.from.onchange=fields.team.onchange=update
   update()
  },
  request({ref,external,outside,...event}){
   if(event.team==='external')event.team=external?'ext:'+external:''
   if(event.from==='external')event.from=outside?'ext:'+outside:''
   const request={pid:ctx.card.pid,rev:ctx.card.rev,epoch:ctx.epoch,event,ref}
   return {send:token=>ctx.rpc(token?'commit':'preview',{request,token}),describe:r=>
    [el('b','',labels[event.kind]+' · '+(event.number||'')+' '+(event.until?'至 '+event.until:'')),
     ...r.impact.map(({day,before,after})=>el('div','',day+'　'+ctx.name(before.actual)+' → '+ctx.name(after.actual)+' · 合同 '+ctx.name(after.contract)+' · '+after.registration)),...r.warnings]}
  }
 },done)
}
