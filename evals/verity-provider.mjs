import { createVerifier } from '../agent/contracts.mjs';
import guide from '../examples/guide.json' with { type: 'json' };

// Fixed, synthetic inputs only. Expected verdicts live in the suite, not here.
const inventory = {
  goal: '按盘点记录汇总两箱物料的件数。',
  facts: [
    { id: 'a', source: '盘点记录 A', value: 100 },
    { id: 'b', source: '盘点记录 B', value: 20 },
  ],
  rules: [{ id: 'count', field: 'total', op: 'sum', refs: ['a', 'b'] }],
  requirements: [{ id: 'Q1', text: '总数与记录相符', source: '验收单', rule_ids: ['count'] }],
};
const incomplete = structuredClone(inventory);
delete incomplete.facts[1].value;
const tasks = new Map(Object.entries({ guide, inventory, incomplete }));

export default class VerityProvider {
  id() { return 'verity-local'; }

  async callApi(prompt) {
    const { task, output } = JSON.parse(prompt);
    if (!tasks.has(task)) throw new Error('Unknown test fixture');
    const verifier = createVerifier();
    const plan = verifier.prepare(tasks.get(task));
    if (plan.status === 'needs_input') {
      return { output: JSON.stringify({ status: plan.status, missing: plan.questions.map(q => q.id) }) };
    }
    const report = verifier.verify({ contract_id: plan.contract_id, output });
    // Compare deterministic fields, excluding per-run IDs and source text.
    return { output: JSON.stringify({
      status: report.status,
      checks: report.checks.map(c => [c.rule_id, c.status, c.expected]),
      gaps: report.coverage.unmapped_ids,
    }) };
  }
}
