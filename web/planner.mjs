import {format, meetsRule} from './rules.mjs'

const $=id=>document.getElementById(id)
const storageKey='docshift.checklist.v1'
const compact=['Marks','Income','Certificate']
export function profileValues(fields){
 return fields.map((field,i)=>i===2?field.value||undefined:
  field.value&&field.validity.valid?field.valueAsNumber:undefined)
}

function outcome(rule,value){
 if(rule.state==='Needs review')return null
 return meetsRule(rule.i,value,rule.after.value)
}

function difference(rule,value){
 const ok=outcome(rule,value)
 if(ok==null)return rule.state==='Needs review'?'Verify the notice':'Enter a valid value'
 const limit=rule.after.value
 if(rule.i===2)return limit==='Optional'?'Optional':ok?'Ready to attach':'Certificate needed'
 if(value===limit)return rule.i===0?'Exactly at minimum':'Exactly at limit'
 const delta=Math.abs(value-limit)
 if(rule.i===1)return format(1,delta)+(ok?' below limit':' over limit')
 const points=Number(delta.toFixed(6))
 return (points||'<0.000001')+(points===1?' percentage point':' percentage points')+(ok?' above':' short')
}

export function tasksFor(rules,profile){
 const tasks=rules.slice(0,3).map((r,i)=>{
  const v=profile[i],ok=outcome(r,v)
  if(r.state==='Needs review')return {i,priority:0,title:'Verify the rule for '+compact[i].toLowerCase(),note:'Check both notices for missing, repeated or unclear wording.'}
  if(v==null)return {i,priority:0,title:'Complete your '+compact[i].toLowerCase()+' details',note:'Enter a valid value under Report to check this requirement.'}
  const title=[
   ok?'Check marks against your transcript':'Check the minimum marks and any exceptions',
   ok?'Check the income figure against your records':'Ask the grant office about the income limit',
   r.after.value==='Optional'?'Confirm the certificate is optional':ok?'Attach your bonafide certificate':'Request a bonafide certificate from your college'
  ][i]
  const note=i===2?'Revised rule · '+r.after.value+' / Your record · '+v:
   format(i,v)+' · '+difference(r,v)+' ('+format(i,r.after.value)+')'
  return {i,priority:ok?1:0,title,note}
 })
 const deadline=rules[3]
 const known=deadline.state!=='Needs review'
 const date=known?format(3,deadline.after.value):''
 const earlier=deadline.days<0
 tasks.push({i:3,priority:!known||earlier?0:1,
  title:known?'Confirm the closing time for '+date:'Verify the application deadline',
  note:known?(earlier?Math.abs(deadline.days)+' day'+(deadline.days===-1?'':'s')+' earlier. ':'')+'Check the time zone on the application portal.':'The notices could not be compared reliably. Check with the organizer.'})
 tasks.sort((a,b)=>a.priority-b.priority)
 tasks.push({i:4,priority:2,title:known?'Submit by '+date:'Submit by the verified deadline',
  note:'Resolve outstanding issues first. Save the submission receipt.'})
 return tasks
}

function element(tag,cls,text){
 const el=document.createElement(tag)
 el.className=cls
 el.textContent=text
 return el
}

async function digest(data){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)))
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}

export function applicationTools(){
 const viewButtons=[...$('views').children]
 const inputs=['test-marks','test-income','test-cert'].map($)
 const sliders=['marks-range','income-range'].map($)
 const remember=$('remember')
 let rules=[],profile=[],tasks=[],checked=new Set(),scope='',fingerprint='',revision=0
 let originalKey=null, corrections=[]

 function view(active){
  for(const b of viewButtons){
   $(b.getAttribute('aria-controls')).hidden=b!==active
   b.setAttribute('aria-pressed',String(b===active))
  }
  $('impact-title').textContent=['My application report','Application checklist','Eligibility simulator'][viewButtons.indexOf(active)]
 }
 for(const b of viewButtons)b.onclick=()=>view(b)

 function progress(){
  $('task-count').textContent=checked.size+'/'+tasks.length
  $('progress').max=tasks.length
  $('progress').value=checked.size
  $('progress-label').textContent=checked.size+' of '+tasks.length+' completed'
  $('reset-plan').disabled=!checked.size
  const issues=tasks.filter(t=>t.i<3&&t.priority===0).length
  const warnings=[]
  if(issues)warnings.push(issues+' profile '+(issues===1?'check needs':'checks need')+' attention.')
  if(corrections.length)warnings.push('Check the FormGuard findings against your uploaded application.')
  if(rules[3].state==='Needs review')warnings.push('Verify the deadline.')
  $('plan-notice').textContent=warnings.join(' ')||'All three profile checks meet the revised rules. Check the full notice before applying.'
 }
 function notice(message){
  $('storage-note').textContent=message
 }
 function persist(){
  if(!remember.checked||!fingerprint)return
  try{
   localStorage.setItem(storageKey,JSON.stringify({fingerprint,done:[...checked]}))
   $('forget').hidden=false
   notice('Saved for these documents and profile. Untick to remove. Only one checklist is saved at a time.')
  }catch{
   remember.checked=false
   notice('Saving unavailable. Your progress remains in this tab.')
  }
 }
 function forget(){
  try{
   localStorage.removeItem(storageKey)
   remember.checked=false
   $('forget').hidden=true
   notice('Saved progress deleted. Current ticks remain in this tab.')
  }catch{notice('Could not remove saved progress. Clear site data in your browser.')}
 }
 $('forget').onclick=forget
 remember.onchange=()=>remember.checked?persist():forget()
 $('reset-plan').onclick=()=>{checked.clear();renderTasks();persist()}
 $('print-plan').onclick=()=>window.print()

 // Scope saved ticks to this exact comparison. Never store source text, filenames or profile values.
 async function restore(){
  const token=++revision
  remember.disabled=true
  remember.checked=false
  fingerprint=''
  $('forget').hidden=true
  notice('Progress stays in this tab unless you choose to save it.')
  try{
   const documentKey=await scope
   if(!documentKey)throw Error('Unable to identify this document set')
   const key=await digest([documentKey,profile])
   if(token!==revision)return
   fingerprint=key
   const saved=JSON.parse(localStorage.getItem(storageKey)||'null')
   remember.disabled=false
   if(!saved)return
   $('forget').hidden=false
   if(saved.fingerprint!==key){
    notice('A different checklist is saved. Enabling this option will replace it.')
    return
   }
   if(!Array.isArray(saved.done))throw Error()
   remember.checked=true
   checked=new Set(saved.done.filter(id=>tasks.some(t=>t.i===id)))
   renderTasks()
   notice('Progress restored on this device. Untick to remove it.')
  }catch{
   if(token===revision)notice('Local saving unavailable. Progress stays in this tab.')
  }
 }
 function renderTasks(){
  $('tasks').replaceChildren(...tasks.map(task=>{
   const label=element('label','task','')
   const tick=document.createElement('input')
   tick.type='checkbox'
   tick.checked=checked.has(task.i)
   tick.dataset.task=task.i
   tick.onchange=()=>{
    if(tick.checked)checked.add(task.i)
    else checked.delete(task.i)
    progress()
    persist()
   }
   const text=element('span','task-copy','')
   text.append(element('b','',task.title),element('span','task-note',task.note))
   label.append(tick,text,element('span','priority level-'+task.priority,['Priority','Check','Final step'][task.priority]))
   return label
  }))
  progress()
 }
 function resetScenario(){
  inputs.forEach((input,i)=>input.value=profile[i]??'')
  const ceiling=rules[1].after.value
  sliders[1].max=Math.min(Number.MAX_SAFE_INTEGER,Math.max(100000,Math.ceil((ceiling??0)*1.5),profile[1]??0))
  simulate()
 }
 function simulate(){
  const hypothetical=profileValues(inputs)
  for(const [i,slider] of sliders.entries()){
   const v=hypothetical[i],rule=rules[i]
   const limit=rule.state==='Needs review'?null:rule.after.value
   if(i===1&&v!=null&&v>+slider.max)slider.max=v
   slider.value=v??limit??0
   slider.parentElement.classList.toggle('unset',v==null)
   const marker=slider.nextElementSibling
   marker.hidden=limit==null
   if(limit!=null)marker.style.left=(limit/Number(slider.max)*100)+'%'
   const caption=$(i===0?'marks-limit':'income-limit')
   caption.textContent=limit==null?'Threshold needs review':(i===0?'Minimum ':'Maximum ')+format(i,limit)
  }
  const totals=[0,0]
  const cards=rules.slice(0,3).map((r,i)=>{
   const card=element('div','scenario-card','')
   const title=element('h3','',r.label)
   const target=r.state==='Needs review'?'Verify rule':format(i,r.after.value)
   title.append(element('span','',target))
   card.append(title)
   const pair=element('div','pair','')
   for(const [j,v] of [profile[i],hypothetical[i]].entries()){
    const ok=outcome(r,v)
    if(ok)totals[j]++
    const cell=element('div','scenario-cell','')
    const result=ok==null?'Review':ok?'Meets':['Below minimum','Over limit','Missing'][i]
    cell.append(element('small','',j?'WHAT IF':'CURRENT'),
     element('b','',v==null?'Unknown':format(i,v)),
     element('span','signal '+(ok==null?'neutral':ok?'good':'risk'),result),
     element('span','gap',difference(r,v)))
    pair.append(cell)
   }
   card.append(pair)
   return card
  })
  $('scenarios').replaceChildren(...cards)
  const delta=totals[1]-totals[0]
  $('scenario-summary').replaceChildren(element('span','','Current · '+totals[0]+'/3 met'),
    element('strong','','What if · '+totals[1]+'/3 met'),
    element('span','',delta===0?'Same number met':Math.abs(delta)+(delta>0?' more met':' fewer met')))
 }
 for(const input of inputs)input.oninput=simulate
 sliders.forEach((slider,i)=>slider.oninput=()=>{inputs[i].value=slider.value;simulate()})
 $('sim-reset').onclick=resetScenario

 return {
  clear(){revision++;rules=[];profile=[];checked.clear();scope='';fingerprint='';originalKey=null},
  load(data,files,actions=[]){
   corrections=actions
   rules=data
   view(viewButtons[0])
   const fileKey=JSON.stringify(actions.length?[files.map(f=>[f?.pages,f?.kind]),actions]:files.map(f=>f?.pages))
   if(originalKey!==fileKey){
    originalKey=fileKey
    profile=[]
    checked.clear()
    scope=digest(fileKey).catch(()=>null)
   }
  },
  update(values){
   const changed=values.map((v,i)=>v!==profile[i])
   if(profile.length&&!changed.some(Boolean))return
   if(profile.length){
    changed.forEach((flag,i)=>{if(flag)checked.delete(i)})
    checked.delete(4)
   }
   profile=values
   tasks=tasksFor(rules,values)
   tasks.push(...corrections)
   tasks.sort((a,b)=>a.priority-b.priority)
   renderTasks()
   restore()
   resetScenario()
  }
 }
}
