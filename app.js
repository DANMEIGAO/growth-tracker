import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=3";

const $ = id => document.getElementById(id);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const addDays = (d,n) => { const x = new Date(d); x.setDate(x.getDate()+n); return x; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parseDate = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y,m-1,d); };
const monday = d => { const x = new Date(d); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; };
const fmt = d => `${d.getMonth()+1}/${d.getDate()}`;
const keyMonth = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const blankDay = () => ({ tasks: [], dailyWin: '', dailyAdjust: '' });
const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : `t${Date.now()}${Math.random().toString(16).slice(2)}`);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let db = { days:{}, weeks:{}, months:{} };
let selected = today(), weekShift = 0, monthShift = 0, mode = 'local', user = null, supabase = null, authMode = 'login', installPrompt = null;
let syncedUserId = null;
const configured = typeof SUPABASE_URL === 'string' && SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('YOUR_') && typeof SUPABASE_ANON_KEY === 'string' && SUPABASE_ANON_KEY.length > 20 && !SUPABASE_ANON_KEY.includes('YOUR_');
if (configured) supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function persistLocal(){ try { localStorage.setItem('growth_pwa_cache', JSON.stringify(db)); } catch(e) { console.warn('本地缓存保存失败',e); } }
function toast(id,msg){ const el=$(id); if(el) el.textContent=msg; }
function normalizeDay(value){ const d={...blankDay(),...(value||{})}; d.tasks=Array.isArray(d.tasks)?d.tasks.map(t=>({id:t.id||uid(),title:t.title||'',startTime:t.startTime||'',endTime:t.endTime||'',done:!!t.done,actualMinutes:t.actualMinutes??'',actualNote:t.actualNote||''})):[]; return d; }
function captureTasks(){ return [...$('taskList').querySelectorAll('[data-task-id]')].map(card=>({id:card.dataset.taskId,title:card.querySelector('[data-field="title"]').value.trim(),startTime:card.querySelector('[data-field="startTime"]').value,endTime:card.querySelector('[data-field="endTime"]').value,done:card.querySelector('[data-field="done"]').checked,actualMinutes:card.querySelector('[data-field="actualMinutes"]').value,actualNote:card.querySelector('[data-field="actualNote"]').value})).filter(t=>t.title); }
function captureDay(){ const old=db.days[selected]||{}; return {...old,tasks:captureTasks(),dailyWin:$('dailyWin').value,dailyAdjust:$('dailyAdjust').value,_updatedAt:new Date().toISOString()}; }
function renderTasks(tasks){ const list=$('taskList'); if(!tasks.length){list.innerHTML='<div class="empty">这一天还没有任务。可以在上方添加任务，或复制前一天未完成的任务。</div>'; $('taskSummary').textContent='还没有安排任务'; return;}
 list.innerHTML=tasks.map((t,i)=>{const time=t.startTime?(t.endTime?`${t.startTime}–${t.endTime}`:t.startTime): (t.endTime?`结束 ${t.endTime}`:'未设置时间'); return `<article class="taskcard" data-task-id="${esc(t.id)}"><div class="tasktop"><label class="check"><input type="checkbox" data-field="done" ${t.done?'checked':''} aria-label="完成任务"></label><input class="field task-title ${t.done?'done':''}" data-field="title" maxlength="120" value="${esc(t.title)}" aria-label="任务名称"><span class="tasktime">${esc(time)}</span></div><div class="taskdetails"><div><label class="fieldlabel">开始时间</label><input class="field" type="time" data-field="startTime" value="${esc(t.startTime)}"><label class="fieldlabel">结束时间</label><input class="field" type="time" data-field="endTime" value="${esc(t.endTime)}"><label class="fieldlabel">实际投入（分钟）</label><input class="field" type="number" min="0" data-field="actualMinutes" value="${esc(t.actualMinutes)}" placeholder="选填"></div><div><label class="fieldlabel">实际完成情况 / 成果</label><textarea class="field" data-field="actualNote" placeholder="完成了什么？未完成的原因是什么？">${esc(t.actualNote)}</textarea></div></div><div class="task-actions"><button class="btn danger" type="button" data-action="delete">删除任务</button></div></article>`;}).join('');
 const done=tasks.filter(t=>t.done).length; $('taskSummary').textContent=`共 ${tasks.length} 项 · 已完成 ${done} 项 · 完成率 ${Math.round(done/tasks.length*100)}%`;
}
function showDay(){ const d=normalizeDay(db.days[selected]); $('date').value=selected; $('taskListTitle').textContent=selected===today()?'今日任务清单':`${selected} · 任务清单`; renderTasks(d.tasks); $('dailyWin').value=d.dailyWin||''; $('dailyAdjust').value=d.dailyAdjust||''; toast('dailyStatus',db.days[selected]?'已载入记录':'尚未保存'); }
async function saveRecord(type,key,payload,statusId){ const collection=type==='day'?'days':type==='week'?'weeks':'months'; db[collection][key]=payload; persistLocal(); if(mode==='cloud'&&user){const {error}=await supabase.from('growth_entries').upsert({user_id:user.id,entry_type:type,period_key:key,payload,updated_at:new Date().toISOString()},{onConflict:'user_id,entry_type,period_key'}); if(error){toast(statusId,'云端同步失败，已保留本机记录');console.error(error);return false;}} return true; }
async function saveDay(){ const payload=captureDay(); const ok=await saveRecord('day',selected,payload,'dailyStatus'); toast('dailyStatus',ok?(mode==='cloud'?'已保存并同步到云端':'已保存到本机'):'云端同步失败，本机记录已保留'); renderTasks(payload.tasks); renderAll(); }
function mergeCloudData(rows){ const local=db; const merged={days:{...local.days},weeks:{...local.weeks},months:{...local.months}}; const map={day:'days',week:'weeks',month:'months'};
 for(const r of rows||[]){const bucket=map[r.entry_type]; if(!bucket) continue; const localValue=merged[bucket][r.period_key]; const localTime=Date.parse(localValue?._updatedAt||'')||0; const cloudTime=Date.parse(r.updated_at||r.payload?._updatedAt||'')||0; if(!localValue||cloudTime>=localTime) merged[bucket][r.period_key]=r.payload;}
 return merged;
}
async function syncCloud(){ if(!supabase||!user)return; toast('dailyStatus','正在同步云端记录…'); const {data,error}=await supabase.from('growth_entries').select('entry_type,period_key,payload,updated_at'); if(error){toast('dailyStatus','同步失败：'+error.message);console.error(error);return;}
 db=mergeCloudData(data); persistLocal();
 // 将本机独有或更新的记录补回云端，避免登录时直接覆盖本机内容。
 const buckets=[['day','days'],['week','weeks'],['month','months']];
 for(const [type,bucket] of buckets){const rowsToUpload=Object.entries(db[bucket]).map(([period_key,payload])=>({user_id:user.id,entry_type:type,period_key,payload,updated_at:payload?._updatedAt||new Date().toISOString()})); if(rowsToUpload.length){const result=await supabase.from('growth_entries').upsert(rowsToUpload,{onConflict:'user_id,entry_type,period_key'}); if(result.error){console.warn('补充同步失败',result.error);}}}
 showDay(); renderAll(); toast('dailyStatus','云端数据已同步');
}
function rowsBetween(a,b){const out=[];for(let d=new Date(a);d<=b;d=addDays(d,1)){const k=iso(d);if(db.days[k])out.push([k,normalizeDay(db.days[k])]);}return out;}
function aggregate(entries){const tasks=entries.flatMap(([,d])=>d.tasks||[]);const planned=tasks.length,done=tasks.filter(t=>t.done).length,minutes=tasks.reduce((n,t)=>n+(Number(t.actualMinutes)||0),0);return {days:entries.length,planned,done,rate:planned?Math.round(done/planned*100):0,minutes};}
function metric(label,value,unit=''){return `<div class="metric"><strong>${value}<small style="font-size:11px;font-weight:500;color:#858c98"> ${unit}</small></strong><span>${label}</span></div>`;}
function bar(label,value,target,unit='项'){const p=target?Math.min(100,value/target*100):0;return `<div class="barrow"><span>${esc(label)}</span><div class="track"><div class="fill" style="width:${p}%"></div></div><span class="barval">${value}/${target}${unit}</span></div>`;}
function currentWeek(offset=0){const s=monday(parseDate(selected));s.setDate(s.getDate()+offset*7);return [s,addDays(s,6)];}
function renderDaily(){const [s,e]=currentWeek();const a=rowsBetween(s,e),st=aggregate(a);$('dailyStats').innerHTML=metric('本周任务',st.planned,'项')+metric('已完成',st.done,'项')+metric('完成率',st.rate,'%')+metric('实际投入',st.minutes,'分钟')+metric('有记录的天数',st.days,'天');}
function renderWeek(){const [s,e]=currentWeek(weekShift),entries=rowsBetween(s,e),st=aggregate(entries);$('weekTitle').textContent=`${fmt(s)}–${fmt(e)}`;$('weekDays').innerHTML=['一','二','三','四','五','六','日'].map((w,i)=>{const d=addDays(s,i),day=db.days[iso(d)],tasks=day?.tasks||[],ok=tasks.length>0&&tasks.every(t=>t.done);return `<div class="day">周${w}<b>${d.getDate()}</b><i class="dot ${ok?'':'off'}"></i></div>`;}).join('');
 $('weekMetrics').innerHTML=metric('计划任务',st.planned,'项')+metric('完成任务',st.done,'项')+metric('任务完成率',st.rate,'%')+metric('实际投入',st.minutes,'分钟')+metric('记录天数',st.days,'天');
 const list=entries.filter(([,d])=>d.dailyWin||d.dailyAdjust||(d.tasks||[]).length).map(([k,d])=>`<tr><td>${k}</td><td>${(d.tasks||[]).map(t=>`${t.done?'✓':'○'} ${esc(t.title)}${t.actualNote?'：'+esc(t.actualNote):''}`).join('<br>')}${d.dailyWin?'<br><strong>成果：</strong>'+esc(d.dailyWin):''}${d.dailyAdjust?'<br><strong>调整：</strong>'+esc(d.dailyAdjust):''}</td></tr>`).join('');$('weekWins').innerHTML=list?`<table class="table"><tr><th>日期</th><th>任务与成果</th></tr>${list}</table>`:'<div class="empty">本周还没有任务记录</div>';
 const w=db.weeks[iso(s)]||{};$('weekWin').value=w.win||'';$('weekImprove').value=w.improve||'';}
function renderMonth(){const base=parseDate(selected),first=new Date(base.getFullYear(),base.getMonth()+monthShift,1),last=new Date(first.getFullYear(),first.getMonth()+1,0),entries=rowsBetween(first,last),st=aggregate(entries);$('monthTitle').textContent=`${first.getFullYear()}年${first.getMonth()+1}月`;$('monthMetrics').innerHTML=metric('记录天数',st.days,`/ ${last.getDate()}天`)+metric('计划任务',st.planned,'项')+metric('完成任务',st.done,'项')+metric('任务完成率',st.rate,'%')+metric('实际投入',st.minutes,'分钟');
 let weeks=[],cursor=monday(first);while(cursor<=last){const end=new Date(Math.min(last.getTime(),addDays(cursor,6).getTime())),ws=aggregate(rowsBetween(cursor,end));weeks.push({s:new Date(cursor),e:end,st:ws});cursor=addDays(cursor,7);} $('monthTrend').innerHTML=weeks.map((w,i)=>`<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;margin-bottom:6px"><span>第 ${i+1} 周 · ${fmt(w.s)}–${fmt(w.e)}</span><span class="muted">完成 ${w.st.done}/${w.st.planned} · ${w.st.minutes} 分钟</span></div><div class="track" style="height:8px"><div class="fill" style="width:${w.st.rate}%"></div></div></div>`).join('');
 const list=entries.filter(([,d])=>d.dailyWin||d.tasks?.length).map(([k,d])=>`<tr><td>${k}</td><td>${(d.tasks||[]).filter(t=>t.done).map(t=>esc(t.title)).join('、')||'—'}${d.dailyWin?'<br>'+esc(d.dailyWin):''}</td></tr>`).join('');$('monthWins').innerHTML=list?`<table class="table"><tr><th>日期</th><th>完成任务 / 成果</th></tr>${list}</table>`:'<div class="empty">本月还没有成果记录</div>';
 const m=db.months[keyMonth(first)]||{};$('monthWin').value=m.win||'';$('monthNext').value=m.next||'';}
async function savePeriod(type){let key,payload;if(type==='week'){const [s]=currentWeek(weekShift);key=iso(s);payload={win:$('weekWin').value,improve:$('weekImprove').value,_updatedAt:new Date().toISOString()};}else{const b=parseDate(selected),f=new Date(b.getFullYear(),b.getMonth()+monthShift,1);key=keyMonth(f);payload={win:$('monthWin').value,next:$('monthNext').value,_updatedAt:new Date().toISOString()};}const ok=await saveRecord(type,key,payload,type==='week'?'weekStatus':'monthStatus');toast(type==='week'?'weekStatus':'monthStatus',ok?(mode==='cloud'?'已保存并同步':'已保存'):'同步失败，本机已保存');}
function renderAll(){renderDaily();renderWeek();renderMonth();}
function switchTab(name){document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id===name));document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
$('date').addEventListener('change',e=>{selected=e.target.value||today();weekShift=0;monthShift=0;showDay();renderAll();});
$('prevDay').onclick=()=>{selected=iso(addDays(parseDate(selected),-1));showDay();renderAll();};$('nextDay').onclick=()=>{selected=iso(addDays(parseDate(selected),1));showDay();renderAll();};
$('addTask').onclick=()=>{const title=$('newTaskTitle').value.trim();if(!title){$('newTaskTitle').focus();return;}const tasks=captureTasks();tasks.push({id:uid(),title,startTime:$('newTaskStart').value,endTime:$('newTaskEnd').value,done:false,actualMinutes:'',actualNote:''});renderTasks(tasks);$('newTaskTitle').value='';$('newTaskStart').value='';$('newTaskEnd').value='';$('newTaskTitle').focus();toast('dailyStatus','有未保存的修改');};
$('newTaskTitle').addEventListener('keydown',e=>{if(e.key==='Enter')$('addTask').click();});
$('taskList').addEventListener('click',e=>{const btn=e.target.closest('[data-action="delete"]');if(!btn)return;const card=btn.closest('[data-task-id]');const tasks=captureTasks().filter(t=>t.id!==card.dataset.taskId);renderTasks(tasks);toast('dailyStatus','有未保存的修改');});
$('taskList').addEventListener('change',e=>{if(e.target.matches('[data-field="done"]')){const card=e.target.closest('[data-task-id]');card.querySelector('[data-field="title"]').classList.toggle('done',e.target.checked);const tasks=captureTasks();const done=tasks.filter(t=>t.done).length;$('taskSummary').textContent=`共 ${tasks.length} 项 · 已完成 ${done} 项 · 完成率 ${Math.round(done/Math.max(1,tasks.length)*100)}%`;toast('dailyStatus','有未保存的修改');}else if(e.target.closest('[data-task-id]'))toast('dailyStatus','有未保存的修改');});
$('taskList').addEventListener('input',e=>{if(e.target.closest('[data-task-id]'))toast('dailyStatus','有未保存的修改');});
$('carryTasks').onclick=()=>{const previous=iso(addDays(parseDate(selected),-1));const old=normalizeDay(db.days[previous]);const current=captureTasks();const titles=new Set(current.map(t=>t.title.trim().toLowerCase()));const pending=old.tasks.filter(t=>!t.done&&!titles.has(t.title.trim().toLowerCase())).map(t=>({...t,id:uid(),done:false,actualMinutes:'',actualNote:''}));if(!pending.length){toast('dailyStatus','前一天没有可复制的未完成任务');return;}renderTasks([...current,...pending]);toast('dailyStatus',`已复制 ${pending.length} 项未完成任务，请保存`);};
$('saveDay').onclick=saveDay;$('toWeek').onclick=()=>switchTab('weekly');$('prevWeek').onclick=()=>{weekShift--;renderWeek();};$('nextWeek').onclick=()=>{weekShift++;renderWeek();};$('prevMonth').onclick=()=>{monthShift--;renderMonth();};$('nextMonth').onclick=()=>{monthShift++;renderMonth();};$('saveWeek').onclick=()=>savePeriod('week');$('saveMonth').onclick=()=>savePeriod('month');
$('accountBtn').onclick=()=>{if(user){supabase.auth.signOut().then(({error})=>{if(error){$('authMsg').textContent=error.message;return;}user=null;mode='local';syncedUserId=null;$('auth').classList.remove('hidden');$('authTitle').textContent='已退出登录';$('authMsg').textContent='你可以重新登录云端账户，或继续使用本地模式。';});}else{$('auth').classList.remove('hidden');}};
$('localMode').onclick=()=>{$('auth').classList.add('hidden');mode='local';toast('dailyStatus','本地模式：数据仅保存在当前设备');};
$('switchAuth').onclick=()=>{authMode=authMode==='login'?'signup':'login';$('authTitle').textContent=authMode==='login'?'登录成长记录':'创建成长记录账号';$('authSubmit').textContent=authMode==='login'?'登录':'注册';$('switchAuth').textContent=authMode==='login'?'没有账号？创建账号':'已有账号？返回登录';$('password').autocomplete=authMode==='login'?'current-password':'new-password';};
$('authSubmit').onclick=async()=>{if(!configured){$('authMsg').textContent='云端服务尚未配置，请检查 config.js。';return;}const email=$('email').value.trim(),password=$('password').value;if(!email||password.length<6){$('authMsg').textContent='请输入有效邮箱和至少 6 位密码。';return;}const button=$('authSubmit');button.disabled=true;button.textContent='正在处理…';try{const result=authMode==='signup'?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});if(result.error){$('authMsg').textContent=result.error.message;return;}if(authMode==='signup'&&!result.data.session){$('authMsg').textContent='注册成功！请先完成邮箱验证，再回来登录。';return;}$('authMsg').textContent='认证成功，正在载入记录…';}catch(error){$('authMsg').textContent=`请求失败：${error.message||error}`;}finally{button.disabled=false;button.textContent=authMode==='login'?'登录':'注册';}};

async function handleSession(session){if(!session){user=null;mode='local';syncedUserId=null;return;}user=session.user;mode='cloud';$('auth').classList.add('hidden');if(syncedUserId===user.id)return;syncedUserId=user.id;await syncCloud();}
if(configured){supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>handleSession(session));});supabase.auth.getSession().then(({data,error})=>{if(error){$('authMsg').textContent=error.message;return;}if(data.session)handleSession(data.session);}).catch(error=>{$('authMsg').textContent=`读取登录状态失败：${error.message||error}`;});}
else $('authMsg').textContent='云端尚未配置：可先体验本地模式。配置 Supabase 后即可开启账号登录和跨设备同步。';
try{const cached=JSON.parse(localStorage.getItem('growth_pwa_cache'));if(cached&&cached.days)db={days:{},weeks:{},months:{},...cached};}catch(error){console.warn('读取本地缓存失败',error);}
showDay();renderAll();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('installBtn').hidden=false;$('installHint').classList.remove('hidden');});
async function install(){if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('installBtn').hidden=true;}else alert('iPhone：请在 Safari 中点“分享”→“添加到主屏幕”。Android：请在浏览器菜单中选择“安装应用”或“添加到主屏幕”。');}
$('installBtn').onclick=install;$('installNow').onclick=install;
$('exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`成长记录备份_${today()}.json`;a.click();URL.revokeObjectURL(a.href);};
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register(
        './sw.js',
        { updateViaCache: 'none' }
      );

      await registration.update();

      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;

        if (worker) {
          worker.addEventListener('statechange', () => {
            if (
              worker.state === 'activated' &&
              navigator.serviceWorker.controller
            ) {
              window.location.reload();
            }
          });
        }
      });
    } catch (error) {
      console.error('网页更新检查失败：', error);
    }
  });
}
