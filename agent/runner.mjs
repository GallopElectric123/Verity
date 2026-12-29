import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const limit = 120_000;
const unavailable = 'Codex 未能完成任务。请检查 codex login status、CLI 版本和网络后重试。';

function parse(text) {
  try { return JSON.parse(text); }
  catch { throw new Error('模型未返回有效 JSON。请重试或简化输入。'); }
}

async function codex(prompt, schema, signal) {
  const dir = await mkdtemp(join(tmpdir(), 'verity-'));
  try {
    const output = join(dir, 'output.json');
    const spec = join(dir, 'schema.json');
    await writeFile(spec, JSON.stringify(schema));
    const args = [
      'exec', '--ignore-user-config', '--no-subagents', '--no-read-memories',
      ...['apps', 'plugins', 'shell_tool', 'unified_exec', 'hooks', 'host_skills_read', 'in_app_browser']
        .flatMap(name => ['--disable', name]),
      '--web-search', 'disabled', '-s', 'read-only', '--skip-git-repo-check', '--ephemeral',
      '--effort', 'low', '--color', 'never', '--output-schema', spec, '-o', output, '-',
    ];
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
      !/^(?:OPENAI_API_KEY|VERITY_.*|CODEX_(?:THREAD_ID|SESSION_ID|APP_TOOLS_PIPE_PATH|MCP_.*))$/i.test(k)));
    await new Promise((resolve, reject) => {
      const child = spawn(process.env.VERITY_CODEX || 'codex', args, {
        env, cwd: dir, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'], signal,
      });
      child.on('error', () => reject(new Error(unavailable)));
      child.once('close', code => code === 0 ? resolve() : reject(new Error(unavailable)));
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    });
    return parse(await readFile(output, 'utf8'));
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  }
}

async function compatible(prompt, schema, signal) {
  const url = new URL(process.env.VERITY_API_URL);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('远程模型需使用 HTTPS。');
  }
  if (!process.env.VERITY_MODEL) throw new Error('服务端缺少 VERITY_MODEL 配置。');
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.VERITY_API_KEY) headers.Authorization = 'Bearer ' + process.env.VERITY_API_KEY;
  const res = await fetch(url, {
    signal, method: 'POST', redirect: 'error', headers,
    body: JSON.stringify({
      model: process.env.VERITY_MODEL, messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_schema', json_schema: { name: 'verity', strict: true, schema } },
    }),
  });
  if (!res.ok) throw new Error('模型接口请求失败，HTTP ' + res.status);
  return parse((await res.json()).choices?.[0]?.message?.content);
}

export const agentName = process.env.VERITY_API_URL ? '自定义模型' : 'Codex CLI';

export async function generate(prompt, schema, abort) {
  const signal = AbortSignal.any([AbortSignal.timeout(limit), ...(abort ? [abort] : [])]);
  try {
    return await (process.env.VERITY_API_URL ? compatible : codex)(prompt, schema, signal);
  } catch (err) {
    if (signal.aborted) throw new Error('已取消或等待模型超时。可以重试。');
    if (err.code || err instanceof TypeError) throw new Error('无法连接模型，请检查服务端配置。');
    throw err;
  }
}
