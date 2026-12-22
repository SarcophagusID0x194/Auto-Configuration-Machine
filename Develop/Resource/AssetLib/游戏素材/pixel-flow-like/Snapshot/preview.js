import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
createServer(async (req,res)=>{
  if(!['/','/index.html','/classic.html'].includes(req.url)) return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'})
  res.end(await readFile(req.url==='/classic.html'?'classic.html':'index.html'))
}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'))
