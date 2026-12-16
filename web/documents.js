import {Unzip,UnzipInflate} from 'fflate'

function wordText(bytes){
 // Read only the document body. Never resolve external relationships or render Word markup.
 let xml='',found=false
 const archive=new Unzip(entry=>{
  if(entry.name!=='word/document.xml')return
  if(found)throw Error('Repeated Word body')
  found=true
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let length=0
  entry.ondata=(error,chunk,last)=>{
   if(error)throw error
   length+=chunk.length
   if(length>4000000)throw Error('Word body too large')
   xml+=decoder.decode(chunk,{stream:!last})
  }
  entry.start()
 })
 archive.register(UnzipInflate)
 for(let n=0;n<bytes.length;n+=1024)archive.push(bytes.subarray(n,n+1024),n+1024>=bytes.length)
 if(!xml||/<!DOCTYPE/i.test(xml))throw Error('Invalid Word file')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 if(doc.documentElement.localName!=='document')throw Error('Invalid XML')
 const rows=[]
 for(const p of doc.getElementsByTagNameNS('*','p')){
  let line=''
  for(const node of p.getElementsByTagName('*')){
   if(node.localName==='t')line+=node.textContent
   if(['tab','br','cr'].includes(node.localName))line+=' '
  }
  if(line.trim())rows.push(line.trim())
 }
 return rows.join('\n')
}

export function readText(bytes,ext){
 let text
 try{
  text=ext==='docx'?wordText(bytes):new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 }catch{
  throw Error('Cannot read this document. Export a simple DOCX or UTF-8 text file.')
 }
 if(!text.trim()||text.includes('\0'))throw Error('Choose a document with readable text.')
 if(text.length>131072)throw Error('Choose a shorter document with at most 128K characters.')
 return [{page:1,text}]
}
