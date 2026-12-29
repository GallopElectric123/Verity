import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createVerifier } from '../agent/contracts.mjs';
import { workflow } from '../agent/workflow.mjs';

const client = new Client({ name: 'verity-acceptance', version: '0.3.0' });
const server = fileURLToPath(new URL('../agent/server.mjs', import.meta.url));
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [server] })));
after(() => client.close());

async function call(name, input) {
  const response = await client.callTool({ name, arguments: input });
  assert.ok(!response.isError, response.content[0]?.text);
  assert.deepEqual(JSON.parse(response.content[0].text), response.structuredContent);
  return response.structuredContent;
}
const prepare = input => call('verity_prepare', input);
const verify = (contract_id, output) => call('verity_verify', { contract_id, output });
const guide = () => JSON.parse(readFileSync(new URL('../examples/guide.json', import.meta.url), 'utf8'));

test('同一份输入经网页宿主与 MCP stdio，检查结果和遗漏项逐项相同', async () => {
  const contract = guide();
  const outputs = [
    { period: '年代不详', caption: '有花纹' },
    { period: '唐代', caption: '有花纹', extra: true },
    { caption: '' },
  ];
  const dispatch = workflow(async () => outputs[0]);
  const web = await dispatch('prepare', { title: '导览卡', brief: { request: contract.goal }, contract });
  const mcp = await prepare(contract);
  assert.deepEqual(web.contract, mcp.contract);
  assert.equal(web.instruction, mcp.instruction);
  let run;
  for (const output of outputs) {
    const input = { contract_id: web.contract_id };
    const result = run
      ? await dispatch('verify', { ...input, output, run_id: run.run_id })
      : await dispatch('run', { ...input, confirm: true });
    run = result.runs.at(-1).report;
    const remote = await verify(mcp.contract_id, output);
    assert.deepEqual(run.checks, remote.checks);
    assert.deepEqual(run.coverage, remote.coverage);
    assert.equal(run.status, remote.status);
  }
});

test('MCP 客户端可以发现两个工具的输入、输出定义', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['verity_prepare', 'verity_verify']);
  for (const tool of tools) {
    assert.equal(tool.inputSchema.type, 'object');
    assert.equal(tool.outputSchema.type, 'object');
  }
});

test('宿主试用请求：在同一快照内从错误数量修正到可通过的结果', async () => {
  const plan = await prepare({
    goal: '给出盘点件数合计',
    facts: [
      { id: 'a', value: 100, source: '盘点表第 1 行' },
      { id: 'b', value: 20, source: '盘点表第 2 行' },
    ],
    rules: [{ id: 'count', field: 'total', op: 'sum', refs: ['a', 'b'] }],
    requirements: [{ id: 'Q1', source: '用户要求', text: '统计两箱总件数', rule_ids: ['count'] }],
  });
  const wrong = await verify(plan.contract_id, { total: 200 });
  assert.equal(wrong.status, 'fail');
  assert.equal(wrong.coverage.items[0].status, 'fail');
  assert.equal(wrong.checks[0].expected, 120);
  const corrected = await verify(plan.contract_id, { total: 120 });
  assert.equal(corrected.status, 'pass');
  assert.equal(corrected.coverage.items[0].status, 'pass');
  assert.equal(corrected.contract_id, wrong.contract_id);
  assert.notEqual(corrected.run_id, wrong.run_id);
});

test('导览卡：字段全过也要揭示未检查的要求，额外字段仍然拦截', async () => {
  const request = guide();
  const plan = await prepare(request);
  assert.deepEqual(plan.coverage, { total: 3, mapped: 2, unmapped_ids: ['Q3'] });
  assert.match(plan.instruction, /未经证实的年代/);
  const draft = { period: '年代不详', caption: '这件明代瓷器' };
  const report = await verify(plan.contract_id, draft);
  assert.ok(report.checks.every(check => check.status === 'pass'));
  assert.equal(report.status, 'review');
  assert.deepEqual(report.coverage.items[2], {
    ...request.requirements[2], mode: 'unmapped', status: 'review',
  });
  const extra = await verify(plan.contract_id, { ...draft, note: '附注' });
  assert.equal(extra.status, 'fail');
  assert.equal(extra.checks.at(-1).rule_id, null);
  assert.equal(extra.coverage.items[2].status, 'review');

  const scoped = await prepare({ ...request, requirements: request.requirements.slice(0, 2) });
  const scopedReport = await verify(scoped.contract_id, draft);
  assert.equal(scopedReport.status, 'pass');
  assert.equal(scopedReport.coverage.total, 2);
  assert.notEqual(plan.contract_id, scoped.contract_id);
  const legacy = await prepare({ ...request, requirements: undefined });
  assert.equal(Object.hasOwn(legacy, 'coverage'), false);
  assert.equal(Object.hasOwn(await verify(legacy.contract_id, draft), 'coverage'), false);
});

test('导览卡：人工与自动检查可共享，修正后复核仍然保留', async () => {
  const request = guide();
  request.rules.push({ id: 'meaning', field: 'caption', op: 'manual', refs: ['period'],
    description: '对照馆藏年代检查说明中的暗示。' });
  request.requirements[2].rule_ids = ['meaning'];
  request.requirements.push({ id: 'Q4', text: '满足年代和篇幅要求的说明',
    source: '编辑确认', rule_ids: ['caption-size', 'meaning'] });
  const plan = await prepare(request);
  assert.deepEqual(plan.coverage, { total: 4, mapped: 4, unmapped_ids: [] });
  const bad = await verify(plan.contract_id, { period: '年代不详', caption: '超过'.repeat(8) });
  assert.deepEqual(bad.coverage.items.map(x => x.mode), ['automatic', 'automatic', 'manual', 'mixed']);
  assert.deepEqual(bad.coverage.items.map(x => x.status), ['pass', 'fail', 'review', 'fail']);
  const fixed = await verify(plan.contract_id, { period: '年代不详', caption: '观察瓶身的花纹' });
  assert.equal(fixed.status, 'review');
  assert.deepEqual(fixed.coverage.items.map(x => x.status), ['pass', 'pass', 'review', 'review']);
});

test('非法需求映射、未关联规则和由候选自报的覆盖结果均被拒绝', async () => {
  const request = guide();
  const [a, b] = request.requirements;
  for (const requirements of [[], [a, a, b], [a], [a, b, { ...a, id: 'X', rule_ids: ['unknown'] }],
    [a, { ...b, rule_ids: ['caption-size', 'caption-size'] }], [a, { ...b, source: ' ' }]]) {
    const result = await client.callTool({ name: 'verity_prepare', arguments: { ...request, requirements } });
    assert.equal(result.isError, true);
  }
  const { contract_id } = await prepare(request);
  const fake = await client.callTool({ name: 'verity_verify', arguments: { contract_id, output: {}, coverage: {} } });
  assert.equal(fake.isError, true);
});

test('需求绑定从缺值追问到回放全程隔离，修改本地返回值不能补签', () => {
  const service = createVerifier();
  const request = guide();
  delete request.facts[1].value;
  const missing = service.prepare(request);
  assert.equal(missing.status, 'needs_input');
  assert.equal(missing.contract_id, undefined);
  request.facts[1].value = 12;
  const plan = service.prepare(request);
  request.requirements.pop();
  plan.coverage.unmapped_ids.pop();
  plan.contract.requirements[2].rule_ids.push('caption-size');
  const args = { contract_id: plan.contract_id, output: { period: '年代不详', caption: '花纹' } };
  const first = service.verify(args);
  first.coverage.items[2].rule_ids.push('caption-size');
  first.coverage.unmapped_ids.pop();
  const again = service.verify(args);
  assert.deepEqual(again.coverage.unmapped_ids, ['Q3']);
  assert.deepEqual(again.coverage.items[2].rule_ids, []);
  assert.equal(again.status, 'review');
});

test('直接回放规范中的补偿邮件样例：追问、拒绝错误、保留人工复核', async () => {
  const doc = readFileSync(new URL('../docs/SPEC.md', import.meta.url), 'utf8');
  const [request, candidate] = [...doc.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)]
    .map(m => JSON.parse(m[1]));
  const first = await prepare(request);
  assert.equal(first.status, 'needs_input');
  assert.deepEqual(first.questions.map(q => q.id), ['extra']);
  assert.equal(first.contract_id, undefined);

  Object.assign(request.facts.find(f => f.id === 'extra'), { value: 20, source: '运营复核单 v3' });
  const ready = await prepare(request);
  assert.equal(ready.status, 'ready');
  assert.deepEqual(ready.coverage, { total: 4, mapped: 4, unmapped_ids: [] });
  assert.match(ready.instruction, /coins/);
  const bad = await verify(ready.contract_id, candidate.output);
  assert.equal(bad.status, 'fail');
  assert.deepEqual(bad.checks.map(c => c.status), ['fail', 'fail', 'review']);
  assert.equal(bad.checks[1].expected, 120);
  assert.equal(bad.checks[1].evidence[1].source, '运营复核单 v3');
  const fixed = await verify(ready.contract_id, { ...candidate.output, audience: 'Android', coins: 120 });
  assert.notEqual(bad.run_id, fixed.run_id);
  assert.equal(fixed.status, 'review');
  assert.deepEqual(fixed.checks.map(c => c.status), ['pass', 'pass', 'review']);
  assert.deepEqual(fixed.coverage.items.map(item => item.status), ['pass', 'pass', 'review', 'review']);
});

test('研究引文：一个数字不符就必须指出原文位置', async () => {
  const plan = await prepare({
    goal: '逐字引用摘要中的样本量。',
    facts: [{ id: 'paper', source: '研究报告 v1 · 摘要第 3 句', value: '共有 127 人完成。' }],
    rules: [{ id: 'cite', field: '引文', op: 'equals', refs: ['paper'] }],
  });
  const result = await verify(plan.contract_id, { 引文: '共有 172 人完成。' });
  assert.equal(result.status, 'fail');
  assert.equal(result.checks[0].evidence[0].source, '研究报告 v1 · 摘要第 3 句');
  assert.equal((await verify(plan.contract_id, { 引文: '共有 127 人完成。' })).status, 'pass');
});

test('代码交付：测试状态更新后，同一份草稿在新快照中失败', async () => {
  const task = {
    goal: '如实报告测试运行结果。',
    facts: [{ id: 'ci', source: '测试运行 #7', value: true }],
    rules: [{ id: 'ci-match', field: 'tests_passed', op: 'equals', refs: ['ci'] }],
  };
  const candidate = { tests_passed: true };
  const old = await prepare(task);
  task.facts[0] = { id: 'ci', source: '测试运行 #8', value: false };
  const next = await prepare(task);
  assert.notEqual(next.contract_id, old.contract_id);
  assert.equal((await verify(old.contract_id, candidate)).status, 'pass');
  assert.equal((await verify(next.contract_id, candidate)).status, 'fail');
  assert.equal((await verify(next.contract_id, { tests_passed: 'false' })).status, 'fail');
});

test('拟发信参数：名单外收件人、空主题和未声明字段都失败，不执行发送', async () => {
  const { contract_id: id } = await prepare({
    goal: '检查邮件草稿参数。',
    facts: ['a', 'b'].map(x => ({ id: x, source: '用户选择的联系人', value: x + '@example.org' })),
    rules: [
      { id: 'recipient', field: 'to', op: 'one_of', refs: ['a', 'b'] },
      { id: 'subject', field: 'subject', op: 'present', refs: [] },
    ],
  });
  const good = { to: 'a@example.org', subject: '本周进度' };
  assert.equal((await verify(id, good)).status, 'pass');
  for (const change of [{ to: 'c@example.org' }, { subject: ' ' }, { cc: 'c@example.org' }]) {
    assert.equal((await verify(id, { ...good, ...change })).status, 'fail');
  }
});

test('创意写作：同一字段可同时检查字数和人工偏好', async () => {
  const { contract_id: id } = await prepare({
    goal: '校刊标题最多四个码点，语气由编辑核对。',
    facts: [{ id: 'limit', source: '编辑要求', value: 4 }],
    rules: [
      { id: 'size', field: '标题', op: 'max_length', refs: ['limit'] },
      { id: 'voice', field: '标题', op: 'manual', refs: [], description: '是否适合校刊读者？' },
    ],
  });
  assert.equal((await verify(id, { 标题: '向风行🌱' })).status, 'review');
  assert.equal((await verify(id, { 标题: '走过这一片森林' })).status, 'fail');
  assert.equal((await verify(id, {})).status, 'fail');
});

test('运行时定义任意字段：0 是有效证据，缺少证据时只返回问题', async () => {
  const field = '新字段_' + Date.now();
  const request = {
    goal: '核对实验室可用余量。',
    facts: [{ id: 'cap', source: '仓库记录' }],
    rules: [{ id: 'capacity', field, op: 'max', refs: ['cap'] }],
  };
  assert.equal((await prepare(request)).status, 'needs_input');
  request.facts[0].value = 0;
  const { contract_id: id } = await prepare(request);
  assert.equal((await verify(id, { [field]: 0 })).status, 'pass');
  assert.equal((await verify(id, { [field]: 1 })).status, 'fail');
});

test('缺失快照、重复规则、未知操作、无效引用、强行传入通过状态不能放行', async () => {
  const rule = { id: 'r', field: 'x', op: 'present', refs: [] };
  for (const rules of [[], [rule, rule], [{ ...rule, op: 'unregistered' }],
    [{ ...rule, op: 'equals', refs: ['absent'] }]]) {
    const res = await client.callTool({
      name: 'verity_prepare', arguments: { goal: '检查字段', facts: [], rules },
    });
    assert.equal(res.isError, true);
  }
  const { contract_id } = await prepare({ goal: '检查字段', facts: [], rules: [rule] });
  for (const args of [
    { contract_id: '00000000-0000-4000-8000-000000000000', output: { x: 1 } },
    { contract_id, output: {}, status: 'pass' },
  ]) {
    const res = await client.callTool({ name: 'verity_verify', arguments: args });
    assert.equal(res.isError, true);
  }
});

test('进程内快照与返回值隔离，不能跨会话复用，也不能溢出后误报合计', () => {
  const a = createVerifier();
  const b = createVerifier();
  const request = {
    goal: '清点零件',
    facts: [{ id: 'a', source: '甲', value: 3 }, { id: 'b', source: '乙', value: 4 }],
    rules: [{ id: 'total', field: '总数', op: 'sum', refs: ['a', 'b'] }],
  };
  const { contract_id, contract } = a.prepare(request);
  const call = { contract_id, output: { 总数: 7 } };
  contract.facts[0].value = 42;
  a.verify(call).checks[0].evidence[0].value = 45;
  assert.equal(a.verify(call).checks[0].evidence[0].value, 3);
  assert.throws(() => b.verify(call), /unknown_contract/);
  for (let i = 0; i < 64; i++) a.prepare(request);
  assert.throws(() => a.verify(call), /unknown_contract/);
  request.facts[0].value = Number.MAX_SAFE_INTEGER;
  assert.throws(() => a.prepare(request), /合计越界/);
});
