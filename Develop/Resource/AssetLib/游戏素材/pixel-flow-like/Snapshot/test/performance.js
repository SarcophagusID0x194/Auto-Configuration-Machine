import puppeteer from 'puppeteer-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const browser=await puppeteer.launch({
  executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true,args:['--no-first-run']
})
try{
  const page=await browser.newPage(),cdp=await page.createCDPSession()
  page.on('pageerror',e=>console.error(e.message))
  await page.setViewport({width:1366,height:768})
  await page.goto(pathToFileURL(resolve('index.html')).href)
  await page.waitForSelector('.dimensional .lane .toy')
  const pause=ms=>new Promise(r=>setTimeout(r,ms))
  const measure=async label=>{
    await cdp.send('HeapProfiler.collectGarbage')
    const metrics=await page.metrics()
    console.log(label,'JS heap bytes',metrics.JSHeapUsedSize,'nodes',metrics.Nodes)
  }
  const launch=()=>page.evaluate(()=>{
    for(const i of [2,1,3,4,2])document.querySelector('.lane:nth-child('+i+') button').click()
  })
  const reset=()=>page.evaluate(()=>{
    document.querySelector('#restart').click()
    if(document.querySelector('dialog').open)document.querySelector('#actions button:last-child').click()
  })
  await pause(650)
  for(let trial=0;trial<2;trial++){
    await launch()
    console.log(await page.evaluate(()=>new Promise(done=>{
      const intervals=[]
      let start=performance.now(),last=0
      function record(t){
        if(last)intervals.push(t-last)
        last=t
        if(t-start<7500)return requestAnimationFrame(record)
        const fps=1000*intervals.length/intervals.reduce((a,b)=>a+b)
        intervals.sort((a,b)=>a-b)
        done({fps,p95:intervals[Math.floor(intervals.length*.95)],max:intervals.at(-1),
          over33:intervals.filter(x=>x>33.5).length,progress:document.querySelector('#percent').textContent})
      }
      requestAnimationFrame(record)
    })))
    await reset()
    await pause(650)
  }
  await measure('two laps')
  for(let i=0;i<20;i++){
    await launch()
    await pause(135)
    await reset()
    await pause(i%10===9?600:120)
    if(i%10===9)await measure('restart '+(i+1))
  }
}finally{await browser.close()}
