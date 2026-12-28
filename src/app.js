'use strict';
const $=s=>document.querySelector(s), E=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const I=(key,cls='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="icon ${cls}">${icons[key]||''}</svg>`;
const B=(id,txt,ic='',cls='',label='')=>`<button type="button" data-go="${E(id)}" class="${cls}" ${label?'aria-label="'+E(label)+'" title="'+E(label)+'"':''}>${ic?I(ic):''}${txt}</button>`;
const h=(name,ic)=>`<h2 class="heading">${I(ic)}${name}</h2>`;
const tag=(text,style='')=>`<span class="badge ${style}">${text}</span>`;
const frame=(body,cls='')=>`<section class="panel ${cls}">${body}</section>`;
const rule=(ic,name,desc)=>`<div class="rule">${I(ic)}<div><h3>${name}</h3><p>${desc}</p></div></div>`;
const header=(a,b)=>`<div class="row wrap">${a}${b}</div>`;
const block=(title,s)=>`<div class="space"><h3>${title}</h3><div class="lead">${s}</div></div>`;
let s,stage=0,raw='',original='',from='',reviewed=false,buffer,errTimer,saveID,editing=false;
const modes=[['Target','报名转化率','每 100 次访问带来多少人报名','报名人数 ÷ 访问次数 × 100%','ice'],['UsersRound','报名人数','哪个渠道带来的报名人数最多','各渠道报名人数直接比较','blue'],['Wallet','单次报名成本','平均每获得一位报名者要花多少钱','投放费用 ÷ 报名人数','gold']];
const articles=[['CalendarClock','报名提醒','突出报名截止时间和报名入口',['活动名称','报名截止','报名方式'],'ice'],['MapPin','到场通知','告诉已报名的同学何时、去哪里参加',['活动名称','活动时间','活动地点'],'blue'],['Megaphone','完整招募通知','包含时间、地点、截止时间和报名方式',['活动名称','活动时间','活动地点','报名截止','报名方式'],'gold']];
const baseFacts=[['活动名称','春日创意工作坊'],['活动时间','4 月 20 日 14:00'],['活动地点','大学生活动中心 302 室'],['报名截止','4 月 18 日 18:00'],['报名方式','在校社团公众号回复「春日」']];
function preset(k=0,empty=false){
 return {k,task:empty?'':k?'根据这份活动资料，帮我给同学们写一则群通知。':'帮我复盘这次校园招募，哪个推广渠道表现最好？',data:k?structuredClone(baseFacts):[['小红书',8000,320,3200],['公众号',4000,240,2640],['社群',1800,162,1296],['B 站',5000,200,1400]],name:k?'创意工作坊资料.txt':'校园招募渠道.csv',choice:0,precision:1,advice:false,ver:1};
}
const choices=()=>s.k?articles:modes;
const title=()=>choices()[s.choice][1];
function calc(){let rows=s.data.map(([name,v,n,c],idx)=>({name,v,n,c,idx,x:s.choice===0?n*100/v:s.choice===1?n:n>0?c/n:null}));let vals=rows.filter(r=>r.x!==null).map(r=>r.x),best=(s.choice===2?Math.min:Math.max)(...vals);
 let wins=rows.filter(r=>r.x!==null&&Math.abs(r.x-best)<1e-10);return {rows,wins,best,top:wins.map(r=>r.name).join('、'),max:Math.max(...vals,1)}}
function fmt(x){return x===null?'无报名':x.toFixed(s.choice===1?0:s.precision)+['%',' 人',' 元'][s.choice]}
function equation(r){return (s.choice===0?`${r.n} ÷ ${r.v} × 100%`:s.choice===1?`报名列第 ${r.idx+1} 行`:`${r.c} ÷ ${r.n}`)+' = '+fmt(r.x)}
const fields=()=>{
 if(s.k)return articles[s.choice][3].map(k=>{let i=s.data.findIndex(p=>p[0]===k),v=s.data[i][1]||'资料未提供';return {key:k,val:v,why:`资料第 ${i+1} 项「${k}」${s.data[i][1]?'的原文为“'+v+'”。':'为空，不允许补写。'}`}});
 const {rows,wins,best,top}=calc();
 return [{key:'评判指标',val:title(),why:'根据你在需求澄清中选择的指标检查。'+modes[s.choice][3]+'。'},{key:'领先渠道',val:top,why:'按未舍入的数值'+(s.choice===2?'从低到高':'从高到低')+'比较。'+rows.map(x=>x.name+' '+fmt(x.x)).join('，')+'。若并列，按原表顺序列出。'},{key:'指标结果',val:fmt(best),why:wins.map(r=>r.name+' · '+equation(r)).join('；')+(s.choice!==1?'。保留 '+s.precision+' 位小数。':'。')},{key:'数据来源',val:s.name,why:'只允许使用当前任务附带的原始数据表，文件名必须一致。'}]
};
const noteKey=()=>s.k?'补充文案':'行动建议';
const suggested=()=>s.k?['想参加的同学请记得在截止前完成报名。','请提前安排出行，期待和大家见面！','欢迎感兴趣的同学报名参加！'][s.choice]:`建议对${calc().top}做一次小规模复测，再决定下轮预算。`;
function mkDraft(test=false){
 let f=fields();if(test&&s.k){f[1].val=f[1].key.includes('截止')?'4 月 19 日 20:00':'4 月 21 日 15:30';if(f[1].val===fields()[1].val)f[1].val='5 月 10 日 13:00';f[2].val=f[2].key.includes('地点')?'图书馆报告厅':'扫描海报二维码';if(f[2].val===fields()[2].val)f[2].val='待补充'}
 if(test&&!s.k){let c=calc();f[1].val=c.rows.find(r=>!c.wins.includes(r))?.name||'线下展台';if(f[1].val===c.top)f[1].val+='（未核实）';f[2].val=fmt(c.best+(s.choice===1?15:2))}
 return f.map(x=>x.key+'：'+x.val).concat(s.advice?[noteKey()+'：'+suggested()]:[]).join('\n');
}
function promptText(){
 let mode=s.k?'仅使用资料中该字段的原文，缺失项写“资料未提供”。':`按${modes[s.choice][3]}，选出${s.choice===2?'最低':'最高'}的渠道。${s.choice===2?'零报名渠道不计入。':''}如并列，用顿号按原表顺序连接。结果${s.choice===1?'用整数，单位为人':'保留 '+s.precision+' 位小数，单位为'+(s.choice===0?'%':'元')}。数据来源写文件名。`;
 let source=s.k?s.data.map(r=>r[0]+'：'+r[1]).join('\n'):['渠道,访问次数,报名人数,投放费用（元）',...s.data.map(r=>r.join(','))].join('\n');
 return `任务：${s.task}\n已确认的要求优先。${s.k?'写一份'+title():'评判指标为'+title()}。${mode}\n输出纯文本，严格按以下字段逐行填写，每行使用“字段名：内容”，不加标题或其他文字。${s.advice?'最后另写一行简短的'+noteKey()+'，不补充新事实。':'不追加建议或推测。'}\n${fields().map(x=>x.key+'：…').concat(s.advice?[noteKey()+'：…']:[]).join('\n')}\n\n资料：${s.name}\n${source}`;
}
function checks(){
 let f=fields();let pairs=raw.trim().split(/\r?\n/).filter(t=>t.trim()).map(line=>{let m=line.match(/^\s*([^:：\n]{1,30})[:：]\s*(.*)$/);return m?{k:m[1].trim(),v:m[2].trim()}:{k:'',v:line.trim()}});
 const allKeys=f.map(a=>a.key).concat(s.advice?[noteKey()]:[]),other=pairs.filter(p=>!allKeys.includes(p.k));
 let result=f.map((x,i)=>{let a=pairs.filter(p=>p.k===x.key),got=a.map(p=>p.v).join(' / '),pass=a.length===1&&(x.val===got||(!s.k&&i===2&&x.val.replace(/\s/g,'')===got.replace(/\s/g,'')));return {...x,got,pass,why:(a.length>1?'该字段出现多次。':'')+x.why}});
 let note=pairs.filter(p=>p.k===noteKey());
 if(s.advice)result.push({key:noteKey(),got:note.map(p=>p.v).join(' / '),val:suggested(),manual:true,pass:note.length===1&&!!note[0].v&&reviewed,why:'自由表达需要人工判断。请核对这句话是否引入了资料中没有的事实。'});
 if(other.length)result.push({key:'未约定的内容',got:other.map(p=>(p.k?p.k+'：':'')+p.v).join(' / '),val:'',pass:false,extra:true,why:'输出中包含约定之外的文字。确认无需保留后再清除。'});
 return result;
}
function chart(){
 let {rows,wins,best,top,max}=calc();return frame(`<div class="sidehead">${h('数据预览','ChartColumn')}${B('source','查看原表','Table2','link')}</div>
 <div class="chTitle">${title()}<span class="sm muted">${s.data.length} 个渠道</span></div>
 <div class="chart">${rows.map(r=>`<button class="baritem ${wins.includes(r)?'winner':''}" data-go="row:${r.idx}" title="${E(r.name)} · 查看计算依据"><b>${fmt(r.x)}</b><div class="bar" style="height:${r.x===null?0:Math.max(2,(r.x/max)*63)}%"></div><span class="barname cut">${E(r.name)}</span></button>`).join('')}</div>
 <div class="win">${I('Trophy')}<div>按${title()}，<b>${E(top)}</b> ${wins.length>1?'并列':''}领先，结果为 <b>${fmt(best)}</b>。</div></div>`,'chartbox');
}
function sourceText(){return frame(header(h('原始资料','FileText'),B('source','编辑资料','Pencil','link'))+`<div class="source-text">${s.data.map(([k,v])=>E(k)+'：'+E(v||'未提供')).join('\n')}</div>`)}
function liveRules(){
 let rules=s.k?[['ListChecks','必含信息',articles[s.choice][3].join('、')],['ScanText','逐项核对原文','时间、地点等字段与资料一致，缺失处明确标注。'],['ShieldCheck','额外内容',s.advice?'补充文案需要人工确认。':'禁止补写未经提供的说明。']]:[['Calculator','计算口径',modes[s.choice][3]+(s.choice===1?'，单位为人':'，保留 '+s.precision+' 位小数')],['ListOrdered','排名依据','比较全部 '+s.data.length+' 个渠道，按'+title()+(s.choice===2?'从低到高选出第一名，零报名不计。':'从高到低选出第一名。')],['ShieldCheck','来源与边界','仅使用「'+E(s.name)+'」'+(s.advice?'，建议需人工确认。':'，不补写推测。')]];
 return frame(`<div class="sidehead">${h('验收规则','ShieldCheck')}${tag('实时更新')}</div>${rules.map(r=>rule(...r)).join('')}`,'rules');
}
const side=()=>`<aside class="col">${s.k?sourceText():chart()}${liveRules()}</aside>`;
function inputBox(){return frame(header(h('任务描述','SquarePen'),B('examples','切换示例','Shuffle','link'))+`<textarea class="ask" aria-label="任务描述" id="task" rows="2" maxlength="700" placeholder="${s.k?'想用这份活动资料写什么？':'输入任务，例如比较各渠道的报名成本'}">${E(s.task)}</textarea>
<div class="row wrap"><div class="rack">${B('source',`<span>${E(s.name)}</span>${I('ChevronDown')}`,s.k?'FileText':'Sheet','file')}${!s.k?B('upload','导入 CSV','Upload','tiny'):B('source','修改资料','Pencil','tiny')}</div>${tag(s.k?'材料写作':'数据分析','gray')}</div><div role="alert" class="notice" id="taskErr"></div>`,'askbox')}
function shortHint(){return s.k?'需核对 '+articles[s.choice][3].length+' 项原文':'领先 · '+E(calc().top)+' '+fmt(calc().best)}
function phaseOne(){
 let question='你更看重哪个指标？';
 if(s.k)question='这次通知的主要目的是什么？';
 return `<div class="col">${inputBox()}${frame(`<div class="row"><div class="eyebrow">${I('Sparkles')}需求澄清</div>${B('why','为什么问这个？','CircleHelp','tiny')}</div><h1>${question}</h1>
 <div class="opts" role="group" aria-label="${question}">${choices().map(([ic,name,desc,unused,color],i)=>`<button class="opt ${s.choice===i?'sel':''}" data-go="pick:${i}" aria-pressed="${s.choice===i}"><span class="sym ${color}">${I(ic)}</span><span class="copy"><strong>${name}</strong><small>${desc}</small></span><span class="radio"></span></button>`).join('')}</div>
 <div class="actions"><div class="hint">${I('RefreshCw')}<span class="deskHint">选择后同步更新验收规则</span><span class="mobileHint">${shortHint()}</span></div>${B('second','确认需求','','primary')}</div>`,'q')}</div>${side()}`;
}
function segment(id,arr,active){return `<div class="segment">${arr.map((a,i)=>`<button data-go="${id}:${i}" aria-pressed="${i===active}" class="${active===i?'on':''}">${a}</button>`).join('')}</div>`}
function phaseTwo(){
 let inputs=`<div class="setting"><b>${s.k?'写作目的':'评判指标'}</b>${B('step:0',title(),'Pencil','link')}</div>
 ${!s.k&&s.choice!==1?`<div class="setting"><b>结果精度</b>${segment('precision',['整数','1 位小数','2 位小数'],s.precision)}</div>`:''}
 <div class="setting"><b>输出范围</b>${segment('advice',['仅事实','附'+noteKey()],Number(s.advice))}</div>`;
 return `<div class="col">${frame(`<div class="row wrap">${h('确认生成约束','SlidersHorizontal')}${tag('可调整')}</div><p class="lead">${E(s.task)}</p>${inputs}
 <div class="soft space">${header('<b>生成指令</b>',B('copyPrompt','复制完整指令','Copy','link'))}<div class="txt-small">${E(promptText().split('已确认的要求优先。').pop().split('\n')[0])}</div>${B('showPrompt','展开查看','','tiny')}</div>`)}
 ${frame(`<h2>用哪份草稿验证？</h2><p class="lead">${raw?'保留草稿，只换验收规则。看看刚才的结论是否依然成立。':'示例会故意写错两项。也可粘贴模型按上方指令给出的回答。'}</p>
 <div class="space rack">${raw?B('recheck','用上一份草稿复验','Repeat2','primary'):''}${B('simulate','验证示例草稿','ScanLine',raw?'outline':'primary')}${B('paste','粘贴模型回答','ClipboardPaste','outline')}${B('clean','按原始资料生成','FileCheck2','plain')}</div>`)}</div>${side()}`;
}
