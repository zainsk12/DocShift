const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export const labels=['Minimum marks','Maximum family income','Bonafide certificate','Application deadline']
export const profileLabels=['Academic marks','Family income','Bonafide certificate']
function parse(i,s,profile){
 if(i===0 && /^\d{1,3}(\.\d+)?\s*%$/.test(s)){
  const n=parseFloat(s)
  if(n<=100)return n
 }
 if(i===1 && /^(?:(?:INR|₹|Rs\.?)\s*)?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d\d)+,\d{3})$/i.test(s)){
  const n=Number(s.replace(/\D/g,''))
  if(Number.isSafeInteger(n))return n
 }
 if(i===2){
  const options=profile?['Missing','Available']:['Optional','Required']
  return options.find(v=>v.toLowerCase()===s.toLowerCase())
 }
 if(i===3){
  const m=s.match(/^(\d{1,2}) ([a-z]{3}) (20\d\d)$/i)
  if(!m)return
  const month=months.findIndex(a=>a.toLowerCase()===m[2].toLowerCase())
  const date=Date.UTC(+m[3],month,+m[1])
  if(month>=0&&+m[1]>0&&new Date(date).getUTCMonth()===month)return date
 }
}
export function extract(pages,profile=false){
 return (profile?profileLabels:labels).map((key,i)=>{
  const evidence=[]
  for(const {page,text} of pages)for(const line of text.split('\n')){
   const quote=line.trim().replace(/\s+/g,' ')
   const match=quote.match(new RegExp('^(?:\\d+[.)]?\\s+)?'+key+'\\s*:\\s*(.*)$','i'))
   if(match)evidence.push({quote,page,value:parse(i,match[1],profile)})
  }
  return {evidence,value:evidence.length===1?evidence[0].value:undefined}
 })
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
export function impact({i,state,before,after,days},v){
 if(state==='Needs review')return ['Needs review','Check both notices. A field is missing, repeated or unsupported.']
 if(i===3)return days?['Date changed',Math.abs(days)+' day'+(Math.abs(days)===1?'':'s')+(days<0?' earlier':' later')+'. Plan to submit by '+format(i,after.value)+'.']:['Unchanged','Submit by '+format(i,after.value)+'.']
 if(v==null)return ['Needs review','Complete this field in your profile.']
 const meets=r=>i===0?v>=r:i===1?v<=r:r==='Optional'||v==='Available'
 const old=meets(before.value),now=meets(after.value)
 const title=now?(old?'Still meets':'Resolved'):(old?'New issue':'Existing issue')
 const advice=['Check the marks threshold and any official exceptions.','Review the income limit with the grant office.','Request a bonafide certificate from your college.']
 return [title,now?(i===2&&after.value==='Required'?'Include your certificate.':'Meets the revised rule.'):advice[i]]
}
