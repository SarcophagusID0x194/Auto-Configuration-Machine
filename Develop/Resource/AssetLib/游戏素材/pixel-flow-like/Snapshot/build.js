import {build} from 'esbuild'
import {readFile, writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'

const read = name => readFile(name, 'utf8')
const bundle = await build({
  entryPoints:['src/main.js'], bundle:true, write:false, minify:true,
  format:'iife', target:'es2020', legalComments:'none'
})
const html = (await read('src/game.html'))
  .replace('<!-- CSS -->', '<style>' + await read('src/game.css') + '</style>')
  .replace('<!-- THREE -->', '<!--\n' + await read('node_modules/three/LICENSE') + '\n-->')
  .replace('<!-- JS -->', () => '<script>'+bundle.outputFiles[0].text+'</script>')
await writeFile('index.html',html)
console.log('index.html',Buffer.byteLength(html),'bytes, gzip',gzipSync(html).length,'bytes')
