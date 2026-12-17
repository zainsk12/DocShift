import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import {preparePages} from '../pages.mjs'
const dir=mkdtempSync('node_modules/pages-test-')
const base='https://example.execute-api.ap-south-1.amazonaws.com/'
const lambdaBase='https://example.lambda-url.ap-south-1.on.aws/'
assert.equal(preparePages(lambdaBase,dir),lambdaBase+'compare')
assert.throws(()=>preparePages(base+'stage',dir))
assert.throws(()=>preparePages('https://example.org',dir))
assert.equal(preparePages(base,dir),base+'compare')
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(6000)
 const origin='https://zainsk12.github.io'
 let calls=0, demoCalls=0, demoAvailable=true
 await page.route('**/*',async route=>{
  const r=route.request(), u=new URL(r.url())
  if(u.origin===origin && u.pathname.startsWith('/DocShift/')){
   const file=u.pathname.slice(10)||'index.html'
   if(['index.html','style.css','app.bundle.js','ocr.bundle.js'].includes(file))return route.fulfill({path:dir+'/'+file})
  }
  if(r.url()===base+'demo'&&r.method()==='GET'){
   demoCalls++
   const headers={'access-control-allow-origin':origin}
   if(!demoAvailable)return route.fulfill({status:502,headers,body:''})
   const files=['original.pdf','revised.pdf'].map((name,index)=>({
    name,contentType:'application/pdf',
    // Reverse the fixture contents to prove comparison uses fetched bytes.
    base64:readFileSync(index?'samples/original.pdf':'samples/revised.pdf').toString('base64')
   }))
   return route.fulfill({json:{files},headers})
  }
  if(r.url()!==base+'compare'||r.method()!=='POST')return route.abort()
  calls++
  const event=JSON.parse(readFileSync('backend/event.json','utf8'))
  event.body=r.postData()
  assert.doesNotMatch(event.body,/68%|A17|240000|220000|Mira|example@|9876543210|78%|76%|2005/)
  const output=execFileSync('python',['-X','utf8','-c','import json,sys;from backend.lambda_function import lambda_handler;print(json.dumps(lambda_handler(json.load(sys.stdin),None)))'],{input:JSON.stringify(event)})
  const response=JSON.parse(output)
  return route.fulfill({status:response.statusCode,body:response.body,headers:{...response.headers,'access-control-allow-origin':origin}})
 })
 await page.goto(origin+'/DocShift/')
 assert.equal(await page.textContent('.privacy'),'Cloud comparison')
 await page.click('#guard-demo')
 await page.waitForSelector('#guard:visible')
 assert.equal(calls,0)
 await page.click('#home')
 await page.click('#full-demo')
 await page.waitForSelector('#changes:visible')
 assert.equal(calls,1)
 await page.click('nav button:last-child')
 assert.match(await page.innerText('#guard'),/Mismatch/)
 await page.click('#track')
 await page.click('#try-fix')
 await page.waitForSelector('#revision-results:visible')
 assert.equal(calls,1,'Rechecking a form should reuse the notice comparison')
 await page.locator('.finding.review .source-link').first().click()
 await page.selectOption('#source-picker','1')
 await page.waitForSelector('#page-frame mark')
 assert.match(await page.innerText('#page-quote'),/Mira K Rao/)
 assert.equal(calls,1,'Showing evidence should not contact the comparison API')
 await page.click('#close-page')
 await page.click('#home')
 await page.click('.demo')
 await page.click('#next')
 assert.equal(calls,2)
 assert.equal(demoCalls,1)
 assert.equal(await page.locator('.tag').first().textContent(),'Resolved')
 demoAvailable=false
 await page.click('#home')
 await page.click('.demo')
 await page.click('#next')
 assert.equal(calls,3)
 assert.equal(demoCalls,2)
 assert.equal(await page.locator('.tag').first().textContent(),'New issue')
 page.setDefaultTimeout(30000)
 await page.click('nav button')
 await page.setInputFiles('#file1','samples/scanned-revision.pdf')
 await page.waitForSelector('#scan-review[open]')
 assert.match(await page.inputValue('#scan-text'),/70%/)
 assert.equal(calls,3)
 console.log('GitHub Pages comparison, fetched S3 fixtures and bundled fallback passed')
}finally{await browser.close()}
