import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=3";

const $=id=>document.getElementById(id);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const add=(d,n)=>{let x=new Date(d);x.setDate(x.getDate()+n);return x};
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parse=s=>{let [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const monday=d=>{let x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
const fmt=d=>`${d.getMonth()+1}/${d.getDate()}`;
const keyMonth=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const fields=['researchDone','researchNote','paperDone','paperMinutes','paperNote','englishDone','englishMinutes','englishNote','wechatDone','wechatNote','exerciseDone','exerciseMinutes','exerciseNote','bedTime','sleepNote','dailyWin','dailyAdjust'];
const bools=new Set(['researchDone','paperDone','englishDone','wechatDone','exerciseDone']);
const blank=()=>Object.fromEntries(fields.map(k=>[k,bools.has(k)?false:'']));
let db={days:{},weeks:{},months:{}},selected=today(),weekShift=0,monthShift=0,mode='local',user=null,supabase=null,authMode='login',installPrompt=null;
const configured=SUPABASE_URL.startsWith('https://')&&!SUPABASE_URL.includes('YOUR_')&&SUPABASE_ANON_KEY.length>20&&!SUPABASE_ANON_KEY.includes('YOUR_');
if(configured){supabase=createClient(SUPABASE_URL,SUPABASE_ANON_KEY)}
function persistLocal(){localStorage.setItem('growth_pwa_cache',JSON.stringify(db))}
function toast(el,msg){$(el).textContent=msg}
function collectDay(){let o={};fields.forEach(k=>o[k]=bools.has(k)?$(k).checked:$(k).value);return o}
function showDay(){let o=db.days[selected]||blank();fields.forEach(k=>{if(bools.has(k))$(k).checked=!!o[k];else $(k).value=o[k]??''});$('date').value=selected;toast('dailyStatus',db.days[selected]?'已载入记录':'尚未保存')}
async function saveDay(){let payload=collectDay();db.days[selected]=payload;persistLocal();if(mode==='cloud'&&user){let {error}=await supabase.from('growth_entries').upsert({user_id:user.id,entry_type:'day',period_key:selected,payload,updated_at:new Date().toISOString()},{onConflict:'user_id,entry_type,period_key'});if(error){toast('dailyStatus','云端同步失败，已保留本机记录');console.error(error);return}}toast('dailyStatus',mode==='cloud'?'已保存并同步到云端':'已保存到本机');renderAll()}
async function syncCloud(){if(!supabase||!user)return;toast('dailyStatus','正在同步云端记录…');let {data,error}=await supabase.from('growth_entries').select('entry_type,period_key,payload');if(error){toast('dailyStatus','同步失败：'+error.message);return}db={days:{},weeks:{},months:{}};(data||[]).forEach(r=>{if(r.entry_type==='day')db.days[r.period_key]=r.payload;if(r.entry_type==='week')db.weeks[r.period_key]=r.payload;if(r.entry_type==='month')db.months[r.period_key]=r.payload});persistLocal();showDay();renderAll();toast('dailyStatus','云端数据已同步')}
function rows(a,b){let out=[];for(let d=new Date(a);d<=b;d=add(d,1)){let k=iso(d);if(db.days[k])out.push([k,db.days[k]])}return out}
function count(a,k){return a.filter(x=>!!x[1][k]).length}
function minutes(a,k){return a.reduce((n,x)=>n+(Number(x[1][k])||0),0)}
function early(a){return a.filter(x=>x[1].bedTime&&x[1].bedTime<='23:59').length}
function stats(a){return {days:a.length,research:count(a,'researchDone'),paper:count(a,'paperDone'),paperMin:minutes(a,'paperMinutes'),english:count(a,'englishDone'),englishMin:minutes(a,'englishMinutes'),wechat:count(a,'wechatDone'),exercise:count(a,'exerciseDone'),exerciseMin:minutes(a,'exerciseMinutes'),sleep:early(a)}}
function metric(label,v,unit=''){return `<div class="metric"><strong>${v}<small style="font-size:11px;font-weight:500;color:#858c98"> ${unit}</small></strong><span>${label}</span></div>`}
function bar(label,v,target,unit='次'){let p=target?Math.min(100,v/target*100):0;return `<div class="barrow"><span>${label}</span><div class="track"><div class="fill" style="width:${p}%"></div></div><span class="barval">${v}/${target}${unit}</span></div>`}
function currentWeek(offset=0){let s=monday(parse(selected));s.setDate(s.getDate()+offset*7);return [s,add(s,6)]}
function renderDaily(){let [s,e]=currentWeek(),st=stats(rows(s,e));$('dailyStats').innerHTML=metric('论文推进',st.paper,'次')+metric('英语练习',st.english,'天')+metric('运动',st.exercise,'次')+metric('英语时长',st.englishMin,'分钟')+metric('公众号',st.wechat,'次')+metric('早睡',st.sleep,'天')}
function renderWeek(){let [s,e]=currentWeek(weekShift),a=rows(s,e),st=stats(a);$('weekTitle').textContent=`${fmt(s)}–${fmt(e)}`;$('weekDays').innerHTML=['一','二','三','四','五','六','日'].map((w,i)=>{let d=add(s,i),ok=!!db.days[iso(d)];return `<div class="day">周${w}<b>${d.getDate()}</b><i class="dot ${ok?'':'off'}"></i></div>`}).join('');
$('weekBars').innerHTML=bar('科研任务',st.research,5,'天')+bar('论文推进',st.paper,4,'次')+bar('英语练习',st.english,5,'天')+bar('英语时长',st.englishMin,300,'分')+bar('公众号',st.wechat,1,'次')+bar('运动',st.exercise,2,'次')+bar('早睡',st.sleep,5,'天');
$('weekMetrics').innerHTML=metric('记录天数',st.days,'天')+metric('论文投入',st.paperMin,'分钟')+metric('英语投入',st.englishMin,'分钟')+metric('运动时长',st.exerciseMin,'分钟')+metric('科研完成',st.research,'天')+metric('早睡达标',st.sleep,'天');
let list=a.filter(x=>x[1].dailyWin||x[1].paperNote||x[1].researchNote).map(([k,v])=>`<tr><td>${k.slice(5)}</td><td>${[v.dailyWin,v.paperNote,v.researchNote].filter(Boolean).join('；')}</td></tr>`).join('');$('weekWins').innerHTML=list?`<table class="table"><tr><th>日期</th><th>成果记录</th></tr>${list}</table>`:'<div class="empty">本周还没有成果记录</div>';
let k=iso(s),w=db.weeks[k]||{};$('weekWin').value=w.win||'';$('weekImprove').value=w.improve||''}
function renderMonth(){let base=parse(selected),first=new Date(base.getFullYear(),base.getMonth()+monthShift,1),last=new Date(first.getFullYear(),first.getMonth()+1,0),a=rows(first,last),st=stats(a),days=last.getDate();$('monthTitle').textContent=`${first.getFullYear()}年${first.getMonth()+1}月`;
$('monthMetrics').innerHTML=metric('记录天数',st.days,`/ ${days}天`)+metric('论文推进',st.paper,'次')+metric('论文投入',st.paperMin,'分钟')+metric('英语练习',st.english,'天')+metric('英语时长',st.englishMin,'分钟')+metric('公众号',st.wechat,'次')+metric('运动',st.exercise,'次')+metric('运动时长',st.exerciseMin,'分钟')+metric('早睡达标',st.sleep,'天');
$('monthBars').innerHTML=bar('科研任务',st.research,Math.round(days*5/7),'天')+bar('论文推进',st.paper,16,'次')+bar('英语练习',st.english,20,'天')+bar('英语时长',st.englishMin,1200,'分')+bar('公众号',st.wechat,4,'次')+bar('运动',st.exercise,8,'次')+bar('早睡',st.sleep,20,'天');
let weeks=[];let cursor=monday(first);while(cursor<=last){let end=new Date(Math.min(last.getTime(),add(cursor,6).getTime())),ws=stats(rows(cursor,end));weeks.push({s:new Date(cursor),e:end,st:ws});cursor=add(cursor,7)}
$('monthTrend').innerHTML=weeks.map((w,i)=>`<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:6px"><span>周 ${i+1} · ${fmt(w.s)}–${fmt(w.e)}</span><span class="muted">论文 ${w.st.paper} · 英语 ${w.st.english} · 运动 ${w.st.exercise}</span></div><div class="track" style="height:8px"><div class="fill" style="width:${Math.min(100,(w.st.paper+w.st.english+w.st.exercise)/11*100)}%"></div></div></div>`).join('');
let list=a.filter(x=>x[1].dailyWin||x[1].paperNote).map(([k,v])=>`<tr><td>${k}</td><td>${[v.dailyWin,v.paperNote].filter(Boolean).join('；')}</td></tr>`).join('');$('monthWins').innerHTML=list?`<table class="table"><tr><th>日期</th><th>成果 / 论文进展</th></tr>${list}</table>`:'<div class="empty">本月还没有成果记录</div>';
let mk=keyMonth(first),m=db.months[mk]||{};$('monthWin').value=m.win||'';$('monthNext').value=m.next||''}
async function savePeriod(type){let k,payload;if(type==='week'){let [s]=currentWeek(weekShift);k=iso(s);payload={win:$('weekWin').value,improve:$('weekImprove').value}}else{let b=parse(selected),f=new Date(b.getFullYear(),b.getMonth()+monthShift,1);k=keyMonth(f);payload={win:$('monthWin').value,next:$('monthNext').value}}db[type==='week'?'weeks':'months'][k]=payload;persistLocal();if(mode==='cloud'&&user){let {error}=await supabase.from('growth_entries').upsert({user_id:user.id,entry_type:type,period_key:k,payload,updated_at:new Date().toISOString()},{onConflict:'user_id,entry_type,period_key'});if(error){toast(type==='week'?'weekStatus':'monthStatus','同步失败，已保留本机记录');return}}toast(type==='week'?'weekStatus':'monthStatus',mode==='cloud'?'已保存并同步':'已保存')}
function renderAll(){renderDaily();renderWeek();renderMonth()}
function switchTab(name){document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id===name));document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===name))}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
$('date').addEventListener('change',e=>{selected=e.target.value||today();weekShift=0;monthShift=0;showDay();renderAll()});
$('prevDay').onclick=()=>{selected=iso(add(parse(selected),-1));showDay();renderAll()};$('nextDay').onclick=()=>{selected=iso(add(parse(selected),1));showDay();renderAll()};
$('saveDay').onclick=saveDay;$('toWeek').onclick=()=>switchTab('weekly');$('prevWeek').onclick=()=>{weekShift--;renderWeek()};$('nextWeek').onclick=()=>{weekShift++;renderWeek()};$('prevMonth').onclick=()=>{monthShift--;renderMonth()};$('nextMonth').onclick=()=>{monthShift++;renderMonth()};
$('saveWeek').onclick=()=>savePeriod('week');$('saveMonth').onclick=()=>savePeriod('month');
$('accountBtn').onclick=()=>{if(user){supabase.auth.signOut().then(()=>{user=null;mode='local';$('auth').classList.remove('hidden');$('authTitle').textContent='已退出登录';$('authMsg').textContent='你可以重新登录云端账户，或继续使用本地模式。'})}else{$('auth').classList.remove('hidden')}};
$('localMode').onclick=()=>{$('auth').classList.add('hidden');mode='local';toast('dailyStatus','本地模式：数据仅保存在当前设备');};
$('switchAuth').onclick=()=>{authMode=authMode==='login'?'signup':'login';$('authTitle').textContent=authMode==='login'?'登录成长记录':'创建成长记录账号';$('authSubmit').textContent=authMode==='login'?'登录':'注册';$('switchAuth').textContent=authMode==='login'?'没有账号？创建账号':'已有账号？返回登录'};
$('authSubmit').onclick=async()=>{if(!configured){$('authMsg').textContent='云端服务尚未配置。请先完成 Supabase 项目设置，再启用注册和登录。';return}let email=$('email').value.trim(),password=$('password').value;if(!email||password.length<6){$('authMsg').textContent='请输入有效邮箱和至少 6 位密码。';return}let result=authMode==='signup'?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});if(result.error){$('authMsg').textContent=result.error.message;return}if(authMode==='signup'&&!result.data.session){$('authMsg').textContent='注册成功！请先到邮箱完成验证，再回来登录。';return}user=result.data.user;mode='cloud';$('auth').classList.add('hidden');await syncCloud()};
if(configured){supabase.auth.getSession().then(async({data})=>{if(data.session){user=data.session.user;mode='cloud';$('auth').classList.add('hidden');await syncCloud()}});supabase.auth.onAuthStateChange(async(_event,session)=>{if(session){user=session.user;mode='cloud';$('auth').classList.add('hidden');await syncCloud()}})}
else $('authMsg').textContent='云端尚未配置：可先体验本地模式。配置 Supabase 后即可开启账号登录和跨设备同步。';
try{let cached=JSON.parse(localStorage.getItem('growth_pwa_cache'));if(cached?.days)db=cached}catch{}
showDay();renderAll();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('installBtn').hidden=false;$('installHint').classList.remove('hidden')});
async function install(){if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('installBtn').hidden=true}else alert('iPhone：请在 Safari 中点“分享”→“添加到主屏幕”。Android：请在浏览器菜单中选择“安装应用”或“添加到主屏幕”。')}
$('installBtn').onclick=install;$('installNow').onclick=install;
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.error));

// Export local cache for backup. Cloud account remains the source of truth when signed in.
const exportButton=document.createElement('button');exportButton.className='iconbtn';exportButton.textContent='导出';document.querySelector('.head-actions').prepend(exportButton);
exportButton.onclick=()=>{let blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`成长记录备份_${today()}.json`;a.click();URL.revokeObjectURL(a.href)};
