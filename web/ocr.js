import {extract} from './rules.mjs'
const $=id=>document.getElementById(id)
let assetPromise
function assets(){
 if(!assetPromise)assetPromise=new Promise((ok,fail)=>{
  const script=document.createElement('script')
  script.src='ocr.bundle.js'
  script.onload=()=>globalThis.docShiftOCR?ok():fail(Error('OCR engine unavailable.'))
  script.onerror=()=>{assetPromise=null;fail(Error('OCR files missing. Run npm run build and reload.'))}
  document.head.append(script)
 })
 return assetPromise
}
function surface(w,h){
 const c=document.createElement('canvas')
 c.width=Math.ceil(w);c.height=Math.ceil(h)
 const ctx=c.getContext('2d',{alpha:false})
 ctx.fillStyle='#fff'
 ctx.fillRect(0,0,c.width,c.height)
 return c
}
function fit(w,h){
 if(!(w>0&&h>0))throw Error('Invalid page size.')
 return Math.min(3,2500/Math.max(w,h),Math.sqrt(4200000/(w*h)))
}
async function fromPhoto(file,rotate){
 let bitmap
 try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})}
 catch{throw Error('Cannot open this picture. Use a valid JPG, PNG or WebP.')}
 try{
  const scale=fit(bitmap.width,bitmap.height)
  const w=bitmap.width*scale,h=bitmap.height*scale
  const canvas=rotate?surface(h,w):surface(w,h)
  const ctx=canvas.getContext('2d')
  if(rotate){ctx.translate(h,0);ctx.rotate(Math.PI/2)}
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,0,0,w,h)
  return canvas
 }finally{bitmap.close()}
}
function enhance(canvas){
 const ctx=canvas.getContext('2d')
 const frame=ctx.getImageData(0,0,canvas.width,canvas.height)
 const data=frame.data,hist=new Uint32Array(256)
 for(let j=0;j<data.length;j+=4){
  const gray=(77*data[j]+150*data[j+1]+29*data[j+2])>>8
  data[j]=gray
  hist[gray]++
 }
 // Stretch contrast between the 0.5th and 95th percentiles of luminance.
 let lo=0,hi=255,count=0
 while(lo<254&&(count+=hist[lo])<data.length/800)lo++
 count=0
 while(hi>0&&(count+=hist[hi])<data.length/80)hi--
 if(hi-lo>25){
  for(let j=0;j<data.length;j+=4)data[j]=data[j+1]=data[j+2]=(data[j]-lo)*255/(hi-lo)
  ctx.putImageData(frame,0,0)
 }
}
export function scanner(){
 let engine,stopped=false,label='',rejectCurrent
 const cancel=$('cancel-scan')
 function stop(){
  stopped=true
  if(cancel.onclick===stop)$('busy').textContent=''
  engine?.terminate()
  engine=null
  rejectCurrent?.(Error('Recognition cancelled.'))
  if(cancel.onclick===stop){cancel.hidden=true;cancel.onclick=null}
 }
 function guard(job){
  if(stopped)throw Error('Recognition cancelled.')
  let timer
  const abort=new Promise((_,reject)=>{
   rejectCurrent=reject
   timer=setTimeout(()=>reject(Error('OCR timed out. Try a smaller or clearer scan.')),90000)
  })
  return Promise.race([job,abort]).finally(()=>{clearTimeout(timer);rejectCurrent=null})
 }
 async function recognize(canvas,page,total){
  label='Reading printed text · page '+page+' of '+total
  const busy=$('busy')
  busy.textContent=label
  cancel.hidden=false
  if(!$('scan-review').open)busy.scrollIntoView({block:'center'})
  cancel.onclick=stop
  try{
   if(!engine){
    await guard(assets())
    const start=globalThis.docShiftOCR(event=>{
     if(!stopped&&event.status==='recognizing text')busy.textContent=label+' · '+Math.round(event.progress*100)+'%'
    },()=>rejectCurrent?.(Error('OCR could not process this image.')))
    start.then(w=>{if(stopped)w.terminate()},()=>{})
    engine=await guard(start)
   }
   const preview=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9))
   if(!preview)throw Error('Unable to preview the image.')
   if(stopped)throw Error('Recognition cancelled.')
   enhance(canvas)
   const {data}=await guard(engine.recognize(canvas,{rotateAuto:true},{text:true,blocks:true,imageColor:true}))
   const text=data.text.trim()
   // Tesseract coordinates refer to the deskewed input. Keep that image
   // only when it differs geometrically from the review preview.
   const regions=[]
   for(const block of data.blocks||[])for(const para of block.paragraphs||[]){
    for(const line of para.lines||[]){
     const {x0,y0,x1,y1}=line.bbox
     regions.push({text:line.text,box:[x0,y0,x1,y1]})
    }
   }
   let aligned
   if(data.rotateRadians&&data.imageColor){
    const bytes=Uint8Array.from(atob(data.imageColor.split(',')[1]),c=>c.charCodeAt(0))
    aligned=new Blob([bytes],{type:'image/png'})
   }
   return {preview,aligned,regions,page,text,original:text,confidence:data.confidence}
  }finally{
   canvas.width=canvas.height=0
   if(cancel.onclick===stop){cancel.hidden=true;busy.textContent=''}
  }
 }
 return {
  stop,
  async photo(file,rotate=false,page=1,total=1){
   return recognize(await fromPhoto(file,rotate),page,total)
  },
  async pdf(source,page,total){
   const {width,height}=source.getViewport({scale:1})
   const viewport=source.getViewport({scale:fit(width,height)})
   const canvas=surface(viewport.width,viewport.height)
   await source.render({canvas,viewport}).promise
   return recognize(canvas,page,total)
  }
 }
}

// Commit a reviewed copy only after all scanned pages have been displayed.
export function review(file,index,commit){
 const dialog=$('scan-review'),picker=$('scan-page'),editor=$('scan-text')
 const draft=file.scans.map(scan=>({...scan}))
 const seen=new Set()
 let current=0,previewURL,rotation
 const rotate=$('scan-rotate'),save=$('scan-save'),zoom=$('scan-zoom')
 const error=$('scan-error')
 $('scan-file').textContent=file.name+' · English OCR'
 picker.replaceChildren(...draft.map((s,n)=>new Option(String(s.page),String(n))))
 function feedback(){
  const text=editor.value
  draft[current].text=text
  const fields=extract([{text,page:draft[current].page}],index===2)
  $('scan-fields').textContent=index>=3?'Check names, values and validity dates against the image.':fields.filter(f=>f.value!=null).length+' of '+fields.length+' fields read on this page'
  save.textContent=seen.size<draft.length?'Next unread page →':'Confirm text'
 }
 function setZoom(enabled){
  zoom.setAttribute('aria-pressed',String(enabled))
  zoom.textContent=enabled?'Fit image':'Zoom in'
  $('scan-frame').classList.toggle('enlarged',enabled)
 }
 function draw(n){
  current=n
  picker.value=String(n)
  seen.add(n)
  const scan=draft[n]
  URL.revokeObjectURL(previewURL)
  previewURL=URL.createObjectURL(scan.preview)
  $('scan-image').src=previewURL
  setZoom(false)
  editor.value=scan.text
  $('scan-confidence').textContent=scan.original?'OCR confidence '+scan.confidence+'% · Check against the image.':'No text detected. Rotate or transcribe the image.'
  error.textContent=''
  feedback()
 }
 picker.onchange=()=>draw(+picker.value)
 editor.oninput=feedback
 zoom.onclick=()=>setZoom(zoom.getAttribute('aria-pressed')!=='true')
 $('scan-undo').onclick=()=>{editor.value=draft[current].original;feedback()}
 const lock=state=>{
  for(const button of [picker,editor,save,rotate,$('scan-undo')])button.disabled=state
 }
 rotate.onclick=async()=>{
  if(editor.value!==draft[current].original&&!confirm('Replace your edits on this page with a fresh reading?'))return
  const scan=draft[current],session=scanner()
  rotation=session
  lock(true)
  error.textContent='Rotating and reading the image…'
  try{
   const result=await session.photo(scan.preview,true,scan.page,file.pages.length)
   if(rotation===session){draft[current]=result;draw(current)}
  }catch{if(rotation===session)error.textContent='Could not reread this image. You can still correct it manually.'}
  finally{session.stop();if(rotation===session){rotation=null;lock(false)}}
 }
 $('scan-close').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  rotation?.stop();rotation=null
  URL.revokeObjectURL(previewURL)
  $('scan-image').removeAttribute('src')
  editor.value=''
  save.onclick=editor.oninput=picker.onchange=rotate.onclick=zoom.onclick=$('scan-undo').onclick=dialog.onclose=null
 }
 save.onclick=()=>{
  const next=draft.findIndex((_,n)=>!seen.has(n))
  if(next>=0){draw(next);return}
  if(draft.some(s=>!s.text.trim())){
   draw(draft.findIndex(s=>!s.text.trim()))
   error.textContent='No text on this page. Correct it or upload a clearer document without blank pages.'
   editor.focus()
   return
  }
  const byPage=new Map(draft.map(s=>[s.page,s.text.trim()]))
  const pages=file.pages.map(p=>({page:p.page,text:byPage.get(p.page)??p.text}))
  commit({...file,scans:draft,pages,data:extract(pages,index===2),verified:true})
  dialog.close()
 }
 lock(false)
 draw(0)
 dialog.showModal()
}
