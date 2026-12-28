function formatReport(list=checks(),final=false){
 let f=list.filter(p=>!p.extra&&!p.manual);
 let val=i=>final?E(f[i].got):`<mark class="${f[i].pass?'':'err'}">${E(f[i].got||'缺失')}</mark>`;
 let note=list.find(x=>x.manual),other=list.find(x=>x.extra);
 let text=s.k?`<h2>${val(0)} · ${title()}</h2><div class="space">${f.slice(1).map((p,i)=>`<p>${p.key}　${val(i+1)}</p>`).join('')}</div>`:`<h2>推广渠道分析报告</h2><p class="space">以${val(0)}为评判指标，<b>${val(1)}</b> 在 ${s.data.length} 个渠道中表现最佳，指标结果为 <b>${val(2)}</b>。</p><p class="space txt-small">数据来源　${val(3)}</p>`;
 return `<article class="draft soft space">${text}${note?`<p class="space"><b>${noteKey()}　</b>${E(note.got||'缺失')}</p>`:''}${other?`<p><mark class="err">${E(other.got)}</mark></p>`:''}</article>`;
}
function checkPanel(list,final=false){
 let ok=list.filter(a=>a.pass).length,pass=ok===list.length;
 return frame(header(h(final?'核验依据':'验收报告','ShieldCheck'),`<span class="num">${ok} / ${list.length}</span>`)+`<div class="state ${pass?'green':'error'}">${I(pass?'CircleCheckBig':'CircleAlert')}<div><b>${pass?'全部约束已满足':(list.length-ok)+' 项需要处理'}</b><div class="sm">${pass?'仅代表满足这次约定的检查条件。':'未通过的内容暂时无法交付。'}</div></div></div>
 ${list.map((p,i)=>`<details ${p.pass?'':'open'}><summary>${I(p.pass?'CircleCheck':'CircleAlert',p.pass?'green':'bad')}<span class="grow">${E(p.key)}</span>${tag(p.pass?(p.manual?'人工确认':'通过'):p.manual?'待确认':'未通过',p.pass?'':p.manual?'yellow':'error')}${I('ChevronDown','chev')}</summary>
 <div class="evidence">${!p.pass?`<div class="bad">草稿　${E(p.got||'未填写')}</div>${p.extra||p.manual?'':`<div class="green">预期　${E(p.val)}</div>`}`:''}${E(p.why)}
 ${p.pass?'':`<div>${B((p.manual?'verify:':'fix:')+i,p.manual?'我已核对':p.extra?'清除额外内容':'修正这一项',p.manual?'Check':'WandSparkles','fix')}</div>`}</div></details>`).join('')}`);
}
function phaseThree(){
 let list=checks(),ok=list.every(p=>p.pass),auto=list.some(p=>!p.pass&&!p.manual),manual=list.some(p=>p.manual&&!p.pass);
 return `<div class="col">${frame(`<div class="row wrap">${h('待交付草稿','FileText')}${tag(E(from),from.includes('示例')?'yellow':'gray')}</div>
 ${formatReport(list)}
 <div class="row wrap space">${B('edit','编辑草稿','Pencil','outline')}<div class="inline">${B('original','查看原稿','History','tiny')}${B('source',s.k?'查看资料':'查看原表','Table2','tiny')}</div></div>
 ${from.includes('示例')&&raw===original?`<div class="msg space">${I('FlaskConical')}内置测试故意改动了两个字段。验收程序直接读取当前资料，不依赖模型自评。</div>`:''}
 <div class="actions">${B('step:1','调整约束','SlidersHorizontal','plain')}${!ok?(auto?B('fixall','修正并重新核验','WandSparkles','primary'):B('review','核对'+noteKey(),'Eye','primary')):B('final','查看交付结果','FileCheck2','primary')}</div>`)}
 ${s.k?sourceText():chart()}</div>
 <aside class="col">${checkPanel(list)}${!ok&&manual?frame('自由表达需要你亲自确认。','txt-small'):''}</aside>`;
}
function reportTable(){
 let c=calc();return `<div class="scroll space"><table><thead><tr><th>渠道</th><th>访问</th><th>报名</th><th>费用 / 元</th>${s.choice===1?'':'<th>'+title()+'</th>'}</tr></thead><tbody>${c.rows.map(r=>`<tr class="${c.wins.includes(r)?'w':''}"><td>${E(r.name)}</td><td>${r.v}</td><td>${r.n}</td><td>${r.c}</td>${s.choice===1?'':`<td>${fmt(r.x)}</td>`}</tr>`).join('')}</tbody></table></div>`;
}
function phaseFour(){
 let list=checks();
 return `<div class="col">${frame(`<div class="row wrap">${h('交付结果','FileCheck2')}${tag('通过 '+list.length+' 项检查')}</div>${formatReport(list,true)}${!s.k?reportTable():''}
 <div class="actions">${B('original','对比原稿','GitCompare','plain')}<div class="rack">${B('copyReport','复制结果','Copy','outline')}${B('download','下载报告','Download','primary')}</div></div>`)}
 ${frame(`<div class="row wrap">${h('再试一次','RotateCcw')}${B('edit','修改草稿并重验','Pencil','link')}</div><p class="lead">选择“调整需求”并更改一项条件，再用上一份草稿复验。</p><div class="rack space">${B('step:0','调整需求','Settings2','outline')}${B('example:'+(1-s.k),s.k?'试试数据分析':'试试材料写作','Shuffle','outline')}</div>`)}</div>
 <aside class="col">${checkPanel(list,true)}${frame(`<div class="row wrap">${h('来源记录','Database')}${B('source','查看资料','Eye','link')}</div><p class="lead">${E(s.name)} · ${E(from)}</p><p class="lead">${s.advice?'补充内容由你人工确认，程序只核对约定的结构化字段。':'仅核验本次指定的字段，未核实原始资料本身的真实性。'}</p>`)}</aside>`;
}
const states=['需求澄清','确认约束','生成与核验','交付结果'];
function render(scroll=true){
 $('#nav').innerHTML=B('help','<span>演示说明</span>','CircleHelp','','演示说明')+B('history','<span>任务记录</span>','History','','任务记录')+B('new','新建任务','Plus','black');
 $('#steps').innerHTML=states.map((name,i)=>(i?`<span class="line ${i<=stage?'done':''}"></span>`:'')+`<button class="step ${i===stage?'active':i<stage?'done':''}" data-go="step:${i}" ${i===stage?'aria-current="step" disabled':i>stage?'disabled':''}><span class="round">${i<stage?I('Check'):i+1}</span>${name}</button>`).join('');
 $('#workspace').innerHTML=[phaseOne,phaseTwo,phaseThree,phaseFour][stage]();
 $('#footer').innerHTML=I('LockKeyhole')+'本地演示 · 数据保留在当前浏览器 · 未连接云端模型';
 if(scroll){window.scrollTo(0,0);$('#workspace').classList.remove('anim');void $('#workspace').offsetWidth;$('#workspace').classList.add('anim')}
 if(stage===0)$('#task').addEventListener('input',e=>{s.task=e.target.value;detectTask();$('#taskErr').textContent='';});
}
function detectTask(){
 let t=s.task;
 let id=s.k?(/到场|地点提醒|参会/.test(t)?1:/完整|招募通知/.test(t)?2:/截止|报名提醒/.test(t)?0:-1):(/成本|便宜|划算|省钱/.test(t)?2:/转化率|转化效率|报名率/.test(t)?0:/报名人数|人最多|报名最多|报名量/.test(t)?1:-1);
 if(id>=0&&s.choice!==id){s.choice=id;syncOptions()}
}
function syncOptions(){
 document.querySelectorAll('.opt[data-go^="pick:"]').forEach((b,i)=>{b.classList.toggle('sel',i===s.choice);b.setAttribute('aria-pressed',String(i===s.choice))});if($('.mobileHint'))$('.mobileHint').innerHTML=shortHint();let aside=$('aside');if(aside)aside.outerHTML=side();
}
function goto(i){clearTimeout(errTimer);$('#toast').hidden=true;stage=i;render()}
function reset(k,empty=false){s=preset(k,empty);reviewed=false;raw='';original='';saveID=null;from='';goto(0)}
function toast(t){let el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(errTimer);errTimer=setTimeout(()=>el.hidden=true,3000)}
const d=$('#modal');
function modal(title,inside,wide=false){
 d.className=wide?'wide':'';d.innerHTML=`<div class="modalhead"><h2 id="mtitle">${title}</h2>${B('close','','X','close','关闭')}</div><div class="modalbody">${inside}<div role="alert" id="merr" class="notice"></div></div>`;
 if(!d.open)d.showModal();d.scrollTop=0;
}
function error(t){if(d.open)$('#merr').textContent=t;else if($('#taskErr'))$('#taskErr').textContent=t;else toast(t)}
function closeModal(){if(d.open)d.close()}
d.addEventListener('click',e=>{if(e.target===d){let r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()}});
function openCases(blank){
 let ex=[['ChartColumn','校园招募 · 数据分析','更换指标，重新计算表现最好的渠道。'],['FileText','活动通知 · 材料写作','核对时间、地点和报名方式是否有据可查。']];
 modal(blank?'新建任务':'切换示例',`<p class="lead">${blank?'选择任务类型，再输入你的需求、替换示例资料。当前草稿会被替换。':'所选示例将替换当前工作区，已经交付的结果会留在任务记录里。'}</p>
 <div class="opts space">${ex.map(([ic,name,desc],i)=>`<button class="opt" data-go="${blank?'empty':'example'}:${i}"><span class="sym ${i?'blue':'ice'}">${I(ic)}</span><span class="copy"><strong>${blank?name.split(' · ')[1]:name}</strong><small>${desc}</small></span>${I('ChevronRight','muted')}</button>`).join('')}</div>`)
}
function editSource(){
 buffer=structuredClone(s.data);
 if(s.k){
 modal('活动原始资料',`<p class="lead">可以替换成你们自己的活动信息。留空的内容会标为“资料未提供”。</p><div class="stack space">${buffer.map(([k,v],i)=>`<label>${E(k)}<input id="fact${i}" value="${E(v)}" maxlength="80" autocomplete="off"></label>`).join('')}</div><div class="actions">${B('close','取消','','outline')}${B('saveText','应用资料','','primary')}</div>`);
 }else if(stage>=2){modal('原表 · '+E(s.name),reportTable()+`<p class="lead">使用完整精度比较，最终显示按所选精度舍入。</p><div class="actions">${B('close','关闭','','outline')}${B('reopen','返回修改数据','Pencil','primary')}</div>`,true)}
 else dataDialog();
}
function dataDialog(){
 modal('原始数据表',`<div class="row wrap"><span class="txt-small">${E(s.name)}</span>${B('upload','导入 CSV','Upload','link')}</div>
 <div class="scroll space"><table class="editgrid"><thead><tr><th>渠道</th><th>访问次数</th><th>报名人数</th><th>投放费用（元）</th><th></th></tr></thead><tbody>${buffer.map((row,i)=>`<tr>${row.map((v,j)=>`<td><input maxlength="16" aria-label="第${i+1}行${['渠道','访问次数','报名人数','投放费用'][j]}" id="c${i}_${j}" value="${E(v)}" ${j?'inputmode="decimal"':''}></td>`).join('')}<td>${B('delRow:'+i,'','Trash2','tiny','移除渠道')}</td></tr>`).join('')}</tbody></table></div>
 <div class="row space">${B('addRow','添加渠道','Plus','outline')}<small class="muted">支持 2 至 6 个渠道</small></div>
 <div class="actions">${B('close','取消','','plain')}${B('saveData','应用数据','','primary')}</div>`,true)
}
function readRows(){return buffer.map((r,i)=>r.map((_,j)=>$('#c'+i+'_'+j).value.trim()))}
function validate(rows){
 if(rows.length<2||rows.length>6)throw Error('本演示支持 2 至 6 个渠道。');
 let out=rows.map((r,i)=>{
 let [n,v,q,c]=r;if(r.length!==4||!n||n.length>12||/[,、：:\r\n]/.test(n))throw Error('第 '+(i+1)+' 行需要 4 列，渠道名称为 1 至 12 个字符，不含标点分隔符。');
 if(!/^\d{1,8}$/.test(v)||+v<=0||!/^\d{1,8}$/.test(q)||+q>+v||!/^\d{1,8}(\.\d{1,2})?$/.test(c))throw Error('请检查第 '+(i+1)+' 行。访问次数需为正整数，报名人数不能大于访问次数，费用最多两位小数。');
 return [n,+v,+q,+c]});
 if(out.every(r=>r[2]===0))throw Error('至少一个渠道需要有实际报名，才能比较成本。');
 if(new Set(out.map(a=>a[0])).size!==out.length)throw Error('渠道名不能重复。');
 return out;
}
function applyData(rows,name){s.data=rows;s.name=name;closeModal();saveID=null;reviewed=false;if(stage>1)stage=1;render(false);toast('资料已更新，验收规则已同步')}
function upload(){
 let input=document.createElement('input');input.type='file';input.accept='.csv,text/csv';
 input.onchange=async()=>{if(!input.files.length)return;try{
 let f=input.files[0];if(f.size>50000)throw Error('请使用 50 KB 以内的 UTF-8 CSV。');
 let lines=(await f.text()).replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(r=>r.split(',').map(x=>x.trim().replace(/^"|"$/g,'')));
 if(!lines[0]||lines[0].length!==4||!/^渠道/.test(lines[0][0])||!lines[0][1].includes('访问')||!lines[0][2].includes('报名')||!/(费用|投入|支出)/.test(lines[0][3]))throw Error('CSV 需要 UTF-8 编码。请按顺序提供表头：渠道,访问次数,报名人数,投放费用。');
 applyData(validate(lines.slice(1)),f.name.replace(/[\r\n]/g,'').slice(0,65));
 }catch(e){error(e.message)}};input.click();
}
function editModal(paste){
 modal(paste?'粘贴模型回答':'编辑待验收草稿',`<p class="lead">${paste?'将完整指令交给任意模型，再把回答粘贴到这里。':'试试修改字段内容，或把来源换成不存在的资料。'} 按“字段名：内容”逐行填写。</p>
 ${paste?`<details class="space"><summary>查看生成指令${I('ChevronDown','chev')}</summary><div class="prompt space">${E(promptText())}</div>${B('copyPromptIn','复制指令','Copy','link')}</details>`:''}
 <textarea class="editing space" maxlength="6500" id="edited" aria-label="待验收草稿" placeholder="${E(fields().map(f=>f.key+'：…').concat(s.advice?[noteKey()+'：…']:[]).join('\n'))}">${paste?'':E(raw)}</textarea>
 <div class="actions">${B('close','取消','','outline')}${B(paste?'savePaste':'saveEdit','执行核验','ScanLine','primary')}</div>`,true)
}
