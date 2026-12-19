import {launch} from './browser.js'
let {page:p,browser}=await launch(5193)
try{
 await p.goto('http://127.0.0.1:5193/CocoaSculpt/')
 await p.waitForFunction(()=>navigator.serviceWorker.controller!==null)
 await p.context().setOffline(true)
 for(let n=0;n<2;n++){
 await p.reload()
 await p.waitForFunction(()=>document.querySelector('footer')?.textContent.includes('25,920'))
 }
 await p.locator('nav').getByText('Topology').click()
 await p.locator('#left').getByText('Subdivide simple').click()
 await p.waitForFunction(()=>document.querySelector('footer').textContent.includes('103,680'))
 console.log('PASS offline nested path, two reloads, cached topology worker')
}finally{await browser.close()}
