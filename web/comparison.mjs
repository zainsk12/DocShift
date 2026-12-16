import {format,impact} from './rules.mjs'

const $=id=>document.getElementById(id)
const sideNames=['Original','Revised']
const codes={added:'＋ Added',removed:'− Removed',modified:'↔ Modified',same:'＝ Unchanged',review:'? Review'}
const node=(tag,cls,text)=>{
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text!=null)el.textContent=text
 return el
}
function classification(r){
 // Absence from extracted text cannot establish a change in eligibility.
 if(r.state==='Needs review')return 'review'
 if(r.state==='Unchanged')return 'same'
 if(r.i===2)return r.after.value==='Required'?'added':'removed'
 return 'modified'
}
function labelFor(r){
 if(r.state==='Needs review'){
  if(r.before.value!=null&&!r.after.evidence.length)return 'Possible removal'
  if(r.after.value!=null&&!r.before.evidence.length)return 'Possible addition'
 }
 return codes[classification(r)]
}
function passageLabel(r,side){
 if(r.i===2&&r.state==='Changed'){
  if(!side)return 'Previously '+r.before.value.toLowerCase()
  return r.after.value==='Required'?'Now mandatory':'Now optional'
 }
 return labelFor(r)
}
function assessment(r,values){
 const v=values[r.i]
 const [title,action]=impact(r,v)
 const tone=['Still meets','Resolved'].includes(title)?'good':title.includes('issue')?'risk':'neutral'
 const detail=r.i===3&&r.days?Math.abs(r.days)+' day'+(Math.abs(r.days)===1?'':'s')+(r.days<0?' earlier':' later'):
   r.i===3?'':v==null?'Profile incomplete':'Yours · '+format(r.i,v)
 return {title,action,tone,detail}
}
function cell(field,i,side,file){
 const box=node('span','version')
 box.append(node('span','mobile-label',sideNames[side]))
 const e=field.evidence[0]
 const reason=!e?'No match':field.evidence.length>1?'Multiple matches':'Check value'
 box.append(node('span','number',field.value==null?reason:format(i,field.value)))
 const ref=e&&/\.pdf$/i.test(file.name)?'p. '+e.page+' · ':''
 box.append(node('span','snippet',e?ref+e.quote:'Check the full notice'))
 return box
}
function row(r,files,values,open){
 const kind=classification(r)
 const button=node('button','compare-row '+kind)
 button.type='button'
 button.dataset.rule=r.i
 button.setAttribute('aria-haspopup','dialog')
 button.setAttribute('aria-describedby','comparison-help')
 button.onclick=()=>open(r.i)
 const heading=node('span','rule-name')
 heading.append(node('strong','',r.label),node('span','change-kind',labelFor(r)))
 const outcome=assessment(r,values)
 const result=node('span','outcome')
 result.append(node('span','signal '+outcome.tone,outcome.title),node('span','mini',outcome.detail))
 button.append(heading,cell(r.before,r.i,0,files[0]),cell(r.after,r.i,1,files[1]),result,node('span','chevron','›'))
 return button
}

// Preserve document order and PDF pages. Match normalized quotes using the
// same boundaries as the parser, including values wrapped onto another line.
export function sourceLines(file,rules,side){
 const pages=new Map()
 for(const r of rules){
  for(const e of (side?r.after:r.before).evidence){
   if(!pages.has(e.page))pages.set(e.page,new Map())
   pages.get(e.page).set(e.quote,r.i)
  }
 }
 return file.pages.map(({page,text})=>{
  const lookup=pages.get(page)
  const lines=text.split(/[\r\n;]+/).map(line=>line.trim().replace(/\s+/g,' ')).filter(Boolean)
  const parts=[]
  for(let n=0;n<lines.length;n++){
   const text=lines[n]
   const index=lookup?.get(text)
   const pair=index==null&&n+1<lines.length?lookup?.get(text+' '+lines[n+1]):undefined
   if(pair!=null)parts.push({text:text+' '+lines[++n],index:pair})
   else parts.push({text,index})
  }
  return {page,parts}
 })
}
function textCounts(pages){
 const counts=new Map()
 for(const {parts} of pages)for(const {text} of parts)counts.set(text,(counts.get(text)||0)+1)
 return counts
}
function header(file,side){
 const head=node('div','doc-heading')
 head.append(node('small','',sideNames[side]),node('b','',file.name))
 if(file.scans?.length)head.append(node('small','',file.scans.some(s=>s.text!==s.original)?'Edited OCR':'Reviewed OCR'))
 return head
}
function makePaper(file,side,pages,other,rules,select){
 const paper=node('div','paper')
 const body=node('div','page-body')
 body.tabIndex=0
 body.setAttribute('role','region')
 body.setAttribute('aria-label',sideNames[side]+' notice text')
 const counts=textCounts(other)
 const refs=rules.map(()=>[])
 for(const {page,parts} of pages){
  if(/\.pdf$/i.test(file.name))body.append(node('div','page-label','Page '+page))
  for(const {text,index} of parts){
   const matches=counts.get(text)||0
   if(matches)counts.set(text,matches-1)
   if(index!=null){
    const r=rules[index]
    const line=node('button','passage '+classification(r))
    line.append(node('span','passage-label',r.label+' · '+passageLabel(r,side)),node('mark','',text))
    line.onclick=()=>select(index)
    refs[index].push(line)
    body.append(line)
   }else if(matches){
    body.append(node('div','context',text))
   }else{
    const line=node('div','context '+(side?'added':'removed'))
    line.append(node('span','passage-label',side?'＋ Revised only':'− Original only'),node('mark','',text))
    body.append(line)
   }
  }
 }
 const note=node('div','missing','No matching passage. Check this notice manually.')
 note.hidden=true
 paper.append(header(file,side),note,body)
 return {paper,body,note,refs}
}
export function createComparison(viewSources){
 let rules=[],files=[],values=[],filter='all',papers=[]
 const reader=$('reader'),picker=$('rule-picker')
 const peek=index=>{
  picker.value=String(index)
  const r=rules[index]
  const status=$('reader-status')
  status.replaceChildren()
  if(r){
   const {title,tone,detail,action}=assessment(r,values)
   status.append(node('span','signal '+tone,title),document.createTextNode(detail))
   $('reader-note').textContent=action
  }else{
   $('reader-note').textContent='Original only and Revised only mark exact text differences. Rewording can cause both. Check the context before treating them as rule changes.'
  }
  for(const {body,note,refs} of papers){
   const selected=new Set(refs[index])
   note.hidden=!r||selected.size>0
   body.classList.toggle('focused',!!r)
   for(const passage of refs.flat())passage.setAttribute('aria-pressed',String(selected.has(passage)))
  }
  for(const {body,refs} of papers){
   const match=refs[index]?.[0]
   body.scrollTop=match?match.offsetTop-Math.max(12,(body.clientHeight-match.offsetHeight)/2):0
  }
 }
 function open(index){
  if(!papers.length){
   const sources=files.map((file,side)=>sourceLines(file,rules,side))
   papers=files.map((file,side)=>makePaper(file,side,sources[side],sources[1-side],rules,peek))
   $('papers').replaceChildren(...papers.map(p=>p.paper))
   picker.replaceChildren(new Option('All passages','-1'),...rules.map(r=>new Option(r.label,String(r.i))))
  }
  reader.showModal()
  peek(index)
  picker.focus({preventScroll:true})
 }
 $('view-pages').onclick=()=>{
  const r=rules[Number(picker.value)]
  const entries=files.flatMap((file,i)=>{
   const proof=r&&(i?r.after:r.before).evidence
   return (proof?.length?proof:[{page:1,quote:''}]).map(p=>({file,page:p.page,text:p.quote,role:sideNames[i]}))
  })
  viewSources(r?.label||'Both notices',entries)
 }
 $('full-text').onclick=()=>open(-1)
 $('close-reader').onclick=()=>reader.close()
 picker.onchange=()=>peek(Number(picker.value))
 $('prev-rule').onclick=()=>peek(Number(picker.value)<=0?rules.length-1:Number(picker.value)-1)
 $('next-rule').onclick=()=>peek((Number(picker.value)+1)%rules.length)
 function renderRows(){
  const rows=$('rows')
  const head=node('div','compare-row table-head')
  head.append(node('small','','Requirement'),header(files[0],0),header(files[1],1),node('small','','My impact'))
  rows.replaceChildren(head)
  for(const r of rules)if(filter==='all'||classification(r)===filter)rows.append(row(r,files,values,open))
  for(const b of $('filters').children)b.setAttribute('aria-pressed',String(b.dataset.kind===filter))
 }
 function clear(){
  papers=[];files=[];rules=[];values=[]
  $('papers').replaceChildren()
  $('rows').replaceChildren()
  $('filters').replaceChildren()
 }
 return {clear,
  load(data,notices){
   clear()
   rules=data;files=notices;filter='all'
   const count=rules.filter(r=>r.state==='Changed').length
   $('count').textContent=count+' confirmed change'+(count===1?'':'s')
   const review=rules.filter(r=>classification(r)==='review').length
   $('comparison-note').textContent=review?review+' field'+(review===1?' needs':'s need')+' review. Missing text alone cannot confirm a change.':'Select a requirement to highlight the evidence in both notices.'
   for(const [kind,label] of Object.entries({all:'All',...codes})){
    const n=kind==='all'?rules.length:rules.filter(r=>classification(r)===kind).length
    const chip=node('button','filter '+kind,label+'  '+n)
    chip.disabled=n===0
    chip.dataset.kind=kind
    chip.onclick=()=>{filter=kind;renderRows()}
    $('filters').append(chip)
   }
  },
  update(profile){
   values=profile
   renderRows()
  }
 }
}
