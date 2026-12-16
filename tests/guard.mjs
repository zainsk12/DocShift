import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {audit,formFields,profileData,identify,widgetLines} from '../web/guard.mjs'

const doc=(text,name='source.txt')=>({name,pages:[{text,page:1}]})
const notice=doc('Minimum marks: 70%\nMaximum family income: ₹2.5 lakh\nBonafide certificate: Required\nApplication deadline: 24 Dec 2026\nRequired fields: DOB, mobile, email, declaration, District\nAcademic year: 2026-27\nRequired documents: Marksheet, income certificate, bonafide certificate')
const form=doc('Name: Mira Rao\nDOB (DD/MM/YYYY): 04/05/2004\nMobile: +91 99887 76655\nEmail: mira@example.org\nDeclaration: yes\nDistrict: Nashik\nMarks: 70\nFamily income: 250000\nCollege: Modern College\nBonafide certificate: Attached')
const attachments=[
 doc('Marksheet\nName: Mira Rao\nMarks: 70%','grades'),
 doc('Income Certificate\nName: Mira Rao\nAnnual income: INR 2,50,000\nValid until: 2026-12-24','income'),
 doc('Bonafide certificate\nName: Mira Rao\nAcademic year: 2026-27\nCollege: Modern College','college')
]
const now=Date.UTC(2026,11,16)
const run=(application=form,docs=attachments,source=notice)=>audit(source,application,docs,now)
const report=run()
assert.deepEqual(report.tasks,[])
assert.deepEqual(profileData(form).map(f=>f.value),[70,250000,'Available'])
assert.equal(identify(attachments[2]),'bonafide')
assert.equal(profileData(doc('Marks obtained: 380\nTotal marks: 500'))[0].value,76)
assert.ok(run(form,attachments,doc('Mandatory questions:\n1. District\n2. Student ID\nApplication deadline: 24 Dec 2026')).tasks.some(t=>t.title==='student id · Missing'))
const invalid=run(doc('Name: Mira\nDOB: 31 Feb 2004\nMobile: 123\nEmail: z@wrong\nMarks: 108%\nIncome: -1\n[ ] Declaration\nQuestion 1 *:\nCollege: MIT\nCollege: Other\nMarks obtained: 400\nTotal marks: 500'))
for(const field of ['Email','Date of birth','Mobile number','Declaration','Academic marks','question 1','district','Academic totals']){
 assert.ok(invalid.rows.some(r=>r.title===field&&r.state==='fail'),field)
}
assert.ok(invalid.rows.some(r=>r.label==='Repeated'))
assert.equal(formFields(doc("Student Name: Mira\nDate of birth: 04/05/2004")).name.raw,'Mira')
const problem=run(form,[doc('Income certificate\nName: Mira K Rao\nFamily income: ₹3 lakh\nExpiry date: 2026-12-15')])
for(const label of ['Similar','Mismatch','Expired','Missing'])assert.ok(problem.rows.some(r=>r.label===label),label)
const mismatch=problem.rows.find(r=>r.label==='Mismatch')
assert.equal(mismatch.proof.length,2)
assert.equal(mismatch.proof[1].page,1)
function checkDate(text,condition=''){
 const result=run(form,[doc('Income certificate\nName: Mira Rao\n'+text)],doc('Application deadline: 24 Dec 2026\n'+condition))
 return result.rows.find(r=>r.group==='dates')
}
assert.equal(checkDate('Issued on: 2026-12-17').state,'fail')
assert.equal(checkDate('Expiry date: 2026-12-19').state,'review')
assert.equal(checkDate('Valid until: 2026-12-19','Income certificate must be valid through the deadline').state,'fail')
assert.equal(checkDate('Issue date: 2026-05-01','Income certificate must be issued after 1 Jun 2026').state,'fail')
assert.equal(checkDate('Issued on: 2026-06-16','Income certificate must be no older than 6 months').state,'pass')
assert.equal(checkDate('Issued on: 2026-06-15','Income certificate must be no older than 6 months').state,'fail')
assert.equal(checkDate('Valid till: 02/03/2027').state,'review')
assert.equal(checkDate('Valid till: 2026-12-24').state,'pass')
assert.ok(run(form,[doc('Bonafide certificate\nAcademic year: 2025-26')]).rows.some(r=>r.note.includes('requested academic year')))
const list=run(form,[],doc('Required documents:\n1. Income certificate\n2. Domicile certificate (optional)\n3. Caste certificate if applicable\n4. Passport-size photograph\n5. Signed declaration'))
assert.deepEqual(list.rows.filter(r=>r.group==='docs').map(r=>r.label),['Missing','Optional','Verify rule','Missing','Missing'])
assert.match(widgetLines([{subtype:'Widget',fieldType:'Btn',checkBox:true,fieldName:'Declaration',fieldValue:'Off'}],''),/unchecked/)
console.log('Validation, conflicts, proof, required files, date boundaries and conditional requirements passed')

// Minimal interactive PDF with a required text field.
function pdfForm(){
 const objects=['<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [4 0 R] >> >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Annots [4 0 R] >>',
  '<< /Type /Annot /Subtype /Widget /Rect [10 200 300 250] /FT /Tx /T (FullName) /V (Mira Rao) /Ff 2 /P 3 0 R >>']
 let data='%PDF-1.4\n',xref='xref\n0 5\n0000000000 65535 f \n'
 objects.forEach((obj,i)=>{
  xref+=String(data.length).padStart(10,'0')+' 00000 n \n'
  data+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
 })
 return Buffer.from(data+xref+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF','latin1')
}
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(7000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await p.goto(pathToFileURL('web/index.html').href)
 await p.context().setOffline(true)
 const click=s=>p.locator(s).first().click()
 const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await click('#guard-demo')
 await p.waitForSelector('#guard:visible')
 assert.equal(await p.locator('.metric').count(),5)
 assert.match(await p.innerText('#guard-body'),/Mismatch/)
 await click('.repair input')
 assert.match(await p.innerText('.repair .hint'),/^1 of/)
 await click('.citations summary')
 assert.match(await p.innerText('.citations >> nth=0'),/application.txt/)
 await p.pdf({path:'node_modules/guard.pdf',format:'A4'})
 await p.setViewportSize({width:360,height:760})
 await fits()
 await click('#guard-edit')
 await fits()
 assert.equal(await p.locator('#file0').count(),0)
 await click('#support-list .remove')
 assert.ok(await p.locator('nav button').last().isDisabled())
 const put=async(i,name,buffer,mimeType='text/plain')=>{
  await p.setInputFiles('#file'+i,{name,mimeType,buffer})
  await p.waitForFunction(([i,name])=>document.querySelector('#file'+i)?.parentElement.querySelector('.drop').textContent.includes(name),[i,name])
 }
 await put(2,'form.pdf',pdfForm(),'application/pdf')
 await click('#compare')
 assert.match(await p.innerText('#guard-body'),/Mira Rao/)
 await click('#guard-edit')
 await put(2,'safe.txt',Buffer.from('Full name: <img src=x>\nDeclaration: yes'))
 await p.locator('#support-list select').last().selectOption('photo')
 await put(5,'picture.png',await p.screenshot(),'image/png')
 await click('#compare')
 assert.equal(await p.locator('#guard img').count(),0)
 assert.match(await p.innerText('#guard-body'),/picture.png/)
 await click('#home')
 await click('#full-demo')
 await p.waitForSelector('#changes:visible')
 await fits()
 assert.equal(await p.textContent('#count'),'4 confirmed changes')
 await click('#next')
 assert.equal(await p.inputValue('#marks'),'78')
 await click('#open-guard')
 await fits()
 await click('.repair button')
 assert.match(await p.innerText('#tasks'),/Family income · Mismatch/)
 await click('#home')
 await click('#guard-start')
 assert.ok(await p.isDisabled('#compare'))
 assert.equal(await p.locator('.remove').count(),0)
 await click('#home')
 await click('#start')
 assert.equal(await p.locator('.slot').count(),3)
 assert.ok(await p.isHidden('#attachments'))
 assert.deepEqual(errors,[])
 console.log('Offline mode switching, form PDF, attachment edits, checklist, print and mobile layout passed')
}finally{await browser.close()}
