import { z } from 'zod';
import { createVerifier, prepareInput } from './contracts.mjs';
import { analyze, briefSchema, compose } from './planner.mjs';
import { generate } from './runner.mjs';

const id = z.string().uuid();
const prepare = z.strictObject({
  brief: briefSchema, contract: prepareInput, title: z.string().trim().min(1).max(80),
  warnings: z.array(z.string().max(300)).max(64).default([]),
});
const decision = z.record(z.string(), z.string().trim().min(1).max(500));
const trimStore = map => { if (map.size >= 64) map.delete(map.keys().next().value); };

export function workflow(model = generate) {
  const verifier = createVerifier();
  const tasks = new Map();
  return async function dispatch(action, data, signal) {
    if (action === 'plan') return analyze(briefSchema.parse(data), model, signal);
    if (action === 'prepare') {
      const { brief, contract, title, warnings } = prepare.parse(data);
      if (!contract.requirements || brief.request !== contract.goal) {
        throw new Error('请保留需求清单。原始目标变更后需要重新分析。');
      }
      const plan = verifier.prepare(contract);
      if (plan.status === 'needs_input') return plan;
      trimStore(tasks);
      tasks.set(plan.contract_id, { title, brief, plan, warnings, runs: [], repairs: 0 });
      return plan;
    }
    const contract_id = id.parse(data.contract_id);
    const task = tasks.get(contract_id);
    if (!task) throw new Error('任务已失效，请重新准备并确认。');
    const { brief, plan, runs } = task;
    const last = runs.at(-1);
    const view = () => structuredClone({ ...task, busy: undefined });
    if (action === 'read') return view();
    if (task.busy) throw new Error('当前任务正在运行，请稍候。');
    if (action === 'run') {
      if (last || data.confirm !== true) throw new Error('请确认当前快照，已生成的任务请使用复验。');
    } else if (!last || data.run_id !== last.report.run_id) {
      throw new Error('请刷新后使用最新一版结果。');
    }
    if (action === 'approve') {
      const notes = decision.parse(data.notes);
      const needs = last.report.coverage.items.filter(i => i.status === 'review');
      if (last.report.status !== 'review' || !needs.length || needs.some(i => i.mode === 'unmapped' || !Object.hasOwn(notes, i.id))
        || Object.keys(notes).length !== needs.length || last.approval) {
        throw new Error('存在错误、未绑定要求、缺失意见或已完成复核。');
      }
      last.approval = { run_id: data.run_id, notes, time: new Date().toISOString() };
      return view();
    }
    if (!['run', 'verify', 'repair'].includes(action)) throw new Error('未知操作。');
    if (action === 'repair' && (task.repairs >= 2 || last.report.status !== 'fail')) {
      throw new Error('仅可对未通过的结果自动修正，最多两轮。');
    }
    task.busy = true;
    try {
      const repair = action === 'repair' ? { output: last.output, checks: last.report.checks.filter(c => c.status === 'fail') } : undefined;
      const output = action === 'verify' ? data.output : await compose(plan, brief, model, signal, repair);
      if (signal?.aborted) throw new Error('操作已取消。');
      const report = verifier.verify({ contract_id, output });
      if (action === 'repair') task.repairs++;
      if (runs.length >= 12) runs.splice(1, 1);
      runs.push({ output, report, action, time: new Date().toISOString() });
      return view();
    } finally {
      task.busy = false;
    }
  };
}
