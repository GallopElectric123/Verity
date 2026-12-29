const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#${name}"/></svg>`;
const btn = (act, label, sym, cls = '', data = '') => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(data)}">${sym ? icon(sym) : ''}${label}</button>`;
const badge = (label, cls = '', sym = '') => `<span class="badge ${cls}">${sym ? icon(sym) : ''}${esc(label)}</span>`;
const labels = { equals:'原值比对', one_of:'允许列表', sum:'求和', max:'数值上限', max_length:'字数上限', present:'非空检查', manual:'人工复核' };
const statusText = { pass:'已通过', fail:'未通过', review:'待复核' };
const icons = { pass:'Check', fail:'X', review:'Clock3' };
const examples = [
  ['展览导览','为每件展品写一段面向小学生的说明，附上名称和年代。每段不超过 50 字，不推断未知年代。','A17 白瓷瓶，年代不详，瓶身绘有花纹。\nA21 青铜镜，汉代，背面有云纹。'],
  ['预算汇总','请汇总工作坊三项费用，列出合计和负责人，并检查是否超过预算。','场地 1200 元，物料 540 元，交通 280 元。项目负责人陆青。'],
  ['发布说明','写一份更新公告，包含版本号、日期、更新摘要和一句风险提示，摘要不超过 80 字。','版本 v2.4.1，发布日 5 月 7 日。新增本地自动保存，修复了断网丢失草稿的问题。旧版用户升级前需要备份。'],
];
let step = 0, brief = { request:'', materials:'', answers:[] }, questions = [], draft, task, filter = 'all';
let agent = 'Agent', controller, timer, toastTimer, showing = -1;
let historyList = JSON.parse(sessionStorage.getItem('verity-tasks') || '[]');
const latest = () => task?.runs.at(-1);
const stamp = iso => new Date(iso).toLocaleString('zh-CN', { hour12:false });
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => $('toast').hidden = true, 5000);
}
function modal(title, content) {
  $('dialog').innerHTML = `<div class="modal"><div class="between"><h2>${esc(title)}</h2>${btn('close','关闭','X','sm')}</div>${content}</div>`;
  if (!$('dialog').open) $('dialog').showModal();
}
async function api(action, body) {
  const res = await fetch('/api/' + action, { method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body), signal:controller?.signal });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || '请求出错，请重试。');
  return data;
}
async function loading(label, job) {
  if (controller) return;
  controller = new AbortController();
  let seconds = 0;
  $('busy').innerHTML = `<div class="card loading"><div class="spinner"><img src="/mark.svg" alt=""></div>
    <h2>${esc(label)}</h2><small>${esc(agent)} · <span id="seconds">0</span> 秒</small>
    ${btn('cancel','取消','Square','sm outline')}</div>`;
  $('busy').hidden = false;
  document.querySelector('main').inert = document.querySelector('header').inert = true;
  timer = setInterval(() => $('seconds').textContent = ++seconds, 1000);
  try { await job(); }
  finally {
    controller = null;
    clearInterval(timer);
    $('busy').hidden = true;
    document.querySelector('main').inert = document.querySelector('header').inert = false;
  }
}
function nav() {
  $('nav').innerHTML = `<span class="connection"><i class="dot"></i>${esc(agent)}</span>
    ${btn('history','历史<span>记录</span>','History')}
    ${btn('new','新任务','Plus','dark')}`;
}
function render(n = step, move = true) {
  step = n;
  nav();
  $('steps').innerHTML = ['描述任务','澄清需求','确认规则','执行与核验'].map((label,i) =>
    `${i ? '<div class="line '+(i<=step?'done':'')+'"></div>' : ''}<div class="step ${i === step?'active':i < step?'done':''}">
      <span>${i<step? icon('Check'):i+1}</span>${label}</div>`).join('');
  $('app').innerHTML = [inputPage, clarifyPage, planPage, reportPage][step]();
  if (move) window.scrollTo({ top:0 });
}
function stage(sym, title, desc) {
  return `<div class="stage"><div class="tile">${icon(sym)}</div><div><b>${title}</b><small>${desc}</small></div></div>`;
}
function inputPage() {
  return `<div class="grid"><div class="card entry">
    <h1>你想让 Agent 完成什么？</h1>
    <p>用自己的话描述任务，Verity 会帮你补齐条件、生成规则并核验结果。</p>
    <label class="label" for="request">${icon('SquarePen')}任务需求</label>
    <div class="composer"><textarea id="request" maxlength="3500" rows="4" placeholder="例如，帮我汇总工作坊的开支，按小组列出金额，并提醒我哪些项目超出了预算。">${esc(brief.request)}</textarea>
      <div class="between"><small class="tabular"><span id="length">${brief.request.length}</span> / 3500</small></div></div>
    <div class="examples"><small>试试示例</small>${examples.map(([name],i)=>btn('example',name,'','',i)).join('')}</div>
    <div class="spacer"></div>
    <div class="between label"><label for="materials">${icon('Files')} 参考资料 <small style="display:inline">选填</small></label>
      ${btn('upload','导入文件','Upload','link')}<input hidden type="file" accept=".txt,.md,.csv,.json" id="file"></div>
    <div class="composer source"><textarea id="materials" rows="4" maxlength="18000" placeholder="粘贴原始数据、会议纪要或其他依据。也可以导入 TXT、Markdown、CSV 或 JSON 文件。">${esc(brief.materials)}</textarea>
      <div class="between"><small class="tabular"><span id="size">${brief.materials.length}</span> / 18000</small></div></div>
    <div class="actions"><small>${icon('ShieldCheck')} 输入会发给 ${esc(agent)}，核验在本机完成。</small>
      ${btn('analyze','分析需求 ' + icon('ArrowRight'),'','primary lg')}</div>
    </div>
    <aside class="stack"><div class="card darkcard"><img src="/layers.svg" alt=""><section><h2>让每条要求都有据可查</h2><p>核对交付内容与原始资料，逐项展示通过、失败和仍需判断的部分。</p></section></div>
    <div class="card"><h2>工作流程</h2>
      ${stage('MessagesSquare','追问关键信息','只确认会改变结果的歧义与缺口。')}
      ${stage('ListChecks','确认验收规则','对照原始要求，查看每一项怎么检查。')}
      ${stage('ScanSearch','生成草稿并逐项核验','展开证据、修改草稿，按原规则复验。')}
    </div></aside></div>`;
}
function sources(b=brief) {
  return `<section class="card sources"><div class="between"><h2>原始依据</h2>${btn('input','调整需求','Pencil','link')}</div>
    <div class="quote">${esc(b.request)}</div>
    ${b.materials?`<div class="spacer"></div><h3>参考资料</h3><div class="quote">${esc(b.materials)}</div>`:''}
    ${b.answers.map(a=>`<div class="sep"></div><small>${esc(a.question)}</small><div class="plain">${esc(a.answer)}</div>`).join('')}</section>`;
}
function heading(title, sub, extra='') {
  return `<div class="title"><div class="grow"><h1>${esc(title)}</h1><div class="subtitle">${esc(sub)}</div></div>${extra}</div>`;
}
function clarifyPage() {
  return `<div class="grid"><section class="card entry">
    ${badge('需要补充 · '+questions.length+' 项','review','MessageCircleQuestionMark')}<div class="spacer"></div>
    <h1>确认${questions.length===1?'这个':'几个'}关键细节</h1><p>选择一个建议，或直接填写你的答案。暂不确定时可以说明原因。</p>
    ${questions.map((q,i)=>`<div class="question"><h3>${i+1}. ${esc(q.question)}</h3>
      <div class="options">${q.options.map((o,j)=>btn('option',esc(o),'','',i+','+j)).join('')}</div>
      <input id="answer${i}" maxlength="1200" aria-label="回答 ${i+1}" placeholder="输入你的回答…"></div>`).join('')}
    <div class="actions">${btn('input','返回修改','ArrowLeft','outline')}${btn('answer','生成验收规则 ' + icon('ArrowRight'),'','primary lg')}</div>
    </section>${sources()}</div>`;
}
const factList = facts => facts.map(f=>`<small>${icon('FileText')} ${esc(f.source)} · <strong>${esc(f.value)}</strong></small>`).join('');
function ruleCard(row, contract) {
  const rules = contract.rules.filter(r=>row.rule_ids.includes(r.id));
  return `<details class="req"><summary class="row">
    <span class="reqid">${esc(row.id)}</span><div class="grow">${esc(row.text)}<small>${rules.map(r=>esc(r.field)).join(' · ')}</small></div>
    ${badge(rules.length ? rules.map(r=>labels[r.op]).join(' / ') : '未绑定', !rules.length || rules.some(r=>r.op==='manual')?'review':'pass')}${icon('ChevronRight','arrow')}
    </summary><div class="reqbody">原始要求 · ${esc(row.source)}
    ${rules.map(r=>`<div class="condition">${esc(r.id)} · ${esc(r.field)} · ${labels[r.op]}</div>
    ${factList(r.refs.map(id=>contract.facts.find(f=>f.id===id)))}<small>${esc(r.description)}</small>`).join('')}
    ${rules.length?'':'尚无验收方法，请补充规则或改为人工检查。'}
    ${rules.length<=1?btn('editRule','调整检查方法','Pencil','link',row.id):btn('json','编辑多条规则','Braces','link')}</div></details>`;
}
function planPage() {
  const c = draft.contract;
  const n = c.rules.filter(r=>r.op==='manual').length;
  const gaps = c.requirements.filter(r=>!r.rule_ids.length);
  return `${heading(draft.title,'逐条展开查看依据和检查方法，确认后锁定本次验收规则。',`<div class="cluster">${btn('editRule','补充要求','Plus','outline')}${btn('json','编辑 JSON','Braces','outline')}</div>`)}
    <div class="grid"><section class="card">
    <div class="between heading"><h2>验收清单 · ${c.requirements.length} 项要求</h2><small>${c.rules.length-n} 条自动检查 · ${n} 条人工检查</small></div>
    ${draft.warnings.map(w=>`<div class="notice review">${esc(w)}</div>`).join('')}
    ${gaps.length?`<div class="notice review">还有 ${gaps.length} 条未绑定，执行后只能保留待审草稿。</div>`:''}
    <div>${c.requirements.map(r=>ruleCard(r,c)).join('')}</div>
    <div class="actions sticky">${btn('input','返回修改','ArrowLeft','outline')}${btn('run','确认并执行','Play','primary lg')}</div>
    </section><aside class="stack">${sources()}<div class="card"><div class="between"><h2>交付字段</h2>${btn('instruction','查看指令','CodeXml','link')}</div>
    <div class="cluster" style="margin-top:13px">${[...new Set(c.rules.map(r=>r.field))].map(f=>badge(f)).join('')}</div>
    <div class="sep"></div><small>${icon('LockKeyhole')} 确认仅用于生成草稿，不会发送或发布。</small></div></aside></div>`;
}

function summary(items) {
  const counts = ['pass','review','fail'].map(k=>items.filter(i=>i.status===k).length);
  const total = items.length;
  const [p,q] = [counts[0]*100/total, (counts[0]+counts[1])*100/total];
  return `<div class="summary"><div class="donut" style="--p:${p}%;--q:${q}%"><div><b>${counts[0]}/${total}</b>自动通过</div></div>
  <div class="grow">${['已通过','待复核','未通过'].map((t,i)=>`<div class="stat"><i class="${['','yellow','red'][i]}"></i>${t}<b>${counts[i]}</b></div>`).join('')}</div></div>`;
}
function detail(row, report, note) {
  const checks = report.checks.filter(c=>row.rule_ids.includes(c.rule_id));
  const status = row.status;
  return `<details class="req" ${status==='fail'?'open':''}><summary class="checkhead">
    <span class="tick ${status}">${icon(icons[status])}</span>
    <div class="grow">${esc(row.text)}<small>${esc(row.id)} · ${checks.map(c=>esc(c.field)).join(' / ')||'无检查方法'}
    ${checks.filter(c=>c.evidence.length>1&&typeof c.expected==='number').map(c=>`<span class="eq">　${esc(c.condition)}</span>`).join('')}</small></div>
    ${badge(note?'已人工确认':row.mode==='unmapped'?'未绑定':statusText[status],note?'pass':status)}${icon('ChevronRight','arrow')}</summary>
    <div class="reqbody"><small>需求来源 · ${esc(row.source)}</small>
    ${checks.map(c=>`<div class="condition">${esc(c.rule_id)} · ${esc(c.condition)}</div>
      <div>实际值　<strong>${esc(JSON.stringify(c.actual))}</strong></div>
      ${c.expected!==null?`<div>依据值　<strong>${esc(JSON.stringify(c.expected))}</strong></div>`:''}
      <div>${esc(c.reason)}</div>${factList(c.evidence)}`).join('')||'请返回规则页补充检查，再重新确认。'}
    ${note?`<div class="notice pass">人工意见 · ${esc(note)}</div>`:''}</div></details>`;
}
function reportPage() {
  const run = showing<0?latest():task.runs[showing];
  const { output, report, approval } = run;
  const { status, coverage, checks } = report;
  const fields = [...new Set([...task.plan.contract.rules.map(r=>r.field),...Object.keys(output)])];
  const extra = checks.filter(c=>!c.rule_id);
  const issues = coverage.items.filter(r=>r.status!=='pass');
  const ok = status==='pass'||approval;
  const current = run===latest();
  const body = fields.map(k=>{
    const v = Object.hasOwn(output,k)?output[k]:null;
    const prev = task.runs[0].output[k];
    const bad = checks.some(c=>c.field===k&&c.status==='fail');
    return `<div class="field ${String(v).length>28?'long':''}"><span class="key">${esc(k)}</span>
      <div class="grow"><strong class="plain ${bad?'problem':''}">${v===null?'缺少字段':esc(v)}</strong>
      ${task.runs[0]!==run && prev!==v ? `<small class="delta">原稿 · ${esc(prev)}</small>`:''}</div></div>`;
  }).join('');
  const buttons = current?`<div class="actions">${btn('revise','修改草稿','Pencil','outline')}
    ${status==='fail' && task.repairs<2?btn('repair','Agent 修正并复验','WandSparkles','primary'):''}
    ${coverage.unmapped_ids.length?btn('rules','补充规则','ListPlus','outline'):''}
    ${status==='review'&&!approval&&!coverage.unmapped_ids.length?btn('review','人工复核','ClipboardCheck','primary'):''}
    ${ok?btn('export','导出交付件','Download','primary'):''}</div>
      ${ok?'<small>交付件包含原始资料与核验记录，请确认分享范围。</small>':''}`:`<div class="actions">${btn('latest','回到当前版本','Undo2','primary')}</div>`;
  const info = approval?'人工意见已绑定本次运行，原始核验状态保留。':status==='fail'?'存在不符合要求的内容，修正后按原规则复验。':coverage.unmapped_ids.length?'有要求尚未绑定检查，请先补充规则。':status==='review'?'自动检查已完成，仍需人工判断后才能交付。':'已通过当前检查，仅适用于本次确认的范围。';
  return `${heading(task.title,`${esc(agent)} · ${stamp(run.time)} · ${coverage.mapped}/${coverage.total} 条要求已关联`,
    `<div class="cluster">${badge(!current?'历史版本':approval?'已人工确认':statusText[status],ok?'pass':status,ok?'CircleCheck':'ClipboardList')}${btn('rules','查看规则','ListChecks','outline')}${btn('trace','运行记录','History','outline')}</div>`)}
    <div class="grid report"><div class="stack"><section class="card">
    <div class="between heading"><h2 class="row">${icon('FileText','section-icon')}${ok?'交付内容':'候选草稿'}</h2>
    <div class="row">${btn('copy','复制','Copy','sm')}${badge(({run:'Agent 生成',repair:'Agent 修正',verify:'手动修订'})[run.action])}</div></div>
    <div class="fields">${body}</div>
    <div class="notice ${ok?'pass':status}">${icon(ok?'CircleCheck':'Info')}${info}</div>
    ${buttons}</section>${sources(task.brief)}</div>
    <section class="card" id="results"><div class="between"><h2>核验报告</h2>${btn('data','查看 JSON','Braces','link')}</div>
    ${summary(coverage.items)}
    ${extra.map(c=>`<div class="notice fail">额外字段 · ${esc(c.field)}　${esc(c.reason)}</div>`).join('')}
    <div class="tabs">${btn('all','全部要求 '+coverage.total,'',filter==='all'?'on':'')}${btn('issues',(approval?'人工确认 ':'待处理 ')+(issues.length+extra.length),'',filter==='issues'?'on':'')}</div>
    <div>${(filter==='all'?coverage.items:issues).map(i=>detail(i,report,approval?.notes[i.id])).join('')}
    ${filter!=='all'&&!issues.length?'<div class="quote">已登记的要求均通过。</div>':''}</div>
    <div class="meta">RUN · ${esc(report.run_id.slice(0,8))}　/　VERITY 0.3</div>
    </section></div>`;
}

function useTask(data) {
  task = data;
  brief = task.brief;
  draft = { title: task.title, contract: task.plan.contract, warnings: task.warnings, plan:task.plan };
  filter = 'all';
  showing = -1;
  const id = task.plan.contract_id;
  history.replaceState(null,'','/?task='+id);
  historyList = [{ id, title:task.title, time:latest().time },...historyList.filter(h=>h.id!==id)].slice(0,12);
  sessionStorage.setItem('verity-tasks',JSON.stringify(historyList));
  render(3);
}
async function analyze() {
  if (!brief.request.trim()) { $('request')?.focus(); return toast('先写下你要交付的内容。'); }
  await loading(brief.answers.length?'正在整理验收规则':'正在分析需求与依据',async()=>{
    const result = await api('plan',brief);
    if (result.status==='clarify') {
      questions = result.questions;
      render(1);
    } else {
      draft = result;
      await prepareDraft(draft.contract);
    }
  });
}
async function prepareDraft(contract) {
  const plan = await api('prepare',{ title:draft.title, brief, contract, warnings:draft.warnings });
  if (plan.status==='needs_input') {
    modal('补齐检查依据',plan.questions.map((q,i)=>`<label class="stack">${esc(q.question)}
      <input id="fact${i}" placeholder="填写依据值，文本形式的数字请带双引号"></label>`).join('')+`<div class="actions">${btn('facts','重新准备','Check','primary')}</div>`);
    $('dialog').pending = { plan, contract };
    return;
  }
  draft = { ...draft, contract:plan.contract, plan };
  $('dialog').close();
  history.replaceState(null,'','/');
  render(2);
}
function editRule(id) {
  const c=draft.contract;
  const row=c.requirements.find(q=>q.id===id);
  const rule=c.rules.find(r=>row?.rule_ids.includes(r.id));
  const fields=[...new Set(c.rules.map(r=>r.field))];
  const op=rule?.op||'manual';
  const values=(rule?.refs||[]).map(ref=>JSON.stringify(c.facts.find(f=>f.id===ref).value)).join('\n');
  modal(row?'调整检查方法':'补充一条要求',`<div class="edit">
    <label>具体要求<input id="ruleText" maxlength="500" placeholder="例：正文不能承诺赠品" value="${esc(row?.text)}"></label>
    <label>检查哪个字段<input id="field" list="fields" maxlength="90" placeholder="选择已有字段或输入新字段" value="${esc(rule?.field)}"></label>
    <datalist id="fields">${fields.map(f=>`<option value="${esc(f)}"></option>`).join('')}</datalist>
    <label>检查方法<select id="op">${Object.entries(labels).map(([k,label])=>`<option value="${k}" ${op===k?'selected':''}>${label}</option>`).join('')}</select></label>
    <div id="params" ${['present','manual'].includes(op)?'hidden':''}><label>比对依据<textarea id="values" rows="3" placeholder="每行填写一个值">${esc(values)}</textarea></label>
    <p>求和与允许列表可以填写多行。其余方法只填一个值。用双引号保留文本类型，例如 "120"。</p></div>
    <div class="actions"><small>保存后会生成新快照，需再次确认。</small>${btn('saveRule','保存规则','Check','primary',''+id)}</div>
  </div>`);
}
function saveRule() {
  const c=structuredClone(draft.contract);
  const id=$('dialog').querySelector('[data-act=saveRule]').dataset.id;
  const text=$('ruleText').value.trim(), field=$('field').value.trim(), op=$('op').value;
  if(!text||!field) throw new Error('请填写要求和检查字段。');
  const uid=()=>crypto.randomUUID().slice(0,8);
  const row=c.requirements.find(q=>q.id===id) || { id:'Q-'+uid(),rule_ids:[] };
  if(!id) c.requirements.push(row);
  const old=c.rules.find(r=>r.id===row.rule_ids[0]);
  const refs=[];
  if(!['manual','present'].includes(op)) {
    for(const line of $('values').value.split('\n').map(s=>s.trim()).filter(Boolean)) {
      let value;
      try{ value=JSON.parse(line); }catch{ value=line; }
      if(!['number','string','boolean'].includes(typeof value)) throw new Error('每行只支持一个数字、文本或布尔值。');
      const match=c.facts.find(f=>old?.refs.includes(f.id)&&f.value===value&&!refs.includes(f.id));
      if(match) refs.push(match.id);
      else {
        const key='F-'+uid();
        c.facts.push({id:key,source:'用户补充 · '+row.id,value});
        refs.push(key);
      }
    }
    if(!refs.length) throw new Error('请补充比对依据。');
  } else if(op==='manual'&&old?.op==='manual') refs.push(...old.refs);
  const ruleId='R-'+uid();
  row.text=text;
  row.source='用户确认 · '+(row.source||row.id);
  row.rule_ids=[ruleId];
  c.rules.push({ id:ruleId,field,op,refs,description:text });
  c.rules=c.rules.filter(r=>c.requirements.some(q=>q.rule_ids.includes(r.id)));
  c.facts=c.facts.filter(f=>c.rules.some(r=>r.refs.includes(f.id)));
  return prepareDraft(c);
}
function traceView() {
  modal('运行记录',`<small>每次修改后使用相同的规则重新核验。保留首稿和最近 11 次运行。</small>
    <div class="quote meta">快照 ID　${esc(task.plan.contract_id)}</div>
    ${task.runs.map((r,i)=>`<button data-act="view" data-id="${i}" class="history">
    <span class="grow">${stamp(r.time)} · ${({run:'Agent 生成',verify:'手动复验',repair:'自动修正'})[r.action]}
      <small>${esc(r.report.run_id.slice(0,8))}${r===latest()?' · 当前':''}</small></span>${badge(r.approval?'人工确认':statusText[r.report.status],r.report.status)}${icon('ChevronRight')}</button>`).reverse().join('')}`);
}
function revise() {
  const fields = [...new Set([...task.plan.contract.rules.map(r=>r.field), ...Object.keys(latest().output)])];
  const form = fields.map((key,i)=>{
    const val = latest().output[key] ?? '';
    const extra = !task.plan.contract.rules.some(r=>r.field===key);
    return `<div class="between label"><label for="val${i}">${esc(key)}</label>
      <select id="kind${i}" aria-label="值类型" class="sm">${['string','number','boolean',...(extra?['delete']:[])].map(k=>
      `<option value="${k}" ${typeof val===k?'selected':''}>${({string:'文本',number:'数字',boolean:'布尔值',delete:'删除额外字段'})[k]}</option>`).join('')}</select></div>
      <textarea id="val${i}" rows="${String(val).length>30?4:1}" maxlength="8192">${esc(val)}</textarea><br>`;
  }).join('');
  modal('修改候选草稿',form+`<div class="actions"><small>原有复核意见仅适用于旧版本。</small>${btn('verify','保存并复验','ScanSearch','primary')}</div>`);
  $('dialog').fields=fields;
}
function revisedOutput() {
  const out = Object.create(null);
  $('dialog').fields.forEach((key,i)=>{
    const type=$('kind'+i).value, raw=$('val'+i).value;
    if (type==='delete') return;
    if (type==='number' && (!raw.trim() || !Number.isFinite(Number(raw)))) throw new Error(key+' 需要填写有效数字');
    if (type==='boolean' && !['true','false'].includes(raw)) throw new Error(key+' 需要 true 或 false');
    out[key]=type==='number'? Number(raw) : type==='boolean' ? raw==='true' : raw;
  });
  return out;
}
function pendingReview() {
  return latest().report.coverage.items.filter(r=>r.status==='review');
}
function preview(run) {
  return Object.entries(run.output).map(([key,v])=>key+'　'+v).join('\n');
}
function exportFile() {
  const run=latest();
  if (run.report.status!=='pass'&&!run.approval) return;
  const data=[task.title,preview(run),'本次核验依据与记录',JSON.stringify(task,null,2)].join('\n\n');
  const url=URL.createObjectURL(new Blob([data],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url; link.download='Verity-'+run.report.run_id.slice(0,8)+'.txt'; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}

async function act(el) {
  const {act:a,id} = el.dataset;
  if(a==='close') return $('dialog').close();
  if(a==='cancel') return controller?.abort();
  if(a==='new') {
    brief={request:'',materials:'',answers:[]}; draft=task=undefined;
    history.replaceState(null,'','/'); render(0); return;
  }
  if(a==='history') {
    modal('历史记录',`<small>此标签页的最近 12 项任务。服务重启或快照过期后无法恢复。</small>
      ${historyList.map(h=>`<button class="history" data-act="load" data-id="${esc(h.id)}"><span class="grow">${esc(h.title)}<small>${stamp(h.time)}</small></span>${icon('ChevronRight')}</button>`).join('')||'<p class="quote">暂无已执行的任务。</p>'}`);
    return;
  }
  if(a==='load') { $('dialog').close(); return useTask(await api('read',{contract_id:id})); }
  if(a==='example') {
    const [,request,materials]=examples[id];
    if (($('request').value.trim()||$('materials').value.trim())&&!confirm('用示例替换当前输入？')) return;
    brief={request,materials,answers:[]}; render(0,false); return;
  }
  if(a==='upload') return $('file').click();
  if(a==='input') { history.replaceState(null,'','/'); render(0); return; }
  if(a==='analyze') {
    const request=$('request').value.trim(), materials=$('materials').value;
    brief={request,materials,answers:request===brief.request&&materials===brief.materials?brief.answers:[]};
    return analyze();
  }
  if(a==='option') {
    const [i,j]=id.split(',');
    $('answer'+i).value=questions[i].options[j];
    el.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===el));
    return;
  }
  if(a==='answer') {
    const added=questions.map((q,i)=>({question:q.question,answer:$('answer'+i).value.trim()}));
    if(added.some(v=>!v.answer)) throw new Error('请补充每一项回答，不确定时可填“暂不确定”。');
    if(brief.answers.length+added.length>9) throw new Error('追问较多，请返回修改并在需求中明确说明。');
    const old=brief;
    brief={...brief,answers:[...brief.answers,...added]};
    try{await analyze();}catch(e){brief=old;throw e;}
    return;
  }
  if(a==='editRule') return editRule(id);
  if(a==='saveRule') return saveRule();
  if(a==='facts') {
    const {plan,contract}=$('dialog').pending;
    plan.questions.forEach((q,i)=>{
      const fact=contract.facts.find(f=>f.id===q.id);
      const value=$('fact'+i).value.trim();
      if(!value) throw new Error('请补齐依据。');
      try{fact.value=JSON.parse(value);}catch{fact.value=value;}
      fact.source='用户补充 · '+q.id;
    });
    return prepareDraft(contract);
  }
  if(a==='json') return modal('编辑验收规则',`<small>保留原始 goal。调整 facts、rules 或 requirements 后系统会检查引用并新建快照。</small><textarea rows="16" id="contract" class="code" spellcheck="false">${esc(JSON.stringify(draft.contract,null,2))}</textarea>
    <div class="actions">${btn('close','取消','','outline')}${btn('save','校验并保存','Check','primary')}</div>`);
  if(a==='save') return prepareDraft(JSON.parse($('contract').value));
  if(a==='instruction') return modal('执行指令',`<pre class="code">${esc(draft.plan.instruction)}</pre>`);
  if(a==='rules') return modal('本版验收规则',`<small>展开单项查看绑定依据。修改规则会建立新的快照，当前记录仍可从历史中查看。</small>
    <div>${task.plan.contract.requirements.map(r=>ruleCard(r,task.plan.contract)).join('')}</div>
    <div class="actions">${btn('close','返回报告','','outline')}${btn('replan','重新确认规则','ListChecks','primary')}</div>`);
  if(a==='replan') return prepareDraft(task.plan.contract);
  if(a==='run') return loading('Agent 正在生成并核验',async()=>useTask(await api('run',{contract_id:draft.plan.contract_id,confirm:true})));
  const run=showing<0?latest():task.runs[showing];
  const ids={contract_id:task.plan.contract_id,run_id:latest().report.run_id};
  if(a==='revise') return revise();
  if(a==='verify') return useTaskAfterDialog(await api('verify',{...ids,output:revisedOutput()}));
  if(a==='repair') return loading('Agent 正在按依据修正',async()=>useTask(await api('repair',ids)));
  if(a==='issues'||a==='all') {filter=a; render(3,false);return;}
  if(a==='trace') return traceView();
  if(a==='view'||a==='latest') {
    showing=a==='latest'?-1:Number(id); $('dialog').close();filter='all'; render(3); return;
  }
  if(a==='copy') {
    const prefix=run===latest()&&(run.approval||run.report.status==='pass')?'':'【待审草稿】\n';
    await navigator.clipboard.writeText(prefix+preview(run));return toast('已复制到剪贴板');
  }
  if(a==='data') return modal('核验报告 JSON',`<pre class="code">${esc(JSON.stringify(run.report,null,2))}</pre>`);
  if(a==='review') return modal('逐项人工复核',`<small>仅在确认内容符合要求后提交。有问题时先返回修改草稿。</small>
    <div class="quote">${esc(preview(run))}</div>${pendingReview().map((item,i)=>`<div class="spacer"></div>
    <label for="reason${i}">${esc(item.text)}</label><small>${esc(item.source)}</small><textarea rows="2" maxlength="500" placeholder="填写判断依据…" id="reason${i}"></textarea>`).join('')}
    <div class="actions">${btn('close','暂不确认','','outline')}${btn('approve','确认本版内容','Check','primary')}</div>`);
  if(a==='approve') {
    const notes=Object.fromEntries(pendingReview().map((item,i)=>[item.id,$('reason'+i).value.trim()]));
    if (Object.values(notes).some(v=>!v)) throw new Error('请逐条填写复核依据。');
    return useTaskAfterDialog(await api('approve',{...ids,notes}));
  }
  if(a==='export') return exportFile();
}
function useTaskAfterDialog(data) { $('dialog').close();useTask(data); }
function showError(e) {
  const message=e.name==='AbortError'?'已取消。':e.message||'操作失败';
  if(!$('dialog').open) return toast(message);
  $('error')?.remove();
  $('dialog').querySelector('.modal').insertAdjacentHTML('beforeend',`<div class="notice fail" id="error">${esc(message)}</div>`);
  $('error').scrollIntoView();
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(el) act(el).catch(showError);
});
document.addEventListener('input',e=>{
  const id=e.target.id;
  if(id==='request') $('length').textContent=e.target.value.length;
  if(id==='materials') $('size').textContent=e.target.value.length;
  if(id.startsWith('answer')) e.target.previousElementSibling.querySelectorAll('button').forEach(b=>b.classList.remove('on'));
});
document.addEventListener('change', async e=>{
  if(e.target.id==='op') $('params').hidden=['manual','present'].includes(e.target.value);
  if(e.target.id!=='file') return;
  const f=e.target.files[0];
  if(!f) return;
  e.target.value='';
  if(f.size>72000||!/[.](csv|txt|json|md)$/i.test(f.name)) return toast('请使用不超过 18,000 字符的 UTF-8 文本资料。');
  try {
    const value=[$('materials').value,await f.text()].filter(Boolean).join('\n');
    if(value.length>18000) return toast('资料超过 18,000 字符，请先精简。');
    $('materials').value=value; $('size').textContent=value.length;toast('已导入 '+f.name);
  }catch{toast('读取失败，请粘贴资料。');}
});
render(0);
try {
  agent=(await (await fetch('/api/info')).json()).agent;
  const id=new URLSearchParams(location.search).get('task');
  if(id) useTask(await api('read',{contract_id:id}));
  else { nav(); if (!$('request').value && !$('materials').value) render(0,false); }
} catch(e) { showError(e); }
