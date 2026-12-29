import {code} from '../g09/common.mjs'
import {el,btn} from '../detail/forms.mjs'
const modes={net:'最终修改结果',history:'每次修改记录',full:'完整球员资料',season:'全季经历',day:'当日在队',pool:'补充库',unmatched:'待匹配清单'}
const quick={player:'全部修改',name:'仅改名',ability:'仅 CA/PA',height:'仅身高',foot:'仅左右脚',position:'仅位置',custom:'自定义'}
const presets={...quick,registered:'仅注册位置',skill:'仅位置熟练度',attributes:'详细属性',hidden:'隐藏属性',traits:'习惯历史',all:'所有字段（含名单及时间线）'}
const sources={all:'全部球员',fm:'原库及补录',seed:'初始主库',pool:'初始补充库',supplement:'后续补录',new:'站内新建',unlisted:'仅未收录',linked:'已匹配'}
const small=t=>el('small','',t)
const wrap=(t,n)=>el('label','',small(t),n)
const select=(name,values)=>{
 const s=el('select');s.name=name;s.setAttribute('aria-label',name)
 for(const [v,t] of Array.isArray(values)?values:Object.entries(values))s.add(new Option(t,v))
 return s
}
const check=(t,initial=false)=>{
 const c=el('input');c.type='checkbox';c.checked=initial
 return el('label','ex-check',c,t)
}
function parse(text){
 const s=text.trim()
 if(s.startsWith('['))return JSON.parse(s)
 const lines=s.split(/\r?\n/),headers=['pid','cfl','type','action','fmUid','patchSource','patchVersion','patchPlayerId']
 if(lines[0].startsWith('pid\t'))lines.shift()
 return lines.map(line=>{
  const cols=line.split('\t')
  if(cols.length>headers.length)throw Error('导入列数不正确')
  return Object.fromEntries(headers.map((k,i)=>[k,cols[i]?.trim()||null]))
 })
}
const idText=r=>[r?.fmUid&&'FM '+r.fmUid,r?.patchPlayerId&&[r.patchSource,r.patchVersion,r.patchPlayerId].join(' / ')].filter(Boolean).join(' · ')||'未匹配'

function grid(table){
 const list=el('table','ex-table'),head=el('thead'),body=el('tbody')
 head.append(el('tr','',...table.columns.map(title=>el('th','',title))))
 for(const row of table.rows){
  const tr=el('tr')
  row.forEach((v,i)=>{
   const pa=table.columns[i]==='PA'||row[2]==='PA'&&table.columns.length===6&&(i===3||i===4)
   const value=pa&&typeof v==='number'?code(v):v
   const cell=el('td','',el('span','ex-key',table.columns[i]),el('span','ex-value',String(value??'—')))
   if(value!==v)cell.title='导出原始数值 '+v
   if(v==='未记录'||v==='待核实')cell.classList.add('ex-muted')
   if(i===4&&table.columns.length===6&&v!==row[3])cell.classList.add('ex-new')
   tr.append(cell)
  })
  body.append(tr)
 }
 list.append(head,body)
 return list
}
export function panel(box,rpc,fields,ledger,refresh){
 const dialog=el('dialog','management exchange'),body=el('div','mg-body'),notice=el('div','ex-notice')
 const main=el('div','ex-main'),tools=el('div','ex-tools'),advanced=el('div','ex-advanced')
 const call=(action,args={})=>rpc('exchange',{action,...args})
 let generation=0,timeout,current,afterLink
 const showError=e=>{notice.textContent=e.message;notice.classList.add('mg-error')}
 function action(title,fn,cls=''){
  const b=btn(title,async()=>{
   b.disabled=true
   try{await fn()}catch(e){showError(e)}finally{b.disabled=false}
  },cls)
  return b
 }
 const toggle=btn('高级选项',()=>{
  advanced.hidden=!advanced.hidden
  if(!advanced.hidden)for(const d of advanced.querySelectorAll('details'))d.open=false
  toggle.setAttribute('aria-expanded',String(!advanced.hidden))
  home()
  const host=advanced.querySelector('.ex-scope')
  if(!advanced.hidden&&host)host.append(choices)
  else main.insertBefore(choices,help)
  choices.querySelector('input[type=search]')?.dispatchEvent(new Event('input'))
  body.scrollTop=0
 },'ex-toggle')
 toggle.setAttribute('aria-expanded','false')
 const heading=el('h2','','导出球员记录')
 dialog.setAttribute('aria-label','导出球员记录')
 notice.setAttribute('role','alert')
 dialog.append(el('div','mg-top',heading,toggle,btn('返回',()=>dialog.close())),notice,body)
 const shortcuts=el('div','ex-quick'),help=el('div','ex-help'),choices=el('div','ex-custom'),result=el('div','ex-result')
 shortcuts.setAttribute('role','group');shortcuts.setAttribute('aria-label','选择导出项目')
 result.setAttribute('aria-live','polite')
 advanced.hidden=tools.hidden=choices.hidden=true
 main.append(shortcuts,choices,help,result)
 body.append(advanced,tools,main)
 box.append(dialog)
 dialog.onclose=()=>{clearTimeout(timeout);generation++;dialog.remove()}
 dialog.showModal()
 function home(){
  tools.hidden=true;main.hidden=!advanced.hidden;tools.replaceChildren()
  heading.textContent=advanced.hidden?'导出球员记录':'高级选项'
  toggle.textContent=advanced.hidden?'高级选项':'返回预览'
  dialog.classList.toggle('ex-settings',!advanced.hidden)
  dialog.setAttribute('aria-label',heading.textContent)
 }
 async function tool(tab){
  main.hidden=advanced.hidden=toggle.hidden=true
  tools.hidden=false
  heading.textContent=tab
  dialog.setAttribute('aria-label',tab)
  const back=btn('返回高级选项',()=>{toggle.hidden=false;advanced.hidden=false;home()})
  tools.replaceChildren(back)
  body.scrollTop=0
  if(tab==='补丁匹配'){match();return}
  const info=await call('links')
  if(!back.isConnected)return
  tools.append(small('绑定水位 '+info.version+' · 共 '+info.events.length+' 次变更'))
  for(const {seq,stamp,event:e} of info.events)tools.append(el('div','ex-row',el('div','','#'+seq+' · '+new Date(stamp).toLocaleString(),small(e.pid)),el('div','',idText(e.before)+' → '+idText(e.after))))
  if(!info.events.length)tools.append(el('p','mg-empty','暂无绑定历史'))
 }
 async function download(format){
  if(!current)return
  const file=await call('download',{token:current.token,format})
  const a=el('a');a.download=file.name
  a.href=URL.createObjectURL(new Blob([file.body],{type:file.name.endsWith('.csv')?'text/csv;charset=utf-8':file.name.endsWith('.xml')?'application/xml;charset=utf-8':'application/json'}))
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 async function setup(){
  result.textContent='正在读取球员资料…'
  const info=await call('catalog')
  afterLink=version=>{info.linkVersion=version;update()}
  if(!dialog.open)return
  const mode=select('导出内容',modes),preset=select('导出项目',presets),source=select('球员范围',sources)
  const version=select('数据版本',[['','当前版本'],...info.versions.map(v=>[v.id,v.label+' · #'+v.head])])
  const day=el('input');day.type='date';day.value='2026-11-01';day.min='2026-01-01';day.max='2026-12-31'
  const team=select('名单球队',[['','全部球队'],...info.teams])
  const filters=check('沿用定档记录页的筛选条件')
  const controls=el('div','ex-grid',wrap('导出内容',mode),wrap('球员范围',source),wrap('导出项目',preset),wrap('归属日',day),wrap('名单球队',team))
  const technical=el('div','ex-tech'),pilot=el('div','ex-pilot'),summary=small('')
  const scopeBox=el('div','ex-scope',controls,filters)
  function group(label,...content){
   const d=el('details','ex-section',el('summary','',label),el('div','ex-content',...content))
   d.setAttribute('name','export-settings')
   return d
  }
  const freeze=action('冻结当前版本',async()=>{
   const label=prompt('输入冻结版本名。')
   if(!label)return
   const r=await call('freeze',{label,head:info.head,epoch:info.epoch,linkVersion:info.linkVersion})
   version.add(new Option(label+' · #'+r.head,r.id));version.value=r.id;update()
  })
  freeze.classList.add('entry-write')
  version.onchange=()=>update()
  advanced.append(summary,
   group('筛选记录',scopeBox,btn('查看结果',()=>toggle.click(),'primary')),
   group('导出 XML',pilot),
   group('其他下载与校验',technical),
   group('管理版本',el('div','mg-line',wrap('数据版本',version),freeze),small('冻结后可切换版本。')),
   group('补丁匹配',el('div','mg-line',action('匹配球员',()=>tool('补丁匹配')),action('绑定历史',()=>tool('绑定历史')))))
  if(!advanced.hidden)scopeBox.append(choices)
  const search=el('input'),options=el('div','ex-choices'),picked=small('')
  search.type='search';search.placeholder='搜索项目，例如射门、左脚';search.setAttribute('aria-label','搜索项目')
  choices.append(el('div','mg-line',search,picked,btn('清空选择',()=>{for(const c of options.querySelectorAll(':checked'))c.checked=false;update()})),options)
  const common=['name.zh','name.display','ability.ca','ability.pa','body.height','position.registered','foot.left','foot.right','traits.ppm']
  const technicalKey=k=>/^(identity\.|registration\.|timeline\.|roster\.|squad\.|pool\.|status$)|uid$/i.test(k)
  for(const k of [...new Set([...common,...info.keys])]){
   if(!info.keys.includes(k))continue
   const label=check(info.titles[k]||fields[k]?.label||k)
   label.firstChild.value=k;options.append(label)
  }
  search.oninput=()=>{
   for(const label of options.children){
    const input=label.firstChild
    label.hidden=advanced.hidden&&technicalKey(input.value)&&!input.checked||
     !(label.textContent+input.value).toLowerCase().includes(search.value.trim().toLowerCase())
   }
  }
  for(const [key,label] of Object.entries(quick)){
   const b=btn(label,()=>{preset.value=key;update()})
   b.dataset.preset=key;shortcuts.append(b)
  }
  function setSources(){
   const selected=source.value,roster=['season','day','pool'].includes(mode.value)
   const list=Object.entries(sources).filter(([k])=>mode.value!=='unmatched'||['all','new','unlisted'].includes(k))
   if(roster)list.push(['outside','站外 UID'])
   source.replaceChildren(...list.map(([v,t])=>new Option(t,v)))
   if(list.some(([k])=>k===selected))source.value=selected
  }
  function update(){
   const gen=++generation
   clearTimeout(timeout);current=null
   result.replaceChildren();technical.replaceChildren();pilot.replaceChildren();notice.textContent=''
   summary.textContent='正在整理球员记录…'
   const roster=['season','day','pool'].includes(mode.value),pending=mode.value==='unmatched'
   for(const b of shortcuts.children){
    const active=b.dataset.preset===preset.value
    b.setAttribute('aria-pressed',String(active))
    b.classList.toggle('active',active)
    b.textContent=b.dataset.preset==='player'&&mode.value==='full'?'全部资料':quick[b.dataset.preset]
   }
   shortcuts.hidden=roster||pending
   preset.parentElement.hidden=roster
   day.parentElement.hidden=!roster;team.parentElement.hidden=!roster||mode.value==='pool'
   filters.hidden=roster||pending||!!version.value
   choices.hidden=roster||preset.value!=='custom'
   const fields=[...options.querySelectorAll(':checked')].map(c=>c.value)
   if(!choices.hidden)search.oninput()
   picked.textContent='已选 '+fields.length+' 项'
   const desc={net:'与原库或建档时相比，只列出最终有变化的项目。',full:'包括没有改动的项目。',history:'按修改时间列出，旧站未保留的内容显示为“未记录”。'}
   const activeFilters=!filters.hidden&&filters.firstChild.checked
   const scope=[version.value&&version.selectedOptions[0].text,source.value!=='all'&&sources[source.value],
    activeFilters&&'已沿用定档筛选',roster&&day.value,!team.parentElement.hidden&&team.value&&team.selectedOptions[0].text,
    !roster&&!Object.hasOwn(quick,preset.value)&&presets[preset.value]].filter(Boolean)
   help.textContent=[...scope,roster?'名单包含待核资料，日期按赛季记录推算。':pending?'未绑定球员 ID 的档案。':desc[mode.value]].join(' · ')
   if(!choices.hidden&&!fields.length){
    result.textContent=summary.textContent='请在自定义中勾选要导出的项目。'
    technical.textContent=pilot.textContent='请先在筛选记录中选择项目。'
    return
   }
   const config={mode:mode.value,preset:preset.value,source:source.value,frozen:version.value,day:day.value,
    team:team.parentElement.hidden?'':team.value,fields,filter:activeFilters?ledger:{}}
   result.textContent='正在整理球员记录…'
   timeout=setTimeout(async()=>{
    try{
     const r=await call('preview',{options:config})
     if(gen!==generation)return
     current=r
     render(r,roster||pending)
    }catch(e){
     if(gen!==generation)return
     summary.textContent=e.message
     result.replaceChildren(small(e.message),btn('重试',update))
    }
   },200)
  }
  function render(r,special){
   const s=r.stats
   const caption=modes[mode.value]
   summary.textContent=[caption,!special&&preset.selectedOptions[0].text,version.value&&version.selectedOptions[0].text,s.people+' 名球员'].filter(Boolean).join(' · ')
   pilot.replaceChildren()
   const xmlGroup=(plan,label,format)=>{
    if(!plan)return
    if(plan.error){pilot.append(small(plan.error));return}
    const group=el('div','ex-xml',el('div','',el('strong','',label),small(plan.people+' 名球员 · '+plan.changes+' 项修改')))
    if(plan.people)group.append(action('下载 '+label+' XML',()=>download(format),'primary'))
    pilot.append(group)
    if(plan.skipped.length)pilot.append(el('div','ex-skip',plan.skipped.length+' 人未导出，可在校验报告中查看原因。'))
   }
   if(r.body)xmlGroup(r.body,r.body.height&&r.body.feet?'身高和左右脚':r.body.height?'身高':'左右脚','bodyXML')
   xmlGroup(r.batch,'CA/PA','abilityXML')
   if(!r.body&&!r.batch){
    pilot.append(small('当前筛选没有可导出的 CA/PA、身高或左右脚修改。'))
    if(mode.value!=='net'||preset.value!=='player'||version.value||source.value!=='all'||filters.firstChild.checked)
     pilot.append(btn('查看当前版全部修改',()=>{
      preset.value='player';mode.value='net';version.value='';filters.firstChild.checked=false;setSources();source.value='all';update()
     }))
   }else pilot.append(small('仅包含相对原库有变化的项目。请用 Editor 27 的 2700 库导入。'))
   technical.replaceChildren(el('div','mg-line',...Object.entries({csv:'原始 CSV',json:'中间数据 JSON',report:'校验报告'}).map(([format,label])=>action(label,()=>download(format)))),
    small('记录 #'+r.head+' · 绑定版本 '+r.linkVersion+' · 缺目标 '+s.missing+' 人 · 未映射 '+s.unmapped+' 项'),
    small('XML 支持原库球员的 CA/PA、身高和左右脚。'+(r.unmapped.length?'待核对 '+r.unmapped.slice(0,8).join('、'):'')))
   if(!r.table.total){
    result.replaceChildren(el('div','ex-empty',el('strong','','没有符合条件的记录'),small('可切换修改类型或调整高级选项。'),btn('查看全部修改',()=>{
     preset.value='player';mode.value='net';source.value='all';version.value='';filters.firstChild.checked=false;setSources();update()
    })))
    return
   }
   const downloadButton=action('下载表格',()=>download(special?'csv':'sheet'),'primary')
   const count=el('div','ex-summary',el('strong','',caption),small(s.people+' 名球员 · '+r.table.total+(special?' 条记录':mode.value==='full'?' 项资料':' 项修改')))
   const tableBox=el('div','ex-scroll'),pager=el('div','ex-pager')
   function show(table){
    const pages=Math.ceil(table.total/table.size)
    tableBox.replaceChildren(grid(table));tableBox.scrollTop=0
    const go=async page=>{
     const next=await call('page',{token:r.token,page})
     if(current===r){show(next);count.scrollIntoView({block:'nearest'})}
    }
    const prev=action('上一页',()=>go(table.page-1)),next=action('下一页',()=>go(table.page+1))
    prev.disabled=table.page===1;next.disabled=table.page===pages
    pager.replaceChildren(small('下载包含全部页面'),prev,el('span','',table.page+' / '+pages),next)
    pager.hidden=pages<=1
   }
   show(r.table)
   result.replaceChildren(el('div','ex-bar',count,downloadButton),tableBox,pager)
   if(!special)result.append(small('球队按 2026 年 11 月 1 日显示。旧站没有保留的署名显示为“未记录”。'))
   if(!special&&['player','ability','all','custom'].includes(preset.value))technical.append(small('负潜在页面上按名单格式显示，文件保留原始整数，例如 -4.5 导出为 -45。'))
   const retry=btn('重新加载',update)
   const expiration=setTimeout(()=>{
    if(current===r&&dialog.open){current=null;technical.replaceChildren();pilot.replaceChildren();summary.textContent='预览已过期，返回预览后可重新加载。';result.replaceChildren('预览已过期。',retry)}
   },15*60*1000)
   dialog.addEventListener('close',()=>clearTimeout(expiration),{once:true})
  }
  controls.onchange=e=>{
   if(e.target===mode){
    setSources();filters.firstChild.checked=mode.value==='history'
    if(mode.value==='unmatched')preset.value='ability'
   }
   update()
  }
  options.onchange=filters.onchange=update
  update()
 }
 function match(){
  const input=el('textarea'),upload=el('input'),out=el('section')
  input.rows=6;input.placeholder='粘贴 JSON 数组或从表格复制制表符分列的行'
  upload.type='file';upload.accept='.json,.tsv,.txt'
  upload.onchange=async()=>{if(upload.files[0]){input.value=await upload.files[0].text();input.oninput()}}
  let generation=0
  input.oninput=()=>{generation++;out.replaceChildren()}
  const preview=action('预览匹配',async()=>{
   input.oninput()
   const gen=generation,r=await call('propose',{rows:parse(input.value)})
   if(gen!==generation)return
   const confirm=check('已逐人核实站内档案与目标 ID')
   const save=action('确认绑定变更',async()=>{
    const res=await call('confirm',{token:r.token,reviewed:confirm.firstChild.checked})
    input.value='';input.oninput();await refresh()
    afterLink?.(res.version)
    notice.textContent='已变更 '+res.changed+' 条 · 绑定水位 '+res.version
   },'primary')
   save.classList.add('entry-write')
   save.disabled=true
   confirm.onchange=()=>{save.disabled=!confirm.firstChild.checked}
   out.append(el('strong','',r.rows.length+' 行 · '+r.changed+' 项变更'+(r.ok?'':' · 请先处理冲突')))
   for(const x of r.rows)out.append(el('div','ex-row',el('div','',x.name||'未识别',small(x.pid)),el('div',x.errors.length?'mg-error':'',
    x.errors.join('、')||(x.same?'已一致，跳过':idText(x.before)+' → '+idText(x.after)))))
   if(r.ok&&r.changed)out.append(confirm,save)
  },'primary')
  tools.append(el('h3','','按站内 ID 导入对应关系'),small('从待匹配清单取得站内 ID 和中足联 ID。每批 1–200 行，每人一行，所有 ID 使用文本。不能按姓名绑定。'),
   el('p','ex-help','列顺序为 pid、cfl、type、action、fmUid、patchSource、patchVersion、patchPlayerId。type 填 fm 或 patch。action 填 bind（绑定）、replace（变更）或 unlink（撤销原目标）。来源填已有补丁或自建补丁。空列保留。'),
   upload,input,preview,out)
  preview.classList.add('entry-write')
 }

 setup().catch(showError)
}
