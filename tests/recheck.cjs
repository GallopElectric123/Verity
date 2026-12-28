const {chromium}=require('playwright'),path=require('path'),url=require('url'),assert=require('assert');
(async()=>{let browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true});try{
let p=await browser.newPage({viewport:{width:720,height:860}});p.setDefaultTimeout(3500);
p.on("pageerror",e=>{throw e});await p.goto(url.pathToFileURL(path.resolve(__dirname, '../Verity-Demo.html')).href);
const c=async id=>p.locator('[data-go="'+id+'"]:visible').first().click()
await c('second');await c('clean');await c('final');await c('step:0');await c('pick:1');await c('second');await c('recheck');console.log('recheck',await p.locator('.state').innerText());assert((await p.locator('.state').innerText()).includes('3 项'));
await c('fixall');await c('final');await c('step:0');
let chooserPromise=p.waitForEvent('filechooser');await c('upload');let choose=await chooserPromise;
await choose.setFiles({name:'demo.csv',mimeType:'text/csv',buffer:Buffer.from('渠道,访问次数,报名人数,投放费用\n甲,100,20,0\n乙,400,80,32\n丙,70,0,70')})
await p.getByText('demo.csv',{exact:true}).waitFor();await c('pick:0');console.log(await p.locator('.win').innerText());assert((await p.locator('.win').innerText()).includes('并列'));await c('pick:2');await c('second');await c('clean');await c('final');console.log(await p.locator('article').innerText());
await c('example:1');await c('source');await p.fill('#fact3','');await c('saveText');await c('second');await c('simulate');await c('fixall');await c('final');assert((await p.locator('article').innerText()).includes('资料未提供'));console.log('RECHECK PASS')
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
