import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
const pdfs=['original','revised','profile'].map(n=>readFileSync('samples/'+n+'.pdf','base64'))
await build({entryPoints:['web/app.js'],outfile:'web/app.bundle.js',bundle:true,minify:true,format:'iife',define:{SAMPLES:JSON.stringify(pdfs),'import.meta.url':'location.href'},legalComments:'eof'})

// Use a separate classic script so even a file:// build can load OCR without a CDN.
const asset=name=>readFileSync('node_modules/'+name,'utf8')
const core='tesseract.js-core/tesseract-core-lstm.wasm.js'
const english='@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
const workerSource=asset(core)+'\n;'+asset('tesseract.js/dist/worker.min.js')
const license=['Tesseract.js and Tesseract.js Core (Apache-2.0)',
 'Tesseract English trained data via @tesseract.js-data/eng',
 asset('tesseract.js-core/LICENSE'),asset('tesseract.js/dist/worker.min.js.LICENSE.txt')].join('\n')
const ocr=await build({entryPoints:['web/engine.js'],write:false,bundle:true,minify:true,format:'iife',
  legalComments:'eof',define:{OCR_WORKER:JSON.stringify(workerSource),
    OCR_ENGLISH:JSON.stringify(readFileSync('node_modules/'+english,'base64'))}})
writeFileSync('web/ocr.bundle.js','/*! '+license.replaceAll('*/','* /')+' */\n'+ocr.outputFiles[0].text)
