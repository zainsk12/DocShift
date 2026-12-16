const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {zipSync,strToU8}=require('fflate')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const old=['Minimum percentage – 60 percent','Annual family income must not exceed','Rs. 3 lakh','Bona fide certificate is not required.','Last date to apply: December 30, 2026']
const revised='• Applicants must have secured at least 70% marks.\nIncome ceiling: ₹2.5 lakhs\nA bona fide certificate is mandatory.\nApply by 24th December 2026.'
const day=Date.UTC(2026,11,24)
const cases=[
 [require('node:fs').readFileSync('samples/revised-phrases.txt','utf8'),[70,250000,'Required',day]],
 [old.join('\n'),[60,300000,'Optional',day+6*86400000]],
 [revised,[70,250000,'Required',day]],
 ['Min. aggregate marks | 72.5%; Household income limit = 0.03 crore; Bonafide certificate: compulsory; Application closing date: 2026-12-24',[72.5,300000,'Required',day]],
 ['Minimum marks: 101%; Family income limit: 2,50,00; Bonafide certificate: maybe; Apply by 03/04/2027',[null,null,null,null]],
 ['Minimum marks: 60%\nMinimum percentage: 70%\nFamily income limit: 3 lakh per month\nApply by 31 February 2027',[null,null,null,null]],
 ['Marks required: 0%; Income limit: INR 2,50,000/-; Bona fide certificate: not mandatory; Last date for submission: 24/12/2026',[0,250000,'Optional',day]],
 ['Minimum marks: 55% for reserved categories; Annual family income must not exceed INR 300000 except category A; Deadline: 24 Dec 2026 or later',[null,null,null,null]]
]
async function run(){
 const {extract}=await import('../web/rules.mjs')
 const python=JSON.parse(execFileSync('python',['-X','utf8','-c',
  'import json,sys;sys.path.insert(0,"backend/docshift.zip");import lambda_function as l;print(json.dumps([list(l.extract([{"text":s,"page":1}]).values()) for s in json.load(sys.stdin)]))'
 ],{input:JSON.stringify(cases.map(([text])=>text))}))
 for(const [n,[text,values]] of cases.entries()){
  const fields=extract([{text,page:1}])
  assert.deepEqual(fields.map(f=>f.value??null),values,text)
  assert.deepEqual(fields.map(f=>({...f,value:f.value??null})),python[n])
 }
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
 try{
  const p=await browser.newPage()
  p.setDefaultTimeout(5000)
  await p.goto(pathToFileURL('web/index.html').href)
  await p.click('#start')
  async function upload(i,name,buffer){
   await p.setInputFiles('#file'+i,{name,mimeType:'application/octet-stream',buffer})
   await p.waitForFunction(([i,name])=>document.querySelectorAll('.drop')[i].innerText.includes(name)||document.querySelector('#alert').textContent,[i,name])
   assert.equal(await p.textContent('#alert'),'')
  }
  const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+old.map(s=>'<w:p><w:r><w:t>'+s+'</w:t></w:r></w:p>').join('')+'</w:body></w:document>'
  await upload(0,'old.docx',Buffer.from(zipSync({'word/document.xml':strToU8(xml)})))
  await upload(1,'new.txt',Buffer.from(revised))
  await upload(2,'student.txt',Buffer.from('Marks obtained: 68 percent\nAnnual household income: Rs 2.4 lakh\nBona fide certificate status: No'))
  await p.click('#compare')
  assert.equal(await p.textContent('#count'),'4 confirmed changes')
  await p.click('#next')
  assert.deepEqual(await p.locator('.tag').allTextContents(),['New issue','Still meets','New issue','Date changed'])
  assert.match(await p.textContent('#results'),/6 days earlier/)
  assert.doesNotMatch(await p.textContent('#results'),/Page 1/)
  console.log('Mixed format uploads and '+cases.length+' browser vs packaged Lambda comparisons passed')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
