import P from '../backend/patterns.json' with {type:'json'}
export const labels=['Minimum marks','Maximum family income','Bonafide certificate','Application deadline']
export const profileLabels=['Academic marks','Family income','Bonafide certificate']
const prefix=new RegExp(P.prefix)
const separator=new RegExp(P.sep)
const money=new RegExp(P.income), marks=new RegExp(P.marks), date=new RegExp(P.date)
const compile=patterns=>patterns.map(p=>new RegExp('^'+p+'(?=$|[ :=|–—-])'))
const noticePatterns=compile(P.notice), profilePatterns=compile(P.profile)

function parse(i,s,profile){
 if(i===0){
  const m=s.match(marks)
  if(m&&+m[1]<=100)return +m[1]
 }
 if(i===1){
  const m=s.match(money)
  if(!m)return
  const zeros=({k:3,l:5,c:7})[m[3]?.[0]]??0
  const fraction=m[2]||''
  if(/[1-9]/.test(fraction.slice(zeros)))return
  const n=Number(m[1].replaceAll(',','')+fraction.slice(0,zeros).padEnd(zeros,'0'))
  if(Number.isSafeInteger(n))return n
 }
 if(i===2)return Object.entries(profile?P.profileCert:P.cert).find(([,words])=>words.includes(s))?.[0]
 if(i===3){
  const m=s.match(date)
  if(!m)return
  const name=m[2]||m[4]
  const day=+(m[1]||m[5]||m[9]||m[10]),year=+(m[3]||m[6]||m[7]||m[12])
  const month=name?1+P.months.findIndex(x=>[x,x.slice(0,3)].includes(name==='sept'?'sep':name)):+(m[8]||m[11])
  if(m[10]&&day<=12&&day!==month)return
  const time=Date.UTC(year,month-1,day)
  if(month>=1&&month<=12&&day>0&&new Date(time).getUTCMonth()===month-1)return time
 }
}

export function extract(pages,profile=false){
 const patterns=profile?profilePatterns:noticePatterns
 const fields=patterns.map(()=>({evidence:[]}))
 for(const {page,text} of pages){
  const lines=text.split(/[\r\n;]+/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean)
  for(const [n,line] of lines.entries()){
   const clean=line.toLowerCase().replace(prefix,'')
   if(clean.length>1000)continue
   for(const [i,pattern] of patterns.entries()){
    const head=clean.match(pattern)
    if(!head)continue
    let quote=line, raw=clean.slice(head[0].length).replace(separator,'')
    const read=s=>parse(i,s.replace(/[.]$/,'').trim(),profile)
    let value=read(raw)
    if(value==null&&lines[n+1]&&lines[n+1].length<200){
     const joined=read((raw+' '+lines[n+1].toLowerCase()).trim())
     if(joined!=null){value=joined;quote+=' '+lines[n+1]}
    }
    const f=fields[i]
    f.evidence.push({quote,page})
    f.value=f.evidence.length===1?value:undefined
    break
   }
  }
 }
 return fields
}
export function format(i,v){
 if(v==null)return 'Review'
 if(i===0)return v+'%'
 if(i===1)return '₹'+v.toLocaleString('en-IN')
 if(i===3)return new Date(v).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
 return v
}
export function compare(a,b){
 return labels.map((label,i)=>{
  const before=a[i],after=b[i],x=before.value,y=after.value
  const state=x==null||y==null?'Needs review':x===y?'Unchanged':'Changed'
  const days=i===3&&state==='Changed'?(y-x)/86400000:0
  return {label,i,before,after,state,days}
 })
}
export function meetsRule(i,value,threshold){
 if(value==null||threshold==null)return null
 return i===0?value>=threshold:i===1?value<=threshold:threshold==='Optional'||value==='Available'
}
export function impact({i,state,before,after,days},v){
 if(state==='Needs review')return ['Needs review','Check both notices. A field is missing, repeated or unsupported.']
 if(i===3)return days?['Date changed',Math.abs(days)+' day'+(Math.abs(days)===1?'':'s')+(days<0?' earlier':' later')+'. Plan to submit by '+format(i,after.value)+'.']:['Unchanged','Submit by '+format(i,after.value)+'.']
 if(v==null)return ['Needs review','Complete this field in your profile.']
 const old=meetsRule(i,v,before.value),now=meetsRule(i,v,after.value)
 const title=now?(old?'Still meets':'Resolved'):(old?'New issue':'Existing issue')
 const advice=['Check the marks threshold and any official exceptions.','Review the income limit with the grant office.','Request a bonafide certificate from your college.']
 return [title,now?(i===2&&after.value==='Required'?'Include your certificate.':'Meets the revised rule.'):advice[i]]
}
