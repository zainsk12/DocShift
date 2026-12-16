// Keep just the preceding check outcomes in memory. The source documents
// may be replaced, and a missing check is never proof of a correction.
const labels={resolved:'Resolved',open:'Still open',fresh:'New',unknown:'Not rechecked'}
const categories={match:'Consistency',docs:'Documents',form:'Form',dates:'Validity',rules:'Eligibility'}
export function snapshot(rows){
 return rows.map(({group,title,state,label,key,dependencies})=>({
  id:JSON.stringify([group,key??title]),group,title,state,label,dependencies
 }))
}
export function changes(previous,current){
 const before=new Map(previous.map(r=>[r.id,r]))
 const after=new Map(snapshot(current).map((r,index)=>[r.id,{...r,index}]))
 const entries=[]
 for(const id of new Set([...before.keys(),...after.keys()])){
  const a=before.get(id),b=after.get(id)
  const prior=a&&a.state!=='pass',issue=b&&b.state!=='pass'
  if(!prior&&!issue)continue
  const lost=a?.dependencies?.some(d=>!b?.dependencies?.includes(d))
  const status=!prior?'fresh':!b?'unknown':issue?'open':lost?'unknown':'resolved'
  entries.push({status,prior:a,current:b})
 }
 return entries
}
const node=(tag,cls,text)=>{
 const n=document.createElement(tag)
 n.className=cls
 if(text!=null)n.textContent=text
 return n
}
export function renderChanges(previous,rows){
 const section=document.getElementById('revision-results')
 section.replaceChildren()
 section.hidden=!previous
 if(!previous)return
 const entries=changes(previous,rows)
 section.append(node('small','','CORRECTION TRACKING'),node('h3','','What changed since your last check?'))
 const counts=node('div','revision-counts')
 for(const [key,label] of Object.entries(labels)){
  const n=entries.filter(r=>r.status===key).length
  counts.append(node('span',key,n+' '+label.toLowerCase()))
 }
 section.append(counts)
 if(!entries.length){section.append(node('p','','Both checks passed all supported tests.'));return}
 const table=node('div','history')
 const head=node('div','history-row history-heading')
 for(const text of ['Check','Previous','Current','Progress'])head.append(node('b','',text))
 table.append(head)
 for(const {prior:a,current:b,status} of entries){
  const row=node('div','history-row')
  const check=b||a
  const name=node(b?'button':'span','history-name',check.title)
  name.prepend(node('span','hint',categories[check.group]))
  if(b)name.onclick=()=>{
   const target=document.getElementById('finding-'+b.index)
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'center'})
  }
  row.append(name)
  for(const [title,value] of [['Previous',a],['Current',b]]){
   const cell=node('div','',value?.label||'No result')
   cell.prepend(node('span','mobile-label',title))
   row.append(cell)
  }
  row.append(node('strong',status,labels[status]))
  table.append(row)
 }
 section.append(table,node('p','hint','Select a check to inspect its current evidence. Missing checks or lost supporting evidence cannot confirm a fix.'))
}
