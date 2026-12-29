import {code} from '../g09/common.mjs'
const keys=['name.zh','ability.ca','ability.pa']
export function project(report,mode){
  const players=[]
  for(const {pid,uid,current,original,baseline} of report.players){
    const values=doc=>keys.map(k=>doc?.[k]??null)
    const from=values(original||baseline),to=values(current)
    if(mode==='all'||from.some((v,i)=>v!==to[i]))players.push({pid,uid,from,to})
  }
  return {head:report.head,epoch:report.epoch,keys,players}
}
const encoder=new TextEncoder()
function zip(files){
  // Uncompressed ZIP, fixed DOS date 1980-01-01. All part names are ASCII.
  const parts=[],directory=[]
  let offset=0,dirSize=0
  const u16=n=>[n&255,n>>>8&255]
  const u32=n=>[...u16(n),...u16(n>>>16)]
  for(const [name,xml] of Object.entries(files)){
    const bytes=encoder.encode(xml),path=encoder.encode(name)
    let crc=-1
    for(const byte of bytes){
      crc^=byte
      for(let i=0;i<8;i++)crc=crc>>>1^(crc&1?0xedb88320:0)
    }
    const header=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(bytes.length),...u32(bytes.length),...u16(path.length),0,0]
    const local=new Uint8Array([80,75,3,4,...header,...path])
    const entry=new Uint8Array([80,75,1,2,20,0,...header,...Array(10).fill(0),...u32(offset),...path])
    parts.push(local,bytes);directory.push(entry)
    offset+=local.length+bytes.length
    dirSize+=entry.length
  }
  const count=u16(directory.length)
  return new Blob([...parts,...directory,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...u32(dirSize),...u32(offset),0,0])],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
const escape=value=>String(value??'').replace(/[\x00-\x08\x0b-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function workbook(rows){
  const ns='http://schemas.openxmlformats.org/'
  const sheet=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
  const links=(kind,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+target+'"/></Relationships>'
  const body=rows.map(row=>'<row>'+row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+escape(v)+'</t></is></c>').join('')+'</row>').join('')
  return zip({
    '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':links('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="定档" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':links('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><sheetData>'+body+'</sheetData></worksheet>'
  })
}
export function fileOf(r,mode,format){
  const output=project(r,mode)
  if(format==='JSON')return new Blob([JSON.stringify(output)],{type:'application/json'})
  const view=([name,ca,pa])=>[name,ca,code(pa)]
  const rows=[['PID','UID','原中文名','原 CA','原 PA','中文名','CA','PA'],...output.players.map(p=>[p.pid,p.uid,...view(p.from),...view(p.to)])]
  if(format==='XLSX')return workbook(rows)
  const cell=v=>'"'+(typeof v==='string'&&/^\s*[=+@\-\t\r]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"'
  return new Blob(['\ufeff',rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
}
export function download(report,mode,format){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(fileOf(report,mode,format))
  a.download='FM27-'+mode+'-'+report.head+'.'+format.toLowerCase()
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
