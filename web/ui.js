"use strict";
const $=id=>document.getElementById(id);
const icons={
  pulse:"M2 12h5l3-8 4 16 3-8h5", layers:"m3 7 9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4",
  report:"M4 19V9 M10 19V4 M16 19v-7 M22 19H2",
  folder:"M3 7h7l2 2h9v11H3z M3 7V4h7l2 3",
  upload:"M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
  down:"M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5",
  plus:"M12 5v14M5 12h14", x:"M5 5l14 14M19 5 5 19",
  arrow:"M4 12h16m-6-6 6 6-6 6",check:"m4 12 5 5L20 6",
  target:"M12 2v4m0 12v4M2 12h4m12 0h4M3.5 12a8.5 8.5 0 1 1 17 0 8.5 8.5 0 1 1-17 0M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  tree:"M9 3h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 9v4m-7 3v-3h14v3",
  api:"m8 6-6 6 6 6M16 6l6 6-6 6M14 3l-4 18",
  cart:"M2 4h3l3 12h11l3-9H6M10 20h.1M18 20h.1",
  box:"m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5",
  db:"M4 6a8 3.5 0 1 0 16 0 8 3.5 0 1 0-16 0v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0",
  pay:"M2 5h20v14H2zM2 10h20M6 15h4",
  play:"M6 4l13 8-13 8z", search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  adjust:"M2 6h12m4 0h4M2 18h4m4 0h12M14 4h4v4h-4zM6 16h4v4H6z",
  reset:"M4 5v6h6 M4 11a8 8 0 1 1 2 7",
};
const svcIcons=["api","cart","box","db","pay","check"];
const icon=(name,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const F=x=>x.toFixed(2), pct=x=>(100*x).toFixed(1)+"%", delta=x=>(x>0?"+":"")+F(x);
const ms=x=>F(x)+" ms";
const tabs=["Investigation","Trace explorer","Model report"];
const labels={test:"Standard",stress:"Intermittent",live:"Local experiment",simulation:"Simulated",import:"Imported",case:"SQLite case study"};
let tab=0, exp=D.examples[9], result, selected, preview=false, split="stress", index=0, traceWindow="incident";
let timer;
function toast(s){
  $("toast").textContent=s;$("toast").style.display="block";
  clearTimeout(timer);timer=setTimeout(()=>$("toast").style.display="none",4000);
}
function save(name,contents,type="application/json"){
  const url=URL.createObjectURL(new Blob([contents],{type})),a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function loadRun(w){
  exp=w;result=analyze(w,D.forest);
  selected=result.prediction===5?best(result.stats.map(s=>s.shift)):result.prediction;
  preview=false;traceWindow="incident";index=best(col(w.incident));tab=0;render();
}
function go(id){tab=id;render();window.scrollTo(0,0)}
function render(){
  $("nav").innerHTML=tabs.map((t,i)=>`<button class="${i===tab?"active":""}" onclick="go(${i})">${icon(["pulse","layers","report"][i])}${t}</button>`).join("");
  $("status").innerHTML=`<i class="dot"></i>${LIVE?"Local server":"Offline demo"}`;
  $("footer").textContent=`Random forest · ${D.forest.length} trees · 25 features`;
  $("main").innerHTML=[investigation,explorer,report][tab]();
  if(tab===0) drawChart();
  if(tab===1) $("requests").scrollTop=Math.max(0,(index-2)*39);
}
function header(title,actions,sub){
  return `<div class="title row between"><div><h1>${title}</h1><div class="row subtitle">${sub||`<span class="mono">POST /checkout</span><span>${labels[exp.split]}${exp.seed?" #"+exp.seed:""}</span><span>${exp.incident.length+exp.baseline.length} requests</span>`}</div></div><div class="actions row">${actions}</div></div>`
}
function investigation(){
  const r=result,i=r.prediction,s=r.stats[selected],healthy=i===5,v=r.counts[i],swing=r.post-r.pre;
  const percent=r.pre?(swing>0?"+":"")+Math.round(100*swing/r.pre)+"%":"—";
  const kpi=(title,val,css="")=>`<div class="kpi"><div class="small">${title}</div><div class="metric ${css}">${val}</div></div>`;
  const stat=(a,b,css="")=>`<div class="row"><span>${a}</span><span class="mono ${css}">${b}</span></div>`;
  const service=healthy?"No fault detected":D.labels[i];
  const reason=healthy?"The model sees no clear single-service slowdown. Brief spikes can still go undetected.":`Mean self time changed from <strong>${ms(r.stats[i].base)}</strong> to <strong>${ms(r.stats[i].now)}</strong> after subtracting downstream calls.`;
  const buttons=`<button onclick="loadRun(STUDY)">${icon("db")}SQLite case</button><button onclick="browse()">${icon("folder")}Browse runs</button><button class="primary" onclick="experiment()">${icon("plus")}New experiment</button>`;
  return header("Checkout latency",buttons)+(exp===STUDY?studyPanel():"")+`
  <div class="grid">
    <section class="panel pad">
      <div class="row between"><h2>${icon("pulse",19)}Request latency</h2>
        <div class="legend row"><span><b style="background:var(--mint)"></b>Baseline</span><span><b style="background:var(--orange)"></b>Incident</span>${preview?'<span><b style="background:var(--blue)"></b>Preview</span>':""}</div>
      </div>
      <div class="kpis">
        ${kpi("Baseline p95", F(r.pre)+'<span class="unit">ms</span>')}
        ${kpi("Incident p95", F(r.post)+'<span class="unit">ms</span>')}
        ${preview?kpi("Preview p95",F(q(s.fixed))+'<span class="unit">ms</span>',"mint"):kpi("Change",percent,swing>0?"orange":"mint")}
      </div>
      <div class="chart" id="chart"></div>
    </section>
    <section class="panel pad diagnosis">
      <div class="row between"><h2>${icon("target",19)}Model diagnosis</h2><span class="pill ${v/D.forest.length<.6?"orange":"mint"}">${v/D.forest.length<.6?"Split vote":"Random forest"}</span></div>
      <div class="row cause"><div class="symbol ${healthy?"ok":""}">${icon(svcIcons[i],26)}</div>
        <div><div class="small">${healthy?"Predicted state":"Suspected cause"}</div><div class="name">${service}</div></div>
      </div>
      <div class="row between"><span class="small">Tree votes &nbsp;·&nbsp; ${v} of ${D.forest.length}</span><span class="mono mint">${pct(v/D.forest.length)}</span></div>
      <div class="votes"><div style="width:${pct(v/D.forest.length)}"></div></div>
      <p class="reason">${reason}</p>
      <div class="row between foot"><button class="link" onclick="reveal()">${exp.split==="import"?"View votes":"Reveal ground truth"} ${icon("arrow",15)}</button><button class="link muted" onclick="exportReport()">${icon("down",15)}Report</button></div>
    </section>
    <section class="panel map">
      <div class="row head between"><h2>${icon("tree",18)}Service map</h2><span class="small">Mean self time · ms</span></div>
      <div class="maparea">${mapGraph()}</div>
      <div class="row between mapfoot"><span>Select a service to inspect it</span><button class="link" onclick="go(1)">View traces ${icon("arrow",14)}</button></div>
    </section>
    <section class="panel pad diagnosis">
      <div class="row between"><h2>${icon(svcIcons[selected],19)}${D.names[selected]}</h2><span class="pill ${s.shift>.01?"orange":"mint"}">${delta(s.shift)} ms</span></div>
      <div class="stats">
        ${stat("Mean inclusive time",ms(s.total))}
        ${stat("Mean self time",ms(s.now))}
        ${stat("Projected p95 saving",ms(Math.max(0,s.impact)),"mint")}
      </div>
      <button class="wide hot" onclick="preview=!preview;render()">${icon(preview?"reset":"play",16)}${preview?"Hide fix preview":"Preview fix on chart"}</button>
      <p class="note">Caps this service’s self time at its baseline p90 (${ms(s.limit)}). Other timings stay unchanged.</p>
    </section>
  </div>`;
}
function choose(i){selected=i;preview=false;render()}
function studyPanel(){
  const after=q(col(STUDY.recovery));
  return `<section class="panel pad" style="margin-bottom:18px">
    <div class="row between"><h2>${icon("db")}Missing index on products.sku</h2><span class="pill mint">Measured recovery</span></div>
    <p style="margin-top:10px">We queried the same 40 product keys before and after dropping an index on ${STUDY.size.toLocaleString("en-US")} SQLite rows. Restoring the index brought p95 from <strong class="orange">${ms(result.post)}</strong> to <strong class="mint">${ms(after)}</strong>.</p>
    <div class="note mono">Query plans &nbsp; ${STUDY.plans.map(p=>p.startsWith("SEARCH")?"INDEX SEARCH":"TABLE SCAN").join(" → ")} &nbsp; · &nbsp; No artificial delays</div>
  </section>`
}
function mapGraph(){
  const compact=window.innerWidth<655;
  const coords=compact?[[103,8],[103,111],[12,214],[12,317],[194,214]]:[[18,78],[219,78],[420,22],[621,22],[420,134]];
  const path=compact?["M178 84V111","M178 187V200H87V214","M87 290V317","M178 187V200H269V214"]:["M168 116H219","M369 116C395 116 394 60 420 60","M570 60H621","M369 116C395 116 394 172 420 172"];
  const edges=path.map((d,i)=>`<path d="${d}" fill="none" stroke="${result.prediction===i+1?"#ff9466":"#516378"}" stroke-width="1.8" marker-end="url(#arr)"/>`).join("");
  return `<svg viewBox="${compact?"0 0 356 406":"0 0 790 232"}" role="group" aria-label="Checkout call tree">
  <defs><marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3 0 6z" fill="#8093a9"/></marker></defs>
  ${edges}${coords.map(([x,y],i)=>{
    const hot=result.prediction===i,focus=selected===i,c=hot?"#ff9466":"#5be3bc";
    return `<g class="node" tabindex="0" role="button" aria-label="Inspect ${D.names[i]}" onclick="choose(${i})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(${i})}" transform="translate(${x} ${y})">
    <rect width="150" height="76" rx="10" fill="${hot?"#261d1c":"#151e29"}" stroke="${focus?c:hot?"#a85a39":"#344154"}" stroke-width="${focus?2:1.3}"/>
    <g transform="translate(13 14)" color="${c}">${icon(svcIcons[i],19)}</g>
    <text x="40" y="29" fill="#e8ecf3" font-size="15" font-weight="550">${D.names[i]}</text>
    <text x="14" y="57" fill="${hot?c:"#a6b6c9"}" font-size="15" font-family="Consolas,monospace">${ms(result.stats[i].now)}</text>
    <circle cx="133" cy="52" r="4" fill="${c}"/></g>`
  }).join("")}</svg>`
}
function drawChart(){
  const el=$("chart"),width=el.clientWidth,height=el.clientHeight;
  const a=col(exp.baseline),b=col(exp.incident),all=a.concat(b),fixed=result.stats[selected].fixed;
  const left=35,top=17,bottom=height-24,right=width-7;
  const max=Math.max(...all),step=max<=6?.5:max<=12?1:5;
  const ceiling=Math.ceil(max/(4*step))*4*step;
  const x=i=>left+i*(right-left)/(all.length-1),y=v=>bottom-v/ceiling*(bottom-top);
  const start=x(a.length-.5);
  function series(values,offset,c,id,dashed=false){
    const d=values.map((v,i)=>`${i?"L":"M"}${x(offset+i)} ${y(v)}`).join(" ");
    return `<defs><linearGradient id="${id}" x2="0%" y2="100%"><stop stop-color="${c}" stop-opacity=".31"/><stop offset="100%" stop-color="${c}" stop-opacity=".01"/></linearGradient></defs>
      ${dashed?"":`<path d="${d} V${bottom} H${x(offset)} Z" fill="url(#${id})"/>`}
      <path d="${d}" stroke="${c}" stroke-width="2" ${dashed?'stroke-dasharray="5 4"':""} stroke-linejoin="round" fill="none"/>`
  }
  const grids=Array.from({length:5},(_,i)=>{
    const v=ceiling*i/4;
    return `<path d="M${left} ${y(v)}H${right}" stroke="#2a3442" stroke-dasharray="3 4"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end">${v>=1000?(v/1000).toFixed(0)+"k":v}</text>`
  }).join("");
  const ticks=Array.from({length:width>520?9:5},(_,i)=>Math.round(i*(all.length-1)/(width>520?8:4)));
  el.innerHTML=`<svg role="img" aria-label="Total milliseconds for each request, baseline then incident" fill="#8796ab" font-family="Consolas,monospace" font-size="11">
    ${grids}${ticks.map(i=>`<text text-anchor="middle" x="${x(i)}" y="${height-3}">${i+1}</text>`).join("")}
    <path d="M${start} 15V${bottom}" stroke="#ff9466" opacity=".6" stroke-dasharray="4 4"/>
    <text x="${Math.min(start+6,right-58)}" y="10" fill="#ffad87">Incident</text>
    ${series(a,0,"#5be3bc","normal") + series([a.at(-1),...b],a.length-1,"#ff9466","incident")}
    ${preview?series(fixed,a.length,"#91adff","preview",true):""}
    <line id="cross" y1="10" y2="${bottom}" stroke="#c2ccdb" visibility="hidden" stroke-dasharray="2 3"/>
  </svg><div id="tip"></div>`;
  const getIndex=e=>Math.min(all.length-1,Math.max(0,Math.round((e.clientX-el.getBoundingClientRect().left-left)/(right-left)*(all.length-1))));
  el.onpointermove=e=>{
    const i=getIndex(e),tip=$("tip"),cross=$("cross");
    tip.style.display="block";tip.innerHTML=`Request ${i+1}<br>${ms(all[i])}${preview&&i>=a.length?"<br>Fix "+ms(fixed[i-a.length]):""}`;
    tip.style.left=Math.max(0,Math.min(width-tip.offsetWidth,x(i)+10))+"px";
    cross.setAttribute("x1",x(i));cross.setAttribute("x2",x(i));cross.setAttribute("visibility","visible");
  };
  el.onpointerleave=()=>{$("tip").style.display="none";$("cross").setAttribute("visibility","hidden")};
  el.onclick=e=>{const i=getIndex(e);traceWindow=i<a.length?"baseline":"incident";index=i<a.length?i:i-a.length;go(1)};
}

function explorer(){
  const rows=exp[traceWindow],row=rows[index],own=selfTimes(row),max=Math.max(...col(rows)),offset=traceWindow==="baseline"?0:exp.baseline.length;
  return header("Trace explorer",`<button onclick="downloadRun()">${icon("down")}Trace JSON</button><button onclick="go(0)">Investigation ${icon("arrow")}</button>`)+`
  <div class="explorer">
    <section class="panel pad">
      <div class="row segment">${["baseline","incident"].map(k=>`<button class="${traceWindow===k?"active":""}" onclick="traceWindow='${k}';index=best(col(exp[traceWindow]));render()">${k==="baseline"?"Baseline":"Incident"}</button>`).join("")}</div>
      <div class="requestlist" id="requests">${rows.map((r,i)=>`<button class="${index===i?"active":""}" onclick="index=${i};render()">#${offset+i+1}<span class="bar"><div style="width:${pct(r[0]/max)};background:var(--${offset?"orange":"mint"})"></div></span>${ms(r[0])}</button>`).join("")}</div>
    </section>
    <div class="stack">
    <section class="panel pad">
      <div class="row between"><h2>${icon("layers")}Request #${offset+index+1}</h2><span class="pill mint">${ms(row[0])}</span></div>
      <div class="waterfall">
      ${D.names.map((n,i)=>{
        const start=[0,own[0],own[0]+own[1],own[0]+own[1]+own[2],own[0]+own[1]+row[2]][i];
        return `<div class="wrow"><span style="padding-left:${[0,1,2,3,2][i]*6}px">${n}</span><div class="wbar"><div style="left:${pct(start/row[0])};width:${pct(row[i]/row[0])};${i===result.prediction?"background:var(--orange)":""}"></div></div><span class="mono">${ms(row[i])}</span></div>`
      }).join("")}
      </div>
      <p class="note">Reconstructed waterfall. We place each service’s own work before its child calls. Durations are recorded, start offsets are inferred.</p>
    </section>
    <section class="panel pad">
      <h2>${icon("adjust")}Span breakdown</h2>
      <div class="tablewrap"><table><thead><tr><th>Service</th><th>Inclusive</th><th>Self</th><th>Self share</th></tr></thead><tbody>
      ${D.names.map((n,i)=>`<tr><td>${n}</td><td>${ms(row[i])}</td><td class="mint">${ms(own[i])}</td><td>${pct(own[i]/row[0])}</td></tr>`).join("")}
      </tbody></table></div>
    </section>
    </div>
  </div>`;
}
function report(){
  const m=D.report[split], f=m.forest,misses=D.examples.filter(w=>w.split===split&&w.label!==w.prediction);
  const options=`<div class="row segment">${["test","stress"].map(k=>`<button class="${split===k?"active":""}" onclick="split='${k}';render()">${labels[k]}</button>`).join("")}</div>`;
  const methods=[["inclusive","Largest inclusive shift"],["exclusive","Largest self-time shift"],["original","Forest v1 · standard training"],["forest","Forest v2 · mixed training"]];
  return header("Model report",options,`<span>${D.trainCount} training windows for v2</span><span>${m.count} held-out windows in this split</span>`)+`
  <div class="grid">
    <div class="stack">
      <section class="panel pad"><h2>${icon("report")}Benchmark</h2>
        <div class="tablewrap"><table><thead><tr><th>Method</th><th>Accuracy</th><th>Macro-F1</th></tr></thead><tbody>
          ${methods.map(([k,name])=>`<tr class="${k==="forest"?"mint":""}"><td>${name}</td><td>${pct(m[k].accuracy)}</td><td>${m[k].macroF1.toFixed(3)}</td></tr>`).join("")}
        </tbody></table></div>
        <p class="note">Both rules predict healthy when the largest mean increase is ≤ 0.25 ms. Macro-F1 weights all six classes equally.</p>
      </section>
      <section class="panel pad"><h2>${icon("target")}Confusion matrix</h2>
        <p class="note">Rows show injected labels. Columns show the model’s predictions.</p>
        <div class="tablewrap"><table class="cm"><thead><tr><th>Actual ↓</th>${D.labels.map(n=>`<th>${n}</th>`).join("")}</tr></thead>
          <tbody>${f.matrix.map((row,i)=>`<tr><th>${D.labels[i]}</th>${row.map((v,j)=>`<td style="background:rgba(${i===j?"91,227,188":"255,148,102"},${v?.12+.38*v/sum(row):.025});color:${v?"white":"#66758a"}">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      </section>
    </div>
    <div class="stack">
      <section class="panel pad"><div class="eyebrow">${labels[split]} · v2 macro-F1</div>
      <div class="big mint">${f.macroF1.toFixed(3)}</div>
      <p class="reason" style="margin-top:12px">${split==="stress"?"Faults target 13–32% of requests at 0.55–2.0 ms. Short bursts can hide in timing noise.":"Faults target 38–99% of requests at 0.8–4.5 ms. Frequent delays are easier to distinguish from noise."}</p>
      <p>These are controlled local experiments with five synchronous services and one fault at most. Performance on production traffic is unknown.</p></section>
      <section class="panel pad"><div class="row between"><h2>Inspect errors</h2><span class="pill orange">${misses.length} misses</span></div>
        <p class="note">Injected → predicted. Select any miss to reopen it.</p>
        <div class="requestlist" style="max-height:320px">${misses.map(w=>`<button onclick="openExample(${D.examples.indexOf(w)})"><span>#${w.seed}</span>${D.labels[w.label]} → ${D.labels[w.prediction]}</button>`).join("")||"No misses in this split."}</div>
      </section>
      <button onclick="save('metrics.json',JSON.stringify(D.report,null,2))">${icon("down")}Download metrics</button>
    </div>
  </div>`;
}
function dialog(title,body){
  $("modal").innerHTML=`<div class="row between"><h3>${title}</h3><button class="close" aria-label="Close" onclick="$('modal').close()">${icon("x")}</button></div>${body}`;
  $("modal").showModal();
}
function browse(){
  dialog("Browse recorded runs",`<div class="row actions" style="margin:18px 0">
    <select aria-label="Test condition" id="filter" onchange="listRuns()"><option value="test">Standard</option><option value="stress">Intermittent</option></select>
    <select aria-label="Injected class" id="classFilter" onchange="listRuns()"><option value="-1">All classes</option>${D.labels.map((n,i)=>`<option value="${i}">${n}</option>`).join("")}</select>
    </div><div class="requestlist" id="runList" style="max-height:50vh"></div>`);
  listRuns();
}
function listRuns(){
  const f=+$("classFilter").value;
  $("runList").innerHTML=D.examples.map((w,i)=>w.split===$("filter").value&&(f===-1||w.label===f)?`<button onclick="openExample(${i})"><span>#${w.seed}</span><span>${f===-1?"Blind replay":D.labels[w.label]}</span><span>${ms(q(col(w.incident)))}</span>${icon("arrow",15)}</button>`:"").join("");
}
function openExample(i){$("modal").close();loadRun(D.examples[i]);window.scrollTo(0,0)}
function reveal(){
  const i=result.prediction;
  dialog("Diagnosis details",`<p>${exp.split==="import"?"No ground truth supplied for imported traces.":`Injected class &nbsp; <strong class="mint">${D.labels[exp.label]}</strong><br>Predicted class &nbsp; <strong class="${exp.label===i?"mint":"orange"}">${D.labels[i]}</strong>${exp===STUDY?"<br>The index was removed from the catalog database.":exp.label<5?`<br>Target delay ${ms(exp.delay)} on ${pct(exp.rate)} of requests, with jitter.`:""}`}</p>
    ${D.labels.map((n,j)=>`<div class="row" style="margin:13px 0"><span style="width:90px">${n}</span><span class="bar"><div style="width:${pct(result.counts[j]/D.forest.length)}"></div></span><span class="mono">${result.counts[j]}</span></div>`).join("")}
    <p>Votes measure agreement among trees. They are not calibrated probabilities. A healthy prediction can miss intermittent faults.</p>
    <button class="wide" onclick="downloadRun()">${icon("down")}Download trace JSON</button>`);
}
function experiment(){
  dialog("New experiment",`<p>${LIVE?"Run 72 local checkout requests with measured Python and SQLite timings.":"Offline mode resamples recorded baseline requests and adds synthetic delay. Run python app.py for fresh local timings."}</p>
  <form id="runForm">
    <label class="field">Inject a delay into<select id="fault" onchange="$('controls').hidden=this.value==='5'">${D.labels.map((n,i)=>`<option value="${i}" ${i===4?"selected":""}>${i===5?"Control · no delay":n}</option>`).join("")}</select></label>
    <div id="controls">
    <label class="field">Delay per affected call <span class="mint mono" style="float:right" id="delayText">3.0 ms</span><input type="range" min=".1" max="10" step=".1" value="3" id="delay" oninput="$('delayText').textContent=(+this.value).toFixed(1)+' ms'"></label>
    <label class="field">Affected requests <span class="mint mono" style="float:right" id="rateText">80%</span><input type="range" min="5" max="100" step="5" value="80" id="rate" oninput="$('rateText').textContent=this.value+'%'"></label>
    </div>
    <button class="wide primary" id="run">${icon("play")}${LIVE?"Run experiment":"Run simulation"}</button>
    <p id="error" class="orange" role="alert"></p>
  </form>`);
  $("runForm").onsubmit=async e=>{
    e.preventDefault();
    const args={label:+$("fault").value,delay:+$("delay").value,rate:+$("rate").value/100};
    const button=$("run");button.disabled=true;button.textContent="Running…";
    try{
      let w;
      if(LIVE){
        const res=await fetch("/api/run",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(args)});
        if(!res.ok) throw Error("The local experiment failed. Retry in a moment.");
        w=await res.json();
      }else{
        w=simulate(D.examples[Math.floor(Math.random()*D.examples.length)],args.label,args.delay,args.rate);
      }
      if(!button.isConnected||!$("modal").open)return;
      $("modal").close();loadRun(w);
    }catch(err){if(button.isConnected){$("error").textContent=err.message;button.disabled=false;button.textContent="Retry"}}
  };
}
function downloadRun(){
  save("checkout-trace.json",JSON.stringify({baseline:exp.baseline,incident:exp.incident},null,2));
}
function exportReport(){
  const r=result;
  const lines=["# TracePilot | Checkout investigation","",
    "Source — "+labels[exp.split]+(exp.seed?" #"+exp.seed:""),
    "","Predicted class — "+D.labels[r.prediction]+" ("+r.counts[r.prediction]+"/"+D.forest.length+" tree votes)",
    "Known label — "+(D.labels[exp.label]||"Unknown"),
    "","Baseline p95 — "+ms(r.pre),"","Incident p95 — "+ms(r.post),"",
    "| Service | Mean self before | Mean self after | Estimated p95 saving |",
    "| --- | ---: | ---: | ---: |",
    ...r.stats.map((s,i)=>`| ${D.names[i]} | ${ms(s.base)} | ${ms(s.now)} | ${ms(Math.max(0,s.impact))} |`),
    "","Each row independently caps one service at its baseline p90 self time. Savings are hypothetical and cannot be summed.",
    "","The classifier was trained on controlled, single-fault checkout runs. Votes express tree agreement. Verify the suspected service before taking action."];
  if(exp===STUDY)lines.push("","Measured p95 after restoring the SQLite index — "+ms(q(col(STUDY.recovery))));
  save("investigation.md",lines.join("\n"),"text/markdown");
}
$("import").innerHTML=icon("upload",15)+"Import";
$("import").onclick=()=>dialog("Import trace windows",`<p>Choose a JSON file with baseline and incident arrays of 16–500 rows each. Each row contains inclusive milliseconds for Edge API, Checkout, Inventory, Catalog DB and Payments, in that order.</p>
  <p>Use the same call tree with sequential child spans. Processing stays in this browser.</p>
  <button class="wide primary" onclick="$('file').click()">Choose JSON file</button>
  <button class="link" style="margin-top:18px" onclick="downloadRun()">${icon("down")}Download current run as a template</button><p id="fileError" role="alert" class="orange"></p>`);
$("file").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value="";
  try{
    if(file.size>1e6)throw Error("File exceeds 1 MB.");
    const w=validate(JSON.parse(await file.text()));
    $("modal").close();loadRun(w);toast("Trace windows imported");
  }catch(err){const msg=err instanceof SyntaxError?"Invalid JSON. Check the template.":err.message;if($("fileError"))$("fileError").textContent=msg;else toast(msg)}
};
window.addEventListener("resize",()=>{if(tab===0){drawChart();document.querySelector(".maparea").innerHTML=mapGraph()}});
loadRun(exp);
