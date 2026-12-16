const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')

// The first page is a raster scan. The second page has native text.
function mixedPDF(jpg){
 const stream=(meta,data)=>'<< '+meta+' /Length '+data.length+' >>\nstream\n'+data+'\nendstream'
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>',
  stream('/Type /XObject /Subtype /Image /Width 1200 /Height 800 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',jpg.toString('latin1')),
  stream('','q 600 0 0 400 0 0 cm /Im Do Q'),
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Resources << /Font << /F1 7 0 R >> >> /Contents 8 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  stream('','BT /F1 20 Tf 40 330 Td (Application deadline: 24 Dec 2026) Tj ET')
 ]
 let data='%PDF-1.4\n',xref='xref\n0 9\n0000000000 65535 f \n'
 objects.forEach((obj,i)=>{
  xref+=String(data.length).padStart(10,'0')+' 00000 n \n'
  data+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
 })
 return Buffer.from(data+xref+'trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF','latin1')
}
async function test(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
 try{
 const p=await browser.newPage()
 p.setDefaultTimeout(30000)
 const errors=[],network=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))})
 await p.goto(pathToFileURL('web/index.html').href)
 await p.context().setOffline(true)
 await p.click('#start')
 async function image(lines,type,angle=0){
  const data=await p.evaluate(({lines,type,angle})=>{
   const c=document.createElement('canvas')
   c.width=1200;c.height=800
   const ctx=c.getContext('2d')
   const g=ctx.createLinearGradient(0,0,1200,800)
   g.addColorStop(0,'#fff');g.addColorStop(1,'#ddd8cf')
   ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);ctx.rotate(angle)
   ctx.fillStyle='#1a2125';ctx.font='42px Arial'
   lines.forEach((line,i)=>ctx.fillText(line,90,120+i*86))
   return c.toDataURL(type,.92).split(',')[1]
  },{lines,type,angle})
  return Buffer.from(data,'base64')
 }
 async function scan(i,name,mimeType,buffer){
  await p.setInputFiles('#file'+i,{name,mimeType,buffer})
  await p.waitForSelector('#scan-review[open],#alert:not(:empty)')
  assert.equal(await p.textContent('#alert'),'')
  const text=await p.inputValue('#scan-text')
  console.log(name,JSON.stringify(text.slice(0,220)))
  return text
 }
 const lines=['Student Grant','Minimum marks: 70%','Maximum family income: INR 250000','Bonafide certificate: Required']
 const jpg=await image(lines,'image/jpeg',.014)
 if(process.env.MAKE_OCR_SAMPLE)require('node:fs').writeFileSync('samples/scanned-revision.pdf',mixedPDF(jpg))
 await p.setInputFiles('#file1',{name:'cancel.jpg',mimeType:'image/jpeg',buffer:jpg})
 await p.click('#cancel-scan')
 await p.waitForSelector('#alert:not(:empty)')
 assert.match(await p.textContent('#alert'),/cancelled/)
 const photo=await scan(1,'photo.jpg','image/jpeg',jpg)
 assert.match(photo,/70%/)
 await p.click('#scan-close')
 assert.ok(await p.isDisabled('#compare'))
 await p.click('.scan-option')
 await p.click('#scan-zoom')
 if(process.env.SNAP)await p.screenshot({path:'node_modules/ocr-review.png'})
 await p.click('#scan-rotate')
 await p.waitForSelector('#scan-save:enabled')
 assert.ok(await p.evaluate(()=>document.querySelector('#scan-image').naturalHeight>document.querySelector('#scan-image').naturalWidth))
 await p.click('#scan-save')
 const original=await image(['Student Grant','Minimum marks: 60%','Maximum family income: INR 300000','Bonafide certificate: Optional','Application deadline: 30 Dec 2026'],'image/png')
 const text=await scan(0,'notice.png','image/png',original)
 assert.match(text,/60%/)
 await p.fill('#scan-text','Incorrect')
 await p.click('#scan-undo')
 assert.equal(await p.inputValue('#scan-text'),text)
 await p.click('#scan-save')
 const pdf=await scan(1,'mixed.pdf','application/pdf',mixedPDF(jpg))
 assert.match(pdf,/70%/)
 assert.equal(await p.locator('#scan-page option').count(),1)
 await p.fill('#scan-text',lines.join('\n')+'\nReviewed')
 await p.click('#scan-save')
 const profile=await image(['Student profile','Academic marks: 68%','Family income: INR 240000','Bonafide certificate: Missing'],'image/webp')
 await p.setViewportSize({width:360,height:740})
 assert.match(await scan(2,'profile.webp','image/webp',profile),/68%/)
 assert.ok(await p.evaluate(()=>document.querySelector('#scan-review').scrollWidth<=document.querySelector('#scan-review').clientWidth))
 await p.click('#scan-save')
 await p.click('#compare')
 assert.equal(await p.textContent('#count'),'4 confirmed changes')
 await p.locator('button.compare-row').first().click()
 await p.click('#view-pages')
 await p.waitForSelector('.source-sheet mark',{timeout:4000})
 await p.selectOption('#source-picker','1')
 await p.waitForSelector('.source-sheet mark',{timeout:4000})
 if(process.env.SNAP)await p.screenshot({path:'node_modules/scan-source.png'})
 await p.click('#page-next')
 await p.waitForSelector('.source-sheet canvas')
 assert.match(await p.innerText('#page-count'),/2 \/ 2/)
 assert.equal(await p.locator('.source-sheet mark').count(),0)
 await p.click('#locate')
 await p.waitForSelector('.source-sheet mark',{timeout:4000})
 await p.click('#close-page')
 await p.click('#close-reader')
 await p.click('#next')
 assert.match(await p.textContent('#sources'),/edited OCR/)
 assert.match(await p.textContent('#results'),/Page 2 · Application deadline/)
 assert.deepEqual(await p.locator('.tag').allTextContents(),['New issue','Still meets','New issue','Date changed'])
 await p.click('nav button')
 await p.locator('.scan-option').filter({hasText:'Scan as images'}).click()
 await p.waitForSelector('#scan-review[open]')
 assert.equal(await p.locator('#scan-page option').count(),2)
 await p.click('#scan-save')
 assert.match(await p.inputValue('#scan-text'),/24 Dec 2026/)
 await p.click('#scan-save')
 assert.ok(await p.isEnabled('#compare'))
 assert.deepEqual(network,[])
 assert.deepEqual(errors,[])
 console.log('Offline OCR, review, multi-format comparison, mobile and evidence passed')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
