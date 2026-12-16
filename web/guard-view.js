import {viewSources} from './annotations.js'
import {format} from './rules.mjs'

const sample=[
 ['original.txt','Northbank Student Grant\nMinimum marks: 60%\nMaximum family income: INR 300000\nBonafide certificate: Optional\nApplication deadline: 30 Dec 2026'],
 ['current.txt','Northbank Student Grant\nMinimum marks: 70%\nMaximum family income: INR 250000\nBonafide certificate: Required\nApplication deadline: 24 Dec 2026\nAcademic year: 2026-27\nRequired fields: Full name, DOB, mobile, email, college, declaration\nRequired documents: Marksheet, income certificate, bonafide certificate, identity proof'],
 ['application.txt','Full name: Mira Rao\nDOB: 2005-05-14\nEmail: mira@example\nMobile: 9876543210\nCollege: Northbank College\nAcademic marks: 78%\nFamily income: INR 220000\nBonafide certificate: Missing\nDeclaration: Unchecked'],
 ['marksheet.txt','Academic marksheet\nStudent name: Mira K Rao\nCollege: Northbank College\nPercentage: 76%'],
 ['income.txt','Income certificate\nName: Mira Rao\nAnnual income: 240000\nIssued on: 2025-09-01\nValid until: 2026-09-01'],
 ['identity.txt','Identity document\nName: Mira Rao\nDate of birth: 14 May 2005']
]
export function examples(full){
 return sample.map(([name,text],i)=>[i,new File([text],name,{type:'text/plain'})]).slice(full?0:1)
}

export function correctedExamples(){
 const revised=sample[2][1].replace('mira@example','mira@example.org').replace('78%','76%')
  .replace('220000','240000').replace('Missing','Available').replace('Unchecked','Accepted')
 return [[2,new File([revised],'corrected-application.txt',{type:'text/plain'})],
  [6,new File(['Bonafide certificate\nName: Mira Rao\nCollege: Northbank College\nAcademic year: 2026-27'],'bonafide.txt',{type:'text/plain'})]]
}
function el(tag,cls,text){
 const node=document.createElement(tag)
 node.className=cls
 if(text!=null)node.textContent=text
 return node
}
const groupNames={form:'Form fields',match:'Consistency',docs:'Documents',rules:'Eligibility',dates:'Validity'}
const status={pass:'Passed',review:'Review',fail:'Action required'}
function finding(row,index,files){
 const card=el('article','finding '+row.state)
 card.id='finding-'+index
 card.tabIndex=-1
 const head=el('div','bar')
 head.append(el('strong','',row.title),el('span','badge',(row.state==='review'?'Review · ':'')+row.label))
 card.append(head)
 if(row.display){
  const grid=el('div','values')
  for(const entry of row.display){
   const cell=el('div','')
   cell.append(el('div','hint',entry.name),el('strong','',entry.value))
   grid.append(cell)
  }
  card.append(grid)
 }
 card.append(el('p','',row.note))
 if(row.proof.length){
  const evidence=el('details','citations')
  evidence.append(el('summary','','Source evidence · '+row.proof.length))
  const entries=row.proof.map(p=>({...p,file:files[p.slot],role:p.slot===1?'Notice':p.slot===2?'Form':'Attachment '+(p.slot-2)}))
  if(row.state!=='pass'){
   const jump=el('button','source-link','View on page ↗')
   jump.onclick=()=>viewSources(row.title,entries)
   card.append(jump)
  }
  for(const [i,source] of row.proof.entries()){
   const line=el('div','')
   line.append(el('b','',source.file+' · p. '+source.page),el('div','',source.text))
   const open=el('button','source-link','Open page ↗')
   open.onclick=()=>viewSources(row.title,entries,i)
   line.append(open)
   evidence.append(line)
  }
  card.append(evidence)
 }
 return card
}
export function dashboard(report,notice,application,full,files){
 const body=document.getElementById('guard-body')
 document.getElementById('guard-source').textContent=application.name+' · Checked against '+notice.name+' · '+format(3,report.now)
 const failures=report.rows.filter(r=>r.state==='fail').length
 const reviews=report.rows.filter(r=>r.state==='review').length
 const state=failures?'fail':reviews?'review':'pass'
 const banner=el('div','guard-banner '+state)
 banner.append(el('small','','FORMGUARD'),el('h3','',state==='pass'?'No issues detected in supported checks':status[state]),
  el('div','',failures+' to fix · '+reviews+' to review'))
 const note=el('p','hint','Checks use the uploaded form. '+(full?'Changes to your impact profile or simulator stay separate. ':'')+'Confirm every requirement with the issuer. These checks cannot authenticate files, verify signatures or approve eligibility.')
 const links=el('div','metrics')
 const groups=el('div','findings')
 for(const [key,name] of Object.entries(groupNames)){
  const rows=report.rows.filter(r=>r.group===key)
  const passed=rows.filter(r=>r.state==='pass').length
  const metric=el('button','metric')
  const heading=el('h3','',name)
  heading.tabIndex=-1
  metric.append(el('span','',name),el('b','',passed+' / '+rows.length),el('span','','checks passed'))
  metric.onclick=()=>{heading.focus();heading.scrollIntoView({block:'start'})}
  links.append(metric)
  groups.append(heading,...rows.map(row=>finding(row,report.rows.indexOf(row),files)))
 }
 const plan=el('section','repair')
 if(report.tasks.length&&full){
  const button=el('button','outline','Open correction checklist →')
  button.onclick=()=>{
   document.querySelectorAll('nav button')[2].click()
   document.querySelector('[aria-controls="checklist"]').click()
  }
  plan.append(button)
 }else if(report.tasks.length){
  const counter=el('span','hint')
  const bar=el('div','bar')
  bar.append(el('h3','','Correction checklist'),counter)
  plan.append(bar,el('p','hint','Tick actions as you work. Replace the corrected files and run the check again to update the results.'))
  function progress(){counter.textContent=plan.querySelectorAll(':checked').length+' of '+report.tasks.length+' done in this view'}
  for(const task of report.tasks){
   const label=el('label','')
   const tick=el('input','')
   tick.type='checkbox'
   tick.onchange=progress
   const copy=el('span','')
   copy.append(el('b','',task.title),el('span','',task.note))
   label.append(tick,copy)
   plan.append(label)
  }
  progress()
 }
 body.replaceChildren(banner,note,links,plan,groups)
}
