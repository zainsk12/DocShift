const fs=require('node:fs'), assert=require('node:assert/strict'),vm=require('node:vm')
const html=fs.readFileSync('web/index.html','utf8')
const nodes={marks:{valueAsNumber:68},cert:{checked:false}}
const document={getElementById:id=>nodes[id]??={},querySelectorAll:()=>[]}
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0],{document,window:{scrollTo(){}}})
const result=()=>nodes.result.innerHTML
assert.equal(result().match(/New issue/g).length,2)
nodes.marks.valueAsNumber=70
nodes.cert.checked=true
nodes.marks.oninput()
assert.match(result(),/Meets threshold/)
assert.doesNotMatch(result(),/New issue/)
nodes.marks.valueAsNumber=59
nodes.marks.oninput()
assert.match(result(),/Below both thresholds/)
nodes.marks.valueAsNumber=NaN
nodes.marks.oninput()
assert.match(result(),/Enter marks/)
console.log('4 preview scenarios passed')
