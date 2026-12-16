import {getDocument,Util} from 'pdfjs-dist'
import {widgetLines} from './guard.mjs'

const $=id=>document.getElementById(id)
const compact=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const dialog=$('annotation'),frame=$('page-frame'),picker=$('source-picker')
let sources=[],page=1,zoom=1,revision=0,activePDF
const current=()=>sources[picker.selectedIndex]
const visible=()=>frame.firstElementChild
function release(){
 revision++
 activePDF?.destroy().catch(()=>{})
 activePDF=null
 frame.replaceChildren()
}
dialog.onclose=()=>{
 release()
 sources=[]
 picker.replaceChildren()
 $('page-quote').textContent=''
}
$('close-page').onclick=()=>dialog.close()
function center(){
 const target=frame.querySelector('mark')
 if(!target){frame.scrollTo(0,0);return}
 const rect=target.getBoundingClientRect(),outer=frame.getBoundingClientRect()
 frame.scrollTop+=rect.top-outer.top-(frame.clientHeight-rect.height)/2
 frame.scrollLeft+=rect.left-outer.left-Math.max(12,(frame.clientWidth-rect.width)/2)
}
function resize(amount){
 zoom=Math.max(1,Math.min(4,amount))
 $('zoom-in').disabled=zoom===4
 $('zoom-out').disabled=zoom===1
 $('fit-page').textContent=zoom===1?'Fit width':Math.round(100*zoom)+'% · Fit'
 if(visible()){
  visible().style.width=100*zoom+'%'
  if(visible().classList.contains('transcribed'))visible().style.fontSize=zoom*Math.max(16,frame.clientWidth*.022)+'px'
 }
 center()
}
$('zoom-in').onclick=()=>resize(zoom+.5)
$('zoom-out').onclick=()=>resize(zoom-.5)
$('fit-page').onclick=()=>resize(1)
$('page-prev').onclick=()=>draw(page-1)
$('page-next').onclick=()=>draw(page+1)
$('locate').onclick=()=>page===current().page?center():draw(current().page)
picker.onchange=()=>draw(current().page)
export function viewSources(title,entries,index=0){
 sources=entries
 $('annotation-title').textContent=title
 picker.replaceChildren(...entries.map(({file,page,role},i)=>new Option((role?role+' · ':'')+file.name+' · p. '+page,i)))
 picker.selectedIndex=index
 dialog.showModal()
 zoom=1
 draw(current().page)
}

// Match the whole quote across text runs. Decline to choose among repeats.
function locate(parts,quote){
 if(!quote)return []
 let text=''
 const ranges=[]
 for(const part of parts){
  const start=text.length
  text+=compact(part.text)
  if(start!==text.length)ranges.push({part,start,end:text.length})
 }
 const key=compact(quote)
 const start=text.indexOf(key)
 if(!key||start<0||text.lastIndexOf(key)!==start)return []
 const hits=ranges.filter(r=>r.end>start&&r.start<start+key.length)
 // Do not point to a different amount when the reviewed value is a prefix
 // of a longer printed number.
 if(/\d$/.test(key)&&hits.at(-1)?.end>start+key.length&&/\d/.test(text[start+key.length]))return []
 return hits.map(r=>r.part)
}
function textPage(text,quote){
 const sheet=document.createElement('div')
 sheet.className='transcribed'
 const parts=text.split(/\r?\n/).map(text=>({text}))
 const match=new Set(locate(parts,quote))
 for(const part of parts){
  const line=document.createElement(match.has(part)?'mark':'div')
  line.textContent=part.text||' '
  sheet.append(line)
 }
 return sheet
}
function addHighlights(canvas,parts,quote){
 const sheet=document.createElement('div')
 sheet.className='source-sheet'
 sheet.append(canvas)
 for(const {box} of locate(parts,quote)){
  const [x,y,x2,y2]=box
  if(!(x2>x&&y2>y))continue
  const marker=document.createElement('mark')
  marker.setAttribute('aria-label','Matching passage')
  Object.assign(marker.style,{
   left:100*x/canvas.width+'%',top:100*y/canvas.height+'%',
   width:100*(x2-x)/canvas.width+'%',height:100*(y2-y)/canvas.height+'%'
  })
  sheet.append(marker)
 }
 return sheet
}
async function imagePage(scan,quote){
 const bitmap=await createImageBitmap(scan.aligned||scan.preview)
 const canvas=document.createElement('canvas')
 canvas.width=bitmap.width
 canvas.height=bitmap.height
 canvas.getContext('2d').drawImage(bitmap,0,0)
 bitmap.close()
 return addHighlights(canvas,scan.regions,quote)
}
function pdfRegion(item,viewport,styles){
 const [a,b,,,x,y]=Util.transform(viewport.transform,item.transform)
 const h=Math.hypot(item.transform[2],item.transform[3])*viewport.scale
 const angle=Math.atan2(b,a)
 const w=item.width*viewport.scale
 const ascent=(styles[item.fontName]?.ascent??.85)*h
 const xx=[],yy=[]
 for(const dx of [0,w])for(const dy of [-ascent,h-ascent]){
  xx.push(x+Math.cos(angle)*dx-Math.sin(angle)*dy)
  yy.push(y+Math.sin(angle)*dx+Math.cos(angle)*dy)
 }
 return {text:item.str,box:[Math.min(...xx),Math.min(...yy),Math.max(...xx),Math.max(...yy)]}
}
async function nativePage(file,num,quote,token){
 const data=new Uint8Array(await file.pdf.arrayBuffer())
 if(token!==revision)return
 const task=getDocument({data,isEvalSupported:false,useSystemFonts:true})
 activePDF=task
 try{
  const doc=await task.promise
  const source=await doc.getPage(num)
  const {width,height}=source.getViewport({scale:1})
  const viewport=source.getViewport({scale:Math.min(3,2800/Math.max(width,height))})
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(viewport.width)
  canvas.height=Math.ceil(viewport.height)
  await source.render({canvas,viewport}).promise
  const {items,styles}=await source.getTextContent()
  const parts=items.filter(t=>t.str).map(t=>pdfRegion(t,viewport,styles))
  for(const w of await source.getAnnotations()){
   const text=widgetLines([w],'')
   if(!text||!w.rect)continue
   const [a,b,c,d]=viewport.convertToViewportRectangle(w.rect)
   parts.push({text,box:[Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d)]})
  }
  return addHighlights(canvas,parts,quote)
 }finally{
  if(activePDF===task){activePDF=null;await task.destroy()}
 }
}
async function draw(num){
 release()
 const token=revision
 const {file,page:target,text}=current()
 page=num
 const quote=num===target?text:''
 $('page-count').textContent=num+' / '+file.pages.length
 $('page-prev').disabled=num===1
 $('page-next').disabled=num===file.pages.length
 $('page-state').textContent='Opening page…'
 $('page-quote').textContent=text||'Read the document to check for missing information.'
 $('locate').hidden=true
 const scan=file.scans?.find(s=>s.page===num)
 const kind=scan?(scan.text!==scan.original?'Edited OCR':'Scan'):file.pdf?'PDF':'Extracted text'
 try{
  const sheet=scan?await imagePage(scan,quote):file.pdf?await nativePage(file,num,quote,token):
   textPage(file.pages[num-1].text,quote)
  if(token!==revision)return
  frame.append(sheet)
  const found=!!sheet.querySelector('mark')
  $('page-state').textContent=kind+' · '+(num!==target?'Browsing another page':found?'Matching passage highlighted':
   !text?'No matching field':'Exact location uncertain. Check the page manually.')
  $('locate').hidden=!found&&num===target
  resize(zoom)
 }catch{
  if(token===revision)$('page-state').textContent='Preview unavailable. Check the quoted text in the original file.'
 }
}
