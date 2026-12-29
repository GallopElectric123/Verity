import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createWorkbench } from '../web/server.mjs';

// Deterministic model responses for browser tests only. HTTP, preparation,
// verification, approval, revisions and export all use the production path.
const questions = [{ question:'按哪个口径汇总？', options:['实际入库','全部计划'] }];
const replies = [
  { title:'纸张入库', questions, items:[] },
  { title:'纸张入库', questions:[], items:[
    { text:'按实际入库求和', quote:'汇总', field:'纸张', op:'sum',
      evidence:[{ quote:'甲 25',value:25 }, { quote:'乙 13',value:13 }] },
    { text:'评语可读', quote:'评语', field:'评语', op:'manual', evidence:[] },
  ] },
  { 纸张:83, 评语:'待复核' },
  { 纸张:38, 评语:'已完成本次盘点。' },
];
const server = createWorkbench(async prompt => {
  assert.match(prompt, /汇总/);
  return replies.shift();
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL});
try {
  const cross = await fetch(origin+'/api/plan',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://other.invalid'},body:'{}'});
  assert.equal(cross.status, 403);
  const p = await browser.newPage({viewport:{width:1280,height:800}});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror', e=>errors.push(e.message));
  const button = a=>p.locator('[data-act="'+a+'"]').first();
  const click = a=>button(a).click();
  const widths = async () => {
    for(const width of [320,390,810,1280]) {
      await p.setViewportSize({width,height:800});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    }
  };
  await p.goto(origin,{ waitUntil:'networkidle' });
  await widths();
  assert.equal(await p.locator('#agent').textContent(),(await (await fetch(origin+'/api/info')).json()).agent);
  await click('examples');
  assert.equal(await p.locator('dialog [data-act=example]').count(),3);
  await click('example');
  assert.ok(await p.locator('#request').inputValue());
  await click('new');
  await p.fill('#request','汇总纸张数量并给出评语。');
  await p.setInputFiles('#file',{name:'来源.txt',mimeType:'text/plain',buffer:Buffer.from('甲 25，乙 13。')});
  await p.waitForFunction(()=>document.querySelector('#materials').value.includes('25'));
  await click('analyze');
  await button('answer').waitFor();
  assert.equal(await p.locator('h1').innerText(),questions[0].question);
  await widths();
  await click('option');
  await click('answer');
  await button('run').waitFor();
  await widths();
  await click('editRule');
  await p.fill('#ruleText','总数上限为 100');
  await p.fill('#field','纸张');
  await p.selectOption('#op','max');
  await p.fill('#values','100');
  await click('saveRule');
  await p.locator('dialog').waitFor({state:'hidden'});
  assert.equal(await p.locator('.req').count(),3);
  await click('instruction');
  assert.match(await p.locator('dialog').innerText(), /纸张/);
  await click('close');
  await click('run');
  await button('repair').waitFor();
  const url=p.url();
  assert.equal(await p.locator('#steps').isVisible(),false);
  assert.equal(await p.locator('details.sources .quote').first().isVisible(),false);
  await p.locator('details.sources summary').click();
  assert.match(await p.locator('details.sources').innerText(),/甲 25/);
  const filterBy = key=>p.locator('[data-act=filter][data-id="'+key+'"]').click();
  await filterBy('review');
  assert.equal(await p.locator('#results .req').count(),1);
  assert.match(await p.locator('#results').innerText(),/评语可读/);
  await filterBy('fail');
  assert.match(await p.locator('#results .req[open]').innerText(),/25 \+ 13 = 38/);
  assert.equal(await p.locator('#results .mismatch').innerText(),'83');
  await filterBy('pass');
  assert.match(await p.locator('#results').innerText(),/总数上限/);
  await filterBy('all');
  assert.equal(await p.locator('#results .req').count(),3);
  assert.ok(await p.locator('details.sources .quote').first().isVisible());
  await click('rules');
  await p.locator('dialog .req').first().locator('summary').click();
  await click('close');
  assert.equal(p.url(),url);
  assert.deepEqual(await p.locator('use').evaluateAll(nodes=>nodes.filter(n=>!document.getElementById(n.getAttribute('href').slice(1))).map(n=>n.getAttribute('href'))),[]);
  await widths();
  await p.setViewportSize({width:390,height:844});
  assert.ok((await p.locator('h1').boundingBox()).width>260);
  await p.setViewportSize({width:1280,height:800});
  assert.match(await p.locator('#results').innerText(), /25 \+ 13 = 38/);
  assert.equal(await button('export').count(),0);
  await click('repair');
  await button('review').waitFor();
  await click('review');
  await p.fill('#reason0','自动化测试的模拟复核意见');
  await click('approve');
  await button('export').waitFor();
  await filterBy('review');
  assert.equal(await p.locator('.tabs .approved[aria-pressed=true]').count(),1);
  assert.match(await p.locator('#results .tabs').innerText(),/人工确认/);
  assert.doesNotMatch(await p.locator('#results .tabs').innerText(),/待复核/);
  const download=p.waitForEvent('download');
  await click('export');
  assert.match((await download).suggestedFilename(),/Verity-/);
  await click('revise');
  await p.fill('#val0','83');
  await click('verify');
  await button('repair').waitFor();
  assert.equal(await button('export').count(),0);
  await p.reload();
  await button('repair').waitFor();
  await click('trace');
  assert.equal(await p.locator('[data-act=view]').count(),3);
  await click('close');
  await click('new');
  await click('history');
  await click('load');
  await button('repair').waitFor();
  assert.equal(p.url(),url);
  assert.deepEqual(errors,[]);
  assert.equal(replies.length,0);
  console.log('WORKBENCH PASS · local HTTP + agent workflow + 4 viewport sizes');
} finally {
  await browser.close();
  server.close();
}
