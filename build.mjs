import {build} from 'esbuild'
import {readFileSync} from 'node:fs'
const pdfs=['original','revised','profile'].map(n=>readFileSync('samples/'+n+'.pdf','base64'))
await build({entryPoints:['web/app.js'],outfile:'web/app.bundle.js',bundle:true,minify:true,format:'iife',define:{SAMPLES:JSON.stringify(pdfs),'import.meta.url':'location.href'},legalComments:'eof'})
