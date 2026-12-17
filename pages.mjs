import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'

export function preparePages(base, dir='docs'){
  const awsEndpoint = /^https:\/\/[a-z0-9]+\.(?:lambda-url\.[a-z0-9-]+\.on\.aws|execute-api\.[a-z0-9-]+\.amazonaws\.com)(?:\/compare)?\/?$/
  if(!awsEndpoint.test(base||'')){
    throw Error('Supply a public HTTPS Lambda Function URL or default-stage API Gateway invoke URL, without credentials, query or fragment.')
  }
  const endpoint=new URL('/compare',base).href
  const html=readFileSync('web/index.html','utf8')
  const marker='name="compare-api" content=""'
  if(!html.includes(marker))throw Error('Missing endpoint configuration')
  mkdirSync(dir,{recursive:true})
  for(const name of ['app.bundle.js','ocr.bundle.js','style.css'])copyFileSync(join('web',name),join(dir,name))
  writeFileSync(join(dir,'index.html'),html.replace(marker,'name="compare-api" content="'+endpoint+'"'))
  writeFileSync(join(dir,'.nojekyll'),'')
  return endpoint
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  console.log('Prepared docs/ for GitHub Pages using',preparePages(process.argv[2]))
}
