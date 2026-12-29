import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workflow } from '../agent/workflow.mjs';
import { createVerifier } from '../agent/contracts.mjs';

const brief = { request: '汇总两批件数，并给出备注。', materials: 'A 12 件，B 7 件' };
const proposal = {
  title: '入库单', questions: [], items: [
    { field: '数量', text: '求和', quote: '两批件数', op: 'sum',
      evidence: [{ quote: 'A 12 件', value: 12 }, { quote: 'B 7 件', value: 7 }] },
    { field: '备注', text: '备注恰当吗', quote: '备注', op: 'manual', evidence: [] },
  ],
};

test('宿主在确认后才生成，修正复验与直接使用同一引擎的明细一致，复核只绑定当前候选', async () => {
  const responses = [proposal, { 数量: 18, 备注: '合计' }, { 数量: 19, 备注: '两批入库' }];
  const dispatch = workflow(async () => responses.shift());
  const draft = await dispatch('plan', brief);
  const plan = await dispatch('prepare', { brief, title: draft.title, contract: draft.contract });
  const args = { contract_id: plan.contract_id };
  await assert.rejects(dispatch('run', args));
  const first = await dispatch('run', { ...args, confirm: true });
  const run = first.runs[0];
  assert.equal(run.report.status, 'fail');
  const v = createVerifier();
  const cp = v.prepare(plan.contract);
  const independent = v.verify({ contract_id: cp.contract_id, output: run.output });
  assert.deepEqual(run.report.checks, independent.checks);
  assert.deepEqual(run.report.coverage, independent.coverage);
  const second = await dispatch('repair', { ...args, run_id: run.report.run_id });
  assert.equal(second.runs[1].report.status, 'review');
  const review = { ...args, run_id: second.runs[1].report.run_id };
  await assert.rejects(dispatch('approve', { ...args, run_id: run.report.run_id, notes: { Q2: '旧稿' } }));
  await assert.rejects(dispatch('approve', { ...review, notes: {} }));
  const approved = await dispatch('approve', { ...review, notes: { Q2: '确认备注' } });
  assert.ok(approved.runs[1].approval);
  const changed = await dispatch('verify', { ...review, output: { 数量: 19, 备注: '变更' } });
  assert.equal(changed.runs[2].approval, undefined);
});

test('追问不签发快照。来源拼接和数字子串错配转人工，不能伪造自动通过', async () => {
  const bad = structuredClone(proposal);
  bad.items[0].evidence[0].value = 2;
  bad.items[1].quote = '根本不存在';
  const replies = [{ title: '待补充', items: [], questions: [{ question: '哪一批？', options: ['A','B'] }] }, bad];
  const dispatch = workflow(async () => replies.shift());
  const question = await dispatch('plan', brief);
  assert.equal(question.status, 'clarify');
  assert.equal(question.contract_id, undefined);
  const draft = await dispatch('plan', brief);
  assert.equal(draft.warnings.length, 2);
  assert.deepEqual(draft.contract.rules.map(r => r.op), ['manual', 'manual']);
});
