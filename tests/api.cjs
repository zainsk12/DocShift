const {spawn}=require('node:child_process')
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {once}=require('node:events')
async function test(){
 const server=spawn('python',['backend/local.py'],{stdio:['ignore','pipe','inherit']})
 let browser
 try{
  const ready=await Promise.race([once(server.stdout,'data'),once(server,'exit')])
  assert.match(String(ready[0]),/127.0.0.1/)
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
  const p=await browser.newPage()
  p.setDefaultTimeout(5000)
  const calls=[]
  p.on('pageerror',e=>console.error(e))
  await p.route('**/compare',route=>{
   calls.push(route.request().postDataJSON())
   return calls.length===1?route.abort():route.continue()
  })
  await p.goto('http://127.0.0.1:8765')
  await p.click('.demo')
  await p.waitForSelector('#alert:not(:empty)')
  await p.click('#compare')
  await p.click('#next')
  assert.deepEqual(await p.locator('.tag').allTextContents(),['New issue','Still meets','New issue','Date changed'])
  assert.match(await p.textContent('#results'),/6 days earlier/)
  await p.fill('#marks','70')
  assert.equal(await p.locator('.tag').first().textContent(),'Still meets')
  assert.equal(calls.length,2)
  for(const call of calls){
   assert.deepEqual(Object.keys(call),['original','revised'])
   assert.doesNotMatch(JSON.stringify(call),/Academic marks|240000|A17|68%|profile.pdf/)
  }
  console.log('Python API, failed request, retry, profile isolation and edits passed')
 }finally{
  server.kill()
  await browser?.close()
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
