import {foreground} from './sync.mjs'
import {mailLanding,atSite,safeMember} from './landing.mjs'
import {config} from './config.mjs'
import {client} from './transport.mjs'
import {start} from './main.mjs'
import {canReverse} from './adapter.mjs'
import {btn,el,popup} from '../detail/forms.mjs'
import {download} from './download.mjs'

const $=id=>document.getElementById(id)
const statusKey=config.scope+'.status'
function leave(message,guest=false){
  sessionStorage.setItem(statusKey,message)
  history.replaceState(null,'',location.pathname)
  document.body.replaceChildren(el('p','',message))
  if(guest)location.replace(config.publicPath)
  else location.reload()
}
const api=client(config,()=>leave('账号状态或权限已变更，请重新登录'))
const rpc=api.rpc
const form=$('login'),notice=$('authStatus')
let app,busy=false
function message(text){notice.textContent=text}
function network(text){if($('connection'))$('connection').textContent=text}
function account(){
  const {body,box,action,error}=popup('我的账号')
  const profile=api.profile()
  const avatar=el('img','portrait')
  avatar.alt='我的头像'
  avatar.hidden=true
  const edits=el('p')
  const name=el('strong','',profile.nick||'已登录')
  box.classList.add('account')
  body.append(avatar,name,edits)
  const show=r=>{
    if(/^data:image\/(png|jpeg|webp);base64,/.test(r.photo)){avatar.src=r.photo;avatar.hidden=false}
    edits.textContent='累计修改 '+(r.edits??'—')+' 次'
  }
  rpc('avatar').then(show).catch(e=>error.textContent=e.message)
  if(profile.tier!=='observer'){
    const input=el('input')
    input.type='file';input.accept='image/png,image/jpeg,image/webp'
    body.append(el('label','','更新头像',input))
    action('保存头像',async()=>{
      const file=input.files[0]
      if(!file||file.size>36000||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('请选择不超过 35 KB 的 PNG、JPEG 或 WebP 图片')
      const img=await createImageBitmap(file)
      img.close()
      const uri=await new Promise((resolve,reject)=>{
        const r=new FileReader()
        r.onload=()=>resolve(r.result)
        r.onerror=()=>reject(Error('图片读取失败'))
        r.readAsDataURL(file)
      })
      if(uri.length>48000)throw Error('图片编码后过大，请压缩后再试')
      await rpc('avatar',{photo_in:uri})
      show(await rpc('avatar'))
      error.textContent='头像已保存'
    })
  }
  if(profile.tier!=='observer'){
    const input=el('input'),status=el('p','name-status')
    input.name='nickname'
    input.autocomplete='off'
    input.placeholder='2–24 字'
    status.setAttribute('role','status')
    body.append(el('label','','新昵称',input),status)
    const submit=action(profile.tier==='member'?'申请改名':'修改昵称',async()=>{
      const nick=input.value.trim()
      if([...nick].length<2||[...nick].length>24)throw Error('请输入 2–24 字的昵称')
      await rpc('myName',{nick})
    })
    function update(p,old){
      name.textContent=p.nick
      input.parentElement.hidden=submit.hidden=!!p.proposal
      if(p.proposal)input.value=''
      status.textContent=p.proposal?'待审核 · '+p.proposal:
        p.nameReview==='deny_name'?'申请未通过，可重新提交':
        p.nameReview==='accept_name'?'改名已通过':
        old?'昵称已更新':p.tier==='member'?'审核通过后生效':''
    }
    update(profile)
    const stop=api.onProfile(update)
    box.addEventListener('close',stop,{once:true})
    rpc('resume').catch(e=>error.textContent=e.message)
  }
  box.showModal()
}
function versions(){
  const {body,action,box,error}=popup('版本与导出')
  const id=el('input'),mode=el('select'),format=el('select')
  id.placeholder='冻结 ID，留空使用当前数据'
  mode.add(new Option('仅净修改','net'));mode.add(new Option('全部球员','all'))
  for(const f of ['XLSX','CSV','JSON'])format.add(new Option(f,f))
  body.append(el('p','','按原库或首次建档值对照 CA、PA 和中文名。分类导出请进入管理后台。'),id,mode,format)
  action('下载',async()=>{
    const r=id.value?await rpc('snapshot',{id:id.value.trim()}):await rpc('export')
    download(r,mode.value,format.value)
  })
  const freeze=action('冻结版本',async()=>{
    const label=prompt('输入冻结版本名')
    if(!label)return
    const result=await rpc('freeze',{...app.current(),label})
    id.value=result.id
    error.textContent='已冻结至 #'+result.head+'，请保留冻结 ID'
  })
  if(api.profile().tier==='owner')action('标记发布',async()=>{
    if(!id.value.trim())throw Error('请填写冻结 ID')
    if(confirm('确认将冻结版本 '+id.value.trim()+' 标记为已发布？')){
      await rpc('publish',{id:id.value.trim()})
      error.textContent='已标记'
    }
  })
  freeze.classList.add('entry-write')
  const undo=action('批次撤销',async()=>{
    const batch_id=prompt('输入历史记录中的批次 ID')
    if(!batch_id)return
    const {epoch}=app.current()
    const rows=[]
    let before,head
    for(;;){
      const page=await rpc('records',{batch_id,before,head})
      head??=page.head
      rows.push(...page.rows)
      if(rows.length>200||!page.rows.every(r=>r.batch_id===batch_id))throw Error('批次不一致')
      if(page.rows.length<60)break
      before=rows.at(-1).id
    }
    const latest=rows.filter(canReverse)
    if(!latest.length)throw Error('无可撤销的最新记录')
    const review=popup('核对批次')
    review.body.append(el('p','',rows.length+' 条记录，已跳过 '+(rows.length-latest.length)+' 条非最新或不可撤销记录'))
    for(const r of latest)review.body.append(el('p','','#'+r.id+' '+(r.result?.['name.zh']||r.pid)+' · '+Object.keys(r.fields).join('、')))
    const commit=review.action('确认撤销 '+latest.length+' 条',async()=>{
      await rpc('reverse',{epoch,ids:latest.map(r=>r.id)})
      review.box.close();box.close();await app.poll()
    })
    commit.classList.add('entry-write')
    review.box.showModal()
  })
  undo.classList.add('entry-write')
  box.showModal()
}
async function enter(){
  message('已登录，正在加载联赛名单…')
  app=await start(api)
  $('access').hidden=true
  $('site').hidden=false
  const controls=$('role')
  if(api.profile()){
    controls.after(btn('我的账号',account),btn('退出',async()=>{
      document.body.replaceChildren(el('p','','正在退出…'))
      leave(await api.logout()?'已退出':'此设备已退出，服务端撤销未确认',true)
    }))
    if(['owner','admin'].includes(api.profile().tier))controls.before(btn('版本与导出',versions))
  }else controls.after(btn('登录',()=>leave('')))
  let polling=false,last=Date.now()
  const poll=async periodic=>{
    if(document.hidden||polling)return
    polling=true
    try{
      // Never change a batch's revision under an open editor. Still revalidate the window.
      if(document.querySelector('dialog[open]')){
        if(api.profile())await rpc('resume',{periodic})
        else {const {head,epoch}=app.current();await rpc('sync',{after:head,epoch})}
      }
      else await app.poll(periodic)
      network('')
    }
    catch(e){network(e.message)}
    finally{polling=false}
  }
  function touch(e){
    if(!e.isTrusted||!api.profile()||Date.now()-last<60000)return
    last=Date.now()
    rpc('touch').catch(e=>network(e.message))
  }
  for(const event of ['pointerdown','keydown'])addEventListener(event,touch)
  foreground(poll)
  addEventListener('offline',()=>network('网络已断开，恢复后将自动同步。请保留未提交的草稿。'))
}
async function run(work){
  if(busy)return
  busy=true
  form.inert=true
  try{message('正在连接…');await work()}
  catch(e){
    if(!notice.isConnected)return
    message(e.message)
    if(api.profile()||e.network){
      $('retry').hidden=false
      $('guest').disabled=true
      $('disconnect').hidden=false
    }
  }finally{busy=false;form.inert=false}
}
form.onsubmit=e=>{
  e.preventDefault()
  const credentials={email:form.elements.email.value.trim(),password:form.elements.password.value}
  form.elements.password.value=''
  run(async()=>{
    await api.login(credentials)
    await enter()
  })
}
$('guest').href='../'
$('retry').onclick=()=>location.reload()
$('disconnect').onclick=async()=>leave(await api.logout()?'已清除本地会话':'已清除本地会话，远端退出未确认')
// A mail landing is never a login. Do not consume tokens or resume another account here.
if(atSite(config,true)&&await safeMember(config)){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    document.body.replaceChildren(el('p','','检测到站点控制程序变更，已停止工作台。'))
    form.inert=true
  },{once:true})
  const landing=mailLanding(location,history)
  const status=sessionStorage.getItem(statusKey)
  sessionStorage.removeItem(statusKey)
  form.hidden=form.inert=false
  api.observe()
  if(landing)message(landing)
  else run(async()=>{if(await api.restore())await enter();else message(status||'')})
}else{
  form.remove()
  message('工作台未启用。请核对配置、访问地址和站点控制程序。')
}
