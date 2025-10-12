
(function(){
  const STORAGE_KEY = 'matts-app-v3';
  function pad(n){ return String(n).padStart(2,'0'); }
  function nowLocal(){ const d=new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function toDayString(d){ const dd=new Date(d); if(isNaN(dd)) return ''; return dd.toISOString().slice(0,10); }
  function weeksBetween(a,b){ return (new Date(b)-new Date(a))/(1000*60*60*24*7); }
  function load(){ try{ return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null }catch(e){ return null } }
  function save(state){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  function addDays(dayStr, n){ const d=new Date(dayStr); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); }

  const MORNING_TASKS = [
    { key:'hydrate', label:'Hydrate on wake (600 ml)' },
    { key:'run3k', label:'3 km run' },
    { key:'cold', label:'Cold plunge' },
    { key:'shower', label:'Shower' },
    { key:'intentions', label:'Set 3 intentions' },
    { key:'prep', label:'Prep (water/steps/meal)' }
  ];

  const WEEKLY_SCHEDULE = {
    Mon: ['AM 3 km run','PM Heavy #1 strength','Dinner 7:30 pm'],
    Tue: ['AM 3 km run','Light day (8–10k steps)','Dinner 7:30 pm'],
    Wed: ['AM 3 km run','PM Intervals + Core','Dinner 7:30 pm'],
    Thu: ['AM 3 km run','Zone-2 + steps','Dinner 7:30 pm'],
    Fri: ['AM 3 km run','PM Heavy #3 strength','Dinner 7:30 pm'],
    Sat: ['AM 3 km run','Light day / Optional EMOM','Dinner 7:30 pm'],
    Sun: ['Family / Recovery walk','Stretch & mobility 10 min','Dinner 7:30 pm']
  };

  const defaultState = {
    entries: [{
      id: (crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random())),
      datetime: new Date().toISOString(),
      runDistKm: 3.0, runDurationMin: 20, runCalories: 350,
      coldDurationMin: 5, coldTempC: 13,
      weightKg: 91.4, waistCm: null
    }],
    plan: {
      startDate: nowLocal(),
      runDistStart: 3, runDistWeekly: 0.5,
      runDurStart: 20, runDurWeekly: -1,
      runCalStart: 350, runCalWeekly: 15,
      coldDurStart: 3, coldDurWeekly: 0.5,
      coldTempStart: 13, coldTempWeekly: -0.2,
      weightStart: 91.4, weightWeekly: -0.7
    },
    show: { runDistKm:true, runDurationMin:true, runCalories:true, coldDurationMin:true, coldTempC:true, weightKg:true, predicted:true },
    view: 'home',
    routine: {
      // completion map: { 'YYYY-MM-DD': { hydrate:true, run3k:false, ... } }
      completion: {}
    },
    plannerDay: toDayString(new Date())
  };

  let state = load() || defaultState;
  const root = document.getElementById('root');

  function setState(patch){
    state = { ...state, ...patch };
    save(state);
    render();
  }

  function aggregateByDay(entries){
    const map = new Map();
    entries.forEach(e => {
      const k = toDayString(e.datetime);
      if(!k) return;
      if(!map.has(k)) map.set(k, {count:0, runDistKm:0, runDurationMin:0, runCalories:0, coldDurationMin:0, coldTempC:0, weightKg:0, waistCm:0});
      const o = map.get(k);
      o.count++;
      o.runDistKm += +e.runDistKm || 0;
      o.runDurationMin += +e.runDurationMin || 0;
      o.runCalories += +e.runCalories || 0;
      o.coldDurationMin += +e.coldDurationMin || 0;
      o.coldTempC += +e.coldTempC || 0;
      o.weightKg += +e.weightKg || 0;
      o.waistCm += +e.waistCm || 0;
    });
    const arr = Array.from(map.entries()).map(([day,v])=>({
      day,
      runDistKm: v.runDistKm/v.count,
      runDurationMin: v.runDurationMin/v.count,
      runCalories: v.runCalories/v.count,
      coldDurationMin: v.coldDurationMin/v.count,
      coldTempC: v.coldTempC/v.count,
      weightKg: v.weightKg ? v.weightKg/v.count : null,
      waistCm: v.waistCm ? v.waistCm/v.count : null
    })).sort((a,b)=> a.day.localeCompare(b.day));
    return arr;
  }

  function generateSeriesDays(planStart, daily){
    const end = new Date('2025-12-20T00:00:00');
    const today = new Date();
    let start = new Date(planStart || today.toISOString());
    if(daily.length){ const first = new Date(daily[0].day); if(first < start) start = first; }
    const days = [];
    for(let d=new Date(start.toISOString().slice(0,10)); d<=end; d.setDate(d.getDate()+1)){
      days.push(d.toISOString().slice(0,10));
    }
    return days;
  }

  function generatePredictedToDec20(plan){
    const daily = aggregateByDay(state.entries);
    const seriesDays = generateSeriesDays(plan.startDate, daily);
    return seriesDays.map(day => {
      const w = weeksBetween(plan.startDate, day);
      return {
        day,
        runDistKm_pred: (plan.runDistStart||0) + (plan.runDistWeekly||0)*w,
        runDurationMin_pred: (plan.runDurStart||0) + (plan.runDurWeekly||0)*w,
        runCalories_pred: (plan.runCalStart||0) + (plan.runCalWeekly||0)*w,
        coldDurationMin_pred: (plan.coldDurStart||0) + (plan.coldDurWeekly||0)*w,
        coldTempC_pred: (plan.coldTempStart||0) + (plan.coldTempWeekly||0)*w,
        weightKg_pred: (plan.weightStart||0) + (plan.weightWeekly||0)*w
      };
    });
  }

  function mergeActualPredicted(){
    const daily = aggregateByDay(state.entries);
    const predicted = generatePredictedToDec20(state.plan);
    const mapActual = new Map(daily.map(d=>[d.day, d]));
    const merged = predicted.map(p => Object.assign({}, mapActual.get(p.day)||{day:p.day}, p));
    return merged;
  }

  function promptAddEntry(){
    let dt = prompt('Date & Time (YYYY-MM-DDTHH:MM)', nowLocal());
    if(!dt) dt = nowLocal();
    let runDistKm = 0, runDurationMin = 0, runCalories = 0;
    if(confirm('Did you run?')){
      runDistKm = parseFloat(prompt('Run distance (km):', '3.0')||'0')||0;
      runDurationMin = parseFloat(prompt('Run duration (min):', '20')||'0')||0;
      runCalories = parseFloat(prompt('Run calories (optional, 0 if unknown):', '350')||'0')||0;
    }
    let coldDurationMin = 0, coldTempC = 0;
    if(confirm('Cold plunge today?')){
      coldDurationMin = parseFloat(prompt('Cold plunge duration (min):', '5')||'0')||0;
      coldTempC = parseFloat(prompt('Cold plunge temperature (°C):', '13')||'0')||0;
    }
    let weightKg = null;
    while(weightKg === null){
      const w = prompt('Weight (kg):', '91.4');
      if(w===null) { alert('Weight is required.'); continue; }
      const val = parseFloat(w);
      if(!isNaN(val)){ weightKg = val; } else { alert('Please enter a valid number.'); }
    }
    const entry = {
      id: (crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random())),
      datetime: new Date(dt).toISOString(),
      runDistKm, runDurationMin, runCalories,
      coldDurationMin, coldTempC,
      weightKg, waistCm: null
    };
    state.entries.push(entry);
    save(state);
    alert('Entry saved ✅');
    render();
  }

  function fmt(n){ if(n===null || n===undefined) return '—'; return (Math.round(n*100)/100).toString(); }

  function viewHome(){
    return `
      <div class="card">
        <h2>Main Menu</h2>
        <div class="menu" style="margin-top:10px">
          <button id="btnAdd">➕ Add Data</button>
          <button id="btnGraphs">📊 View Graphs</button>
          <button id="btnTargets">🎯 Modify Target</button>
          <button id="btnAverages">📈 Average Data</button>
          <button id="btnPlanner">🗓 Planner</button>
        </div>
        <div class="row" style="margin-top:14px">
          <button id="btnExport" class="secondary">Export JSON</button>
          <label class="secondary" style="padding:10px 14px; border-radius:12px; cursor:pointer;">Import JSON
            <input id="importInput" type="file" accept="application/json" style="display:none">
          </label>
        </div>
        <p class="muted" style="margin-top:8px">Tip: Use Export/Import to back up your data or move devices.</p>
      </div>
    `;
  }

  function drawChart(el, data, show){
    el.innerHTML = '';
    const width = el.clientWidth || 900;
    const height = el.clientHeight || 420;
    const padL = 50, padR = 20, padT = 20, padB = 30;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    el.appendChild(svg);

    if(data.length===0){
      const t = document.createElementNS(svgNS,'text');
      t.setAttribute('x', width/2); t.setAttribute('y', height/2);
      t.setAttribute('text-anchor','middle'); t.setAttribute('fill','#9db0c0'); t.textContent='No data yet';
      svg.appendChild(t); return;
    }

    const days = data.map(d=>d.day);
    const x = (i)=> padL + (i*(width-padL-padR)/(days.length-1||1));

    const seriesKeys = [
      ['runDistKm','#4ea1ff','Run Dist (km)'],
      ['runDurationMin','#27c584','Run Time (min)'],
      ['runCalories','#ff6b6b','Run Calories'],
      ['coldDurationMin','#9966ff','Cold Dur (min)'],
      ['coldTempC','#33c0f0','Cold Temp (°C)'],
      ['weightKg','#ffd166','Weight (kg)'],
    ];
    const predKeys = [
      ['runDistKm_pred','#9cc9ff'],
      ['runDurationMin_pred','#86f2c0'],
      ['runCalories_pred','#ffb3b3'],
      ['coldDurationMin_pred','#ccb3ff'],
      ['coldTempC_pred','#a5e9fb'],
      ['weightKg_pred','#ffe399'],
    ];

    let vals = [];
    seriesKeys.forEach(([k])=>{ if(show[k]) data.forEach(d=>{ if(d[k]!==null && d[k]!==undefined) vals.push(+d[k]) }); });
    if(show.predicted) predKeys.forEach(([k])=>{ data.forEach(d=>{ if(d[k]!==null && d[k]!==undefined) vals.push(+d[k]) }); });
    if(vals.length===0) vals=[0,1];
    const minY = Math.min(...vals);
    const maxY = Math.max(...vals);
    const y = (v)=> padT + (height-padT-padB) * (1 - (v - minY) / (maxY - minY || 1));

    const ax = document.createElementNS(svgNS,'line');
    ax.setAttribute('x1', padL); ax.setAttribute('y1', padT);
    ax.setAttribute('x2', padL); ax.setAttribute('y2', height-padB);
    ax.setAttribute('stroke','#28405b'); svg.appendChild(ax);
    const ay = document.createElementNS(svgNS,'line');
    ay.setAttribute('x1', padL); ay.setAttribute('y1', height-padB);
    ay.setAttribute('x2', width-padR); ay.setAttribute('y2', height-padB);
    ay.setAttribute('stroke','#28405b'); svg.appendChild(ay);

    for(let i=0;i<=4;i++){
      const v = minY + (i*(maxY-minY)/4);
      const yy = y(v);
      const t = document.createElementNS(svgNS,'text'); t.setAttribute('x', 6); t.setAttribute('y', yy+4); t.setAttribute('fill','#9db0c0'); t.setAttribute('font-size','10'); t.textContent = Math.round(v*100)/100;
      svg.appendChild(t);
      const grid = document.createElementNS(svgNS,'line'); grid.setAttribute('x1', padL); grid.setAttribute('y1', yy); grid.setAttribute('x2', width-padR); grid.setAttribute('y2', yy); grid.setAttribute('stroke','#1e2b3d'); svg.appendChild(grid);
    }
    days.forEach((d,i)=>{
      if(i%Math.ceil(days.length/6)!==0 && i!==days.length-1) return;
      const t = document.createElementNS(svgNS,'text'); t.setAttribute('x', x(i)); t.setAttribute('y', height-10); t.setAttribute('fill','#9db0c0'); t.setAttribute('font-size','10'); t.setAttribute('text-anchor','middle'); t.textContent = d;
      svg.appendChild(t);
    });

    function drawSeries(key, color, dash){
      const path = document.createElementNS(svgNS,'path');
      let dStr='';
      data.forEach((row,i)=>{
        const v = row[key]; if(v===null || v===undefined) return;
        const xx=x(i), yy=y(v);
        dStr += (dStr ? ' L ' : 'M ') + xx + ' ' + yy;
      });
      path.setAttribute('d', dStr);
      path.setAttribute('fill','none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', 2);
      if(dash) path.setAttribute('stroke-dasharray', dash);
      svg.appendChild(path);
    }

    seriesKeys.forEach(([k,c])=>{ if(show[k]) drawSeries(k,c,null); });
    if(show.predicted){ predKeys.forEach(([k,c])=> drawSeries(k,c,'4 4')); }
  }

  function viewGraphs(){
    const chartData = mergeActualPredicted();
    return `
      <div class="card">
        <h2>Graphs (Actual vs Predicted → Dec 20)</h2>
        <div class="row" id="toggles" style="margin:6px 0 8px"></div>
        <div id="chart" style="width:100%; height:420px"></div>
        <div class="row" style="margin-top:10px">
          <button class="secondary" id="backBtn">Back</button>
        </div>
      </div>
    `;
  }

  function mountGraphs(){
    const toggles = document.getElementById('toggles');
    toggles.innerHTML='';
    Object.keys(state.show).forEach(k=>{
      const label = document.createElement('label'); label.className='toggle';
      const cb = document.createElement('input'); cb.type='checkbox'; cb.checked = state.show[k];
      cb.onchange = ()=> { state.show[k]=cb.checked; save(state); mountGraphs(); };
      label.appendChild(cb); label.appendChild(document.createTextNode(' '+k));
      toggles.appendChild(label);
    });
    const chartData = mergeActualPredicted();
    drawChart(document.getElementById('chart'), chartData, state.show);
    document.getElementById('backBtn').onclick = ()=> setState({view:'home'});
  }

  function viewTargets(){
    const p = state.plan;
    return `
      <div class="card">
        <h2>Modify Target</h2>
        <div class="grid" style="grid-template-columns: repeat(3, minmax(220px,1fr)); gap:12px;">
          <div><label>Plan Start</label><input id="planStart" type="datetime-local" value="${p.startDate||nowLocal()}" /></div>
          <div><label>Run Dist start / wk Δ</label><div class="row"><input id="runDistStart" type="number" step="0.1" value="${p.runDistStart}"/><input id="runDistWeekly" type="number" step="0.1" value="${p.runDistWeekly}"/></div></div>
          <div><label>Run Time start / wk Δ (min)</label><div class="row"><input id="runDurStart" type="number" step="0.1" value="${p.runDurStart}"/><input id="runDurWeekly" type="number" step="0.1" value="${p.runDurWeekly}"/></div></div>
          <div><label>Run Cals start / wk Δ</label><div class="row"><input id="runCalStart" type="number" step="1" value="${p.runCalStart}"/><input id="runCalWeekly" type="number" step="1" value="${p.runCalWeekly}"/></div></div>
          <div><label>Cold Dur start / wk Δ (min)</label><div class="row"><input id="coldDurStart" type="number" step="0.1" value="${p.coldDurStart}"/><input id="coldDurWeekly" type="number" step="0.1" value="${p.coldDurWeekly}"/></div></div>
          <div><label>Cold Temp start / wk Δ (°C)</label><div class="row"><input id="coldTempStart" type="number" step="0.1" value="${p.coldTempStart}"/><input id="coldTempWeekly" type="number" step="0.1" value="${p.coldTempWeekly}"/></div></div>
          <div><label>Weight start / wk Δ (kg)</label><div class="row"><input id="weightStart" type="number" step="0.1" value="${p.weightStart}"/><input id="weightWeekly" type="number" step="0.1" value="${p.weightWeekly}"/></div></div>
        </div>
        <div class="row" style="margin-top:10px">
          <button id="saveBtn">Save</button>
          <button class="secondary" id="backBtn">Back</button>
        </div>
      </div>
    `;
  }

  function mountTargets(){
    function gv(id){ return document.getElementById(id).value; }
    document.getElementById('saveBtn').onclick = ()=>{
      state.plan = {
        startDate: gv('planStart'),
        runDistStart: parseFloat(gv('runDistStart'))||0, runDistWeekly: parseFloat(gv('runDistWeekly'))||0,
        runDurStart: parseFloat(gv('runDurStart'))||0, runDurWeekly: parseFloat(gv('runDurWeekly'))||0,
        runCalStart: parseFloat(gv('runCalStart'))||0, runCalWeekly: parseFloat(gv('runCalWeekly'))||0,
        coldDurStart: parseFloat(gv('coldDurStart'))||0, coldDurWeekly: parseFloat(gv('coldDurWeekly'))||0,
        coldTempStart: parseFloat(gv('coldTempStart'))||0, coldTempWeekly: parseFloat(gv('coldTempWeekly'))||0,
        weightStart: parseFloat(gv('weightStart'))||0, weightWeekly: parseFloat(gv('weightWeekly'))||0,
      };
      save(state); alert('Targets saved ✅'); setState({view:'home'});
    };
    document.getElementById('backBtn').onclick = ()=> setState({view:'home'});
  }

  function average(arr){ if(!arr.length) return 0; return arr.reduce((a,b)=>a+b,0)/arr.length; }

  function viewAverages(){
    const merged = mergeActualPredicted();
    const avg = {
      runDistKm: average(merged.map(x=>x.runDistKm||0)),
      runDurationMin: average(merged.map(x=>x.runDurationMin||0)),
      runCalories: average(merged.map(x=>x.runCalories||0)),
      coldDurationMin: average(merged.map(x=>x.coldDurationMin||0)),
      coldTempC: average(merged.filter(x=>x.coldTempC).map(x=>x.coldTempC||0)),
      weightKg: average(merged.filter(x=>x.weightKg).map(x=>x.weightKg||0))
    };
    const avgPred = {
      runDistKm: average(merged.map(x=>x.runDistKm_pred||0)),
      runDurationMin: average(merged.map(x=>x.runDurationMin_pred||0)),
      runCalories: average(merged.map(x=>x.runCalories_pred||0)),
      coldDurationMin: average(merged.map(x=>x.coldDurationMin_pred||0)),
      coldTempC: average(merged.filter(x=>x.coldTempC_pred).map(x=>x.coldTempC_pred||0)),
      weightKg: average(merged.filter(x=>x.weightKg_pred).map(x=>x.weightKg_pred||0)),
    };

    // Morning routine completion %
    const days = Object.keys(state.routine.completion || {});
    const percents = days.map(day => {
      const rec = state.routine.completion[day] || {};
      const done = Object.values(rec).filter(Boolean).length;
      return (done / MORNING_TASKS.length) * 100;
    });
    const avgCompletion = percents.length ? (percents.reduce((a,b)=>a+b,0)/percents.length) : 0;

    function row(label, pred, act, suffix){ suffix=suffix||''; const p=isNaN(pred)?'—':(Math.round(pred*100)/100)+suffix; const a=isNaN(act)?'—':(Math.round(act*100)/100)+suffix; return `<tr><td>${label}</td><td>${p}</td><td>${a}</td></tr>`; }

    return `
      <div class="card">
        <h2>Average Data (per day)</h2>
        <p class="muted">Average <b>predicted</b> vs <b>actual</b> plus morning routine completion.</p>
        <table style="width:100%; border-collapse:collapse; margin-top:8px">
          <thead><tr><th style="text-align:left; padding:8px; border-bottom:1px solid #1e293b">Metric</th><th style="text-align:left; padding:8px; border-bottom:1px solid #1e293b">Predicted</th><th style="text-align:left; padding:8px; border-bottom:1px solid #1e293b">Actual</th></tr></thead>
          <tbody>
            ${row('Run distance', avgPred.runDistKm, avg.runDistKm, ' km')}
            ${row('Run time', avgPred.runDurationMin, avg.runDurationMin, ' min')}
            ${row('Run calories', avgPred.runCalories, avg.runCalories, '')}
            ${row('Cold plunge duration', avgPred.coldDurationMin, avg.coldDurationMin, ' min')}
            ${row('Cold plunge temp', avgPred.coldTempC, avg.coldTempC, ' °C')}
            ${row('Weight', avgPred.weightKg, avg.weightKg, ' kg')}
            ${row('Morning routine completion', NaN, avgCompletion, ' %')}
          </tbody>
        </table>
        <div class="row" style="margin-top:10px">
          <button class="secondary" id="backBtn">Back</button>
        </div>
      </div>
    `;
  }

  function showPlannerModal(show){
    const bd = document.getElementById('plannerBackdrop');
    bd.style.display = show ? 'flex' : 'none';
  }

  function weekdayLabel(dayStr){
    const d = new Date(dayStr+'T00:00:00'); return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
  }

  function renderPlanner(dayStr){
    const plannerDate = document.getElementById('plannerDate');
    const routineList = document.getElementById('routineList');
    const scheduleList = document.getElementById('scheduleList');
    const completionMeta = document.getElementById('completionMeta');
    if(!plannerDate) return;

    plannerDate.textContent = `${dayStr} • ${weekdayLabel(dayStr)}`;

    // Morning routine checkboxes
    const rec = state.routine.completion[dayStr] || {};
    routineList.innerHTML='';
    MORNING_TASKS.forEach(task => {
      const li = document.createElement('li');
      const cb = document.createElement('input'); cb.type='checkbox'; cb.checked = !!rec[task.key];
      cb.onchange = ()=>{
        const latest = state.routine.completion[dayStr] || {};
        latest[task.key] = cb.checked;
        state.routine.completion[dayStr] = latest;
        save(state);
        renderPlanner(dayStr);
      };
      const label = document.createElement('span'); label.textContent = task.label;
      li.appendChild(cb); li.appendChild(label);
      routineList.appendChild(li);
    });
    const done = Object.values(state.routine.completion[dayStr] || {}).filter(Boolean).length;
    const pct = Math.round((done / MORNING_TASKS.length) * 100);
    completionMeta.textContent = `Completion: ${pct}% (${done}/${MORNING_TASKS.length})`;

    // Schedule by weekday
    const wd = weekdayLabel(dayStr);
    const list = WEEKLY_SCHEDULE[wd] || [];
    scheduleList.innerHTML = '';
    list.forEach(item => {
      const div = document.createElement('div'); div.className='slot'; div.textContent = item; scheduleList.appendChild(div);
    });
  }

  function openPlanner(dayStr){
    state.plannerDay = dayStr || toDayString(new Date());
    save(state);
    showPlannerModal(true);
    renderPlanner(state.plannerDay);
    document.getElementById('closePlanner').onclick = ()=> showPlannerModal(false);
    document.getElementById('prevDay').onclick = ()=>{ state.plannerDay = addDays(state.plannerDay, -1); save(state); renderPlanner(state.plannerDay); };
    document.getElementById('nextDay').onclick = ()=>{ state.plannerDay = addDays(state.plannerDay, 1); save(state); renderPlanner(state.plannerDay); };
  }

  function exportJSON(){
    const blob = new Blob([JSON.stringify(state,null,2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download='matts-app-data.json'; a.click();
    URL.revokeObjectURL(url);
  }
  function importJSON(file){
    if(!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try{
        const next = JSON.parse(reader.result);
        if(next && next.entries){ state = next; save(state); render(); }
      } catch(e){ alert('Invalid JSON'); }
    };
    reader.readAsText(file);
  }

  function render(){
    if(state.view==='home'){
      root.innerHTML = (function(){
        return `
          <div class="card">
            <h2>Main Menu</h2>
            <div class="menu" style="margin-top:10px">
              <button id="btnAdd">➕ Add Data</button>
              <button id="btnGraphs">📊 View Graphs</button>
              <button id="btnTargets">🎯 Modify Target</button>
              <button id="btnAverages">📈 Average Data</button>
              <button id="btnPlanner">🗓 Planner</button>
            </div>
            <div class="row" style="margin-top:14px">
              <button id="btnExport" class="secondary">Export JSON</button>
              <label class="secondary" style="padding:10px 14px; border-radius:12px; cursor:pointer;">Import JSON
                <input id="importInput" type="file" accept="application/json" style="display:none">
              </label>
            </div>
            <p class="muted" style="margin-top:8px">Tip: Use Export/Import to back up your data or move devices.</p>
          </div>`;
      })();
      document.getElementById('btnAdd').onclick = promptAddEntry;
      document.getElementById('btnGraphs').onclick = ()=> setState({view:'graphs'});
      document.getElementById('btnTargets').onclick = ()=> setState({view:'targets'});
      document.getElementById('btnAverages').onclick = ()=> setState({view:'averages'});
      document.getElementById('btnPlanner').onclick = ()=> openPlanner(toDayString(new Date()));
      document.getElementById('btnExport').onclick = exportJSON;
      document.getElementById('importInput').onchange = (e)=> importJSON(e.target.files[0]);

      // Auto-open planner popup on home load for today's plan
      openPlanner(toDayString(new Date()));
    } else if(state.view==='graphs'){
      root.innerHTML = viewGraphs();
      mountGraphs();
    } else if(state.view==='targets'){
      root.innerHTML = viewTargets();
      mountTargets();
    } else if(state.view==='averages'){
      root.innerHTML = viewAverages();
      document.getElementById('backBtn').onclick = ()=> setState({view:'home'});
    }
  }

  render();
})();
