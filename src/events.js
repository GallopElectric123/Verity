function startDraft(text,src){
 raw=text;original=raw;from=src;reviewed=false;saveID=null;goto(2);
}
function fix(pos){
 let items=checks();let lines=raw.trim().split(/\r?\n/);
 if(pos===-1){let unchanged=items.find(p=>p.manual);
 raw=items.filter(p=>!p.extra&&!p.manual).map(p=>p.key+'：'+p.val).concat(unchanged?[noteKey()+'：'+(unchanged.got||unchanged.val)]:[]).join('\n')}
 else {let f=items[pos],key=line=>line.match(/^\s*([^:：\n]{1,30})[:：]/)?.[1].trim();
 if(f.extra){let ks=items.filter(x=>!x.extra).map(x=>x.key);lines=lines.filter(x=>ks.includes(key(x)))}
 else {lines=lines.filter(x=>key(x)!==f.key);lines.splice(pos,0,f.key+'：'+f.val)}
 raw=lines.join('\n')}
 render(false);toast(checks().every(p=>p.pass)?'已重新核验，全部通过':'已重新核验，请查看剩余项目');
}
function verify(){
 let k=noteKey(),lines=raw.trim().split(/\r?\n/).filter(t=>t.match(/^\s*([^:：\n]{1,30})[:：]/)?.[1].trim()===k);
 if(lines.length!==1||!lines[0].replace(/^[^:：]+[:：]/,'').trim()){editModal(false);return error('请保留一行非空的“'+k+'”。')}
 modal('请人工核对'+k,`<div class="soft pre">${E(lines[0])}</div><p class="lead">这部分无法靠字段匹配判断。请确认它没有引入无依据的事实、额外数字或未经验证的因果关系。</p><div class="actions">${B('edit','修改内容','Pencil','outline')}${B('reviewed','我已核对','Check','primary')}</div>`);
}
function plainReport(){
 let a=checks().filter(p=>!p.extra);
 return s.k?`${a[0].got} · ${title()}\n\n${a.slice(1).map(x=>x.key+'：'+x.got).join('\n')}`:`推广渠道分析报告\n\n以${a[0].got}为评判指标，${a[1].got} 在 ${s.data.length} 个渠道中表现最佳，指标结果为 ${a[2].got}。\n数据来源：${a[3].got}\n${s.advice?'行动建议：'+a[4].got+'\n':''}\n${calc().rows.map(r=>r.name+' · '+fmt(r.x)).join('\n')}`;
}
async function copy(t){try{await navigator.clipboard.writeText(t);if(d.open){let x=$('#merr');x.style.color='var(--teal)';x.textContent='已复制';setTimeout(()=>{x.textContent='';x.style.color=''},1400)}else toast('已复制到剪贴板')}catch(e){modal('复制文本',`<textarea class="editing" id="copyIt" readonly>${E(t)}</textarea><p class="lead">已选中文本，可使用系统复制功能。</p>`);$('#copyIt').select()}}
function download(){
 if(!checks().every(f=>f.pass))return;
 let t=plainReport()+'\n\n核验记录\n'+checks().map(x=>'✓ '+x.key+' · '+(x.manual?'人工确认':x.why)).join('\n')+'\n\n核验范围仅限上述字段，不验证原始资料的真实性。';
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',t],{type:'text/plain;charset=utf-8'}));a.download='Verity-'+(s.k?title():'推广渠道分析')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
const KEY='verity-workspace-1';
function records(){try{let x=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(x)?x.filter(r=>r&&r.s?.ver===1&&Array.isArray(r.s.data)):[]}catch(e){return []}}
function save(){
 try{saveID=saveID||Date.now();const all=records().filter(x=>x.id!==saveID);all.unshift({s,raw,original,from,reviewed,time:Date.now(),id:saveID});localStorage.setItem(KEY,JSON.stringify(all.slice(0,12)))}catch(e){toast('浏览器未开放本地存储，结果只在当前页面保留')}
}
function historyList(){
 let all=records();modal('任务记录',all.length?`<p class="lead">保留本浏览器最近 12 份已交付任务。打开记录将替换当前工作区。</p><div class="space stack">${all.map((a,i)=>`<div class="row"><button data-go="load:${i}" class="tasklink grow">${I(a.s.k?'FileText':'ChartColumn')}<div class="grow"><div class="cut">${E(a.s.task)}</div><div class="sm muted">${E(new Date(a.time).toLocaleString())} · ${E(a.from)}</div></div></button>${B('remove:'+i,'','Trash2','outline','删除记录')}</div>`).join('')}</div>`:`<div class="soft center">暂无已交付任务</div><p class="lead">通过全部核验并查看交付结果后，这里会保留记录。数据仅保存在当前浏览器。</p>`)
}
function help(){modal('Verity 演示说明',`<div class="win">${I('ShieldCheck')}先把目标变成能检查的规则，再决定哪些内容可以交付。</div>
${block('1　明确需求','从渠道分析或材料写作开始。试着切换评判指标，或修改原始资料。演示支持两类任务，描述中的关键词可预选部分选项，最终以手动确认的规则为准。')}
${block('2　设置约束','选择精度和输出范围，工作台同步生成可复制给模型的指令。')}
${block('3　试一次错误','点“验证示例草稿”，检查特意放入的两处错误。也可以粘贴符合指令格式的模型回答，或直接从原始资料生成。')}
${block('4　查看依据','展开验收项看计算过程，修正后可复制或下载结果。仅指定字段进行确定性核验，自由表达需要人工确认。')}
<div class="soft space txt-small">离线运行，没有接入云端模型。样例数据均为虚构。系统不验证来源本身真伪，不对任意开放文本做事实判定。</div>`)}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-go]');if(!b||b.disabled)return;
 const [go,num]=b.dataset.go.split(':'),i=+num;
 switch(go){
 case 'close':closeModal();break;
 case 'examples':openCases(false);break;
 case 'new':openCases(true);break;
 case 'example':case 'empty':closeModal();reset(i,go==='empty');break;
 case 'help':help();break;
 case 'history':historyList();break;
 case 'load':{let x=records()[i];if(!x)return;closeModal();s=x.s;raw=x.raw;original=x.original;from=x.from;reviewed=x.reviewed;saveID=x.id;goto(checks().every(p=>p.pass)?3:2);break}
 case 'remove':{let l=records();l.splice(i,1);localStorage.setItem(KEY,JSON.stringify(l));historyList();break}
 case 'pick':s.choice=i;syncOptions();break;
 case 'step':if(i<stage)goto(i);break;
 case 'why':modal('为什么需要澄清？',s.k?`<p>报名提醒要说清截止时间和入口。到场通知更需要时间与地点。你选择的用途会决定哪些字段必须从原文中找到依据。</p>`:`<p>同一份数据里，报名最多、转化率最高、成本最低的渠道可能不同。先选择业务目标，才能确定计算公式和排名依据。</p>${reportTable()}`);break;
 case 'row':{let r=calc().rows[i];modal(E(r.name)+' · 计算依据',`<div class="soft">${title()}<h2 class="space">${r.x===null?'没有报名，不计算平均成本':equation(r)}</h2></div>${reportTable()}<div class="actions">${B('close','关闭','','outline')}${B('source','查看原表','Table2','primary')}</div>`,true);break}
 case 'source':editSource();break;
 case 'upload':upload();break;
 case 'saveText':{let rows=buffer.map(([k,v],j)=>[k,$('#fact'+j).value.trim()]);if(!rows[0][1])return error('请先填写活动名称。');applyData(rows,'活动原始资料.txt');break}
 case 'reopen':closeModal();goto(0);editSource();break;
 case 'addRow':if(buffer.length===6)return error('最多 6 个渠道。');buffer=readRows();buffer.push(['','','','']);dataDialog();break;
 case 'delRow':if(buffer.length<=2)return error('至少保留 2 个渠道。');buffer=readRows();buffer.splice(i,1);dataDialog();break;
 case 'saveData':try{applyData(validate(readRows()),s.name)}catch(e){error(e.message)}break;
 case 'second':if(!s.task.trim())return error('请写下你希望完成的任务。');goto(1);break;
 case 'precision':s.precision=i;render(false);break;
 case 'advice':s.advice=!!i;render(false);break;
 case 'showPrompt':modal('完整生成指令',`<div class="prompt">${E(promptText())}</div><div class="actions">${B('close','关闭','','outline')}${B('copyPromptIn','复制完整指令','Copy','primary')}</div>`,true);break;
 case 'copyPromptIn':case 'copyPrompt':copy(promptText());break;
 case 'paste':editModal(true);break;
 case 'edit':editModal(false);break;
 case 'recheck':startDraft(raw,'上一份草稿 · 重新核验');break;
 case 'simulate':startDraft(mkDraft(true),'示例草稿 · 人工设错');break;
 case 'clean':startDraft(mkDraft(false),'本地规则生成');break;
 case 'savePaste':case 'saveEdit':{let t=$('#edited').value.trim();if(!t)return error('请先填写草稿。');closeModal();if(go==='savePaste')startDraft(t,'外部回答');else{raw=t;reviewed=false;saveID=null;goto(2)}break}
 case 'fixall':fix(-1);break;
 case 'fix':fix(i);break;
 case 'verify':case 'review':verify();break;
 case 'reviewed':reviewed=true;closeModal();render(false);break;
 case 'original':modal('原稿与当前内容',`<div class="split"><div><h3>原始草稿</h3><div class="prompt space">${E(original)}</div></div><div><h3>当前版本</h3><div class="prompt space">${E(raw)}</div></div></div><p class="lead">${original===raw?'当前尚无改动。':'已按原始资料核对。原稿保留供比对。'}</p>`,true);break;
 case 'final':if(checks().every(p=>p.pass)){save();goto(3)}else toast('请先完成剩余验收项');break;
 case 'download':download();break;
 case 'copyReport':copy(plainReport());break;
 }
});
reset();
