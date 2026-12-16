import {createWorker,OEM,PSM} from 'tesseract.js'

// The core is inside the worker. The language filename Tesseract appends
// goes into the data URL fragment, outside the model bytes.
globalThis.docShiftOCR=async function start(logger,errorHandler){
 const url=URL.createObjectURL(new Blob([OCR_WORKER],{type:'text/javascript'}))
 try{
  const worker=await createWorker('eng',OEM.LSTM_ONLY,{
   logger,errorHandler,workerBlobURL:false,workerPath:url,cacheMethod:'none',
   langPath:'data:application/octet-stream;base64,'+OCR_ENGLISH+'#'
  })
  await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,user_defined_dpi:'250'})
  return worker
 }finally{URL.revokeObjectURL(url)}
}
