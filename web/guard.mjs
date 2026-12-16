import {extract,format,meetsRule} from './rules.mjs'

const today=()=>{
 const d=new Date()
 return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
}
const clean=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const names={
 name:['Full name','name','applicant name',"applicant's name",'name of applicant','student name','name of student','candidate name'],
 dob:['Date of birth','dob','birth date','d.o.b.'],
 mobile:['Mobile number','mobile','phone','phone number','contact number','mobile no','mobile no.'],
 email:['Email','email address','email id','e-mail','e-mail address'],
 college:['College name','college','institution','institution name','name of institution','university','university name','institute name'],
 marks:['Academic marks','marks','percentage','academic percentage','marks secured','marks obtained','percentage scored','aggregate','aggregate percentage','aggregate marks','academic score','score','marks (%)','percentage (%)'],
 income:['Family income','annual income','annual family income','family annual income','annual household income','household income','yearly family income','family income (INR)'],
 cert:['Bonafide certificate','bona fide certificate','bonafide certificate status'],
 declaration:['Declaration','self declaration','applicant declaration','declaration accepted','consent'],
 year:['Academic year','session','academic session'],
 issued:['Issue date','date of issue','issued on','issued','valid from'],
 expiry:['Expiry date','valid until','valid till','valid through','expires on','expires','date of expiry','expiration date'],
 earned:['Total marks obtained','marks scored','obtained marks'],
 total:['Maximum marks','out of','total marks','full marks']
}
const aliases=new Map(Object.entries(names).flatMap(([key,list])=>list.map(name=>[clean(name),key])))
const required=/\*|\b(?:required|mandatory|compulsory)\b/i
const optional=/\b(?:optional|not (?:required|mandatory|compulsory))\b/i
const blank=/^(?:[-_.\s]*|n\/?a|none|null|select|not provided|unanswered|\[\s*\])$/i
const stripLabel=label=>label.replace(/^\d+[.)]\s*/,'').replace(/\b(?:mandatory|required|compulsory|optional)\b/gi,'').replace(/\bDD[./-]MM[./-]YYYY\b/gi,'').replace(/[()*]/g,'').trim()
const keyOf=label=>aliases.get(clean(stripLabel(label)))
const customKey=label=>'#'+clean(stripLabel(label))
const titleOf=k=>names[k]?.[0]||k.slice(1)
function lines(file){
 const result=[]
 for(const {text,page} of file.pages){
  for(const part of text.split(/[\r\n;]+/)){
   const line=part.trim().replace(/\s+/g,' ')
   if(line)result.push({text:line.slice(0,1000),page,file:file.name,slot:file.slot})
  }
 }
 return result
}
// Interpret simple named PDF widgets, including explicit unchecked declarations.
// Ignore scripts, actions, signatures and other widget content.
export function widgetLines(widgets,printed){
 const out=[]
 for(const w of widgets){
  if(w.subtype!=='Widget'||w.password||!['Tx','Ch','Btn'].includes(w.fieldType)||w.pushButton||w.radioButton)continue
  const label=(w.alternativeText||w.fieldName||'').split('.').pop().replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ')
  const k=keyOf(label)
  if(!k&&!w.required)continue
  const value=w.checkBox?(!w.fieldValue||w.fieldValue==='Off'?'unchecked':'checked'):String(w.fieldValue??'').replace(/[\r\n;]/g,' ')
  const field=(k?titleOf(k):label)+(w.required?' *':'')+': '+value
  if(!printed.includes(field))out.push(field)
 }
 return out.join('\n')
}

function splitField(text){
 const pair=text.match(/^(.{1,90}?)\s*(?:[:=|–—]|\s-\s)\s*(.*)$/)
 if(pair)return pair.slice(1)
 if(keyOf(text)||required.test(text)&&text.endsWith('*'))return [text,'']
 const words=text.split(' ')
 for(let n=Math.min(words.length-1,5);n>0;n--){
  const label=words.slice(0,n).join(' ')
  if(keyOf(label))return [label,words.slice(n).join(' ')]
 }
 return []
}
export function formFields(file,requested=new Map()){
 const rows=lines(file), fields=Object.create(null)
 const hasTotal=rows.some(row=>keyOf(splitField(row.text)[0]||'')==='total')
 for(const [i,row] of rows.entries()){
  const [label,value]=splitField(row.text.replace(/^(?:[•●▪*]\s+|\d+[.)]\s+)/,'').replace(/^\s*(\[[x ]?\]|☐|☑)\s+(declaration|consent)$/i,'$2: $1'))
  if(!label)continue
  // When a total is shown, marks obtained is a raw score.
  const key=hasTotal&&/^marks obtained$/i.test(stripLabel(label))?'earned':keyOf(label)||customKey(label)
  const must=(row.text.startsWith('*')||required.test(label))&&!optional.test(label)
  if(key.startsWith('#')&&!must&&!requested.has(key))continue
  let raw=value, source=row
  const next=rows[i+1]
  if(!raw&&next?.page===row.page&&!splitField(next.text).length&&!next.text.includes(':')&&!row.text.includes(':')){
   raw=next.text
   source={...row,text:row.text+' '+raw}
  }
  if(key==='dob'&&/dd[./-]mm[./-]yyyy/i.test(label))raw=raw.replace(/^(\d\d)[./-](\d\d)[./-](\d{4})$/,'$3-$2-$1')
  const field=fields[key]??={raw,must,optional:optional.test(label),proof:[]}
  field.proof.push(source)
  if(field.proof.length>1)field.raw=''
 }
 if(!fields.marks&&fields.earned&&fields.total){
  const n=valueOf('earned',fields.earned),total=valueOf('total',fields.total)
  if(total>0&&n<=total){
   const raw=Math.floor(100000000*n/total)/1000000+'%'
   const quote=[fields.earned,fields.total].map(f=>'p. '+f.proof[0].page+' · '+f.proof[0].text).join(' / ')
   fields.marks={raw,proof:[{...fields.earned.proof[0],text:quote+' → calculated '+raw}]}
  }
 }
 return fields
}
export function profileData(file){
 const fields=formFields(file)
 return ['marks','income','cert'].map(k=>({
  value:valueOf(k,fields[k]),evidence:(fields[k]?.proof||[]).map(r=>({page:r.page,quote:r.text}))
 }))
}
function dateValue(s){
 const m=s.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d\d)$/)
 const iso=s.trim().match(/^((?:19|20)\d\d)-(\d{2})-(\d{2})$/)
 if(!m&&!iso){
  // The notice parser supports written month names but limits years to 2000–2099.
  const century=/\b19\d\d\b/.test(s)
  const time=extract([{page:1,text:'Deadline: '+s.replace(/\b19(\d\d)\b/,'20$1')}])[3].value
  if(time==null)return
  const d=new Date(time)
  if(century)d.setUTCFullYear(d.getUTCFullYear()-100)
  return d.getUTCMonth()===new Date(time).getUTCMonth()?d.getTime():undefined
 }
 const [year,month,date]=iso?iso.slice(1).map(Number):[+m[3],+m[2],+m[1]]
 if(!iso&&date<=12&&date!==month&&month<=12)return
 const result=Date.UTC(year,month-1,date)
 if(date>0&&month>=1&&month<=12&&new Date(result).getUTCMonth()===month-1)return result
}
function valueOf(k,f){
 if(!f||f.proof.length!==1||blank.test(f.raw))return
 const v=f.raw.trim()
 switch(k){
  case 'name':case 'college':return /\p{L}/u.test(v)?clean(v):undefined
  case 'mobile':{
   const phone=v.replace(/[\s()-]/g,'')
   if(/^(?:\+?91)?[6-9]\d{9}$/.test(phone))return phone.slice(-10)
   return
  }
  case 'email':return /^[^\s@.]+(?:\.[^\s@.]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(v)?v.toLowerCase():undefined
  case 'declaration':return /^(?:yes|signed|accepted|checked|agreed|i agree|true|\[x\]|✓|☑)$/i.test(v)?true:undefined
  case 'dob':case 'issued':case 'expiry':return dateValue(v)
  case 'year':{
   const match=v.match(/^((?:19|20)\d\d)\s*[-/–]\s*(\d\d|\d{4})$/)
   if(match&&String(+match[1]+1).endsWith(match[2]))return +match[1]
   return
  }
  case 'earned':case 'total':return /^\d{1,7}$/.test(v)?+v:undefined
  case 'marks':case 'income':case 'cert':{
   const n=['marks','income','cert'].indexOf(k)
   const suffix=k==='marks'&&/^\d+(?:\.\d+)?$/.test(v)?'%':''
   if(/^[-−]/.test(v))return
   return extract([{text:titleOf(k)+': '+v+suffix,page:1}],true)[n].value
  }
  default:return v
 }
}
const tips={
 mobile:'Enter a ten-digit Indian mobile number, optionally prefixed with +91.',
 email:'Use a complete address such as student@example.org.',
 dob:'Check the birth date. Use YYYY-MM-DD or a written month.',
 marks:'Check the percentage. It must be between 0 and 100.',
 income:'Use a non-negative rupee amount or a value in lakh.',
 declaration:'Read the declaration and confirm it on the official form if you agree.',
 year:'Check the academic year, for example 2026–27.'
}
function validate(notice,form,rules,now,add){
 const requested=new Map()
 let inFields=false
 for(const row of notice){
  const list=row.text.match(/^(?:required|mandatory|compulsory) (?:application )?(?:fields|questions)\s*[:–-]?\s*(.*)$/i)
  if(list)inFields=!list[1]
  else if(/:|documents|attachments|deadline/i.test(row.text))inFields=false
  const entry=list?list[1]:inFields?row.text.replace(/^(?:[•●▪*–—-]|\d+[.)])\s*/,''):''
  for(const label of entry.split(/,|\band\b/i).slice(0,30)){
   if(label.trim()&&!optional.test(label))requested.set(keyOf(label.trim())||customKey(label),row)
  }
 }
 for(const [i,key] of ['marks','income'].entries()){
  if(rules[i].value!=null)requested.set(key,rules[i].proof[0])
 }
 const fields=formFields(form,requested)
 const check=new Set(['name','dob','mobile','email','declaration',...requested.keys(),...Object.keys(fields)])
 for(const k of check){
  const f=fields[k],proof=[...(f?.proof||[])]
  if(requested.has(k))proof.push(requested.get(k))
  const must=requested.has(k)||f?.must
  if(!must&&f?.optional&&!f.raw)continue
  const v=valueOf(k,f)
  let state='pass',label='Valid format',note='Check the spelling against your records.'
  if(f?.proof.length>1){
   state='review';label='Repeated';note='Resolve repeated entries before submitting.'
  }else if(!f||blank.test(f.raw)){
   state=must?'fail':'review';label=must?'Missing':'Not found'
   note=must?'Complete this required field.':'Confirm whether the form requires this entry.'
  }else if(v==null||k==='dob'&&v>=now){
   const uncertain=['year','issued','expiry','cert'].includes(k)||k==='dob'&&/^(0?[1-9]|1[0-2])[./-](0?[1-9]|1[0-2])[./-]\d{4}$/.test(f.raw)||k==='declaration'&&!/^(?:no|false|unchecked|unsigned|not accepted|☐)$/i.test(f.raw)
   state=uncertain?'review':'fail';label=uncertain?'Check value':'Invalid'
   note=tips[k]||'Check this entry against the original document.'
  }else{
   label=k==='declaration'?'Marked':'Present'
   note=f.raw
  }
  add('form',titleOf(k),state,label,note,proof)
 }
 const earned=valueOf('earned',fields.earned),total=valueOf('total',fields.total),marks=valueOf('marks',fields.marks)
 if(total!=null&&earned!=null){
  const ok=total>0&&earned<=total&&(!fields.marks||marks!=null&&Math.abs(100*earned/total-marks)<0.011)
  add('form','Academic totals',ok?'pass':'fail',ok?'Consistent':'Conflict',
   ok?'Obtained marks fit the total.':'Check the total, marks obtained and calculated percentage.',
   ['earned','total','marks'].flatMap(k=>fields[k]?.proof||[]))
 }
 return fields
}

export const types={
 marksheet:{label:'Marksheet',pattern:/\b(?:marks? ?sheets?|statement of marks|(?:academic )?transcripts?|grade cards?)\b/i,fields:['marks']},
 income:{label:'Income certificate',pattern:/\b(?:income (?:certificates?|proof)|proof of income)\b/i,fields:['income'],dated:true},
 bonafide:{label:'Bonafide certificate',pattern:/\bbona ?fide (?:student )?certificates?\b/i,fields:['college'],dated:true},
 domicile:{label:'Domicile certificate',pattern:/\b(?:domicile|residence) certificates?\b/i,dated:true},
 identity:{label:'Identity document',pattern:/\b(?:identity (?:document|card|proof)|photo id|id (?:card|proof)|aadhaar|aadhar|passport(?![ -](?:size|photo)))\b/i,fields:['dob']},
 photo:{label:'Passport photo',pattern:/\b(?:passport[ -](?:size[d]?[ -])?)?photo(?:graph)?s?\b(?! id)/i},
 declaration:{label:'Signed declaration',pattern:/\b(?:signed|self[ -]signed) declaration\b/i},
 caste:{label:'Caste certificate',pattern:/\bcaste certificate\b/i,dated:true},
 bank:{label:'Bank passbook',pattern:/\b(?:bank )?passbook\b/i}
}
const typeKeys=text=>Object.keys(types).filter(k=>types[k].pattern.test(text))
export function identify(doc){
 const rows=lines(doc).slice(0,8)
 for(const row of rows){
  const keys=typeKeys(row.text)
  if(keys.length===1&&!/[=:]/.test(row.text))return keys[0]
 }
 return ''
}
function near(a,b){
 const left=a.split(' '),right=b.split(' ')
 const common=left.some(token=>right.includes(token)&&token.length>1)
 const initials=words=>words.map(w=>w[0]).join('')
 if(common||initials(left)===b||initials(right)===a)return true
 if(Math.abs(a.length-b.length)>1)return false
 if(a.length<b.length)[a,b]=[b,a]
 let i=0
 while(i<b.length&&a[i]===b[i])i++
 return a.slice(i+1)===b.slice(i+(a.length===b.length?1:0))
}
function consistency(fields,docs,add){
 if(!docs.some(d=>!d.portrait))add('match','Supporting evidence','review','No files','Add supporting records to compare entries.',[])
 for(const k of ['name','dob','marks','income','college','year','mobile','email']){
  const expected=docs.filter(d=>!d.portrait&&(d.fields[k]||types[d.type]?.fields?.includes(k)||k==='name'&&d.type!=='declaration'))
  if(!expected.length||k==='year'&&!fields.year)continue
  const source=[fields[k],...expected.map(d=>d.fields[k])]
  const proof=source.flatMap(f=>f?.proof||[])
  const values=source.map(f=>valueOf(k,f))
  const unique=[...new Set(values.filter(v=>v!=null))]
  const missing=values.some(v=>v==null)
  const similar=['name','college'].includes(k)&&unique.length>1&&unique.every(v=>near(v,unique[0]))
  const conflict=unique.length>1&&!similar
  const review=missing||similar
  const note=conflict?'Resolve the conflicting entries using the original records.':similar?'Confirm spelling, initials and abbreviations.':
    missing?'Check unreadable or missing entries in '+[...(!fields[k]||values[0]==null?['the application']:[]),...expected.filter((d,i)=>values[i+1]==null).map(d=>d.name)].join(', ')+'.':'The labelled values agree.'
  const display=source.map((f,i)=>({name:i===0?'Application':expected[i-1].name,value:f?.raw||'Check source'}))
  add('match',titleOf(k),conflict?'fail':review?'review':'pass',conflict?'Mismatch':similar?'Similar':missing?'Incomplete':'Match',note,proof,display)
 }
 for(const d of docs){
  if(d.type==='bonafide'&&valueOf('cert',fields.cert)==='Missing')
   add('match','Bonafide status','review','Check form','A certificate was uploaded but the form reports it missing.',[...fields.cert.proof,...d.rows.slice(0,1)])
 }
}

function requirements(rows){
 const result=new Map()
 let inList=false
 for(const row of rows){
  const heading=/^(?:(?:required|mandatory|supporting) documents?|documents? (?:required|to (?:attach|upload|submit))|attachments?|enclosures?)\b/i.test(row.text)
  if(heading)inList=true
  else if(/^(?:deadline|application deadline|eligibility|instructions|notes?|required fields|important dates|academic year)\b/i.test(row.text))inList=false
  const directive=/\b(?:attach|provide|enclose|submit|upload|mandatory|required|compulsory|must (?:include|have|be)|needed)\b/i.test(row.text)
  const uncertain=/\b(if|unless|except|either|or|where applicable|only for)\b/i.test(row.text)
  const parts=row.text.replace(/^[•●▪*–—-]\s*|^\d+[.)]\s*/,'').split(/,|\band\b/i)
  const unknown=part=>part.replace(/^[^:]*:\s*/,'').trim()
  if(heading&&parts.some(part=>unknown(part)&&!typeKeys(part).length&&/:/.test(row.text))){
   result.set('unknown',{state:'review',proof:[...(result.get('unknown')?.proof||[]),row]})
  }
  const globalOption=parts.length===1||/^(optional|not required)/i.test(row.text)
  for(const part of parts){
   const keys=typeKeys(part)
   for(const type of keys){
    const opt=optional.test(part)||globalOption&&optional.test(row.text)
    if(!inList&&!directive&&!opt&&!uncertain&&!/:\s*yes$/i.test(row.text))continue
    const state=uncertain?'review':opt?'optional':'required'
    const previous=result.get(type)
    result.set(type,{state:previous&&previous.state!==state?'review':state,proof:[...(previous?.proof||[]),row]})
   }
  }
  if(!heading&&!typeKeys(row.text).length&&
    (inList||/\b(attach|enclose|upload|provide|submit)\b/i.test(row.text))){
   result.set('unknown',{state:'review',proof:[...(result.get('unknown')?.proof||[]),row]})
  }
 }
 return result
}
function completeness(rows,docs,add){
 const requiredDocs=requirements(rows)
 if(!requiredDocs.size)add('docs','Document list','review','Not found','Check the official list of attachments manually.',[])
 for(const [type,item] of requiredDocs){
  const found=docs.filter(d=>d.type===type)
  const label=types[type]?.label||'Other requirements'
  const proof=[...item.proof,...found.flatMap(d=>d.rows.slice(0,1))]
  if(item.state==='review'){
   add('docs',label,'review','Verify rule','Check these conditions or unrecognized entries against the notice.',proof)
  }else if(!found.length){
   const optional=item.state==='optional'
   add('docs',label,optional?'pass':'fail',optional?'Optional':'Missing',optional?'No attachment required.':'Add the required '+label.toLowerCase()+'.',proof)
  }else{
   const check=found.length>1||['photo','declaration'].includes(type)||found.some(d=>d.kind&&identify(d)!==type)
   add('docs',label,check?'review':'pass',found.length>1?'Multiple files':check?'Check file':'Provided',
    found.map(d=>d.name).join(', ')+(check?' · Verify the document type and contents manually.':''),proof)
  }
 }
 for(const doc of docs){
  if(!doc.type)add('docs',doc.name,'review','Unknown type','Select the document type or check this attachment manually.',doc.rows.slice(0,1),null,'extra/'+doc.identity)
  else if(!requiredDocs.has(doc.type))add('docs',doc.name,'review','Extra document','Check whether this '+types[doc.type].label.toLowerCase()+' is needed.',doc.rows.slice(0,1),null,'extra/'+doc.identity)
 }
}
function eligibility(rules,fields,docs,now,add){
 const labels=['Minimum marks','Maximum family income','Bonafide certificate','Application deadline']
 const keys=['marks','income','cert']
 for(const [i,rule] of rules.entries()){
  const f=fields[keys[i]],limit=rule.value
  let actual=valueOf(keys[i],f)
  const proof=[...rule.proof,...(f?.proof||[])]
  if(i===2&&actual==null){
   const cert=docs.find(d=>d.type==='bonafide'&&identify(d)==='bonafide')
   if(cert){actual='Available';proof.push(...cert.rows.slice(0,1))}
  }
  const ok=limit==null?null:i===3?limit>=now:i===2&&limit==='Optional'?true:meetsRule(i,actual,limit)
  const label=ok==null?'Unknown':i===3?(ok?(limit===now?'Due today':'Upcoming'):'Passed deadline'):ok?'Meets':'Outside rule'
  const action=ok==null?'Confirm the rule and application entry.':i===3?'Check the closing time and any extensions.':
   ok?'':i===2?'Obtain the required certificate.':'Check this limit and any official exceptions.'
  add('rules',labels[i],ok==null||i===3&&limit===now?'review':ok?'pass':'fail',label,
    'Notice · '+format(i,limit)+(i===3?'':' / Applicant · '+format(i,actual))+(action?' · '+action:''),proof)
 }
}

function validity(notice,docs,now,deadline,add){
 const target=Math.max(now,deadline??now)
 const year=formFields(notice).year
 const session=valueOf('year',year)
 const conditions=lines(notice)
 let checked=0
 for(const doc of docs){
  const {issued,expiry,year:academic}=doc.fields
  const start=valueOf('issued',issued),end=valueOf('expiry',expiry)
  if(doc.portrait)continue
  const clauses=conditions.filter(r=>typeKeys(r.text).includes(doc.type)&&/\b(valid|issued|older|current|academic year|expiry)\b/i.test(r.text))
  if(!types[doc.type]?.dated&&!issued&&!expiry&&!academic&&!clauses.length)continue
  checked++
  const proof=[...(issued?.proof||[]),...(expiry?.proof||[]),...clauses]
  const fail=[],review=[]
  if(issued&&start==null||expiry&&end==null)review.push('Check ambiguous or repeated dates.')
  if(start>now)fail.push('The issue date is in the future.')
  if(end<start)fail.push('Expiry precedes issue.')
  if(end<now)fail.push('Expired on '+format(3,end)+'. Obtain an updated document.')
  else if(end<target)review.push('Expires before the deadline. Confirm the intended submission date.')
  let scoped=false
  for(const row of clauses){
   const after=row.text.match(/\bissued (on or after|after|since)\s+(.+?)\.?$/i)
   const age=row.text.match(/\b(?:no older than |not older than |issued (?:within|in) (?:the )?(?:last |past )?)(\d{1,3}) (days?|months?|years?)\b/i)
   if(/\b(if|except|unless|or earlier)\b/i.test(row.text)){review.push('Check the conditional validity rule.');continue}
   if(after){
    scoped=true
    const cutoff=dateValue(after[2])
    if(start==null||cutoff==null)review.push('Confirm the issue date against the required cutoff.')
    else if(start<cutoff||start===cutoff&&after[1].toLowerCase()==='after')fail.push('Request a document meeting the issue date cutoff.')
   }else if(age){
    scoped=true
    const date=new Date(/\bdeadline\b/i.test(row.text)?target:now)
    const amount=+age[1]
    if(/^day/i.test(age[2]))date.setUTCDate(date.getUTCDate()-amount)
    else{
     const original=date.getUTCDate()
     date.setUTCMonth(date.getUTCMonth()-amount*(/^year/i.test(age[2])?12:1),1)
     const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()
     date.setUTCDate(Math.min(original,last))
    }
    if(start==null)review.push('Verify when this document was issued.')
    else if(start<date.getTime())fail.push('Request a newer document within the allowed age.')
   }else if(/\bvalid (?:through|until|on|at) (?:the )?(?:application )?deadline/i.test(row.text)){
    scoped=true
    if(end==null||deadline==null)review.push('Verify validity on the closing date.')
    else if(end<deadline)fail.push('Renew this document to cover the application deadline.')
   }else review.push('Check the stated validity condition manually.')
  }
  if(doc.type==='bonafide'&&year){
   scoped=true
   proof.push(...year.proof,...(academic?.proof||[]))
   const actual=valueOf('year',academic)
   if(session==null||actual==null)review.push('Confirm the required academic year.')
   else if(actual!==session)fail.push('Obtain a certificate for the requested academic year.')
  }
  if(end==null&&!scoped)review.push('No clear expiry date. Confirm the validity period with the issuer.')
  const state=fail.length?'fail':review.length?'review':'pass'
  add('dates',doc.name,state,end<now?'Expired':state==='fail'?'Date conflict':state==='review'?'Verify dates':'Within dates',
   [...fail,...review].join(' ')||(end!=null?'Valid through '+format(3,end)+'.':'Meets the stated date requirement.'),proof,null,'validity/'+doc.identity)
 }
 if(!checked)add('dates','Validity period','review','No dates checked','Confirm whether any document has a validity period.',[])
}
export function audit(notice,form,attachments,now=today()){
 const rows=[]
 // Slot references keep citations unambiguous even for identical filenames.
 notice={...notice,slot:1}
 form={...form,slot:2}
 function add(group,title,state,label,note,proof,display,key){
  const dependencies=group==='match'?proof.filter(p=>p.slot>=3).map(p=>docs[p.slot-3].identity):[]
  rows.push({group,title,state,label,note,proof,display,key,dependencies})
 }
 const rules=extract(notice.pages).map(r=>({...r,proof:r.evidence.map(e=>({file:notice.name,slot:1,page:e.page,text:e.quote}))}))
 const docs=attachments.map((d,i)=>{
  const file={...d,slot:i+3}
  const type=d.kind||identify(d)
  return {...file,type,identity:[type,d.trackingId??i].join('/'),fields:formFields(file),rows:lines(file)}
 })
 const source=lines(notice)
 const fields=validate(source,form,rules,now,add)
 consistency(fields,docs,add)
 completeness(source,docs,add)
 eligibility(rules,fields,docs,now,add)
 validity(notice,docs,now,rules[3].value,add)
 const tasks=rows.filter(r=>r.state!=='pass').map((r,index)=>({
  i:5+index,priority:r.state==='fail'?0:1,title:r.title+' · '+r.label,note:r.note
 })).sort((a,b)=>a.priority-b.priority)
 return {rows,tasks,now}
}
