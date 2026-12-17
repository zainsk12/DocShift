import {viewSources} from './annotations.js'
import {audit,types,identify,formFields,profileData,widgetLines} from './guard.mjs'
import {snapshot,renderChanges} from './recheck.mjs'
import {dashboard,examples,correctedExamples} from './guard-view.js'
import {scanner,review} from './ocr.js'
import {applicationTools,profileValues} from './planner.mjs'
import {createComparison} from './comparison.mjs'
import {readText} from './documents.js'
import {getDocument} from 'pdfjs-dist'
import * as worker from 'pdfjs-dist/build/pdf.worker.mjs'
import {labels,profileLabels,extract,compare,impact,format} from './rules.mjs'
globalThis.pdfjsWorker=worker
const $=id=>document.getElementById(id)
let mode='lens',nextType='',guardReport
let baseline=null,attachmentId=0
const modes={lens:'NoticeLens',guard:'FormGuard',full:'Complete Analysis'}
const files=[null,null,null],titles=['Original notice','Revised notice','Applicant record']
const samples=SAMPLES.map((data,i)=>new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],['original.pdf','revised.pdf','profile.pdf'][i],{type:'application/pdf'}))
const tabs=[...document.querySelectorAll('nav button')],fields=['marks','income','cert'].map($)
let rules=[],loading=false
const endpoint=document.querySelector('meta[name="compare-api"]').content
const demoEndpoint=/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/compare$/.test(endpoint)
 ? new URL('/demo',endpoint).href : ''
if(endpoint){
 const local=endpoint==='/compare'
 document.querySelector('.privacy').textContent=local?'Local Python API':'Cloud comparison'
 const note='Use fictional records only. NoticeLens and Complete Analysis send both notice texts to the '+(local?'local Python':'cloud')+' API. Applicant details stay in this tab.'
 document.querySelector('.hint').textContent=note
 $('upload-privacy').textContent=note
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const comparison=createComparison(viewSources)
const tools=applicationTools()
function show(step){
 $('intro').hidden=step!==-1
 $('workspace').hidden=step===-1
 $('clear').hidden=step===-1&&!files.some(Boolean)
 $('alert').textContent=''
 tabs.forEach((b,i)=>{
  $(['docs','changes','personal','guard'][i]).hidden=i!==step
  b.setAttribute('aria-current',i===step?'step':'false')
  b.disabled=i===3?!guardReport:i>0&&!rules.length
 })
 const h=document.querySelector('section:not([hidden]) h1, #workspace:not([hidden]) section:not([hidden]) h2')
 if(h){h.tabIndex=-1;h.focus({preventScroll:true})}
 window.scrollTo(0,0)
}
tabs.forEach((b,i)=>b.onclick=()=>show(i))
$('home').onclick=()=>show(-1)
function enter(choice,demo=false){
 if(mode!==choice){
  files.splice(0,files.length,null,null,null)
  mode=choice
  nextType=''
  invalidate(true)
 }
 const single=mode==='guard', lens=mode==='lens'
 tabs[1].hidden=tabs[2].hidden=single
 tabs[3].hidden=$('open-guard').hidden=$('attachments').hidden=lens
 tabs[3].textContent=(single?'02':'04')+'   Readiness'
 $('swap').hidden=single
 $('doc-heading').textContent=modes[mode]
 syncTracking()
 $('slots').classList.toggle('single',single)
 $('upload-privacy').textContent=single||!endpoint?'Use fictional records only. All checks run in this tab.':document.querySelector('.hint').textContent
 if(endpoint)document.querySelector('.privacy').textContent=single?'Local processing':endpoint==='/compare'?'Local Python API':'Cloud comparison'
 document.querySelector('#docs .demo').textContent=lens?'Load sample PDFs':'Load sample application'
 $('examples').hidden=!lens
 $('guard-examples').hidden=lens
 $('guard-examples').firstElementChild.hidden=single
 show(0)
 if(demo)sampleRun()
}
$('open-guard').onclick=()=>show(3)
function syncTracking(){
 if(baseline&&baseline.notices.some((f,i)=>f!==files[i]))baseline=null
 $('revision-note').hidden=!baseline
 $('try-fix').hidden=!baseline||files.length!==6||!files.slice(1).every(f=>f?.sample)
 $('compare').textContent=baseline?'Recheck corrections →':mode==='guard'?'Check application →':mode==='lens'?'Compare notices →':'Compare and check →'
}
$('track').onclick=()=>{
 baseline={notices:files.slice(0,2),previous:snapshot(guardReport.rows),rules}
 invalidate(false)
}
$('stop-tracking').onclick=()=>{baseline=null;syncTracking()}
$('try-fix').onclick=()=>{nextType='';load(correctedExamples(),false,false,true)}
$('guard-edit').onclick=()=>show(0)
$('guard-print').onclick=()=>window.print()
for(const [name,start,demo] of [['lens','start',document.querySelector('.demo')],['guard','guard-start',$('guard-demo')],['full','full-start',$('full-demo')]]){
 $(start).onclick=()=>enter(name)
 demo.onclick=()=>enter(name,true)
}
$('clear').onclick=()=>location.reload()
$('back').onclick=()=>show(1)
$('next').onclick=()=>show(2)
$('print').onclick=()=>window.print()
$('restore').onclick=reset
fields.forEach(f=>f.oninput=report)
function reset(){
 fields.forEach((f,i)=>f.value=files[2]?.data[i].value??'')
 if(rules.length)report()
}
function coverage(file,i){
 const names=i===2?profileLabels:labels
 const problems=[]
 file.data.forEach(({value,evidence},j)=>{
  if(value!=null)return
  const reason=!evidence.length?'label missing':evidence.length>1?'multiple entries':'unsupported value'
  problems.push(names[j]+' · '+reason)
 })
 const count=names.length-problems.length
 const note=document.createElement('div')
 note.className='coverage'+(problems.length?' warning':'')
 note.textContent=count+' of '+names.length+' fields read'
 for(const issue of problems){
  const line=document.createElement('div')
  line.textContent=issue
  note.append(line)
 }
 return note
}
$('swap').onclick=()=>{
 const first=files[0]
 files[0]=files[1]
 files[1]=first
 invalidate(false)
 $('swap').focus()
}
function editScan(i){
 review(files[i],i,updated=>{
  if(i===2&&mode!=='lens')updated.data=profileData(updated)
  updated.sample=false
  files[i]=updated
  invalidate(i===2)
 })
}
const typeOptions=()=>[new Option('Detect from text',''),...Object.entries(types).map(([id,t])=>new Option(t.label,id))]
function slots(){
 const single=mode==='guard'
 titles.splice(0,titles.length,'Original notice',single?'Official notice':'Revised notice',mode==='lens'?'Applicant record':'Filled application')
 $('slots').replaceChildren()
 $('support-list').replaceChildren()
 $('support-count').textContent=(files.length-3)+' of 10 files'
 const count=mode==='lens'?3:Math.min(files.length+1,13)
 for(let i=single?1:0;i<count;i++){
  const doc=files[i],extra=i>=3
  if(extra)titles[i]='Supporting document'
  const card=document.createElement('article')
  card.className='slot'
  const label=extra?(doc?'ATTACHMENT '+(i-2):'ADD A DOCUMENT'):'0'+(i+(single?0:1))+(i===2&&mode==='lens'?' · OPTIONAL':' · REQUIRED')
  card.innerHTML='<small>'+label+'</small>'+(extra?'':'<h3>'+titles[i]+'</h3>')+
   '<input hidden type="file" accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" id="file'+i+'"><button class="drop" aria-label="Choose '+titles[i]+'">'+(doc?'✓ '+esc(doc.name)+'<br>Replace file':'<strong>↑</strong>Drop file or browse')+'</button>'+(doc?'<button class="remove">Remove</button>':'')
  $(extra?'support-list':'slots').append(card)
  const f=$('file'+i),drop=card.querySelector('.drop')
  if(extra){
   const select=document.createElement('select')
   select.setAttribute('aria-label','Type of supporting document '+(i-2))
   select.append(...typeOptions())
   select.value=doc?doc.kind||'':nextType
   if(doc){
    select.disabled=!!doc.portrait
    if(!doc.portrait)select.querySelector('option[value="photo"]').disabled=true
   }
   select.onchange=()=>{
    if(doc){doc.kind=select.value;doc.sample=false;invalidate(false)}
    else nextType=select.value
   }
   drop.before(select)
  }
  drop.onclick=()=>f.click()
  f.onchange=()=>{if(f.files.length)load([[i,f.files[0]]]);f.value=''}
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{
   e.preventDefault();drop.classList.remove('over')
   if(e.dataTransfer.files.length!==1){$('alert').textContent='Drop one file per slot.';return}
   load([[i,e.dataTransfer.files[0]]])
  }
  if(!doc)continue
  if(extra||i===2&&mode!=='lens'){
   const note=document.createElement('div')
   note.className='coverage'
   note.textContent=extra?(doc.kind?'Selected type · ':'Detected · ')+(types[doc.kind||identify(doc)]?.label||'Check document type'):Object.keys(formFields(doc)).length+' labelled fields found'
   drop.after(note)
  }else drop.after(coverage(doc,i))
  const control=(text,fn)=>{
   const button=document.createElement('button')
   button.className='scan-option'
   button.textContent=text
   button.onclick=fn
   card.querySelector('.remove').before(button)
  }
  if(doc.scans?.length)control(doc.verified?'Edit reviewed text':'Review OCR to continue',()=>editScan(i))
  if(doc.pdf&&doc.scans.length<doc.pages.length)control('Scan as images',()=>load([[i,doc.pdf]],false,true))
  card.querySelector('.remove').onclick=()=>{if(extra)files.splice(i,1);else files[i]=null;invalidate(i===2)}
 }
 $('swap').disabled=!files[0]||!files[1]
 $('compare').disabled=!files[1]||(!single&&!files[0])||(mode!=='lens'&&!files[2])||files.some(f=>f?.verified===false)
}
function invalidate(profile){
 guardReport=null
 syncTracking()
 renderChanges(null,[])
 $('guard-body').replaceChildren()
 rules=[]
 comparison.clear()
 tools.clear()
 if(profile)reset()
 slots();show(0)
}
async function read(file,i,force=false,kind=''){
 const session=scanner()
 try{return await decodeFile(file,i,force,session,kind)}
 finally{session.stop()}
}
async function decodeFile(file,i,force,session,kind){
 const ext=file.name.split('.').pop().toLowerCase()
 const photo=['jpg','jpeg','png','webp'].includes(ext)
 const max=photo||ext==='pdf'?12:2
 if((!photo&&!['pdf','docx','txt'].includes(ext))||!file.size||file.size>max*1000000)
  throw Error('Choose a supported, nonempty file up to '+max+' MB.')
 if(i>=3&&kind==='photo'){
  if(!photo)throw Error('Choose a JPEG, PNG or WebP portrait.')
  const image=await createImageBitmap(file)
  image.close()
  return {name:file.name,pages:[],portrait:true}
 }
 if(photo){
  const scan=await session.photo(file)
  const pages=[{page:1,text:scan.text}]
  return {name:file.name,pages,data:extract(pages,i===2),scans:[scan],verified:false}
 }
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(ext!=='pdf'){
  const pages=readText(bytes,ext)
  return {name:file.name,pages,data:extract(pages,i===2)}
 }
 if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw Error('This file is not a PDF.')
 const task=getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true})
 try{
  const doc=await task.promise
  if(doc.numPages>10)throw Error('Split this file into 10 pages or fewer.')
  const pages=[],scans=[]
  for(let page=1;page<=doc.numPages;page++){
   const source=await doc.getPage(page)
   let content
   try{content=force?{items:[]}:await source.getTextContent()}
   catch{content={items:[]}}
   let text='',y
   for(const item of content.items){
    if(!item.str)continue
    const top=item.transform[5]
    if(y!=null&&Math.abs(y-top)>3)text+='\n'
    text+=item.str+(item.hasEOL?'\n':' ')
    y=top
   }
   if(i===2&&mode!=='lens'&&!force){
    const widgets=widgetLines(await source.getAnnotations(),text)
    if(widgets)text+='\n'+widgets
   }
   if(!text.trim()){
    const scan=await session.pdf(source,page,doc.numPages)
    scans.push(scan)
    text=scan.text
   }
   if(mode!=='lens'&&text.length+pages.reduce((sum,p)=>sum+p.text.length,0)>131072)
    throw Error('Choose a shorter document with at most 128K characters.')
   pages.push({page,text})
   source.cleanup()
  }
  return {name:file.name,pages,data:extract(pages,i===2),pdf:file,scans,verified:!scans.length}
 }catch(e){
  if(e.name==='PasswordException')throw Error('Choose a PDF without password protection.')
  if(e.name!=='Error')throw Error('Could not read this PDF. Export a fresh text PDF.')
  throw e
 }finally{await task.destroy()}
}
async function load(entries,demo=false,force=false,corrected=false){
 if(loading)return
 loading=true
 $('busy').textContent='Reading document text…'
 $('alert').textContent=''
 $('workspace').inert=$('intro').inert=document.querySelector('header').inert=true
 let idx
 try{
  if(typeof entries==='function')entries=await entries()
  const next=demo?[null,null,null]:files.slice()
  for(const [i,file] of entries){
   idx=i
   const kind=demo?'':files[i]?.kind??nextType
   next[i]=await read(file,i,force,kind)
   if(i===2&&mode!=='lens')next[i].data=profileData(next[i])
   next[i].sample=demo
   if(i>=3){
    next[i].kind=kind
    next[i].trackingId=files[i]?.trackingId??++attachmentId
   }
  }
  nextType=''
  files.splice(0,files.length,...next)
  invalidate(entries.some(([i])=>i===2))
  if(demo||corrected)await run()
  else if(files[idx].verified===false)editScan(idx)
 }catch(e){$('alert').textContent=titles[idx]+': '+e.message+' No files were changed.';window.scrollTo(0,0)}
 finally{
  loading=false
  $('busy').textContent=''
  $('workspace').inert=$('intro').inert=document.querySelector('header').inert=false
 }
}
async function noticeSamples(){
 if(!demoEndpoint)return [...samples.entries()]
 $('busy').textContent='Loading the sample notices…'
 const maxPdfBytes=256*1024
 try{
  const response=await fetch(demoEndpoint,{credentials:'omit',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('Sample request failed')
  const {files:remoteFiles}=await response.json()
  if(!Array.isArray(remoteFiles)||remoteFiles.length!==2)throw Error('Expected two notices')
  const notices=samples.slice(0,2).map(({name})=>{
   const file=remoteFiles.find(item=>item?.name===name)
   if(file?.contentType!=='application/pdf'||typeof file.base64!=='string'||
      file.base64.length>Math.ceil(maxPdfBytes/3)*4)throw Error('Invalid sample PDF')
   const pdf=atob(file.base64)
   if(pdf.length>maxPdfBytes||!pdf.startsWith('%PDF-'))throw Error('Invalid sample PDF')
   return new File([Uint8Array.from(pdf,c=>c.charCodeAt(0))],name,{type:file.contentType})
  })
  $('busy').textContent='Reading document text…'
  return [[0,notices[0]],[1,notices[1]],[2,samples[2]]]
 }catch{
  $('busy').textContent='Reading the bundled sample notices…'
  return [...samples.entries()]
 }
}
function sampleRun(){
 nextType=''
 return load(mode==='lens'?noticeSamples:examples(mode==='full'),true)
}
document.querySelector('#docs .demo').onclick=sampleRun
for(const [,file] of examples(true)){
 const link=document.createElement('a')
 link.download=link.textContent=file.name
 link.href=URL.createObjectURL(file)
 $('guard-examples').append(link)
}
$('examples').innerHTML=samples.map((f,i)=>'<div><a download="'+f.name+'" href="'+URL.createObjectURL(f)+'">'+f.name+' ↓</a><pre></pre></div>').join('')
function proof(field,file){
 const name=file.name
 return '<div><b>'+esc(name)+'</b>'+ (field.evidence.map((e,i)=> '<p>'+(/\.pdf$/i.test(name)?'Page '+e.page+' · ':'')+esc(e.quote)+' <button class="source-link" data-file="'+files.indexOf(file)+'" data-entry="'+i+'">Open page ↗</button></p>').join('')||'<p>No matching field</p>')+'</div>'
}
function evidence(r){
 return '<div class="proof">'+proof(r.before,files[0])+proof(r.after,files[1])+'</div>'
}
function reviewApplication(){
 guardReport=audit(files[1],files[2],files.slice(3))
 dashboard(guardReport,files[1],files[2],mode==='full',files)
 renderChanges(baseline?.previous,guardReport.rows)
 baseline=null
 syncTracking()
}
async function run(){
 if(mode==='guard'){reviewApplication();show(3);return}
 const body=JSON.stringify({original:files[0].pages,revised:files[1].pages})
 if(new TextEncoder().encode(body).length>131072){
  $('alert').textContent='Notice text exceeds 128 KiB. Choose shorter notices.';window.scrollTo(0,0);return
 }
 if(baseline)rules=baseline.rules
 else if(endpoint){
  $('busy').textContent='Comparing notices…'
  $('alert').textContent=''
  $('workspace').inert=document.querySelector('header').inert=true
  try{
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body,credentials:'omit',signal:AbortSignal.timeout(15000)})
   if(!res.ok)throw Error()
   const data=await res.json()
   const keys=['minimum_marks','maximum_income','certificate','deadline']
   const states={changed:'Changed',unchanged:'Unchanged',review:'Needs review'}
   rules=keys.map((key,i)=>{
    const r=data.rules.find(row=>row.key===key)
    if(!Object.hasOwn(states,r.status)||!Number.isInteger(r.days))throw Error()
    for(const field of [r.before,r.after]){
     if(!Array.isArray(field.evidence)||field.evidence.some(e=>!Number.isInteger(e.page)||typeof e.quote!=='string'))throw Error()
     if(field.value!==null&&!(i===2?['Optional','Required'].includes(field.value):Number.isFinite(field.value)))throw Error()
    }
    return {i,label:labels[i],before:r.before,after:r.after,state:states[r.status],days:r.days}
   })
  }catch{
   $('alert').textContent='Comparison unavailable. Check the connection and select Compare notices to retry.'
   window.scrollTo(0,0);return
  }finally{
   $('busy').textContent=''
   $('workspace').inert=document.querySelector('header').inert=false
  }
 }else rules=compare(files[0].data,files[1].data)
 const rechecking=!!baseline
 if(mode==='full')reviewApplication()
 const caption=f=>f.name+(f.scans?.length?(f.scans.some(s=>s.text!==s.original)?' (edited OCR)':' (reviewed OCR)'):'')
 $('sources').textContent=caption(files[0])+' → '+caption(files[1])+' · '+(files[2]?caption(files[2]):'Manual profile')
 comparison.load(rules,files.slice(0,2))
 tools.load(rules,files,guardReport?.tasks)
 const deadline=rules[3].after.value
 $('calendar').hidden=!Number.isInteger(deadline)||!Number.isFinite(new Date(deadline).getTime())
 report();show(rechecking?3:1)
}
$('calendar').onclick=()=>{
 const deadline=rules[3].after.value
 const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')
 const day=ms=>stamp(ms).slice(0,8)
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DocShift//Student Grant//EN',
  'BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@docshift.local','DTSTAMP:'+stamp(Date.now()),
  'DTSTART;VALUE=DATE:'+day(deadline),'DTEND;VALUE=DATE:'+day(deadline+86400000),
  'SUMMARY:Scholarship application deadline',
  'DESCRIPTION:Confirm the closing time in the revised notice.',
  'END:VEVENT','END:VCALENDAR','']
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
 link.download='DocShift-'+day(deadline)+'.ics'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
$('compare').onclick=run
$('results').onclick=e=>{
 const button=e.target.closest('[data-file]')
 if(!button)return
 const index=[...$('results').children].indexOf(button.closest('.result'))
 const r=rules[index],slot=Number(button.dataset.file)
 const evidence=[r.before,r.after,files[2]?.data[index]]
 const entries=evidence.flatMap((field,i)=>(field?.evidence||[]).map(p=>({
  file:files[i],text:p.quote,page:p.page,role:['Original','Revised','Applicant'][i]
 })))
 const position=evidence.slice(0,slot).reduce((n,f)=>n+f.evidence.length,0)+Number(button.dataset.entry)
 viewSources(r.label,entries,position)
}
function report(){
 const values=profileValues(fields)
 tools.update(values)
 comparison.update(values)
 const statuses=[]
 $('origin').textContent=files[2]?'Check extracted details before relying on them. Blank fields need manual review.':'Enter a fictional profile to check all three rules.'
 $('results').innerHTML=rules.map(r=>{
  const i=r.i,v=values[i],raw=files[2]?.data[i]
  const [title,action]=impact(r,v)
  statuses.push(title)
  const source=raw?(v!==raw.value?'Manual override':'Applicant record'):'Manual entry'
  const ok=['Still meets','Resolved','Unchanged'].includes(title)
  return '<article class="result"><div class="bar"><h3>'+r.label+'</h3><b class="tag '+(ok?'green':'')+'">'+title+'</b></div><p>'+format(i,r.before.value)+' → '+format(i,r.after.value)+(i<3?' · Yours: '+format(i,v)+' ('+source+')':'')+'</p><b>'+action+'</b><details><summary>View evidence</summary>'+evidence(r)+(raw?proof(raw,files[2]):'')+'</details></article>'
 }).join('')
 $('summary').textContent=['New issue','Existing issue','Needs review','Resolved'].map(s=>s+' · '+statuses.filter(t=>t===s).length).join('   /   ')
}
slots();show(-1)
Promise.all(samples.map(async(f,i)=>{
 const sample=await read(f,i)
 document.querySelectorAll('#examples pre')[i].textContent=sample.data.map(d=>d.evidence[0]?.quote).join('\n')
})).catch(()=>{$('alert').textContent='Sample preview unavailable. Reload to retry.'})
let closed=[]
window.addEventListener('beforeprint',()=>{
 closed=[...document.querySelectorAll('#results details:not([open]),#guard details:not([open])')]
 closed.forEach(d=>d.open=true)
})
window.addEventListener('afterprint',()=>closed.forEach(d=>d.open=false))
