import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const next=require.resolve('next/dist/bin/next')
const children=[]
let ending=false
function finish(code){
 if(ending)return
 ending=true
 process.exitCode=code
 for(const child of children)if(child.exitCode===null)child.kill()
}
for(const args of [[next,'start',...process.argv.slice(2)],['scripts/jobs.mjs'],['scripts/backup.mjs']]){
 const child=spawn(process.execPath,['--env-file-if-exists=.env.local',...args],{stdio:'inherit',windowsHide:true})
 children.push(child)
 child.on('error',error=>{console.error(error.message);finish(1)})
 child.on('exit',code=>finish(code??1))
}
process.on('SIGINT',()=>finish(0))
process.on('SIGTERM',()=>finish(0))
