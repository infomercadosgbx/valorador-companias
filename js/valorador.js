/* Valorador de compañías: interfaz, datos y gráficos. Antes iba dentro de valorador.html; se carga desde allí. */
/* ================= ESTADO: datos automáticos (data/) + criterio propio (analysis/) + consenso manual (manual/) ================= */
const PULSE0=()=>["Reddit","X","Threads","YouTube"].map(p=>({p,s:null,note:""}));
function deepMerge(t,x){Object.keys(x).forEach(k=>{if(x[k]&&typeof x[k]==="object"&&!Array.isArray(x[k])){if(!t[k]||typeof t[k]!=="object")t[k]={};deepMerge(t[k],x[k]);}else t[k]=x[k];});return t;}
const clone=o=>JSON.parse(JSON.stringify(o));
function fillMissing(t,src){Object.keys(src).forEach(k=>{ if(t[k]===undefined) t[k]=clone(src[k]); else if(src[k]&&typeof src[k]==="object"&&!Array.isArray(src[k])&&t[k]&&typeof t[k]==="object") fillMissing(t[k],src[k]); });}
const TPL={
  keyFacts:{k:"",v:""}, catalysts:{d:"",t:""}, segments:{n:"Nuevo segmento",v:0}, customerTypes:{n:"Nuevo cliente",d:""}, ckpis:{k:"Indicador",v:"",d:""}, cnamed:{n:"Cliente",t:"",sector:"",cifra:"",d:"",mas:"",u:"",f:""},
  quality:{n:"Nuevo criterio",s:3,note:""}, sources:{n:"Nueva fuente",s:2,note:""}, comps:{n:"Nuevo competidor",threat:3,note:""},
  drivers:{n:"Nuevo motor",impact:3,h:"",st:"",k:"",peso:"",d:"",ev:"",r:"",u:""}, people:{n:"Nombre",role:"Cargo",since:"",note:""}, scores:{n:"Nuevo criterio",s:3,note:""},
  items:{n:"Nueva partida",v:0}, docs:{cat:"Formularios SEC",t:"Nuevo documento",d:"",u:"https://"}, videos:{t:"Nuevo vídeo",u:"https://www.youtube.com/watch?v="}, news:{t:"Nueva fuente",src:"",u:"https://"}, risks:{n:"Nuevo riesgo",cat:"Operativo",p:3,i:3,note:""}
};
const ANALYSIS_KEYS=["veredictos","peers","meta","overview","business","moat","growth","mgmt","risks","v","verdict","notes","sources","social","fin_manual","avisos_aprobados","ajustes_posteriores","cambios_auto"];
const DATA_V=["price","lo52","hi52","cMean","cLow","cHigh","invGain"];
const MODEL_SEC=[["shares","Acciones"],["cash","Caja"],["debt","Deuda"],["inv","Participaciones"],["pref","Preferentes"]];
const M6=1e6;
let TEMPLATE={}, store={companies:{},current:null}, cur=null, EDIT=false, TAB="overview";
let COS_ALL=[], ARCHIVADAS=[];   /* companies.json completo y las compañías archivadas (no se cargan ni se revisan) */
const lsGet=k=>{try{return localStorage.getItem(k);}catch(e){return null;}};
const lsSet=(k,v)=>{try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,v); return true;}catch(e){return false;}};
const DRAFT=t=>"valorador.borrador."+t;
async function getJSON(u){const r=await fetch(u,{cache:"no-cache"}); if(!r.ok) throw new Error(u+": HTTP "+r.status); return r.json();}

/* fechas y origen de cada cifra */
const MESES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
function fecha(iso){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||""); return m?`${+m[3]}-${MESES[+m[2]-1]}-${m[1].slice(2)}`:(iso||"");}
function mesCorto(iso){const m=/^(\d{4})-(\d{2})/.exec(iso||""); return m?`${MESES[+m[2]-1]}-${m[1].slice(2)}`:"";}
/* trimestres con año fiscal distinto del natural (Marvell: FY27 = feb-26 a ene-27). Se detecta comparando la etiqueta
   del último trimestre con el trimestre natural en que cae su punto medio (Broadcom: 1T26 = nov–ene, también fiscal). */
function fyDesfase(d){ d=d||(cur&&cur._data); if(!d) return false; if("_fy" in d) return d._fy;
  const Q=d.resultados&&d.resultados.ingresos&&d.resultados.ingresos.trimestral, p=Q&&Q.at(-1), m=p&&/^(\d)T(\d{2})$/.exec(p.periodo||"");
  if(!m||!p.periodo_fin) return (d._fy=false);
  const f=Date.parse(p.periodo_fin+"T00:00:00Z"), i=p.periodo_inicio?Date.parse(p.periodo_inicio+"T00:00:00Z"):f-90*864e5, e=new Date((f+i)/2);
  return (d._fy=!(Math.floor(e.getUTCMonth()/3)+1===+m[1]&&e.getUTCFullYear()%100===+m[2])); }
/* «3T27» → «3T FY27» si el año fiscal está desplazado; si no, igual */
function qtxt(lab,d){ const m=/^(\d)T(\d{2})$/.exec(lab||""); return m&&fyDesfase(d)?`${m[1]}T FY${m[2]}`:(lab||""); }
/* meses naturales que cubre un trimestre: «ago–oct 2026» o «nov 2025–ene 2026» */
function qmeses(p){ if(!p||!p.periodo_fin) return ""; const D=s=>new Date(Date.parse(s+"T00:00:00Z"));
  const e=new Date(D(p.periodo_fin)-7*864e5), s=p.periodo_inicio?new Date(+D(p.periodo_inicio)+15*864e5):new Date(Date.UTC(e.getUTCFullYear(),e.getUTCMonth()-2,1));
  const ms=MESES[s.getUTCMonth()], me=MESES[e.getUTCMonth()], ys=s.getUTCFullYear(), ye=e.getUTCFullYear();
  return ys===ye?`${ms}–${me} ${ye}`:`${ms} ${ys}–${me} ${ye}`; }
function srcTag(p,o={}){
  if(!p) return `<span class="src off">sin dato oficial</span>`;
  if(p.asumido) return `<span class="src warn" title="La SEC no tiene ninguna etiqueta de deuda vigente para esta compañía">asumido 0 · sin deuda etiquetada</span>`;
  if(p.manual) return `<span class="src man" title="${esc(p.fuente||"Introducido a mano")}">manual${p.fecha?" · "+esc(p.fecha):""}</span>`;
  const sec=/^SEC/.test(p.fuente||"");
  const label=sec?`SEC ${p.formulario||""}${p.derivado?" (calc.)":""} · ${fecha(p.fecha_presentacion)}`:`${(p.fuente||"").split(" (")[0]} · ${fecha(p.fecha||p.fecha_presentacion)}`;
  const title=[p.etiqueta,p.periodo_inicio?`Periodo ${p.periodo_inicio} → ${p.periodo_fin}`:p.periodo_fin?`A ${p.periodo_fin}`:"",p.derivado?`Cálculo: ${p.derivado}`:"",sec?"Abre el filing en EDGAR":""].filter(Boolean).join("\n");
  return okUrl(p.url)?`<a class="src" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" title="${esc(title)}">${esc(label)}</a>`:`<span class="src" title="${esc(title)}">${esc(label)}</span>`;
}

/* --- de data/<T>.json a las series que usan las pestañas (millones) --- */
function buildFin(c){
  const d=c._data||{}, R=d.resultados||{};
  const A=k=>(R[k]&&R[k].anual)||[];
  const years=A("ingresos").map(p=>p.periodo).slice(-6);
  const pick=(k,y)=>A(k).find(p=>p.periodo===y)||null;
  const ttm=R.ingresos&&R.ingresos.ttm, lastA=A("ingresos").at(-1);
  const addTTM=!!(ttm&&lastA&&ttm.periodo_fin>lastA.periodo_fin);
  const labels=[...years]; if(addTTM) labels.push("UDM "+mesCorto(ttm.periodo_fin));
  const ser=k=>{const v=years.map(y=>pick(k,y)); if(addTTM){const t=R[k]&&R[k].ttm; v.push(t&&t.periodo_fin===ttm.periodo_fin?t:null);} return v;};
  const val=a=>a.map(p=>p&&fin(p.valor)?p.valor/M6:null);
  const pts={rev:ser("ingresos"),profit:ser("beneficio_operativo"),ni:ser("beneficio_neto"),ocf:ser("caja_operativa"),capex:ser("capex")};
  const rev=val(pts.rev), ocf=val(pts.ocf), capex=val(pts.capex);
  /* capex que la empresa deja de etiquetar por inmaterial (AppLovin): se asume 0 y se marca */
  const capexAssumed=[]; { const known=capex.map((c,i)=>fin(c)&&fin(ocf[i])&&ocf[i]>0?c/ocf[i]:null).filter(fin);
    const tiny=known.length&&Math.max(...known.slice(-3))<0.02;
    capex.forEach((c,i)=>{ if(!fin(c)&&fin(ocf[i])&&tiny&&known.length){ capex[i]=0; capexAssumed.push(i); } }); }
  const fcf=ocf.map((o,i)=>fin(o)&&fin(capex[i])?o-capex[i]:null);
  const B=d.balance||{}, H=k=>(B[k]&&B[k].historico)||[];
  const dates=[...new Set([...H("caja"),...H("deuda")].map(p=>p.periodo_fin))].sort();
  const at=(k,dt)=>{const p=H(k).find(x=>x.periodo_fin===dt); return p?p.valor/M6:(k==="deuda"&&B.deuda&&B.deuda.asumido?0:null);};
  const bal={labels:dates.map(mesCorto),cash:dates.map(dt=>at("caja",dt)),debt:dates.map(dt=>at("deuda",dt))};
  if(!dates.length&&B.deuda&&B.deuda.asumido&&B.caja&&B.caja.ultimo){bal.labels=[mesCorto(B.caja.ultimo.periodo_fin)];bal.cash=[B.caja.ultimo.valor/M6];bal.debt=[0];}
  const Q=((R.ingresos&&R.ingresos.trimestral)||[]), qL=Q.slice(-12);
  const prevLab=l=>{const m=/^(\d)T(\d{2})$/.exec(l); return m?`${m[1]}T${String(+m[2]-1).padStart(2,"0")}`:"";};
  const yoy=qL.map(p=>{const pv=Q.find(x=>x.periodo===prevLab(p.periodo)); return pv&&pv.valor>0?(p.valor/pv.valor-1)*100:null;});
  const fm=(c.fin_manual&&c.fin_manual.q)||{labels:[],series:[]};
  const manualSeries=(fm.series||[]).map(s=>({n:s.n+" (manual)",values:qL.map(p=>{const i=(fm.labels||[]).indexOf(p.periodo); return i>=0&&fin(s.values[i])?s.values[i]:null;})})).filter(s=>s.values.some(fin));
  const sh=A("acciones_diluidas_media").slice(-6);
  /* series adicionales y ratios por columna (ejercicios + UDM) */
  Object.assign(pts,{gross:ser("beneficio_bruto"),cor:ser("coste_ventas"),da:ser("amortizacion"),sbc:ser("remuneracion_acciones"),int:ser("gastos_intereses"),
    nonop:ser("otros_no_operativos"),gains:ser("ganancias_inversiones"),tax:ser("impuestos"),pbt:ser("beneficio_antes_impuestos")});
  const op=val(pts.profit), ni=val(pts.ni), da=val(pts.da), cor=val(pts.cor), gp=val(pts.gross);
  const gross=rev.map((r,i)=>fin(gp[i])?gp[i]:fin(r)&&fin(cor[i])?r-cor[i]:null);
  const ebitda=op.map((o,i)=>fin(o)&&fin(da[i])?o+da[i]:null);
  const bs=k=>{const an=(B[k]&&B[k].anual)||[]; const v=years.map(y=>{const q=an.find(x=>x.periodo===y); return q&&fin(q.valor)?q.valor/M6:null;});
    if(addTTM){const u=B[k]&&B[k].ultimo; v.push(u&&fin(u.valor)?u.valor/M6:null);} return v;};
  const bsPts=k=>{const an=(B[k]&&B[k].anual)||[]; const v=years.map(y=>an.find(x=>x.periodo===y)||null); if(addTTM) v.push((B[k]&&B[k].ultimo)||null); return v;};
  const debtA=bs("deuda"), cashA=bs("caja"), eqA=bs("patrimonio_neto"), asA=bs("activo_total"), caA=bs("activo_corriente"), clA=bs("pasivo_corriente"), invA=bs("existencias");
  const hasInv=!!(B.existencias&&B.existencias.ultimo);
  const dilA=years.map(y=>{const q=A("acciones_diluidas_media").find(x=>x.periodo===y); return q?q.valor/M6:null;});
  if(addTTM){const qd=((R.acciones_diluidas_media&&R.acciones_diluidas_media.trimestral)||[]).at(-1); dilA.push(qd?qd.valor/M6:null);}
  const epsA=years.map(y=>{const q=A("bpa_diluido").find(x=>x.periodo===y); return q?q.valor:null;});
  /* años sin acciones diluidas totales (Alphabet antes de 2022 las daba por clase): beneficio neto / BPA diluido */
  const sharesFromEps=[]; dilA.forEach((v,i)=>{ if(!fin(v)&&i<years.length&&fin(ni[i])&&fin(epsA[i])&&epsA[i]>0){ dilA[i]=ni[i]/epsA[i]; sharesFromEps.push(years[i]); } });
  /* splits: un salto brusco en las acciones diluidas entre dos ejercicios indica un split no reexpresado
     en los informes antiguos (Broadcom 10×1 en 2024); se ajustan acciones y BPA de los años anteriores */
  const splits=[]; for(let i=1;i<dilA.length;i++){ const r=fin(dilA[i])&&fin(dilA[i-1])?dilA[i]/dilA[i-1]:null;
    if(r&&r>1.8){ const fct=[2,3,4,5,8,10,15,20,25,30,40,50].reduce((a,b)=>Math.abs(b-r)<Math.abs(a-r)?b:a); splits.push({anio:years[i],factor:fct});
      for(let j=0;j<i;j++){ if(fin(dilA[j])) dilA[j]*=fct; if(fin(epsA[j])) epsA[j]/=fct; } } }
  if(addTTM) epsA.push(fin(ni.at(-1))&&fin(dilA.at(-1))?ni.at(-1)/dilA.at(-1):null);
  const dv=(a,b)=>fin(a)&&fin(b)&&b!==0?a/b:null, av=(a,i)=>fin(a[i])?(i>0&&fin(a[i-1])?(a[i]+a[i-1])/2:a[i]):null;
  const tax=(fin(c.v&&c.v.tax)?c.v.tax:21)/100, ic=debtA.map((d,i)=>fin(d)&&fin(eqA[i])?d+eqA[i]-(fin(cashA[i])?cashA[i]:0):null);
  const ratios={
    roe:ni.map((x,i)=>dv(x,av(eqA,i))), roa:ni.map((x,i)=>dv(x,av(asA,i))),
    roic:op.map((x,i)=>dv(fin(x)?x*(1-tax):null,av(ic,i))), roce:op.map((x,i)=>dv(x,fin(asA[i])&&fin(clA[i])?asA[i]-clA[i]:null)), croic:fcf.map((x,i)=>dv(x,av(ic,i))),
    debtCap:debtA.map((d,i)=>dv(d,fin(d)&&fin(eqA[i])?d+eqA[i]:null)), ndEbitda:debtA.map((d,i)=>dv(fin(d)&&fin(cashA[i])?d-cashA[i]:null,ebitda[i])),
    cover:op.map((x,i)=>dv(x,val(pts.int)[i])), current:caA.map((x,i)=>dv(x,clA[i])), quick:caA.map((x,i)=>dv(fin(x)?x-(hasInv?(invA[i]||0):0):null,clA[i])),
    eps:epsA, bvps:eqA.map((e,i)=>dv(e,dilA[i])), taxUsed:tax,
    taxEff:val(pts.tax).map((t,i)=>{const b=val(pts.pbt)[i]; return fin(t)&&fin(b)&&b>0?t/b:null;}),
    ocfNi:ocf.map((o,i)=>fin(ni[i])&&ni[i]>0?dv(o,ni[i]):null), niOp:ni.map((x,i)=>fin(op[i])&&op[i]>0?dv(x,op[i]):null)};
  return {years:labels,rev,profit:op,ni,fcf,capex,ocf,gross,ebitda,da,sbc:val(pts.sbc),buyb:val(ser("recompras")),rd:val(ser("investigacion_desarrollo")),rdTag:((R.investigacion_desarrollo&&R.investigacion_desarrollo.etiquetas_usadas)||[]).join(" ")+" "+(((R.investigacion_desarrollo&&R.investigacion_desarrollo.ttm)||{}).etiqueta||""),divs:val(ser("dividendos")),int:val(pts.int),nonop:val(pts.nonop),gains:val(pts.gains),taxv:val(pts.tax),pbt:val(pts.pbt),sharesFromEps,debtA,cashA,eqA,asA,caA,clA,invA,dilA,ic,hasInv,ratios,
    bsPts:{debt:bsPts("deuda"),cash:bsPts("caja"),eq:bsPts("patrimonio_neto"),assets:bsPts("activo_total"),ca:bsPts("activo_corriente"),cl:bsPts("pasivo_corriente")},
    maturities:(d.vencimientos_deuda)||null,debtAssumed:!!(B.deuda&&B.deuda.asumido),addTTM,splits,capexAssumed,
    profitLabel:"Beneficio operativo",pts,
    bal,qrev:{labels:qL.map(p=>qtxt(p.periodo,d)),values:qL.map(p=>p.valor/M6),pts:qL},
    q:{labels:qL.map(p=>qtxt(p.periodo,d)),series:[{n:"Ingresos totales",values:yoy},...manualSeries]},
    shares:{labels:years.slice(-6),values:dilA.slice(0,years.length).slice(-6)},
    note:"Cifras de SEC EDGAR (XBRL), en millones. FCF = caja operativa − capex. UDM = últimos doce meses (suma de 4 trimestres). Se muestra el beneficio operativo porque la SEC no publica EBITDA."};
}
function secFigures(d){
  const B=(d&&d.balance)||{}, R=(d&&d.resultados)||{};
  const sh=d&&d.acciones_en_circulacion;
  const one=p=>p?{m:fin(p.valor)?p.valor/M6:null,p}:{m:null,p:null};
  return {shares:one(sh),cash:one(B.caja&&B.caja.ultimo),debt:one(B.deuda&&B.deuda.ultimo),
    inv:one(B.participaciones&&B.participaciones.ultimo),pref:one(B.preferentes&&B.preferentes.ultimo),
    invUp:one(B.participaciones_subidas&&B.participaciones_subidas.ultimo),invDown:one(B.participaciones_bajadas&&B.participaciones_bajadas.ultimo),
    revQ:one((R.ingresos&&R.ingresos.trimestral||[]).at(-1)),revTTM:one(R.ingresos&&R.ingresos.ttm),niTTM:one(R.beneficio_neto&&R.beneficio_neto.ttm),
    ocfTTM:one(R.caja_operativa&&R.caja_operativa.ttm),capexTTM:one(R.capex&&R.capex.ttm)};
}
function applyData(c){
  const d=c._data, man=c._manual||{}, P=d&&d.precio;
  c.v=c.v||{}; Object.keys(c._auto||{}).forEach(k=>delete c.v[k]); c._auto={};
  c.v.price=c._live?c._live.precio:(P&&fin(P.valor)?P.valor:NaN);
  c.v.lo52=P&&fin(P.minimo_52s)?P.minimo_52s:null; c.v.hi52=P&&fin(P.maximo_52s)?P.maximo_52s:null;
  { const H=d&&d.historico_precio&&d.historico_precio.serie; if(H&&H.length>200){ const t=Date.parse(H.at(-1)[0])-365.25*864e5, y=H.filter(p=>Date.parse(p[0])>=t).map(p=>p[1]); c.v.lo52=Math.min(...y); c.v.hi52=Math.max(...y); } }
  const n=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
  c.v.cMean=n(man.precio_objetivo_medio); c.v.cLow=n(man.precio_objetivo_bajo); c.v.cHigh=n(man.precio_objetivo_alto);
  /* precios objetivo: manuales (no hay API gratuita); los actualiza la revisión tras resultados */
  { const mIso=parseEsDate(man.fecha), last=d&&d.ultimo_8k_resultados&&d.ultimo_8k_resultados.fecha_presentacion;
    const age=mIso?Math.round((Date.now()-Date.parse(mIso+"T12:00:00Z"))/864e5):NaN, antes=!!(mIso&&last&&last>mIso);
    c._obj={fecha:man.fecha,fuente:man.fuente,dias:age,antes,analistas:man.num_analistas,viejo:(fin(c.v.cMean)||fin(c.v.cLow))&&(!mIso||age>30||antes)}; }
  c.sec=secFigures(d);
  MODEL_SEC.forEach(([k])=>{ if(!fin(c.v[k])&&fin(c.sec[k].m)){ c.v[k]=+c.sec[k].m.toFixed(k==="shares"?1:0); c._auto[k]=true; } });
  /* revalorización acumulada de las participaciones (subidas − deterioros): base del impuesto latente */
  c.v.invGain=fin(c.sec.invUp.m)?c.sec.invUp.m-(fin(c.sec.invDown.m)?c.sec.invDown.m:0):null;
  /* ajustes por hechos posteriores al último informe (compras, emisiones, amortizaciones…): se suman al dato de la SEC
     mientras siga siendo el mismo informe; con el siguiente 10-Q/10-K caducan solos porque la SEC ya los recoge */
  c._adj={}; c._adjOld=[]; const accn=d&&d.ultimo_informe&&d.ultimo_informe.accn;
  (c.ajustes_posteriores||[]).forEach(a=>{ if(!a||!MODEL_SEC.some(x=>x[0]===a.k)||!fin(a.delta)) return;
    if(a.base_accn&&accn&&a.base_accn!==accn){ c._adjOld.push(a); return; }
    if(!c._auto[a.k]) return; (c._adj[a.k]=c._adj[a.k]||[]).push(a); c.v[a.k]=+(c.v[a.k]+a.delta).toFixed(a.k==="shares"?1:0); });
  c.fin=buildFin(c);
  c.sources=c.sources||{}; const ui=d&&d.ultimo_informe;
  c.sources.secLatest=ui?{endIso:ui.fecha_periodo,form:ui.formulario,filed:fecha(ui.fecha_presentacion)}:null;
  c.sources.cik=c._co.cik;
}
function exportAnalysis(c){
  const o={_nota:"Supuestos y textos propios. Se editan a mano (o desde «Editar» en la web, que descarga este archivo) y se versionan en git. El Action nunca los toca.",esquema:1};
  ANALYSIS_KEYS.forEach(k=>{ if(c[k]!==undefined) o[k]=clone(c[k]); });
  ["name","ticker","brand","ccy","updatedAt"].forEach(k=>delete o.meta[k]);
  DATA_V.forEach(k=>delete o.v[k]);
  Object.keys(c._auto||{}).forEach(k=>{ const adj=(c._adj&&c._adj[k]||[]).reduce((s,a)=>s+a.delta,0); if(fin(c.sec[k].m)&&Math.abs(o.v[k]-c.sec[k].m-adj)<1) delete o.v[k]; });
  if(o.sources){delete o.sources.secLatest; delete o.sources.cik;}
  return o;
}
function favSet(){try{return JSON.parse(lsGet("valorador.favs")||"null");}catch(e){return null;}}
function buildCompany0(co,an,d,man){
  const t=co.ticker.toUpperCase();
  const c=clone(an||TEMPLATE); fillMissing(c,clone(TEMPLATE));
  /* acciones, caja y deuda que el análisis no fija siguen al dato de la SEC (no a la plantilla) */
  MODEL_SEC.forEach(([k])=>{ if(!(an&&an.v&&fin(an.v[k]))) delete c.v[k]; });
  c._base=an?clone(an):null; c._draft=false;
  c.meta=Object.assign({},c.meta,{name:co.nombre,ticker:co.ticker,ccy:"USD",brand:{color:co.color,mono:co.monograma}});
  const fs=favSet(); if(fs) c.meta.fav=fs.includes(t);
  c._co=co; c._data=d; c._manual=man; c._t=t;
  applyData(c);
  return c;
}
/* Borradores: se guardan como {v2, base, an}: «base» es la versión publicada sobre la que se empezó a editar.
   Al abrir la web solo se reaplican los campos que TÚ cambiaste respecto a esa base, encima de la versión publicada de hoy:
   - si lo publicado ya tiene ese valor (aprobado en otro dispositivo o por el robot), el cambio se da por publicado;
   - si lo publicado cambió ese campo después, manda lo publicado (es más reciente);
   - si no queda nada pendiente, el borrador se borra solo.
   Los borradores antiguos (copia completa sin base) no se pueden distinguir de lo ya publicado: se retiran y se guarda una copia de seguridad. */
const pGet=(o,p)=>{ for(const k of p.split(".")){ if(o==null) return undefined; o=o[k]; } return o; };
function pSet(o,p,v){ const ks=p.split("."); for(let i=0;i<ks.length-1;i++){ if(o[ks[i]]==null||typeof o[ks[i]]!=="object") o[ks[i]]={}; o=o[ks[i]]; } if(v===undefined) delete o[ks.at(-1)]; else o[ks.at(-1)]=clone(v); }
const blankV=x=>x==null||x===""||(Array.isArray(x)&&!x.length);
const sameV=(a,b)=>(blankV(a)&&blankV(b))||(typeof a==="number"&&typeof b==="number"&&Math.abs(a-b)<1e-9)||JSON.stringify(a)===JSON.stringify(b);
function diffObj(a,b,cap=1e9){ const out=[];
  const walk=(a,b,p)=>{ if(out.length>cap) return;
    if(Array.isArray(a)||Array.isArray(b)){ if(!sameV(a||[],b||[])) out.push({p,a,b}); return; }
    if(a&&typeof a==="object"&&b&&typeof b==="object"){ new Set([...Object.keys(a),...Object.keys(b)]).forEach(k=>walk(a[k],b[k],p?p+"."+k:k)); return; }
    if(sameV(a,b)) return; out.push({p,a,b}); };
  walk(a,b,""); return out.filter(d=>!/^(_nota|esquema)$/.test(d.p)); }
const draftNotes={};
function buildCompany(co,an,d,man,noDraft){
  const c=buildCompany0(co,an,d,man); if(noDraft) return c;
  const t=c._t, dr=lsGet(DRAFT(t)); if(!dr) return c;
  let dj; try{ dj=JSON.parse(dr); }catch(e){ lsSet(DRAFT(t),null); return c; }
  if(!dj||!dj.v2||!dj.base||!dj.an){ lsSet(DRAFT(t)+".antiguo",dr); lsSet(DRAFT(t),null); draftNotes[t]="legacy"; return c; }
  const pub=exportAnalysis(c), merged=clone(pub); let kept=0, done=0, older=0;
  diffObj(dj.base,dj.an).forEach(x=>{ const pv=pGet(pub,x.p);
    if(sameV(pv,x.b)) done++; else if(sameV(pv,x.a)){ pSet(merged,x.p,x.b); kept++; } else older++; });
  if(!kept){ lsSet(DRAFT(t),null); if(done||older) draftNotes[t]="published"; return c; }
  const c2=buildCompany0(co,merged,d,man); c2._base=an?clone(an):null; c2._draft=true; c2._draftBase=pub;
  lsSet(DRAFT(t),JSON.stringify({v2:1,ts:Date.now(),base:pub,an:exportAnalysis(c2)}));
  if(done||older) draftNotes[t]="partial";
  return c2;
}
function saveFavs(){lsSet("valorador.favs",JSON.stringify(Object.entries(store.companies).filter(([k,c])=>c.meta.fav).map(([k])=>k)));}
let saveT; function save(){ if(!cur) return; cur._draft=true; clearTimeout(saveT); saveT=setTimeout(()=>{
  if(!cur._draftBase){ try{ cur._draftBase=exportAnalysis(buildCompany(cur._co,cur._base,cur._data,cur._manual,true)); }catch(e){} }
  const ok=lsSet(DRAFT(cur._t),JSON.stringify({v2:1,ts:Date.now(),base:cur._draftBase,an:exportAnalysis(cur)}));
  const el=$("savedMsg"); if(el) el.textContent=ok?"Borrador guardado en este navegador":"Este navegador no permite guardar: descarga el JSON para no perder cambios";
  renderDraft();},350);}

/* --- avisos: los del Action + contradicciones entre el modelo y la SEC --- */
function contradictions(c){
  const out=[];
  if(!c._data) out.push({nivel:"error",codigo:"sin_datos",mensaje:"Todavía no hay datos automáticos de esta compañía. Lanza el Action «Actualizar datos»."});
  MODEL_SEC.forEach(([k,lab])=>{ const a=c.v[k], s=c.sec[k]; if(c._auto[k]||!fin(a)||!s||!fin(s.m)) return;
    if(s.p&&s.p.asumido){ if(a>0) out.push({nivel:"info",codigo:"contradiccion",campo:k,mensaje:`${lab}: el modelo usa ${nf(a)} M; la SEC no etiqueta deuda y el dato automático es 0 (asumido).`}); return; }
    const base=Math.max(Math.abs(s.m),1e-9), diff=Math.abs(a-s.m)/base;
    if(diff>0.2) out.push({nivel:"aviso",codigo:"contradiccion",campo:k,mensaje:`${lab} del modelo (${nf(a,k==="shares"?1:0)} M) difiere un ${nf(diff*100,0)}% del dato de la SEC (${nf(s.m,k==="shares"?1:0)} M a ${fecha(s.p.periodo_fin)}).`}); });
  (c._adjOld||[]).forEach(a=>out.push({nivel:"info",codigo:"ajuste_caducado",campo:a.k,mensaje:`Ajuste de ${(MODEL_SEC.find(x=>x[0]===a.k)||[])[1]||a.k} (${a.delta>0?"+":""}${nf(a.delta,a.k==="shares"?1:0)} M, ${a.porque||""}) ya no se aplica: hay un informe nuevo de la SEC que recoge esos hechos.`}));
  if(c._data&&!fin(c.v.price)) out.push({nivel:"aviso",codigo:"sin_precio",mensaje:"Sin precio de mercado: el DCF no puede comparar con la cotización."});
  (c.fin.splits||[]).forEach(sp=>out.push({nivel:"info",codigo:"split",mensaje:`Split de ${sp.factor}×1 detectado en ${sp.anio}: las acciones y el BPA de los años anteriores se ajustan para que sean comparables.`}));
  if((c.fin.capexAssumed||[]).length) out.push({nivel:"info",codigo:"capex_asumido",mensaje:`Capex de ${c.fin.capexAssumed.map(i=>c.fin.years[i]).join(", ")}: la compañía ya no lo etiqueta en XBRL y antes era menos del 2% de su caja operativa; se asume 0 para calcular el FCF.`});
  return out;
}
function allWarnings(c){ return [...contradictions(c),...((c._data&&c._data.avisos)||[]).filter(w=>!(w.codigo==="sin_precio"&&!fin(c.v.price)))]; }
/* avisos en lenguaje claro: qué significa y si afecta a las cifras */
const WEXP={
  deuda_no_encontrada:"La compañía tenía deuda en informes anteriores, pero en el último no aparece ninguna de las etiquetas de deuda que reconoce el robot. Casi siempre es un cambio de etiquetas (por ejemplo, al emitir convertibles), no que haya devuelto la deuda. Mira el balance del informe y avisa para añadir la etiqueta nueva.",
  deuda_asumida_cero:"La compañía no declara deuda financiera en sus informes (ni préstamos ni bonos): se toma 0. Si de verdad no tiene deuda (Reddit, UiPath), es correcto y puedes aprobarlo. Los arrendamientos no cuentan como deuda financiera.",
  seguimiento:"El robot ha encontrado una novedad en un asunto que sigues (seguimientos.json). Lee el fragmento en Riesgos → Seguimientos y confirma en el documento antes de cambiar el análisis.",
  seguimiento_error:"No se han podido leer los documentos nuevos de la SEC para un seguimiento; se reintentará la próxima noche.",
  contradiccion:"Tu modelo usa una cifra distinta de la última de la SEC. Revísala en Valoración → «Ajustar acciones, caja o deuda» o pulsa «Usar dato SEC».",
  participaciones_caen:"Las participaciones fuera de la caja han caído más de la mitad en un trimestre. Si una participada ha salido a bolsa y la compañía la ha pasado a acciones cotizadas a largo plazo, el valor se sigue sumando; si la ha llevado a otra partida, ajústala a mano en Valoración → «Ajustar acciones, caja o deuda».",
  salto_raro:"Un trimestre cambia mucho frente al anterior. Puede ser estacionalidad, una compra o una reclasificación: compruébalo en el informe.",
  posible_discontinuada:"Los ingresos caen más de un 25% en un año: suele deberse a la venta de un negocio (operaciones discontinuadas). Compara años con cuidado.",
  trimestres_no_suman:"Los cuatro trimestres no suman el año completo. Suele ser una reexpresión; el dato anual manda.",
  "4t_descartado":"El cuarto trimestre calculado (año − 3 trimestres) no encaja con los vecinos y se ha descartado para no mostrar una cifra falsa.",
  concepto_no_encontrado:"La SEC no publica esta partida para la compañía: el gráfico o ratio que la usa queda vacío.",
  amortizacion_incompleta:"Faltan amortizaciones en algunos periodos: el EBITDA de esos periodos no se calcula.",
  informe_sin_xbrl:"El último informe aún no tiene datos estructurados en la SEC. Se completará en próximas actualizaciones.",
  cik:"El identificador de la SEC de companies.json no coincide con el oficial. Corrígelo en companies.json.",
  sin_precio:"No hay cotización: el DCF no puede compararse con el precio. Revisa la clave de Finnhub.",
  no_soportada:"La compañía presenta 20-F (extranjera, normalmente IFRS): todavía no está soportada.",
  historico:"Saltos o caídas de ingresos de hace más de dos años. Ya están en los informes de la SEC de esos años y no afectan a las cifras recientes: no requieren acción.",
  etiqueta_obsoleta:"La compañía cambió la etiqueta contable de estas partidas; la antigua solo se usa para años anteriores. No afecta a las cifras recientes.",
  id_tecnologia:"La compañía no publica I+D. Se usa su gasto de tecnología, que solo está en sus informes recientes: la serie es más corta.",
  reexpresion:"La compañía vendió un negocio y reexpresó sus cuentas: el robot separa los periodos anteriores (no comparables) para que los gráficos y crecimientos no mezclen perímetros.",
  split:"Hubo un split: las acciones y el BPA antiguos se ajustan para comparar bien.",
  acciones_diluidas:"La SEC no publica las acciones en circulación totales: se usan las diluidas medias del último trimestre.",
  acciones_balance:"La portada del informe da las acciones por clase; se usan las del balance, que ya suman todas las clases.",
  componente_no_etiquetado:"Una parte de una partida (por ejemplo, la deuda a corto) no aparece en el informe y cuenta como 0.",
  anio_52_53_semanas:"Ejercicio de 52/53 semanas: los trimestres pueden durar distinto y se etiquetan por su fecha de cierre.",
  amortizacion_por_componentes:"Las amortizaciones se calculan sumando depreciación y amortización de intangibles.",
  capex_asumido:"La compañía dejó de publicar el capex por ser muy pequeño: se toma 0 para el flujo de caja libre.",
  ajuste_caducado:"El ajuste por hechos posteriores se hizo sobre el informe anterior. El nuevo informe de la SEC ya incluye esos hechos, así que el modelo vuelve al dato de la SEC. El robot lo quita del análisis en la próxima revisión."};
const wId=w=>(w.codigo||"")+"."+String(w.mensaje||"").replace(/\d[\d.,]*/g,"#").slice(0,80);
const wKey=(t,w)=>"valorador.avisorev."+t+"."+wId(w);
/* aprobado: se guarda en el análisis (avisos_aprobados) para que valga en cualquier navegador; las marcas antiguas de este navegador siguen valiendo */
function wApproved(w,c){ c=c||cur; const a=(c.avisos_aprobados||[]).find(x=>x.id===wId(w)); return a?(a.fecha||"sí"):lsGet(wKey(c._t,w))==="1"?"local":null; }
const wApObj=(w,c)=>((c||cur).avisos_aprobados||[]).find(x=>x.id===wId(w))||null;
const wSeen=w=>!!wApproved(w);
function approveWarnings(ws){ const hoy=new Date().toISOString().slice(0,10), L=(cur.avisos_aprobados||[]).slice();
  ws.forEach(w=>{ const id=wId(w); if(!L.some(x=>x.id===id)) L.push({id,fecha:hoy,nivel:w.nivel,mensaje:w.mensaje}); });
  cur.avisos_aprobados=L; save(); renderWarnings(); if(TAB==="sources") renderTab(); }
function unapproveWarnings(ws){ const ids=new Set(ws.map(wId)); cur.avisos_aprobados=(cur.avisos_aprobados||[]).filter(x=>!ids.has(x.id));
  ws.forEach(w=>lsSet(wKey(cur._t,w),null)); save(); renderWarnings(); if(TAB==="sources") renderTab(); }
let WPEND=[];
function warnGroups(ws){ const g={}; ws.forEach(w=>{ const k=(w.historico?"h:":"")+(w.codigo||w.mensaje); (g[k]=g[k]||[]).push(w); }); return Object.values(g); }
function warnRow(group,mode){ const w=group[0], exp=w.historico?WEXP.historico:(WEXP[w.codigo]||"");
  const msgs=group.length>1?`<ul class="wsub">${group.map(x=>`<li>${esc(x.mensaje)}</li>`).join("")}</ul>`:`<span>${esc(w.mensaje)}</span>`;
  const ap=mode==="fuentes"?wApproved(w):null, ids=group.map(x=>esc(wId(x))).join("|"), ao=ap?wApObj(w):null, rob=ao&&ao.por==="robot";
  const btn=mode==="pend"?`<button type="button" class="wok" data-wok="${ids}">Aprobar</button>`
    :mode==="fuentes"?(ap?`<span class="wap">✓ Aprobado${rob?" por el robot":""}${ap==="local"||ap==="sí"?"":" el "+esc(fecha(ap))}<button type="button" class="wlink" data-wundo="${ids}">volver a la cabecera</button></span>`:`<button type="button" class="wok" data-wok="${ids}">Aprobar</button>`):"";
  const comp=ao&&ao.comprobacion?`<span class="wexp"><b>Comprobación${rob?" del robot":""}:</b> ${esc(ao.comprobacion)}${ao.fuente&&ao.fuente.u?` · <a href="${esc(ao.fuente.u)}" target="_blank" rel="noopener">${esc(ao.fuente.t||"fuente")}</a>`:""}</span>`:"";
  return `<li class="wrow"><span class="lvl ${esc(w.nivel)}">${w.nivel==="aviso"?"Aviso":w.nivel==="error"?"Error":"Nota"}</span><div class="wtxt">${group.length>1?`<span>${exp?esc(exp):"Varias partidas"} <span class="wn">(${group.length})</span></span>${msgs}`:`${msgs}${comp||(exp?`<span class="wexp">${esc(exp)}</span>`:"")}`}${group.length>1?comp:""}</div>${btn}</li>`; }
function warnList(ws,mode){ return `<ul class="wl">${warnGroups(ws).map(g=>warnRow(g,mode)).join("")}</ul>`; }
/* cabecera: solo lo pendiente de aprobar (avisos y notas técnicas). Lo aprobado vive en Fuentes → Cifras clave y calidad del dato */
function renderWarnings(){
  const box=$("warnBox"); if(!box) return; const ws=allWarnings(cur);
  /* las notas técnicas (nivel info) no requieren acción: van directas a Fuentes → Cifras clave y calidad del dato, sin pasar por la cabecera */
  const pend=ws.filter(w=>!wSeen(w)&&w.nivel!=="info"), imp=pend, inf=[], nAp=ws.filter(w=>w.nivel!=="info"&&wSeen(w)).length; WPEND=pend;
  if(!pend.length){box.hidden=true; box.innerHTML=""; return;}
  box.hidden=false; box.className="avisos"+(imp.some(w=>w.nivel==="error")?" bad":imp.length?"":" quiet");
  const open=lsGet("valorador.avisosabiertos")==="1"||imp.some(w=>w.codigo==="contradiccion"||w.nivel==="error");
  const head=[imp.length?`⚠ ${imp.length} ${imp.length===1?"aviso pendiente":"avisos pendientes"} sobre los datos`:"",inf.length?`${inf.length} ${inf.length===1?"nota técnica nueva":"notas técnicas nuevas"}`:""].filter(Boolean).join(" · ");
  box.innerHTML=`<details id="warnDet"${open?" open":""}><summary>${head}${nAp?` <span class="note" style="font-weight:400">· ${nAp} ya aprobado${nAp>1?"s":""}</span>`:""}</summary>
    ${imp.length?warnList(imp,"pend"):""}
    ${inf.length?`<details class="wsec"${imp.length?"":" open"}><summary>Notas técnicas (${inf.length}): cómo se han leído los datos, no requieren acción</summary>${warnList(inf,"pend")}</details>`:""}
    <div class="wfoot"><button type="button" class="wok wall" data-wall="1">${pend.length>1?"Aprobar todos y pasarlos a Fuentes":"Aprobar y pasarlo a Fuentes"}</button>
    <p class="note" style="margin:0">Aquí solo llega lo que el robot no ha podido explicar con los documentos de la SEC; lo que sí explica lo aprueba él y lo deja en Fuentes con su comprobación. Las notas técnicas van directas a Fuentes. Lo aprobado se guarda en tu análisis (publícalo para que valga en otros dispositivos) y pasa a Fuentes → Cifras clave y calidad del dato. Si aparece un aviso nuevo, vuelve aquí.</p></div></details>`;
}
const DLAB={"veredictos":"Historial de veredictos","v.comentario":"Comentario de los supuestos","v.wacc":"WACC","v.tg":"Crecimiento perpetuo","v.exit":"Múltiplo de salida","v.method":"Método del valor terminal","v.m1":"Margen EBITDA año 1","v.m5":"Margen EBITDA año 5",
  "v.da":"Amortizaciones año 1","v.da5":"Amortizaciones año 5","v.sbc":"Pago en acciones","v.capex":"Capex año 1","v.capex5":"Capex año 5","v.nwc":"Circulante","v.tax":"Tipo impositivo",
  "v.rev0":"Ingresos año base","v.year0":"Año base","v.eps":"BPA próximos 12 meses","v.pe":"PER objetivo","v.evm":"EV/EBITDA objetivo","v.shares":"Acciones","v.cash":"Caja","v.debt":"Deuda","v.inv":"Participaciones","v.pref":"Preferentes","avisos_aprobados":"Avisos aprobados","ajustes_posteriores":"Ajustes por hechos posteriores","cambios_auto":"Registro de cambios automáticos"};
function draftLabel(p){ if(DLAB[p]) return DLAB[p]; if(typeof PLAB!=="undefined"&&PLAB[p]) return PLAB[p]; let m=/^v\.g\.(\d)$/.exec(p); if(m) return `Crecimiento año ${+m[1]+1}`;
  m=/^v\.scn\.(\d)\.(dg|dm|p)$/.exec(p); if(m){ const n=((cur.v.scn||[])[+m[1]]||{}).n||"Escenario"; return `${n}: ${{dg:"Δ crecimiento",dm:"Δ margen",p:"probabilidad"}[m[2]]}`; }
  return p.replace(/\./g," › "); }
function draftDiff(c,cap=40){
  let base; try{ base=exportAnalysis(buildCompany(c._co,c._base,c._data,c._manual,true)); }catch(e){ return null; }
  return diffObj(base,exportAnalysis(c),cap);
}
function parseEsDate(t){ t=String(t||""); let m=/(\d{4})-(\d{2})-(\d{2})/.exec(t); if(m) return `${m[1]}-${m[2]}-${m[3]}`;
  m=/(\d{1,2})[\s\-\/]+([a-záéíóú]{3,})[a-z]*[\s\-\/]+(\d{2,4})/i.exec(t); if(!m) return null;
  const mi=MESES.indexOf(m[2].slice(0,3).toLowerCase()); if(mi<0) return null; const y=m[3].length===2?"20"+m[3]:m[3];
  return `${y}-${String(mi+1).padStart(2,"0")}-${String(+m[1]).padStart(2,"0")}`; }
/* Próximos resultados: la fecha del análisis (confirmada en la web de inversores de la compañía) manda sobre la de Finnhub
   cuando es futura y anterior a la de Finnhub (Finnhub a veces se salta un trimestre: UiPath 3-dic-26 frente a 9-mar-27). */
function proxRes(c){
  const d=c&&c._data, E=d&&d.resultados_previstos&&d.resultados_previstos.proximos, txt=c&&c.meta&&c.meta.nextEarnings;
  const hoy=new Date().toISOString().slice(0,10), iso=parseEsDate(txt);
  const fE=E&&E.fecha&&E.fecha>=hoy?E.fecha:null;
  if(iso&&iso>=hoy&&(!fE||iso<fE)){
    const hora=/tras el cierre|after/i.test(txt)?"tras el cierre":/antes de la apertura|before/i.test(txt)?"antes de la apertura":"";
    return {fecha:iso,hora,fuente:"analisis",finnhub:E&&E.fecha||null,E:null};
  }
  return E&&E.fecha?{fecha:E.fecha,hora:E.hora||"",fuente:"finnhub",finnhub:E.fecha,E}:null;
}
/* Repaso a fondo semanal (parte C de la tarea): analysis.meta.repasoFondo = fecha del último; companies.json → repaso = su día */
const DIA_N={martes:2,"miércoles":3,jueves:4,viernes:5}, DIA_C={martes:"mar","miércoles":"mié",jueves:"jue",viernes:"vie"};
function repasoInfo(c){
  const iso=parseEsDate(c.meta&&c.meta.repasoFondo), dia=c._co&&c._co.repaso;
  const days=iso?Math.round((Date.now()-Date.parse(iso+"T12:00:00Z"))/864e5):NaN;
  let prox=null; if(DIA_N[dia]){ const d=new Date(); for(let i=1;i<=7;i++){ const x=new Date(d.getTime()+i*864e5); if(x.getDay()===DIA_N[dia]){ prox=x; break; } } }
  return {iso,days,dia,prox}; }
function staleInfo(c){
  const iso=parseEsDate(c.meta&&c.meta.asOf); if(!iso||!c._data) return null;
  const days=Math.round((Date.now()-Date.parse(iso+"T12:00:00Z"))/864e5);
  const H=c._data.historico_precio&&c._data.historico_precio.serie; let p0=null;
  if(H&&H.length){ for(const p of H){ if(p[0]<=iso) p0=p; else break; } }
  const pNow=c.v.price, dp=p0&&fin(pNow)?(pNow/p0[1]-1)*100:NaN;
  const docs=[c._data.ultimo_informe,c._data.ultimo_8k_resultados].filter(d=>d&&d.fecha_presentacion>iso);
  const stale=days>90||(fin(dp)&&Math.abs(dp)>=5)||docs.length>0;
  return {iso,days,p0,dp,docs,stale};
}
/* ---- cambios aplicados automáticamente por el robot (analysis.cambios_auto) ---- */
function autoShort(x){ if(x==null||x==="") return "—"; if(typeof x==="number") return nf(x,Math.abs(x)<100&&x%1?1:0);
  if(Array.isArray(x)) return `${x.length} ${x.length===1?"elemento":"elementos"}`; if(typeof x==="object") return x.k&&x.v?`${x.k}: ${x.v}`:"(varios campos)";
  const t=String(x); return t.length>160?t.slice(0,157)+"…":t; }
function autoRecent(c,days){ const lim=new Date(Date.now()-days*864e5).toISOString().slice(0,10); return (c.cambios_auto||[]).filter(x=>!x.deshecho&&x.fecha>=lim); }
/* «Entendido» de los cambios automáticos: se guarda en el propio análisis (campo «visto» de cada cambio) para que valga en
   todos los dispositivos. Sin conexión a GitHub queda solo en este navegador, como antes. */
const autoKey=R=>R.length?R.at(-1).fecha+"|"+R.length:"";
const autoId=x=>x.fecha+"|"+x.campo+"|"+JSON.stringify(x.despues===undefined?null:x.despues);
function autoSeen(c){ const R=autoRecent(c,7); return !R.length||R.every(x=>x.visto)||lsGet("valorador.autovisto."+c._t)===autoKey(R); }
async function ghPatchAnalysis(t,fn,msg){
  const R=ghRepo(); if(!R||!ghToken()) return false; const url=`/repos/${R.o}/${R.r}/contents/analysis/${t}.json`;
  const g=await gh(url+"?ref=main"); if(!g.ok||!g.j||!g.j.content) return false;
  const obj=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(g.j.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));
  if(!fn(obj)) return true;
  const bytes=new TextEncoder().encode(JSON.stringify(obj,null,1)+"\n"); let bin=""; for(let i=0;i<bytes.length;i+=8192) bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));
  const r=await gh(url,{method:"PUT",body:JSON.stringify({message:msg,content:btoa(bin),branch:"main",sha:g.j.sha})}); return r.ok;
}
function markAuto(c,ids,hoy){ [c.cambios_auto,c._base&&c._base.cambios_auto].forEach(L=>(L||[]).forEach(x=>{ if(ids.has(autoId(x))&&!x.visto) x.visto=hoy; })); }
async function autoMarkSeen(c){
  const R=autoRecent(c,7).filter(x=>!x.visto); if(!R.length||!ghToken()) return false;
  const ids=new Set(R.map(autoId)), hoy=new Date().toISOString().slice(0,10);
  const ok=await ghPatchAnalysis(c._t,o=>{ let n=0; (o.cambios_auto||[]).forEach(x=>{ if(ids.has(autoId(x))&&!x.visto){ x.visto=hoy; n++; } }); return n>0; },`Cambios automáticos de ${c._t} revisados`);
  if(ok) markAuto(c,ids,hoy); return ok;
}
function autoRow(x,i){ const desh=x.deshecho;
  return `<li class="wrow"><span class="lvl ${desh?"info":"ok"}" style="${desh?"":"background:var(--okbg,#e7f6ec);color:var(--ok,#1e7a3c)"}">${desh?"Deshecho":"Aplicado"}</span><div class="wtxt"><span><b>${esc(propLabel(x.campo))}</b> · ${esc(fecha(x.fecha))}${x.motivo?` · ${esc(x.motivo)}`:""}</span>
    <span class="wexp">Antes: ${esc(autoShort(x.antes))} → Ahora: ${esc(autoShort(x.despues))}</span>
    ${x.porque?`<span class="wexp">${esc(x.porque)}</span>`:""}
    <span class="wexp">${x.fuente&&x.fuente.u?`Fuente: <a href="${esc(x.fuente.u)}" target="_blank" rel="noopener">${esc(x.fuente.t||"documento")}</a>${x.fuente.d?" ("+esc(x.fuente.d)+")":""}`:""}${x.verificacion?` · ✓ ${esc(x.verificacion)}`:""}${desh?` · deshecho el ${esc(fecha(desh))}`:""}</span></div>
    ${desh?"":`<button type="button" class="wok" data-autoundo="${i}">Deshacer</button>`}</li>`; }
function autoUndo(i){ const L=cur.cambios_auto||[], x=L[i]; if(!x||x.deshecho) return;
  if(!confirm(`¿Deshacer «${propLabel(x.campo)}» y volver al valor anterior?`)) return;
  setPath(cur,x.campo,x.antes===undefined?null:clone(x.antes)); if(/^v\.(shares|cash|debt)$/.test(x.campo)&&x.antes==null){ delete cur.v[x.campo.slice(2)]; applyData(cur); }
  if(x.campo==="ajustes_posteriores") applyData(cur);
  cur.cambios_auto=L.map((y,j)=>j===i?Object.assign({},y,{deshecho:new Date().toISOString().slice(0,10)}):y);
  save(); renderHeader(); renderTab(); }
function autoCard(){ const L=(cur.cambios_auto||[]).map((x,i)=>[x,i]).reverse(); const n=L.filter(([x])=>!x.deshecho).length;
  return `<section class="card" id="autoCard"><h2>Cambios aplicados automáticamente</h2><p class="sub">Cambios verificados que el robot ha aplicado solo: cifras, fechas, guía, datos clave, catalizadores, tesis, negocio, MOAT, crecimiento, directiva, riesgos y ajustes por hechos posteriores. Cada uno lo ha comprobado un segundo agente contra la fuente citada. Los textos del veredicto (resumen, a favor, en contra, qué vigilar) también se actualizan solos. Tus supuestos del DCF, la recomendación, el precio de compra, la convicción y cualquier puntuación que salte más de un punto nunca se tocan sin tu visto bueno. «Deshacer» deja el valor anterior como borrador: publícalo para que valga en todos tus dispositivos.</p>
   ${L.length?`<details class="box" id="autoList"${lsGet("valorador.autolist")==="1"?" open":""}><summary><span>Registro <span class="note" style="font-weight:400">· ${n} aplicado${n===1?"":"s"}${L.length>n?` · ${L.length-n} deshecho${L.length-n===1?"":"s"}`:""}</span></span></summary><div style="padding:0 14px 12px"><ul class="wl">${L.slice(0,60).map(([x,i])=>autoRow(x,i)).join("")}</ul></div></details>`:`<p class="empty">Todavía no hay cambios automáticos.</p>`}</section>`; }
function renderStale(){
  const el=$("staleBox"); if(!el||!cur) return; const s=staleInfo(cur);
  const PR=cur._prop; if(PR&&lsGet("valorador.propvista."+cur._t)!==PR.creada+"|"+(PR.informe_accn||"")+(PR.alcance?"|"+PR.alcance:"")){
    el.innerHTML=`<span>📝 <b>Propuesta de actualización</b> de ${esc(cur.meta.name)}: ${esc(PR.motivo||"")} · ${PR.cambios.length} ${PR.cambios.length===1?"cambio":"cambios"} · preparada el ${esc(fecha(PR.creada))}.</span><span class="note">Revísala: tú eliges qué cambios aplicar. No se toca nada hasta que los guardes.</span><span><button type="button" class="btn-acc" id="btnProp">Revisar la propuesta</button></span>`;
    el.hidden=false; return; }
  { const R=autoRecent(cur,7);
    if(!autoSeen(cur)){
      el.innerHTML=`<span>🤖 <b>${R.length} ${R.length===1?"cambio aplicado":"cambios aplicados"} automáticamente</b> en ${esc(cur.meta.name)} (último el ${esc(fecha(R.at(-1).fecha))}): ${R.slice(-4).map(x=>esc(propLabel(x.campo))).join(", ")}${R.length>4?"…":""}.</span><span class="note">Hechos verificados contra su fuente. Puedes deshacer cualquiera en Fuentes.</span><span><button type="button" class="btn-acc" id="btnAutoVer">Ver el registro</button> <button type="button" id="btnAutoOk">Entendido</button></span>`;
      el.hidden=false; return; } }
  if(cur.meta&&cur.meta.autogenerado&&!cur.meta.asOf){ el.innerHTML=`<span>✨ <b>Compañía recién añadida</b> (${esc(fecha(cur.meta.autogenerado))}). Las cifras, segmentos y previsiones ya son automáticos, y el DCF arranca con los datos reales de los últimos 12 meses.</span><span class="note">Falta tu criterio: pulsa «Editar» para escribir la tesis, el negocio, el MOAT, la directiva, los riesgos y el veredicto, revisa los supuestos y rellena «Análisis a».</span>`; el.hidden=false; return; }
  if(!s||!s.stale||s.days<1){ el.hidden=true; el.innerHTML=""; return; }
  const parts=[]; if(fin(s.dp)) parts.push(`precio <b>${s.dp>=0?"+":"−"}${nf(Math.abs(s.dp),1)}%</b> (de ${nf(s.p0[1],2)} a ${nf(cur.v.price,2)})`);
  s.docs.forEach(d=>parts.push(`nuevo <a href="${esc(d.url_indice||d.url_documento||"#")}" target="_blank" rel="noopener">${esc(d.formulario)}</a> del ${esc(fecha(d.fecha_presentacion))}`));
  el.innerHTML=`<span>⏱ <b>Tu análisis es del ${esc(fecha(s.iso))}</b> (hace ${s.days} ${s.days===1?"día":"días"}). Desde entonces: ${parts.join(" · ")||"nada relevante"}.</span><span class="note">Revisa la tesis, los supuestos y el veredicto, y actualiza «Análisis a» en Resumen cuando lo hagas.</span>`;
  el.hidden=false;
}
/* ================= Propuestas tras resultados ================= */
const PLAB={"overview.thesis":"Tesis en una línea","overview.summary":"Qué hace","overview.keyFacts":"Datos clave","overview.catalysts":"Próximos catalizadores",
  "business.model":"Cómo gana dinero","business.customers":"Clientes","business.quality":"Calidad del negocio","business.customerTypes":"Tipos de cliente","business.phaseNote":"Fase de la compañía",
  "moat.note":"Lectura del MOAT","moat.sources":"Fuentes de ventaja","moat.comps":"Competidores","moat.trend":"Tendencia del MOAT",
  "growth.score":"Puntuación de crecimiento","growth.scoreNote":"Mi lectura del crecimiento","growth.guidance":"Guía de la empresa","growth.tam":"Tamaño del mercado","growth.drivers":"Motores de crecimiento",
  "mgmt.call":"Última presentación de resultados","mgmt.note":"Control y gobierno","mgmt.people":"Quién dirige","mgmt.scores":"Evaluación de la directiva","mgmt.alloc":"Asignación de capital",
  "risks":"Registro de riesgos","verdict.rating":"Recomendación","verdict.conviction":"Convicción","verdict.buyBelow":"Comprar por debajo de","verdict.horizon":"Horizonte",
  "verdict.summary":"Conclusión","verdict.bull":"A favor","verdict.bear":"En contra","verdict.watch":"Qué vigilar","notes":"Notas","meta.asOf":"Análisis a","meta.repasoFondo":"Repaso a fondo","meta.nextEarnings":"Próximos resultados",
  "meta.employees":"Empleados","business.clients":"Clientes y contratos","business.segments":"Segmentos","business.segNote":"Nota de segmentos","business.phase":"Fase (número)","moat.width":"Anchura del MOAT","mgmt.vote":"Poder de voto","fin_manual.q":"Series trimestrales manuales","peers":"Competidores comparables","sources.docs":"Documentos oficiales","sources.news":"Noticias seleccionadas","social.pulse":"Pulso en redes","social.videos":"Vídeos","social.pulseFuente":"Fuente del pulso en redes"};
function propLabel(p){ return PLAB[p]||draftLabel(p); }
function getPath(o,p){ return p.split(".").reduce((x,k)=>x==null?undefined:x[k],o); }
function propShow(v){
  if(v==null||v==="") return '<span class="note">vacío</span>';
  if(typeof v==="number") return `<b>${nf(v,Number.isInteger(v)?0:2)}</b>`;
  if(typeof v==="string") return esc(v);
  if(Array.isArray(v)){ if(!v.length) return '<span class="note">vacío</span>';
    return `<ul class="pl">${v.map(x=>`<li>${typeof x==="string"?esc(x):typeof x==="number"?nf(x,2):x&&typeof x==="object"?esc([x.k||x.n||(typeof x.p==="string"?x.p:"")||x.d||"",x.v||x.t||x.note||x.d||"",x.s!=null&&typeof x.p==="string"?(x.s>0?"(positivo)":x.s<0?"(negativo)":"(neutral)"):x.s!=null?`(${x.s}/5)`:x.impact!=null?`(${x.impact}/5)`:"",x.p!=null&&x.i!=null?`P${x.p}·I${x.i}`:""].filter(Boolean).join(" — ")):""}</li>`).join("")}</ul>`; }
  if(typeof v==="object"){ if(v.dir||v.ret||v.guia) return [["Hacia dónde va","dir"],["Retos","ret"],["Guía","guia"],["Capital","cap"]].filter(([,k])=>v[k]&&v[k].length).map(([l,k])=>`<div class="note" style="margin-top:4px">${l}</div><ul class="pl">${v[k].map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`).join("")+(v.q?`<div class="note">${esc(v.q)} · ${esc(v.date||"")}</div>`:"");
    return esc(JSON.stringify(v)); }
  return esc(String(v));
}
/* Editor de la columna «Propuesta»: cada texto y número se puede corregir antes de aplicar.
   data-pe = ruta JSON [índice del cambio, …claves dentro del valor]. */
const PEK={n:"Nombre",role:"Cargo",since:"Desde",note:"Nota",t:"Texto",d:"Fecha / detalle",u:"Enlace",src:"Medio",k:"Dato",v:"Valor",s:"Puntos",p:"Prob. / red",i:"Impacto",cat:"Categoría",impact:"Impacto",h:"Horizonte",st:"Estado",peso:"Peso",ev:"Cómo seguirlo",r:"Riesgo",threat:"Amenaza",dg:"Δ crecimiento",dm:"Δ margen",sector:"Sector",cifra:"Cifra",f:"Fecha",nota:"Nota",dir:"Hacia dónde va",ret:"Retos",guia:"Guía",cap:"Capital",q:"Trimestre",date:"Fecha",doc:"Documento",url:"Enlace",periodEnd:"Fin del periodo",label:"Título",items:"Partidas",kpis:"Indicadores",conocidos:"Clientes conocidos"};
/* Un recuadro por cambio. Las listas son texto: una línea por elemento y, si el elemento
   tiene varios campos, separados por « | » (se pueden cortar, pegar y reordenar líneas). */
function peTxt(x){ return x==null?"":typeof x==="object"?JSON.stringify(x):String(x).replace(/\s*\n\s*/g," "); }
function peKeys(arr){ const ks=[]; arr.forEach(o=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).forEach(k=>{ if(!ks.includes(k)&&typeof o[k]!=="boolean") ks.push(k); })); return ks; }
function propEd(v,path){
  const pe=esc(JSON.stringify(path));
  if(typeof v==="number") return `<input type="number" step="any" class="pe-num" data-pe="${pe}" value="${v}">`;
  if(v==null||typeof v==="string") return `<textarea class="pe-txt" rows="1" data-pe="${pe}">${esc(v||"")}</textarea>`;
  if(Array.isArray(v)){
    const objs=v.some(x=>x&&typeof x==="object"&&!Array.isArray(x)), ks=objs?peKeys(v):[];
    const tipos={}; ks.forEach(k=>{ const o=v.find(x=>x&&x[k]!=null); tipos[k]=o?(typeof o[k]==="number"?"n":typeof o[k]==="object"?"j":"s"):"s"; });
    const lis=v.map(x=>{ let fs=objs?ks.map(k=>peTxt(x&&x[k])):[peTxt(x)]; while(fs.length>1&&fs[fs.length-1]==="") fs.pop(); return `<li>${esc(fs.join(" | "))}</li>`; }).join("")||"<li></li>";
    return `${objs&&ks.length>1?`<div class="pe-fmt">Cada punto: ${ks.map(k=>esc(PEK[k]||k)).join(" | ")}</div>`:""}
      <ul class="pe-ul" contenteditable="true" spellcheck="true" data-pl="${pe}" data-keys="${esc(JSON.stringify(ks))}" data-tipos="${esc(JSON.stringify(tipos))}" data-num="${v.length&&v.every(x=>typeof x==="number")?1:""}">${lis}</ul>`;
  }
  if(typeof v==="object") return `<div class="pe-obj">${Object.keys(v).filter(k=>typeof v[k]!=="boolean").map(k=>`<div class="pe-f"><span class="pe-k">${esc(PEK[k]||k)}</span><div>${propEd(v[k],path.concat(k))}</div></div>`).join("")}</div>`;
  return esc(String(v));
}
function propFit(root){ (root||document).querySelectorAll("textarea.pe-txt").forEach(t=>{ t.style.height="auto"; t.style.height=(t.scrollHeight+2)+"px"; }); }
function peLines(el){
  const ks=JSON.parse(el.dataset.keys||"[]"), tipos=JSON.parse(el.dataset.tipos||"{}");
  if(el.tagName==="UL"&&!el.querySelector("li")) el.innerHTML="<li></li>";
  const ls=(el.tagName==="UL"?el.innerText:el.value).split("\n").map(l=>l.trim()).filter(Boolean);
  if(!ks.length) return ls.map(l=>el.dataset.num&&isFinite(+l.replace(",","."))?+l.replace(",","."):l);
  return ls.map(l=>{ const ps=l.split(/\s*\|\s*/); if(ps.length>ks.length) ps.splice(ks.length-1,ps.length,ps.slice(ks.length-1).join(" | "));
    const o={}; ks.forEach((k,j)=>{ const s=(ps[j]??"").trim(); if(s===""&&tipos[k]!=="s") return;
      if(tipos[k]==="n"){ const n=+s.replace(",","."); o[k]=isFinite(n)?n:s; }
      else if(tipos[k]==="j"){ try{ o[k]=JSON.parse(s); }catch(e){ o[k]=s; } }
      else o[k]=s; });
    return o; });
}
function pePaste(e){
  const ul=e.target.closest&&e.target.closest(".pe-ul"); if(!ul) return; e.preventDefault();
  const ls=(e.clipboardData||window.clipboardData).getData("text/plain").replace(/\r/g,"").split("\n").map(l=>l.replace(/^\s*[•·\-–*]\s+/,"").trim()).filter(Boolean);
  if(!ls.length) return; document.execCommand("insertText",false,ls[0]);
  if(ls.length>1){ const sel=getSelection(); let li=sel.anchorNode&&(sel.anchorNode.nodeType===1?sel.anchorNode:sel.anchorNode.parentElement).closest("li"); if(!li||!ul.contains(li)) li=ul.lastElementChild;
    ls.slice(1).forEach(t=>{ const n=document.createElement("li"); n.textContent=t; li.after(n); li=n; });
    const r=document.createRange(); r.selectNodeContents(li); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); propEdit(ul); }
}
document.addEventListener("paste",pePaste);
function propEdit(el){
  const PR=cur&&cur._prop; if(!PR) return; let path; try{ path=JSON.parse(el.dataset.pe||el.dataset.pl); }catch(e){ return; }
  const c=PR.cambios[path[0]]; if(!c) return; const ks=path.slice(1);
  const val=el.dataset.pl?peLines(el):el.type==="number"?(el.value===""?null:+el.value):el.value;
  if(!ks.length) c.valor=val; else { let x=c.valor; for(let j=0;j<ks.length-1;j++) x=x[ks[j]]; x[ks[ks.length-1]]=val; }
  c._editado=true; const cb=$("modal").querySelector(`[data-pi="${path[0]}"]`); if(cb) cb.checked=true;
  if(el.tagName==="TEXTAREA"){ el.style.height="auto"; el.style.height=(el.scrollHeight+2)+"px"; }
}
/* Agrupa los cambios por pestaña, en el orden de la web (las propuestas completas traen muchos). */
const PTAB={meta:"Resumen",overview:"Resumen",business:"Negocio",fin_manual:"Finanzas",moat:"Ventaja competitiva",growth:"Crecimiento",mgmt:"Directiva",risks:"Riesgos",v:"Valoración",peers:"Valoración",verdict:"Veredicto",sources:"Fuentes",social:"Fuentes",notes:"Fuentes"};
function propGroups(cs){ const ord=TABS.map(t=>t.label), g={};
  cs.forEach((c,i)=>{ const t=PTAB[String(c.campo).split(".")[0]]||"Otros"; (g[t]=g[t]||[]).push([c,i]); });
  return Object.entries(g).sort((a,b)=>(ord.indexOf(a[0])+99)%99-(ord.indexOf(b[0])+99)%99); }
function propModal(){
  const PR=cur._prop; if(!PR) return;
  $("modal").innerHTML=`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><div class="eyebrow">${esc(cur.meta.name)} · propuesta del ${esc(fecha(PR.creada))}</div><h2 id="mTitle">${esc(PR.motivo||"Propuesta de actualización")}</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    ${PR.resumen?`<div class="alert" style="background:var(--surface2);border-color:var(--line)">${esc(PR.resumen)}</div>`:""}
    <p class="note" style="margin:0">Marca los cambios que quieras y corrige directamente cualquier texto o número de la columna «Propuesta». Se aplican como borrador: los verás en la web, podrás retocarlos con «Editar» y después los guardas con «Guardar en GitHub».</p>
    <div class="prlist">${propGroups(PR.cambios).map(([tab,items])=>`${PR.cambios.length>6?`<div class="eyebrow" style="margin-top:6px">${esc(tab)} · ${items.length}</div>`:""}${items.map(([c,i])=>`<label class="pr"><input type="checkbox" data-pi="${i}" checked>
      <div><div class="prh"><b>${esc(propLabel(c.campo))}</b>${c.fallo_verificacion?`<span class="note" style="color:var(--down,#b42318)">⚠ No ha superado la verificación automática: ${esc(c.fallo_verificacion)}. Compruébalo antes de aplicarlo.</span>`:""}${c.porque?`<span class="note">${esc(c.porque)}</span>`:""}${c.fuente&&c.fuente.u?`<span class="note">Fuente: <a href="${esc(c.fuente.u)}" target="_blank" rel="noopener">${esc(c.fuente.t||c.fuente.u)}</a>${c.fuente.d?` · ${esc(c.fuente.d)}`:""}</span>`:""}</div>
      <div class="prc"><div><span class="eyebrow">Ahora</span><div class="prv old">${propShow(getPath(cur,c.campo))}</div></div><div><span class="eyebrow">Propuesta · puedes corregirla aquí</span><div class="prv new pred" id="pred-${i}">${propEd(c.valor,[i])}</div></div></div></div></label>`).join("")}`).join("")}</div>
    ${(PR.fuentes||[]).length?`<div class="note">Fuentes: ${PR.fuentes.map(f=>`<a href="${esc(f.u)}" target="_blank" rel="noopener">${esc(f.t)}</a>`).join(" · ")}</div>`:""}
    <div class="toolbar"><button type="button" class="btn-acc" id="btnPropApply">Aplicar los marcados como borrador</button><button type="button" id="btnPropAll">Marcar / desmarcar todos</button><button type="button" id="btnPropDrop">Descartar la propuesta</button><span class="saved" id="propMsg"></span></div>`;
  $("overlay").hidden=false; requestAnimationFrame(()=>propFit($("modal")));
}
function propApply(){
  const PR=cur._prop; if(!PR) return; let n=0;
  $("modal").querySelectorAll("[data-pi]").forEach(cb=>{ if(cb.checked){ const c=PR.cambios[+cb.dataset.pi]; setPath(cur,c.campo,clone(c.valor)); n++; } });
  cur._propApplied=true; lsSet("valorador.propvista."+cur._t,PR.creada+"|"+(PR.informe_accn||"")+(PR.alcance?"|"+PR.alcance:"")); closeModal();
  if(n){ save(); renderHeader(); renderTab(); toast(`${n} ${n===1?"cambio aplicado":"cambios aplicados"} como borrador. Revísalos y pulsa «Guardar en GitHub».`); } else renderDraft();
}
/* Una propuesta solo se enseña con los cambios que aún no están en la versión publicada.
   Si ya está todo publicado (aprobada en otro dispositivo o aplicada por el robot), desaparece en todos los dispositivos
   y, si la web está conectada a GitHub, se borra el archivo de propuestas/. */
function propPending(co,an,d,man,prop){
  if(!prop||!Array.isArray(prop.cambios)||!prop.cambios.length) return null;
  let pub; try{ pub=buildCompany(co,an,d,man,true); }catch(e){ return prop; }
  const pend=prop.cambios.filter(c=>!sameV(getPath(pub,c.campo),c.valor));
  if(!pend.length){ const t=co.ticker.toUpperCase(); if(ghToken()) propDeleteRemote(t).catch(()=>{}); return null; }
  return pend.length===prop.cambios.length?prop:Object.assign({},prop,{cambios:pend});
}
async function propDeleteRemote(t){
  const R=ghRepo(); if(!R||!ghToken()) return false; const url=`/repos/${R.o}/${R.r}/contents/propuestas/${t}.json`;
  const g=await gh(url+"?ref=main"); if(!g.ok) return g.status===404;
  const r=await gh(url,{method:"DELETE",body:JSON.stringify({message:`Propuesta de ${t} revisada`,sha:g.j.sha,branch:"main"})}); return r.ok;
}
async function propDrop(){
  const PR=cur._prop, t=cur._t; if(!PR) return;
  lsSet("valorador.propvista."+t,PR.creada+"|"+(PR.informe_accn||"")+(PR.alcance?"|"+PR.alcance:""));
  let ok=false; if(ghToken()){ try{ ok=await propDeleteRemote(t); }catch(e){} }
  cur._prop=null; closeModal(); renderDraft(); toast(ok?"Propuesta descartada y borrada de GitHub":"Propuesta descartada en este navegador");
}
function renderDraft(){
  renderStale(); const el=$("draftBar"); if(!el||!cur) return;
  let dif=cur._draft?draftDiff(cur):[];
  if(cur._draft&&dif&&!dif.length){ lsSet(DRAFT(cur._t),null); cur._draft=false; }
  const show=v=>Array.isArray(v)?`lista de ${v.length}`:typeof v==="object"&&v!==null?"(texto)":typeof v==="string"?(v.length>40?esc(v.slice(0,40))+"…":esc(v)||"vacío"):v==null?"vacío":esc(String(v));
  el.innerHTML=cur._draft?`<div class="dtext"><b>${dif?`${dif.length>40?"Más de 40":dif.length} ${dif.length===1?"cambio":"cambios"}`:"Cambios"} sin publicar</b> en tu análisis de ${esc(cur.meta.name)}${dif&&dif.length?` <details class="dwhich"><summary>ver cuáles</summary><ul class="draftlist">${dif.slice(0,40).map(d=>`<li>${esc(draftLabel(d.p))}: ${show(d.a)} → <b>${show(d.b)}</b></li>`).join("")}</ul></details>`:""}<br><span class="note">${ghToken()?"Solo están en este navegador hasta que pulses «Guardar en GitHub».":"Solo están en este navegador. Para guardarlos, descarga el archivo y súbelo a la carpeta analysis/ del repositorio, o conecta la web con GitHub una vez y guárdalos con un clic."}</span></div><div class="dbtns">${ghToken()?`<label class="note" style="display:flex;align-items:center;gap:5px"><input type="checkbox" id="ghAsOf" checked> «Análisis a» = hoy</label><button type="button" id="btnGhSave" class="btn-acc">Guardar en GitHub</button><button type="button" id="btnDl">Descargar ${esc(cur._t)}.json</button>`:`<button type="button" id="btnDl" class="btn-acc">Descargar ${esc(cur._t)}.json</button><button type="button" id="btnGhSetup">Guardar directamente en GitHub…</button>`}<button type="button" id="btnDiscard">Descartar</button></div>`:"";
  el.hidden=!cur._draft;
}
function repoUrl(){ const h=location.hostname, m=/^([^.]+)\.github\.io$/.exec(h); const seg=location.pathname.split("/").filter(Boolean)[0];
  return m&&seg?`https://github.com/${m[1]}/${seg}`:"https://github.com/infomercadosgbx/valorador-companias"; }
function addCoModal(){
  const u=repoUrl()+"/actions/workflows/anadir-compania.yml";
  $("modal").innerHTML=`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><div class="eyebrow">Alta de compañía</div><h2 id="mTitle">Añadir una compañía</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <p style="margin:0">La lista de compañías vive en GitHub, así que el alta la hace el robot. Tarda unos 3 minutos.</p>
    <ol class="steps" style="list-style:decimal;padding-left:20px">
      <li style="display:list-item">Abre <a href="${esc(u)}" target="_blank" rel="noopener"><b>Añadir compañía</b> en GitHub Actions</a>.</li>
      <li style="display:list-item">Pulsa <b>Run workflow</b> y escribe el <b>ticker</b> (por ejemplo MSFT). El nombre y el color son opcionales: si los dejas vacíos se toman de la SEC y del logo.</li>
      <li style="display:list-item">Pulsa el botón verde <b>Run workflow</b>. Cuando el círculo se ponga verde, recarga esta página.</li>
    </ol>
    <p class="note" style="margin:0">El robot comprueba el ticker en la lista oficial de la SEC, descarga sus cifras, precio, logo y segmentos, y prepara el DCF con los datos reales de los últimos 12 meses. Las compañías extranjeras que presentan 20-F (normalmente IFRS) todavía no están soportadas: el robot lo indica y no añade nada. Si algo falla, se abre un Issue en GitHub.</p>
    <div><a class="btn-acc" href="${esc(u)}" target="_blank" rel="noopener" style="display:inline-block;padding:8px 14px;border-radius:6px;text-decoration:none;font-weight:600">Abrir «Añadir compañía» en GitHub</a></div>`;
  $("overlay").hidden=false; setTimeout(()=>{const b=$("modal").querySelector("[data-close]"); if(b) b.focus();},0);
}
function repoUploadUrl(){ const h=location.hostname, m=/^([^.]+)\.github\.io$/.exec(h); const seg=location.pathname.split("/").filter(Boolean)[0];
  return m&&seg?`https://github.com/${m[1]}/${seg}/upload/main/analysis`:null; }
function downloadAnalysis(c){
  const blob=new Blob([JSON.stringify(exportAnalysis(c),null,1)+"\n"],{type:"application/json"});
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=c._t+".json"; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},500);
  const up=repoUploadUrl();
  toast(up?"Descargado. Súbelo a la carpeta analysis/ de GitHub":"Descargado: súbelo a la carpeta analysis/ del repositorio");
  if(up) setTimeout(()=>window.open(up,"_blank","noopener"),600);
}
function discardDraft(){ lsSet(DRAFT(cur._t),null); const t=cur._t; const c=buildCompany(cur._co,cur._base,cur._data,cur._manual); store.companies[t]=c; cur=c; renderHeader(); renderTab(); toast("Borrador descartado"); }
const REFRESH={busy:false};
function closeModal(){ $("overlay").hidden=true; $("modal").innerHTML=""; $("modal").className="modal"; if(typeof AGCH!=="undefined") AGCH.splice(0).forEach(c=>{ try{c.destroy();}catch(e){} }); }

const TABS=[
 {id:"overview",label:"Resumen",c:"--tcx",title:"Visión general",desc:"La tesis en una línea, los datos clave, la puntuación por área y lo que viene."},
 {id:"business",label:"Negocio",c:"--tcx",title:"Negocio",desc:"Cómo gana dinero, quiénes son sus clientes, la calidad del negocio y en qué fase de vida está."},
 {id:"financial",label:"Finanzas",c:"--tcx",title:"Resumen financiero",desc:"Evolución de ingresos, márgenes, caja, inversión y deuda."},
 {id:"moat",label:"Ventaja competitiva",c:"--tcx",title:"Ventaja competitiva (foso o MOAT)",desc:"De dónde viene su ventaja, cuánto dura y quién la amenaza."},
 {id:"growth",label:"Crecimiento",c:"--tcx",title:"Crecimiento",desc:"Ritmo actual, motores de crecimiento y lo que proyecta el modelo."},
 {id:"management",label:"Directiva",c:"--tcx",title:"Equipo directivo",desc:"Quién dirige, cuánto controla y cómo usa la caja."},
 {id:"risk",label:"Riesgos",c:"--tcx",title:"Riesgos",desc:"Probabilidad e impacto de cada riesgo, de 1 a 5. La severidad es el producto."},
 {id:"valuation",label:"Valoración",c:"--tcx",title:"Valoración",desc:"DCF, escenarios, múltiplos y consenso. Cambia cualquier supuesto y todo se recalcula."},
 {id:"verdict",label:"Veredicto",c:"--tcx",title:"Veredicto",desc:"Puntuación global, recomendación y niveles de precio."},
 {id:"sources",label:"Fuentes",c:"--tcx",title:"Fuentes y documentación",desc:"Web de la compañía, relación con inversores, formularios de la SEC, resultados trimestrales, informes anuales y las fuentes usadas en este análisis."}
];

/* ================= UTILIDADES ================= */
const $=id=>document.getElementById(id);
const fin=v=>typeof v==="number"&&Number.isFinite(v);
const nf=(v,d=0)=>fin(v)?v.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}).replace(/[,.]/g,c=>c===","?".":","):"–";
const pct=(v,d=1)=>fin(v)?nf(v,d)+"%":"–";
const ccy=()=>{ const c=(cur&&cur.meta&&cur.meta.ccy)||"USD"; return c==="USD"?"$":c==="EUR"?"€":c; };
const money=v=>fin(v)?nf(v,2)+" "+ccy():"–";
const big=m=>!fin(m)?"–":Math.abs(m)>=1e6?nf(m/1e6,2)+" billones "+ccy():Math.abs(m)>=10000?nf(m/1000,1)+" mil M"+ccy():nf(m,0)+" M"+ccy();
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const avg=a=>{const f=a.filter(fin);return f.length?f.reduce((x,y)=>x+y,0)/f.length:NaN;};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const lc=s=>/^[A-Z]{2}/.test(s||"")?s:(s||"").charAt(0).toLowerCase()+(s||"").slice(1);
const para=s=>String(s||"").split(/\n+/).filter(Boolean).map(l=>`<p>${esc(l)}</p>`).join("");
function get(p,o=cur){return p.split(".").reduce((x,k)=>x==null?x:x[k],o);}
function setPath(o,p,v){const ks=p.split(".");let x=o;for(let i=0;i<ks.length-1;i++){if(x[ks[i]]==null)x[ks[i]]=/^\d+$/.test(ks[i+1])?[]:{};x=x[ks[i]];}x[ks[ks.length-1]]=v;}
/* ================= Guardar en GitHub (token personal solo en este navegador) ================= */
const ghToken=()=>lsGet("valorador.ghtoken")||"";
function ghRepo(){ const m=/github\.com\/([^/]+)\/([^/]+)/.exec(repoUrl()); return m?{o:m[1],r:m[2]}:null; }
async function gh(path,opt={}){ const t=ghToken(); const r=await fetch("https://api.github.com"+path,{...opt,headers:{"Accept":"application/vnd.github+json","Authorization":"Bearer "+t,"X-GitHub-Api-Version":"2022-11-28",...(opt.headers||{})}});
  let j=null; try{ j=await r.json(); }catch(e){} return {ok:r.ok,status:r.status,j}; }
function ghErr(st,j){ return st===401?"GitHub no acepta el token (caducado o mal copiado).":st===403?"El token no tiene permiso de escritura en este repositorio (Contents: Read and write).":st===404?"El token no tiene acceso a este repositorio o el archivo no existe.":st===409?"Hay un cambio más reciente en GitHub. Recarga la página y vuelve a guardar.":st===422?"GitHub rechaza el contenido: "+((j&&j.message)||""):"Error de GitHub ("+st+"): "+((j&&j.message)||"sin detalle"); }
function ghBoxHtml(){ const R=ghRepo(); const t=ghToken();
  return t?`<p class="note" style="margin:0">Conectado a <b>${esc(R?R.o+"/"+R.r:"")}</b> con un token guardado solo en este navegador (…${esc(t.slice(-4))}). En la franja de cambios aparece «Guardar en GitHub».</p>
    <div class="toolbar"><button type="button" id="btnGhTest">Probar conexión</button><button type="button" id="btnGhForget">Olvidar el token</button><span class="saved" id="ghMsg"></span></div>`
  :`<p class="note" style="margin:0">Una sola vez: crea un token en GitHub con permiso solo sobre este repositorio y pégalo aquí. Se guarda únicamente en este navegador (no en la web ni en el repositorio).</p>
    <ol class="note" style="margin:4px 0;padding-left:18px"><li>Abre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → nuevo token (fine-grained)</a>. Nombre: «Valorador». Caducidad: la que prefieras (hasta 1 año).</li>
      <li><b>Repository access</b> → <i>Only select repositories</i> → <b>${esc(R?R.r:"valorador-companias")}</b>.</li>
      <li><b>Permissions</b> → <b>Contents</b>: <i>Read and write</i> y <b>Actions</b>: <i>Read and write</i> (esta última, para el botón «Actualizar resultados» del informe de resultados). Pulsa <b>Generate token</b> y copia el código (empieza por github_pat_).</li></ol>
    <div class="toolbar"><input type="password" id="ghTok" placeholder="github_pat_…" autocomplete="off" style="flex:1;min-width:220px"><button type="button" id="btnGhSaveTok" class="btn-acc">Conectar</button><span class="saved" id="ghMsg"></span></div>`; }
function renderGhBox(){ const el=$("ghBox"); if(el) el.innerHTML=ghBoxHtml(); }
async function ghTest(){ const R=ghRepo(), msg=$("ghMsg"); if(!R){ if(msg) msg.textContent="No se reconoce el repositorio."; return false; }
  const r=await gh(`/repos/${R.o}/${R.r}`); const ok=r.ok&&r.j&&r.j.permissions&&r.j.permissions.push!==false;
  if(msg) msg.textContent=r.ok?(ok?"Conexión correcta: puede guardar.":"Conecta, pero sin permiso de escritura."):ghErr(r.status,r.j); return r.ok; }
function hoyEs(){ const d=new Date(); return `${d.getDate()}-${MESES[d.getMonth()]}-${d.getFullYear()}`; }
async function ghSave(){
  const R=ghRepo(); if(!R||!ghToken()) return; const btn=$("btnGhSave"); if(btn){ btn.disabled=true; btn.textContent="Guardando…"; }
  try{
    if($("ghAsOf")&&$("ghAsOf").checked) cur.meta.asOf=hoyEs();
    const path=`analysis/${cur._t}.json`, url=`/repos/${R.o}/${R.r}/contents/${path}`;
    const g=await gh(url+"?ref=main"); if(!g.ok&&g.status!==404) throw new Error(ghErr(g.status,g.j));
    /* solo se suben los campos cambiados en esta pantalla, encima de la versión actual de GitHub:
       así un borrador abierto con una versión antigua no pisa lo que otros (o el robot) hayan añadido después */
    const dif=draftDiff(cur,1e9)||[];
    let obj=exportAnalysis(cur);
    if(g.ok&&g.j&&g.j.content){ try{
      const raw=new TextDecoder().decode(Uint8Array.from(atob(g.j.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0)));
      const remote=JSON.parse(raw), now=exportAnalysis(cur);
      dif.forEach(d=>{ const ks=d.p.split("."); let o=remote; for(let i=0;i<ks.length-1;i++){ if(o[ks[i]]==null||typeof o[ks[i]]!=="object") o[ks[i]]={}; o=o[ks[i]]; }
        let v=now; for(const k of ks){ v=v==null?undefined:v[k]; } const last=ks.at(-1); if(v===undefined) delete o[last]; else o[last]=clone(v); });
      if(cur.meta&&cur.meta.asOf){ remote.meta=remote.meta||{}; remote.meta.asOf=cur.meta.asOf; }
      obj=remote;
    }catch(e){ /* si no se puede leer la versión remota, se sube el análisis completo */ } }
    const txt=JSON.stringify(obj,null,1)+"\n";
    const bytes=new TextEncoder().encode(txt); let bin=""; for(let i=0;i<bytes.length;i+=8192) bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192)); const b64=btoa(bin);
    const msg=`Análisis: ${cur._t} desde la web (${dif.length} ${dif.length===1?"cambio":"cambios"})`;
    const r=await gh(url,{method:"PUT",body:JSON.stringify({message:msg,content:b64,branch:"main",...(g.ok&&g.j&&g.j.sha?{sha:g.j.sha}:{})})});
    if(!r.ok) throw new Error(ghErr(r.status,r.j));
    lsSet(DRAFT(cur._t),null); cur._base=clone(obj); cur._draft=false; cur._draftBase=null;
    if(cur._propApplied&&cur._prop){ try{ await propDeleteRemote(cur._t); }catch(e){} cur._prop=null; cur._propApplied=false; }
    renderHeader(); renderDraft();
    toast("Guardado en GitHub. La web publicada se actualiza en 1–2 minutos.");
  }catch(e){ toast(e.message||String(e)); if(btn){ btn.disabled=false; btn.textContent="Guardar en GitHub"; } alertBox(e.message||String(e)); }
}
function alertBox(t){ const el=$("draftBar"); if(!el) return; let n=el.querySelector(".gherr"); if(!n){ n=document.createElement("div"); n.className="gherr note"; n.style.cssText="flex-basis:100%;color:var(--critText)"; el.appendChild(n); } n.textContent=t; }
function toast(t){const el=$("toast");el.textContent=t;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,1900);}

/* campos: lectura o edición */
const tx=(p,o={})=>EDIT?`<textarea class="ed" data-p="${p}" rows="${o.rows||3}" placeholder="${esc(o.ph||"")}">${esc(get(p)??"")}</textarea>`
  :(get(p)?`<div class="${o.cls||"prose"}">${para(get(p))}</div>`:`<p class="empty">${o.ph||"Sin datos. Pulsa «Editar» para rellenarlo."}</p>`);
const ln=(p,o={})=>EDIT?`<input type="text" class="ed" data-p="${p}" value="${esc(get(p)??"")}" placeholder="${esc(o.ph||"")}" aria-label="${esc(o.ph||p)}">`:esc(get(p)||"—");
const nm=(p,o={})=>EDIT?`<input type="number" class="ed num" step="${o.step||"any"}" data-k="num" data-p="${p}" value="${fin(get(p))?get(p):""}" aria-label="${esc(o.lab||"valor")}">`:(fin(get(p))?nf(get(p),o.d??0):"–");
const pips=v=>{v=fin(v)?v:0;let h='<span class="pips" aria-label="'+nf(v,1)+' de 5">';for(let i=1;i<=5;i++)h+=`<span class="pip ${v>=i?"on":v>=i-.5?"half":""}"></span>`;return h+"</span>";};
const sc=(p,max=5)=>EDIT?`<span class="rng"><input type="range" min="${max===5?0:1}" max="${max}" step="${max===5?0.5:1}" data-k="num" data-p="${p}" value="${get(p)??0}" aria-label="Puntuación"><output>${nf(get(p)??0,1)}</output></span>`:pips(get(p));
const ls=p=>EDIT?`<textarea class="ed" data-k="list" data-p="${p}" rows="5" placeholder="Una idea por línea">${esc((get(p)||[]).join("\n"))}</textarea>`
  :`<ul class="bul">${(get(p)||[]).map(x=>`<li>${esc(x)}</li>`).join("")||'<li class="empty">Sin datos</li>'}</ul>`;
const sel=(p,opts,num)=>EDIT?`<select class="ed" data-p="${p}" ${num?'data-k="num"':""} aria-label="Selección">${opts.map((o,i)=>`<option value="${num?i:esc(o)}" ${(num?i===get(p):o===get(p))?"selected":""}>${esc(o)}</option>`).join("")}</select>`:esc(num?opts[get(p)]:get(p)||"—");
const add=(p,tpl,lab)=>EDIT?`<button type="button" class="add" data-add="${p}" data-tpl="${tpl}">+ ${lab||"Añadir"}</button>`:"";
const del=(p,i)=>EDIT?`<button type="button" class="x" data-del="${p}" data-i="${i}" aria-label="Eliminar">×</button>`:"";
const arr=p=>get(p)||[];

/* ================= CÁLCULOS ================= */
function valuation(c){
  const s=c.v; const ok=s.shares>0&&s.price>0&&(s.method==="exit"||s.wacc>s.tg);
  if(!ok) return {ok:false,w:NaN,base:null,sc:null,ig:NaN};
  const base=dcf(s), scn=scenarios(s); return {ok:true,base,sc:scn,w:scn.w,ig:impliedGrowth(s)};
}
const SEV=[{max:4,n:"Baja",c:"--good"},{max:9,n:"Media",c:"--warn"},{max:15,n:"Alta",c:"--serious"},{max:25,n:"Crítica",c:"--crit"}];
const sevOf=x=>SEV.find(s=>x<=s.max)||SEV[3];
function scorecard(c,vz){
  vz=vz||valuation(c);
  const bq=avg(c.business.quality.map(q=>+q.s));
  const ms=c.moat.sources.map(x=>+x.s).filter(fin); const moat=ms.length?(Math.max(...ms)+avg(ms))/2:NaN;
  const gr=+c.growth.score; const mg=avg(c.mgmt.scores.map(x=>+x.s));
  const pis=c.risks.map(r=>(+r.p)*(+r.i)).filter(fin); const rk=pis.length?clamp(5-avg(pis)/5,0,5):NaN;
  const up=vz.w/c.v.price-1; const vs=fin(up)?clamp(2.5+up*5,0,5):NaN;
  const dims=[{n:"Negocio",s:bq,w:20,tab:"business"},{n:"MOAT",s:moat,w:20,tab:"moat"},{n:"Crecimiento",s:gr,w:15,tab:"growth"},{n:"Directiva",s:mg,w:10,tab:"management"},{n:"Riesgo",s:rk,w:15,tab:"risk"},{n:"Valoración",s:vs,w:20,tab:"valuation"}];
  const ok=dims.filter(d=>fin(d.s)); const tw=ok.reduce((a,d)=>a+d.w,0);
  const total=tw?ok.reduce((a,d)=>a+d.s/5*d.w,0)/tw*100:NaN;
  let sug="—"; if(fin(total)){ if(total<50) sug="Evitar"; else if(up>=0.25&&total>=65) sug="Comprar"; else if(up>=0.10) sug="Acumular"; else if(up>=-0.10) sug="Mantener"; else sug="Reducir"; }
  return {dims,total,up,sug,riskAvg:avg(pis)};
}
const RATINGS=["Comprar","Acumular","Mantener","Reducir","Vender","Evitar"];
function ratingPill(r){const good=["Comprar","Acumular"].includes(r), bad=["Reducir","Vender","Evitar"].includes(r);
  return `<span class="pill ${good?"up":bad?"down":r==="Mantener"?"mid":"neutral"}">${good?"▲":bad?"▼":"●"} ${esc(r)}</span>`;}
function upPill(v,p){const u=v/p-1; if(!fin(u)) return `<span class="pill neutral">–</span>`;
  return `<span class="pill ${u>=0?"up":"down"}">${u>=0?"▲ +":"▼ "}${nf(u*100,1)}% vs cotización</span>`;}

/* ================= GRÁFICOS ================= */
let charts=[];
const V=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const CAT=()=>["--c1","--c2","--c3","--c4","--c5","--c6","--c7","--c8"].map(V);
const tcol=()=>V(TABS.find(t=>t.id===TAB).c);
function alpha(hex,a){const h=hex.replace("#","");if(h.length!==6)return hex;const n=parseInt(h,16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
function killCharts(){charts.forEach(c=>c.destroy());charts=[];}
/* colores con significado: el mismo concepto, el mismo color en toda la web */
const KCOL=[[/^(ingresos|ventas|revenue)\b|ingresos esperados|^total$/i,"--k-rev"],[/margen bruto|^bruto|beneficio bruto/i,"--k-gross"],[/ebitda/i,"--k-ebitda"],
  [/beneficio operativo|margen operativo|margen beneficio operativo|^operativo/i,"--k-op"],[/beneficio neto|margen neto|^neto/i,"--k-ni"],
  [/caja operativa/i,"--k-ocf"],[/flujo de caja libre|^fcf|margen de fcf|fcf generado|fcf después/i,"--k-fcf"],[/^capex/i,"--k-capex"],
  [/^deuda neta|^deuda\b/i,"--k-debt"],[/^caja\b|caja e inversiones/i,"--k-cash"],[/pago en acciones/i,"--k-sbc"],[/^recompras/i,"--k-buy"],[/^dividendos/i,"--k-div"],
  [/^(gasto en )?i\+d|^tecnología/i,"--k-rd"]];
function kcol(label){ const l=String(label||"").trim(); if(/ \/ /.test(l)) return null; for(const [re,t] of KCOL){ if(re.test(l)){ const c=V(t); return c||null; } } return null; }
const semanticPlugin={id:"semantic",beforeUpdate(ch){ if(ch.options.plugins&&ch.options.plugins.semantic===false) return;
  (ch.data.datasets||[]).forEach(ds=>{ if(ds._keep||Array.isArray(ds.backgroundColor)) return; const c=kcol(ds.label); if(!c) return;
    const t=ds.type||ch.config.type; const soft=typeof ds.backgroundColor==="string"&&/rgba\(.*,0?\.\d+\)$/.test(ds.backgroundColor);
    if(t==="line"){ if(!ds.borderDash||!ds.borderDash.length||true){ ds.borderColor=c; ds.backgroundColor=soft?alpha(c,.12):c; ds.pointBackgroundColor=c; ds.pointBorderColor=c; } }
    else { ds.backgroundColor=soft?alpha(c,.45):c; ds.borderColor=c; } }); }};
/* el valor del último dato, rotulado al final de cada línea (gráficos de líneas con pocas series) */
const lastLabelPlugin={id:"lastLabel",afterDatasetsDraw(ch){ const o=ch.options.plugins&&ch.options.plugins.lastLabel; if(o===false) return;
  if(ch.config.type!=="line"||ch.options.scales&&ch.options.scales.x&&ch.options.scales.x.type==="linear") return;
  const sets=ch.data.datasets.map((d,i)=>[d,i]).filter(([d,i])=>!d.hidden&&!(d.borderDash&&d.borderDash.length)&&ch.isDatasetVisible(i)&&(d.type||"line")==="line");
  if(!sets.length||sets.length>3) return; const ctx=ch.ctx, ys=ch.scales[sets[0][0].yAxisID||"y"]; if(!ys) return;
  ctx.save(); ctx.font=`600 11px ${Chart.defaults.font.family}`; ctx.textBaseline="middle"; const used=[];
  sets.forEach(([d,i])=>{ const meta=ch.getDatasetMeta(i); let k=d.data.length-1; while(k>=0&&!fin(typeof d.data[k]==="object"&&d.data[k]?d.data[k].y:d.data[k])) k--; if(k<0) return;
    const pt=meta.data[k]; if(!pt) return; const sc=ch.scales[d.yAxisID||"y"]; const raw=typeof d.data[k]==="object"?d.data[k].y:d.data[k];
    const cb=sc&&sc.options.ticks&&sc.options.ticks.callback; let txt; try{ txt=cb?cb.call(sc,raw,0,[]):nf(raw,1); }catch(e){ txt=nf(raw,1); }
    if(typeof txt!=="string"||!txt) txt=nf(raw,1); if(/^-?\d+$/.test(txt.replace(/\./g,""))&&Math.abs(raw)<100) txt=nf(raw,1)+(String(cb?cb.call(sc,1,0,[]):"").replace(/[\d.,\s−-]/g,"")||"");
    let y=pt.y; while(used.some(u=>Math.abs(u-y)<12)) y+=12; used.push(y);
    ctx.fillStyle=d.borderColor||V("--ink"); ctx.fillText(txt,pt.x+7,y); });
  ctx.restore(); }};
function setDefaults(){ if(!window.Chart) return; const D=Chart.defaults;
  if(!window._plugReg){ try{ Chart.register(semanticPlugin,lastLabelPlugin); }catch(e){} window._plugReg=true; }
  D.font.family=getComputedStyle(document.body).fontFamily; D.font.size=11.5; D.color=V("--muted"); D.borderColor=V("--grid");
  D.maintainAspectRatio=false; D.animation=false; D.resizeDelay=0;
  /* nitidez: en pantallas 1x el lienzo se dibuja al doble y se reduce, para que leyendas y ejes no se vean pixelados */
  D.devicePixelRatio=Math.max(2,window.devicePixelRatio||1);
  D.plugins.legend.labels.usePointStyle=true; D.plugins.legend.labels.boxWidth=8; D.plugins.legend.labels.boxHeight=8; D.plugins.legend.labels.color=V("--ink2"); D.plugins.legend.labels.font={size:12,weight:"500"};
  D.plugins.tooltip.backgroundColor=V("--ink"); D.plugins.tooltip.titleColor=V("--bg"); D.plugins.tooltip.bodyColor=V("--bg"); D.plugins.tooltip.padding=8; D.plugins.tooltip.cornerRadius=6; D.plugins.tooltip.boxPadding=4;
  D.elements.bar.borderRadius=4; D.elements.bar.borderSkipped="start"; D.elements.line.borderWidth=2; D.elements.point.radius=0; D.elements.point.hoverRadius=5; D.elements.point.hitRadius=10; D.interaction={mode:"index",intersect:false}; D.layout={padding:{right:44}};
  D.datasets.bar.maxBarThickness=34; D.datasets.bar.categoryPercentage=.72; D.datasets.bar.barPercentage=.9; }
/* espacio entre la leyenda de arriba y el gráfico */
const LEGEND_GAP={id:"legendGap",beforeInit(ch){ const L=ch.legend; if(!L||!L.fit||L._gap) return; const f=L.fit; L._gap=true;
  L.fit=function(){ f.call(this); if(this.options&&this.options.display!==false&&this.options.position==="top") this.height+=14; }; }};
function mk(id,cfg){const el=$(id); if(!el||!window.Chart) return; try{cfg.plugins=(cfg.plugins||[]).concat(LEGEND_GAP); charts.push(new Chart(el,cfg));}catch(e){console.error(e);}}
const legend=n=>({display:n>1,position:"top",align:"start"});
/* enlace a la fuente oficial de un elemento ({u, f: fecha, fu: texto del enlace}) */
function itemSrc(x,sep){ if(!x||!okUrl(x.u)) return ""; const dom=String(x.u).replace(/^https?:\/\/(www\.)?/,"").split("/")[0];
  const a=`<a class="src" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.fu||dom)} ↗</a>${x.f?` · ${esc(x.f)}`:""}`;
  return sep?`${sep}<span class="isrc">${a}</span>`:`<div class="isrc">${a}</div>`; }
function axisY(o={}){return {beginAtZero:o.zero!==false,grid:{color:alpha(V("--grid"),.6)||V("--grid"),drawTicks:false},border:{display:false},ticks:{callback:v=>nf(v,o.d??0)+(o.suf||""),maxTicksLimit:6},title:o.t?{display:true,text:o.t,color:V("--muted")}:undefined,min:o.min,max:o.max};}
const axisX={grid:{display:false},border:{color:V("--line")}};
function finScale(){const all=[...cur.fin.rev,...(cur.fin.capex||[])].filter(fin);const mx=all.length?Math.max(...all.map(Math.abs)):0;
  return mx>=20000?{d:1000,u:"mil M"+ccy()}:{d:1,u:"M"+ccy()};}
const sc1=(a,d)=>(a||[]).map(v=>fin(v)?v/d:null);
const tipU=(u,dec=1)=>({callbacks:{label:ctx=>`${ctx.dataset.label?ctx.dataset.label+": ":""}${nf(ctx.parsed.y??ctx.parsed.x??ctx.parsed.r,dec)} ${u}`}});

/* ================= RENDER GENERAL ================= */
function renderHeader(){
  $("hdrName").textContent=cur.meta.name||"Sin nombre";
  $("hdrSector").textContent=[cur.meta.sector,cur.meta.hq].filter(Boolean).join(" · ")||"Valorador de compañías";
  const vz=valuation(cur), s=scorecard(cur,vz), mcap=cur.v.price*cur.v.shares;
  $("hdrRow").innerHTML=`${cur.meta.ticker?`<span class="tick">${esc(cur.meta.ticker)}</span>`:""}${(cur.verdict.rating?ratingPill(cur.verdict.rating):`<span class="pill neutral">Sin recomendación</span>`)}
    <span class="pill neutral">Puntuación ${nf(s.total,0)}/100</span>${fin(vz.w)?upPill(vz.w,cur.v.price).replace("vs cotización","de potencial"):""}`;
  const P=cur._data&&cur._data.precio, ref=cur._data&&cur._data.referencia_fecha_datos, px=cur.v.price;
  const day=dayPct(cur);
  const lo=cur.v.lo52, hi=cur.v.hi52, pos=fin(lo)&&fin(hi)&&hi>lo&&fin(px)?Math.min(100,Math.max(0,(px-lo)/(hi-lo)*100)):NaN;
  $("priceBox").innerHTML=`<span class="eyebrow">Cotización ${cur._live?liveTag(cur):P?srcTag(P):""}</span>
    <div class="pxrow"><span class="px">${money(px)}</span>${fin(day)?`<span class="daychg ${day>=0?"up":"dn"}" title="${cur._live&&LIVE.estado==="vivo"?"Variación en la sesión de hoy":"Variación en la última sesión"}">${day>=0?"▲":"▼"} ${nf(Math.abs(day),1)}%</span>`:""}</div>
    ${fin(pos)?`<div class="r52" title="Rango de 52 semanas"><span class="lab">52 semanas</span><span class="v">${nf(lo,2)}</span><span class="bar"><i style="left:${pos.toFixed(1)}%"></i></span><span class="v">${nf(hi,2)}</span></div>
      <span class="note">${pos<5?"En mínimos del año":pos>95?"En máximos del año":`+${nf((px/lo-1)*100,0)}% desde el mínimo · ${nf((px/hi-1)*100,0)}% desde el máximo`}</span>`:""}
    <span class="note">Capitalización <b>${big(mcap)}</b></span>`;
  const E=proxRes(cur);
  const days=E&&E.fecha?Math.round((Date.parse(E.fecha+"T00:00:00Z")-Date.parse(new Date().toISOString().slice(0,10)+"T00:00:00Z"))/864e5):NaN;
  const dow=E&&E.fecha?["dom","lun","mar","mié","jue","vie","sáb"][new Date(E.fecha+"T12:00:00Z").getUTCDay()]:"";
  const nx=E&&E.fecha?`<span class="hs-k">Próximos resultados</span> <b>${dow} ${esc(fecha(E.fecha))}</b>${E.hora?` · ${esc(E.hora)}`:""}${fin(days)&&days>=0?` <span class="soon${days<=7?" hot":""}">${days===0?"hoy":days===1?"mañana":`en ${days} días`}</span>`:""}${E.fuente==="analisis"?` <span class="note" title="Finnhub da ${esc(fecha(E.finnhub||""))}">· según tu análisis</span>`:""}`
    :cur.meta.nextEarnings?`<span class="hs-k">Próximos resultados</span> <b>${esc(cur.meta.nextEarnings)}</b> <span class="note">· según tu análisis</span>`:`<span class="note">Sin fecha de próximos resultados</span>`;
  const RP=repasoInfo(cur), rp=RP.iso?` · <span title="Repaso a fondo semanal: webs oficiales, prensa y mercado">repaso a fondo ${RP.days<=0?"hoy":RP.days===1?"ayer":`hace ${RP.days} días`}</span>`:RP.dia?` · repaso a fondo los ${esc(RP.dia)}`:"";
  $("hdrStrip").innerHTML=`<div class="hs-l">🗓 ${nx}</div><div class="hs-r note">${ref?`Cifras SEC hasta ${esc(fecha(ref))}`:"Sin datos de la SEC"}${cur._data&&cur._data.generado?` · datos actualizados ${esc(ago(cur._data.generado))}`:""}${rp}</div>`;
  applyBrand(cur); { const b=brandOf(cur), el=$("hdrMono"); el.className="mono"+(b.logo?" logo":""); el.style.background=b.logo?"":b.color; el.style.color=b.logo?"":b.ink; el.innerHTML=monoInner(b); }
  const n=Object.keys(store.companies).length, sym=symOf(cur);
  $("btnSwitch").innerHTML=`${monoHtml(cur,"sm")}<span class="nm">${esc(cur.meta.name||"Sin nombre")}</span>${sym?`<small>${esc(sym)}</small>`:""}<span class="ct">${n} ${n===1?"compañía":"compañías"} ▾</span><kbd>Ctrl K</kbd>`;
  const favs=Object.entries(store.companies).filter(([k,c])=>c.meta.fav);
  $("favPills").innerHTML=favs.map(([k,c])=>`<button type="button" class="copill" data-co="${esc(k)}" aria-pressed="${k===store.current}" title="Favorita">${monoHtml(c,"xs")} ${esc(c.meta.name||"Sin nombre")}${symOf(c)?`<small>${esc(symOf(c))}</small>`:""}</button>`).join("")
    ||"";
  $("favPills").hidden=true;   /* las favoritas viven en el menú principal (casa → Favoritas) */
  if(!$("picker").hidden) renderPicker();
  renderWarnings(); renderDraft();
}
/* --- identidad corporativa --- */
function hashHue(t){let h=0;for(const ch of String(t||"x")) h=(h*31+ch.charCodeAt(0))%360;return h;}
function brandOf(c){ const b=(c.meta&&c.meta.brand)||{}; const name=(c.meta&&c.meta.name)||"";
  const words=name.replace(/[^\p{L}\p{N} ]/gu,"").split(/\s+/).filter(Boolean);
  const auto=words.length>1?(words[0][0]+words[1][0]):(name.slice(0,2));
  const color=/^#[0-9a-f]{6}$/i.test(b.color||"")?b.color:`hsl(${hashHue(name)} 55% 42%)`;
  const logo=(c._data&&c._data.perfil&&c._data.perfil.logo)||(c._co&&c._co.logo)||"";
  return {color,mono:(b.mono||auto||"?").slice(0,3).toUpperCase(),ink:inkOn(color),logo}; }
function inkOn(col){ const m=/^#([0-9a-f]{6})$/i.exec(col); if(!m) return "#ffffff"; const n=parseInt(m[1],16);
  const lin=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}; const L=0.2126*lin(n>>16&255)+0.7152*lin(n>>8&255)+0.0722*lin(n&255);
  return (1.05)/(L+0.05)>=4.5?"#ffffff":(L+0.05)/0.05>(1.05)/(L+0.05)?"#111111":"#ffffff"; }
function applyBrand(c){ const b=brandOf(c), r=document.documentElement.style; r.setProperty("--brand",b.color); r.setProperty("--brand-ink",b.ink); }
const monoInner=b=>b.logo?`<img src="${esc(b.logo)}" alt="" loading="lazy" onerror="const m=this.parentNode;m.classList.remove('logo');m.style.background='${b.color}';m.style.color='${b.ink}';this.remove()"><b>${esc(b.mono)}</b>`:`<b>${esc(b.mono)}</b>`;
const monoHtml=(c,cls)=>{const b=brandOf(c);return `<span class="mono ${cls||""}${b.logo?" logo":""}" style="${b.logo?"":`background:${b.color};color:${b.ink}`}" aria-hidden="true">${monoInner(b)}</span>`;};
const symOf=c=>(((c.meta&&c.meta.ticker)||"").split(":").pop()||"").trim().toUpperCase();
function ago(iso){const d=new Date(iso); if(isNaN(d)) return ""; const m=Math.round((Date.now()-d)/60000);
  if(m<1) return "ahora mismo"; if(m<60) return `hace ${m} min`; const h=Math.round(m/60); if(h<24) return `hace ${h} h`; const dd=Math.round(h/24); return dd<30?`hace ${dd} ${dd===1?"día":"días"}`:d.toLocaleDateString("es-ES");}

/* ================= SELECTOR ================= */
let pickSort="name", pickQ="", pickIdx=0, pickRows=[];
try{pickSort=localStorage.getItem("valorador.sort")||"name";}catch(e){}
function coStats(id){const c=store.companies[id]; let w=NaN,score=NaN; try{const vz=valuation(c); w=vz.w; score=scorecard(c,vz).total;}catch(e){} return {id,c,w,up:w/c.v.price-1,score};}
function pickList(){
  const q=pickQ.trim().toLowerCase();
  const L=Object.keys(store.companies).map(coStats).filter(x=>!q||[x.c.meta.name,x.c.meta.ticker,x.c.meta.sector].join(" ").toLowerCase().includes(q));
  const by={name:(a,b)=>(a.c.meta.name||"").localeCompare(b.c.meta.name||"","es"),up:(a,b)=>(fin(b.up)?b.up:-9)-(fin(a.up)?a.up:-9),
    score:(a,b)=>(fin(b.score)?b.score:0)-(fin(a.score)?a.score:0),recent:(a,b)=>String((b.c._data||{}).referencia_fecha_datos||"").localeCompare(String((a.c._data||{}).referencia_fecha_datos||""))};
  return L.sort((a,b)=>((b.c.meta.fav?1:0)-(a.c.meta.fav?1:0))||by[pickSort](a,b));
}
function renderPicker(){
  pickRows=pickList(); if(pickIdx>=pickRows.length) pickIdx=Math.max(0,pickRows.length-1);
  document.querySelectorAll(".sorts button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.sort===pickSort));
  $("pickList").innerHTML=pickRows.length?pickRows.map((x,i)=>{const c=x.c;
    return `<div class="prow ${i===pickIdx?"act":""} ${x.id===store.current?"cur":""}" role="option" id="opt-${i}" aria-selected="${i===pickIdx}" data-pick="${esc(x.id)}">
      <button type="button" class="star" data-fav="${esc(x.id)}" aria-pressed="${!!c.meta.fav}" aria-label="${c.meta.fav?"Quitar de favoritas":"Marcar como favorita"}">★</button>
      <div style="min-width:0;display:flex;gap:10px;align-items:center">${monoHtml(c,"sm")}<div style="min-width:0"><div class="n">${esc(c.meta.name||"Sin nombre")}${symOf(c)?`<small>${esc(symOf(c))}</small>`:""}</div><div class="sct">${esc(c.meta.sector||"")}${c._data&&c._data.referencia_fecha_datos?" · SEC "+esc(fecha(c._data.referencia_fecha_datos)):""}${c._draft?" · borrador":""}</div></div></div>
      <div class="px">${fin(c.v.price)?nf(c.v.price,2)+" "+esc(c.meta.ccy||""):"–"}</div>
      <div class="meta">${fin(x.up)?`<span class="pill ${x.up>=0?"up":"down"}">${x.up>=0?"+":""}${nf(x.up*100,0)}%</span>`:""}<span class="note">${fin(x.score)?nf(x.score,0)+"/100":""} ${esc(c.verdict.rating||"")}</span></div>
    </div>`;}).join(""):`<p class="empty" style="padding:12px">Ninguna compañía coincide con «${esc(pickQ)}».</p>`;
  $("pickQ").setAttribute("aria-activedescendant",pickRows.length?"opt-"+pickIdx:"");
  const a=$("opt-"+pickIdx); if(a) a.scrollIntoView({block:"nearest"});
}
function openPicker(){ $("picker").hidden=false; $("btnSwitch").setAttribute("aria-expanded","true"); pickQ=""; $("pickQ").value="";
  pickRows=pickList(); pickIdx=Math.max(0,pickRows.findIndex(x=>x.id===store.current)); renderPicker(); setTimeout(()=>$("pickQ").focus(),0); }
function closePicker(focusBtn){ $("picker").hidden=true; $("btnSwitch").setAttribute("aria-expanded","false"); if(focusBtn) $("btnSwitch").focus(); }
function selectCo(id){ if(!store.companies[id]) return; if(WATCH) exitWatch(); store.current=id; cur=store.companies[id]; lsSet("valorador.actual",id); closePicker(); renderHeader(); renderTab(); syncUrl(); }
/* ===== Dirección de la página: #inicio, #seguimiento, #favoritas, #cartera, #ajustes o #TICKER/pestaña (p. ej. #AVGO/valoracion).
   Cada cambio de página deja una entrada en el historial, así «Atrás» del navegador vuelve al paso anterior. */
const TSLUG={overview:"resumen",business:"negocio",financial:"finanzas",moat:"moat",growth:"crecimiento",management:"directiva",risk:"riesgos",valuation:"valoracion",verdict:"veredicto",sources:"fuentes"};
const SLUGT=Object.fromEntries(Object.entries(TSLUG).map(([a,b])=>[b,a]));
const HOMEH={seguimiento:"lista",cartera:"cartera",inicio:"inicio",favoritas:"favoritas",ajustes:"ajustes"};
let NAVQUIET=false;
function curHash(){ return WATCH?(WVIEW==="lista"?"seguimiento":WVIEW):`${store.current}/${TSLUG[TAB]||TAB}`; }
function syncUrl(replace){ if(NAVQUIET||!store.current) return; const h="#"+curHash(); if(location.hash===h) return;
  try{ history[replace?"replaceState":"pushState"](null,"",h); }catch(e){} }
function applyHash(){ const h=decodeURIComponent((location.hash||"").slice(1)); NAVQUIET=true;
  try{ if(REPORT) exitReport();
    if(HOMEH[h]){ WVIEW=HOMEH[h]; WATCH=true; CEDIT=null; renderWatch(); window.scrollTo(0,0); return; }
    let [a,b]=h.split("/"), t=null, tab=a;
    if(b!==undefined){ t=a.toUpperCase(); tab=b; }
    else if(a&&store.companies[a.toUpperCase()]&&!SLUGT[a.toLowerCase()]&&!TABS.some(x=>x.id===a)){ t=a.toUpperCase(); tab=""; }
    tab=SLUGT[(tab||"").toLowerCase()]||tab||TAB||"overview";
    if(WATCH) exitWatch();
    if(t&&store.companies[t]&&t!==store.current){ store.current=t; cur=store.companies[t]; lsSet("valorador.actual",t); closePicker(); renderHeader(); }
    goTab(tab,false); window.scrollTo(0,0);
  } finally{ NAVQUIET=false; } }
$("btnSwitch").addEventListener("click",()=>$("picker").hidden?openPicker():closePicker());
$("pickQ").addEventListener("input",e=>{pickQ=e.target.value; pickIdx=0; renderPicker();});
$("pickQ").addEventListener("keydown",e=>{
  if(e.key==="ArrowDown"){e.preventDefault(); pickIdx=Math.min(pickRows.length-1,pickIdx+1); renderPicker();}
  else if(e.key==="ArrowUp"){e.preventDefault(); pickIdx=Math.max(0,pickIdx-1); renderPicker();}
  else if(e.key==="Enter"){e.preventDefault(); if(pickRows[pickIdx]) selectCo(pickRows[pickIdx].id);}
  else if(e.key==="Escape"){e.preventDefault(); closePicker(true);} });
document.querySelector(".sorts").addEventListener("click",e=>{const b=e.target.closest("[data-sort]"); if(!b) return; pickSort=b.dataset.sort; try{localStorage.setItem("valorador.sort",pickSort);}catch(_){} renderPicker(); $("pickQ").focus();});
$("pickList").addEventListener("click",e=>{const st=e.target.closest("[data-fav]"); if(st){e.stopPropagation(); const c=store.companies[st.dataset.fav]; c.meta.fav=!c.meta.fav; saveFavs(); renderHeader(); renderPicker(); return;}
  const r=e.target.closest("[data-pick]"); if(r) selectCo(r.dataset.pick);});
document.addEventListener("mousedown",e=>{ if(!$("picker").hidden&&!e.target.closest("#picker")&&!e.target.closest("#btnSwitch")) closePicker(); });
document.addEventListener("keydown",e=>{ const t=e.target, typing=/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
  if((e.key==="k"||e.key==="K")&&(e.ctrlKey||e.metaKey)){e.preventDefault(); $("picker").hidden?openPicker():closePicker(true);}
  else if(e.key==="/"&&!typing&&$("overlay").hidden){e.preventDefault(); openPicker();}
  else if(e.key==="Escape"&&!$("overlay").hidden&&!REFRESH.busy){closeModal();} });
function renderTabs(){
  $("tabs").innerHTML=TABS.map(t=>`<button type="button" class="tab" role="tab" id="tab-${t.id}" aria-selected="${t.id===TAB}" aria-controls="main" data-tab="${t.id}" style="--tc:var(${t.c})"><span class="dot"></span>${t.label}</button>`).join("");
}
function head(){const t=TABS.find(x=>x.id===TAB);
  return `<div class="editbar">Modo edición: cambia textos, puntuaciones y supuestos. Se guarda como borrador en este navegador; descárgalo para publicarlo en analysis/. Las cifras de la SEC no se editan.</div>
  <div class="tabhead"><span class="bar"></span><div><div class="eyebrow tc">${esc(cur.meta.name)} · ${t.label}</div><h2>${t.title}</h2><p>${t.desc}</p></div></div>`;}
let REPORT=false, WATCH=false, WVIEW="lista", WSORT=lsGet("valorador.wsort")||"pot", WASC=lsGet("valorador.wasc")==="1";
/* ================= CARTERA: posiciones guardadas solo en este navegador ================= */
const CKEY="valorador.cartera";
function carLoad(){ try{ const j=JSON.parse(lsGet(CKEY)||"{}"); return {posiciones:Array.isArray(j.posiciones)?j.posiciones:[],efectivo:+j.efectivo||0}; }catch(e){ return {posiciones:[],efectivo:0}; } }
function carSave(c){ lsSet(CKEY,JSON.stringify(c)); }
let CEDIT=null;
function carRows(){
  const C=carLoad(), W=Object.fromEntries(watchRows().map(r=>[r.k,r]));
  const rows=C.posiciones.map((p,i)=>{ const w=W[p.t]||null, px=w?w.price:NaN, n=+p.acciones||0, pm=+p.precio||0, val=fin(px)?px*n:NaN, cost=pm*n;
    return {i,t:p.t,w,name:w?w.name:p.t,n,pm,px,val,cost,pl:fin(val)?val-cost:NaN,plp:fin(val)&&cost>0?(val/cost-1)*100:NaN,day:w?w.day:NaN,
      dayAbs:w&&fin(w.day)&&fin(val)?val-val/(1+w.day/100):NaN,fv:w?w.fv:NaN,fvVal:w&&fin(w.fv)?w.fv*n:NaN,pot:w?w.pot:NaN,rating:w?w.rating:"",bb:w?w.bb:NaN,fecha:p.fecha||""}; });
  const tot=rows.reduce((a,r)=>a+(fin(r.val)?r.val:0),0);
  rows.forEach(r=>{ r.peso=tot>0&&fin(r.val)?r.val/tot*100:NaN; });
  return {C,rows,tot};
}
const HOMEV=[["inicio","Inicio","⌂"],["favoritas","Favoritas","★"],["lista","Lista de seguimiento","📋"],["cartera","Cartera","💼"]];
function homeNav(){ return `<div class="homenav" role="tablist">${HOMEV.map(([k,l,i])=>`<button type="button" role="tab" data-home="${k}" aria-selected="${WVIEW===k}">${i} ${l}</button>`).join("")}</div>`; }
function homeHead(t,p){ return `<div class="tabhead"><div><div class="eyebrow">Valorador</div><h2>${t}</h2>${p?`<p>${p}</p>`:""}</div></div>`; }
/* ================= MAPA DEL MERCADO (widget oficial de TradingView) =================
   Contenido de un tercero, solo se muestra: no entra en /data ni se mezcla con las cifras oficiales.
   Plegado por defecto y cargado al abrirlo; la web recuerda si lo dejaste abierto y qué índice. */
const MAPA_FUENTES=[["SPX500","S&P 500"],["NASDAQ100","Nasdaq 100"],["DJDJI","Dow Jones"],["AllUSA","Todo EE. UU."]];
const MAPA={abierto:lsGet("valorador.mapa.abierto")==="1",fuente:lsGet("valorador.mapa.fuente")||"SPX500",tema:null,hora:0};
if(!MAPA_FUENTES.some(f=>f[0]===MAPA.fuente)) MAPA.fuente="SPX500";
function mapaOscuro(){ const t=document.documentElement.getAttribute("data-theme"); return t?t==="dark":!!(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches); }
function mapaHtml(){
  return `<section class="card mkmap" id="mkmap">
    <button type="button" class="mkmaph" data-mapa="toggle" aria-expanded="${MAPA.abierto}" aria-controls="mkmapBody"><span class="mkchev" aria-hidden="true">▸</span><span><b>Mapa del mercado</b><span class="note"> Sectores y compañías por capitalización, en color la variación del día</span></span></button>
    <div id="mkmapBody"${MAPA.abierto?"":" hidden"}>
      <div class="mkmapbar"><div class="seg" role="group" aria-label="Índice del mapa">${MAPA_FUENTES.map(([k,l])=>`<button type="button" data-mapafuente="${k}" aria-pressed="${MAPA.fuente===k}">${l}</button>`).join("")}</div>
        <span class="mkmapact"><span class="note" id="mkmapHora" aria-live="polite">${mapaHoraTxt()}</span><button type="button" class="mkref" data-mapa="actualizar" title="Volver a cargar el mapa con los datos de ahora (con el mercado de EE. UU. abierto se recarga solo cada 5 minutos)">↻ Actualizar</button>
        <a class="mkgo" href="https://finviz.com/map?t=sec_all" target="_blank" rel="noopener noreferrer">Ver en Finviz ↗</a></span></div>
      <div class="mkmapbox" id="mkmapBox"></div>
      <p class="note mkmapsrc">Mapa de <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a> (widget gratuito, no son datos oficiales; puede ir con unos minutos de retraso). Tamaño: capitalización. Color: variación del día. Pasa el ratón por encima para ver cada compañía y usa la rueda para acercar.</p>
    </div>
  </section>`;
}
function mapaCargar(forzar){
  const box=$("mkmapBox"); if(!box) return;
  const tema=mapaOscuro()?"dark":"light";
  if(!forzar&&box.dataset.fuente===MAPA.fuente&&box.dataset.tema===tema&&box.firstChild) return;
  box.dataset.fuente=MAPA.fuente; box.dataset.tema=tema; MAPA.hora=Date.now();
  const hh=$("mkmapHora"); if(hh) hh.textContent=mapaHoraTxt();
  box.innerHTML=`<div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div><p class="note mkmapload">Cargando el mapa…</p>`;
  const sc=document.createElement("script");
  sc.src="https://s3.tradingview.com/external-embedding/embed-widget-stock-heatmap.js"; sc.async=true;
  sc.textContent=JSON.stringify({exchanges:[],dataSource:MAPA.fuente,grouping:"sector",blockSize:"market_cap_basic",blockColor:"change",
    locale:"es",symbolUrl:"",colorTheme:tema,hasTopBar:false,isDataSetEnabled:false,isZoomEnabled:true,hasSymbolTooltip:true,
    isMonoSize:false,width:"100%",height:"100%"});
  sc.onerror=()=>{ box.innerHTML=`<p class="note mkmapload">No se ha podido cargar el mapa de TradingView (bloqueador de anuncios o sin conexión). <a class="mkgo" href="https://finviz.com/map?t=sec_all" target="_blank" rel="noopener noreferrer">Abrir el de Finviz ↗</a></p>`; };
  box.querySelector(".tradingview-widget-container").appendChild(sc);
  setTimeout(()=>{ const l=box.querySelector(".mkmapload"); if(l&&box.querySelector("iframe")) l.remove(); },6000);
}
function mapaHoraTxt(){ return MAPA.hora?"Cargado a las "+new Date(MAPA.hora).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}):""; }
/* Sesión de EE. UU. (9:30–16:00 de Nueva York, lunes a viernes; los festivos no se distinguen: el mapa no cambia y recargarlo no cuesta nada). */
function mercadoAbierto(d){ try{ const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",weekday:"short",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(d||new Date()).map(x=>[x.type,x.value]));
  if(p.weekday==="Sat"||p.weekday==="Sun") return false; const m=(+p.hour%24)*60+(+p.minute); return m>=570&&m<965; }catch(e){ return false; } }
function mapaActualizar(){ const b=document.querySelector("[data-mapa=actualizar]"); if(b){ b.disabled=true; setTimeout(()=>{ b.disabled=false; },3000); } mapaCargar(true); }
setInterval(()=>{ if(MAPA.abierto&&$("mkmapBox")&&!document.hidden&&mercadoAbierto()&&(!MAPA.hora||Date.now()-MAPA.hora>=5*60*1000)) mapaCargar(true); },60*1000);
function mapaToggle(){
  MAPA.abierto=!MAPA.abierto; lsSet("valorador.mapa.abierto",MAPA.abierto?"1":"0");
  const b=$("mkmapBody"), h=document.querySelector("[data-mapa=toggle]"); if(!b) return;
  b.hidden=!MAPA.abierto; if(h) h.setAttribute("aria-expanded",MAPA.abierto); if(MAPA.abierto) mapaCargar();
}
/* ================= CALENDARIO DE RESULTADOS (encima del mapa) =================
   data/_calendario_resultados.json lo escribe el Action «Mercado hoy» (Finnhub; respaldo Alpha Vantage).
   No son datos oficiales: en tus compañías manda la fecha del análisis (anuncio de la propia compañía). */
const CALR={d:null,err:null,cargado:false,sem:0,filtro:lsGet("valorador.calr.filtro")||"grandes",abiertos:{}};
const CALR_FILTROS=[["mias","Mis compañías"],["grandes","Grandes"],["todas","Todas"]];
const CALR_GRANDE=1e9, CALR_MAX=8;
const CALR_DIAS=["Lunes","Martes","Miércoles","Jueves","Viernes"], CALR_MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const isoLocal=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
/* El fin de semana, «esta semana» es la siguiente: es la que interesa. */
function calrLunes(off){ const d=new Date(); d.setHours(12,0,0,0); const w=d.getDay(); d.setDate(d.getDate()-((w+6)%7)+(w===0||w===6?7:0)+7*(off||0)); return d; }
async function calrLoad(){
  try{ CALR.d=await getJSON("data/_calendario_resultados.json"); CALR.err=null; }
  catch(e){ CALR.err=/HTTP 404/.test(e.message)?"El calendario aún no se ha generado: llegará con la próxima pasada del Action «Mercado hoy».":"No se ha podido leer el calendario."; }
  CALR.cargado=true; calrPintar(); }
function calrPintar(){ const w=$("calrWrap"); if(w) w.innerHTML=calrHtml(); }
function calrUsd(v){ return !fin(v)?"–":v>=1e9?nf(v/1e9,1)+" mil M$":nf(v/1e6,0)+" M$"; }
function calrChip(e){
  const c=e.mia&&store.companies[e.t], conf=e.estado==="confirmada", hecho=fin(e.bpa_real)||fin(e.ing_real);
  const bpa=fin(e.bpa_real)&&fin(e.bpa_est)?(e.bpa_real>=e.bpa_est?"up":"dn"):"";
  const tip=[c?c.meta.name+" ("+e.t+")":e.t+(e.nombre?" · "+e.nombre:""),
    e.trimestre&&e.anio?`${e.trimestre}T ${e.anio}`:"",
    fin(e.ing_est)?"Ingresos estimados: "+calrUsd(e.ing_est):"", fin(e.bpa_est)?"BPA estimado: "+nf(e.bpa_est,2)+" $":"",
    fin(e.ing_real)?"Ingresos publicados: "+calrUsd(e.ing_real):"", fin(e.bpa_real)?"BPA publicado: "+nf(e.bpa_real,2)+" $":"",
    conf?"Fecha confirmada por la compañía":e.origen==="análisis"?"Fecha de tu análisis (sin confirmar)":"Fecha estimada por "+((CALR.d&&CALR.d.fuente)||"el proveedor").split(" ·")[0]].filter(Boolean).join("\n");
  const marca=`${hecho?`<i class="calrok ${bpa}" aria-label="publicado">✓</i>`:""}${conf?`<i class="calrconf" aria-label="confirmada">●</i>`:""}`;
  if(c) return `<button type="button" class="calrchip mia" data-wopen="${esc(e.t)}" title="${esc(tip)}" style="--cb:${brandOf(c).color}">${monoHtml(c,"xs")}<b>${esc(e.t)}</b>${marca}</button>`;
  return `<span class="calrchip${e.mia?" mia":""}" title="${esc(tip)}"><b>${esc(e.t)}</b>${marca}</span>`; }
function calrGrupo(lbl,ico,ev,dia){
  if(!ev.length) return "";
  const todo=CALR.abiertos[dia], ver=todo?ev:ev.slice(0,CALR_MAX), mas=ev.length-ver.length;
  return `<div class="calrg"><div class="calrgh"><span aria-hidden="true">${ico}</span> ${lbl}</div><div class="calrchips">${ver.map(calrChip).join("")}${mas>0?`<button type="button" class="calrmas" data-calr="dia:${dia}">+${mas} más</button>`:todo&&ev.length>CALR_MAX?`<button type="button" class="calrmas" data-calr="dia:${dia}">Ver menos</button>`:""}</div></div>`; }
function calrHtml(){
  const head=(extra)=>`<div class="calrh"><div><b>Resultados de la semana</b><span class="note"> Quién presenta cada día · en color, tus compañías</span></div>${extra||""}</div>`;
  if(!CALR.cargado) return `<section class="card calr">${head()}<p class="note">Cargando el calendario…</p></section>`;
  if(!CALR.d) return `<section class="card calr">${head()}<p class="note">${esc(CALR.err||"Sin datos.")}</p></section>`;
  const D=CALR.d, ini=calrLunes(CALR.sem), fin5=new Date(ini); fin5.setDate(ini.getDate()+4);
  const minOff=D.desde?Math.round((new Date(D.desde+"T12:00:00")-calrLunes(0))/6048e5):-1, maxOff=D.hasta?Math.round((new Date(D.hasta+"T12:00:00")-calrLunes(0))/6048e5):4;
  const resp=!!D.respaldo, filtro=resp&&CALR.filtro==="grandes"?"todas":CALR.filtro;
  const pasa=e=>filtro==="mias"?e.mia:filtro==="grandes"?(e.mia||(e.ing_est||0)>=CALR_GRANDE):true;
  const hoy=isoLocal(new Date());
  const rango=`${ini.getDate()}${ini.getMonth()!==fin5.getMonth()?" "+CALR_MES[ini.getMonth()]:""}–${fin5.getDate()} ${CALR_MES[fin5.getMonth()]} ${fin5.getFullYear()}`;
  let total=0;
  const cols=CALR_DIAS.map((nom,i)=>{ const d=new Date(ini); d.setDate(ini.getDate()+i); const iso=isoLocal(d);
    const ev=(D.eventos||[]).filter(e=>e.fecha===iso&&pasa(e)); total+=ev.length;
    const g=h=>ev.filter(e=>h==="otra"?!["bmo","amc"].includes(e.hora):e.hora===h);
    const body=calrGrupo("Antes de la apertura","☀",g("bmo"),iso)+calrGrupo("Tras el cierre","☾",g("amc"),iso)+calrGrupo("Hora sin confirmar","·",g("otra"),iso);
    return `<div class="calrd${iso===hoy?" hoy":""}${iso<hoy?" pasado":""}"><div class="calrdh"><b>${nom}</b><span>${d.getDate()} ${CALR_MES[d.getMonth()]}</span>${iso===hoy?`<em>Hoy</em>`:""}</div>${body||`<p class="note calrvacio">—</p>`}</div>`; }).join("");
  const mias=(D.eventos||[]).filter(e=>e.mia&&e.fecha>=hoy).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const prox=mias.length?`<p class="note calrprox">Próxima de tus compañías: <b>${esc(mias[0].t)}</b> el ${esc(fecha(mias[0].fecha))}${mias[0].hora==="bmo"?" antes de la apertura":mias[0].hora==="amc"?" tras el cierre":""}${mias[0].estado==="confirmada"?" (confirmada)":""}.</p>`:"";
  const nav=`<div class="calrbar"><div class="calrnav"><button type="button" data-calr="prev" aria-label="Semana anterior"${CALR.sem<=minOff?" disabled":""}>‹</button><span class="calrrango">${rango}</span><button type="button" data-calr="next" aria-label="Semana siguiente"${CALR.sem>=maxOff?" disabled":""}>›</button>${CALR.sem!==0?`<button type="button" data-calr="hoy" class="calrhoy">Esta semana</button>`:""}</div>
    <div class="seg" role="group" aria-label="Qué compañías mostrar">${CALR_FILTROS.filter(([k])=>!(resp&&k==="grandes")).map(([k,l])=>`<button type="button" data-calrf="${k}" aria-pressed="${filtro===k}"${k==="grandes"?` title="Tus compañías y las que esperan al menos 1.000 M$ de ingresos en el trimestre"`:""}>${l}</button>`).join("")}</div></div>`;
  return `<section class="card calr" id="calr">${head()}${nav}
    ${total?`<div class="calrgrid">${cols}</div>`:`<div class="calrgrid">${cols}</div><p class="note">Ninguna presentación ${filtro==="mias"?"de tus compañías ":""}esta semana.</p>`}
    ${prox}
    <p class="note mkmapsrc">Fechas de <a href="${esc(D.url||"https://finnhub.io/")}" target="_blank" rel="noopener noreferrer">${esc((D.fuente||"Finnhub").split(" ·")[0])}</a> (no son datos oficiales; pueden cambiar). ● confirmada por la compañía · ✓ ya publicados (verde si el BPA bate la previsión). En tus compañías manda la fecha del análisis. Horas de EE. UU.: la apertura son las 15:30 y el cierre las 22:00 en Madrid.${D.generado?` · Actualizado: ${esc(new Date(D.generado).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))}`:""}</p>
  </section>`; }
setInterval(()=>{ if(CALR.cargado&&!document.hidden&&$("calrWrap")) calrLoad(); },30*60*1000);

/* ================= MERCADO HOY (menú principal) =================
   data/_mercado_hoy.json lo escribe cada día el Action «Mercado hoy» (FRED, Tesoro, Finnhub, Twelve Data,
   OFR, AAII, Cboe). Lo que no tiene fuente gratuita (NAAIM, CNN, MOVE) se apunta en manual/_mercado.json.
   Durante la sesión, los ETF se actualizan con el Worker de precio en vivo. */
const MKH={d:null,man:{},err:null,cargado:false,abierto:false,editar:false,info:null};
const MKLINK={naaim:["naaim.org","https://naaim.org/programs/naaim-exposure-index/"],cnn:["CNN","https://edition.cnn.com/markets/fear-and-greed"],
  move:["Investing","https://www.investing.com/indices/ice-bofaml-move"],aaii:["aaii.com","https://www.aaii.com/sentimentsurvey"]};
function mkUrl(k){ const u=(MKH.man[k]||{}).url; return okUrl(u)?u:MKLINK[k][1]; }
function mkA(k,t){ return `<a class="mkgo" href="${esc(mkUrl(k))}" target="_blank" rel="noopener noreferrer">${t||"Consultar en "+esc(MKLINK[k][0])} ↗</a>`; }
async function mkLoad(){
  try{ const [d,m]=await Promise.all([getJSON("data/_mercado_hoy.json").catch(()=>null),getJSON("manual/_mercado.json").catch(()=>({}))]);
    MKH.d=d; MKH.man=(m&&m.mercado_hoy)||{}; MKH.err=d?null:"Aún no hay datos: lanza el Action «Mercado hoy» (ver README).";
  }catch(e){ MKH.err=e.message; }
  MKH.cargado=true; MKH.leido=Date.now(); if(WATCH&&WVIEW==="inicio") renderWatch();
}
/* Con la página abierta muchas horas, los indicadores se quedaban con la versión de la carga inicial.
   Se vuelve a leer data/_mercado_hoy.json cada 15 min (y al volver a la pestaña); los valores manuales
   no se recargan para no pisar lo que acabas de guardar desde la web mientras GitHub Pages publica. */
async function mkRefresh(){
  if(document.hidden||MKH.editar||!MKH.cargado) return;
  MKH.leido=Date.now();
  try{ const d=await getJSON("data/_mercado_hoy.json");
    if(d&&(!MKH.d||String(d.generado||"")>String(MKH.d.generado||""))){ MKH.d=d; MKH.err=null; if(WATCH&&WVIEW==="inicio") renderWatch(); }
  }catch(e){}
}
setInterval(mkRefresh,15*60*1000);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&Date.now()-(MKH.leido||0)>10*60*1000) mkRefresh(); });
/* Fichas (i) de «Mercado hoy»: qué es cada indicador y cómo leerlo */
const MKINFO={
  fg:{t:"Miedo y codicia (índice propio)",q:"Resume en un número de 0 a 100 el ánimo del mercado de acciones de EE. UU. Combina cinco señales: la tendencia del S&P 500, la volatilidad (VIX), la demanda de bonos basura, la preferencia por bolsa o bonos y el uso de opciones de cobertura (put/call).",
    l:"Se usa a la contra. El miedo extremo suele coincidir con caídas avanzadas y precios atractivos; la codicia extrema, con euforia y más riesgo de corrección. No sirve para acertar el día exacto: el miedo puede durar semanas.",
    u:"Menos de 25: miedo extremo · 25–45: miedo · 45–55: neutral · 55–75: codicia · más de 75: codicia extrema."},
  cnn:{t:"Miedo y codicia de CNN",q:"El índice original de CNN Business, con siete componentes. Dos de ellos (máximos frente a mínimos y amplitud de la NYSE) no tienen fuente gratuita, por eso el índice propio usa cinco.",
    l:"Se lee igual que el índice propio. Si los dos difieren mucho, suele ser porque la amplitud del mercado (cuántas acciones suben) va por otro lado que los grandes índices.",u:"Mismos tramos: 25 / 45 / 55 / 75."},
  ofr:{t:"Índice de estrés financiero (OFR)",q:"Lo calcula la Oficina de Investigación Financiera del Tesoro de EE. UU. con 33 variables de mercado: diferenciales de crédito, valoración de la bolsa, financiación entre bancos, demanda de activos refugio y volatilidad, en EE. UU. y el resto del mundo.",
    l:"Mide tensión en el sistema financiero, no el ánimo de los inversores. Es útil para distinguir una caída de bolsa normal de una con tensiones en el crédito y la financiación, que es la que suele ir a más.",
    u:"0 = nivel medio de estrés. Negativo: más calma de lo habitual. Positivo: estrés por encima de la media. En las crisis de 2008 y de marzo de 2020 llegó a dos dígitos."},
  aaii:{t:"Encuesta AAII",q:"AAII son las siglas de American Association of Individual Investors (Asociación Americana de Inversores Particulares). Encuesta semanal a sus socios: si creen que la bolsa estará más alta (alcistas), igual (neutrales) o más baja (bajistas) dentro de seis meses. Se publica los jueves.",
    l:"Es un indicador contrario: cuando casi todos los particulares son bajistas, gran parte del miedo ya está en el precio; cuando son muy alcistas, queda poco comprador nuevo.",
    u:"Medias históricas: 37,5% alcistas, 31,0% neutrales y 31,5% bajistas. Bajistas por encima del 50% o diferencial alcistas − bajistas por debajo de −20 pp suelen darse cerca de suelos; alcistas por encima del 50%, de excesos de optimismo."},
  naaim:{t:"NAAIM Exposure Index",q:"NAAIM son las siglas de National Association of Active Investment Managers (Asociación Nacional de Gestores de Inversión Activa de EE. UU.). El índice es la exposición media a la bolsa de EE. UU. que declaran sus gestores cada miércoles. Va de −200 (cortos apalancados al doble) a +200 (largos apalancados al doble); 100 = totalmente invertidos.",
    l:"Muestra qué hacen los profesionales con su dinero, no lo que opinan. Lecturas muy altas indican que ya han comprado casi todo (poco combustible para seguir subiendo); muy bajas, que han vendido mucho y pueden volver a comprar.",
    u:"Más de 90: muy invertidos, complacencia. 40–80: zona habitual. Menos de 40: exposición baja, a menudo cerca de suelos."},
  sp500:{t:"S&P 500 (ETF SPY)",q:"Las 500 mayores compañías de EE. UU., ponderadas por capitalización. Es la referencia de la bolsa mundial.",
    l:"Se muestra el ETF SPY, que lo replica: su variación diaria es prácticamente la del índice (el precio es unas 10 veces menor que los puntos). El índice oficial llega por FRED con uno o dos días de retraso; el ETF da el cierre del mismo día y, durante la sesión, el precio en vivo.",u:"Caída del 10% desde máximos: corrección. Del 20%: mercado bajista."},
  nasdaq:{t:"Nasdaq-100 (ETF QQQ)",q:"Las 100 mayores compañías no financieras del Nasdaq, con mucho peso de tecnología y crecimiento.",
    l:"Más sensible que el S&P 500 a los tipos de interés y a las expectativas de crecimiento: sube más en los buenos momentos y cae más en los malos. Se muestra el ETF QQQ, que replica el Nasdaq-100 (no el Composite, aunque se mueven de forma muy parecida).",u:""},
  msci_world:{t:"MSCI World (ETF URTH)",q:"Bolsas de 23 países desarrollados, unas 1.400 compañías; EE. UU. pesa en torno al 70%.",
    l:"Se muestra el ETF URTH porque el índice no tiene fuente gratuita: su variación diaria es prácticamente la del índice, pero el precio es el del ETF, no los puntos del índice.",u:""},
  corea:{t:"Corea del Sur (ETF EWY)",q:"Bolsa de Corea del Sur, con mucho peso de Samsung y SK Hynix.",
    l:"Termómetro del ciclo de semiconductores y del comercio mundial. Sustituye al KOSPI 50, que no tiene fuente gratuita; se mueve de forma muy parecida.",u:""},
  vix:{t:"VIX",q:"Volatilidad que esperan las opciones del S&P 500 para los próximos 30 días, en % anualizado. Se le llama el «índice del miedo».",
    l:"Sube cuando la bolsa cae y los inversores pagan por protegerse. Un salto brusco indica pánico; si se mantiene alto varios días, la tensión es de fondo.",
    u:"Menos de 15: calma · 15–20: normal · 20–30: tensión · más de 30: miedo · más de 40: pánico (2008, 2020)."},
  move:{t:"MOVE",q:"Lo mismo que el VIX pero para los bonos del Tesoro de EE. UU.: volatilidad esperada de los tipos de interés a un mes.",
    l:"Si los tipos se mueven mucho, sufren las valoraciones de todo lo demás. Un MOVE alto con el VIX bajo suele anticipar contagio a la bolsa. Investing lo da con un día de retraso: la fecha es la de la sesión del dato.",u:"En torno a 100 es la media histórica. Menos de 80: calma. Más de 120: tensión en bonos (en 2022 superó 150)."},
  hyg:{t:"Bonos high yield (HYG)",q:"ETF de bonos corporativos de EE. UU. de baja calidad crediticia («bonos basura»).",
    l:"Se comporta como un activo de riesgo. Si cae a la vez que la bolsa, los inversores dudan de la capacidad de pago de las empresas. Si la bolsa sube y HYG cae, es una divergencia a vigilar.",u:"Compáralo con LQD: HYG baja y LQD sube = huida hacia la calidad."},
  lqd:{t:"Bonos grado de inversión (LQD)",q:"ETF de bonos corporativos de EE. UU. de buena calidad crediticia.",
    l:"Depende sobre todo de los tipos de interés: sube cuando bajan los tipos del Tesoro. Frente a HYG, ayuda a separar el efecto de los tipos del miedo al impago.",u:""},
  dif_hy:{t:"Diferencial high yield",q:"Rentabilidad extra que exigen los bonos basura de EE. UU. sobre los del Tesoro (índice ICE BofA, ajustado por opciones). La variación diaria va en puntos básicos (pb).",
    l:"Es de los indicadores de crédito más vigilados: si se abre deprisa, el mercado teme impagos y suele anticipar problemas en la bolsa.",
    u:"Menos del 3%: muy ajustado, complacencia · 3–5%: normal · más del 5%: estrés · más del 8%: crisis (2020 ≈ 11%, 2008 ≈ 20%)."},
  kre:{t:"Bancos regionales (KRE)",q:"ETF de bancos regionales de EE. UU.",
    l:"Termómetro del estrés bancario y del crédito a pymes e inmobiliario comercial. Caídas fuertes y repentinas (como la de 2023 con Silicon Valley Bank) avisan de problemas de financiación.",u:""},
  us5y:{t:"Bono de EE. UU. a 5 años",q:"Rentabilidad del bono del Tesoro a 5 años. La variación diaria va en puntos básicos (1 pb = 0,01%).",
    l:"Refleja lo que espera el mercado de los tipos de la Reserva Federal en los próximos años. Si cae mucho en un día de bolsa a la baja, el mercado descuenta recortes de tipos.",u:""},
  us10y:{t:"Bono de EE. UU. a 10 años",q:"Rentabilidad del bono del Tesoro a 10 años, la referencia mundial de tipos a largo plazo. Es el tipo sin riesgo que usa el WACC del valorador.",
    l:"Si sube, se encarecen las hipotecas y el crédito y bajan las valoraciones, sobre todo las de compañías de crecimiento. Si baja con la bolsa cayendo, actúa como refugio.",u:"Compáralo con el de 5 años: si el de 10 rinde menos, la curva está invertida, una señal clásica de recesión."},
  eurusd:{t:"EUR/USD",q:"Dólares que vale un euro.",
    l:"Si sube, el euro se aprecia. Para un inversor en euros con acciones en dólares, un dólar que se debilita resta rentabilidad aunque la acción suba.",u:""},
  oro:{t:"Oro",q:"Precio de una onza de oro en dólares.",
    l:"Activo refugio: sube con el miedo, con tipos reales bajos, con el dólar débil y con las compras de los bancos centrales.",u:""},
  wti:{t:"Petróleo WTI",q:"Barril de petróleo de referencia en EE. UU., precio al contado según la EIA (llega con dos o tres días de retraso).",
    l:"Las subidas fuertes presionan la inflación y los márgenes de las empresas; las caídas bruscas pueden indicar demanda débil.",u:""},
  bitcoin:{t:"Bitcoin",q:"Precio de un bitcoin en dólares. Cotiza las 24 horas, también en fin de semana.",
    l:"Muy sensible a la liquidez y al apetito por el riesgo especulativo: a menudo se mueve antes que la bolsa en los cambios de sentimiento.",u:""},
};
function mkI(k){ return MKINFO[k]?`<button type="button" class="mki" data-mki="${k}" aria-expanded="${MKH.info===k}" aria-label="Qué es ${esc(MKINFO[k].t)}" title="Qué es y cómo leerlo">i</button>`:""; }
function mkInfoPanel(){ return ""; }   /* las fichas se abren como ventana emergente (mkPopOpen) */
function mkPopClose(volver){ const p=$("mkpop"); if(!p) return; const k=MKH.info; p.remove(); MKH.info=null;
  document.querySelectorAll('.mki[aria-expanded="true"]').forEach(b=>b.setAttribute("aria-expanded","false"));
  if(volver){ const b=document.querySelector(`.mki[data-mki="${k}"]`); if(b) b.focus(); } }
function mkPopOpen(btn,k){ const x=MKINFO[k]; if(!x) return; mkPopClose(); MKH.info=k; btn.setAttribute("aria-expanded","true");
  const p=document.createElement("div"); p.id="mkpop"; p.className="mkpop"; p.setAttribute("role","dialog"); p.setAttribute("aria-label",x.t);
  p.innerHTML=`<div class="mkpoph"><b>${esc(x.t)}</b><button type="button" class="mkpopx" data-mkpopx aria-label="Cerrar">×</button></div>
    <p><span>Qué es.</span> ${esc(x.q)}</p><p><span>Cómo leerlo.</span> ${esc(x.l)}</p>${x.u?`<p><span>Referencias.</span> ${esc(x.u)}</p>`:""}`;
  document.body.appendChild(p);
  if(innerWidth>560){ const r=btn.getBoundingClientRect(), w=p.offsetWidth, h=p.offsetHeight;
    const left=Math.max(12,Math.min(r.left-16,innerWidth-w-12)); let top=r.bottom+8; if(top+h>innerHeight-12) top=Math.max(12,r.top-h-8);
    p.style.left=left+"px"; p.style.top=top+"px"; }
  p.querySelector("[data-mkpopx]").focus({preventScroll:true}); }
function mkLiveTickers(){ return ((MKH.d&&MKH.d.indicadores)||[]).map(i=>i.vivo&&i.vivo.ticker).filter(Boolean); }
function mkFmt(i,v){ if(!fin(v)) return "–";
  if(i.unidad==="%") return nf(v,["dif_hy","dif_ig","hipoteca"].includes(i.id)?2:3)+"%";
  if(i.unidad==="") return nf(v,i.id==="usdjpy"?2:4);
  if(i.id==="bitcoin") return nf(v,0)+" $";
  return nf(v,2)+(i.unidad==="$"?" $":""); }
function mkVar(i){ /* variación del día; durante la sesión, la del Worker si el ETF es el propio indicador */
  const q=i.vivo&&LIVE.q&&LIVE.q[i.vivo.ticker], vivo=q&&LIVE.estado==="vivo"&&fin(q.precio);
  if(vivo&&i.vivo.modo==="directo") return {v:q.precio,pct:q.var_pct,vivo:true,hora:q.hora};
  return {v:i.valor,pct:i.var_pct,pb:i.unidad==="%"&&fin(i.var)?i.var*100:NaN,ref:vivo&&i.vivo.modo==="ref"?q:null}; }
function mkSign(v,d=2,suf="%"){ return !fin(v)?`<span class="note">–</span>`:`<span class="${v>0?"up":v<0?"dn":""}">${v>0?"+":v<0?"−":""}${nf(Math.abs(v),d)}${suf}</span>`; }
function mkRow(i){
  const x=mkVar(i), hh=x.hora?new Date(x.hora).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}):"";
  const src=x.vivo?`<span class="src live" title="Finnhub vía tu Worker de Cloudflare">en vivo · ${esc(hh)}</span>`
    :i.desactualizado?`<span class="src warn" title="La fuente no respondió en la última actualización">${esc(i.fuente)} · ${esc(fecha(i.fecha))} (sin actualizar)</span>`
    :srcTag({fuente:i.fuente,fecha:i.fecha,url:i.url});
  const ref=x.ref?`<span class="mkref" title="Variación en vivo del ETF ${esc(i.vivo.ticker)}, que replica el índice. La cifra de la izquierda es el cierre oficial.">${esc(i.vivo.ticker)} ahora ${mkSign(x.ref.var_pct)}</span>`:"";
  return `<div class="mkrow"><div class="mkn"><span class="mknt"><b>${esc(i.nombre)}</b>${mkI(i.id)}</span>${src}</div>
    <div class="mkv"><b>${mkFmt(i,x.v)}</b>${fin(x.pb)?mkSign(x.pb,1," pb"):mkSign(x.pct)}${ref}</div></div>`+mkInfoPanel(i.id);
}
/* Calendario de los valores manuales: cuándo sale un dato nuevo (hora de Nueva York; no tiene en cuenta festivos de EE. UU.) */
const MKCAL={cnn:{tipo:"diario",hora:570,txt:"cada día de sesión, desde la apertura (15:30 en España)"},
  move:{tipo:"diario",hora:570,lag:1,txt:"con un día de retraso en Investing: cada día de sesión, desde la apertura (15:30 en España), sale el cierre de la sesión anterior"},
  aaii:{tipo:"semanal",hora:540,lag:0,txt:"los jueves, con la encuesta cerrada el miércoles"},
  naaim:{tipo:"semanal",hora:540,lag:91,txt:"los jueves; la web gratuita da el dato con 13 semanas de retraso"}};
function mkNY(){ const p={}; new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).forEach(x=>p[x.type]=x.value);
  return {d:new Date(Date.UTC(+p.year,+p.month-1,+p.day)),m:+p.hour*60+ +p.minute}; }
function mkDue(k,f){ const R=MKCAL[k]; if(!R) return null;
  const add=(d,n)=>new Date(d.getTime()+n*864e5), iso=d=>d.toISOString().slice(0,10), lab=d=>d.getUTCDay()%6!==0, {d:hoy,m}=mkNY(); let disp,sig;
  if(R.tipo==="diario"){ disp=hoy; if(!lab(disp)||m<R.hora){ disp=add(disp,-1); while(!lab(disp)) disp=add(disp,-1); }
    for(let k=0;k<(R.lag||0);k++){ disp=add(disp,-1); while(!lab(disp)) disp=add(disp,-1); }   /* fuente con días de retraso (MOVE) */
    sig=add(disp,1); while(!lab(sig)) sig=add(sig,1); }
  else{ const ref=add(hoy,-R.lag); let ju=add(ref,-((ref.getUTCDay()+3)%7)); if(iso(ju)===iso(ref)&&m<R.hora) ju=add(ju,-7);
    disp=add(ju,-1); sig=add(ju,7+R.lag); }
  return {due:!f||f<iso(disp),disp:iso(disp),sig:iso(sig),txt:R.txt}; }
function mkDueTag(k,f){ const D=mkDue(k,f); if(!D) return "";
  return D.due?`<span class="pill mid mkdue" title="Se publica ${esc(D.txt)}.">Toca actualizar · ya hay dato del ${esc(fecha(D.disp))}</span>`
    :`<span class="mksig" title="Se publica ${esc(D.txt)}.">Al día · próximo dato: ${esc(fecha(D.sig))}</span>`; }
function mkPendientes(){ const S=(MKH.d&&MKH.d.sentimiento)||{}, M=MKH.man, am=M.aaii||{};
  const fA=[S.aaii&&S.aaii.fecha,fin(am.alcistas)?am.fecha:null].filter(Boolean).sort().at(-1);
  return [["naaim",M.naaim&&M.naaim.fecha],["cnn",M.cnn&&M.cnn.fecha],["move",M.move&&M.move.fecha],["aaii",fA]].filter(([k,f])=>mkDue(k,f).due).length; }
function mkManualRow(k,nombre){ const m=MKH.man[k]||{};
  return `<div class="mkrow"><div class="mkn"><span class="mknt"><b>${esc(nombre)}</b>${mkI(k)}</span>${fin(m.valor)?srcTag({manual:true,fecha:fecha(m.fecha),fuente:m.fuente||"Introducido a mano"}):`<span class="src off">sin apuntar</span>`}</div>
    <div class="mkv"><b>${fin(m.valor)?nf(m.valor,2):"–"}</b>${mkA(k,"consultar")}</div></div>`+mkInfoPanel(k); }
function mkGauge(v){ return `<div class="mkgauge" role="img" aria-label="${nf(v,0)} sobre 100"><span class="mkmark" style="left:${Math.max(0,Math.min(100,v))}%"></span></div>
  <div class="mkscale"><span>Miedo extremo</span><span>Neutral</span><span>Codicia extrema</span></div>`; }
function mkFgTone(v){ return v<45?"down":v<=55?"neutral":"up"; }
function mkSpark(serie){ const pts=(serie||[]).filter(p=>fin(p[1])); if(pts.length<2) return "";
  const W=220,H=36, x=i=>i/(pts.length-1)*W, y=v=>H-2-(v/100)*(H-4);
  return `<svg class="mkspark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${W}" y1="${y(50)}" y2="${y(50)}" class="mid"/><polyline points="${pts.map((p,i)=>`${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ")}"/></svg>`; }
function mkSentHtml(){
  const S=(MKH.d&&MKH.d.sentimiento)||{}, F=S.miedo_codicia, O=S.estres_ofr, cnn=MKH.man.cnn||{}, naaim=MKH.man.naaim||{};
  /* AAII: la lectura automática, salvo que el dato manual sea más reciente */
  const am=MKH.man.aaii||{}, manA=fin(am.alcistas)&&fin(am.bajistas)&&(!S.aaii||(am.fecha||"")>(S.aaii.fecha||""));
  const A=manA?{...am,neutrales:fin(am.neutrales)?am.neutrales:100-am.alcistas-am.bajistas,diferencial:am.alcistas-am.bajistas,manual:true}:S.aaii;
  const prev=(o,l)=>o&&fin(o.valor)?`<span><small>${l}</small> ${nf(o.valor,0)}</span>`:"";
  const fg=F?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Miedo y codicia · índice propio ${mkI("fg")}</span>${srcTag({fuente:"Calculado con FRED y Cboe",fecha:F.fecha})}</div>${mkInfoPanel("fg")}
      <div class="mkbig"><b>${nf(F.valor,0)}</b><span class="pill ${mkFgTone(F.valor)}">${esc(F.etiqueta)}</span></div>
      ${mkGauge(F.valor)}
      <div class="mkprev">${prev(F.anterior,"ayer")}${prev(F.hace_1s,"hace 1 sem.")}${prev(F.hace_1m,"hace 1 mes")}</div>
      ${mkSpark(F.serie)}
      <details class="mkdet" data-mkdet${MKH.abierto?" open":""}><summary>Cómo se calcula (${F.n_componentes} de 5 componentes)</summary>
        <ul>${F.componentes.map(c=>`<li><span class="mkch"><b>${esc(c.nombre)}</b>${fin(c.puntuacion)?`<span class="pill ${mkFgTone(c.puntuacion)}">${nf(c.puntuacion,0)} · ${esc(c.etiqueta)}</span>`:`<span class="src off">sin dato</span>`}</span><span class="note">${esc(c.descripcion)}</span></li>`).join("")}</ul>
        <p class="note">${esc(F.metodo||"")} No es el número de CNN: se mueve de forma parecida, pero puede diferir unos puntos.${fin(cnn.valor)?` CNN (manual, ${esc(fecha(cnn.fecha))}): <b>${nf(cnn.valor,0)}</b>.`:""}</p></details>
      <div class="mkcnn">${fin(cnn.valor)?`<span>CNN <b>${nf(cnn.valor,0)}</b> <span class="note">· manual ${esc(fecha(cnn.fecha))}</span></span>`:`<span class="note">CNN: sin apuntar</span>`}${mkI("cnn")}${mkA("cnn","Ver el de CNN")}</div>${mkInfoPanel("cnn")}
    </div>`:`<div class="mkcard"><div class="mkh"><span class="eyebrow">Miedo y codicia</span></div><p class="note">Sin datos todavía.</p></div>`;
  const ofr=O?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Estrés financiero (OFR) ${mkI("ofr")}</span>${srcTag({fuente:"OFR (Tesoro de EE. UU.)",fecha:O.fecha,url:O.url})}</div>${mkInfoPanel("ofr")}
      <div class="mkbig"><b>${nf(O.valor,2)}</b><span class="pill ${O.valor>1?"down":O.valor>0?"mid":"up"}">${O.valor>1?"Estrés alto":O.valor>0?"Por encima de lo normal":"Por debajo de lo normal"}</span></div>
      <div class="mkprev"><span><small>día anterior</small> ${nf(O.anterior,2)}</span>${fin(O.hace_1s)?`<span><small>hace 1 sem.</small> ${nf(O.hace_1s,2)}</span>`:""}${fin(O.maximo_1a)?`<span><small>máx. 12 meses</small> ${nf(O.maximo_1a,2)}</span>`:""}</div>
      <p class="note">0 es el nivel medio de estrés. Valores positivos: tensión en crédito, volatilidad, financiación o huida a activos refugio. Se publica con dos días hábiles de retraso.</p>
    </div>`:`<div class="mkcard"><div class="mkh"><span class="eyebrow">Estrés financiero (OFR)</span></div><p class="note">Sin datos todavía.</p></div>`;
  const aaii=A?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Encuesta AAII · inversores particulares ${mkI("aaii")}</span>${A.manual?srcTag({manual:true,fecha:fecha(A.fecha),fuente:"AAII · introducido a mano"}):srcTag({fuente:"AAII",fecha:A.fecha,url:A.url})}</div>${mkInfoPanel("aaii")}
      <div class="mkbar3" role="img" aria-label="Alcistas ${nf(A.alcistas,1)}%, neutrales ${nf(A.neutrales,1)}%, bajistas ${nf(A.bajistas,1)}%"><span class="b" style="width:${A.alcistas}%"></span><span class="n" style="width:${A.neutrales}%"></span><span class="r" style="width:${A.bajistas}%"></span></div>
      <div class="mk3"><span><i class="b"></i>Alcistas <b>${nf(A.alcistas,1)}%</b>${A.medias?` <small>media ${nf(A.medias.alcistas,1)}%</small>`:""}</span>
        <span><i class="n"></i>Neutrales <b>${nf(A.neutrales,1)}%</b></span>
        <span><i class="r"></i>Bajistas <b>${nf(A.bajistas,1)}%</b>${A.medias?` <small>media ${nf(A.medias.bajistas,1)}%</small>`:""}</span></div>
      <p class="note">Diferencial alcistas − bajistas: ${mkSign(A.diferencial,1," pp")}. Por debajo de −20 pp suele marcar pesimismo excesivo (señal contraria).</p>${mkA("aaii")}
    </div>`:`<div class="mkcard"><div class="mkh"><span class="eyebrow">Encuesta AAII ${mkI("aaii")}</span></div>${mkInfoPanel("aaii")}<p class="note">Sin datos: no se ha podido leer aaii.com. Apúntala con «Apuntar valores».</p>${mkA("aaii")}</div>`;
  const nai=`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">NAAIM · gestores activos ${mkI("naaim")}</span>${fin(naaim.valor)?srcTag({manual:true,fecha:fecha(naaim.fecha),fuente:"NAAIM · introducido a mano"}):`<span class="src off">manual</span>`}</div>${mkInfoPanel("naaim")}
      ${fin(naaim.valor)?`<div class="mkbig"><b>${nf(naaim.valor,1)}</b><span class="pill ${naaim.valor>=80?"up":naaim.valor<40?"down":"neutral"}">${naaim.valor>=80?"Muy invertidos":naaim.valor<40?"Poco invertidos":"Exposición media"}</span></div>
        <p class="note">Exposición media a bolsa de los gestores encuestados (0 = sin acciones, 100 = totalmente invertidos). Se publica los miércoles.</p>`
      :`<p class="note">El dato actual de la NAAIM es de pago (la web pública lo da con tres meses de retraso), así que se apunta a mano cada semana con «Apuntar valores».</p>`}${mkA("naaim")}
    </div>`;
  return `<div class="mksent">${fg}${ofr}${aaii}${nai}</div>`;
}
function mkEditHtml(){ const m=MKH.man, v=(k,f="valor")=>m[k]&&m[k][f]!=null?esc(String(m[k][f])):"";
  const fila=(k,nombre,ayuda,valor,fdef)=>`<div class="mkfrow">
      <div class="mkfn"><b>${nombre}</b> ${mkA(k,"consultar")}<span class="note">${ayuda}</span>${mkDueTag(k,m[k]&&(m[k].valor!=null||m[k].alcistas!=null)?m[k].fecha:null)}</div>
      <div class="mkfv">${valor}</div>
      <label class="mkff"><span>Fecha del dato</span><input type="date" id="mk_${k}_f" value="${v(k,"fecha")&&v(k,"fecha")>=fdef?v(k,"fecha"):fdef}"></label></div>`;
  const inp=(id,val,ph,lab)=>`<label><span>${lab}</span><input type="number" step="any" inputmode="decimal" id="${id}" value="${val}" placeholder="${ph}"></label>`;
  return `<div class="mkedit">
    <div class="ihmodh"><div><span class="iheb">Datos sin fuente automática</span><h2 id="mTitle">Apuntar valores manuales</h2><span class="ihsm">Una fila por indicador: abre la fuente, copia el dato y pon la fecha a la que corresponde. Se guardan en <code>manual/_mercado.json</code>; deja vacío lo que no quieras mostrar.</span></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="mkform2">
      ${fila("naaim","NAAIM","Semanal. Fecha: el miércoles de la encuesta (la web gratuita va 13 semanas por detrás).",inp("mk_naaim",v("naaim"),"p. ej. 72,4","Exposición (de −200 a 200)"),mkDue("naaim").disp)}
      ${fila("cnn","Miedo y codicia de CNN","Diario. Fecha: el día que lo consultas.",inp("mk_cnn",v("cnn"),"0–100","Valor (0–100)"),mkDue("cnn").disp)}
      ${fila("move","MOVE","Diario, con un día de retraso en Investing. Fecha: la de la sesión del dato (normalmente, el día de sesión anterior).",inp("mk_move",v("move"),"p. ej. 93,9","Valor"),mkDue("move").disp)}
      ${fila("fedwatch","CME FedWatch","Probabilidades para la próxima reunión de la Fed. Fecha: el día que lo consultas.",inp("mk_fw_m",v("fedwatch","mantener"),"p. ej. 70","Mantener %")+inp("mk_fw_b",v("fedwatch","bajar"),"p. ej. 25","Bajar %")+inp("mk_fw_s",v("fedwatch","subir"),"p. ej. 5","Subir %"),(d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`)(new Date()))}
      ${fila("aaii","Encuesta AAII","Semanal (sale los jueves). Fecha: la de «week ending», un miércoles.",inp("mk_aaii_b",v("aaii","alcistas"),"p. ej. 34,1","Alcistas %")+inp("mk_aaii_r",v("aaii","bajistas"),"p. ej. 48,4","Bajistas %"),mkDue("aaii").disp)}
    </div>
    <p class="note">Las neutrales de la AAII se calculan solas (100 − alcistas − bajistas). El formato de la fecha depende del idioma del navegador: en inglés se ve mes/día/año.</p>
    <div class="toolbar">${ghToken()?`<button type="button" class="btn-acc" data-mk="guardar">Guardar en GitHub</button>`:`<a class="mklink" href="${esc(repoUrl())}/edit/main/manual/_mercado.json" target="_blank" rel="noopener">Editar en GitHub</a><span class="note">o conecta GitHub en ⚙ Ajustes para guardarlo desde aquí</span>`}<button type="button" data-mk="cerrar">Cerrar</button><span class="saved" id="mkMsg"></span></div>
  </div>`; }
async function mkGuardar(){
  const R=ghRepo(), msg=$("mkMsg"); if(!R) return;
  const num=id=>{ const s=($(id).value||"").trim().replace(",","."); return s===""?null:+s; }, f=id=>$(id).value||null;
  const nuevo={naaim:{valor:num("mk_naaim"),fecha:f("mk_naaim_f")},cnn:{valor:num("mk_cnn"),fecha:f("mk_cnn_f")},move:{valor:num("mk_move"),fecha:f("mk_move_f")},
    aaii:{alcistas:num("mk_aaii_b"),bajistas:num("mk_aaii_r"),fecha:f("mk_aaii_f")},
    fedwatch:{mantener:num("mk_fw_m"),bajar:num("mk_fw_b"),subir:num("mk_fw_s"),fecha:f("mk_fedwatch_f"),
      reunion:(((MKH.d||{}).tipos||{}).calendario||{proximas:[]}).proximas.map(r=>r.fin)[0]||null}};
  { const w=nuevo.fedwatch, t=[w.mantener,w.bajar,w.subir].filter(fin).reduce((a,b)=>a+b,0);
    if(t>101){ msg.textContent="Las probabilidades de FedWatch suman más de 100%."; return; }
    if(!t){ w.fecha=null; w.reunion=null; } }
  if(fin(nuevo.aaii.alcistas)&&fin(nuevo.aaii.bajistas)) nuevo.aaii.neutrales=+(100-nuevo.aaii.alcistas-nuevo.aaii.bajistas).toFixed(1);
  for(const k of ["naaim","cnn","move"]) if(nuevo[k].valor==null) nuevo[k].fecha=null;
  if(fin(nuevo.cnn.valor)&&(nuevo.cnn.valor<0||nuevo.cnn.valor>100)){ msg.textContent="El índice de CNN va de 0 a 100."; return; }
  msg.textContent="Guardando…";
  try{
    const path="manual/_mercado.json", url=`/repos/${R.o}/${R.r}/contents/${path}`;
    const g=await gh(url+"?ref=main"); if(!g.ok) throw new Error(ghErr(g.status,g.j));
    const remote=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(g.j.content.replace(/\s/g,"")),c=>c.charCodeAt(0))));
    const mh=remote.mercado_hoy||{}; Object.entries(nuevo).forEach(([k,v])=>{ mh[k]={...(mh[k]||{}),...v}; }); remote.mercado_hoy=mh;
    const bytes=new TextEncoder().encode(JSON.stringify(remote,null,2)+"\n"); let bin=""; for(let i=0;i<bytes.length;i+=8192) bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));
    const r=await gh(url,{method:"PUT",body:JSON.stringify({message:"Mercado hoy: valores manuales desde la web",content:btoa(bin),branch:"main",sha:g.j.sha})});
    if(!r.ok) throw new Error(ghErr(r.status,r.j));
    MKH.man=mh; MKH.editar=false; closeModal(); { const ag=$("agWrap"); if(ag) ag.dataset.gen=""; } renderWatch(); toast("Guardado. La web publicada se actualiza en 1–2 minutos.");
  }catch(e){ msg.textContent=e.message; }
}
function mercadoHtml(){
  if(!MKH.cargado) return `<section class="card mk"><h2>Mercado hoy</h2><p class="note">Cargando indicadores…</p></section>`;
  const D=MKH.d, I=(D&&D.indicadores)||[], G=(D&&D.grupos)||{};
  const ult=I.map(i=>i.fecha).filter(Boolean).sort().at(-1);
  const vivo=LIVE.estado==="vivo"&&mkLiveTickers().some(t=>LIVE.q&&LIVE.q[t]);
  const grupos=Object.entries(G).map(([g,t])=>{ const rows=I.filter(i=>i.grupo===g);
    const extra=g==="riesgo"?mkManualRow("move","MOVE (volatilidad de bonos)"):"";
    return rows.length||extra?`<div class="mkgrp"><h3>${esc(t)}</h3>${rows.map(mkRow).join("")}${extra}</div>`:""; }).join("");
  return `<section class="card mk">
    <div class="mktop"><div><h2>Mercado hoy</h2><p class="sub">${vivo?`<span class="pill up">● Sesión abierta</span> Los ETF se actualizan cada minuto; índices, tipos y materias primas son el último cierre oficial.`:ult?`Último cierre disponible: ${esc(fecha(ult))}. Se actualiza dos veces cada día laborable.`:esc(MKH.err||"")}</p></div>
      ${(n=>`<button type="button" data-mk="editar" aria-expanded="${MKH.editar}"${n?` title="${n} ${n===1?"valor manual tiene":"valores manuales tienen"} un dato nuevo publicado"`:""}>✎ Apuntar valores${n?` <span class="mkbadge" aria-label="${n} pendientes">⚠ ${n}</span>`:""}</button>`)(D?mkPendientes():0)}</div>
    ${MKH.editar?mkEditHtml():""}
    ${D?mkSentHtml():""}
    ${grupos?`<div class="mkgrid">${grupos}</div>`:""}
  </section>`;
}
/* ================= TIPOS DE INTERÉS (Reserva Federal) =================
   Datos en data/_mercado_hoy.json → «tipos» (FRED, Tesoro y calendario oficial del FOMC).
   Las probabilidades de CME FedWatch se apuntan a mano (manual/_mercado.json → mercado_hoy.fedwatch). */
Object.assign(MKINFO,{
  inflacion:{t:"Inflación de EE. UU.",q:"IPC: precios al consumo que publica el BLS (Oficina de Estadísticas Laborales). PCE: precios del gasto de los hogares que publica el BEA. La subyacente quita energía y alimentos, que son muy volátiles.",
    l:"La Fed tiene un objetivo del 2% medido con el PCE, y en la práctica mira el PCE subyacente. Mientras esté claramente por encima del 2%, es difícil que baje tipos; si se acerca o baja del 2%, se abre la puerta a bajadas. El IPC sale unas dos semanas antes que el PCE y por eso mueve más el mercado.",u:"Objetivo de la Fed: 2% (PCE). Dato mensual: 0,2% al mes equivale a unos 2,4% al año."},
  tipo_real:{t:"Tipo real",q:"El tipo de interés descontada la inflación. A corto plazo: el tipo de la Fed menos el PCE subyacente. A largo plazo: el tipo real de los bonos del Tesoro protegidos contra la inflación (TIPS) a 10 años. La inflación esperada sale de comparar el bono normal con el TIPS.",
    l:"Es lo que de verdad frena o anima la economía. Si el tipo real a corto está por encima del neutral (el tipo neutral de la Fed menos su objetivo del 2%), la política es restrictiva. Un tipo real a 10 años alto encarece la financiación a largo plazo y presiona las valoraciones de las compañías de crecimiento.",u:"Inflación esperada a 10 años en torno al 2–2,5%: expectativas ancladas. Por encima del 2,5–3%, el mercado duda de que la Fed controle la inflación."},
  agenda:{t:"Agenda macro",q:"Próximas publicaciones de los datos que más mueven las expectativas de tipos: IPC, informe de empleo, PCE, precios de producción y PIB. Fechas oficiales del BLS y del BEA.",
    l:"Salen a las 8:30 de Nueva York (14:30 en Madrid, 13:30 en las semanas en que los cambios de horario no coinciden). El día del IPC o del empleo, la bolsa y los bonos pueden moverse mucho en minutos. Lo que mueve el precio no es el dato en sí sino la diferencia con lo que esperaban los analistas.",u:"Informe de empleo: suele salir el primer viernes de cada mes. IPC: a mediados de mes. PCE: a final de mes."},
  fed:{t:"Tipos oficiales de la Reserva Federal",q:"El rango objetivo de los fondos federales es el tipo al que se prestan los bancos de EE. UU. a un día y lo fija el Comité de Mercado Abierto (FOMC) en sus ocho reuniones al año. El tipo efectivo es la media a la que se cierran realmente esas operaciones y siempre cae dentro del rango.",
    l:"Es la base de todos los demás tipos: letras, hipotecas, crédito a empresas y la tasa de descuento con la que se valoran las acciones. Subidas: dinero más caro, frenan la inflación y presionan las valoraciones. Bajadas: lo contrario.",u:"Los cambios suelen ser de 25 pb (0,25 puntos). 50 pb o más indica urgencia."},
  fomc:{t:"Reuniones del FOMC",q:"El comité de la Fed se reúne ocho veces al año, dos días seguidos. El segundo día a las 14:00 de Nueva York publica el comunicado con la decisión y media hora después el presidente da una rueda de prensa. Las actas salen tres semanas más tarde.",
    l:"En cuatro de las ocho (marzo, junio, septiembre y diciembre) publica además las proyecciones económicas y el diagrama de puntos, por eso suelen mover más el mercado. Lo que más pesa no es la decisión (normalmente ya descontada) sino el tono del comunicado y de la rueda de prensa sobre las siguientes reuniones.",u:""},
  fedwatch:{t:"CME FedWatch",q:"Herramienta de CME Group que traduce los precios de los futuros sobre los fondos federales en probabilidades de cada decisión en la próxima reunión.",
    l:"Es la referencia que usan los medios cuando dicen «el mercado da un 80% a una bajada». Cambia a diario con los datos de inflación y empleo y con lo que dicen los miembros de la Fed. Cuando la Fed decide algo con menos del 60% de probabilidad, suele haber sorpresa y movimiento fuerte.",u:"Se apunta a mano: CME no tiene una API gratuita."},
  expectativas:{t:"Lo que descuentan las letras del Tesoro",q:"Compara la rentabilidad de las letras y bonos del Tesoro a 3 y 6 meses, 1 y 2 años con el tipo efectivo de la Fed. Si las letras rinden menos que el tipo actual, el mercado espera bajadas en ese plazo; si rinden más, subidas.",
    l:"Es una aproximación gratuita y oficial a lo que da FedWatch, y muestra el camino a más largo plazo. No es exacta: las letras incluyen una pequeña prima y les afecta la oferta del Tesoro, así que diferencias de menos de 15 pb se leen como «sin cambios».",u:"−25 pb ≈ una bajada descontada en ese plazo · +25 pb ≈ una subida."},
  puntos:{t:"Diagrama de puntos de la Fed",q:"Cada miembro del FOMC pone un punto donde cree que deberían estar los tipos a final de cada año. Aquí se muestra la mediana. Se publica en las reuniones de marzo, junio, septiembre y diciembre.",
    l:"Es el plan de la propia Fed, no una promesa. Compáralo con lo que descuenta el mercado: si el mercado espera más bajadas que la Fed, cualquier dato de inflación alto puede provocar correcciones. El «largo plazo» es el tipo neutral, el que ni frena ni estimula la economía.",u:""},
  curva:{t:"Pendiente de la curva de tipos",q:"Diferencia entre la rentabilidad del bono a 10 años y la de los plazos cortos (2 años y 3 meses), en puntos básicos.",
    l:"Normalmente es positiva: prestar a más plazo exige más rentabilidad. Cuando se invierte (negativa), el mercado espera bajadas de tipos por una economía más débil; ha precedido a casi todas las recesiones de EE. UU. desde los años setenta, con un margen de 6 a 24 meses. La señal de peligro suele llegar cuando vuelve a positiva tras una inversión larga.",u:"10a−3m es la que sigue la Fed de Nueva York para su modelo de probabilidad de recesión."},
});
MKLINK.fedwatch=["CME FedWatch","https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html"];
const MES3=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
function tpDias(ini,fin){ const a=new Date(ini+"T12:00:00"), b=new Date(fin+"T12:00:00");
  return a.getMonth()===b.getMonth()?`${a.getDate()}–${b.getDate()} ${MES3[b.getMonth()]}`:`${a.getDate()} ${MES3[a.getMonth()]}–${b.getDate()} ${MES3[b.getMonth()]}`; }
function tpPct(v,d=2){ return fin(v)?nf(v,d)+"%":"–"; }
function tpPb(v){ return fin(v)?`${v>0?"+":v<0?"−":""}${nf(Math.abs(v),0)} pb`:"–"; }
function tpLect(l){ return l==="bajadas"?`<span class="pill up">bajadas</span>`:l==="subidas"?`<span class="pill down">subidas</span>`:l?`<span class="pill neutral">sin cambios</span>`:""; }
function tpEnlaces(r,prox){ const hoy=new Date().toISOString().slice(0,10), L=[];
  if(!prox||r.fin<=hoy) L.push(`<a class="mkgo" href="${esc(r.comunicado)}" target="_blank" rel="noopener noreferrer">Comunicado ↗</a>`,`<a class="mkgo" href="${esc(r.rueda_prensa)}" target="_blank" rel="noopener noreferrer">Rueda de prensa ↗</a>`);
  if(r.diagrama&&(!prox||r.fin<=hoy)) L.push(`<a class="mkgo" href="${esc(r.diagrama)}" target="_blank" rel="noopener noreferrer">Proyecciones ↗</a>`);
  if(!prox) L.push(r.actas?`<a class="mkgo" href="${esc(r.actas)}" target="_blank" rel="noopener noreferrer">Actas ↗</a>`:`<span class="note">Actas el ${esc(fecha(r.actas_fecha))}</span>`);
  return L.join(""); }
function tpPrevision(D,F){ if(!D||!D.anios) return "";
  const y=new Date().getFullYear(), sel=D.anios.filter(a=>a.anio===y||a.anio===y+1); if(!sel.length) return "";
  const mid=(F.inferior+F.superior)/2, txt=v=>{ const n=Math.round((v-mid)*4); return n===0?"como ahora":`${Math.abs(n)} ${n<0?"bajada":"subida"}${Math.abs(n)>1?"s":""} más`; };
  return `<div class="tpsub"><span class="eyebrow">Lo que prevé la Fed ${mkI("puntos")}</span>
    ${sel.map(a=>`<div class="tprow"><span>Final de ${a.anio}</span><span class="tpv">${tpPct(a.mediana,2)}</span><span class="note">${txt(a.mediana)}</span></div>`).join("")}
    <p class="note tpsm">Mediana del diagrama de puntos${D.reunion?` (${esc(fecha(D.reunion))})`:""}${fin(D.largo_plazo)?` · largo plazo ${tpPct(D.largo_plazo,2)}`:""}. <a class="mkgo" href="${esc(D.url)}" target="_blank" rel="noopener noreferrer">FRED ↗</a></p></div>`; }
function tiposHtml(){
  const T=MKH.d&&MKH.d.tipos; if(!MKH.cargado) return "";
  if(!T||!T.calendario) return `<section class="card mk tp"><h2>Tipos de interés e inflación · EE. UU.</h2><p class="note">Sin datos todavía: se rellenan en la próxima ejecución del Action «Mercado hoy».</p></section>`;
  const F=T.fed, C=T.calendario, P=(C.proximas||[])[0], U=C.ultima, D=T.diagrama, M=T.mercado, K=T.pendiente;
  const fw=MKH.man.fedwatch||{}, fwOk=fin(fw.mantener)||fin(fw.bajar)||fin(fw.subir), fwVieja=fwOk&&P&&fw.reunion&&fw.reunion!==P.fin;
  const hoyIso=new Date().toISOString().slice(0,10), dias=P?Math.round((new Date(P.fin+"T12:00:00")-new Date(hoyIso+"T12:00:00"))/864e5):null;
  const cFed=F?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Tipos oficiales de la Fed ${mkI("fed")}</span>${F.desactualizado?`<span class="src warn">sin actualizar</span>`:srcTag({fuente:"Fed vía FRED",fecha:F.fecha,url:F.url})}</div>${mkInfoPanel("fed")}
      <div class="mkbig"><b>${nf(F.inferior,2)}–${nf(F.superior,2)}%</b></div>
      ${U&&U.decision?`<div><span class="pill ${U.decision.pb>0?"down":U.decision.pb<0?"up":"neutral"}">${esc(U.decision.texto)}</span> <span class="note">en la reunión del ${esc(tpDias(U.inicio,U.fin))}</span></div>`:""}
      <div class="mkprev">${F.efectivo?`<span><small>tipo efectivo</small> ${tpPct(F.efectivo.valor)}</span>`:""}${F.ultimo_cambio?`<span><small>último cambio</small> ${tpPb(F.ultimo_cambio.pb)} · ${esc(fecha(F.ultimo_cambio.fecha))}</span>`:""}</div>
      ${tpPrevision(D,F)}
    </div>`:"";
  const cFomc=P?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Próxima reunión de la Fed ${mkI("fomc")}</span><a class="mkgo" href="${esc(C.url)}" target="_blank" rel="noopener noreferrer">Calendario ↗</a></div>${mkInfoPanel("fomc")}
      <div class="mkbig"><b>${esc(tpDias(P.inicio,P.fin))}</b><span class="pill ${dias<=7?"mid":"neutral"}">${dias===0?"hoy":dias===1?"mañana":"en "+dias+" días"}</span></div>
      <p class="note">Decisión el ${esc(fecha(P.fin))} a las <b>${esc(P.hora_madrid)}</b> (hora de Madrid)${P.proyecciones?" · con proyecciones y diagrama de puntos":""}.</p>
      ${dias===0?`<div class="tplinks">${tpEnlaces(P,true)}</div>`:""}
      ${U?`<div class="tpult"><span class="note">Última: ${esc(tpDias(U.inicio,U.fin))}${U.decision?" · "+esc(U.decision.texto.toLowerCase()):""}</span><div class="tplinks">${tpEnlaces(U,false)}</div></div>`:""}
      ${(C.proximas||[]).length>1?`<p class="note">Siguientes: ${C.proximas.slice(1).map(r=>esc(tpDias(r.inicio,r.fin))+(r.proyecciones?"*":"")).join(" · ")} <span title="Con proyecciones y diagrama de puntos">(* con diagrama)</span></p>`:""}
    </div>`:"";
  const fwBar=fwOk?`<div class="mkbar3" role="img" aria-label="Mantener ${tpPct(fw.mantener,1)}, bajar ${tpPct(fw.bajar,1)}, subir ${tpPct(fw.subir,1)}"><span class="n" style="width:${+fw.mantener||0}%"></span><span class="b" style="width:${+fw.bajar||0}%"></span><span class="r" style="width:${+fw.subir||0}%"></span></div>
      <div class="mk3"><span><i class="n"></i>Mantener <b>${tpPct(fw.mantener,1)}</b></span><span><i class="b"></i>Bajar <b>${tpPct(fw.bajar,1)}</b></span><span><i class="r"></i>Subir <b>${tpPct(fw.subir,1)}</b></span></div>`:"";
  const cExp=`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">¿Qué espera el mercado? ${mkI("fedwatch")}</span>${fwOk?srcTag({manual:true,fecha:fecha(fw.fecha),fuente:"CME FedWatch · introducido a mano"}):`<span class="src off">manual</span>`}</div>${mkInfoPanel("fedwatch")}
      ${fwOk?`<p class="note" style="margin:0">Probabilidades para la reunión del ${esc(P?tpDias(P.inicio,P.fin):"")}${fwVieja?` <span class="src warn">son de otra reunión: actualízalas</span>`:""}</p>${fwBar}`:`<p class="note">Apunta las probabilidades de FedWatch con «✎ Apuntar valores» (arriba, en Mercado hoy).</p>`}
      ${mkA("fedwatch","Consultar CME FedWatch")}
      ${M?`<div class="tpsub"><span class="eyebrow">Letras del Tesoro frente al tipo efectivo ${mkI("expectativas")}</span>${mkInfoPanel("expectativas")}
        ${M.plazos.map(p=>`<div class="tprow"><span>${esc(p.plazo)}</span><span class="tpv">${tpPct(p.valor)} <small>${tpPb(p.dif_pb)}</small></span>${tpLect(p.lectura)}</div>`).join("")}
        ${srcTag({fuente:M.fuente,fecha:M.plazos[0].fecha,url:M.url})}</div>`:""}
    </div>`;
  const I=T.inflacion, G=T.agenda, MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"], mesTxt=m=>m?`${MES[+m.slice(5,7)-1]}-${m.slice(2,4)}`:"";
  const infRow=(x,obj)=>x&&fin(x.interanual)?`<div class="tprow"><span>${esc(x.nombre)}</span><span class="tpv">${tpPct(x.interanual,1)} <small>${fin(x.anterior)?"ant. "+nf(x.anterior,1)+"%":""}</small></span><span class="note">${esc(mesTxt(x.mes))}</span></div>`:"";
  const cInfl=I&&(I.ipc||I.pce_sub)?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Inflación ${mkI("inflacion")}</span>${srcTag({fuente:"BLS y BEA vía FRED",fecha:(I.pce_sub||I.ipc).mes+"-01",url:(I.pce_sub||I.ipc).url})}</div>
      ${I.pce_sub&&fin(I.pce_sub.interanual)?`<div class="mkbig"><b>${tpPct(I.pce_sub.interanual,1)}</b><span class="pill ${I.pce_sub.interanual>2.5?"down":I.pce_sub.interanual>2.1?"mid":"up"}">${I.pce_sub.interanual>2.5?"lejos del 2%":I.pce_sub.interanual>2.1?"cerca del 2%":"en el objetivo"}</span></div><p class="note" style="margin:0">PCE subyacente, la que mira la Fed (objetivo 2%).</p>`:""}
      <div>${infRow(I.ipc)}${infRow(I.ipc_sub)}${infRow(I.pce)}${infRow(I.pce_sub)}</div>
      ${I.ipc&&fin(I.ipc.mensual)?`<p class="note tpsm">IPC general en el mes: ${mkSign(I.ipc.mensual,1)}</p>`:""}
    </div>`:"";
  const R=I&&I.real_corto, mi=k=>I&&I[k]?`<div class="tprow"><span>${esc(I[k].nombre)}</span><span class="tpv">${tpPct(I[k].valor)} <small>${fin(I[k].hace_1m)?"hace 1 mes "+nf(I[k].hace_1m,2)+"%":""}</small></span><span></span></div>`:"";
  const cReal=I&&(R||I.real_10a)?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Tipo real ${mkI("tipo_real")}</span>${I.real_10a?srcTag({fuente:"Fed y Tesoro vía FRED",fecha:I.real_10a.fecha,url:I.real_10a.url}):""}</div>
      ${R?`<div class="mkbig"><b>${tpPct(R.valor)}</b>${R.lectura?`<span class="pill ${R.lectura==="restrictiva"?"down":R.lectura==="expansiva"?"up":"neutral"}">política ${esc(R.lectura)}</span>`:""}</div>
        <p class="note" style="margin:0">Tipo de la Fed (${tpPct(R.base,3)}) menos PCE subyacente (${tpPct(R.inflacion,1)})${fin(R.neutral)?`. Neutral según la Fed: ${tpPct(R.neutral,1)}`:""}.</p>`:""}
      <div>${mi("real_10a")}${mi("esperada_10a")}${mi("esperada_5a5a")}</div>
    </div>`:"";
  const pend=(k,l)=>K&&K[k]?`<div class="tprow"><span>${l}</span><span class="tpv">${tpPb(K[k].pb)}</span>${K[k].pb<0?`<span class="pill down">invertida</span>`:`<span class="pill neutral">positiva</span>`}</div>${fin(K[k].hace_1m)?`<p class="note tpsm">Hace un mes: ${tpPb(K[k].hace_1m)}</p>`:""}`:"";
  const cCurva=K?`<div class="mkcard">
      <div class="mkh"><span class="eyebrow">Pendiente de la curva ${mkI("curva")}</span>${srcTag({fuente:K.fuente,fecha:(K["10a_2a"]||K["10a_3m"]).fecha,url:K.url})}</div>${mkInfoPanel("curva")}
      ${pend("10a_2a","10 años − 2 años")}${pend("10a_3m","10 años − 3 meses")}
    </div>`:"";
  return `<section class="card mk tp">
    <div class="mktop"><div><h2>Tipos de interés e inflación · EE. UU.</h2><p class="sub">Tipos de la Fed y su calendario, lo que esperan el mercado y la propia Fed, e inflación.</p></div></div>
    <div class="tpcols">
      <div class="tpcol"><div class="o1">${cFed}</div><div class="o2">${cFomc}</div></div>
      <div class="tpcol"><div class="o3">${cExp}</div><div class="o6">${cCurva}</div></div>
      <div class="tpcol"><div class="o4">${cInfl}</div><div class="o5">${cReal}</div></div>
    </div>
  </section>`;
}
/* ================= AGENDA MACRO (sección propia del menú principal) =================
   Fechas oficiales (BLS, BEA y Fed vía FRED) y gráficos propios con las series oficiales de FRED.
   El calendario con previsiones de los analistas es el widget de TradingView: plegado y cargado al abrirlo. */
const AGCH=[]; const AGCAL={abierto:lsGet("valorador.agcal.abierto")==="1"};
const AG_OFICIAL={ipc:["BLS","https://www.bls.gov/cpi/"],empleo:["BLS","https://www.bls.gov/news.release/empsit.nr0.htm"],
  pce:["BEA","https://www.bea.gov/data/personal-consumption-expenditures-price-index"],ipp:["BLS","https://www.bls.gov/ppi/"],
  pib:["BEA","https://www.bea.gov/data/gdp/gross-domestic-product"],fomc:["Fed","https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"]};
const AG_TEXTO={ipc:"Precios al consumo. Es el dato de inflación que más mueve al mercado porque sale antes que el PCE.",
  empleo:"Empleos creados fuera del sector agrario y tasa de paro. Un mercado laboral fuerte da margen a la Fed para mantener o subir tipos.",
  pce:"La inflación que usa la Fed para su objetivo del 2%. Sale con el dato de renta y gasto de los hogares.",
  ipp:"Precios que cobran los productores. Suele anticipar parte de lo que llegará al IPC.",
  pib:"Crecimiento de la economía, en tasa trimestral anualizada. La primera estimación es la que más mueve."};
function agEventos(){ const T=MKH.d&&MKH.d.tipos; if(!T) return [];
  const G=T.agenda, C=T.calendario||{}, P=(C.proximas||[])[0], U=C.ultima;
  return [...((G&&G.items)||[]).filter(x=>x.fecha).map(x=>({...x})),
    ...(P?[{id:"fomc",nombre:"Decisión de tipos de la Fed",fecha:P.fin,hora_madrid:P.hora_madrid,url:C.url,ultimo:U&&U.decision?U.decision.texto.toLowerCase()+" ("+tpDias(U.inicio,U.fin)+")":""}]:[])]
    .sort((a,b)=>a.fecha<b.fecha?-1:a.fecha>b.fecha?1:0); }
function agCuando(d,h){ const hoy=new Date(), hi=`${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,"0")}-${String(hoy.getDate()).padStart(2,"0")}`;
  const n=Math.round((new Date(d+"T12:00:00")-new Date(hi+"T12:00:00"))/864e5);
  const hm=hoy.toLocaleTimeString("es-ES",{timeZone:"Europe/Madrid",hour:"2-digit",minute:"2-digit",hour12:false});
  return n===0&&h&&hm>=h?`<span class="pill neutral">publicado hoy</span>`:n===0?`<span class="pill mid">hoy</span>`:n===1?`<span class="pill mid">mañana</span>`:n<=7?`<span class="pill neutral">en ${n} días</span>`:`<span class="note">en ${n} días</span>`; }
function agFechaTxt(d){ const x=new Date(d+"T12:00:00"); return `${["dom","lun","mar","mié","jue","vie","sáb"][x.getDay()]} ${x.getDate()} ${MES3[x.getMonth()]}`; }
function agendaHtml(){
  const T=MKH.d&&MKH.d.tipos; if(!MKH.cargado||!T) return "";
  const G=T.agenda, ev=agEventos();
  if(!ev.length) return `<section class="card mk ag"><h2>Agenda macro · EE. UU.</h2><p class="note">Sin fechas todavía: se rellenan en la próxima ejecución del Action «Mercado hoy».</p></section>`;
  const filas=ev.slice(0,8).map(x=>{ const of=AG_OFICIAL[x.id]||["",x.url];
    return `<tr><td class="agd"><b>${esc(agFechaTxt(x.fecha))}</b><small>${esc(x.hora_madrid||"")}</small></td>
      <td><b>${esc(x.nombre)}</b>${x.ultimo?`<small>Último: ${esc(x.ultimo)}</small>`:""}</td>
      <td class="agc">${agCuando(x.fecha,x.hora_madrid)}</td>
      <td class="agl"><a class="mkgo" href="${esc(of[1])}" target="_blank" rel="noopener noreferrer">${esc(of[0])} ↗</a></td></tr>`; }).join("");
  const items=((G&&G.items)||[]).filter(x=>x.graficos&&x.graficos.length);
  const orden=["ipc","empleo","pce","ipp","pib"];
  items.sort((a,b)=>orden.indexOf(a.id)-orden.indexOf(b.id));
  const cards=items.map(x=>{ const of=AG_OFICIAL[x.id]||["",x.url];
    return `<div class="mkcard agcard">
      <div class="mkh"><span class="eyebrow">${esc(x.nombre)}</span>${x.fecha?`<span class="note">próximo: <b>${esc(agFechaTxt(x.fecha))}</b> ${esc(x.hora_madrid||"")}</span>`:""}</div>
      ${x.ultimo?`<div class="agult">${esc(x.ultimo)}</div>`:""}
      <div class="agch"><canvas id="agch_${esc(x.id)}" aria-label="Gráfico de ${esc(x.nombre)}"></canvas></div>
      <p class="note tpsm">${esc(AG_TEXTO[x.id]||"")}</p>
      <div class="tplinks"><a class="mkgo" href="${esc(of[1])}" target="_blank" rel="noopener noreferrer">Fuente oficial (${esc(of[0])}) ↗</a>${x.graficos.map(g=>`<a class="mkgo" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${esc(g.id)} en FRED ↗</a>`).join("")}</div>
    </div>`; }).join("");
  return `<section class="card mk ag">
    <div class="mktop"><div><h2>Agenda macro · EE. UU. ${mkI("agenda")}</h2><p class="sub">Los datos que mueven las expectativas de tipos. Horas de Madrid; fechas oficiales del BLS, el BEA y la Fed.</p></div>
      ${G?`<a class="mkgo" href="${esc(G.url)}" target="_blank" rel="noopener noreferrer">Calendario de FRED ↗</a>`:""}</div>
    <div class="agtab"><table><thead><tr><th>Fecha</th><th>Publicación y último dato</th><th>Cuándo</th><th style="text-align:right">Fuente</th></tr></thead><tbody>${filas}</tbody></table></div>
    ${cards?`<div class="aggrid">${cards}</div>`:""}
    <div class="agcal">
      <button type="button" class="mkmaph" data-agcal="toggle" aria-expanded="${AGCAL.abierto}" aria-controls="agcalBody"><span class="mkchev" aria-hidden="true">▸</span><span><b>Calendario con previsiones de los analistas</b><span class="note"> Widget de TradingView, con el consenso y el dato publicado</span></span></button>
      <div id="agcalBody"${AGCAL.abierto?"":" hidden"}><div class="agcalbox" id="agcalBox"></div>
        <p class="note mkmapsrc">Calendario de <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a> (no son datos oficiales). Solo EE. UU., importancia media y alta.</p></div>
    </div>
  </section>`;
}
function agCalCargar(){ const box=$("agcalBox"); if(!box) return; const tema=mapaOscuro()?"dark":"light";
  if(box.dataset.tema===tema&&box.firstChild) return; box.dataset.tema=tema;
  box.innerHTML=`<div class="tradingview-widget-container" style="height:100%;width:100%"><div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>`;
  const sc=document.createElement("script"); sc.src="https://s3.tradingview.com/external-embedding/embed-widget-events.js"; sc.async=true;
  sc.textContent=JSON.stringify({colorTheme:tema,isTransparent:false,width:"100%",height:"100%",locale:"es",importanceFilter:"0,1",countryFilter:"us"});
  sc.onerror=()=>{ box.innerHTML=`<p class="note mkmapload">No se ha podido cargar el calendario de TradingView (bloqueador de anuncios o sin conexión).</p>`; };
  box.querySelector(".tradingview-widget-container").appendChild(sc); }
function agCalToggle(){ AGCAL.abierto=!AGCAL.abierto; lsSet("valorador.agcal.abierto",AGCAL.abierto?"1":"0");
  const b=$("agcalBody"), h=document.querySelector("[data-agcal=toggle]"); if(!b) return; b.hidden=!AGCAL.abierto; if(h) h.setAttribute("aria-expanded",AGCAL.abierto); if(AGCAL.abierto) agCalCargar(); }
function agDibujar(){
  AGCH.splice(0).forEach(c=>{ try{c.destroy();}catch(e){} });
  const G=MKH.d&&MKH.d.tipos&&MKH.d.tipos.agenda; if(!G||!window.Chart) return; setDefaults();
  const MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"], lab=m=>`${MES[+m.slice(5,7)-1]} ${m.slice(2,4)}`;
  const c1=V("--accent")||"#2563eb", c2=V("--muted")||"#888", good=V("--good"), crit=V("--crit");
  for(const x of G.items||[]){ const el=$("agch_"+x.id); if(!el||!x.graficos||!x.graficos.length) continue;
    const g0=x.graficos[0], labels=g0.puntos.map(p=>x.id==="pib"?`${Math.floor((+p[0].slice(5,7)-1)/3)+1}T${p[0].slice(2,4)}`:lab(p[0]));
    let cfg;
    if(x.id==="empleo"){ const u=x.graficos[1], um=u?Object.fromEntries(u.puntos):{};
      cfg={type:"bar",data:{labels,datasets:[{type:"bar",label:g0.nombre,data:g0.puntos.map(p=>p[1]),backgroundColor:g0.puntos.map(p=>p[1]>=0?alpha(good,.75)||good:alpha(crit,.75)||crit),yAxisID:"y",order:2},
        ...(u?[{type:"line",label:"Tasa de paro (%)",data:g0.puntos.map(p=>um[p[0]]??null),borderColor:c2,backgroundColor:c2,pointRadius:0,borderWidth:1.8,yAxisID:"y2",order:1,spanGaps:true}]:[])]},
        options:{maintainAspectRatio:false,plugins:{legend:{display:true,position:"top",align:"start",labels:{boxWidth:10}},tooltip:{callbacks:{label:c=>c.dataset.yAxisID==="y2"?` paro ${nf(c.parsed.y,1)}%`:` ${c.parsed.y>=0?"+":""}${nf(c.parsed.y,0)} mil empleos`}}},
          scales:{x:{...axisX,ticks:{maxTicksLimit:6}},y:{...axisY({}),position:"left"},y2:{...axisY({zero:false,d:1,suf:"%"}),position:"right",grid:{display:false}}}}};
    } else if(x.id==="pib"){
      cfg={type:"bar",data:{labels,datasets:[{label:g0.nombre,data:g0.puntos.map(p=>p[1]),backgroundColor:g0.puntos.map(p=>p[1]>=0?alpha(c1,.75)||c1:alpha(crit,.75)||crit)}]},
        options:{maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${c.parsed.y>=0?"+":""}${nf(c.parsed.y,1)}% anualizado`}}},scales:{x:{...axisX,ticks:{maxTicksLimit:6}},y:axisY({d:1,suf:"%"})}}};
    } else {
      const obj=x.id==="ipc"||x.id==="pce";
      const ds=x.graficos.map((g,i)=>({label:g.nombre,data:g.puntos.map(p=>p[1]),borderColor:i?c2:c1,backgroundColor:i?c2:c1,borderWidth:i?1.5:2.2,pointRadius:0,tension:.25,borderDash:i?[4,3]:undefined}));
      if(obj) ds.push({label:"Objetivo de la Fed (2%)",data:labels.map(()=>2),borderColor:alpha(good,.7)||good,borderWidth:1,borderDash:[2,3],pointRadius:0});
      cfg={type:"line",data:{labels,datasets:ds},options:{maintainAspectRatio:false,interaction:{mode:"index",intersect:false},
        plugins:{legend:{display:true,position:"top",align:"start",labels:{boxWidth:10}},tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${nf(c.parsed.y,1)}%`}}},
        scales:{x:{...axisX,ticks:{maxTicksLimit:6}},y:axisY({zero:false,d:1,suf:"%"})}}};
    }
    try{ AGCH.push(new Chart(el,cfg)); }catch(e){ console.error(e); }
  }
}
/* ================= INICIO · termómetro diario del mercado (Propuesta 1d) =================
   Todo sale de data/_mercado_hoy.json (automático) y manual/_mercado.json (lo que apuntas a mano).
   Colores con las variables del tema, para que el modo oscuro de Ajustes funcione igual. */
const mes_es=m=>`${MES3[+String(m).slice(5,7)-1]}-${String(m).slice(2,4)}`;
const FGV={vista:lsGet("valorador.fgvista")==="vel"?"vel":"evo"};
const IH_DIAS=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const IH_MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const IH_MAL=new Set(["vix","vix3m","vxn","move","ovx","gvz","us3m","us2y","us5y","us10y","us30y","euro10y","dif_hy","dif_ig","hipoteca"]);
const IH_NEUTRO=new Set(["dolar","eurusd","usdjpy","gbpusd","usdcny","oro","plata","cobre","uranio","wti","brent","gas","bitcoin","ethereum"]);
function ihMadrid(){ const p={}; new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).forEach(x=>p[x.type]=x.value);
  return {iso:`${p.year}-${p.month}-${p.day}`,hm:`${p.hour}:${p.minute}`}; }
const ihDate=iso=>new Date(iso+"T12:00:00");
const ihF=iso=>{ if(!iso) return ""; const d=ihDate(iso.slice(0,10)); return `${d.getDate()}-${MES3[d.getMonth()]}`; };
const ihDiasHasta=iso=>Math.round((ihDate(iso)-ihDate(ihMadrid().iso))/864e5);
const ihInd=id=>((MKH.d&&MKH.d.indicadores)||[]).find(i=>i.id===id);
function ihMove(){ const m=MKH.man.move||{};
  return {id:"move",nombre:"MOVE",corto:"Volatilidad de bonos",grupo:"volatilidad",seccion:"Volatilidad",unidad:"pts",manual:true,
    valor:fin(m.valor)?m.valor:null,fecha:m.fecha,fuente:"ICE BofA · introducido a mano",url:mkUrl("move"),vacio:!fin(m.valor)}; }
function ihEf(i){ return IH_NEUTRO.has(i.id)?0:IH_MAL.has(i.id)?-1:1; }
/* valor, variación y color de un indicador (con el precio en vivo del Worker si es un ETF en sesión) */
function ihDato(i){
  if(!i||i.vacio) return {v:"–",ch:"sin apuntar",mag:0,cls:"ne",vacio:true};
  const x=mkVar(i); let ch="—",mag=0,sg=0;
  if(fin(x.pb)&&!x.vivo){ sg=Math.sign(Math.round(x.pb)); ch=sg?`${sg>0?"▲":"▼"} ${nf(Math.abs(x.pb),0)} pb`:"= 0 pb"; mag=Math.abs(x.pb)/10; }
  else if(fin(x.pct)){ sg=Math.sign(x.pct); ch=`${sg>0?"▲":sg<0?"▼":""} ${nf(Math.abs(x.pct),2)}%`.trim(); mag=Math.abs(x.pct); }
  const g=sg*ihEf(i);
  return {v:mkFmt(i,x.v),ch,mag,sg,cls:g>0?"up":g<0?"dn":"ne",vivo:!!x.vivo,hora:x.hora,ref:x.ref}; }
function ihSub(i,d,ultima){ /* línea pequeña bajo el nombre: fuente corta y fecha (o «en vivo») */
  if(i.vacio) return `<small>${esc(i.corto)}</small>`;
  const hh=d.vivo&&d.hora?new Date(d.hora).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"}):"";
  const f=d.vivo?`<span class="ihlive">● en vivo ${esc(hh)}</span>`:(i.manual?`manual ${esc(ihF(i.fecha))}`:esc(ihF(i.fecha)));
  const viejo=!d.vivo&&ultima&&i.fecha&&i.fecha<ultima;
  return `<small class="${i.desactualizado?"ihwarn":viejo?"ihold":""}" title="${esc((i.fuente||"")+(i.nota?" · "+i.nota:"")+(i.desactualizado?" · la fuente no respondió en la última actualización":""))}">${esc(i.corto||i.fuente||"")} · ${f}${d.ref?` · <span class="ihref">${esc(i.vivo.ticker)} ahora ${d.ref.var_pct>0?"+":"−"}${nf(Math.abs(d.ref.var_pct),2)}%</span>`:""}</small>`; }
const ihUltima=()=>{ const s=ihInd("sp500"); return s&&s.fecha; };

/* ---------- titular y resumen automáticos ---------- */
function ihTitular(){
  const sp=ihInd("sp500"), nq=ihInd("nasdaq"), y=ihInd("us10y"); if(!sp) return {h:"Mercado hoy",p:""};
  const a=mkVar(sp), b=nq?mkVar(nq):null, pa=a.pct, pb=b&&b.pct, med=fin(pb)?(pa+pb)/2:pa;
  const bolsa=!fin(med)?"La bolsa, sin datos":med>=0.8?"La bolsa sube con fuerza":med>=0.2?"La bolsa sube":med<=-0.8?"La bolsa cae con fuerza":med<=-0.2?"La bolsa cae":"La bolsa, sin apenas cambios";
  const pbY=y&&fin(y.var)?y.var*100:NaN;
  const tipos=!fin(pbY)?"":pbY>=5?" y los tipos repuntan":pbY<=-5?" y los tipos bajan":" con los tipos estables";
  const cuando=a.vivo?"hoy":"el "+IH_DIAS[ihDate(sp.fecha).getDay()];
  const v=x=>`${x>0?"sube":"cae"} un ${nf(Math.abs(x),1)}%`;
  let p=fin(pa)?`El S&P 500 ${v(pa)}${fin(pb)?` y el Nasdaq-100 ${pb*pa>0?"un "+nf(Math.abs(pb),1)+"%":v(pb)}`:""} ${cuando}.`:"";
  if(y) p+=` El bono a 10 años está en el ${nf(y.valor,2)}%${y.valor>=4.9&&y.valor<5?" y roza el 5%":""}.`;
  const T=MKH.d.tipos||{}, M=T.mercado, P=((T.calendario||{}).proximas||[])[0];
  if(M&&M.plazos&&M.plazos.length&&P){ const l=M.plazos[M.plazos.length-1].lectura;
    const d=ihDate(P.fin); p+=` Las letras descuentan ${l==="subidas"?"subidas":l==="bajadas"?"bajadas":"tipos sin cambios"} antes de la Fed del ${d.getDate()} de ${IH_MESES[d.getMonth()]}.`; }
  const e=ihProximo(); if(e){ const n=ihDiasHasta(e.fecha); if(n<=1) p+=` ${n===0?"Hoy":"Mañana"}, ${e.corto.toLowerCase()}.`; }
  return {h:bolsa+tipos,p}; }
const IH_CORTO={ipc:"IPC",empleo:"Informe de empleo",pce:"PCE",ipp:"Precios de producción",pib:"PIB",ventas:"Ventas minoristas",paro_sem:"Peticiones de paro",jolts:"Ofertas de empleo (JOLTS)",umich:"Confianza del consumidor",vivienda:"Viviendas iniciadas",fomc:"Decisión de la Fed"};
function ihProximo(){ const {iso,hm}=ihMadrid();
  return agEventos().map(x=>({...x,corto:IH_CORTO[x.id]||x.nombre})).find(x=>x.fecha>iso||(x.fecha===iso&&(!x.hora_madrid||hm<x.hora_madrid))); }
function ihSesion(){ /* estado de Wall Street y cuándo abre, en hora de Madrid */
  if(enHorario()) return {abierta:true,t:"Sesión abierta · cierra a las "+ihHoraNY(16,0)};
  const n=nyNow(); let d=0; const dow=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(n.dow);
  if(n.min>=960||dow===0||dow===6){ d=1; while([0,6].includes((dow+d)%7)) d++; }
  return {abierta:false,t:`Cerrado · abre ${d===0?"hoy":d===1?"mañana":"el "+IH_DIAS[(new Date().getDay()+d)%7]} a las ${ihHoraNY(9,30)}`}; }
function ihHoraNY(h,m){ /* hora de Madrid equivalente a h:m de Nueva York hoy */
  const now=new Date(), ny=new Date(now.toLocaleString("en-US",{timeZone:"America/New_York"})), md=new Date(now.toLocaleString("en-US",{timeZone:"Europe/Madrid"}));
  const dif=Math.round((md-ny)/36e5), hh=(h+dif+24)%24; return `${hh}:${String(m).padStart(2,"0")}`; }

/* ---------- cabecera: titular + miedo y codicia + franja de cotizaciones ---------- */
function ihFgPanel(){
  const S=(MKH.d&&MKH.d.sentimiento)||{}, F=S.miedo_codicia, cnn=MKH.man.cnn||{};
  if(!F) return `<div class="ihfg"><span class="iheb">Miedo y codicia</span><p class="note">Sin datos todavía.</p></div>`;
  const tone=F.valor<25?"crit":F.valor<45?"serious":F.valor<=55?"ne":F.valor<=75?"goodl":"good";
  let graf;
  if(FGV.vista==="evo"){ const s=(F.serie||[]).filter(p=>fin(p[1])), x=i=>(i*396/Math.max(1,s.length-1)).toFixed(1), y=v=>(100-v).toFixed(1);
    const L=s.map((p,i)=>`${i?"L":"M"}${x(i)} ${y(p[1])}`).join(" ");
    graf=s.length>1?`<svg class="ihevo" viewBox="0 0 400 100" role="img" aria-label="Índice de miedo y codicia en las últimas ${s.length} sesiones: de ${nf(s[0][1],0)} el ${ihF(s[0][0])} a ${nf(F.valor,0)} el ${ihF(F.fecha)}.">
      <rect class="zg" x="0" y="0" width="400" height="25"/><rect class="zr" x="0" y="75" width="400" height="25"/><line class="mid" x1="0" x2="400" y1="50" y2="50"/>
      <path class="ar" d="${L} L${x(s.length-1)} 100 L0 100 Z"/><path class="ln" d="${L}"/><circle class="pt" cx="${x(s.length-1)}" cy="${y(s.at(-1)[1])}" r="4"/>
      <text x="4" y="12" class="tg">Codicia</text><text x="4" y="96" class="tr">Miedo</text></svg>
      <div class="ihax"><span>${esc(ihF(s[0][0]))}</span><span>${s.length} sesiones</span><span>${esc(ihF(s.at(-1)[0]))}</span></div>`:"";
  } else {
    const pt=(v,r)=>{ const a=Math.PI*(1-Math.max(0,Math.min(100,v))/100); return [(110+r*Math.cos(a)).toFixed(1),(110-r*Math.sin(a)).toFixed(1)]; }, n=pt(F.valor,70), c=fin(cnn.valor)?pt(cnn.valor,90):null;
    graf=`<svg class="ihvel" viewBox="0 0 220 132" role="img" aria-label="Velocímetro: ${nf(F.valor,0)} sobre 100, ${esc(F.etiqueta)}${c?`. CNN marca ${nf(cnn.valor,0)}`:""}.">
      <path class="a1" d="M20 110 A90 90 0 0 1 46.36 46.36"/><path class="a2" d="M46.36 46.36 A90 90 0 0 1 95.92 21.11"/><path class="a3" d="M95.92 21.11 A90 90 0 0 1 124.08 21.11"/><path class="a4" d="M124.08 21.11 A90 90 0 0 1 173.64 46.36"/><path class="a5" d="M173.64 46.36 A90 90 0 0 1 200 110"/>
      <line class="ag" x1="110" y1="110" x2="${n[0]}" y2="${n[1]}"/><circle class="hub" cx="110" cy="110" r="8"/>${c?`<circle class="cnn" cx="${c[0]}" cy="${c[1]}" r="5"/>`:""}
      <text x="20" y="128" class="nm">0</text><text x="110" y="8" class="nm">50</text><text x="200" y="128" class="nm">100</text><text x="52" y="100" class="tr">Miedo</text><text x="138" y="100" class="tg">Codicia</text></svg>
      <div class="ihleg"><span><i class="lg1"></i>Índice propio ${nf(F.valor,0)}</span>${c?`<span><i class="lg2"></i>CNN ${nf(cnn.valor,0)} (${esc(ihF(cnn.fecha))})</span>`:""}${F.hace_1m&&fin(F.hace_1m.valor)?`<span>Hace 1 mes ${nf(F.hace_1m.valor,0)}</span>`:""}</div>`;
  }
  const atras=F.fecha&&ihUltima()&&F.fecha<ihUltima();
  return `<div class="ihfg">
    <div class="ihfgh"><span class="iheb">Miedo y codicia ${mkI("fg")}</span>
      <div class="ihseg" role="group" aria-label="Vista del índice"><button type="button" data-fgv="evo" aria-pressed="${FGV.vista==="evo"}">Evolución</button><button type="button" data-fgv="vel" aria-pressed="${FGV.vista==="vel"}">Velocímetro</button></div></div>
    <div class="ihfgv"><b>${nf(F.valor,0)}</b><span class="ihfgt"><span class="ihpill ${tone}">${esc(F.etiqueta)}</span><span class="${atras?"ihold":"ihsm"}">dato del ${esc(ihF(F.fecha))}</span></span>
      <button type="button" class="ihlnk" data-ih="fg">Cómo se calcula</button></div>
    ${graf}
  </div>`; }
const IH_TICKER=[["sp500","S&P 500 · SPY"],["nasdaq","Nasdaq-100 · QQQ"],["vix","VIX"],["us10y","Bono 10 años"],["eurusd","EUR/USD"],["oro","Oro"],["wti","WTI"],["bitcoin","Bitcoin"]];
function ihHero(){
  const D=MKH.d, {iso}=ihMadrid(), hoy=ihDate(iso), T=ihTitular(), ses=ihSesion(), e=ihProximo(), ult=ihUltima();
  const fecha=`${IH_DIAS[hoy.getDay()]}, ${hoy.getDate()} de ${IH_MESES[hoy.getMonth()]} de ${hoy.getFullYear()}`;
  const eN=e?ihDiasHasta(e.fecha):null, eTxt=e?`${eN===0?"Hoy":eN===1?"Mañana":agFechaTxt(e.fecha)}${e.hora_madrid?" "+e.hora_madrid:""} · ${e.corto.toLowerCase()}`:"";
  const tk=IH_TICKER.map(([id,n])=>{ const i=ihInd(id); if(!i) return ""; const d=ihDato(i), viejo=!d.vivo&&ult&&i.fecha<ult;
    return `<div class="ihtk"><span>${esc(n)}${viejo?` · ${esc(ihF(i.fecha))}`:""}${d.vivo?` <i class="ihdot" title="en vivo"></i>`:""}</span><b>${id==="oro"||id==="bitcoin"?nf(mkVar(i).v,0):d.v.replace(/ \$$/,"")}</b><em class="${d.cls}">${esc(d.ch)}</em></div>`; }).join("");
  return `<section class="ihhero" aria-labelledby="ihH1">
    <div class="ihhg">
      <div class="ihhl"><span class="iheb">${esc(fecha[0].toUpperCase()+fecha.slice(1))}</span>
        <h1 id="ihH1">${esc(T.h)}</h1>${T.p?`<p>${esc(T.p)}</p>`:""}
        <div class="ihchips"><span class="ihchip"><i class="ihdot ${ses.abierta?"on":""}"></i>${esc(ses.t)}</span>
          ${e?`<span class="ihchip ${eN<=1?"amb":""}">${esc(eTxt)}</span>`:""}
          ${ult?`<span class="ihchip mut">Datos al cierre del ${esc(IH_DIAS[ihDate(ult).getDay()])} ${esc(ihF(ult))}</span>`:""}
          ${D&&D.avisos&&D.avisos.length?`<button type="button" class="ihchip mut" data-ih="avisos" title="Fuentes que no respondieron en la última actualización">⚠ ${D.avisos.length} aviso${D.avisos.length>1?"s":""}</button>`:""}</div></div>
      ${ihFgPanel()}
    </div>
    <div class="ihtks">${tk}</div>
  </section>`; }

/* ---------- pulso del mercado + tu espacio ---------- */
function ihAaii(){ const S=(MKH.d&&MKH.d.sentimiento)||{}, am=MKH.man.aaii||{};
  const manA=fin(am.alcistas)&&fin(am.bajistas)&&(!S.aaii||(am.fecha||"")>(S.aaii.fecha||""));
  return manA?{...am,neutrales:fin(am.neutrales)?am.neutrales:100-am.alcistas-am.bajistas,manual:true}:S.aaii; }
function ihPulso(){
  const S=(MKH.d&&MKH.d.sentimiento)||{}, O=S.estres_ofr, vx=ihInd("vix"), M=MKH.man, n=mkPendientes();
  const cel=(lab,info,val,sub,cls)=>`<div class="ihpc"><span class="ihpl">${lab}${info?" "+mkI(info):""}</span><b>${val}</b><span class="ihps ${cls||""}">${sub}</span></div>`;
  const man=(k,lab,dec)=>{ const m=M[k]||{}, due=mkDue(k,m.fecha);
    return cel(`${lab} · manual`,k,fin(m.valor)?nf(m.valor,dec):"–",fin(m.valor)?`${due&&due.due?"Hay dato nuevo · ":"Dato del "}${esc(ihF(m.fecha))}`:"sin apuntar",due&&due.due?"amb":"mut"); };
  let vixc="";
  if(vx){ const d=ihDato(vx), v=vx.valor, lv=v<15?"calma":v<20?"normal":v<30?"tensión":"pánico"; vixc=cel(`VIX · ${esc(ihF(vx.fecha))}`,"vix",nf(v,2),`${esc(d.ch)} · ${lv}`,d.cls); }
  const ofr=O?cel(`Estrés OFR · ${esc(ihF(O.fecha))}`,"ofr",(O.valor<0?"−":"")+nf(Math.abs(O.valor),2),O.valor>1?"Estrés alto":O.valor>0?"Por encima de lo normal":"Bajo lo normal",O.valor>1?"dn":O.valor>0?"amb":"up"):"";
  const A=ihAaii(), am=M.aaii||{}, dueA=mkDue("aaii",A&&A.fecha);
  const aaii=A?`<div class="ihaaii"><div class="ihaah"><span><b>Encuesta AAII · inversores particulares</b> ${mkI("aaii")}<small> · ${A.manual?"manual":"aaii.com"}</small></span><span class="${dueA&&dueA.due?"amb":"ihsm"}">semana del ${esc(ihF(A.fecha))}${dueA&&dueA.due?" · ya hay una nueva":""}</span></div>
      <div class="ihbar3" role="img" aria-label="Alcistas ${nf(A.alcistas,1)}%, neutrales ${nf(A.neutrales,1)}%, bajistas ${nf(A.bajistas,1)}%"><span class="b" style="width:${A.alcistas}%"></span><span class="n" style="width:${A.neutrales}%"></span><span class="r" style="width:${A.bajistas}%"></span></div>
      <div class="ihaan"><span><b class="up">${nf(A.alcistas,1)}%</b> alcistas</span><span><b>${nf(A.neutrales,1)}%</b> neutrales</span><span><b class="dn">${nf(A.bajistas,1)}%</b> bajistas</span></div></div>`
    :`<div class="ihaaii"><span class="note">Encuesta AAII: sin datos. Apúntala con «Apuntar valores».</span></div>`;
  return `<section class="ihcard ihpulso" aria-labelledby="ihPul">
    <div class="ihsh"><h2 id="ihPul">Pulso del mercado</h2>
      <button type="button" class="ihbtn" data-mk="editar"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>Apuntar valores${n?`<span class="ihbadge">${n} por actualizar</span>`:""}</button></div>
    <div class="ihp4">${vixc}${ofr}${man("move","MOVE · bonos",2)}${man("naaim","NAAIM",1)}</div>
    ${aaii}
  </section>`; }
function segItemsHtml(bar){
  const W=watchRows(), favs=W.filter(r=>r.fav).length, below=W.filter(r=>fin(r.toBuy)&&r.toBuy<=0).length;
  const {rows,tot}=carRows(), cost=rows.reduce((a,r)=>a+r.cost,0);
  const fl=bar?`<svg class="sa" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`:"";
  const it=(k,i,t,sub)=>`<button type="button" ${bar?"":`role="menuitem" aria-current="${WATCH&&WVIEW===k}"`} class="segit" data-home="${k}"><span class="si" aria-hidden="true">${i}</span><span class="st"><b>${t}</b><small>${sub}</small></span>${fl}</button>`;
  return it("lista","📋",bar?`<span class="lg">Lista de seguimiento</span><span class="sh">Seguimiento</span>`:"Lista de seguimiento",`${W.length} compañía${W.length===1?"":"s"} · ${below} en zona de compra`)
    +it("favoritas","★","Favoritas",favs?`${favs} compañía${favs>1?"s":""}`:"Aún no tienes")
    +it("cartera","💼","Cartera",rows.length?`${nf(tot,0)} $ · ${tot>=cost?"+":"−"}${nf(Math.abs(cost>0?(tot/cost-1)*100:0),1)}%`:"Sin posiciones todavía"); }
/* ---------- mercados en cuatro temas ---------- */
function ihTema(g){ const I=((MKH.d&&MKH.d.indicadores)||[]).filter(i=>i.grupo===g);
  if(g==="volatilidad"){ const k=I.findIndex(i=>i.id==="vxn"); I.splice(k>=0?k+1:I.length,0,ihMove()); }
  return I; }
const ihGet=id=>id==="move"?ihMove():ihInd(id);
function ihRow(i,ult){ const d=ihDato(i);
  return `<div class="ihr"><span class="ihrn"><span>${esc(i.nombre)}</span>${ihSub(i,d,ult)}</span><span class="ihrv"><b>${esc(d.v)}</b><em class="${d.cls}">${esc(d.ch)}</em></span></div>`; }
function ihMercados(){
  const D=MKH.d; if(!D||!D.temas) return "";
  const ult=ihUltima();
  const cards=Object.entries(D.grupos||{}).map(([g,t])=>{ const Tm=D.temas[g]; if(!Tm) return ""; const top=ihGet(Tm.top); if(!top) return "";
    const d=ihDato(top), n=ihTema(g).length;
    return `<article class="ihm"><div class="ihmh"><h3>${esc(t)}</h3>
        <span class="ihmtl">${esc(top.nombre)} · ${ihSub(top,d,ult).replace(/^<small[^>]*>|<\/small>$/g,"")}</span>
        <span class="ihmtv"><b>${esc(d.v)}</b><em class="ihchg ${d.cls}">${esc(d.ch)}</em></span></div>
      <div class="ihml">${Tm.resto.map(ihGet).filter(Boolean).map(i=>ihRow(i,ult)).join("")}</div>
      <button type="button" class="ihmore" data-ih="tema:${esc(g)}">Ver los ${n} indicadores <span aria-hidden="true">↗</span></button></article>`; }).join("");
  const vivo=LIVE.estado==="vivo";
  return `<section class="ihsec" aria-labelledby="ihMer"><div class="ihsh"><h2 id="ihMer">Mercados</h2><span class="ihsm">${vivo?`<span class="ihlive">● Sesión abierta</span> · los ETF se actualizan cada minuto · `:""}Variación del día · verde, buena para el mercado; rojo, mala</span></div>
    <div class="ihm4">${cards}</div></section>`; }
function ihTemaModal(g){
  const D=MKH.d, t=(D.grupos||{})[g], Tm=D.temas[g], I=ihTema(g), ult=ihUltima(), secs=[...new Set(I.map(i=>i.seccion))];
  const fila=i=>{ const d=ihDato(i), w=Math.min(d.mag/2,1)*100;
    return `<div class="ihtr"><span class="ihrn"><span>${esc(i.nombre)}${i.nota?` <span class="ihnota" title="${esc(i.nota)}">ⓘ</span>`:""}</span>${ihSub(i,d,ult)}</span>
      <span class="ihbar" aria-hidden="true"><span class="l"><i class="dn" style="width:${d.cls==="dn"?w:0}%"></i></span><span class="z"></span><span class="r"><i class="${d.cls==="ne"?"ne":"up"}" style="width:${d.cls!=="dn"?w:0}%"></i></span></span>
      <span class="ihrv"><b>${esc(d.v)}</b><em class="${d.cls}">${esc(d.ch)}</em></span>
      <a class="ihsrc" href="${esc(i.url||"#")}" target="_blank" rel="noopener noreferrer" aria-label="Fuente de ${esc(i.nombre)}">↗</a></div>`; };
  ihModal(`<div class="ihmodh"><div><span class="iheb">Mercados · ${I.length} indicadores</span><h2 id="mTitle">${esc(t)}</h2><span class="ihsm">${esc(Tm.sub)}</span></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    ${secs.map(s=>`<div class="ihsect">${esc(s)}</div>${I.filter(i=>i.seccion===s).map(fila).join("")}`).join("")}
    <p class="note" style="margin:14px 0 0">Verde: movimiento favorable para la bolsa; rojo, desfavorable; gris, neutro. La barra es el tamaño del movimiento del día. Los ETF replican el índice o la materia prima cuando el dato oficial no tiene fuente gratuita (pasa el ratón por ⓘ). ↗ abre la fuente.</p>`,"wide"); }

/* ---------- tipos e inflación ---------- */
function ihTipos(){
  const T=MKH.d&&MKH.d.tipos; if(!T||!T.calendario) return "";
  const F=T.fed, C=T.calendario, P=(C.proximas||[])[0], U=C.ultima, Dg=T.diagrama, I=T.inflacion||{}, K=T.pendiente||{}, M=T.mercado;
  const cel=(lab,info,val,sub,cls,hl)=>`<div class="ihtc${hl?" hl":""}"><span class="ihpl">${lab}${info?" "+mkI(info):""}</span><b>${val}</b><span class="ihps ${cls||""}">${sub}</span></div>`;
  const anio=new Date().getFullYear(), d0=Dg&&Dg.anios&&(Dg.anios.find(a=>a.anio===anio)||Dg.anios[0]), d1=Dg&&Dg.anios&&Dg.anios.find(a=>a.anio===(d0&&d0.anio)+1);
  const ps=I.pce_sub, rc=I.real_corto, c2=K["10a_2a"];
  const dias=P?ihDiasHasta(P.fin):null;
  const cells=[
    F?cel("Tipos de la Fed","fed",`${nf(F.inferior,2)}–${nf(F.superior,2)}%`,U&&U.decision?`${esc(U.decision.texto)} (${esc(tpDias(U.inicio,U.fin))})`:"","mut"):"",
    P?cel("Próxima reunión","fomc",esc(tpDias(P.inicio,P.fin)),`${dias===0?"hoy":dias===1?"mañana":"en "+dias+" días"} · ${esc(P.hora_madrid||"20:00")}${P.proyecciones?" · con proyecciones":""}`,"acc",true):"",
    d0?cel("Prevé la Fed","puntos",`${nf(d0.mediana,2)}%`,`final de ${d0.anio}${d1&&d1.mediana===d0.mediana?" y "+d1.anio:""}`,"mut"):"",
    ps?cel("PCE subyacente","inflacion",`${nf(ps.interanual,1)}%`,`${ps.interanual>2.5?"Lejos del 2%":ps.interanual>2.2?"Algo por encima del 2%":"Cerca del 2%"} · ${esc(mes_es(ps.mes))}`,ps.interanual>2.5?"dn":ps.interanual>2.2?"amb":"up"):"",
    rc?cel("Tipo real","tipo_real",`${nf(rc.valor,2)}%`,rc.lectura?`Política ${rc.lectura}`:"",rc.lectura==="restrictiva"?"dn":rc.lectura==="expansiva"?"up":"mut"):"",
    c2?cel("Curva 10a − 2a","curva",`${c2.pb>0?"+":c2.pb<0?"−":""}${nf(Math.abs(c2.pb),0)} pb`,c2.pb<0?"Invertida":fin(c2.hace_1m)?`${c2.pb<c2.hace_1m?"Se aplana":c2.pb>c2.hace_1m?"Se empina":"Igual"} (${c2.hace_1m>0?"+":""}${nf(c2.hace_1m,0)} hace 1 mes)`:"",c2.pb<0?"dn":"mut"):""].join("");
  let curva="";
  if(M&&M.plazos&&M.plazos.length){ const pl=M.plazos, vs=pl.map(p=>p.valor), mn=Math.min(M.base,...vs)-0.08, mx=Math.max(M.base,...vs)+0.08;
    const cy=v=>(120-(v-mn)/(mx-mn)*104).toFixed(1), xs=pl.map((_,i)=>70+i*(270/Math.max(1,pl.length-1)));
    const l=pl.at(-1).lectura, cls=l==="subidas"?"dn":l==="bajadas"?"up":"ne";
    const L=pl.map((p,i)=>`${i?"L":"M"}${xs[i]} ${cy(p.valor)}`).join(" ");
    const fw=MKH.man.fedwatch||{}, fwOk=fin(fw.mantener)||fin(fw.bajar)||fin(fw.subir);
    curva=`<div class="ihcurva ${cls}"><div class="ihcvh"><b>¿Qué descuenta el mercado? ${mkI("expectativas")}</b><span class="ihpill ${cls==="dn"?"crit":cls==="up"?"good":"ne"}">${l==="subidas"?"Subidas":l==="bajadas"?"Bajadas":"Sin cambios"}</span></div>
      <svg viewBox="0 0 360 150" role="img" aria-label="Letras del Tesoro frente al tipo efectivo de la Fed (${nf(M.base,2)}%): ${pl.map(p=>`${p.plazo} ${nf(p.valor,2)}%`).join(", ")}.">
        <line class="g" x1="40" x2="350" y1="${cy(mx-0.08)}" y2="${cy(mx-0.08)}"/><line class="base" x1="40" x2="350" y1="${cy(M.base)}" y2="${cy(M.base)}"/>
        <text x="36" y="${(+cy(M.base)+3).toFixed(1)}" class="nm" text-anchor="end">${nf(M.base,2)}</text><text x="36" y="${(+cy(mx-0.08)+3).toFixed(1)}" class="nm2" text-anchor="end">${nf(mx-0.08,2)}</text>
        <path class="ar" d="${L} L${xs.at(-1)} ${cy(M.base)} L${xs[0]} ${cy(M.base)} Z"/><path class="ln" d="${L}"/>
        ${pl.map((p,i)=>`<circle class="pt" cx="${xs[i]}" cy="${cy(p.valor)}" r="4"/><text x="${xs[i]}" y="142" class="ax" text-anchor="middle">${esc(p.plazo.replace(" meses"," m"))}</text>`).join("")}
        <text x="${xs.at(-1)}" y="${(+cy(pl.at(-1).valor)-9).toFixed(1)}" class="lb" text-anchor="end">${pl.at(-1).dif_pb>0?"+":"−"}${nf(Math.abs(pl.at(-1).dif_pb),0)} pb</text></svg>
      <span class="ihsm">Letras del Tesoro (${esc(ihF(pl[0].fecha))}) frente al tipo efectivo de la Fed (línea discontinua). Por encima: el mercado espera subidas.</span>
      <span class="ihsm">${fwOk?`CME FedWatch (manual, ${esc(ihF(fw.fecha))}): ${[["mantener","mantener"],["bajar","bajar"],["subir","subir"]].filter(([k])=>fin(fw[k])).map(([k,l])=>`${l} <b>${nf(fw[k],0)}%</b>`).join(" · ")}`:"CME FedWatch: sin apuntar"} · ${mkA("fedwatch","consultar")}</span></div>`; }
  return `<section class="ihcard" aria-labelledby="ihTip"><div class="ihsh"><h2 id="ihTip">Tipos e inflación · EE. UU.</h2><button type="button" class="ihlnk" data-ih="fed">Detalle de la Fed</button></div>
    <div class="ihtg"><div class="iht6">${cells}</div>${curva}</div></section>`; }

/* ---------- agenda macro ---------- */
Object.assign(AG_TEXTO,{ventas:"Lo que gastan los hogares en tiendas y restaurantes. Es el primer dato del consumo de cada mes, y el consumo es dos tercios de la economía de EE. UU.",
  paro_sem:"Personas que piden por primera vez el subsidio de desempleo cada semana. Es el dato más rápido del mercado laboral: si sube de forma sostenida, la economía se enfría.",
  jolts:"Puestos de trabajo sin cubrir. Muchas vacantes por cada parado presionan los salarios al alza y, con ellos, la inflación.",
  umich:"Encuesta de la Universidad de Michigan a los hogares sobre su situación y la economía. Incluye las expectativas de inflación, que la Fed sigue de cerca.",
  vivienda:"Viviendas cuya construcción empieza cada mes, en tasa anual. Es muy sensible a los tipos hipotecarios: adelanta el efecto de la política de la Fed."});
const IH_ORDEN=["ipc","empleo","pce","ipp","pib","ventas","paro_sem","jolts","umich","vivienda"];
const ihAgItems=()=>((MKH.d&&MKH.d.tipos&&MKH.d.tipos.agenda&&MKH.d.tipos.agenda.items)||[]).filter(x=>x.graficos&&x.graficos.length);
const ihMesTxt=p=>/^\d{4}-\d{2}-\d{2}$/.test(p)?ihF(p):mes_es(p);
const ihPer=(x,p)=>x.id==="pib"?`${Math.floor((+p.slice(5,7)-1)/3)+1}T${p.slice(2,4)}`:ihMesTxt(p);
/* último y penúltimo dato con su formato y nota */
function ihAgVal(x,k=1){ const g=x.graficos[0], p=g.puntos[g.puntos.length-k]; if(!p) return null;
  const v=p[1], per=ihPer(x,p[0]), est=p[2]?" · estimado":"";
  switch(x.id){
    case "empleo":{ const u=x.graficos[1], um=u?Object.fromEntries(u.puntos):{}; return {v:`${v>=0?"+":"−"}${nf(Math.abs(v),0)} mil`,n:`${fin(um[p[0]])?`paro ${nf(um[p[0]],1)}% · `:""}${per}`}; }
    case "pib": return {v:`${v>=0?"+":"−"}${nf(Math.abs(v),1)}%`,n:`anualizado · ${per}`};
    case "ventas": return {v:`${v>=0?"+":"−"}${nf(Math.abs(v),1)}%`,n:`en el mes · ${per}`};
    case "paro_sem": return {v:`${nf(v,0)} mil`,n:`semana del ${per}`};
    case "jolts": return {v:`${nf(v/1000,2)} M`,n:`ofertas · ${per}`};
    case "umich": return {v:nf(v,1),n:`puntos · ${per}`};
    case "vivienda": return {v:`${nf(v/1000,2)} M`,n:`anualizadas · ${per}`};
    case "pce": return {v:`${nf(v,1)}%`,n:`subyacente · ${per}`};
    case "ipc":{ const I=(MKH.d.tipos.inflacion||{}).ipc; return k===1&&I&&I.mes===p[0]&&fin(I.mensual)?{v:`${nf(v,1)}%`,n:`interanual · ${per}${est} · ${I.mensual>=0?"+":"−"}${nf(Math.abs(I.mensual),2)}% en el mes`}:{v:`${nf(v,1)}%`,n:`interanual · ${per}${est}`}; }
    default: return {v:`${nf(v,1)}%`,n:`interanual · ${per}${est}`};
  } }
function ihCuando(x){ const {iso,hm}=ihMadrid(); if(!x.fecha) return {t:"",c:""};
  const n=ihDiasHasta(x.fecha);
  if(n===0) return x.hora_madrid&&hm>=x.hora_madrid?{t:"publicado hoy",c:"ok"}:{t:`HOY ${x.hora_madrid||""}`.trim(),c:"amb"};
  if(n===1) return {t:`MAÑANA ${x.hora_madrid||""}`.trim(),c:"amb"};
  return {t:n<=7?`en ${n} días`:agFechaTxt(x.fecha),c:""}; }
/* gráfico pequeño en SVG (las tarjetas); el grande del detalle usa Chart.js */
function ihMini(x){
  const g=x.graficos[0], pts=g.puntos.slice(x.id==="pib"?-12:-24), vals=pts.map(p=>p[1]);
  const barras=["dif","mm"].includes(g.modo)||x.id==="pib", obj=x.id==="ipc"||x.id==="pce";
  const g2=x.graficos[1], m2=g2?Object.fromEntries(g2.puntos):null, v2=g2?pts.map(p=>m2[p[0]]):[];
  const otraEscala=x.id==="empleo";
  let mn=Math.min(...vals,...(otraEscala?[]:v2.filter(fin))), mx=Math.max(...vals,...(otraEscala?[]:v2.filter(fin)));
  if(barras){ mn=Math.min(0,mn); mx=Math.max(0,mx); } if(obj){ mn=Math.min(mn,2); mx=Math.max(mx,2); }
  const pad=(mx-mn)*0.08||1; mn-=barras&&mn===0?0:pad; mx+=pad;
  const X0=34,X1=316,YT=10,YB=112, sy=v=>YB-(v-mn)/(mx-mn)*(YB-YT), n=pts.length;
  const fmt=v=>Math.abs(mx-mn)>=20?nf(v,0):nf(v,1);
  let body="";
  if(barras){ const st=(X1-X0)/n, bw=st*0.62, y0=sy(0);
    body=pts.map((p,i)=>{ const bx=X0+i*st+(st-bw)/2, y=sy(p[1]); return `<rect class="${p[1]>=0?"bp":"bn"}" x="${bx.toFixed(1)}" y="${Math.min(y,y0).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(y0-y).toFixed(1)}"/>`; }).join("");
  } else { const lx=i=>(X0+i*(X1-X0)/Math.max(1,n-1)).toFixed(1);
    body=`<path class="l1" d="${pts.map((p,i)=>`${i?"L":"M"}${lx(i)} ${sy(p[1]).toFixed(1)}`).join(" ")}"/>`;
    const e=pts.map((p,i)=>p[2]?`<circle class="est" cx="${lx(i)}" cy="${sy(p[1]).toFixed(1)}" r="3.5"><title>Estimado</title></circle>`:"").join(""); body+=e; }
  if(g2){ const ok=v2.filter(fin); if(ok.length>1){ let a=mn,b=mx; if(otraEscala){ a=Math.min(...ok)-0.2; b=Math.max(...ok)+0.2; }
      const sy2=v=>YB-(v-a)/(b-a)*(YB-YT), lx=i=>barras?(X0+(i+0.5)*(X1-X0)/n):(X0+i*(X1-X0)/Math.max(1,n-1));
      body+=`<path class="l2" d="${v2.map((v,i)=>fin(v)?`${lx(i).toFixed(1)} ${sy2(v).toFixed(1)}`:null).filter(Boolean).map((s,i)=>(i?"L":"M")+s).join(" ")}"/>`; } }
  const obj2=obj?`<line class="tg" x1="${X0}" x2="${X1}" y1="${sy(2).toFixed(1)}" y2="${sy(2).toFixed(1)}"/>`:"";
  const mid=(mn+mx)/2;
  return `<svg class="ihmini" viewBox="0 0 320 130" role="img" aria-label="${esc(g.nombre)}: de ${esc(ihPer(x,pts[0][0]))} a ${esc(ihPer(x,pts.at(-1)[0]))}, último ${esc(fmt(vals.at(-1)))}.">
    <line class="gl" x1="${X0}" x2="${X1}" y1="${YT}" y2="${YT}"/><line class="gl" x1="${X0}" x2="${X1}" y1="${(YT+YB)/2}" y2="${(YT+YB)/2}"/><line class="gb" x1="${X0}" x2="${X1}" y1="${YB}" y2="${YB}"/>
    <text x="30" y="${YT+3}" text-anchor="end">${fmt(mx)}</text><text x="30" y="${(YT+YB)/2+3}" text-anchor="end">${fmt(mid)}</text><text x="30" y="${YB+3}" text-anchor="end">${fmt(mn)}</text>
    ${obj2}${body}<text x="${X0}" y="126">${esc(ihPer(x,pts[0][0]))}</text><text x="${X1}" y="126" text-anchor="end">${esc(ihPer(x,pts.at(-1)[0]))}</text></svg>`; }
const IH_LEY={ipc:"Línea: general · gris: subyacente · verde: objetivo 2%",pce:"Línea: subyacente · gris: general · verde: objetivo 2%",empleo:"Barras: empleos creados (miles) · gris: paro",pib:"Crecimiento trimestral anualizado",
  ipp:"IPP de demanda final, interanual",ventas:"Variación mensual",paro_sem:"Peticiones iniciales, miles por semana",jolts:"Vacantes, miles",umich:"Índice de confianza",vivienda:"Miles de viviendas, ritmo anual"};
function ihAgenda(){
  const T=MKH.d&&MKH.d.tipos; if(!T) return "";
  const {iso}=ihMadrid(), ev=agEventos().filter(x=>x.fecha>=iso).slice(0,6), items=ihAgItems();
  const strip=ev.map(x=>{ const c=ihCuando(x);
    return `<button type="button" class="ihae ${c.c} ${x.id==="fomc"?"fed":""}" data-ih="${x.id==="fomc"?"fed":"ag:"+esc(x.id)}"><span class="ihaet"><b>${esc(agFechaTxt(x.fecha))}</b><em>${esc(c.t)}</em></span><b class="ihaen">${esc(IH_CORTO[x.id]||x.nombre)}</b><small>${x.ultimo?"Último: "+esc(x.ultimo):""}</small></button>`; }).join("");
  const princ=items.filter(x=>x.principal!==false).sort((a,b)=>(a.fecha||"9")<(b.fecha||"9")?-1:1), mas=items.filter(x=>x.principal===false);
  const cards=princ.map(x=>{ const c=ihCuando(x), u=ihAgVal(x);
    return `<button type="button" class="ihac ${c.c}" data-ih="ag:${esc(x.id)}" aria-label="Ampliar el gráfico de ${esc(x.nombre)}">
      <span class="ihach"><b>${esc(IH_CORTO[x.id]||x.nombre)}</b><em>${esc(c.t)}</em></span>
      ${u?`<span class="ihacv"><b>${esc(u.v)}</b><small>${esc(u.n)}</small></span>`:""}
      ${ihMini(x)}<span class="ihacf"><span>${esc(IH_LEY[x.id]||"")}</span><span class="ihamp">Ampliar</span></span></button>`; }).join("");
  return `<section class="ihcard" aria-labelledby="ihAg"><div class="ihsh"><h2 id="ihAg">Agenda macro ${mkI("agenda")}</h2><span class="ihsm">Ordenada por fecha · horas de Madrid · pulsa un dato para ver el detalle</span></div>
    ${strip?`<div class="ihstrip">${strip}</div>`:`<p class="note">Sin fechas todavía.</p>`}
    <div class="ihacs">${cards}${mas.length?`<button type="button" class="ihac ihmas" data-ih="agmas"><b>Ver ${mas.length} indicadores más</b><span>${esc(mas.map(x=>IH_CORTO[x.id]||x.nombre).join(", "))}.</span></button>`:""}</div>
    <div class="agcal">
      <button type="button" class="mkmaph" data-agcal="toggle" aria-expanded="${AGCAL.abierto}" aria-controls="agcalBody"><span class="mkchev" aria-hidden="true">▸</span><span><b>Calendario con previsiones de los analistas</b><span class="note"> TradingView · se carga al abrirlo</span></span></button>
      <div id="agcalBody"${AGCAL.abierto?"":" hidden"}><div class="agcalbox" id="agcalBox"></div>
        <p class="note mkmapsrc">Calendario de <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a> (no son datos oficiales). Solo EE. UU., importancia media y alta.</p></div></div>
  </section>`; }
function ihAgModal(id){
  const x=ihAgItems().find(i=>i.id===id); if(!x) return;
  const u=ihAgVal(x), a=ihAgVal(x,2), of=AG_OFICIAL[x.id]||[x.fuente,x.url], g0=x.graficos[0];
  const tabla=g0.puntos.slice(-6).map(p=>{ const o=ihAgVal({...x,graficos:[{...g0,puntos:g0.puntos.slice(0,g0.puntos.indexOf(p)+1)},...x.graficos.slice(1)]}); return `<div><span>${esc(ihPer(x,p[0]))}</span><b>${esc(o?o.v:"")}</b></div>`; }).join("");
  const est=g0.puntos.some(p=>p[2]);
  ihModal(`<div class="ihmodh"><div><span class="iheb">Agenda macro · ${esc(x.fuente)}</span><h2 id="mTitle">${esc(x.nombre)}</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="ihk3"><div><span>Último dato</span><b>${esc(u?u.v:"–")}</b><small>${esc(u?u.n:"")}</small></div><div><span>Dato anterior</span><b>${esc(a?a.v:"–")}</b><small>${esc(a?a.n:"")}</small></div>
      <div class="amb"><span>Próxima publicación</span><b>${x.fecha?esc(agFechaTxt(x.fecha)):"–"}</b><small>${x.hora_madrid?esc(x.hora_madrid)+" hora de Madrid":""}</small></div></div>
    <div class="ihbig"><canvas id="ihAgCh" aria-label="Gráfico de ${esc(x.nombre)}"></canvas></div>
    <div class="iht6r">${tabla}</div>
    <p style="margin:0">${esc(AG_TEXTO[x.id]||"")}</p>
    ${est?`<p class="note" style="margin:0">El punto marcado es una estimación: a FRED le falta el IPC de octubre de 2025 (el cierre del Gobierno de EE. UU. dejó ese mes sin publicar), así que la base de la tasa interanual se calcula con la media de septiembre y noviembre.</p>`:""}
    <div class="tplinks"><a class="mkgo" href="${esc(of[1])}" target="_blank" rel="noopener noreferrer">Fuente oficial (${esc(of[0])}) ↗</a>${x.graficos.map(g=>`<a class="mkgo" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${esc(g.nombre)} en FRED ↗</a>`).join("")}</div>`,"wide");
  requestAnimationFrame(()=>ihAgChart(x)); }
function ihAgChart(x){
  const el=$("ihAgCh"); if(!el||!window.Chart) return; AGCH.splice(0).forEach(c=>{ try{c.destroy();}catch(e){} }); setDefaults();
  const c1=V("--accent")||"#0B6B70", c2=V("--muted")||"#888", good=V("--good"), crit=V("--crit");
  const g0=x.graficos[0], pts=g0.puntos.slice(x.id==="pib"?-12:-24), labels=pts.map(p=>ihPer(x,p[0]));
  const barras=["dif","mm"].includes(g0.modo)||x.id==="pib", obj=x.id==="ipc"||x.id==="pce";
  const suf=["ia","mm"].includes(g0.modo)||x.id==="pib"?"%":"", d=x.id==="umich"||suf?1:0;
  const ds=[barras?{type:"bar",label:g0.nombre,data:pts.map(p=>p[1]),backgroundColor:pts.map(p=>p[1]>=0?alpha(x.id==="pib"?c1:good,.75):alpha(crit,.75)),yAxisID:"y",order:2}
    :{type:"line",label:g0.nombre,data:pts.map(p=>p[1]),borderColor:c1,backgroundColor:c1,borderWidth:2.2,pointRadius:pts.map(p=>p[2]?5:0),pointStyle:"circle",pointBackgroundColor:V("--surface"),tension:.25,yAxisID:"y",order:1}];
  const g2=x.graficos[1];
  if(g2){ const m=Object.fromEntries(g2.puntos); ds.push({type:"line",label:g2.nombre,data:pts.map(p=>m[p[0]]??null),borderColor:c2,backgroundColor:c2,borderWidth:1.6,borderDash:[4,3],pointRadius:0,tension:.25,spanGaps:true,yAxisID:x.id==="empleo"?"y2":"y",order:1}); }
  if(obj) ds.push({type:"line",label:"Objetivo de la Fed (2%)",data:labels.map(()=>2),borderColor:alpha(good,.8),borderWidth:1,borderDash:[2,3],pointRadius:0,yAxisID:"y"});
  const scales={x:{...axisX,ticks:{maxTicksLimit:8}},y:axisY({zero:barras,d,suf})};
  if(x.id==="empleo") scales.y2={...axisY({zero:false,d:1,suf:"%"}),position:"right",grid:{display:false}};
  try{ AGCH.push(new Chart(el,{type:barras?"bar":"line",data:{labels,datasets:ds},options:{maintainAspectRatio:false,interaction:{mode:"index",intersect:false},
    plugins:{legend:{display:ds.length>1,position:"top",align:"start",labels:{boxWidth:10}},tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${nf(c.parsed.y,c.dataset.yAxisID==="y2"?1:d)}${c.dataset.yAxisID==="y2"?"%":suf}${pts[c.dataIndex]&&pts[c.dataIndex][2]&&c.datasetIndex===0?" (estimado)":""}`}}},scales}})); }catch(e){ console.error(e); } }
function ihAgMasModal(){
  const mas=ihAgItems().filter(x=>x.principal===false).sort((a,b)=>(a.fecha||"9")<(b.fecha||"9")?-1:1);
  ihModal(`<div class="ihmodh"><div><span class="iheb">Agenda macro</span><h2 id="mTitle">Más indicadores</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    ${mas.map(x=>{ const u=ihAgVal(x), c=ihCuando(x); return `<button type="button" class="ihmasr" data-ih="ag:${esc(x.id)}"><span><b>${esc(x.nombre)}</b><small>${u?`${esc(u.v)} · ${esc(u.n)}`:""} · ${esc(x.fuente)}</small></span><span class="ihmasf ${c.c}">${x.fecha?esc(agFechaTxt(x.fecha))+(x.hora_madrid?" · "+esc(x.hora_madrid):""):""}<em>Ver gráfico ↗</em></span></button>`; }).join("")}`); }

/* ---------- ventanas emergentes ---------- */
function ihModal(html,cls){ AGCH.splice(0).forEach(c=>{ try{c.destroy();}catch(e){} }); mkPopClose();
  const m=$("modal"); m.className="modal ihmodal"+(cls?" "+cls:""); m.innerHTML=html; $("overlay").hidden=false; $("overlay").scrollTop=0;
  setTimeout(()=>{ const b=m.querySelector("[data-close]"); if(b) b.focus(); },0); }
function ihFgModal(){ const F=MKH.d&&MKH.d.sentimiento&&MKH.d.sentimiento.miedo_codicia, cnn=MKH.man.cnn||{}; if(!F) return;
  const tone=v=>v<25?"crit":v<45?"serious":v<=55?"ne":v<=75?"goodl":"good";
  ihModal(`<div class="ihmodh"><div><span class="iheb">Índice propio · ${esc(ihF(F.fecha))}</span><h2 id="mTitle">Miedo y codicia: ${nf(F.valor,0)} · ${esc(F.etiqueta)}</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="ihk3"><div><span>Ayer</span><b>${F.anterior?nf(F.anterior.valor,0):"–"}</b></div><div><span>Hace 1 semana</span><b>${F.hace_1s?nf(F.hace_1s.valor,0):"–"}</b></div><div><span>Hace 1 mes</span><b>${F.hace_1m?nf(F.hace_1m.valor,0):"–"}</b></div></div>
    <div class="ihcomp">${F.componentes.map(c=>`<div><span class="ihrn"><span>${esc(c.nombre)}</span><small>${esc(c.descripcion)} <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.fuente)} ↗</a></small></span>${fin(c.puntuacion)?`<span class="ihpill ${tone(c.puntuacion)}">${nf(c.puntuacion,0)} · ${esc(c.etiqueta)}</span>`:`<span class="src off">sin dato</span>`}</div>`).join("")}</div>
    <p class="note" style="margin:0">${esc(F.metodo||"")} No es el número de CNN: se mueve de forma parecida, pero puede diferir unos puntos.</p>
    <div class="ihcnn">${fin(cnn.valor)?`CNN (manual, ${esc(ihF(cnn.fecha))}): <b>${nf(cnn.valor,0)}</b>`:"CNN: sin apuntar"} · ${mkA("cnn","Ver el de CNN")}</div>`); }
function ihAvisosModal(){ const A=(MKH.d&&MKH.d.avisos)||[];
  ihModal(`<div class="ihmodh"><div><span class="iheb">Última actualización · ${esc(new Date(MKH.d.generado).toLocaleString("es-ES",{dateStyle:"short",timeStyle:"short"}))}</span><h2 id="mTitle">Avisos de las fuentes</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <ul class="ihavisos">${A.map(a=>`<li>${esc(a)}</li>`).join("")}</ul><p class="note" style="margin:0">Cuando una fuente no responde, se mantiene su último dato marcado como «sin actualizar». El Action «Mercado hoy» se repite cada hora los días laborables.</p>`); }
function ihFedModal(){ ihModal(`<div class="ihmodh"><div><span class="iheb">Reserva Federal</span><h2 id="mTitle">Detalle de tipos e inflación</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>${tiposHtml().replace(/^<section class="card mk tp">/,'<section class="mk tp">')}`,"wide"); }
function ihManualModal(){ ihModal(mkEditHtml(),"wide"); }
function ihClick(a){
  if(a==="fg") return ihFgModal();
  if(a==="fed") return ihFedModal();
  if(a==="avisos") return ihAvisosModal();
  if(a==="agmas") return ihAgMasModal();
  if(a.startsWith("tema:")) return ihTemaModal(a.slice(5));
  if(a.startsWith("ag:")) return ihAgModal(a.slice(3)); }

function ihPintar(){ /* bloques que cambian con el precio en vivo */
  const h=$("ihHero"), p=$("ihPulsoEsp"), m=$("ihMerc"); if(h) h.innerHTML=ihHero(); if(p) p.innerHTML=ihPulso();  if(m) m.innerHTML=ihMercados(); }
function inicioHtml(){
  if(!MKH.cargado) return `${homeNav()}<div class="ih"><section class="ihcard"><p class="note">Cargando el mercado…</p></section></div>`;
  if(!MKH.d) return `${homeNav()}<div class="ih"><section class="ihcard"><h2>Mercado hoy</h2><p class="note">${esc(MKH.err||"Sin datos.")}</p></section></div>`;
  return `${homeNav()}<div class="ih" id="ihWrap">
    <div id="ihHero">${ihHero()}</div>
    <div id="ihPulsoEsp">${ihPulso()}</div>
    <div id="ihMerc">${ihMercados()}</div>
    <div id="tipWrap">${ihTipos()}</div>
    <div id="agWrap">${ihAgenda()}</div>
    <div id="calrWrap">${calrHtml()}</div>
    ${mapaHtml()}
    <footer class="ihfoot">Cifras de compañías: SEC EDGAR (XBRL). Mercado: Cboe, Tesoro de EE. UU., BCE, FRED (Reserva Federal de St. Louis), OFR, Finnhub y Twelve Data; AAII, NAAIM, MOVE, CNN y FedWatch se apuntan a mano. Se actualiza cada hora los días laborables${MKH.d.generado?` · última actualización: ${esc(new Date(MKH.d.generado).toLocaleString("es-ES",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))}`:""}.</footer>
  </div>`; }

function favoritasHtml(){
  const W=watchRows().sort((a,b)=>(b.fav-a.fav)||a.name.localeCompare(b.name)), F=W.filter(r=>r.fav);
  const sg=v=>!fin(v)?"–":`<span class="${v>=0?"up":"dn"}">${v>=0?"+":"−"}${nf(Math.abs(v),1)}%</span>`;
  const card=r=>`<div class="fcard"><button type="button" class="star" data-favt="${esc(r.k)}" aria-pressed="${r.fav}" aria-label="${r.fav?"Quitar de favoritas":"Marcar como favorita"}">★</button>
     <button type="button" class="fopen" data-wopen="${esc(r.k)}">${monoHtml(r.c,"sm")}<span><b>${esc(r.name)}</b> <small>${esc(r.k)}</small></span></button>
     <div class="fnum"><span>${money(r.price)} ${fin(r.day)?sg(r.day):""}</span><span class="note">valor ${money(r.fv)} · ${fin(r.pot)?sg(r.pot):"–"}</span></div>
     <div>${r.rating?ratingPill(r.rating):""}</div></div>`;
  return homeNav()+`
   ${F.length?`<section class="card"><h2>Tus favoritas</h2><div class="fgrid">${F.map(card).join("")}</div></section>`:`<section class="card"><p class="empty">Aún no tienes favoritas: márcalas con ★ en la lista de abajo.</p></section>`}
   <section class="card"><h2>Todas las compañías</h2><div class="fgrid">${W.filter(r=>!r.fav).map(card).join("")||'<p class="note">Todas son favoritas.</p>'}</div></section>`;
}
function ajustesHtml(){
  const t=lsGet("valorador.tema")||"auto", tok=ghToken(), R=ghRepo();
  const revs=(()=>{ let n=0; try{ for(let i=0;i<localStorage.length;i++){ if((localStorage.key(i)||"").startsWith("valorador.avisorev.")) n++; } }catch(e){} return n; })();
  const C=carLoad(), cos=Object.entries(store.companies).sort((a,b)=>a[1].meta.name.localeCompare(b[1].meta.name));
  const borr=cos.filter(([k,c])=>c._draft);
  const sel=(cur&&cur._t)||(cos[0]&&cos[0][0]);
  return homeHead("Ajustes","Preferencias de esta web y cómo se guarda tu análisis.")+`
   <section class="card"><h2>Apariencia</h2><p class="sub">Automático sigue el modo claro u oscuro de tu dispositivo.</p>
     <div class="seg" role="group" aria-label="Tema" style="align-self:flex-start">${THEMES.map(([k,l])=>`<button type="button" data-themeset="${k}" aria-pressed="${t===k}">${l.charAt(0).toUpperCase()+l.slice(1)}</button>`).join("")}</div></section>

   <section class="card" id="ajGh"><h2>Tu análisis y guardado en GitHub</h2>
     <div class="ajexp">
       <div><b>Cifras automáticas</b><span class="note">Resultados de la SEC, cotización y mercado. Las trae el robot cada noche y no se editan.</span></div>
       <div><b>Tu análisis</b><span class="note">Tus supuestos del DCF, puntuación, tesis, riesgos, veredicto… Uno por compañía, en <code>analysis/&lt;TICKER&gt;.json</code> del repositorio.</span></div>
       <div><b>Cómo se cambia</b><span class="note">Con «⋯ → ✎ Editar» dentro de una compañía. Los cambios quedan como <b>borrador en este navegador</b> hasta que pulses «Guardar en GitHub» en la franja amarilla. Hasta entonces no los ves en otro dispositivo.</span></div>
     </div>
     <div class="ajrow"><span class="ajst ${tok?"ok":"no"}">${tok?"Conectado":"Sin conectar"}</span><span class="note">${tok?`Este navegador puede guardar en <b>${esc(R?R.o+"/"+R.r:"")}</b>.`:"Sin conexión, los cambios se guardan solo aquí; puedes descargarlos y subirlos a mano."}</span></div>
     <div id="ghBox">${ghBoxHtml()}</div>
     <h3 class="ajh">Borradores sin guardar</h3>
     ${borr.length?`<ul class="ajlist">${borr.map(([k,c])=>`<li><span><b>${esc(c.meta.name)}</b> <small>${esc(k)}</small></span><button type="button" data-wopen="${esc(k)}">Abrir y guardar</button></li>`).join("")}</ul>`:`<p class="note" style="margin:0">Ninguno: todo tu análisis está guardado en GitHub.</p>`}
   </section>

   <section class="card"><h2>Copias de seguridad</h2>
     <p class="sub">Para guardar una copia en tu ordenador o pasarla a otro dispositivo.</p>
     <h3 class="ajh">Análisis de una compañía</h3>
     <div class="carbtns"><select id="ajCo" aria-label="Compañía">${cos.map(([k,c])=>`<option value="${esc(k)}"${k===sel?" selected":""}>${esc(c.meta.name)} (${esc(k)})</option>`).join("")}</select>
       <button type="button" data-ajdl>⬇ Descargar .json</button><button type="button" data-ajcopy>Copiar JSON</button></div>
     <h3 class="ajh">Cartera</h3>
     <p class="note" style="margin:0 0 6px">${C.posiciones.length} posiciones guardadas solo en este navegador.</p>
     <div class="carbtns"><button type="button" data-cexp>⬇ Exportar cartera</button><label class="btnlike">⬆ Importar cartera<input type="file" accept="application/json,.json" id="carImp" hidden></label></div>
   </section>

   ${companiasHtml()}

   <section class="card"><h2>Favoritas</h2><p class="sub">Tienes ${watchRows().filter(r=>r.fav).length} favoritas.</p><div class="carbtns"><button type="button" data-home="favoritas">★ Gestionar favoritas</button></div></section>

   <section class="card"><h2>Avisos aprobados</h2><p class="sub">Los avisos y notas técnicas que apruebas se guardan en el análisis de cada compañía y se ven en Fuentes → Cifras clave y calidad del dato, donde puedes devolverlos a la cabecera.${revs?` Además hay ${revs} marcas antiguas guardadas solo en este navegador.`:""}</p>
     ${revs?`<div class="carbtns"><button type="button" data-revreset>Borrar las marcas antiguas de este navegador</button></div>`:""}</section>

   <section class="card" id="ajFuentesCard"><h2>Datos y fuentes</h2>
     <p class="sub">De dónde sale cada cosa. Las <b>cifras</b> y los <b>hechos</b> salen siempre de fuentes oficiales (SEC y la propia compañía); «lo que se dice en internet» solo decide qué compañía revisar y da contexto, nunca una cifra. El robot actualiza cada noche laborable tras el cierre de EE. UU.</p>
     <div id="ajFuentes"><p class="note" style="margin:0">Cargando el catálogo de fuentes…</p></div>
   </section>
`;
}
/* ===== Compañías en seguimiento y archivadas (Ajustes → Compañías) =====
   Archivar no borra nada: la compañía se queda en companies.json con «archivada»: {desde, motivo}; el robot y la
   tarea de la mañana se la saltan y sus datos y análisis se conservan. Reactivar lanza el workflow
   «Archivar o reactivar compañía» (descarga sus datos) y la mañana siguiente recibe el repaso completo. */
const DIAS_REPASO=["martes","miércoles","jueves","viernes"];
function diaRepaso(list){ const act=list.filter(c=>!c.archivada&&DIAS_REPASO.includes(c.repaso)), n={}; DIAS_REPASO.forEach(d=>n[d]=act.filter(c=>c.repaso===d).length);
  return DIAS_REPASO.slice().sort((a,b)=>n[a]-n[b]||DIAS_REPASO.indexOf(a)-DIAS_REPASO.indexOf(b))[0]; }
function pyJson(v){ if(v===null||typeof v!=="object") return JSON.stringify(v);
  if(Array.isArray(v)) return "["+v.map(pyJson).join(", ")+"]";
  return "{"+Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>JSON.stringify(k)+": "+pyJson(x)).join(", ")+"}"; }
function dumpCompanies(cj){ return '{\n  "_nota": '+JSON.stringify(cj._nota||"")+',\n  "companies": [\n'+cj.companies.map(c=>"    "+pyJson(c)).join(",\n")+"\n  ]\n}\n"; }
function companiasHtml(){
  const act=COS_ALL.filter(c=>!c.archivada), arc=ARCHIVADAS, tok=ghToken(), wf=repoUrl()+"/actions/workflows/archivar-compania.yml";
  const dia=c=>c.repaso?`repaso a fondo los ${esc(c.repaso)}`:"sin día de repaso";
  const fila=c=>{ const s=store.companies[c.ticker.toUpperCase()];
    return `<li data-q="${esc(c.nombre+" "+c.ticker)}"><span class="wco">${s?monoHtml(s,"sm"):""}<span><b>${esc(c.nombre)}</b> <small>${esc(c.ticker)}</small><span class="wsub">${dia(c)}${c.alta?` · alta ${esc(fecha(c.alta))}`:""}${c.reactivada?` · reactivada ${esc(fecha(c.reactivada))}`:""}</span></span></span>
      <button type="button" data-coarch="${esc(c.ticker)}">Archivar</button></li>`; };
  const filaA=c=>`<li data-q="${esc(c.nombre+" "+c.ticker)}"><span><b>${esc(c.nombre)}</b> <small>${esc(c.ticker)}</small><span class="wsub">archivada el ${esc(fecha(c.archivada.desde))}${c.archivada.motivo?` · ${esc(c.archivada.motivo)}`:""}</span></span>
      <button type="button" data-coreact="${esc(c.ticker)}">Reactivar</button></li>`;
  const lupa='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.2-4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  return `<section class="card" id="ajCos"><h2>Compañías</h2>
    <label class="cosearch" title="Buscar por nombre o ticker">${lupa}<input type="search" id="coBuscar" placeholder="Buscar compañía…" autocomplete="off" aria-label="Buscar compañía"></label>
    <p class="sub">Aparta las compañías que ya no sigues sin borrarlas. Una compañía <b>archivada</b> desaparece de las listas, el robot deja de actualizarla y la revisión de la mañana se la salta (no gasta nada en ella); sus datos, tu análisis y tus supuestos se guardan tal cual. Al <b>reactivarla</b>, se descargan sus datos y la revisión de la mañana siguiente le hace el repaso completo de las 10 pestañas, igual que a una compañía nueva.</p>
    ${tok?"":`<p class="note">Para archivar o reactivar desde aquí conecta GitHub (arriba). Sin conexión: <a href="${esc(wf)}" target="_blank" rel="noopener">workflow «Archivar o reactivar compañía»</a> en GitHub Actions.</p>`}
    <details class="fgrp cogrp" data-cogrp="act" open><summary class="fgh"><h3 class="ajh" style="margin:0">En seguimiento</h3><span class="fcnt" data-cocnt>${act.length}</span></summary>
      <ul class="ajlist">${act.map(fila).join("")}</ul><p class="note conone" hidden>Ninguna coincide con la búsqueda.</p></details>
    <details class="fgrp cogrp" data-cogrp="arc"><summary class="fgh"><h3 class="ajh" style="margin:0">Archivadas</h3><span class="fcnt" data-cocnt>${arc.length}</span></summary>
      ${arc.length?`<ul class="ajlist">${arc.map(filaA).join("")}</ul><p class="note conone" hidden>Ninguna coincide con la búsqueda.</p>`:`<p class="note" style="margin:0">Ninguna.</p>`}</details>
    <p class="note" id="coMsg" style="margin:8px 0 0"></p></section>`; }
/* buscador de Ajustes → Compañías: filtra sin repintar (no se pierde el foco) y abre los grupos con resultados */
function coFiltrar(q){
  const n=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); q=n(q).trim();
  document.querySelectorAll("#ajCos .cogrp").forEach(g=>{
    const lis=[...g.querySelectorAll(".ajlist>li")]; let vis=0;
    lis.forEach(li=>{ const ok=!q||n(li.dataset.q).includes(q); li.hidden=!ok; if(ok) vis++; });
    const c=g.querySelector("[data-cocnt]"); if(c) c.textContent=q?`${vis} de ${lis.length}`:String(lis.length);
    const none=g.querySelector(".conone"); if(none) none.hidden=!(q&&lis.length&&!vis);
    if(q){ if(!g.dataset.prev) g.dataset.prev=g.open?"1":"0"; g.open=vis>0; }
    else if(g.dataset.prev){ g.open=g.dataset.prev==="1"; delete g.dataset.prev; } }); }
async function ghCompanies(fn,msg){
  const R=ghRepo(); if(!R||!ghToken()) throw new Error("Conecta GitHub en Ajustes para archivar o reactivar desde aquí.");
  const url=`/repos/${R.o}/${R.r}/contents/companies.json`, g=await gh(url+"?ref=main"); if(!g.ok) throw new Error(ghErr(g.status,g.j));
  const raw=new TextDecoder().decode(Uint8Array.from(atob(g.j.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0)));
  const cj=JSON.parse(raw); fn(cj);
  const bytes=new TextEncoder().encode(dumpCompanies(cj)); let bin=""; for(let i=0;i<bytes.length;i+=8192) bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));
  const r=await gh(url,{method:"PUT",body:JSON.stringify({message:msg,content:btoa(bin),branch:"main",sha:g.j.sha})}); if(!r.ok) throw new Error(ghErr(r.status,r.j));
  return cj; }
async function archivarCo(t){
  const c=COS_ALL.find(x=>x.ticker===t); if(!c) return;
  const motivo=prompt(`Archivar ${c.nombre} (${t}).\n\nDejará de actualizarse y de revisarse, pero se guardan sus datos y tu análisis. Puedes reactivarla cuando quieras.\n\nMotivo (opcional):`,"");
  if(motivo===null) return; const m=$("coMsg"); if(m) m.textContent="Archivando…";
  try{
    const cj=await ghCompanies(j=>{ const x=j.companies.find(y=>y.ticker===t); if(x) x.archivada={desde:hoyIso(),motivo:motivo.trim()}; },`Compañía archivada: ${t}`);
    COS_ALL=cj.companies; ARCHIVADAS=cj.companies.filter(x=>x.archivada);
    delete store.companies[t.toUpperCase()];
    if(store.current===t.toUpperCase()){ const ks=Object.keys(store.companies); store.current=ks[0]; cur=store.companies[ks[0]]; renderHeader(); }
    renderWatch(); toast(`${c.nombre} archivada. La web publicada se actualiza en 1–2 minutos.`);
  }catch(e){ if(m) m.textContent=e.message||String(e); } }
async function reactivarCo(t){
  const c=ARCHIVADAS.find(x=>x.ticker===t); if(!c) return;
  if(!confirm(`Reactivar ${c.nombre} (${t})?\n\nSe descargan sus datos ahora y la revisión de la mañana siguiente le hace el repaso completo de las 10 pestañas.`)) return;
  const m=$("coMsg"); if(m) m.textContent="Reactivando…"; const R=ghRepo();
  try{
    if(!R||!ghToken()) throw new Error("Conecta GitHub en Ajustes para reactivar desde aquí.");
    const r=await gh(`/repos/${R.o}/${R.r}/actions/workflows/archivar-compania.yml/dispatches`,{method:"POST",body:JSON.stringify({ref:"main",inputs:{ticker:t,accion:"reactivar",motivo:""}})});
    if(r.ok||r.status===204){ if(m) m.textContent=`Reactivando ${c.nombre}: GitHub está descargando sus datos. Aparecerá en las listas en unos minutos (recarga la página).`; return; }
    /* sin permiso de Actions: se reactiva en companies.json y los datos llegan con la actualización de la noche */
    const cj=await ghCompanies(j=>{ const x=j.companies.find(y=>y.ticker===t); if(x){ delete x.archivada; x.reactivada=hoyIso(); if(!x.repaso) x.repaso=diaRepaso(j.companies); } },`Compañía reactivada: ${t}`);
    COS_ALL=cj.companies; ARCHIVADAS=cj.companies.filter(x=>x.archivada); renderWatch();
    toast(`${c.nombre} reactivada. Sus datos llegan con la actualización de esta noche.`);
  }catch(e){ if(m) m.textContent=e.message||String(e); } }

/* Catálogo de fuentes (fuentes.json) + estado en vivo de los feeds (data/_noticias_estado.json).
   Oficiales = Parte A y C; internet = Parte B. Se carga al abrir Ajustes. */
let FUENTES_CACHE=null;
async function cargarFuentes(){
  const box=$("ajFuentes"); if(!box) return;
  let cat=FUENTES_CACHE;
  if(!cat){
    try{ cat=await getJSON("fuentes.json"); }
    catch(e){ box.innerHTML=`<p class="note" style="margin:0">No se pudo cargar <code>fuentes.json</code>.</p>`; return; }
    let estado={}; try{ estado=(await getJSON("data/_noticias_estado.json")).medios||{}; }catch(e){}
    cat._estado=estado; FUENTES_CACHE=cat;
  }
  const estado=cat._estado||{};
  const vivos=Object.values(estado);
  const okN=vivos.filter(m=>m.ok).length, malN=vivos.filter(m=>!m.ok);
  const badge=g=>{ if(g.autoridad==="máxima") return `<span class="fgofi">Oficial</span>`;
    if(g.autoridad==="alta") return `<span class="fgofi alt">API oficial</span>`;
    return `<span class="fgint">Contexto</span>`; };
  const ru={alto:["Ruido alto","crit"],medio:["Ruido medio","warn"],bajo:["Ruido bajo","good"],"solo-tono":["Solo tono","muted"]};
  const fila=f=>{ const nom=f.u?`<a href="${esc(f.u)}" target="_blank" rel="noopener">${esc(f.n)}</a>`:`<b>${esc(f.n)}</b>`;
    const tags=[f.clave?`<span class="ftag">clave en Secrets</span>`:"", f.ruido&&ru[f.ruido]?`<span class="ftag ${ru[f.ruido][1]}">${ru[f.ruido][0]}</span>`:""].join("");
    return `<li><div class="fsrc">${nom}${tags}</div><span class="note">${esc(f.uso)}</span></li>`; };
  const grupo=g=>`<details class="fgrp"><summary class="fgh">${badge(g)}<h3 class="ajh" style="margin:0">${esc(g.titulo)}</h3><span class="fcnt">${g.fuentes.length} fuentes</span><span class="fpart">Parte ${esc(g.parte)}</span></summary>
    <p class="note" style="margin:2px 0 8px">${esc(g.resumen)}</p>
    <ul class="flist">${g.fuentes.map(fila).join("")}</ul>
    ${g.google_news_sitios?`<p class="note" style="margin:6px 0 0"><b>Google News</b> solo busca en: ${[...g.google_news_sitios.internacional,...g.google_news_sitios.espana].map(s=>`<code>${esc(s)}</code>`).join(" · ")}</p>`:""}</details>`;
  const medios=`<details class="fgrp"><summary class="fgh"><span class="fgint">En vivo</span><h3 class="ajh" style="margin:0">Medios sectoriales y agencias</h3><span class="fcnt">${okN} de ${vivos.length} OK</span><span class="fpart">Parte B</span></summary>
    <p class="note" style="margin:2px 0 6px">${okN} de ${vivos.length} feeds funcionando${malN.length?`. Caídos ahora: ${malN.map(m=>esc(m.medio)).join(", ")}.`:"."} Un feed caído no genera avisos en las compañías.</p>
    <div class="scroll"><table class="wtable" style="font-size:.86rem"><thead><tr><th style="text-align:left">Medio</th><th style="text-align:left">Tipo</th><th>Titulares</th><th>Estado</th></tr></thead><tbody>
    ${vivos.sort((a,b)=>a.medio.localeCompare(b.medio)).map(m=>`<tr><td style="text-align:left"><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.medio)}</a></td><td style="text-align:left">${m.tipo==="nota_prensa"?"Nota de prensa":"Sectorial"}</td><td>${m.ok?nf(m.titulares||0,0):"–"}</td><td>${m.ok?'<span class="fgood">OK</span>':'<span class="fbad">Caído</span>'}</td></tr>`).join("")}
    </tbody></table></div></details>`;
  box.innerHTML=cat.grupos.map(grupo).join("")+medios+`<p class="note" style="margin:10px 0 0">Catálogo actualizado el ${esc(cat.actualizado||"")}. Se edita en <code>fuentes.json</code> del repositorio.</p>`;
}
function carteraHtml(){
  const {C,rows,tot}=carRows(), cost=rows.reduce((a,r)=>a+r.cost,0), pl=tot-cost, plp=cost>0?(tot/cost-1)*100:NaN;
  const dayAbs=rows.reduce((a,r)=>a+(fin(r.dayAbs)?r.dayAbs:0),0), dayP=tot-dayAbs>0?dayAbs/(tot-dayAbs)*100:NaN;
  const fvTot=rows.reduce((a,r)=>a+(fin(r.fvVal)?r.fvVal:0),0), valWithFv=rows.reduce((a,r)=>a+(fin(r.fvVal)&&fin(r.val)?r.val:0),0), potT=valWithFv>0?(fvTot/valWithFv-1)*100:NaN;
  const usd=v=>fin(v)?nf(v,0)+" $":"–", sg=(v,d=1,suf="%")=>!fin(v)?"–":`<span class="${v>=0?"up":"dn"}">${v>=0?"+":"−"}${nf(Math.abs(v),d)}${suf}</span>`;
  const opts=Object.entries(store.companies).map(([k,c])=>`<option value="${esc(k)}">${esc(c.meta.name)} (${esc(k)})</option>`).join("");
  const ed=CEDIT!=null?C.posiciones[CEDIT]:null;
  const form=`<form class="carform" id="carForm" autocomplete="off">
     <label>Compañía<select name="t" required>${opts.replace(ed?`value="${esc(ed.t)}"`:"\u0000",ed?`value="${esc(ed.t)}" selected`:"")}</select></label>
     <label>Acciones<input name="n" type="number" step="any" min="0" required value="${ed?esc(ed.acciones):""}" placeholder="100"></label>
     <label>Precio medio ($)<input name="pm" type="number" step="any" min="0" required value="${ed?esc(ed.precio):""}" placeholder="250,00"></label>
     <label>Fecha de compra<input name="f" type="date" value="${ed?esc(ed.fecha||""):""}"></label>
     <div class="carbtns"><button type="submit" class="primary">${ed?"Guardar cambios":"Añadir posición"}</button>${ed?`<button type="button" data-cancel>Cancelar</button>`:""}</div></form>`;
  return `${homeNav()}
  ${rows.length?`<div class="kpis">
    ${kpi("Valor de la cartera",usd(tot),`<span class="note">coste ${usd(cost)} · ${rows.length} posiciones</span>`,true)}
    ${kpi("Ganancia / pérdida",`<span class="${pl>=0?"up":"dn"}">${pl>=0?"+":"−"}${nf(Math.abs(pl),0)} $</span>`,sg(plp))}
    ${kpi("Última sesión",fin(dayAbs)?`<span class="${dayAbs>=0?"up":"dn"}">${dayAbs>=0?"+":"−"}${nf(Math.abs(dayAbs),0)} $</span>`:"–",sg(dayP))}
    ${kpi("Potencial según tu modelo",fin(potT)?sg(potT):"–",`<span class="note">valor razonable ponderado ${usd(fvTot)}</span>`)}
  </div>
  <section class="card"><div class="scroll"><table class="wtable ctable"><thead><tr><th style="text-align:left">Compañía</th><th>Acciones</th><th>Precio medio</th><th>Precio</th><th>Valor</th><th>Peso</th><th>Ganancia</th><th>Hoy</th><th>Valor razonable</th><th>Potencial</th><th style="text-align:left">Recomendación</th><th></th></tr></thead><tbody>
    ${rows.sort((a,b)=>(b.val||0)-(a.val||0)).map(r=>`<tr>
      <td><div class="wco" data-wopen="${esc(r.t)}" style="cursor:pointer">${r.w?monoHtml(r.w.c,"sm"):""}<div><b>${esc(r.name)}</b> <small>${esc(r.t)}</small>${r.fecha?`<span class="wsub">desde ${esc(fecha(r.fecha))}</span>`:""}</div></div></td>
      <td>${nf(r.n,r.n%1?2:0)}</td><td>${money(r.pm)}</td><td>${money(r.px)}</td><td><b>${usd(r.val)}</b></td>
      <td>${fin(r.peso)?pct(r.peso,1):"–"}<span class="wbar"><i style="width:${fin(r.peso)?Math.min(100,r.peso):0}%"></i></span></td>
      <td>${fin(r.pl)?`<span class="${r.pl>=0?"up":"dn"}">${r.pl>=0?"+":"−"}${nf(Math.abs(r.pl),0)} $</span>`:"–"}<span class="wsub">${sg(r.plp)}</span></td>
      <td>${sg(r.day)}</td><td>${money(r.fv)}</td><td>${fin(r.pot)?sg(r.pot,1):"–"}${fin(r.bb)&&fin(r.px)&&r.px<=r.bb?`<span class="wsub">en zona de compra</span>`:""}</td>
      <td style="text-align:left">${r.rating?ratingPill(r.rating):"–"}</td>
      <td class="cact"><button type="button" class="add" data-cedit="${r.i}" title="Editar">✎</button><button type="button" class="add" data-cdel="${r.i}" title="Eliminar">✕</button></td></tr>`).join("")}
    <tr class="em"><td style="text-align:left">Total</td><td></td><td></td><td></td><td><b>${usd(tot)}</b></td><td>100%</td><td>${pl>=0?"+":"−"}${nf(Math.abs(pl),0)} $<span class="wsub">${sg(plp)}</span></td><td>${sg(dayP)}</td><td>${usd(fvTot)}</td><td>${sg(potT)}</td><td></td><td></td></tr>
  </tbody></table></div>
  <p class="note">Precio: en vivo durante la sesión de Wall Street (15:30–22:00 en España, salvo las semanas de cambio de hora) y, fuera de ella, el último cierre de Finnhub. Valor razonable: el ponderado de tu DCF de cada compañía. «Potencial» de la cartera: valor razonable de las posiciones frente a su valor de mercado. Pulsa una compañía para abrir su análisis.</p></section>
  <div class="g2">
    <section class="card"><h2>Reparto de la cartera</h2><div class="cv h260"><canvas id="ch_c_mix" role="img" aria-label="Peso de cada posición"></canvas></div></section>
    <section class="card"><h2>Ganancia y potencial por posición</h2><p class="sub">% sobre tu precio medio y % hasta tu valor razonable.</p><div class="cv h260"><canvas id="ch_c_pl" role="img" aria-label="Ganancia y potencial por posición"></canvas></div></section>
  </div>`:`<section class="card"><p class="empty">Aún no hay posiciones. Añade la primera abajo: solo puedes elegir compañías que sigue el valorador.</p></section>`}
  <section class="card" id="carEdit"><h2>${ed?"Editar posición":"Añadir posición"}</h2>${form}</section>
  <section class="card"><h2>Copia y otros dispositivos</h2><p class="sub">El repositorio de GitHub es público, así que tu cartera no se sube: vive solo en este navegador. Para llevarla a otro dispositivo, exporta el archivo e impórtalo allí.</p>
    <div class="carbtns"><button type="button" data-cexp>⬇ Exportar cartera</button><label class="btnlike">⬆ Importar cartera<input type="file" accept="application/json,.json" id="carImp" hidden></label>${rows.length?`<button type="button" data-cclear>Vaciar cartera</button>`:""}</div></section>`;
}
function drawCartera(){
  const {rows}=carRows(); if(!rows.length) return;
  const rs=rows.filter(r=>fin(r.val)&&r.val>0).sort((a,b)=>b.val-a.val);
  mk("ch_c_mix",{type:"doughnut",data:{labels:rs.map(r=>r.name),datasets:[{data:rs.map(r=>Math.round(r.val)),backgroundColor:rs.map(r=>r.w?brandOf(r.w.c).color:V("--muted")),borderColor:V("--surface"),borderWidth:2}]},
    options:{cutout:"62%",plugins:{semantic:false,legend:{position:"right",labels:{generateLabels:ch=>{const t=ch.data.datasets[0].data.reduce((a,b)=>a+b,0); return ch.data.labels.map((l,i)=>({text:`${l} · ${nf(ch.data.datasets[0].data[i]/t*100,1)}%`,fillStyle:ch.data.datasets[0].backgroundColor[i],strokeStyle:"transparent",pointStyle:"circle",index:i}));}}},tooltip:{callbacks:{label:c=>`${c.label}: ${nf(c.parsed,0)} $`}}}}});
  const rp=rows.slice().sort((a,b)=>(b.plp||0)-(a.plp||0));
  mk("ch_c_pl",{type:"bar",data:{labels:rp.map(r=>r.name),datasets:[{label:"Ganancia sobre tu precio medio",data:rp.map(r=>fin(r.plp)?+r.plp.toFixed(1):null),backgroundColor:rp.map(r=>fin(r.plp)&&r.plp>=0?V("--good"):V("--crit")),_keep:true},
      {label:"Potencial hasta tu valor razonable",data:rp.map(r=>fin(r.pot)?+r.pot.toFixed(1):null),backgroundColor:alpha(V("--tcx"),.55),_keep:true}]},
    options:{indexAxis:"y",plugins:{legend:legend(2),tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${c.parsed.x>=0?"+":""}${nf(c.parsed.x,1)}%`}}},scales:{x:{...axisY({suf:"%",zero:true})},y:{grid:{display:false},border:{display:false}}}}});
}
function watchRows(){
  return Object.entries(store.companies).map(([k,c])=>{
    const vz=valuation(c), sc=scorecard(c,vz), v=c.v, d=c._data||{}, P=d.precio||{}, st=staleInfo(c);
    const E=proxRes(c), eDays=E?Math.round((Date.parse(E.fecha)-Date.now())/864e5):NaN;
    const bb=+c.verdict.buyBelow, toBuy=fin(bb)&&bb>0&&fin(v.price)?(v.price/bb-1)*100:NaN;
    const ws=(allWarnings(c)||[]).filter(w=>w.nivel!=="info"&&!wApproved(w,c)).length;   /* sin los aprobados (análisis o este navegador) */
    const day=dayPct(c);
    let per=NaN, gr=NaN; try{ const prev=cur; cur=c; const m=mctx(); per=MET.per.calc(m).res; const pe=d.peers&&d.peers.propia; gr=pe?pe.crecimiento:NaN; cur=prev; }catch(e){}
    const days=st?st.days:NaN;
    return {k,c,name:c.meta.name,price:v.price,day,fv:vz.w,pot:fin(vz.w)&&v.price>0?(vz.w/v.price-1)*100:NaN,bb,toBuy,rating:c.verdict.rating||"",score:sc.total,
      per,gr,eDate:E?E.fecha:null,eDays,age:days,stale:!!(st&&st.stale),isNew:!!(c.meta.autogenerado&&!c.meta.asOf),ws,fav:!!c.meta.fav,rep:repasoInfo(c),repAge:repasoInfo(c).days};
  });
}
function watchHtml(){
  const rows=watchRows(); const key=WSORT, dir=WASC?1:-1;
  const val=r=>{const x=r[key]; return typeof x==="string"?x:fin(x)?x:null;};
  rows.sort((a,b)=>{const x=val(a), y=val(b); if(x==null&&y==null) return 0; if(x==null) return 1; if(y==null) return -1; return (typeof x==="string"?x.localeCompare(y):x-y)*dir;});
  const below=rows.filter(r=>fin(r.toBuy)&&r.toBuy<=0), soon=rows.filter(r=>fin(r.eDays)&&r.eDays>=0&&r.eDays<=14), rev=rows.filter(r=>r.stale||r.isNew);
  const th=(k,l,left)=>`<th data-wsort="${k}" class="${WSORT===k?"on"+(WASC?" asc":""):""}"${left?' style="text-align:left"':""}>${l}</th>`;
  const sg=v=>!fin(v)?"–":`<span style="color:${v>=0?"var(--goodText)":"var(--critText)"}">${v>=0?"+":"−"}${nf(Math.abs(v),1)}%</span>`;
  return `${homeNav()}
  <div class="kpis">
    ${kpi("Compañías",String(rows.length),`<span class="note">${rows.filter(r=>r.fav).length} favoritas</span>`)}
    ${kpi("Por debajo de tu precio de compra",String(below.length),`<span class="note">${below.map(r=>esc(r.name)).join(", ")||"ninguna"}</span>`)}
    ${kpi("Resultados en 14 días",String(soon.length),`<span class="note">${soon.map(r=>`${esc(r.name)} (${esc(fecha(r.eDate))})`).join(", ")||"ninguna"}</span>`)}
    ${kpi("Análisis por revisar",String(rev.length),`<span class="note">${rev.map(r=>esc(r.name)).join(", ")||"todos al día"}</span>`)}
  </div>
  <section class="card"><div class="scroll"><table class="wtable"><thead><tr>
    ${th("name","Compañía",true)}${th("price","Precio")}${th("fv","Valor razonable")}${th("pot","Potencial")}${th("toBuy","Hasta precio de compra")}${th("rating","Recomendación",true)}${th("score","Puntuación")}${th("per","PER")}${th("gr","Crec. ingresos")}${th("eDays","Próximos resultados")}${th("age","Análisis")}<th>Avisos</th>
  </tr></thead><tbody>
  ${rows.map(r=>`<tr data-wopen="${esc(r.k)}">
    <td><div class="wco">${monoHtml(r.c,"sm")}<div><b>${esc(r.name)}</b> <small>${esc(r.k)}</small>${r.fav?' <small title="Favorita">★</small>':""}</div></div></td>
    <td>${money(r.price)}<span class="wsub">${fin(r.day)?"hoy "+sg(r.day):""}</span></td>
    <td>${money(r.fv)}</td>
    <td>${fin(r.pot)?upPill(r.fv,r.price).replace(" vs cotización",""):"–"}</td>
    <td>${fin(r.toBuy)?(r.toBuy<=0?`<span class="pill up">En zona de compra</span>`:`${sg(-r.toBuy)}<span class="wsub">compra < ${money(r.bb)}</span>`):"–"}</td>
    <td style="text-align:left">${r.rating?ratingPill(r.rating):'<span class="pill neutral">Sin recomendación</span>'}</td>
    <td>${fin(r.score)?nf(r.score,0):"–"}</td>
    <td>${fin(r.per)&&r.per>0?nf(r.per,1)+"x":"–"}</td>
    <td>${fin(r.gr)?sg(r.gr):"–"}</td>
    <td>${r.eDate?`${esc(fecha(r.eDate))}<span class="wsub">${r.eDays>=0?"en "+r.eDays+" días":"pasados"}</span>`:"–"}</td>
    <td>${r.isNew?'<span class="pill neutral">Nueva</span>':fin(r.age)?`${r.stale?'<span class="pill mid">Revisar</span>':(r.age<=0?"hoy":`hace ${r.age} d`)}`:"–"}${r.stale&&fin(r.age)?`<span class="wsub">hace ${r.age} días</span>`:""}<span class="wsub" title="Repaso a fondo semanal: webs oficiales, prensa y mercado, y todas las pestañas al día con los datos oficiales">${fin(r.rep.days)?`a fondo ${r.rep.days<=0?"hoy":`hace ${r.rep.days} d`}`:r.rep.prox?`a fondo ${esc(DIA_C[r.rep.dia]||"")} ${r.rep.prox.getDate()}`:""}</span></td>
    <td>${r.ws?`<span class="pill mid">${r.ws}</span>`:'<span class="note">–</span>'}</td></tr>`).join("")}
  </tbody></table></div>
  <p class="note">Valor razonable: el ponderado de los escenarios de tu DCF. «Hasta precio de compra»: cuánto tendría que caer la cotización para llegar a tu «comprar por debajo de» (en el Veredicto). «Revisar»: el análisis tiene más de 90 días, el precio se ha movido más de un 5% o hay un informe nuevo desde que lo escribiste.</p></section>
  <section class="card"><h2>Potencial según tu modelo</h2><p class="sub">Valor razonable frente a la cotización actual.</p><div class="cv h260"><canvas id="ch_w_pot" role="img" aria-label="Potencial por compañía"></canvas></div></section>`;
}
function renderWatch(){
  killCharts(); document.body.classList.add("watch"); $("btnHome").setAttribute("aria-pressed","true");
  const m=$("main"); m.style.setProperty("--tc","var(--tcx)");
  if(WVIEW==="cartera"){ m.innerHTML=carteraHtml(); requestAnimationFrame(()=>{ setDefaults(); drawCartera(); }); return; }
  if(WVIEW==="inicio"){
    /* Si ya estamos en Inicio, solo se repintan los bloques que cambian con el precio en vivo: así el mapa
       de TradingView no se recarga cada minuto. Tipos y agenda, solo cuando llega un JSON nuevo. */
    const w=$("ihWrap");
    if(w&&$("mkmap")&&m.contains(w)){ ihPintar(); const gen=(MKH.d&&MKH.d.generado)||"", ag=$("agWrap");
      if(ag&&ag.dataset.gen!==gen){ if($("tipWrap")) $("tipWrap").innerHTML=ihTipos(); ag.innerHTML=ihAgenda(); ag.dataset.gen=gen; if(AGCAL.abierto) agCalCargar(); } return; }
    m.innerHTML=inicioHtml(); if(MAPA.abierto) mapaCargar(); if($("agWrap")) $("agWrap").dataset.gen=(MKH.d&&MKH.d.generado)||""; if(AGCAL.abierto) agCalCargar(); return; }
  if(WVIEW==="favoritas"){ m.innerHTML=favoritasHtml(); return; }
  if(WVIEW==="ajustes"){ m.innerHTML=ajustesHtml(); cargarFuentes(); return; }
  m.innerHTML=watchHtml();
  requestAnimationFrame(()=>{ setDefaults(); const rows=watchRows().filter(r=>fin(r.pot)).sort((a,b)=>b.pot-a.pot);
    mk("ch_w_pot",{type:"bar",data:{labels:rows.map(r=>r.name),datasets:[{data:rows.map(r=>+r.pot.toFixed(1)),backgroundColor:rows.map(r=>r.pot>=0?V("--good"):V("--crit"))}]},
      options:{indexAxis:"y",plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${c.parsed.x>=0?"+":""}${nf(c.parsed.x,1)}%`}}},scales:{x:{...axisY({suf:"%",zero:true})},y:{grid:{display:false},border:{display:false}}}}}); });
}
function exitWatch(){ WATCH=false; document.body.classList.remove("watch"); $("btnHome").setAttribute("aria-pressed","false"); renderTabs();
 }
function reportCover(){
  const vz=valuation(cur), s=scorecard(cur,vz), b=brandOf(cur), v=cur.v, P=cur._data&&cur._data.precio, ref=cur._data&&cur._data.referencia_fecha_datos;
  const hoy=new Date().toISOString().slice(0,10);
  return `<section class="card rp-cover">
    <div class="top"><span class="mono${b.logo?" logo":""}" style="${b.logo?"":`background:${b.color};color:${b.ink}`}">${monoInner(b)}</span>
      <div><div class="eyebrow">Informe de valoración · ${esc(fecha(hoy))}</div><h1>${esc(cur.meta.name)} <span class="note" style="font-size:16px">${esc(cur._t)}</span></h1>
      <div class="note">${esc([cur.meta.sector,cur.meta.hq].filter(Boolean).join(" · "))}</div></div></div>
    <div class="big">
      <div><span class="eyebrow">Cotización</span><b>${money(v.price)}</b><span class="note">${P?esc(P.fuente.split(" (")[0])+" · "+esc(fecha(P.fecha)):""}</span></div>
      <div><span class="eyebrow">Valor razonable</span><b>${money(vz.w)}</b>${fin(vz.w)?upPill(vz.w,v.price):""}</div>
      <div><span class="eyebrow">Recomendación</span><b>${esc(cur.verdict.rating||"Sin recomendación")}</b><span class="note">${fin(cur.verdict.buyBelow)?"comprar por debajo de "+money(cur.verdict.buyBelow):""}</span></div>
      <div><span class="eyebrow">Puntuación</span><b>${nf(s.total,0)} / 100</b><span class="note">convicción ${fin(cur.verdict.conviction)?nf(cur.verdict.conviction,0)+"/5":"–"}</span></div>
    </div>
    ${(()=>{ let m; try{ m=mctx(); }catch(e){ return ""; } const f=m.f, L=m.L, g=f.rev[L-1]&&!f.addTTM?NaN:NaN;
      const val=id=>{ try{ return MET[id].calc(m).res; }catch(e){ return NaN; } };
      const items=[["Ingresos "+esc(f.years[L]),big(f.rev[L])],["Margen operativo",pct(f.profit[L]/f.rev[L]*100,1)],["Flujo de caja libre",big(f.fcf[L])],
        [m.cash>=m.debt?"Caja neta":"Deuda neta",big(Math.abs(m.cash-m.debt))],["PER",fin(val("per"))?nf(val("per"),1)+"x":"–"],["EV / EBITDA",fin(val("ev_ebitda"))?nf(val("ev_ebitda"),1)+"x":"–"],
        ["ROIC",fin(f.ratios.roic[L])?pct(f.ratios.roic[L]*100,1):"–"],["Capitalización",big(m.mcap)]];
      const sc=scorecard(cur,vz);
      return `<div class="g2" style="gap:14px"><div><span class="eyebrow">Cifras clave (SEC, últimos 12 meses)</span><div class="facts" style="grid-template-columns:minmax(0,1fr) auto;margin-top:6px">${items.map(([k,v])=>`<span class="k">${k}</span><span class="v">${v}</span>`).join("")}</div></div>
        <div><span class="eyebrow">Puntuación por área</span><div class="facts" style="grid-template-columns:minmax(0,1fr) auto auto;margin-top:6px">${sc.dims.map(d=>`<span class="k">${esc(d.n)}</span><span class="v">${fin(d.s)?nf(d.s,1)+" / 5":"–"}</span><span class="v note">${d.w}%</span>`).join("")}</div></div></div>`; })()}
    ${cur.overview&&cur.overview.thesis?`<div><span class="eyebrow">Tesis</span><p style="font-size:16px;font-weight:500;margin:4px 0 0">${esc(cur.overview.thesis)}</p></div>`:""}
    ${cur.verdict.summary?`<div><span class="eyebrow">Conclusión</span><p style="margin:4px 0 0">${esc(cur.verdict.summary)}</p></div>`:""}
    <p class="note" style="margin:0">Cifras financieras: SEC EDGAR (XBRL), datos hasta ${esc(fecha(ref||""))}. Cotización, perfil y previsiones: Finnhub. Histórico: Twelve Data. Análisis propio a ${esc(cur.meta.asOf||"—")}. Herramienta de análisis personal, no es una recomendación de inversión.</p>
  </section>`;
}
function renderReport(){
  killCharts(); EDIT=false; document.body.classList.remove("editing"); document.body.classList.add("report");
  const m=$("main"); m.style.setProperty("--tc","var(--tcx)");
  const sec=t=>`<section class="rp-sec"><div class="tabhead"><div><div class="eyebrow">${esc(cur.meta.name)} · ${t.label}</div><h2>${t.title}</h2></div></div>${t.id==="sources"?officialHtml():R[t.id]()}</section>`;
  m.innerHTML=reportCover()+TABS.map(sec).join("");
  setDefaults(); if(window.Chart){ if(window._anim===undefined){ window._anim=Chart.defaults.animation; window._dpr=Chart.defaults.devicePixelRatio; } Chart.defaults.animation=false; Chart.defaults.devicePixelRatio=2.5; }
  renderValOut();
  TABS.forEach(t=>{ if(t.id!=="valuation"&&t.id!=="sources") try{ (C[t.id]||(()=>{}))(); }catch(e){ console.error(e); } });
  /* los gráficos pasan a imagen: el PDF no depende del tamaño de la pantalla (móvil) ni de que el navegador los redibuje al imprimir */
  setTimeout(()=>{ charts.forEach(ch=>{ try{ const cv=ch.canvas; if(!cv||!cv.isConnected) return; const img=new Image(); img.src=ch.toBase64Image("image/png",1); img.className="rp-img"; img.alt=cv.getAttribute("aria-label")||""; cv.replaceWith(img); }catch(e){} }); killCharts(); },60);
  document.title=`Informe ${cur.meta.name} (${cur._t}) ${new Date().toISOString().slice(0,10)}`;
  window.scrollTo(0,0);
}
function exitReport(){ REPORT=false; document.body.classList.remove("report"); if(window.Chart&&window._anim!==undefined){ Chart.defaults.animation=window._anim; Chart.defaults.devicePixelRatio=window._dpr; } document.title="Valorador de Compañías"; renderTab(); }
/* subtítulos largos: se ve la primera frase y el resto con «más» */
function shortenSubs(root){
  if(EDIT) return;
  root.querySelectorAll("p.sub").forEach(p=>{ if(p.dataset.short||p.textContent.length<125) return;
    const h=p.innerHTML; let depth=0, cut=-1, vis=0;
    for(let i=0;i<h.length-1;i++){ const c=h[i]; if(c==="<") depth++; else if(c===">") depth--; else if(!depth){ vis++; if((c==="."||c===":")&&h[i+1]===" "&&vis>=45){ cut=i+1; break; } } }
    if(cut<0||h.length-cut<25) return;
    p.dataset.short="1"; p.innerHTML=h.slice(0,cut)+`<span class="more" hidden>${h.slice(cut)}</span> <button type="button" class="moreb" aria-expanded="false">más</button>`; });
}
function renderTab(){
  if(REPORT){ renderReport(); return; }
  if(WATCH){ renderWatch(); return; }
  killCharts(); const t=TABS.find(x=>x.id===TAB); const m=$("main");
  m.style.setProperty("--tc",`var(${t.c})`);
  m.innerHTML=head()+R[TAB]();
  document.body.classList.toggle("editing",EDIT);
  if(TAB==="valuation"){ renderValOut(); }
  shortenSubs(m);
  requestAnimationFrame(()=>{setDefaults(); if(TAB!=="valuation") (C[TAB]||(()=>{}))(); if(!window.Chart) m.querySelectorAll(".cv").forEach(el=>el.innerHTML='<p class="note">No se han podido cargar los gráficos. Revisa la conexión y recarga la página.</p>');});
}
function rebuildCharts(){killCharts(); setDefaults(); (C[TAB]||(()=>{}))();}
function goTab(id,push=true){ if(!TABS.find(t=>t.id===id)) id="overview"; TAB=id; renderTabs(); renderTab();
  if(push) syncUrl(); }

/* ================= PESTAÑAS: HTML ================= */
function seriesEditor(base){const o=get(base); if(!o) return "";
  return `<div class="scroll"><table><thead><tr><th>Periodo</th>${o.labels.map((l,i)=>`<th><input type="text" data-p="${base}.labels.${i}" value="${esc(l)}" aria-label="Periodo"></th>`).join("")}</tr></thead>
  <tbody><tr><td>Valor</td>${o.labels.map((_,i)=>`<td>${nm(`${base}.values.${i}`)}</td>`).join("")}</tr></tbody></table></div>
  <div class="toolbar"><button type="button" class="add" data-act="ser+" data-base="${base}">+ Periodo</button><button type="button" class="add" data-act="ser-" data-base="${base}">− Quitar el primero</button></div>`;}
const R={};
const kpi=(lab,val,extra="",lead)=>`<div class="kpi ${lead?"lead":""}"><span class="eyebrow">${lab}</span><b>${val}</b>${extra}</div>`;

function valSnap(vz,s){
  let m=null,per,po,y; try{ m=mctx(); per=MET.per.calc(m).res; y=MET.fcf_yield.calc(m).res; po=MET.per_operativo.calc(m).res; }catch(e){}
  const up=fin(vz.w)&&cur.v.price>0?(vz.w/cur.v.price-1)*100:NaN;
  const it=(l,v,n)=>`<div class="vs"><span>${l}</span><b>${v}</b>${n?`<em>${n}</em>`:""}</div>`;
  return `<div class="vsnap">${it("Valor razonable",money(vz.w),fin(up)?`<span class="${up>=0?"up":"dn"}">${up>=0?"+":"−"}${nf(Math.abs(up),1)}% vs precio</span>`:"")}
    ${it("PER"+info("per"),fin(per)?nf(per,1)+"x":"–",fin(po)&&fin(per)&&Math.abs(po/per-1)>0.2?`sin extraord. ${nf(po,1)}x`:"")}
    ${it("Rentab. FCF"+info("fcf_yield"),fin(y)?pct(y,1):"–","")}
    ${it("Convicción",fin(cur.verdict.conviction)?nf(cur.verdict.conviction,1)+" / 5":"–",cur.verdict.buyBelow?`compra < ${money(+cur.verdict.buyBelow)}`:"")}
    ${it("Puntuación",nf(s.total,0)+" / 100",`modelo: ${esc(s.sug)}`)}</div>`;
}
R.overview=()=>{
  const vz=valuation(cur), s=scorecard(cur,vz), mcap=cur.v.price*cur.v.shares;
  return `
  <section class="card" style="border-left:3px solid var(--brand)">
   <div class="thgrid${!EDIT&&((cur.verdict.bull||[]).length||(cur.verdict.bear||[]).length)?" two":""}"><div class="thmain">
    <div class="eyebrow tc">Tesis en una línea</div>
    ${tx("overview.thesis",{cls:"thesis",rows:2,ph:"La idea principal en una frase"})}
    ${EDIT?`<div class="g3">${["sector:Sector","hq:Sede","founded:Fundación","employees:Empleados","asOf:Fecha del análisis","nextEarnings:Próximos resultados"].map(x=>{const [k,l]=x.split(":");return `<label class="note">${l}${ln("meta."+k,{ph:l})}</label>`;}).join("")}
      <p class="note">Nombre, ticker, color y monograma se cambian en companies.json.</p></div>`
    :`${valSnap(vz,s)}<p class="metaline">${[cur.meta.sector,cur.meta.hq,cur.meta.founded?"fundada en "+cur.meta.founded:"",cur.meta.employees?cur.meta.employees+" empleados":"",cur.meta.asOf?"análisis a "+cur.meta.asOf:""].filter(Boolean).map(esc).join(" · ")}</p>`}
   </div>
   ${!EDIT&&((cur.verdict.bull||[]).length||(cur.verdict.bear||[]).length)?`<aside class="thside">
      ${(cur.verdict.bull||[]).length?`<div><div class="eyebrow" style="color:var(--goodText)">A favor</div><ul class="thl up">${cur.verdict.bull.slice(0,2).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}
      ${(cur.verdict.bear||[]).length?`<div><div class="eyebrow" style="color:var(--critText)">En contra</div><ul class="thl dn">${cur.verdict.bear.slice(0,2).map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}
      <a href="#verdict" class="note" style="color:var(--ink2)">Ver el veredicto completo →</a></aside>`:""}
   </div>
  </section>
  ${officialCard()}
  ${nextHtml()}
  ${qtrHtml()}
  <div class="g2">
    <section class="card"><h2>Qué hace</h2>${EDIT?tx("overview.summary",{rows:6}):(()=>{ const ps=String(cur.overview.summary||"").split(/\n+/).filter(Boolean); return ps.length?`<p>${esc(ps[0])}</p>${ps.length>1?`<details class="more2"><summary>Leer más</summary>${ps.slice(1).map(x=>`<p>${esc(x)}</p>`).join("")}</details>`:""}`:`<p class="empty">Sin descripción.</p>`; })()}
      <h3>Datos clave</h3>
      ${EDIT?`<div class="facts">${arr("overview.keyFacts").map((f,i)=>`<div class="k">${ln(`overview.keyFacts.${i}.k`,{ph:"Dato"})}</div><div class="v">${ln(`overview.keyFacts.${i}.v`,{ph:"Valor"})}</div><div>${del("overview.keyFacts",i)}</div>`).join("")}</div>`
        :`<div class="kfgrid">${arr("overview.keyFacts").map(f=>kfTile(f)).join("")}</div>`}
      ${add("overview.keyFacts","keyFacts","Añadir dato")}
    </section>
    <section class="card"><h2>Puntuación por área</h2><p class="sub">De 0 a 5. Sale de las pestañas Negocio, MOAT, Crecimiento, Directiva, Riesgos y Valoración.</p>
      <div class="cv radar"><canvas id="ch_ov_radar" role="img" aria-label="Radar de puntuación por área"></canvas></div></section>
  </div>
  <div class="g2">
    <section class="card"><h2>Ingresos y ${esc(lc(cur.fin.profitLabel))}</h2><p class="sub">${finScale().u}</p>
      <div class="cv h240"><canvas id="ch_ov_rev" role="img" aria-label="Ingresos por año"></canvas></div></section>
    <section class="card"><h2>Próximos catalizadores</h2>
      <ul class="timeline">${arr("overview.catalysts").map((c,i)=>`<li><span class="d">${ln(`overview.catalysts.${i}.d`,{ph:"Fecha"})}</span><span>${EDIT?ln(`overview.catalysts.${i}.t`,{ph:"Qué ocurre"}):esc(c.t)}</span>${del("overview.catalysts",i)}</li>`).join("")}</ul>
      ${add("overview.catalysts","catalysts","Añadir catalizador")}
    </section>
  </div>
`;
};

const PHASES=["Arranque","Hipercrecimiento","Crecimiento rentable","Madurez","Declive"];
const PHASE_TXT=["Ingresos pequeños, pérdidas y consumo de caja. Se valora por el tamaño del mercado al que aspira.",
 "Crece más del 40% anual y prioriza cuota sobre beneficio. El múltiplo es muy sensible a cualquier frenazo.",
 "Crecimiento alto con beneficios y caja crecientes. Se valora por los flujos de caja futuros.",
 "Crece cerca del PIB y reparte dividendos o recompra acciones. Se valora por rentabilidad y estabilidad.",
 "Ingresos estancados o cayendo. Importa la caja que aún se puede extraer."];
function phaseSvg(i){
  const xs=[50,150,250,350,450], ys=[108,80,34,16,50];
  const bands=xs.map((x,k)=>`<rect x="${x-50}" y="0" width="100" height="125" fill="${k===i?"color-mix(in srgb, var(--tc) 16%, transparent)":k%2?"var(--surface2)":"transparent"}"/>`).join("");
  return `<svg viewBox="0 0 500 125" role="img" aria-label="Ciclo de vida: fase ${esc(PHASES[i]||"")}">${bands}
    <path d="M6,118 C40,116 110,104 150,80 S225,38 250,34 S320,12 350,16 S425,32 450,50 S485,74 496,84" fill="none" stroke="var(--muted)" stroke-width="2.5" stroke-linecap="round"/>
    ${fin(i)?`<circle cx="${xs[i]}" cy="${ys[i]}" r="9" fill="var(--tc)" stroke="var(--surface)" stroke-width="3"/>`:""}</svg>`;}

/* ================= CLIENTES: concentración y geografía (SEC) + tu análisis ================= */
const GEO_ES={"UNITED STATES":"EE. UU.","Non-US":"Fuera de EE. UU.","Asia Pacific":"Asia-Pacífico","Americas Excluding United States":"América (sin EE. UU.)","Americas":"América","GERMANY":"Alemania","UNITED KINGDOM":"Reino Unido","JAPAN":"Japón","MEXICO":"México","CANADA":"Canadá","CHINA":"China","RUSSIAN FEDERATION":"Rusia","All Other Countries":"Resto de países","AllOtherGeographiesMember":"Resto del mundo","SINGAPORE":"Singapur","TAIWAN":"Taiwán","China (including Hong Kong)":"China (con Hong Kong)","EMEA":"Europa, Oriente Medio y África","FRANCE":"Francia","INDIA":"India","KOREA, REPUBLIC OF":"Corea del Sur","Other Countries":"Otros países","International":"Internacional","Europe":"Europa","BRAZIL":"Brasil","SOUTH AFRICA":"Sudáfrica","NETHERLANDS":"Países Bajos","SWITZERLAND":"Suiza","AUSTRALIA":"Australia","ISRAEL":"Israel","ITALY":"Italia","SPAIN":"España","IRELAND":"Irlanda","KAZAKHSTAN":"Kazajistán","Latin America":"Latinoamérica","North America":"Norteamérica","Rest of World":"Resto del mundo","Other":"Otros","US":"EE. UU.","GB":"Reino Unido","DE":"Alemania","JP":"Japón","FR":"Francia","CA":"Canadá","CN":"China","IN":"India","BR":"Brasil","AU":"Australia","Europe, Middle East and Africa":"Europa, Oriente Medio y África","Asia-Pacific":"Asia-Pacífico"};
const geoName=n=>GEO_ES[n]||GEO_ES[String(n).toUpperCase()]||n;
const custName=n=>/^Major Customer One$|^Customer A$/i.test(n)?"Mayor cliente (sin nombre en el informe)":/^Major Customer Two$|^Customer B$/i.test(n)?"Segundo cliente (sin nombre)":n==="Wal-Mart"?"Walmart":n;
function geoRows(){
  const S=cur._data&&cur._data.segmentos, G=((S&&S.geografia)||[]).filter(x=>!x.ajuste); if(!G.length) return null;
  const use=G.some(x=>(x.anual||[]).length)?"anual":"trimestral";
  const ends=G.map(x=>(x[use]||[]).at(-1)).filter(Boolean).map(p=>p.periodo_fin).sort(), lastEnd=ends.at(-1); if(!lastEnd) return null;
  const R=(cur._data.resultados||{}).ingresos||{}, totP=(R[use]||[]).find(p=>Math.abs(new Date(p.periodo_fin)-new Date(lastEnd))<20*864e5), tot=totP?totP.valor:NaN;
  let rows=G.map(x=>{ const L=(x[use]||[]).find(p=>p.periodo_fin===lastEnd); if(!L) return null;
    const ya=(x[use]||[]).find(p=>{ const d=(new Date(lastEnd)-new Date(p.periodo_fin))/864e5; return d>340&&d<390; });
    return {n:geoName(x.nombre),v:L.valor,lab:L.periodo,yoy:ya&&ya.valor>0?(L.valor/ya.valor-1)*100:NaN}; }).filter(Boolean);
  if(rows.some(r=>r.n==="Fuera de EE. UU.")&&rows.filter(r=>!["EE. UU.","Fuera de EE. UU."].includes(r.n)).length) rows.forEach(r=>{ if(r.n==="Fuera de EE. UU.") r.n="Resto del mundo"; });
  const sum=rows.reduce((a,r)=>a+r.v,0), base=fin(tot)&&sum>tot*1.05?tot:sum;   /* si hay subtotales solapados, % sobre los ingresos totales */
  rows.forEach(r=>{ r.share=base>0?r.v/base*100:NaN; }); rows.sort((a,b)=>b.v-a.v);
  return {rows,use,lab:rows[0]?rows[0].lab:"",overlap:base!==sum,fuente:(S.informes||[]).at(-1)};
}
function clientLogo(c){ const t=String(c.t||"").toUpperCase().replace(/[^A-Z0-9.\-]/g,"");
  const ini=String(c.n||"?").replace(/[()]/g,"").split(/\s+/).filter(w=>/^[A-Za-zÀ-ÿ0-9]/.test(w)&&!/^(de|del|la|las|los|y|el)$/i.test(w)).slice(0,2).map(w=>w[0]).join("").toUpperCase()||"?";
  let h=0; for(const ch of String(c.n||"")) h=(h*31+ch.charCodeAt(0))%360;
  const mono=`<span class="clogo" style="--h:${h}">${esc(ini)}</span>`;
  const known=t&&(t===String(cur.ticker).toUpperCase()?cur._data&&cur._data.perfil&&cur._data.perfil.logo:null);
  return t?`<span class="clogo img"><img src="${esc(known||"logos/"+t+".png")}" alt="" loading="lazy" onerror="this.parentNode.outerHTML='${mono.replace(/"/g,"&quot;").replace(/'/g,"\\'")}'"></span>`:mono; }
/* «Leer más» de un cliente destacado: sale si hay texto ampliado (campo «mas») o si la descripción no cabe en la tarjeta */
const cliMore=c=>!!(String(c.mas||"").trim()||String(c.d||"").length>170);
const linkify=t=>esc(t).replace(/https?:\/\/[^\s<)]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https?:\/\/(www\.)?/,"").split("/")[0]} ↗</a>`);
function clientModal(i){
  const c=(get("business.clients.conocidos")||[])[i]; if(!c) return;
  const dom=okUrl(c.u)?String(c.u).replace(/^https?:\/\/(www\.)?/,"").split("/")[0]:"";
  const paras=String(c.mas||"").split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
  $("modal").innerHTML=`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div class="cch">${clientLogo(c)}<div class="cct"><div class="eyebrow">Cliente de ${esc(cur.meta.name)}</div><h2 id="mTitle">${esc(c.n||"Cliente")}</h2>${c.sector?`<span class="cs">${esc(c.sector)}</span>`:""}</div></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    ${c.cifra?`<div class="ccf">${esc(c.cifra)}</div>`:""}
    <div class="cmtxt">${c.d?`<p>${linkify(c.d)}</p>`:""}${paras.map(x=>`<p>${linkify(x).replace(/\n/g,"<br>")}</p>`).join("")}</div>
    ${(dom||c.f)?`<div class="ccs">${dom?`<a href="${esc(c.u)}" target="_blank" rel="noopener noreferrer">${esc(c.fu||dom)} ↗</a>`:"<span></span>"}${c.f?`<span>${esc(c.f)}</span>`:""}</div>`:""}`;
  $("overlay").hidden=false; setTimeout(()=>{const b=$("modal").querySelector("[data-close]"); if(b) b.focus();},0);
}
function clientsHtml(){
  const B=cur.business, CL=B.clients||{}, S=cur._data&&cur._data.segmentos, conc=(S&&S.clientes_concentracion)||[], G=geoRows();
  const read=S&&(S.informes||[]).length;
  const concHtml=conc.length?`<div class="crows">${conc.map(c=>{ const h=(c.anual.length?c.anual:c.trimestral).slice(-4);
      return `<div class="crow"><div><b>${esc(custName(c.nombre))}</b><span class="note"> · ${esc(c.ultimo.tipo==="año"?"ejercicio "+c.ultimo.periodo:c.ultimo.periodo)}</span></div><div class="cbar"><i style="width:${Math.min(100,c.ultimo.porcentaje*2)}%"></i></div><b class="num">${pct(c.ultimo.porcentaje,1)}</b>
        ${h.length>1?`<div class="chist note">${h.map(p=>`${esc(p.periodo)}: ${pct(p.porcentaje,1)}`).join(" · ")}</div>`:""}</div>`; }).join("")}</div>
      <p class="note" style="margin:4px 0 0">Clientes que superan el 10% de los ingresos, según la nota de concentración de los informes. ${conc[0].ultimo.url?`<a href="${esc(conc[0].ultimo.url)}" target="_blank" rel="noopener">Ver el informe</a>.`:""} Muchas compañías los anonimizan («Cliente A»).</p>`
    :read?`<p class="cnone">✓ Ningún cliente supera el 10% de los ingresos</p><p class="note" style="margin:2px 0 0">Las compañías de EE. UU. tienen que declarar en sus informes a los clientes que pasan de ese umbral; en los últimos informes XBRL no aparece ninguno.</p>`
    :`<p class="note">Sin datos de concentración todavía (se leen de los informes XBRL cada noche).</p>`;
  const geoHtml=G&&G.rows.length?`<div class="g2" style="gap:12px;align-items:center"><div class="cv" style="height:${Math.max(140,G.rows.length*34+30)}px"><canvas id="ch_bz_geo" role="img" aria-label="Ingresos por región"></canvas></div>
     <div class="scroll"><table><thead><tr><th style="text-align:left">${esc(G.use==="anual"?"Ejercicio "+G.lab:G.lab)}</th><th>Ingresos (M)</th><th>% ${G.overlap?"de los ingresos":"del total"}</th><th>Interanual</th></tr></thead><tbody>
     ${G.rows.map(r=>`<tr><td style="text-align:left;white-space:normal">${esc(r.n)}</td><td>${nf(r.v/M6)}</td><td>${pct(r.share,0)}</td><td>${fin(r.yoy)?`<span class="${r.yoy>=0?"up":"dn"}">${r.yoy>=0?"+":"−"}${nf(Math.abs(r.yoy),1)}%</span>`:"–"}</td></tr>`).join("")}</tbody></table></div></div>
     <p class="note" style="margin:4px 0 0">Automático, del XBRL de los informes${G.fuente?` (${esc(G.fuente.formulario)} del ${esc(fecha(G.fuente.fecha_presentacion))})`:""}. Las regiones son las que publica la compañía${G.overlap?"; algunas se solapan (subtotales), por eso el % es sobre los ingresos totales":""}.</p>`
    :`<p class="note">La compañía no publica ingresos por región en sus datos XBRL.</p>`;
  const kp=arr("business.clients.kpis"), nm=arr("business.clients.conocidos");
  const kpiHtml=kp.length||EDIT?`<div class="ckpis">${kp.map((k,i)=>`<div class="ckpi">${del("business.clients.kpis",i)}<span class="eyebrow">${ln(`business.clients.kpis.${i}.k`,{ph:"Indicador"})}</span><b>${ln(`business.clients.kpis.${i}.v`,{ph:"Valor"})}</b><span class="note">${ln(`business.clients.kpis.${i}.d`,{ph:"Detalle o evolución"})}</span></div>`).join("")}</div>${add("business.clients.kpis","ckpis","Añadir indicador")}`:"";
  const namedHtml=nm.length||EDIT?`<div class="cgrid">${nm.map((c,i)=>{ const dom=okUrl(c.u)?String(c.u).replace(/^https?:\/\/(www\.)?/,"").split("/")[0]:"";
      return `<article class="ccard${!EDIT&&cliMore(c)?" clamp":""}">${del("business.clients.conocidos",i)}
      <div class="cch">${clientLogo(c)}<div class="cct"><b>${ln(`business.clients.conocidos.${i}.n`,{ph:"Cliente"})}</b>${c.sector||EDIT?`<span class="cs">${ln(`business.clients.conocidos.${i}.sector`,{ph:"Sector"})}</span>`:""}</div></div>
      ${c.cifra||EDIT?`<div class="ccf">${ln(`business.clients.conocidos.${i}.cifra`,{ph:"Cifra clave (importe, MW, % de ingresos…)"})}</div>`:""}
      <p class="ccd">${ln(`business.clients.conocidos.${i}.d`,{ph:"Qué compra o para qué lo usa"})}</p>
      ${EDIT?tx(`business.clients.conocidos.${i}.mas`,{rows:3,ph:"Más información (sale al pulsar «Leer más»). Separa párrafos con una línea en blanco; los enlaces se pueden pegar tal cual."}):cliMore(c)?`<button type="button" class="cmore" data-cli="${i}" aria-haspopup="dialog">Leer más →</button>`:""}
      ${EDIT?`<div class="note">Ticker (para el logo): ${ln(`business.clients.conocidos.${i}.t`,{ph:"p. ej. META"})} · Fecha: ${ln(`business.clients.conocidos.${i}.f`,{ph:"p. ej. sep-26"})}<br>Enlace: ${ln(`business.clients.conocidos.${i}.u`,{ph:"Enlace a la fuente"})}</div>`
        :(dom||c.f)?`<div class="ccs">${dom?`<a href="${esc(c.u)}" target="_blank" rel="noopener noreferrer">${esc(c.fu||dom)} ↗</a>`:""}${c.f?`<span>${esc(c.f)}</span>`:""}</div>`:""}
      </article>`; }).join("")}</div>${add("business.clients.conocidos","cnamed","Añadir cliente")}`:"";
  return `<section class="card" id="clientsCard"><h2>Clientes</h2><p class="sub">Quién paga a la compañía, cuánto depende de cada uno y dónde están. Lo automático sale de la SEC cada noche; el resto, de tu análisis con sus fuentes.</p>
   ${EDIT||(CL.nota||"").trim()?tx("business.clients.nota",{rows:2,cls:"cnota",ph:"Resumen de la cartera de clientes"}):""}
   ${kpiHtml}
   <h3>Clientes destacados</h3>${namedHtml||`<p class="note">Sin clientes concretos todavía.</p>`}
   <h3>Concentración <span class="note" style="font-weight:400">· SEC</span></h3>${concHtml}
   <h3>Por región <span class="note" style="font-weight:400">· SEC</span></h3>${geoHtml}
   <h3>Tipos de cliente</h3>
   <div class="cards">${arr("business.customerTypes").map((c,i)=>`<div class="mini">${del("business.customerTypes",i)}<div class="t">${ln(`business.customerTypes.${i}.n`,{ph:"Tipo de cliente"})}</div>${EDIT?tx(`business.customerTypes.${i}.d`,{rows:3}):`<div class="s">${esc(c.d)}</div>${itemSrc(c)}`}</div>`).join("")}</div>
    ${add("business.customerTypes","customerTypes","Añadir tipo de cliente")}
  </section>`;
}
R.business=()=>{
  const q=cur.business.quality, qa=avg(q.map(x=>+x.s));
  return `
  <div class="g2">
    <section class="card"><h2>Cómo gana dinero</h2>${tx("business.model",{rows:5})}<h3>Clientes</h3>${tx("business.customers",{rows:4})}</section>
    <section class="card"><h2>Mezcla de ingresos</h2>${segPick().cur?`<p class="sub">Último trimestre (${esc(segPick().cur.lastLab)}), automático de la SEC.</p>`:tx("business.segNote",{cls:"sub",rows:2,ph:"Fuente o fecha del desglose"})}
      <div class="cv h260"><canvas id="ch_bz_mix" role="img" aria-label="Mezcla de ingresos por segmento"></canvas></div>
      ${EDIT?`<div class="scroll"><table><tbody>${arr("business.segments").map((s,i)=>`<tr><td>${ln(`business.segments.${i}.n`)}</td><td>${nm(`business.segments.${i}.v`,{lab:"Peso"})}</td><td>${del("business.segments",i)}</td></tr>`).join("")}</tbody></table></div>${add("business.segments","segments","Añadir segmento")}`:""}
    </section>
  </div>
  ${segHtml()}
  ${clientsHtml()}
  <div class="g2">
    <section class="card"><h2>Calidad del negocio</h2><p class="sub">Puntuación de 0 a 5 por criterio. Media: <b class="num">${nf(qa,1)}</b></p>
      <div class="cv h240"><canvas id="ch_bz_q" role="img" aria-label="Puntuación de calidad por criterio"></canvas></div>
      <div class="rowlist">${q.map((x,i)=>`<div class="rowitem"><span class="nm">${ln(`business.quality.${i}.n`)}</span>${sc(`business.quality.${i}.s`)}<span class="rn">${EDIT?ln(`business.quality.${i}.note`,{ph:"Por qué"}):esc(x.note)}</span>${del("business.quality",i)}</div>`).join("")}</div>
      ${add("business.quality","quality","Añadir criterio")}
    </section>
    <section class="card"><h2>Fase de la compañía</h2>
      <div class="phase">${phaseSvg(cur.business.phase)}</div>
      <div class="phaselabels">${PHASES.map((p,i)=>`<span class="${i===cur.business.phase?"on":""}">${p}</span>`).join("")}</div>
      ${EDIT?`<label class="note">Fase ${sel("business.phase",PHASES,true)}</label>`:`<div class="bigrate tc" style="font-size:22px;margin-top:6px">${esc(PHASES[cur.business.phase]||"—")}</div>`}
      ${tx("business.phaseNote",{rows:3})}
      <h3>Qué suele pasar en esta fase</h3><p class="sub" style="font-size:13px">${esc(PHASE_TXT[cur.business.phase]||"")}</p>
      <div class="facts">${PHASES.map((p,i)=>`<div class="k" style="${i===cur.business.phase?"font-weight:700;color:var(--ink)":""}">${p}</div><div class="v" style="font-family:var(--f-body);font-size:12px;text-align:left;color:var(--muted)">${["Potencial","Cuota","Flujos de caja","Rentabilidad","Caja residual"][i]}</div><div></div>`).join("")}</div>
    </section>
  </div>`;
};

let FINMODE=lsGet("valorador.finmode")||"cifras";
/* ================= RATIOS: tabla con tendencia y gráficos por categoría ================= */
function ratioGroups(){
  const f=cur.fin, r=f.ratios||{}, x=(v,d=1)=>fin(v)?nf(v,d)+"x":"–", pc=v=>fin(v)?pct(v*100):"–", cc=v=>fin(v)?nf(v,2)+" "+ccy():"–";
  /* [nombre, serie, formato, id ⓘ, unidad del gráfico, mejor: 1 sube es bueno, -1 baja es bueno, 0 neutro] */
  return [["Rentabilidad","--c1",[["ROE",r.roe,pc,"roe","%",1],["ROA",r.roa,pc,"roa","%",1],["ROIC",r.roic,pc,"roic","%",1],["ROCE",r.roce,pc,"roce","%",1],["CROIC",r.croic,pc,"croic","%",1]]],
    ["Solvencia y liquidez","--c8",[["Deuda / capital",r.debtCap,pc,"deuda_capital","%",-1],["Deuda neta / EBITDA",r.ndEbitda,v=>x(v),"nd_ebitda","x",-1],["Cobertura de intereses",r.cover,v=>x(v),"cobertura","x",1],["Liquidez corriente",r.current,v=>x(v,2),"liquidez","x",1],["Prueba ácida",r.quick,v=>x(v,2),"prueba_acida","x",1]]],
    ["Calidad del beneficio","--c6",[["Tipo impositivo efectivo",r.taxEff,pc,"tipo_efectivo","%",0],["Beneficio neto / operativo",r.niOp,pc,"bn_operativo","%",0],["Caja operativa / beneficio neto",r.ocfNi,v=>x(v,2),"caja_bn","x",1]]],
    ["Por acción","--c4",[["BPA diluido",r.eps,cc,"bpa","$",1],["Valor contable por acción",r.bvps,cc,"vc_accion","$",1]]]]
    .map(([g,c,rows])=>[g,c,rows.filter(([,a])=>(a||[]).some(fin))]).filter(([,,rows])=>rows.length);
}
const RVIEW=()=>lsGet("valorador.ratios.vista")==="graf"?"graf":"tabla";
function sparkSvg(a,col){ const v=a.map(x=>fin(x)?x:null), pts=v.map((y,i)=>[i,y]).filter(p=>p[1]!==null); if(pts.length<2) return "";
  const lo=Math.min(...pts.map(p=>p[1])), hi=Math.max(...pts.map(p=>p[1])), W=90, H=24, n=v.length-1||1, sx=i=>2+i/n*(W-4), sy=y=>hi===lo?H/2:H-3-(y-lo)/(hi-lo)*(H-6);
  const d=pts.map((p,k)=>`${k?"L":"M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(""), l=pts.at(-1);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${sx(l[0]).toFixed(1)}" cy="${sy(l[1]).toFixed(1)}" r="2.4" fill="${col}"/></svg>`; }
function trendTag(a,better,unit){ const v=a.filter(fin); if(v.length<2) return ""; const L=v.at(-1), P=v.at(-2), d=unit==="%"?(L-P)*100:L-P;
  if(Math.abs(d)<(unit==="%"?0.5:0.05)) return `<span class="rtr flat">= estable</span>`;
  const up=d>0, good=better===0?null:(up===(better>0));
  const txt=unit==="%"?`${up?"+":"−"}${nf(Math.abs(d),1)} pp`:`${up?"+":"−"}${nf(Math.abs(d),unit==="$"?2:1)}${unit==="x"?"x":" "+ccy()}`;
  return `<span class="rtr ${good===null?"flat":good?"good":"bad"}">${up?"▲":"▼"} ${txt}</span>`; }
function ratioCardHtml(){
  const f=cur.fin, RG=ratioGroups(), view=RVIEW(), cat=lsGet("valorador.ratios.cat")||RG[0][0], catOk=RG.some(g=>g[0]===cat)?cat:RG[0][0];
  const seg=`<div class="seg" role="tablist" aria-label="Vista de los ratios">${[["tabla","Tabla"],["graf","Gráficos"]].map(([k,l])=>`<button type="button" role="tab" data-rview="${k}" aria-selected="${view===k}">${l}</button>`).join("")}</div>`;
  const head=`<div class="invhead"><h2>Ratios</h2>${seg}</div><p class="sub">Calculados con las cifras de la SEC. Pulsa <span class="ib" style="pointer-events:none">i</span> para ver cada cálculo. La flecha compara el último dato con el anterior, en verde si mejora y en rojo si empeora. Los múltiplos de precio están en Valoración; la rentabilidad frente al WACC, en Ventaja competitiva; y el semáforo de deuda, en Riesgos.</p>`;
  if(view==="tabla"){
    const ys=f.years, L=ys.length-1;
    const body=RG.map(([g,c,rows])=>`<tr class="rgrp" style="--k:var(${c})"><td colspan="${ys.length+2}">${esc(g)}</td></tr>`+
      rows.map(([l,a,fm,id,u,b])=>`<tr><td class="rname">${esc(l)}${info(id)}</td>${ys.map((_,i)=>`<td class="${i===L?"rlast":""}">${fm(a[i])}</td>`).join("")}<td class="rtrend">${sparkSvg(a,V(c))}${trendTag(a,b,u)}</td></tr>`).join("")).join("");
    return `<section class="card" id="ratioCard">${head}<div class="scroll"><table class="rtable"><thead><tr><th></th>${ys.map((y,i)=>`<th class="${i===L?"rlast":""}">${esc(y)}</th>`).join("")}<th style="text-align:left">Tendencia</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
  }
  const chips=`<div class="rchips">${RG.map(([g,c])=>`<button type="button" class="copill" data-rcat="${esc(g)}" aria-pressed="${g===catOk}" style="--k:var(${c})"><i class="dot"></i>${esc(g)}</button>`).join("")}</div>`;
  const G=RG.find(g=>g[0]===catOk), rows=G[2];
  return `<section class="card" id="ratioCard">${head}${chips}
    <div class="rgrid">${rows.map(([l,a,fm,id,u,b],k)=>{ const v=a.filter(fin); return `<div class="rcell"><div class="rch"><span>${esc(l)}${info(id)}</span><b>${fm(v.at(-1))}</b></div>${trendTag(a,b,u)||`<span class="rtr flat">&nbsp;</span>`}<div class="cv" style="height:150px"><canvas id="ch_rt_${k}" role="img" aria-label="${esc(l)}"></canvas></div></div>`; }).join("")}</div></section>`;
}
function drawRatioCharts(){
  if(RVIEW()!=="graf"||!$("ratioCard")) return;
  const f=cur.fin, RG=ratioGroups(), cat=lsGet("valorador.ratios.cat"), G=RG.find(g=>g[0]===cat)||RG[0], col=V(G[1]);
  G[2].forEach(([l,a,fm,id,u],k)=>{ const el=$("ch_rt_"+k); if(!el) return; const old=window.Chart&&Chart.getChart(el); if(old){ old.destroy(); charts=charts.filter(x=>x!==old); }
    const data=a.map(v=>fin(v)?(u==="%"?v*100:v):null), ref=u==="x"&&/liquidez|prueba/.test(id)?1:u==="%"&&id==="bn_operativo"?100:id==="caja_bn"?1:null;
    const ds=[{label:l,data,borderColor:col,backgroundColor:alpha(col,.12),fill:true,tension:.25,pointRadius:3,pointHoverRadius:5,spanGaps:true}];
    if(ref!==null) ds.push({label:"Referencia",data:f.years.map(()=>ref),borderColor:V("--muted"),borderDash:[4,4],borderWidth:1,pointRadius:0,pointHoverRadius:0,fill:false});
    mk("ch_rt_"+k,{type:"line",data:{labels:f.years,datasets:ds},options:{plugins:{legend:{display:false},tooltip:{filter:it=>it.datasetIndex===0,callbacks:{label:c=>fm(a[c.dataIndex])}}},
      scales:{x:{...axisX,ticks:{...(axisX.ticks||{}),maxRotation:0,autoSkip:true,font:{size:10}}},y:{...axisY({suf:u==="%"?"%":u==="x"?"x":"",zero:false}),ticks:{maxTicksLimit:4,callback:v=>u==="%"?nf(v,0)+"%":u==="x"?nf(v,1)+"x":nf(v,1)}}}}}); });
}
R.financial=()=>{
  const f=cur.fin, n=f.years.length, L=n-1, sc=finScale(), r=f.ratios||{};
  const last=f.rev[L], prev=f.rev[L-1], netDebt=(f.bal.debt.at(-1)??NaN)-(f.bal.cash.at(-1)??NaN);
  /* tabla principal: cifras, % sobre ingresos o crecimiento */
  const rowsDef=[["rev","Ingresos","rev"],["gross","Beneficio bruto","gross"],["ebitda","EBITDA","profit"],["profit",f.profitLabel,"profit"],["nonop","Otros ingresos no operativos","nonop"],["gains","  de ellos, ganancias en participaciones","gains"],["ni","Beneficio neto","ni"],
    ["ocf","Caja operativa","ocf"],["capex","Capex","capex"],["fcf","Flujo de caja libre","ocf"],["sbc","Pago en acciones","sbc"],["int","Gastos por intereses","int"]];
  const cell=(k,i)=>{const v=f[k][i]; if(FINMODE==="margen") return k==="rev"?(fin(v)?"100%":"–"):pct(fin(v)&&fin(f.rev[i])&&f.rev[i]?v/f.rev[i]*100:NaN);
    if(FINMODE==="crec"){ if(f.addTTM&&i===L) return "–"; const p=f[k][i-1]; return pct(i&&fin(v)&&fin(p)&&p>0?(v/p-1)*100:NaN); }
    if(!fin(v)&&k==="ebitda"&&fin(f.profit[i])) return `<span class="note" title="Falta el dato de amortizaciones de ese ejercicio en la SEC: sin él no se puede calcular el EBITDA">n. d. ⓘ</span>`;
    return nf(v);};
  const head=`<thead><tr><th>${FINMODE==="cifras"?"M "+esc(ccy()):FINMODE==="margen"?"% de ingresos":"% interanual"}</th>${f.years.map((y,i)=>`<th>${f.pts.rev[i]&&okUrl(f.pts.rev[i].url)?`<a href="${esc(f.pts.rev[i].url)}" target="_blank" rel="noopener noreferrer" style="color:inherit">${esc(y)}</a>`:esc(y)}</th>`).join("")}</tr></thead>`;
  const RINFO={ebitda:"ebitda",fcf:"fcf"};
  const tbl=head+"<tbody>"+rowsDef.filter(([k])=>(f[k]||[]).some(fin)).map(([k,l])=>`<tr class="${k==="rev"?"em":""}"><td${l.startsWith("  ")?' style="padding-left:22px;color:var(--ink2)"':""}>${esc(l.trim())}${RINFO[k]?info(RINFO[k]):""}</td>${f.years.map((_,i)=>`<td>${cell(k,i)}</td>`).join("")}</tr>`).join("")+"</tbody>";
  const seg=`<div class="seg tbl" role="group" aria-label="Formato de la tabla" style="width:max-content;max-width:100%">${[["cifras","Cifras"],["margen","% de ingresos"],["crec","Crecimiento"]].map(([k,l])=>`<button type="button" data-fmode="${k}" aria-pressed="${FINMODE===k}">${l}</button>`).join("")}</div>`;
  const x=(v,d=1)=>fin(v)?nf(v,d)+"x":"–", pc=v=>fin(v)?pct(v*100):"–";
  const S=cur.sec, debt=S.debt.m, cash=S.cash.m;
  /* deuda */
  const mat=f.maturities, dTot=debt, nd=fin(debt)&&fin(cash)?debt-cash:NaN;
  return `
  <div class="kpis">
    ${kpi("Ingresos "+esc(f.years[L]||""),big(last),fin(prev)?upPill(last,prev).replace("vs cotización","interanual")+srcTag(f.pts.rev[L]):srcTag(f.pts.rev[L]),true)}
    ${kpi("Margen "+esc(lc(f.profitLabel))+info("margen_operativo"),pct(f.profit[L]/last*100),`<span class="note">${esc(f.years[L-1]||"")}: ${pct(f.profit[L-1]/prev*100)}</span>${srcTag(f.pts.profit[L])}`)}
    ${kpi("Flujo de caja libre"+info("fcf"),big(f.fcf[L]),`<span class="note">${esc(f.years[L-1]||"")}: ${big(f.fcf[L-1])}</span>${srcTag(f.pts.ocf[L])}`)}
    ${kpi((netDebt>0?"Deuda neta":"Caja neta")+info("deuda_neta"),big(Math.abs(netDebt)),`<span class="note">a ${esc(f.bal.labels.at(-1)||"")}</span>${srcTag(cur.sec.debt.p)}`)}
  </div>
  ${sankeyHtml()}
  <div class="g2">
    <section class="card"><h2>Ingresos y ${esc(lc(f.profitLabel))}</h2><p class="sub">${sc.u}</p><div class="cv h260"><canvas id="ch_fn_rev" role="img" aria-label="Ingresos y beneficio por año"></canvas></div></section>
    <section class="card"><h2>Evolución de los márgenes</h2><p class="sub">% sobre ingresos.</p><div class="cv h260"><canvas id="ch_fn_mg" role="img" aria-label="Márgenes por año"></canvas></div><div class="chipline">Cómo se calculan: <span>Bruto${info("margen_bruto")}</span><span>EBITDA${info("margen_ebitda")}</span><span>Operativo${info("margen_operativo")}</span><span>Neto${info("margen_neto")}</span><span>FCF${info("margen_fcf")}</span></div></section>
    <section class="card"><h2>Beneficio, caja e inversión</h2><p class="sub">${sc.u}</p><div class="cv h260"><canvas id="ch_fn_cash" role="img" aria-label="Beneficio neto, flujo de caja libre y capex"></canvas></div></section>
    <section class="card" id="invCard"><div class="invhead"><h2>Análisis de la inversión</h2><div class="seg" role="tablist" aria-label="Vista">${invViews().map(v=>`<button type="button" role="tab" data-inv="${v.id}" aria-selected="${v.id===invView()}">${v.b}</button>`).join("")}</div></div>
      <p class="sub" id="invSub">${esc(invSub(invView()))}</p><div class="cv h260"><canvas id="ch_fn_conv" role="img" aria-label="Análisis de la inversión"></canvas></div><div class="chipline" id="invFoot">${invFoot(invView())}</div></section>
  </div>
  ${eqHtml()}
  ${qualityHtml()}
  <section class="card"><h2>Tabla de datos</h2>
    <div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between"><p class="sub" style="margin:0">Fuente: SEC EDGAR. Cada año enlaza a su 10-K; las etiquetas XBRL y el origen de cada cifra están en la pestaña Fuentes.</p>${seg}</div>
    <div class="scroll"><table>${tbl}</table></div>
    <p class="note">${esc(f.note)}</p>
  </section>
  <section class="card" style="--tc:var(--c8)"><h2>Deuda y solvencia</h2>
    <p class="sub">${f.debtAssumed?"La SEC no tiene ninguna etiqueta de deuda vigente para esta compañía: deuda asumida 0.":"Deuda financiera (largo plazo + porción corriente) frente a la caja."}</p>
    <div class="kpis">
      ${kpi("Deuda total"+info("deuda_total"),big(dTot),srcTag(S.debt.p),true)}
      ${kpi((nd>0?"Deuda neta":"Caja neta")+info("deuda_neta"),big(Math.abs(nd)),`<span class="note">caja ${big(cash)}</span>`)}
      ${kpi("Deuda neta / EBITDA"+info("nd_ebitda"),x(r.ndEbitda&&r.ndEbitda[L]),`<span class="note">EBITDA ${esc(f.years[L]||"")}: ${big(f.ebitda[L])}</span>`)}
      ${kpi("Cobertura de intereses"+info("cobertura"),x(r.cover&&r.cover[L]),`<span class="note">liquidez corriente ${x(r.current&&r.current[L],2)} · deuda/capital ${pc(r.debtCap&&r.debtCap[L])}</span>`)}
    </div>
    <div class="g2" style="margin-top:12px">
      <div><h3 style="margin-top:0">Evolución al cierre de cada ejercicio</h3><p class="sub">${sc.u}. Saldos de cada 10-K${f.addTTM?" y del último informe":""}.</p><div class="cv h260"><canvas id="ch_fn_debt" role="img" aria-label="Evolución de deuda, caja y deuda neta"></canvas></div></div>
      <div><h3 style="margin-top:0">Calendario de vencimientos</h3>${mat&&mat.tramos.length?`<p class="sub">${sc.u}. Principal que vence en cada tramo, según el informe a ${esc(fecha(mat.fecha))} ${srcTag(mat.tramos[0])}</p>${matCoverage(mat,dTot)}<div class="cv h260"><canvas id="ch_fn_mat" role="img" aria-label="Vencimientos de la deuda"></canvas></div>`:`<p class="empty">${f.debtAssumed?"Sin deuda financiera.":"La compañía no publica el calendario de vencimientos en XBRL."}</p>`}</div>
    </div>
    ${bondsHtml(f,dTot,sc)}
    <div class="g2" style="margin-top:12px">
      <div><h3 style="margin-top:0">Caja y deuda en los últimos trimestres</h3><p class="sub">${sc.u}. Saldos de los últimos ~16 meses.</p><div class="cv h240"><canvas id="ch_fn_bal" role="img" aria-label="Caja frente a deuda por trimestre"></canvas></div></div>
      <div><h3 style="margin-top:0">Ingresos trimestrales</h3><p class="sub">${esc(f.qrev&&Math.max(...(f.qrev.values||[]).filter(fin))>=20000?"mil M"+ccy():"M"+ccy())}</p><div class="cv h240"><canvas id="ch_fn_q" role="img" aria-label="Ingresos por trimestre"></canvas></div></div>
    </div>
  </section>
  ${ratioCardHtml()}`;
};
const dv2=(a,b)=>fin(a)&&fin(b)&&b!==0?a/b:NaN;
/* ================= VALORACIÓN: precio, múltiplos históricos y sensibilidad ================= */
let INDICE=null;
let PRANGE=lsGet("valorador.prange")||"3", MCHART=lsGet("valorador.mchart")||"per", SENSMODE=lsGet("valorador.sens")||"wg";
function horizonMonths(){ const m=/(\d+)/.exec(String((cur.verdict&&cur.verdict.horizon)||"")); return m?Math.min(36,Math.max(3,+m[1])):12; }
function priceHist(){ const h=cur._data&&cur._data.historico_precio; return h&&h.serie&&h.serie.length>20?h:null; }
const TS=d=>Date.parse(d+"T00:00:00Z");
function priceTargets(){
  const s=cur.v, vz=valuation(cur), out=[], col={Bajista:"--c8",Base:"--c1",Alcista:"--c3"};
  if(vz.ok){ vz.sc.out.forEach(o=>out.push({n:o.n,sub:`escenario, ${nf(o.p,0)}%`,v:o.ps,c:col[o.n]||"--c7"})); out.push({n:"Valor ponderado",sub:"tu modelo",v:vz.w,c:"--accent",w:3}); }
  if(fin(s.cMean)) out.push({n:"Consenso de analistas",sub:"manual",v:s.cMean,c:"--c4"});
  return out.filter(t=>fin(t.v));
}
function priceStats(h){
  const S=h.serie, last=S.at(-1), lastT=TS(last[0]);
  const at=yrs=>{ const t=lastT-yrs*365.25*864e5; let best=null; for(const p of S){ if(TS(p[0])<=t) best=p; else break; } return best; };
  const ch=yrs=>{ const p=at(yrs); return p?{v:(last[1]/p[1]-1)*100,cagr:yrs>1?(Math.pow(last[1]/p[1],1/yrs)-1)*100:null,desde:p[0]}:null; };
  const mx=S.reduce((a,p)=>p[1]>a[1]?p:a,S[0]);
  const y1=S.filter(p=>TS(p[0])>=lastT-365.25*864e5);
  const lo52=y1.reduce((a,p)=>p[1]<a[1]?p:a,y1[0]), hi52=y1.reduce((a,p)=>p[1]>a[1]?p:a,y1[0]);
  const ma=n=>S.length>=n?S.slice(-n).reduce((a,p)=>a+p[1],0)/n:NaN;
  const rets=y1.slice(1).map((p,i)=>Math.log(p[1]/y1[i][1])), mu=rets.reduce((a,b)=>a+b,0)/rets.length;
  const vol=Math.sqrt(rets.reduce((a,r)=>a+(r-mu)**2,0)/(rets.length-1))*Math.sqrt(252)*100;
  let peak=y1[0][1], mdd=0, mddPk=y1[0], mddLo=y1[0], pk=y1[0]; y1.forEach(p=>{ if(p[1]>peak){peak=p[1];pk=p;} const d=(p[1]/peak-1)*100; if(d<mdd){mdd=d;mddPk=pk;mddLo=p;} });
  /* frente al índice (S&P 500) */
  let rel=null; const I=INDICE&&INDICE.serie;
  if(I&&I.length>20){ const IL=I.at(-1), iT=TS(IL[0]); const iat=yrs=>{const t=iT-yrs*365.25*864e5; let b=null; for(const p of I){ if(TS(p[0])<=t) b=p; else break; } return b;};
    rel=[1,3,5].map(y=>{ const a=at(y), b=iat(y); return a&&b?{y,acc:(last[1]/a[1]-1)*100,idx:(IL[1]/b[1]-1)*100}:null; }); }
  return {last,r1:ch(1),r3:ch(3),r5:ch(5),max:mx,dd:(last[1]/mx[1]-1)*100,lo52,hi52,ma50:ma(50),ma200:ma(200),vol,mdd,mddPk,mddLo,rel};
}
/* múltiplos históricos: precio diario × acciones del trimestre / beneficio o ingresos de los 12 meses previos */
function multHistory(){
  const h=priceHist(), R=(cur._data&&cur._data.resultados)||{}; if(!h) return null;
  const q=k=>((R[k]&&R[k].trimestral)||[]).slice().sort((a,b)=>a.periodo_fin.localeCompare(b.periodo_fin));
  const NI=q("beneficio_neto"), RV=q("ingresos"), SH=q("acciones_diluidas_media").map(p=>({...p}));
  for(let i=SH.length-1;i>0;i--){ const r=SH[i].valor/SH[i-1].valor; if(r>1.8){ const f=[2,3,4,5,8,10,15,20,25,30,40,50].reduce((a,b)=>Math.abs(b-r)<Math.abs(a-r)?b:a); for(let j=0;j<i;j++) SH[j].valor*=f; } }
  const ttm=(arr,i)=>{ if(i<3) return null; const w=arr.slice(i-3,i+1); const span=(TS(w[3].periodo_fin)-TS(w[0].periodo_fin))/864e5; return span>250&&span<300?w.reduce((a,p)=>a+p.valor,0):null; };
  const pts=[]; RV.forEach((p,i)=>{ const rv=ttm(RV,i); const ni=(()=>{const j=NI.findIndex(x=>x.periodo_fin===p.periodo_fin); return j>=0?ttm(NI,j):null;})();
    const sh=SH.filter(x=>x.periodo_fin<=p.periodo_fin).at(-1); if(rv&&sh) pts.push({fin:p.periodo_fin,rv,ni,sh:sh.valor}); });
  if(!pts.length) return null;
  const per=[], ps=[]; let k=0;
  h.serie.forEach((p,i)=>{ if(p[0]<pts[0].fin) return; while(k+1<pts.length&&pts[k+1].fin<=p[0]) k++; if(i%3) return;
    const q0=pts[k], mc=p[1]*q0.sh; if((TS(p[0])-TS(q0.fin))/864e5>200){ ps.push({x:TS(p[0]),y:null}); per.push({x:TS(p[0]),y:null}); return; } ps.push({x:TS(p[0]),y:mc/q0.rv}); per.push({x:TS(p[0]),y:q0.ni>0&&q0.ni/q0.rv>=0.03?mc/q0.ni:null}); });
  const st=a=>{ const v=a.map(p=>p.y).filter(fin); if(v.length<10) return null; const s=v.slice().sort((x,y)=>x-y), q=f=>s[Math.min(s.length-1,Math.floor(f*(s.length-1)))];
    return {mean:q(0.5),p10:q(0.1),p90:q(0.9),min:s[0],max:s.at(-1),sorted:s,desde:new Date(a.find(p=>fin(p.y)).x).toISOString().slice(0,10)}; };
  /* tramos sin PER: beneficio negativo o margen < 3% (o sin datos recientes) */
  const gaps=[]; let g0=null; per.forEach((p,i)=>{ if(p.y==null&&g0==null) g0=p.x; if(p.y!=null&&g0!=null){ if(p.x-g0>45*864e5) gaps.push([g0,per[i-1].x]); g0=null; } });
  if(g0!=null&&per.at(-1).x-g0>45*864e5) gaps.push([g0,per.at(-1).x]);
  const why=gaps.map(([a,b])=>{ const q=pts.filter(x=>TS(x.fin)>=a-120*864e5&&TS(x.fin)<=b); const neg=q.some(x=>x.ni!=null&&x.ni<=0), low=q.some(x=>x.ni>0&&x.ni/x.rv<0.03);
    return {a,b,motivo:neg?"beneficio de los 12 meses anteriores negativo":low?"margen neto inferior al 3%":"faltan trimestres en la SEC"}; });
  return {per,ps,stPer:st(per),stPs:st(ps),gaps:why};
}
const pctile=(st,v)=>st&&fin(v)?st.sorted.filter(x=>x<=v).length/st.sorted.length*100:NaN;

function range52Html(st){
  const P=st.last[1], lo=st.lo52[1], hi=st.hi52[1], pos=Math.max(0,Math.min(100,hi>lo?(P-lo)/(hi-lo)*100:50));
  const d=(a,b)=>(a/b-1)*100, sg=v=>(v>=0?"+":"−")+nf(Math.abs(v),1)+"%", al=pos<14?"l":pos>86?"r":"c";
  return `<div class="w52">
    <div class="w52track"><i class="w52fill" style="width:${pos.toFixed(1)}%"></i><span class="w52pin ${al}" style="left:${pos.toFixed(1)}%"><b>Hoy ${nf(P,2)}</b></span></div>
    <div class="w52ends"><div><b class="num">${nf(lo,2)}</b><span>mínimo · ${esc(fecha(st.lo52[0]))}</span></div><div class="r"><b class="num">${nf(hi,2)}</b><span>máximo · ${esc(fecha(st.hi52[0]))}</span></div></div>
    <div class="note">${sg(d(P,lo))} sobre el mínimo · ${sg(d(P,hi))} bajo el máximo</div></div>`;
}
function pxRiskHtml(st){
  const P=st.last[1], d=(a,b)=>(a/b-1)*100, sg=v=>(v>=0?"+":"−")+nf(Math.abs(v),1)+"%";
  const trend=fin(st.ma200)?(P>=st.ma200?(fin(st.ma50)&&st.ma50>=st.ma200?"alcista":"recuperándose"):(fin(st.ma50)&&st.ma50<st.ma200?"bajista":"debilitándose")):null;
  const tcol={alcista:"up",recuperándose:"mid",debilitándose:"mid",bajista:"down"}[trend]||"neutral";
  const volTxt=st.vol<25?"baja":st.vol<40?"media":"alta", rel=(st.rel||[]).filter(Boolean);
  const row=(k,v,n)=>`<div class="pxr"><span class="k">${k}</span><span class="v">${v}</span>${n?`<span class="n">${n}</span>`:""}</div>`;
  return `<div class="pxrows">
    ${row("Tendencia",trend?`<span class="pill ${tcol}">${esc(trend[0].toUpperCase()+trend.slice(1))}</span>`:"–",`Media 50 sesiones ${nf(st.ma50,2)} (${sg(d(P,st.ma50))}) · 200 sesiones ${nf(st.ma200,2)} (${sg(d(P,st.ma200))})`)}
    ${row("Volatilidad",`<b class="num">${nf(st.vol,0)}%</b>`,`Anual, ${volTxt}. El S&P 500 suele moverse un 15–20%.`)}
    ${row("Peor caída",`<b class="num" style="color:var(--critText)">${nf(st.mdd,1)}%</b>`,`Del ${esc(fecha(st.mddPk[0]))} al ${esc(fecha(st.mddLo[0]))}`)}
    ${row("Frente al S&P 500",rel.length?rel.map(r=>`<span class="pxrel"><span class="note">${r.y}a</span> <span class="pill ${r.acc>=r.idx?"up":"down"}">${r.acc>=r.idx?"+":""}${nf(r.acc-r.idx,0)} pp</span></span>`).join(""):"–",rel.length?"Diferencia de rentabilidad en puntos porcentuales":"Tras la próxima actualización")}
  </div>`;
}
let PEERX=lsGet("valorador.peerx")||"precio_ventas";
const PEERCOLS=[["capitalizacion","Capitalización","big",0],["crecimiento","Crec. ingresos","pct",1],["margen_bruto","Margen bruto","pct",1],["margen_operativo","Margen operativo","pct",1],
  ["margen_fcf","Margen FCF","pct",1],["per","PER","x",-1],["precio_ventas","Precio / ventas","x",-1],["ev_ebitda","EV / EBITDA","x",-1],["rentabilidad_fcf","Rentab. FCF","pct",1],["deuda_neta_ebitda","Deuda neta / EBITDA","x",-1]];
function peerData(){
  const P=cur._data&&cur._data.peers; if(!P) return null;
  const own={...P.propia}; const s=cur.v;
  if(fin(s.price)&&fin(own.acciones)) Object.assign(own,{precio:s.price});
  const ok=(P.competidores||[]).filter(x=>x.soportada&&fin(x.capitalizacion));
  const med=k=>{ const v=ok.map(x=>x[k]).filter(x=>fin(x)&&!(["per","ev_ebitda","precio_ventas"].includes(k)&&x<=0)).sort((a,b)=>a-b); if(!v.length) return NaN; const m=v.length>>1; return v.length%2?v[m]:(v[m-1]+v[m])/2; };
  const median={}; PEERCOLS.forEach(([k])=>median[k]=med(k));
  return {P,own,ok,bad:(P.competidores||[]).filter(x=>!x.soportada||!fin(x.capitalizacion)),median};
}
function peerLogo(x,own){ if(own) return monoHtml(cur,"sm");
  return x&&x.logo?`<span class="mono sm logo"><img src="${esc(x.logo)}" alt="" loading="lazy" onerror="this.parentNode.textContent='${esc((x.ticker||"?").slice(0,2))}'"></span>`:`<span class="mono sm plogo">${esc(((x&&x.ticker)||"?").slice(0,2))}</span>`; }
function compLogo(name){ const P=cur._data&&cur._data.peers; if(!P||!name) return ""; const n=String(name).toLowerCase();
  const hit=(P.competidores||[]).find(x=>{ const nm=String(x.nombre||"").toLowerCase().split(/[ ,.]/)[0]; return nm.length>2&&n.includes(nm)||n.split(/[ (]/).includes(String(x.ticker).toLowerCase()); });
  return hit?peerLogo(hit)+" ":""; }
function peersHtml(){
  const D=peerData(); if(!D) return EDIT?`<section class="card"><h2>Comparativa con competidores</h2>${peerEdit()}</section>`:"";
  const {P,own,ok,bad,median}=D;
  const fmt=(t,v)=>!fin(v)?"–":t==="big"?big(v/M6):t==="pct"?pct(v,1):(v<0?"neg.":nf(v,1)+"x");
  const tint=(k,dir,v)=>{ const m=median[k]; if(!fin(v)||!fin(m)||dir===0||m===0) return ""; let r=(v-m)/Math.abs(m)*dir; if(dir<0&&v<=0) return "";
    return r>0.15?`background:color-mix(in srgb,var(--good) 16%,transparent)`:r<-0.15?`background:color-mix(in srgb,var(--crit) 13%,transparent)`:""; };
  const row=(x,cls,name)=>`<tr class="${cls||""}"><td style="white-space:normal;min-width:170px">${name||`<div class="pco">${peerLogo(x,(cls||"").includes("own"))}<div><b>${esc(x.ticker)}</b> <span class="note">${esc(x.nombre||"")}</span></div></div>`}</td>${PEERCOLS.map(([k,,t,dir])=>`<td style="${(cls||"").includes("own")?tint(k,dir,x[k]):""}">${fmt(t,x[k])}</td>`).join("")}</tr>`;
  const reads=[]; const cmp=(k,hi,lo,u)=>{ const v=own[k], m=median[k]; if(!fin(v)||!fin(m)||m===0) return; const r=(v/m-1)*100;
    if(Math.abs(r)<15) return; reads.push(`${r>0?hi:lo} que la mediana: ${fmt(u,v)} frente a ${fmt(u,m)}`); };
  cmp("crecimiento","Crece más","Crece menos","pct"); cmp("margen_operativo","Margen operativo más alto","Margen operativo más bajo","pct");
  cmp("margen_fcf","Convierte más ventas en caja","Convierte menos ventas en caja","pct");
  cmp("ev_ebitda","Más cara por EV/EBITDA","Más barata por EV/EBITDA","x"); cmp("per","PER más alto","PER más bajo","x");
  const prem=fin(own.ev_ebitda)&&fin(median.ev_ebitda)?(own.ev_ebitda/median.ev_ebitda-1)*100:NaN;
  return `<section class="card"><h2>Comparativa con competidores</h2>
    <p class="sub">Últimos doce meses. Cifras de la SEC con las mismas reglas que ${esc(cur.meta.name)}; precio de Finnhub. Lista de competidores: ${esc(P.fuente_lista)}${P.fuente_lista==="manual"?"":" (puedes fijar la tuya con «Editar»)"}. Verde y rojo: ${esc(cur.meta.name)} frente a la mediana (mejor o peor en más de un 15%). Actualizado ${esc(fecha(P.actualizado))}.</p>
    ${peerEdit()}
    <div class="scroll"><table><thead><tr><th>Compañía</th>${PEERCOLS.map(([,l])=>`<th>${l}</th>`).join("")}</tr></thead><tbody>
      ${row({...own,ticker:own.ticker||cur._t,nombre:cur.meta.name},"own em")}
      ${ok.map(x=>row(x)).join("")}
      ${ok.length?row(median,"em",`<b>Mediana de competidores</b> <span class="note">${ok.length}</span>`):""}
    </tbody></table></div>
    ${bad.length?`<p class="note">Sin comparar: ${bad.map(x=>`${esc(x.ticker)} (${esc(x.motivo||"sin precio")})`).join(", ")}.</p>`:""}
    ${ok.length?`<div class="g2" style="margin-top:6px"><div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span class="eyebrow">Crecimiento frente a múltiplo</span>
      <div class="seg tbl" role="group" style="width:max-content">${[["precio_ventas","P/V"],["ev_ebitda","EV/EBITDA"],["per","PER"]].map(([k,l])=>`<button type="button" data-peerx="${k}" aria-pressed="${PEERX===k}">${l}</button>`).join("")}</div></div>
      <div class="cv h260"><canvas id="ch_vl_peers" role="img" aria-label="Crecimiento frente a múltiplo de los competidores"></canvas></div></div>
      <div><span class="eyebrow">Lectura</span><ul class="bul" style="margin-top:6px">${reads.length?reads.map(r=>`<li>${r}.</li>`).join(""):"<li>En línea con la mediana de sus competidores en crecimiento, márgenes y múltiplos.</li>"}
        ${fin(prem)?`<li>Con el EV/EBITDA de la mediana, ${esc(cur.meta.name)} valdría <b>${money(((median.ev_ebitda*own.ebitda)-(own.deuda||0)+(own.caja||0))/own.acciones)}</b> por acción (${prem>=0?"hoy cotiza con prima":"hoy cotiza con descuento"} del ${nf(Math.abs(prem),0)}%).</li>`:""}</ul>
        <p class="note">Un múltiplo más alto se justifica si crece más o tiene mejores márgenes: en el gráfico, las compañías por encima de la nube son las más caras para su crecimiento.</p></div></div>`:""}
    ${ok.length?peerRanks(own,ok)+peerCards(ok):""}
  </section>`;
}
function peerRanks(own,ok){
  const all=[own,...ok], items=[["crecimiento","crecimiento",1,"pct"],["margen_operativo","margen operativo",1,"pct"],["margen_fcf","margen de FCF",1,"pct"],["rentabilidad_fcf","rentabilidad por FCF",1,"pct"],["ev_ebitda","EV/EBITDA (más barata)",-1,"x"],["deuda_neta_ebitda","deuda neta/EBITDA (menos deuda)",-1,"x"]];
  const chips=items.map(([k,l,dir])=>{ const v=all.map(x=>x[k]).filter(x=>fin(x)&&!(k==="ev_ebitda"&&x<=0)); if(!fin(own[k])||v.length<3) return "";
    const rank=v.filter(x=>dir>0?x>own[k]:x<own[k]).length+1, n=v.length, cls=rank===1?"good":rank<=Math.ceil(n/3)?"good2":rank>n-Math.ceil(n/3)?"bad":"mid";
    return `<span class="prank ${cls}"><b>${rank}.º</b> de ${n} en ${l}</span>`; }).filter(Boolean).join("");
  return chips?`<div class="pranks"><span class="eyebrow">Posición de ${esc(cur.meta.name)}</span><div>${chips}</div></div>`:"";
}
const IND_ES={"Technology": "Tecnología", "Media": "Medios e internet", "Retail": "Comercio minorista", "Utilities": "Eléctricas y servicios públicos", "Semiconductors": "Semiconductores", "Banking": "Banca", "Pharmaceuticals": "Farmacéuticas", "Biotechnology": "Biotecnología", "Insurance": "Seguros", "Real Estate": "Inmobiliario", "Energy": "Energía", "Oil & Gas": "Petróleo y gas", "Financial Services": "Servicios financieros", "Health Care": "Salud", "Life Sciences Tools & Services": "Equipos y servicios para ciencias de la vida", "Software": "Software", "Communications": "Comunicaciones", "Telecommunication": "Telecomunicaciones", "Automobiles": "Automoción", "Aerospace & Defense": "Aeroespacial y defensa", "Machinery": "Maquinaria", "Chemicals": "Química", "Beverages": "Bebidas", "Food Products": "Alimentación", "Hotels, Restaurants & Leisure": "Hoteles, restauración y ocio", "Road & Rail": "Transporte terrestre", "Airlines": "Aerolíneas", "Logistics & Transportation": "Logística y transporte", "Textiles, Apparel & Luxury Goods": "Moda y lujo", "Commercial Services & Supplies": "Servicios a empresas", "Professional Services": "Servicios profesionales", "Electrical Equipment": "Equipos eléctricos", "Building": "Construcción", "Construction": "Construcción", "Metals & Mining": "Metales y minería", "Consumer products": "Productos de consumo", "Tobacco": "Tabaco", "Trading Companies & Distributors": "Distribución", "Diversified Consumer Services": "Servicios al consumidor", "Industrial Conglomerates": "Conglomerados industriales"};
const PAIS_ES={US:"EE. UU.",CN:"China",GB:"Reino Unido",DE:"Alemania",FR:"Francia",NL:"Países Bajos",IE:"Irlanda",JP:"Japón",CA:"Canadá",IL:"Israel",CH:"Suiza",TW:"Taiwán",KR:"Corea del Sur",IN:"India",BR:"Brasil",ES:"España",IT:"Italia",SG:"Singapur",AU:"Australia",SE:"Suecia",DK:"Dinamarca"};
function peerCards(ok){
  const x2=v=>fin(v)&&v>0?nf(v,1)+"x":"–";
  return `<details class="box" style="margin-top:10px" id="peerCards"${lsGet("valorador.peercards")==="1"?" open":""}><summary><span>Ficha de cada competidor <span class="note" style="font-weight:400">· sector, país, tamaño, crecimiento, márgenes y su último informe</span></span></summary>
   <div class="pcards">${ok.map(x=>`<div class="pcard"><div class="pch">${peerLogo(x)}<div><b>${esc(x.nombre||x.ticker)}</b> <span class="note">${esc(x.ticker)}</span><div class="note">${esc([IND_ES[x.industria]||x.industria,PAIS_ES[x.pais]||x.pais].filter(Boolean).join(" · "))}</div></div></div>
      <div class="pcg"><span>Capitalización</span><b>${big(x.capitalizacion/M6)}</b><span>Ingresos UDM</span><b>${x.ingresos>0?big(x.ingresos/M6):"–"}</b><span>Crecimiento</span><b class="${(x.crecimiento||0)>=0?"up":"dn"}">${fin(x.crecimiento)?pct(x.crecimiento,1):"–"}</b>
        <span>Margen operativo</span><b>${fin(x.margen_operativo)?pct(x.margen_operativo,1):"–"}</b><span>Margen FCF</span><b>${fin(x.margen_fcf)?pct(x.margen_fcf,1):"–"}</b><span>PER · EV/EBITDA</span><b>${x2(x.per)} · ${x2(x.ev_ebitda)}</b></div>
      <div class="note">${[x.web?`<a href="${esc(x.web)}" target="_blank" rel="noopener noreferrer">Web</a>`:"",x.url?`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.informe||"Informe")} del ${esc(fecha(x.informe_fecha))}</a>`:""].filter(Boolean).join(" · ")}</div></div>`).join("")}</div></details>`;
}
function peerEdit(){ if(!EDIT) return "";
  return `<label class="note" style="display:block;margin:4px 0 8px">Mis competidores (un ticker por línea; vacío = lista automática de Finnhub). Se aplican en la siguiente actualización nocturna.
    <textarea rows="3" data-k="list" data-p="peers" placeholder="MSFT&#10;META">${esc((cur.peers||[]).join("\n"))}</textarea></label>`; }
function drawPeers(){
  const D=peerData(); if(!D||!D.ok.length||!$("ch_vl_peers")) return; const cat=CAT();
  const pts=[{x:D.own,own:true},...D.ok.map(x=>({x}))].filter(o=>fin(o.x.crecimiento)&&fin(o.x[PEERX])&&o.x[PEERX]>0);
  mk("ch_vl_peers",{type:"scatter",data:{datasets:pts.map((o,i)=>({label:o.own?(cur._t+" (esta)"):o.x.ticker,data:[{x:o.x.crecimiento,y:o.x[PEERX]}],
      backgroundColor:o.own?V("--brand"):alpha(cat[(i)%8],.75),borderColor:o.own?V("--ink"):"transparent",borderWidth:o.own?2:0,pointRadius:o.own?9:6,pointHoverRadius:o.own?11:8}))},
    options:{plugins:{legend:{display:true,position:"bottom",labels:{boxWidth:8,usePointStyle:true}},tooltip:{callbacks:{label:c=>`${c.dataset.label}: crece ${nf(c.parsed.x,1)}%, ${nf(c.parsed.y,1)}x`}}},
      scales:{x:{...axisY({suf:"%",zero:false}),title:{display:true,text:"Crecimiento de ingresos (UDM, %)"}},y:{...axisY({suf:"x",zero:true}),title:{display:true,text:{precio_ventas:"Precio / ventas",ev_ebitda:"EV / EBITDA",per:"PER"}[PEERX]}}}}});
}
function valTopHtml(){
  if(!cur._data) return "";
  const s=cur.v, h=priceHist(), H=horizonMonths(), T=priceTargets(), st=h&&priceStats(h), m=mctx();
  const seg=(attr,cur0,opts)=>`<div class="seg tbl" role="group" style="width:max-content;max-width:100%">${opts.map(([k,l])=>`<button type="button" ${attr}="${k}" aria-pressed="${cur0===k}">${l}</button>`).join("")}</div>`;
  const chg=(lab,r)=>`<div class="chip"><span>${lab}</span><b class="num" style="color:${r&&r.v>=0?"var(--goodText)":"var(--critText)"}">${r?(r.v>=0?"+":"")+nf(r.v,1)+"%":"–"}</b>${r&&r.cagr!=null?`<span style="text-transform:none;letter-spacing:0;font-weight:400">${nf(r.cagr,1)}% anual</span>`:""}</div>`;
  const eps=MET.cagr_bpa.calc(m).res;
  const rows=T.map(t=>`<tr><td style="white-space:normal"><span class="sev" style="background:transparent;padding:0"><i style="background:var(${t.c})"></i></span> ${esc(t.n)} <span class="note">· ${esc(t.sub)}</span></td><td>${money(t.v)}</td><td><span class="pill ${t.v>=s.price?"up":"down"}">${t.v>=s.price?"+":""}${nf((t.v/s.price-1)*100,1)}%</span></td></tr>`).join("");
  const MH=multHistory(), R=id=>{try{return MET[id].calc(m).res;}catch(e){return NaN;}}, X=(v,d=1)=>fin(v)?nf(v,d)+"x":"–", P2=v=>fin(v)?pct(v):"–";
  const vz=valuation(cur), y1=vz.ok?vz.base.yrs[0]:null, mcapM=s.price*s.shares, evM=mcapM+netDebtV(s);
  const hRow=(stt,cur0)=>stt?[X(stt.mean),`${X(stt.p10)} – ${X(stt.p90)}`,fin(cur0)?`<span class="pill ${pctile(stt,cur0)>66?"down":pctile(stt,cur0)<33?"up":"mid"}">${nf(pctile(stt,cur0),0)}%</span>`:"–"]:["–","–","–"];
  const per=R("per"), psr=fin(m.mcap)&&fin(m.f.rev[m.L])?m.mcap/m.f.rev[m.L]:NaN;
  const mrows=[
    ["per",X(per),...hRow(MH&&MH.stPer,per),y1&&fin(s.eps)?X(s.price/s.eps):"–","Modelo: precio / tu BPA"],
    ["p_ventas",X(psr),...hRow(MH&&MH.stPs,psr),y1?X(mcapM/y1.rev):"–",""],
    ["ev_ebitda",X(R("ev_ebitda")),"–","–","–",y1?X(evM/y1.ebitda):"–",""],["ev_ventas",X(R("ev_ventas")),"–","–","–",y1?X(evM/y1.rev):"–",""],
    ["p_vc",X(R("p_vc")),"–","–","–","–",""],["fcf_yield",P2(R("fcf_yield")),"–","–","–",y1?P2(y1.fcf/mcapM*100):"–",""],
    ["peg",fin(R("peg"))?nf(R("peg"),2):"–","–","–","–",y1&&fin(s.eps)?nf((s.price/s.eps)/(y1.g*100),2):"–","Modelo: con el crecimiento del año 1"]];
  const stt=MCHART==="per"?(MH&&MH.stPer):(MH&&MH.stPs), curM=MCHART==="per"?per:psr;
  return `
  <section class="card" style="--tc:var(--c4)"><h2>Precio: de dónde viene y hacia dónde puede ir</h2>
    <div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between"><p class="sub" style="margin:0;max-width:80ch">Cierre diario ajustado por splits ${h?srcTag(h):""}. A la derecha, adónde llevaría el precio cada valoración a ${H} meses; la franja verde es tu zona de compra.</p>${h?seg("data-prange",PRANGE,[["1","1 año"],["3","3 años"],["5","5 años"]]):""}</div>
    ${h?`<div class="cv h340"><canvas id="ch_vl_price" role="img" aria-label="Evolución de la cotización y objetivos de precio"></canvas></div>`:`<div class="alert">Falta el histórico de cotizaciones. Crea el secret <code>TWELVEDATA_API_KEY</code> (README) y aparecerá tras la siguiente actualización. Mientras, el gráfico muestra solo la proyección desde la cotización actual.</div><div class="cv h300"><canvas id="ch_vl_price" role="img" aria-label="Objetivos de precio"></canvas></div>`}
    <div class="pxgrid">
      <div class="pxp" style="grid-area:ret"><div class="pxh">Rentabilidad de la acción</div>
        ${st?`<div class="rett">${[["1 año",st.r1],["3 años",st.r3],["5 años",st.r5]].map(([l,r])=>`<div><span>${l}</span><b class="num ${r&&r.v>=0?"up":"dn"}">${r?(r.v>=0?"+":"−")+nf(Math.abs(r.v),1)+"%":"–"}</b><small>${r&&r.cagr!=null?nf(r.cagr,1)+"% anual":"&nbsp;"}</small></div>`).join("")}
          <div><span>Desde el máximo</span><b class="num dn">${nf(st.dd,1)}%</b><small>${money(st.max[1])} · ${esc(fecha(st.max[0]))}</small></div></div>`:`<p class="empty">Aparecerá cuando llegue el histórico.</p>`}</div>
      <div class="pxp" style="grid-area:rng"><div class="pxh">Rango de 52 semanas</div>${st?range52Html(st):`<p class="empty">Aparecerá cuando llegue el histórico.</p>`}</div>
      <div class="pxp" style="grid-area:tgt"><div class="pxh">Objetivos a ${H} meses</div>
        <div class="scroll"><table class="tgt"><thead><tr><th>Referencia</th><th>Precio</th><th>Potencial</th></tr></thead><tbody>${rows}
        ${fin(cur.verdict.buyBelow)?`<tr><td><span class="sev" style="background:transparent;padding:0"><i style="background:var(--good)"></i></span> Zona de compra <span class="note">· tu veredicto</span></td><td>&lt; ${money(cur.verdict.buyBelow)}</td><td><span class="pill ${s.price<=cur.verdict.buyBelow?"up":"neutral"}">${s.price<=cur.verdict.buyBelow?"dentro":nf((cur.verdict.buyBelow/s.price-1)*100,1)+"%"}</span></td></tr>`:""}</tbody></table></div></div>
      <div class="pxp" style="grid-area:beh"><div class="pxh">Comportamiento del último año</div>${st?pxRiskHtml(st):`<p class="empty">Disponible cuando llegue el histórico.</p>`}</div>
    </div>
    ${st&&st.r5&&fin(st.r5.cagr)&&fin(eps)?`<p class="note" style="margin-top:10px">En 5 años la acción ha subido un ${nf(st.r5.cagr,1)}% anual y el BPA un ${nf(eps,1)}% anual${info("cagr_bpa")}: ${st.r5.cagr>eps+3?"el precio ha crecido más que el beneficio, así que hoy pagas un múltiplo mayor.":st.r5.cagr<eps-3?"el beneficio ha crecido más que el precio, así que hoy pagas un múltiplo menor.":"precio y beneficio han crecido a un ritmo parecido."}</p>`:""}
  </section>
  ${consensusHtml()}
  <section class="card"><h2>Múltiplos al precio actual</h2>
    <p class="sub">Real: cotización ${srcTag(cur._data.precio)} y cifras de la SEC de ${esc(m.y(m.L))}. Historia: ${MH&&MH.stPer?`desde ${esc(fecha(MH.stPer.desde))}`:"sin histórico de precios todavía"}; mediana y rango habitual (del percentil 10 al 90); en el PER se excluyen los periodos con margen neto inferior al 3%, en los que no tiene sentido; el percentil indica qué parte del tiempo cotizó más barato que hoy. Modelo: año ${y1?y1.year:""} de tus supuestos.</p>
    <div class="valmult">
      <div class="scroll"><table class="mult"><thead><tr><th>Múltiplo</th><th>Hoy</th><th>Mediana histórica</th><th>Rango habitual</th><th>Percentil hoy</th><th>Modelo ${y1?y1.year+"e":""}</th></tr></thead>
        <tbody>${mrows.map(([id,r,a,b,c,mo,t])=>`<tr><td>${esc(MET[id].n)}${info(id)}${t?`<div class="note">${esc(t)}</div>`:""}</td><td class="em">${r}</td><td>${a}</td><td>${b}</td><td>${c}</td><td>${mo}</td></tr>`).join("")}</tbody></table>
        <p class="note">Capitalización ${big(m.mcap)} con ${nf(m.sh,1)} M de acciones (SEC) · EV ${big(m.ev)}${info("ev")}.${Math.abs(m.sh-s.shares)>s.shares*0.02?` Tu modelo usa ${nf(s.shares,1)} M de acciones.`:""} Percentil verde: cotiza en la parte barata de su historia; rojo: en la cara.</p></div>
      <div><div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center"><div class="eyebrow">${MCHART==="per"?"PER":"Precio / ventas"} en el tiempo</div>${seg("data-mchart",MCHART,[["per","PER"],["ps","Precio / ventas"]])}</div>
        ${MH?`<div class="cv h260"><canvas id="ch_vl_mult" role="img" aria-label="Múltiplo histórico"></canvas></div>
        <p class="note">${stt&&fin(curM)?`Hoy ${X(curM)} frente a una mediana de ${X(stt.mean)} y un rango habitual de ${X(stt.p10)}–${X(stt.p90)}. Desde ${esc(fecha(stt.desde))}, solo el ${nf(pctile(stt,curM),0)}% del tiempo ha cotizado más barato que hoy.`:"Sin datos suficientes (beneficio negativo en parte del periodo)."} Cada punto usa el beneficio o los ingresos de los 12 meses anteriores.${MCHART==="per"&&MH.gaps&&MH.gaps.length?" <b>Huecos:</b> "+MH.gaps.map(g=>`${esc(mesCorto(new Date(g.a).toISOString().slice(0,10)))}–${esc(mesCorto(new Date(g.b).toISOString().slice(0,10)))} (${esc(g.motivo)})`).join("; ")+"; ahí el PER no tiene sentido.":""}</p>`:`<p class="empty">Aparecerá con el histórico de cotizaciones.</p>`}</div>
    </div>
  </section>`;
}

function consensusHtml(){
  const d=cur._data; if(!d) return "";
  const ca=d.consenso_automatico, m=cur._manual||{}, s=cur.v, vz=valuation(cur);
  const K=[["compra_fuerte","Compra fuerte","--c3"],["compra","Compra","--c6"],["mantener","Mantener","--c4"],["venta","Venta","--c2"],["venta_fuerte","Venta fuerte","--c8"]];
  const tot=ca?K.reduce((a,[k])=>a+(ca[k]||0),0):0, pos=ca?(ca.compra_fuerte||0)+(ca.compra||0):0;
  const score=ca&&tot?K.reduce((a,[k],i)=>a+(ca[k]||0)*(5-i),0)/tot:NaN; /* 5 = compra fuerte … 1 = venta fuerte */
  const lab=v=>v>=4.5?"Compra fuerte":v>=3.5?"Compra":v>=2.5?"Mantener":v>=1.5?"Venta":"Venta fuerte";
  const labCol=v=>(K.find(k=>k[1]===lab(v))||[,,"--ink"])[2];
  const hist=(ca&&ca.historial)||[], first=hist[0], ft=first?K.reduce((a,[k])=>a+(first[k]||0),0):0, fpos=first?(first.compra_fuerte||0)+(first.compra||0):0;
  const trend=first&&ft&&tot?(pos/tot-fpos/ft)*100:NaN;
  const up=v=>fin(v)&&s.price>0?(v/s.price-1)*100:NaN, pill=v=>fin(v)?`<span class="pill ${v>=0?"up":"down"}">${v>=0?"+":""}${nf(v,1)}%</span>`:"";
  const mine=vz.ok?vz.w:NaN, O=cur._obj||{};
  return `<section class="card" style="--tc:var(--c4)"><h2>Consenso de analistas</h2>
    <p class="sub">Lo que opina el mercado, frente a tu valoración. Recomendaciones ${ca?srcTag({fuente:"Finnhub",fecha:ca.periodo,url:ca.url}):""}; precio objetivo ${srcTag({manual:true,fecha:m.fecha,fuente:m.fuente||"Introducido a mano"})}.</p>
    ${O.viejo?`<p class="note" style="margin:0 0 8px;padding:6px 10px;border-radius:8px;background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--ink)">Los precios objetivo ${O.antes?"son anteriores a los últimos resultados":`tienen ${fin(O.dias)?O.dias+" días":"fecha desconocida"}`}: tómalos como orientativos hasta que la revisión tras resultados los actualice.</p>`:""}
    <div class="kpis">
      ${kpi("Recomendación media",fin(score)?`<span style="color:color-mix(in srgb,var(${labCol(score)}) 85%,var(--ink))">${esc(lab(score))}</span>`:"–",fin(score)?`<span class="note">${nf(score,1)} sobre 5 · ${tot} analistas</span>`:"")}
      ${kpi("Analistas que recomiendan comprar",tot?pct(pos/tot*100,0):"–",fin(trend)?`<span class="note">${trend>=0?"+":""}${nf(trend,0)} pp desde ${esc(mesCorto(first.periodo))}</span>`:"")}
      ${kpi("Precio objetivo medio",money(s.cMean),`${pill(up(s.cMean))}${fin(s.cLow)&&fin(s.cHigh)?`<span class="note">rango ${nf(s.cLow,0)}–${nf(s.cHigh,0)}</span>`:""}`)}
      ${kpi("Tu valor ponderado",money(mine),`${pill(up(mine))}${fin(mine)&&fin(s.cMean)?`<span class="note">${mine>=s.cMean?"por encima":"por debajo"} del consenso en ${nf(Math.abs(mine/s.cMean-1)*100,0)}%</span>`:""}`)}
    </div>
    ${ca?`<div class="g2" style="margin-top:16px;align-items:stretch;gap:24px">
      <div><div class="pxh">Reparto actual (${esc(mesCorto(ca.periodo||""))})</div>
        <div class="recbar" role="img" aria-label="Reparto de recomendaciones">${K.filter(([k])=>ca[k]>0).map(([k,l,c])=>`<span style="flex:${ca[k]};background:var(${c})"></span>`).join("")}</div>
        <div class="reclist">${K.map(([k,l,c])=>`<div><i style="background:var(${c})"></i><span>${l}</span><b class="num">${ca[k]||0}</b><em class="num">${tot?nf((ca[k]||0)/tot*100,0)+"%":"–"}</em><u><s style="width:${tot?(ca[k]||0)/tot*100:0}%;background:var(${c})"></s></u></div>`).join("")}</div>
        <p class="note" style="margin-top:8px">El consenso suele ser optimista: en las grandes compañías de EE. UU. es raro ver más de un 10% de recomendaciones de venta. Es más útil su <b>cambio</b> que su nivel.</p></div>
      <div><div class="pxh">Evolución mensual</div>${hist.length>1?`<div class="cv h240"><canvas id="ch_vl_rec" role="img" aria-label="Evolución de las recomendaciones"></canvas></div>`:`<p class="empty">El historial mensual aparecerá con la próxima actualización.</p>`}</div>
    </div>`:`<p class="empty">Sin recomendaciones automáticas.</p>`}
    <p class="note">Los precios objetivo no están en ninguna API gratuita: los apunta la revisión tras resultados en <code>manual/${esc(cur._t)}.json</code>${m.fecha?` (último dato: ${esc(m.fecha)})`:""}, con su fuente. Cada cambio de la media queda en su historial y en la pestaña Veredicto, el gráfico «Valor razonable frente al precio» lo compara con tu valor.</p>
  </section>`;
}
function sensHtml(s,vz){
  const useExit=s.method==="exit", base=vz.base.ps, P=s.price, up=v=>(v/P-1)*100;
  let rows,cols,rl,cl,val,isBase,expl;
  if(SENSMODE==="gm"){
    rows=[-6,-3,0,3,6]; cols=[-4,-2,0,2,4]; rl=r=>`${r>0?"+":""}${r} pp`; cl=c=>`${c>0?"+":""}${c} pp`;
    val=(r,c)=>dcf(s,{adj:{dg:r,dm:c}}).ps; isBase=(r,c)=>r===0&&c===0;
    expl=`<p><b>Filas:</b> crecimiento anual de los ingresos respecto a tu caso base (puntos porcentuales cada año). <b>Columnas:</b> margen EBITDA respecto a tu caso base. Es la pregunta operativa: «¿y si crece o gana menos de lo que creo?».</p>`;
  } else {
    rows=[-2,-1,0,1,2].map(d=>s.wacc+d); cols=useExit?[-4,-2,0,2,4].map(d=>s.exit+d):[-1,-.5,0,.5,1].map(d=>s.tg+d);
    rl=r=>pct(r,1); cl=c=>useExit?nf(c,1)+"x":pct(c,1);
    val=(r,c)=>(useExit||r>c)?dcf(s,useExit?{wacc:r,exit:c}:{wacc:r,tg:c}).ps:NaN; isBase=(r,c)=>r===s.wacc&&c===(useExit?s.exit:s.tg);
    expl=`<p><b>Filas: WACC</b>${info("wacc")}, la rentabilidad anual que exiges para compensar el riesgo; los flujos futuros se descuentan a esa tasa. <b>Columnas: ${useExit?"múltiplo de salida (EV/EBITDA al final del año 5)":`crecimiento perpetuo${info("g_terminal")}, el ritmo al que crecería la empresa para siempre a partir del año 5`}</b>.</p>`;
  }
  const grid=rows.map(r=>cols.map(c=>val(r,c))), flat=grid.flat().filter(fin), below=flat.filter(v=>v<P).length;
  const r0=rows.indexOf(SENSMODE==="gm"?0:s.wacc), c0=cols.findIndex(c=>isBase(rows[r0],c));
  const dn=SENSMODE==="gm"?(grid[r0-1]&&grid[r0-1][c0]):(grid[r0+1]&&grid[r0+1][c0]), lf=grid[r0][c0-1];
  const reading=SENSMODE==="gm"
    ?`Con tus supuestos el valor es <b>${money(base)}</b> (${up(base)>=0?"+":""}${nf(up(base),1)}% frente a la cotización). Si los ingresos crecen 3 puntos menos cada año, baja a <b>${money(dn)}</b> (${nf((dn/base-1)*100,0)}%); si el margen es 2 puntos menor, a <b>${money(lf)}</b> (${nf((lf/base-1)*100,0)}%).`
    :`Con tus supuestos el valor es <b>${money(base)}</b> (${up(base)>=0?"+":""}${nf(up(base),1)}% frente a la cotización). Si exiges 1 punto más de WACC, baja a <b>${money(dn)}</b> (${nf((dn/base-1)*100,0)}%); con ${useExit?"2 puntos menos de múltiplo":"medio punto menos de crecimiento perpetuo"}, a <b>${money(lf)}</b> (${nf((lf/base-1)*100,0)}%).`;
  const tint=u=>!fin(u)?"":u>=0?`color-mix(in srgb,var(--c1) ${Math.min(55,8+u*0.9)}%,transparent)`:`color-mix(in srgb,var(--c8) ${Math.min(55,8-u*0.9)}%,transparent)`;
  const tbl=`<thead><tr><th>${SENSMODE==="gm"?"Δ crecimiento ↓ · Δ margen →":useExit?"WACC ↓ · múltiplo →":"WACC ↓ · crec. perpetuo →"}</th>${cols.map(c=>`<th>${cl(c)}</th>`).join("")}</tr></thead><tbody>`+
    rows.map((r,i)=>`<tr><td>${rl(r)}</td>${cols.map((c,j)=>{const v=grid[i][j], u=up(v); return `<td class="${isBase(r,c)?"c":""}" style="background:${tint(u)}">${fin(v)?`<b>${nf(v,0)}</b><div class="su">${Math.abs(u)<0.5?"0":(u>0?"+":"")+nf(u,0)}%</div>`:"–"}</td>`;}).join("")}</tr>`).join("")+"</tbody>";
  return `<section class="card"><h2>Sensibilidad del DCF: ¿y si me equivoco en los supuestos?</h2>
    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center"><p class="sub" style="margin:0">Cada casilla es el valor por acción que daría tu DCF cambiando solo dos supuestos; el resto queda igual. Debajo, el potencial frente a la cotización (${money(P)}).</p>
      <div class="seg tbl" role="group" style="width:max-content;max-width:100%"><button type="button" data-sens="wg" aria-pressed="${SENSMODE==="wg"}">Descuento y valor terminal</button><button type="button" data-sens="gm" aria-pressed="${SENSMODE==="gm"}">Crecimiento y margen</button></div></div>
    <div class="sensgrid">
      <div class="scroll"><table class="sens">${tbl}</table></div>
      <div class="sensexp">${expl}
        <p><b>Cómo leerla.</b> La casilla recuadrada es tu caso base. Azul: valor por encima de la cotización (la acción estaría barata con esos supuestos); rojo: por debajo. Cuanto más intenso, mayor la diferencia.</p>
        <p class="formula" style="display:block"><b style="font-family:var(--f-body)">Lectura con tus cifras.</b> ${reading} ${below===0?"Ninguna combinación de la tabla queda por debajo de la cotización: hay margen de error.":below===flat.length?"Todas las combinaciones quedan por debajo de la cotización: el precio exige supuestos más optimistas que los de la tabla.":`${below} de ${flat.length} combinaciones quedan por debajo de la cotización.`}</p></div>
    </div></section>`;
}
function drawPriceCharts(){
  const s=cur.v, h=priceHist(), H=horizonMonths(), T=priceTargets(), cat=CAT();
  const el=$("ch_vl_price");
  if(el){
    const lastD=h?h.serie.at(-1)[0]:(cur._data&&cur._data.precio&&cur._data.precio.fecha)||new Date().toISOString().slice(0,10);
    const lastT=TS(lastD), endT=lastT+H*30.44*864e5, startT=h?lastT-(+PRANGE)*365.25*864e5:lastT-H*30.44*864e5*0.6;
    const serie=h?h.serie.filter(p=>TS(p[0])>=startT).map(p=>({x:TS(p[0]),y:p[1]})):[{x:lastT,y:s.price}];
    const ds=[{label:"Cotización",data:serie,borderColor:V("--ink"),backgroundColor:V("--ink"),borderWidth:1.8,pointRadius:0,pointHoverRadius:3,tension:0,order:1}];
    const short={"Valor ponderado":"Ponderado","Consenso de analistas":"Consenso"};
    T.forEach(t=>ds.push({label:t.n,_tag:short[t.n]||t.n,_val:t.v,data:[{x:lastT,y:s.price},{x:endT,y:t.v}],borderColor:V(t.c),backgroundColor:V(t.c),borderDash:t.w?[]:[6,4],borderWidth:t.w||1.8,pointRadius:[0,4],pointHoverRadius:5,order:2,clip:false}));
    const bb=cur.verdict.buyBelow;
    if(fin(bb)) ds.push({label:`Zona de compra (< ${nf(bb,0)})`,data:[{x:startT,y:bb},{x:endT,y:bb}],borderColor:alpha(V("--good"),.7),backgroundColor:alpha(V("--good"),.12),borderWidth:1,pointRadius:0,fill:"start",order:3});
    const ys=[...serie.map(p=>p.y),...T.map(t=>t.v),fin(bb)?bb:s.price].filter(fin), lo0=Math.min(...ys), hi0=Math.max(...ys), stp=niceStep(((hi0-lo0)||hi0*0.2)/5);
    const lo=Math.max(0,Math.floor(lo0/stp)*stp), hi=Math.ceil(hi0/stp)*stp, pad=0;
    const narrow=el.parentNode.clientWidth<560;
    const endTags={id:"endTags",afterDatasetsDraw(ch){ const ctx=ch.ctx, items=[];
      ch.data.datasets.forEach((d,i)=>{ if(!d._tag||!ch.isDatasetVisible(i)) return; const pt=ch.getDatasetMeta(i).data.at(-1); if(pt) items.push({y:pt.y,x:pt.x,c:d.borderColor,t:narrow?nf(d._val,0):`${d._tag} ${nf(d._val,0)}`,w:d.borderWidth>2}); });
      items.sort((a,b)=>a.y-b.y); for(let i=1;i<items.length;i++) if(items[i].y-items[i-1].y<14) items[i].y=items[i-1].y+14;
      const top=ch.chartArea.top-4, bot=ch.chartArea.bottom; const over=items.length?items.at(-1).y-bot:0; if(over>0) items.forEach(it=>it.y-=over); if(items.length&&items[0].y<top){ const sh=top-items[0].y; items.forEach(it=>it.y+=sh); }
      ctx.save(); ctx.textBaseline="middle"; items.forEach(it=>{ ctx.font=`${it.w?700:600} 11px ${Chart.defaults.font.family}`; ctx.fillStyle=it.c; ctx.fillText(it.t,it.x+9,it.y); }); ctx.restore(); }};
    mk("ch_vl_price",{type:"line",data:{datasets:ds},plugins:[endTags],options:{parsing:false,interaction:{mode:"nearest",intersect:false},layout:{padding:{right:narrow?34:96,top:8}},
      plugins:{legend:{display:true,position:"top",align:"start",labels:{filter:it=>!ds[it.datasetIndex]._tag}},tooltip:{callbacks:{title:it=>fecha(new Date(it[0].parsed.x).toISOString().slice(0,10)),label:c=>`${c.dataset.label}: ${nf(c.parsed.y,2)} ${ccy()}`}}},
      scales:{x:{type:"linear",min:startT,max:endT,grid:{display:false},border:{color:V("--line")},ticks:{maxTicksLimit:8,callback:v=>mesCorto(new Date(v).toISOString().slice(0,10))}},y:{...axisY({zero:false}),min:Math.max(0,lo-pad),max:hi+pad}}}});
  }
  { const ca=cur._data&&cur._data.consenso_automatico, H=(ca&&ca.historial)||[];
    if($("ch_vl_rec")&&H.length>1){ const K=[["venta_fuerte","Venta fuerte","--c8"],["venta","Venta","--c2"],["mantener","Mantener","--c4"],["compra","Compra","--c6"],["compra_fuerte","Compra fuerte","--c3"]];
      mk("ch_vl_rec",{type:"bar",data:{labels:H.map(h=>mesCorto(h.periodo)),datasets:K.map(([k,l,c])=>({label:l,data:H.map(h=>h[k]||0),backgroundColor:V(c),borderRadius:0}))},
        options:{plugins:{legend:{display:false},tooltip:{mode:"index"}},scales:{x:{...axisX,stacked:true},y:{...axisY(),stacked:true,ticks:{stepSize:10}}}}}); } }
  const MH=multHistory(); if($("ch_vl_mult")&&MH){
    const data=MCHART==="per"?MH.per:MH.ps, stt=MCHART==="per"?MH.stPer:MH.stPs; if(!stt) return;
    const xs=data.map(p=>p.x), mn=Math.min(...xs), mx=Math.max(...xs);
    const cap=Math.max(stt.p90*1.6, fin(MCHART==="per"?MET.per.calc(mctx()).res:0)?(MCHART==="per"?MET.per.calc(mctx()).res:0)*1.2:0);
    mk("ch_vl_mult",{type:"line",data:{datasets:[{label:MCHART==="per"?"PER":"Precio / ventas",data:data.map(p=>({x:p.x,y:fin(p.y)&&p.y<=cap?p.y:null})),borderColor:cat[0],backgroundColor:cat[0],borderWidth:1.6,pointRadius:0,spanGaps:false},
      {label:`Mediana ${nf(stt.mean,1)}x`,data:[{x:mn,y:stt.mean},{x:mx,y:stt.mean}],borderColor:V("--muted"),borderDash:[5,4],borderWidth:1.2,pointRadius:0},
      {label:`Rango habitual ${nf(stt.p10,0)}–${nf(stt.p90,0)}x`,data:[{x:mn,y:stt.p90},{x:mx,y:stt.p90}],borderColor:"transparent",backgroundColor:alpha(V("--c1"),.08),pointRadius:0,fill:{value:stt.p10}}]},
      options:{parsing:false,plugins:{legend:{display:true,position:"top",align:"start"},tooltip:{callbacks:{title:it=>fecha(new Date(it[0].parsed.x).toISOString().slice(0,10)),label:c=>`${c.dataset.label.split(" ")[0]}: ${nf(c.parsed.y,1)}x`},filter:it=>it.datasetIndex===0}},
        scales:{x:{type:"linear",min:mn,max:mx,grid:{display:false},border:{color:V("--line")},ticks:{maxTicksLimit:6,callback:v=>mesCorto(new Date(v).toISOString().slice(0,10))}},y:{...axisY({zero:true}),max:Math.ceil(cap/niceStep(cap/5))*niceStep(cap/5),ticks:{callback:v=>nf(v,0)+"x"}}}}});
  }
}

/* ================= MÉTRICAS: definición, cálculo con cifras reales y lectura ================= */
function mctx(){
  const c=cur, f=c.fin, L=f.years.length-1, Lp=L-1, S=c.sec, P=c._data&&c._data.precio, R=(c._data&&c._data.resultados)||{};
  const y=i=>f.years[i]||"", t=(c.v&&fin(c.v.tax)?c.v.tax:21);
  const I=(l,v,p,n,u)=>({l,v,p,n,u:u||"M"});
  const F=(k,lab,i=L,ptk)=>I(`${lab} (${y(i)})`,f[k]&&f[k][i],f.pts[ptk||k]&&f.pts[ptk||k][i]);
  const AVG=(arr,lab,ptsArr)=>{ const a=arr[L], b=arr[Lp], both=fin(a)&&fin(b);
    return I(`${lab} medio`,both?(a+b)/2:a,ptsArr&&ptsArr[L],both?`media de ${nf(a)} (${y(L)}) y ${nf(b)} (${y(Lp)})`:`saldo a ${y(L)} (no hay cierre anterior)`); };
  const sh=fin(S.shares.m)?S.shares.m:c.v.shares, price=c.v.price, mcap=price*sh;
  const debt=fin(S.debt.m)?S.debt.m:0, cash=fin(S.cash.m)?S.cash.m:0;
  const ebitda=I(`EBITDA (${y(L)})`,f.ebitda[L],f.pts.profit[L],`beneficio operativo ${nf(f.profit[L])} + amortizaciones ${nf(f.da[L])}`);
  const fcf=I(`Flujo de caja libre (${y(L)})`,f.fcf[L],f.pts.ocf[L],`caja operativa ${nf(f.ocf[L])} − capex ${nf(f.capex[L])}${(f.capexAssumed||[]).includes(L)?" (capex asumido 0: no etiquetado)":""}`);
  const mc=I("Capitalización",mcap,P,`${nf(price,2)} ${ccy()} × ${nf(sh,1)} M de acciones`);
  const ev=mcap+debt-cash, EV=I("Valor de empresa (EV)",ev,S.debt.p,`capitalización ${nf(mcap)} + deuda ${nf(debt)} − caja ${nf(cash)}`);
  const ic=f.ic||[], an=f.years.map((v,i)=>[v,i]).filter(([v])=>/^\d{4}$/.test(v));
  const cagr=(arr,k)=>{ if(an.length<k+1) return null; const [ye,ie]=an[an.length-1], [ys,is]=an[an.length-1-k], a=arr[is], b=arr[ie];
    return {k,ys,ye,a,b,v:fin(a)&&fin(b)&&a>0&&b>0?(Math.pow(b/a,1/k)-1)*100:NaN}; };
  const ttm=k=>R[k]&&R[k].ttm;
  return {c,f,L,Lp,S,P,R,y,t,I,F,AVG,sh,price,mcap,debt,cash,ebitda,fcf,mc,ev,EV,ic,cagr,ttm};
}
const ratio=(num,den,unit,mult=1)=>({terms:[num,{...den,op:"÷"}],res:fin(num.v)&&fin(den.v)&&den.v!==0?num.v/den.v*mult:NaN,unit});
const MET={
 piotroski:{n:"Piotroski F-Score",g:"Calidad contable",q:"Nueve pruebas sencillas de salud financiera (rentabilidad, solidez y eficiencia) comparando el último ejercicio con el anterior. Un punto por cada una que se cumple.",
   f:"Suma de 9 pruebas: beneficio > 0, caja operativa > 0, ROA sube, caja > beneficio, deuda/activo baja, liquidez sube, sin emisión de acciones, margen bruto sube, rotación sube",
   calc:m=>{ const Q=qualityData(); if(!Q) return {terms:[],res:NaN,unit:"n"}; const p=piotroski(Q); return {terms:p.L.map(x=>({l:x.n,v:x.ok===null?NaN:x.ok?1:0,n:x.txt.replace(/<[^>]+>/g,""),u:"n"})),res:p.score,unit:"n"}; },
   leer:"7–9: empresa sólida y mejorando. 4–6: normal. 0–3: deterioro. Funciona mejor en empresas maduras; en compañías en plena expansión (más activos, más acciones) penaliza el crecimiento.",
   dif:"Algunas fuentes usan el activo al inicio del año para el ROA o la deuda a largo plazo sin la parte a corto. Aquí: activo y deuda al cierre del ejercicio."},
 altman:{n:"Altman Z-Score",g:"Calidad contable",q:"Fórmula de 1968 que combina cinco ratios para estimar el riesgo de insolvencia en los dos años siguientes.",
   f:"1,2·(circulante/activo) + 1,4·(retenidos/activo) + 3,3·(EBIT/activo) + 0,6·(capitalización/pasivo) + 1,0·(ventas/activo)",
   calc:m=>{ const Q=qualityData(), a=Q&&altman(Q); if(!a||!a.ok) return {terms:[],res:NaN,unit:"n"}; const W={x1:1.2,x2:1.4,x3:3.3,x4:0.6,x5:1};
     return {terms:Object.entries(a.x).map(([k,v],i)=>({l:`${k.toUpperCase()} × ${nf(W[k],1)}`,v:fin(v)?v*W[k]:0,n:fin(v)?`ratio ${nf(v,3)}`:"sin dato: cuenta 0",u:"n",op:i?"+":""})),res:a.z,unit:"n"}; },
   leer:"> 2,99 zona segura; 1,81–2,99 zona gris; < 1,81 riesgo. Pensado para industriales: con mucha caja o una capitalización muy alta frente al pasivo sale muy alto; con activos pesados y deuda (eléctricas), bajo aunque el negocio sea estable.",
   dif:"Hay versiones para empresas no industriales (Z'') que no usan la capitalización. Aquí, la original con la capitalización de hoy y el balance del último 10-K."},
 beneish:{n:"Beneish M-Score",g:"Calidad contable",q:"Modelo de 8 variables que detecta patrones típicos de beneficios inflados: cobros que crecen más que las ventas, márgenes que se deterioran, devengos altos…",
   f:"−4,84 + 0,92·DSRI + 0,528·GMI + 0,404·AQI + 0,892·SGI + 0,115·DEPI − 0,172·SGAI + 4,679·TATA − 0,327·LVGI",
   calc:m=>{ const Q=qualityData(), b=Q&&beneish(Q); if(!b||!b.ok) return {terms:[],res:NaN,unit:"n"}; const W={DSRI:0.92,GMI:0.528,AQI:0.404,SGI:0.892,DEPI:0.115,SGAI:-0.172,TATA:4.679,LVGI:-0.327};
     return {terms:[{l:"Constante",v:-4.84,u:"n"},...Object.entries(b.vars).map(([k,v])=>({l:`${k} × ${nf(W[k],3)}`,v:v*W[k],n:b.used.includes(k)?"sin dato: valor neutro":`índice ${nf(v,3)}`,u:"n",op:"+"}))],res:b.M,unit:"n"}; },
   leer:"< −2,22: sin señales. Entre −2,22 y −1,78: vigilar. > −1,78: conviene revisar las cuentas. Un crecimiento de ventas muy fuerte (SGI alto) lo eleva sin que haya nada raro.",
   dif:"Existe una versión de 5 variables con umbral −2,22. Aquí, la de 8 variables (umbral −1,78)."},
 /* --- márgenes y caja --- */
 ebitda:{n:"EBITDA",g:"Márgenes y caja",q:"Beneficio de la actividad antes de amortizaciones: aproxima la caja que genera el negocio antes de invertir, pagar intereses e impuestos.",
   f:"Beneficio operativo + amortizaciones (D&A)",calc:m=>({terms:[m.F("profit","Beneficio operativo"),{...m.F("da","Amortizaciones"),op:"+"}],res:m.f.ebitda[m.L],unit:"M"}),
   leer:"Útil para comparar empresas con distinta deuda o impuestos. No es caja: ignora el capex, que en empresas intensivas en capital (centros de datos, energía) es enorme.",
   dif:"La SEC no publica EBITDA: se calcula. Las empresas dan un «EBITDA ajustado» que además suma el pago en acciones y otros extraordinarios, así que suele ser más alto."},
 fcf:{n:"Flujo de caja libre (FCF)",g:"Márgenes y caja",q:"Caja que queda después de pagar las inversiones necesarias para mantener y hacer crecer el negocio.",
   f:"Caja operativa − capex",calc:m=>({terms:[m.F("ocf","Caja operativa"),{...m.F("capex","Capex"),op:"−",n:(m.f.capexAssumed||[]).includes(m.L)?"asumido 0: la compañía ya no lo etiqueta (antes < 2% de la caja operativa)":""}],res:m.f.fcf[m.L],unit:"M"}),
   leer:"Es lo que puede destinarse a recompras, dividendos o a reducir deuda. Negativo en una fase de inversión no es malo por sí mismo, pero se financia con caja o deuda.",
   dif:"Algunas fuentes restan también los arrendamientos financieros o usan el capex neto de ventas de activos. Amazon publica tres variantes de FCF."},
 margen_bruto:{n:"Margen bruto",g:"Márgenes y caja",q:"Qué parte de cada dólar vendido queda tras el coste directo de producir o prestar el servicio.",
   f:"Beneficio bruto / ingresos",calc:m=>ratio(m.I(`Beneficio bruto (${m.y(m.L)})`,m.f.gross[m.L],m.f.pts.gross[m.L]||m.f.pts.cor[m.L],m.f.pts.gross[m.L]?"":"ingresos − coste de ventas"),m.F("rev","Ingresos"),"%",100),
   leer:"Alto (>60%) indica poder de precio o software; bajo (<30%) es típico de comercio y fabricación. Importa más su tendencia que el nivel.",
   dif:"Cada empresa decide qué incluye en el coste de ventas, así que es poco comparable entre sectores."},
 margen_ebitda:{n:"Margen EBITDA",g:"Márgenes y caja",q:"EBITDA por cada dólar de ingresos.",f:"EBITDA / ingresos",calc:m=>ratio(m.ebitda,m.F("rev","Ingresos"),"%",100),
   leer:"Compara la rentabilidad operativa antes de amortizaciones. Muy útil en empresas que han hecho grandes compras (amortización de intangibles alta).",dif:"Ver EBITDA."},
 margen_operativo:{n:"Margen operativo",g:"Márgenes y caja",q:"Beneficio de la actividad, después de todos los costes operativos y amortizaciones, por cada dólar de ingresos.",
   f:"Beneficio operativo / ingresos",calc:m=>ratio(m.F("profit","Beneficio operativo"),m.F("rev","Ingresos"),"%",100),
   leer:"La medida más limpia de la rentabilidad del negocio: no le afectan la deuda ni los impuestos. Por encima del 20% es excelente en casi cualquier sector.",dif:"Es el dato GAAP; las empresas suelen destacar un margen «no GAAP» que excluye el pago en acciones."},
 margen_neto:{n:"Margen neto",g:"Márgenes y caja",q:"Beneficio final por cada dólar de ingresos.",f:"Beneficio neto / ingresos",calc:m=>ratio(m.F("ni","Beneficio neto"),m.F("rev","Ingresos"),"%",100),
   leer:"Le afectan partidas no recurrentes: Amazon y Alphabet incluyen ganancias por revalorizar sus participaciones (Anthropic, SpaceX…). Compáralo siempre con el margen operativo.",dif:"Ninguna relevante."},
 margen_fcf:{n:"Margen de FCF",g:"Márgenes y caja",q:"Flujo de caja libre por cada dólar de ingresos.",f:"FCF / ingresos",calc:m=>ratio(m.fcf,m.F("rev","Ingresos"),"%",100),
   leer:"Muestra cuánto de lo que vende se convierte en caja disponible. Si es muy inferior al margen operativo durante años, la empresa necesita mucha inversión para crecer.",dif:"Ver FCF."},
 capex_ingresos:{n:"Capex / ingresos",g:"Márgenes y caja",q:"Intensidad de la inversión: qué parte de las ventas se reinvierte en activos.",f:"Capex / ingresos",calc:m=>ratio(m.F("capex","Capex"),m.F("rev","Ingresos"),"%",100),
   leer:"Software: <5%. Comercio y nube: 10–30%. Energía: más. Un salto brusco suele anunciar un ciclo de inversión.",dif:"Ninguna relevante."},
 capex_ocf:{n:"Capex / caja operativa",g:"Márgenes y caja",q:"Qué parte de la caja que genera el negocio se reinvierte.",f:"Capex / caja operativa",calc:m=>ratio(m.F("capex","Capex"),m.F("ocf","Caja operativa"),"%",100),
   leer:"Por encima del 100%, la empresa invierte más de lo que genera y lo financia con caja o deuda.",dif:"Ninguna relevante."},
 /* --- rentabilidad --- */
 roe:{n:"ROE",g:"Rentabilidad",q:"Rentabilidad que obtiene la empresa sobre el dinero de sus accionistas.",f:"Beneficio neto / patrimonio neto medio",
   calc:m=>ratio(m.F("ni","Beneficio neto"),m.AVG(m.f.eqA,"Patrimonio neto",m.f.bsPts.eq),"%",100),
   leer:">15% es bueno. Ojo: las recompras reducen el patrimonio e inflan el ROE (AppLovin), y la deuda también lo eleva. Mira ROIC a la vez.",
   dif:"Muchas fuentes usan el patrimonio al cierre en lugar del medio; con patrimonio creciente su ROE sale más bajo, y con recompras, más alto."},
 roa:{n:"ROA",g:"Rentabilidad",q:"Beneficio que genera cada dólar de activos.",f:"Beneficio neto / activo total medio",calc:m=>ratio(m.F("ni","Beneficio neto"),m.AVG(m.f.asA,"Activo total",m.f.bsPts.assets),"%",100),
   leer:"Útil para comparar empresas intensivas en activos. >8% es alto fuera del sector financiero.",dif:"Igual que el ROE: aquí con saldo medio."},
 roic:{n:"ROIC",g:"Rentabilidad",q:"Rentabilidad del capital que necesita el negocio (deuda + patrimonio − caja), independientemente de cómo se financie.",
   f:"Beneficio operativo × (1 − tipo impositivo) / capital invertido medio",
   calc:m=>{const op=m.f.profit[m.L]; return ratio(m.I(`Beneficio operativo después de impuestos (${m.y(m.L)})`,fin(op)?op*(1-m.t/100):NaN,m.f.pts.profit[m.L],`${nf(op)} × (1 − ${nf(m.t,0)}%), tipo impositivo de tu modelo`),
     {...m.AVG(m.ic,"Capital invertido",m.f.bsPts.debt),n:`deuda + patrimonio − caja; ${m.AVG(m.ic,"x").n}`},"%",100);},
   leer:"La métrica clave de calidad: si el ROIC supera al WACC de forma sostenida, la empresa crea valor y probablemente tiene una ventaja competitiva. >15% es excelente.",
   dif:"Hay muchas definiciones (con o sin fondo de comercio, con caja operativa…). Aquí no se resta el fondo de comercio, lo que baja el ROIC de empresas que han comprado mucho (Broadcom)."},
 roce:{n:"ROCE",g:"Rentabilidad",q:"Beneficio operativo sobre el capital empleado a largo plazo.",f:"Beneficio operativo / (activo total − pasivo corriente)",
   calc:m=>ratio(m.F("profit","Beneficio operativo"),m.I(`Capital empleado (${m.y(m.L)})`,fin(m.f.asA[m.L])&&fin(m.f.clA[m.L])?m.f.asA[m.L]-m.f.clA[m.L]:NaN,m.f.bsPts.assets[m.L],`activo ${nf(m.f.asA[m.L])} − pasivo corriente ${nf(m.f.clA[m.L])}`),"%",100),
   leer:"Similar al ROIC pero antes de impuestos y con saldo al cierre. >15% es bueno.",dif:"Usa el saldo al cierre, no el medio."},
 croic:{n:"CROIC",g:"Rentabilidad",q:"Como el ROIC, pero con caja libre en lugar de beneficio contable.",f:"FCF / capital invertido medio",
   calc:m=>ratio(m.fcf,{...m.AVG(m.ic,"Capital invertido",m.f.bsPts.debt),n:`deuda + patrimonio − caja; ${m.AVG(m.ic,"x").n}`},"%",100),
   leer:"Si es mucho menor que el ROIC, el beneficio no se está convirtiendo en caja (fuerte inversión o capital circulante).",dif:"Poco estándar; algunas fuentes no restan la caja."},
 roic_wacc:{n:"ROIC − WACC",g:"Rentabilidad",q:"Diferencial entre lo que rinde el capital y lo que cuesta.",f:"ROIC − WACC (de tu modelo)",
   calc:m=>{const r=MET.roic.calc(m).res; return {terms:[m.I("ROIC",r,null,"",'%'),{...m.I("WACC (tu modelo)",m.c.v.wacc,null,"",'%'),op:"−"}],res:r-m.c.v.wacc,unit:"pp"};},
   leer:"Positivo y estable: crea valor por cada dólar invertido. Negativo: crecer destruye valor.",dif:"El WACC es un supuesto tuyo, no un dato."},
 /* --- solvencia --- */
 deuda_total:{n:"Deuda financiera",g:"Solvencia y liquidez",q:"Bonos y préstamos que la empresa debe devolver con intereses.",f:"Deuda a largo plazo + porción corriente",
   calc:m=>({terms:[m.I("Deuda financiera",m.debt,m.S.debt.p,m.S.debt.p&&m.S.debt.p.derivado?m.S.debt.p.derivado:"")],res:m.debt,unit:"M"}),
   leer:"Por sí sola dice poco: compárala con el EBITDA, la caja y el patrimonio.",
   dif:"No incluye arrendamientos (ni operativos ni financieros). InvestingPro y otras fuentes sí los suman, por eso su deuda es mayor (en Amazon, mucho)."},
 deuda_neta:{n:"Deuda neta",g:"Solvencia y liquidez",q:"Deuda que quedaría si la empresa usara toda su caja para pagarla.",f:"Deuda financiera − caja e inversiones a corto",
   calc:m=>({terms:[m.I("Deuda financiera",m.debt,m.S.debt.p),{...m.I("Caja e inversiones a corto",m.cash,m.S.cash.p),op:"−"}],res:m.debt-m.cash,unit:"M"}),
   leer:"Negativa = caja neta (más caja que deuda).",dif:"Ver deuda financiera: sin arrendamientos."},
 nd_ebitda:{n:"Deuda neta / EBITDA",g:"Solvencia y liquidez",q:"Años de EBITDA que harían falta para pagar la deuda neta.",f:"Deuda neta / EBITDA",
   calc:m=>ratio(m.I("Deuda neta",m.debt-m.cash,m.S.debt.p,`deuda ${nf(m.debt)} − caja ${nf(m.cash)}`),m.ebitda,"x"),
   leer:"<1x holgado; 1–3x normal; >3x elevado (salvo sectores muy estables como las eléctricas reguladas). Negativo = caja neta.",
   dif:"Con arrendamientos (como InvestingPro) sale más alto: en Amazon, 0,7x frente a 0,4x."},
 cobertura:{n:"Cobertura de intereses",g:"Solvencia y liquidez",q:"Cuántas veces cubre el beneficio operativo los intereses de la deuda.",f:"Beneficio operativo / gastos por intereses",
   calc:m=>ratio(m.F("profit","Beneficio operativo"),m.F("int","Gastos por intereses"),"x"),
   leer:">8x cómodo; 3–8x vigilar; <3x riesgo: una caída del beneficio pondría en apuros el pago de intereses.",dif:"Algunas fuentes usan EBITDA en el numerador (sale más alto)."},
 liquidez:{n:"Liquidez corriente",g:"Solvencia y liquidez",q:"Capacidad de pagar las deudas a menos de un año con activos que se convierten en caja en menos de un año.",f:"Activo corriente / pasivo corriente",
   calc:m=>ratio(m.I(`Activo corriente (${m.y(m.L)})`,m.f.caA[m.L],m.f.bsPts.ca[m.L]),m.I(`Pasivo corriente (${m.y(m.L)})`,m.f.clA[m.L],m.f.bsPts.cl[m.L]),"x"),
   leer:">1,2x holgado; <1x no es grave en empresas que cobran antes de pagar (Amazon), sí en las demás.",dif:"Ninguna relevante."},
 prueba_acida:{n:"Prueba ácida",g:"Solvencia y liquidez",q:"Liquidez corriente sin contar las existencias, que tardan más en convertirse en caja.",f:"(Activo corriente − existencias) / pasivo corriente",
   calc:m=>ratio(m.I(`Activo corriente sin existencias (${m.y(m.L)})`,fin(m.f.caA[m.L])?m.f.caA[m.L]-(m.f.hasInv?(m.f.invA[m.L]||0):0):NaN,m.f.bsPts.ca[m.L],`activo corriente ${nf(m.f.caA[m.L])} − existencias ${nf(m.f.hasInv?m.f.invA[m.L]:0)}`),m.I(`Pasivo corriente (${m.y(m.L)})`,m.f.clA[m.L],m.f.bsPts.cl[m.L]),"x"),
   leer:">1x holgado; <0,8x vigilar en empresas con mucho inventario.",dif:"Algunas fuentes excluyen también otros activos corrientes."},
 deuda_capital:{n:"Deuda / capital",g:"Solvencia y liquidez",q:"Peso de la deuda en la financiación de la empresa.",f:"Deuda / (deuda + patrimonio neto)",
   calc:m=>ratio(m.I("Deuda financiera",m.f.debtA[m.L],m.f.bsPts.debt[m.L]),m.I("Deuda + patrimonio neto",fin(m.f.debtA[m.L])&&fin(m.f.eqA[m.L])?m.f.debtA[m.L]+m.f.eqA[m.L]:NaN,m.f.bsPts.eq[m.L],`deuda ${nf(m.f.debtA[m.L])} + patrimonio ${nf(m.f.eqA[m.L])}`),"%",100),
   leer:"<40% conservador; >60% apalancado. Con patrimonio negativo por recompras deja de tener sentido.",dif:"InvestingPro incluye arrendamientos y lo calcula sobre capital total."},
 coste_deuda:{n:"Coste efectivo de la deuda",g:"Solvencia y liquidez",q:"Tipo de interés medio que paga realmente la empresa.",f:"Gastos por intereses / deuda media",
   calc:m=>ratio(m.F("int","Gastos por intereses"),m.AVG(m.f.debtA,"Deuda financiera",m.f.bsPts.debt),"%",100),
   leer:"Compáralo con el cupón medio y con los tipos actuales: si la deuda que vence se refinancia más cara, sube.",dif:"Los intereses incluyen arrendamientos financieros y comisiones en algunas empresas."},
 /* --- por acción --- */
 bpa:{n:"BPA diluido",g:"Por acción",q:"Beneficio neto que corresponde a cada acción, contando las que se emitirían por opciones y convertibles.",f:"Beneficio neto / acciones diluidas medias",
   calc:m=>({terms:[m.F("ni","Beneficio neto"),{...m.I("Acciones diluidas medias",m.f.dilA[m.L],null,"","acc"),op:"÷"}],res:m.f.ratios.eps[m.L],unit:"$"}),
   leer:"Su crecimiento es lo que mueve la cotización a largo plazo.",dif:"En los ejercicios cerrados se usa el BPA publicado; en los últimos doce meses, el cociente."},
 vc_accion:{n:"Valor contable por acción",g:"Por acción",q:"Patrimonio neto contable que corresponde a cada acción.",f:"Patrimonio neto / acciones diluidas",
   calc:m=>({terms:[m.I(`Patrimonio neto (${m.y(m.L)})`,m.f.eqA[m.L],m.f.bsPts.eq[m.L]),{...m.I("Acciones diluidas medias",m.f.dilA[m.L],null,"","acc"),op:"÷"}],res:m.f.ratios.bvps[m.L],unit:"$"}),
   leer:"Relevante en bancos y empresas de activos; en tecnológicas con recompras dice poco.",dif:"Otras fuentes dividen por acciones en circulación al cierre."},
 /* --- precio --- */
 ev:{n:"Valor de empresa (EV)",g:"Al precio actual",q:"Lo que costaría comprar toda la empresa: sus acciones más su deuda, menos su caja.",f:"Capitalización + deuda − caja",
   calc:m=>({terms:[m.mc,{...m.I("Deuda financiera",m.debt,m.S.debt.p),op:"+"},{...m.I("Caja e inversiones a corto",m.cash,m.S.cash.p),op:"−"}],res:m.ev,unit:"M"}),leer:"Base de los múltiplos que no dependen de la deuda (EV/EBITDA, EV/ventas).",dif:"Sin arrendamientos ni intereses minoritarios."},
 tipo_efectivo:{n:"Tipo impositivo efectivo",g:"Calidad del beneficio",q:"Qué parte del beneficio antes de impuestos se paga realmente en impuestos.",f:"Impuesto sobre beneficios / beneficio antes de impuestos",
   calc:m=>ratio(m.I(`Impuesto sobre beneficios (${m.y(m.L)})`,m.f.taxv[m.L],m.f.pts.tax[m.L]),m.I(`Beneficio antes de impuestos (${m.y(m.L)})`,m.f.pbt[m.L],m.f.pts.pbt[m.L]),"%",100),
   leer:"El federal de EE. UU. es el 21%; con impuestos estatales ronda el 24–25%. Muy por debajo puede deberse a créditos fiscales, beneficios en el extranjero o pérdidas pasadas que se compensan, y no siempre dura.",dif:"Ninguna relevante."},
 bn_operativo:{n:"Beneficio neto / beneficio operativo",g:"Calidad del beneficio",q:"Cuánto del beneficio operativo llega al beneficio neto.",f:"Beneficio neto / beneficio operativo",
   calc:m=>ratio(m.F("ni","Beneficio neto"),m.F("profit","Beneficio operativo"),"%",100),
   leer:"Lo normal es 70–85% (se restan impuestos e intereses). Por encima del 100% el beneficio neto incluye ganancias no operativas, como revalorizar participaciones en otras empresas, que no se repiten.",dif:"Ninguna relevante."},
 caja_bn:{n:"Caja operativa / beneficio neto",g:"Calidad del beneficio",q:"Cuánta caja genera la actividad por cada dólar de beneficio neto.",f:"Caja operativa / beneficio neto",
   calc:m=>ratio(m.F("ocf","Caja operativa"),m.F("ni","Beneficio neto"),"x"),
   leer:"Por encima de 1x el beneficio se convierte en caja (las amortizaciones y el pago en acciones suman). Por debajo de 0,8x de forma continuada conviene mirar clientes, inventario o ganancias contables sin caja.",dif:"Ninguna relevante."},
 per_operativo:{n:"PER sin extraordinarios",g:"Al precio actual",q:"PER calculado con el beneficio operativo después de impuestos, sin ganancias o pérdidas no operativas.",f:"Capitalización / (beneficio operativo UDM × (1 − tipo impositivo))",
   calc:m=>{const te=eqTax(m.f), op=m.f.profit[m.L]; return ratio(m.mc,m.I(`Beneficio operativo después de impuestos (${m.y(m.L)})`,fin(op)?op*(1-te):NaN,m.f.pts.profit[m.L],`beneficio operativo ${nf(op)} × (1 − ${pct(te*100,1)})`),"x");},
   leer:"Útil cuando el beneficio neto lleva extraordinarios. Ignora intereses e ingresos financieros: en empresas con mucha caja sale algo más alto que el PER «limpio», y en las muy endeudadas, más bajo.",dif:"Otras fuentes usan el BPA «ajustado» de la compañía, que además suma el pago en acciones."},
 per:{n:"PER",g:"Al precio actual",q:"Cuántos años del beneficio actual pagas por la empresa.",f:"Capitalización / beneficio neto UDM",calc:m=>ratio(m.mc,m.F("ni","Beneficio neto"),"x"),
   leer:"Hay que leerlo junto al crecimiento: 40x es caro para quien crece al 5% y barato para quien crece al 50%. Los extraordinarios (revalorizaciones de participaciones) lo distorsionan.",
   dif:"Muchas fuentes usan el BPA ajustado o el previsto para los próximos 12 meses: salen PER más bajos."},
 ev_ebitda:{n:"EV / EBITDA",g:"Al precio actual",q:"Precio de toda la empresa en años de EBITDA.",f:"Valor de empresa / EBITDA UDM",calc:m=>ratio(m.EV,m.ebitda,"x"),
   leer:"Compara empresas con distinta deuda. 10–15x es la media del mercado; >25x descuenta mucho crecimiento.",dif:"Con EBITDA ajustado o con arrendamientos sale distinto."},
 ev_ventas:{n:"EV / ventas",g:"Al precio actual",q:"Precio de toda la empresa en años de ingresos.",f:"Valor de empresa / ingresos UDM",calc:m=>ratio(m.EV,m.F("rev","Ingresos"),"x"),
   leer:"Útil cuando el beneficio es negativo o volátil. Solo comparable entre empresas con márgenes parecidos.",dif:"Ninguna relevante."},
 p_vc:{n:"Precio / valor contable",g:"Al precio actual",q:"Cuántas veces su patrimonio contable paga el mercado.",f:"Capitalización / patrimonio neto",
   calc:m=>ratio(m.mc,m.I(`Patrimonio neto (${m.y(m.L)})`,m.f.eqA[m.L],m.f.bsPts.eq[m.L]),"x"),leer:"Clave en bancos y aseguradoras; poco útil en software.",dif:"Ninguna relevante."},
 p_ventas:{n:"Precio / ventas",g:"Al precio actual",q:"Cuántos años de ingresos pagas por las acciones de la empresa.",f:"Capitalización / ingresos UDM",calc:m=>ratio(m.mc,m.F("rev","Ingresos"),"x"),
   leer:"Útil cuando el beneficio es negativo o volátil, y para ver la historia de la valoración sin el ruido de los extraordinarios.",dif:"A diferencia de EV/ventas, no tiene en cuenta la deuda ni la caja."},
 wacc:{n:"WACC (coste medio ponderado del capital)",g:"Supuestos del DCF",q:"Rentabilidad anual que exiges a la inversión: mezcla el coste de la deuda y la rentabilidad que piden los accionistas por el riesgo.",f:"Supuesto tuyo (pestaña Valoración)",
   calc:m=>({terms:[m.I("WACC de tu modelo",m.c.v.wacc,null,"","%")],res:m.c.v.wacc,unit:"%"}),leer:"Más alto = más exigente = menor valor. Para grandes empresas de EE. UU. suele estar entre el 8% y el 11%; más para negocios cíclicos o pequeños.",dif:"Cada analista usa el suyo; pequeñas diferencias cambian mucho el valor (mira la tabla de sensibilidad)."},
 margen_modelo:{n:"Margen EBITDA de tu modelo",g:"Supuestos del DCF",q:"Qué parte de los ingresos queda como EBITDA cada año de la proyección. El modelo pasa linealmente del margen del año 1 al del año 5.",f:"Supuesto tuyo (año 1 y año 5)",
   calc:m=>({terms:[m.I(`Margen año ${m.c.v.year0+1}`,m.c.v.m1,null,"","%"),m.I(`Margen año ${m.c.v.year0+5}`,m.c.v.m5,null,"","%"),m.I("Margen EBITDA real (UDM)",MET.margen_ebitda.calc(m).res,null,"referencia: dato SEC","%")],res:m.c.v.m5,unit:"%"}),
   leer:"Compáralo con el margen real (en la ficha y en Finanzas). Suponer una mejora fuerte de márgenes es tan arriesgado como suponer mucho crecimiento.",dif:"Es un supuesto tuyo."},
 multiplo_salida:{n:"Múltiplo de salida",g:"Supuestos del DCF",q:"EV/EBITDA al que supones que se valorará la empresa al final del año 5. Sustituye al crecimiento perpetuo para calcular el valor terminal.",f:"Supuesto tuyo",
   calc:m=>({terms:[m.I("Múltiplo de salida de tu modelo",m.c.v.exit,null,"","x"),m.I("EV/EBITDA actual (real)",MET.ev_ebitda.calc(m).res,null,"referencia","x")],res:m.c.v.exit,unit:"x"}),
   leer:"Debería ser menor que el actual si la empresa crecerá menos dentro de 5 años. Un múltiplo de salida alto esconde la mayor parte del valor en el último año.",dif:"Es un supuesto tuyo."},
 g_terminal:{n:"Crecimiento perpetuo",g:"Supuestos del DCF",q:"Ritmo al que supones que crecerán los flujos de caja para siempre a partir del año 5. Determina el valor terminal, que suele ser más de la mitad del valor total.",f:"Supuesto tuyo (pestaña Valoración)",
   calc:m=>({terms:[m.I("Crecimiento perpetuo de tu modelo",m.c.v.tg,null,"","%")],res:m.c.v.tg,unit:"%"}),leer:"No debería superar el crecimiento nominal de la economía a largo plazo (2–4%). Siempre debe ser menor que el WACC.",dif:"—"},
 fcf_yield:{n:"Rentabilidad por FCF",g:"Al precio actual",q:"Caja libre que genera la empresa por cada dólar que pagas por ella.",f:"FCF UDM / capitalización",calc:m=>ratio(m.fcf,m.mc,"%",100),
   leer:"Compárala con el bono a 10 años: si es inferior, pagas por el crecimiento futuro. Negativa en plena inversión (Amazon, Alphabet).",dif:"Otras fuentes usan el EV en el denominador."},
 peg:{n:"PEG",g:"Al precio actual",q:"PER ajustado por crecimiento.",f:"PER / crecimiento anual de los ingresos (CAGR 5 años, en %)",
   calc:m=>{const p=MET.per.calc(m).res, g=m.cagr(m.f.rev,5)||m.cagr(m.f.rev,3); return {terms:[m.I("PER",p,null,"","x"),{...m.I(`Crecimiento anual de ingresos ${g?g.ys+"–"+g.ye:""}`,g&&g.v,null,"CAGR histórico","%"),op:"÷"}],res:g&&fin(g.v)&&g.v>0?p/g.v:NaN,unit:"n"};},
   leer:"<1 sugiere barato para su crecimiento; >2 caro. Muy sensible al crecimiento elegido.",dif:"Lo habitual es usar el crecimiento previsto del BPA por los analistas; aquí, el histórico de ingresos (dato oficial)."},
 /* --- crecimiento --- */
 cagr_ingresos:{n:"Crecimiento anual compuesto de ingresos (CAGR)",g:"Crecimiento",q:"Ritmo anual medio al que han crecido los ingresos en un periodo.",f:"(Ingresos final / ingresos inicial)^(1 / años) − 1",
   calc:m=>{const g=m.cagr(m.f.rev,5)||m.cagr(m.f.rev,3); return g?{terms:[m.I(`Ingresos ${g.ye}`,g.b,m.f.pts.rev[m.f.years.indexOf(g.ye)]),{...m.I(`Ingresos ${g.ys}`,g.a,m.f.pts.rev[m.f.years.indexOf(g.ys)]),op:"÷"},{...m.I("Años",g.k,null,"","n"),op:"^ 1 /"}],res:g.v,unit:"%"}:{terms:[],res:NaN,unit:"%"};},
   leer:"Suaviza años buenos y malos. Compáralo con el crecimiento de tu modelo y con el que descuenta el precio.",dif:"Usa ejercicios cerrados; una reclasificación (AppLovin 2023) puede distorsionarlo."},
 cagr_bpa:{n:"CAGR del BPA",g:"Crecimiento",q:"Ritmo anual medio de crecimiento del beneficio por acción.",f:"(BPA final / BPA inicial)^(1 / años) − 1",
   calc:m=>{const g=m.cagr(m.f.ratios.eps,5)||m.cagr(m.f.ratios.eps,3); return g?{terms:[m.I(`BPA ${g.ye}`,g.b,null,"","$"),{...m.I(`BPA ${g.ys}`,g.a,null,"","$"),op:"÷"},{...m.I("Años",g.k,null,"","n"),op:"^ 1 /"}],res:g.v,unit:"%"}:{terms:[],res:NaN,unit:"%"};},
   leer:"Si crece más que los ingresos, mejoran los márgenes o hay recompras. No se calcula si el año inicial tuvo pérdidas.",dif:"BPA diluido publicado (GAAP), ajustado por splits cuando los informes antiguos no están reexpresados."},
 cagr_fcf:{n:"CAGR del FCF",g:"Crecimiento",q:"Ritmo anual medio de crecimiento del flujo de caja libre.",f:"(FCF final / FCF inicial)^(1 / años) − 1",
   calc:m=>{const g=m.cagr(m.f.fcf,5)||m.cagr(m.f.fcf,3); return g?{terms:[m.I(`FCF ${g.ye}`,g.b),{...m.I(`FCF ${g.ys}`,g.a),op:"÷"},{...m.I("Años",g.k,null,"","n"),op:"^ 1 /"}],res:g.v,unit:"%"}:{terms:[],res:NaN,unit:"%"};},
   leer:"Muy volátil en ciclos de inversión. No se calcula si alguno de los dos años es negativo.",dif:"Ver FCF."},
 crec_modelo:{n:"Crecimiento de tu modelo",g:"Crecimiento",q:"Crecimiento anual medio de los ingresos en los 5 años de tu DCF.",f:"(Ingresos año 5 / ingresos año base)^(1/5) − 1",
   calc:m=>{const vz=valuation(m.c); const y5=vz.ok?vz.base.yrs[4].rev:NaN; return {terms:[m.I(`Ingresos ${m.c.v.year0+5}e (modelo)`,y5),{...m.I(`Ingresos ${m.c.v.year0} (año base)`,m.c.v.rev0),op:"÷"},{...m.I("Años",5,null,"","n"),op:"^ 1 /"}],res:fin(y5)?(Math.pow(y5/m.c.v.rev0,1/5)-1)*100:NaN,unit:"%"};},
   leer:"Si está muy por encima del histórico, la valoración depende de una aceleración que conviene justificar.",dif:"Es un supuesto tuyo."},
 crec_implicito:{n:"Crecimiento que descuenta el precio",g:"Crecimiento",q:"Crecimiento anual de ingresos (5 años) con el que tu DCF daría exactamente la cotización actual, manteniendo el resto de tus supuestos.",f:"Crecimiento g tal que DCF(g) = cotización",
   calc:m=>{const vz=valuation(m.c); return {terms:[m.I("Cotización",m.price,m.P,"","$"),m.I("Valor DCF con ese crecimiento",m.price,null,"se resuelve por iteración","$")],res:vz.ig,unit:"%"};},
   leer:"Si es inferior a lo que crees que crecerá la empresa, el precio es atractivo según tu modelo. Es la forma más honesta de leer un DCF.",dif:"Depende de tus márgenes, WACC y valor terminal."},
 /* --- accionista --- */
 rentab_accionista:{n:"Rentabilidad para el accionista",g:"Retribución al accionista",q:"Caja devuelta a los accionistas en el último año, por cada dólar de capitalización.",f:"(Recompras + dividendos UDM) / capitalización",
   calc:m=>{const rb=m.ttm("recompras"), dv=m.ttm("dividendos"), a=rb?rb.valor/M6:0, b=dv?dv.valor/M6:0;
     return {terms:[m.I("Recompras UDM",a,rb,rb?"":"sin recompras etiquetadas"),{...m.I("Dividendos UDM",b,dv,dv?"":"sin dividendos"),op:"+"},{...m.mc,op:"÷"}],res:(a+b)/m.mcap*100,unit:"%"};},
   leer:"Suma de dividendo y recompras. Si el pago en acciones es mayor que las recompras, las recompras solo compensan la dilución.",dif:"Algunas fuentes restan las emisiones de acciones (rentabilidad neta)."},
 sbc_ingresos:{n:"Pago en acciones / ingresos",g:"Retribución al accionista",q:"Coste de remunerar a empleados con acciones, en proporción a las ventas.",f:"Remuneración en acciones UDM / ingresos UDM",
   calc:m=>ratio(m.F("sbc","Remuneración en acciones"),m.F("rev","Ingresos"),"%",100),leer:"<3% moderado; >10% es un coste muy relevante que el «EBITDA ajustado» esconde.",dif:"Ninguna relevante."},
 dilucion:{n:"Variación de acciones",g:"Retribución al accionista",q:"Cambio en un año del número de acciones diluidas: negativo = recompras netas; positivo = dilución.",f:"Acciones diluidas último trimestre / mismo trimestre del año anterior − 1",
   calc:m=>{const Q=(m.R.acciones_diluidas_media&&m.R.acciones_diluidas_media.trimestral)||[], a=Q.at(-1), pl=a&&/^(\d)T(\d{2})$/.exec(a.periodo), b=pl&&Q.find(x=>x.periodo===`${pl[1]}T${String(+pl[2]-1).padStart(2,"0")}`);
     const r=a&&b?a.valor/b.valor:NaN, sp=r>1.8;
     return {terms:a&&b?[m.I(`Acciones diluidas ${qtxt(a.periodo)}`,a.valor/M6,a,"","acc"),{...m.I(`Acciones diluidas ${qtxt(b.periodo)}`,b.valor/M6,b,sp?"hubo un split en el último año: no comparable":"","acc"),op:"÷"}]:[],res:a&&b&&!sp?(r-1)*100:NaN,unit:"%"};},
   leer:"Una reducción constante multiplica el BPA aunque el beneficio no crezca.",dif:"Usa acciones diluidas medias del trimestre."}
};
/* ---------- calidad contable: Piotroski F, Altman Z y Beneish M (cifras anuales de la SEC) ---------- */
function qualityData(){
  const d=cur._data; if(!d||!d.resultados) return null;
  const R=d.resultados, B=d.balance||{};
  const ys=((R.ingresos&&R.ingresos.anual)||[]).map(p=>p.periodo).filter(y=>/^\d{4}$/.test(y));
  if(ys.length<2) return null;
  const t=ys.at(-1), p=ys.at(-2);
  const F=(k,y)=>{ const q=((R[k]&&R[k].anual)||[]).find(x=>x.periodo===y); return q&&fin(q.valor)?q.valor/M6:NaN; };
  const I=(k,y)=>{ const q=((B[k]&&B[k].anual)||[]).find(x=>x.periodo===y); return q&&fin(q.valor)?q.valor/M6:NaN; };
  const sga=y=>{ const a=F("gastos_generales",y); if(fin(a)) return a; const s=F("ventas_marketing",y), g=F("gastos_admin",y); return fin(s)||fin(g)?(fin(s)?s:0)+(fin(g)?g:0):NaN; };
  const dep=y=>{ const a=F("depreciacion",y); return fin(a)?a:F("amortizacion",y); };
  const gross=y=>{ const g=F("beneficio_bruto",y); if(fin(g)) return g; const r=F("ingresos",y), c=F("coste_ventas",y); return fin(r)&&fin(c)?r-c:NaN; };
  const liab=y=>{ const l=I("pasivo_total",y); if(fin(l)) return l; const a=I("activo_total",y), e=I("patrimonio_neto",y); return fin(a)&&fin(e)?a-e:NaN; };
  const sh=y=>{ const v=F("acciones_diluidas_media",y); return fin(v)?v*M6/M6:NaN; };
  const at=y=>({rev:F("ingresos",y),ni:F("beneficio_neto",y),cfo:F("caja_operativa",y),op:F("beneficio_operativo",y),ta:I("activo_total",y),ca:I("activo_corriente",y),cl:I("pasivo_corriente",y),
    debt:I("deuda",y),re:I("beneficios_retenidos",y),tl:liab(y),ar:I("cuentas_cobrar",y),ppe:I("inmovilizado",y),gp:gross(y),sga:sga(y),dep:dep(y),sh:F("acciones_diluidas_media",y)});
  return {t,p,T:at(t),P:at(p),src:(R.ingresos.anual.find(x=>x.periodo===t)||{})};
}
function piotroski(Q){
  const {T,P}=Q, dv=(a,b)=>fin(a)&&fin(b)&&b!==0?a/b:NaN;
  const roaT=dv(T.ni,T.ta), roaP=dv(P.ni,P.ta), levT=dv(T.debt,T.ta), levP=dv(P.debt,P.ta), crT=dv(T.ca,T.cl), crP=dv(P.ca,P.cl);
  const gmT=dv(T.gp,T.rev), gmP=dv(P.gp,P.rev), atT=dv(T.rev,T.ta), atP=dv(P.rev,P.ta);
  const c=(g,n,ok,txt)=>({g,n,ok:ok===null?null:!!ok,txt});
  const nn=(...a)=>a.every(fin);
  const L=[
    c("Rentabilidad","Beneficio neto positivo",nn(T.ni)?T.ni>0:null,`ROA ${pct(roaT*100,1)}`),
    c("Rentabilidad","Caja operativa positiva",nn(T.cfo)?T.cfo>0:null,big(T.cfo)),
    c("Rentabilidad","El ROA mejora",nn(roaT,roaP)?roaT>roaP:null,`${pct(roaP*100,1)} → ${pct(roaT*100,1)}`),
    c("Rentabilidad","La caja operativa supera al beneficio",nn(T.cfo,T.ni)?T.cfo>T.ni:null,`${big(T.cfo)} frente a ${big(T.ni)}`),
    c("Solidez","Menos deuda sobre activos",nn(levT,levP)?levT<=levP:null,`${pct(levP*100,1)} → ${pct(levT*100,1)}`),
    c("Solidez","Mejora la liquidez (activo / pasivo corriente)",nn(crT,crP)?crT>crP:null,`${nf(crP,2)} → ${nf(crT,2)}`),
    c("Solidez","No emite acciones nuevas",nn(T.sh,P.sh)?T.sh<=P.sh*1.005:null,`${nf(P.sh,0)} M → ${nf(T.sh,0)} M acciones`),
    c("Eficiencia","Mejora el margen bruto",nn(gmT,gmP)?gmT>gmP:null,`${pct(gmP*100,1)} → ${pct(gmT*100,1)}`),
    c("Eficiencia","Mejora la rotación del activo (ventas / activo)",nn(atT,atP)?atT>atP:null,`${nf(atP,2)}x → ${nf(atT,2)}x`)];
  const av=L.filter(x=>x.ok!==null), sc=av.filter(x=>x.ok).length;
  return {L,score:sc,n:av.length,zone:av.length<7?"nd":sc>=7?"up":sc>=4?"mid":"down"};
}
function altman(Q){
  const {T}=Q; if(!fin(T.ta)||T.ta<=0) return null;
  const m=(()=>{ try{ return mctx(); }catch(e){ return null; } })(), mcap=m&&fin(m.mcap)?m.mcap:NaN;
  const x={x1:fin(T.ca)&&fin(T.cl)?(T.ca-T.cl)/T.ta:NaN, x2:fin(T.re)?T.re/T.ta:NaN, x3:fin(T.op)?T.op/T.ta:NaN, x4:fin(mcap)&&fin(T.tl)&&T.tl>0?mcap/T.tl:NaN, x5:fin(T.rev)?T.rev/T.ta:NaN};
  const miss=Object.entries(x).filter(([,v])=>!fin(v)).map(([k])=>k);
  if(miss.length>1) return {ok:false,miss};
  const v=k=>fin(x[k])?x[k]:0;
  const z=1.2*v("x1")+1.4*v("x2")+3.3*v("x3")+0.6*v("x4")+1.0*v("x5");
  return {ok:true,z,x,miss,zone:z>2.99?"up":z>=1.81?"mid":"down"};
}
function beneish(Q){
  const {T,P}=Q, dv=(a,b)=>fin(a)&&fin(b)&&b!==0?a/b:NaN, used=[];
  const r=(k,v)=>{ if(fin(v)) return v; used.push(k); return k==="TATA"?0:1; };
  const vars={
    DSRI:r("DSRI",dv(dv(T.ar,T.rev),dv(P.ar,P.rev))),
    GMI:r("GMI",dv(dv(P.gp,P.rev),dv(T.gp,T.rev))),
    AQI:r("AQI",dv(1-dv(T.ca+T.ppe,T.ta),1-dv(P.ca+P.ppe,P.ta))),
    SGI:r("SGI",dv(T.rev,P.rev)),
    DEPI:r("DEPI",dv(dv(P.dep,P.dep+P.ppe),dv(T.dep,T.dep+T.ppe))),
    SGAI:r("SGAI",dv(dv(T.sga,T.rev),dv(P.sga,P.rev))),
    LVGI:r("LVGI",dv(dv(T.cl+(fin(T.debt)?T.debt:0),T.ta),dv(P.cl+(fin(P.debt)?P.debt:0),P.ta))),
    TATA:r("TATA",dv(T.ni-T.cfo,T.ta))};
  if(used.length>2) return {ok:false,used};
  const v=vars, M=-4.84+0.92*v.DSRI+0.528*v.GMI+0.404*v.AQI+0.892*v.SGI+0.115*v.DEPI-0.172*v.SGAI+4.679*v.TATA-0.327*v.LVGI;
  return {ok:true,M,vars,used,zone:M>-1.78?"down":M>-2.22?"mid":"up"};
}
const QZ={up:"good",mid:"warn",down:"crit",nd:"muted"};
function qualityHtml(){
  const Q=qualityData(); if(!Q) return "";
  const pi=piotroski(Q), az=altman(Q), bm=beneish(Q);
  const pill=(z,t)=>`<span class="pill ${z==="up"?"up":z==="down"?"down":"mid"}">${t}</span>`;
  const head=(t,inf,val,z,zt)=>`<div class="qhead"><h3>${t}${info(inf)}</h3><div class="qval"><b>${val}</b>${z?pill(z,zt):""}</div></div>`;
  const piRows=["Rentabilidad","Solidez","Eficiencia"].map(g=>`<div class="eyebrow" style="margin-top:6px">${g}</div>`+pi.L.filter(x=>x.g===g).map(x=>`<div class="qrow q2"><span class="qok ${x.ok===null?"nd":x.ok?"ok":"ko"}">${x.ok===null?"–":x.ok?"✓":"✗"}</span><span>${esc(x.n)}</span><span class="note">${x.txt}</span></div>`).join("")).join("");
  const VN={x1:"Capital circulante / activo",x2:"Beneficios retenidos / activo",x3:"Beneficio operativo / activo",x4:"Capitalización / pasivo total",x5:"Ventas / activo"};
  const BN={DSRI:"Cobros pendientes / ventas",GMI:"Deterioro del margen bruto",AQI:"Calidad del activo",SGI:"Crecimiento de las ventas",DEPI:"Ritmo de amortización",SGAI:"Gastos generales / ventas",LVGI:"Apalancamiento",TATA:"Devengos (beneficio − caja) / activo"};
  const yrs=`${Q.p} → ${Q.t}`;
  return `<section class="card" style="--tc:var(--c6)"><h2>Calidad contable y solidez</h2><p class="sub">Tres puntuaciones clásicas calculadas con las cifras anuales de la SEC (ejercicio ${esc(Q.t)} frente a ${esc(Q.p)}). No sustituyen al análisis, pero detectan señales que conviene mirar.</p>
   <div class="g3 qgrid">
    <div class="qcard">${head("Piotroski F-Score","piotroski",`${pi.score} / ${pi.n}`,pi.zone==="nd"?"":pi.zone,pi.zone==="up"?"Sólida":pi.zone==="mid"?"Normal":"Débil")}
      <p class="note">Nueve pruebas de salud financiera: un punto por cada una que se cumple. 7–9 es sólido; 0–3, débil.</p>${piRows}</div>
    <div class="qcard">${az&&az.ok?head("Altman Z","altman",nf(az.z,2),az.zone,az.zone==="up"?"Zona segura":az.zone==="mid"?"Zona gris":"Riesgo de insolvencia"):head("Altman Z","altman","–")}
      <p class="note">Probabilidad de apuros financieros en dos años. Por encima de 2,99, zona segura; por debajo de 1,81, riesgo. Pensado para industriales: en tecnológicas con mucha caja sale muy alto y en eléctricas, bajo por el peso del activo.</p>
      ${az&&az.ok?Object.entries(az.x).map(([k,v])=>`<div class="qrow"><span class="qok nd">${k.toUpperCase()}</span><span>${VN[k]}</span><span class="note">${fin(v)?nf(v,2):"sin dato (cuenta 0)"}</span></div>`).join(""):`<p class="empty">Faltan partidas del balance para calcularlo.</p>`}</div>
    <div class="qcard">${bm&&bm.ok?head("Beneish M","beneish",nf(bm.M,2),bm.zone,bm.zone==="up"?"Sin señales":bm.zone==="mid"?"Vigilar":"Señales de manipulación"):head("Beneish M","beneish","–")}
      <p class="note">Busca patrones típicos de beneficios «maquillados». Por debajo de −2,22, sin señales; por encima de −1,78, conviene revisar las cuentas. Un crecimiento muy fuerte también lo sube.</p>
      ${bm&&bm.ok?Object.entries(bm.vars).map(([k,v])=>`<div class="qrow"><span class="qok nd">${k}</span><span>${BN[k]}</span><span class="note">${bm.used.includes(k)?"sin dato (neutro)":nf(v,2)}</span></div>`).join(""):`<p class="empty">Faltan partidas para calcularlo (${(bm&&bm.used||[]).join(", ")}).</p>`}</div>
   </div>
   <p class="note" style="margin:0">Ejercicios ${esc(yrs)}. Fuentes: 10-K en SEC EDGAR (cuenta de resultados, balance y flujos). ${az&&az.ok&&az.miss.length||bm&&bm.ok&&bm.used.length?"Las partidas sin dato cuentan como neutras y se indica en cada tabla.":""}</p></section>`;
}
/* ---------- resumen automático del último trimestre (cifras de la SEC + sorpresa de Finnhub) ---------- */
function qtrData(){
  const d=cur._data; if(!d||!d.resultados) return null; const R=d.resultados;
  const Q=k=>(R[k]&&R[k].trimestral)||[], rev=Q("ingresos"); if(rev.length<2) return null;
  const last=rev.at(-1), lab=last.periodo, m=/^(\d)T(\d{2})$/.exec(lab);
  const ya=m?`${m[1]}T${String(+m[2]-1).padStart(2,"0")}`:"", pq=rev.at(-2).periodo;
  const pqm=/^(\d)T(\d{2})$/.exec(pq), pqya=pqm?`${pqm[1]}T${String(+pqm[2]-1).padStart(2,"0")}`:"";
  const v=(k,l)=>{ const p=Q(k).find(x=>x.periodo===l); return p&&fin(p.valor)?p.valor:NaN; }, pt=(k,l)=>Q(k).find(x=>x.periodo===l)||null;
  const gp=l=>{ const g=v("beneficio_bruto",l); if(fin(g)) return g; const r=v("ingresos",l), c=v("coste_ventas",l); return fin(r)&&fin(c)?r-c:NaN; };
  const fcf=l=>{ const o=v("caja_operativa",l), c=v("capex",l); return fin(o)?o-(fin(c)?c:0):NaN; };
  const at=l=>({rev:v("ingresos",l),op:v("beneficio_operativo",l),ni:v("beneficio_neto",l),eps:v("bpa_diluido",l),gp:gp(l),fcf:fcf(l),sh:v("acciones_diluidas_media",l),rd:v("investigacion_desarrollo",l),sbc:v("remuneracion_acciones",l)});
  const sp=((d.resultados_previstos||{}).sorpresas||[]).find(x=>x.periodo&&Math.abs(new Date(x.periodo)-new Date(last.periodo_fin))<20*864e5)||null;
  const pq0=rev.at(-2), ya0=rev.find(x=>x.periodo===ya)||null;
  return {lab,ya,pq,pqya,qd:qtxt(lab),yad:qtxt(ya),pqd:qtxt(pq),mes:qmeses(last),yames:qmeses(ya0),pqmes:qmeses(pq0),fy:fyDesfase(d),T:at(lab),Y:at(ya),P:at(pq),PY:at(pqya),src:last,k8:d.ultimo_8k_resultados,ui:d.ultimo_informe,sp,next:(d.resultados_previstos||{}).proximos,
    pt:{rev:pt("ingresos",lab),op:pt("beneficio_operativo",lab),ni:pt("beneficio_neto",lab),fcf:pt("caja_operativa",lab)}};
}
/* ---------- próximos resultados: fecha, consenso, guía y historial de sorpresas ---------- */
function nextHtml(){
  const PR=proxRes(cur);
  if(PR&&PR.fuente==="analisis"){
    const t0=Date.parse(new Date().toISOString().slice(0,10)+"T00:00:00Z"), dd=Math.round((Date.parse(PR.fecha+"T00:00:00Z")-t0)/864e5);
    const dw=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"][new Date(PR.fecha+"T12:00:00Z").getUTCDay()];
    return `<section class="card" style="--tc:var(--c4)"><div class="invhead"><h2>Próximos resultados</h2><span class="soon${dd<=7?" hot":""}" style="font-size:13px">${dd===0?"hoy":dd===1?"mañana":`en ${dd} días`}</span></div>
   <p class="sub"><b style="color:var(--ink)">${dw} ${esc(fecha(PR.fecha))}</b>${PR.hora?` · ${esc(PR.hora)}`:""}. Fecha de tu análisis («${esc(cur.meta.nextEarnings)}»). Finnhub da ${esc(fecha(PR.finnhub||""))||"otra fecha"}, así que sus previsiones de analistas, que son de otro trimestre, no se muestran.</p></section>`;
  }
  const d=cur._data, RP=d&&d.resultados_previstos, E=RP&&RP.proximos; if(!E||!E.fecha) return "";
  const today=Date.parse(new Date().toISOString().slice(0,10)+"T00:00:00Z"), days=Math.round((Date.parse(E.fecha+"T00:00:00Z")-today)/864e5);
  if(days<0) return "";
  const dow=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"][new Date(E.fecha+"T12:00:00Z").getUTCDay()];
  const R=d.resultados||{}, Q=k=>(R[k]&&R[k].trimestral)||[];
  const lab=fin(E.trimestre)&&fin(E.anio)?`${E.trimestre}T${String(E.anio).slice(2)}`:"", ya=fin(E.trimestre)&&fin(E.anio)?`${E.trimestre}T${String(E.anio-1).slice(2)}`:"";
  const last=Q("ingresos").at(-1), revYA=(Q("ingresos").find(p=>p.periodo===ya)||{}).valor, revLQ=last&&last.valor, epsYA=(Q("bpa_diluido").find(p=>p.periodo===ya)||{}).valor;
  const g=(a,b)=>fin(a)&&fin(b)&&b>0?(a/b-1)*100:NaN, gR=g(E.ingresos_estimados,revYA), gQ=g(E.ingresos_estimados,revLQ), gE=g(E.bpa_estimado,epsYA);
  const chg=(x,t)=>fin(x)?`<span class="${x>=0?"up":"dn"}">${x>=0?"+":"−"}${nf(Math.abs(x),1)}%</span> <span class="note">${t}</span>`:"";
  const it=(l,v,c)=>`<div class="kpi"><span class="eyebrow">${l}</span><b>${v}</b>${c?`<span class="chg">${c}</span>`:""}</div>`;
  /* guía de la compañía: tu resumen (Directiva) o la nota de resultados */
  const call=(cur.mgmt&&cur.mgmt.call)||{}, N=d.ultimo_8k_resultados&&d.ultimo_8k_resultados.nota_resultados;
  const guia=(call.guia||[]).length?{t:call.guia.slice(0,3),src:`tu resumen de la presentación del ${call.q||call.date||""}`,en:false}:N&&N.guia?{t:N.guia.texto.slice(0,4),src:"nota de resultados (texto original)",en:true}:null;
  /* historial de sorpresas */
  const S=(RP.sorpresas||[]).filter(x=>fin(x.bpa_real)&&fin(x.bpa_estimado)).slice(-4);
  const beats=S.filter(x=>x.bpa_real>=x.bpa_estimado).length;
  const watch=((cur.verdict&&cur.verdict.watch)||[]).slice(0,4);
  return `<section class="card" style="--tc:var(--c4)"><div class="invhead"><h2>Próximos resultados${lab?` · ${esc(qtxt(lab))}`:""}</h2><span class="soon${days<=7?" hot":""}" style="font-size:13px">${days===0?"hoy":days===1?"mañana":`en ${days} días`}</span></div>
   <p class="sub" style="margin-bottom:2px"><b style="color:var(--ink)">${dow} ${esc(fecha(E.fecha))}</b>${E.hora?` · ${esc(E.hora)}`:""}. Consenso de analistas (Finnhub).</p>
   <div class="official" style="grid-template-columns:repeat(${S.length?3:2},minmax(0,1fr))">
    ${it("Ingresos esperados",fin(E.ingresos_estimados)?big(E.ingresos_estimados/M6):"–",[chg(gR,`vs ${qtxt(ya)}`),chg(gQ,`vs ${last?qtxt(last.periodo):"trim. anterior"}`)].filter(Boolean).join(" · "))}
    ${it("BPA esperado",fin(E.bpa_estimado)?`${nf(E.bpa_estimado,2)} $`:"–",chg(gE,`vs ${qtxt(ya)}${fin(epsYA)?` (${nf(epsYA,2)} $)`:""}`))}
    ${S.length?it("Historial de sorpresas",`${beats} de ${S.length}`,`<span class="note">trimestres en que superó el BPA esperado</span><span class="surp">${S.map(x=>{const v=(x.bpa_real/x.bpa_estimado-1)*100; return `<i class="${v>=0?"up":"dn"}" title="${esc(fecha(x.periodo))}: real ${nf(x.bpa_real,2)} $ / esperado ${nf(x.bpa_estimado,2)} $">${v>=0?"+":"−"}${nf(Math.abs(v),0)}%</i>`;}).join("")}</span>`):""}
   </div>
   <details class="box"><summary><span>Guía de la compañía y qué vigilar</span></summary><div class="g2" style="gap:12px;padding:0 14px 12px">
    <div><div class="eyebrow">Guía de la compañía</div>${guia?`<ul class="thl plain"${guia.en?' lang="en"':""}>${guia.t.map(x=>`<li>${esc(x)}</li>`).join("")}</ul><p class="note" style="margin:2px 0 0">Fuente: ${esc(guia.src)}.</p>`:`<p class="note">Sin guía registrada.</p>`}</div>
    <div><div class="eyebrow">Qué vigilar</div>${watch.length?`<ul class="thl plain">${watch.map(x=>`<li>${esc(x)}</li>`).join("")}</ul><p class="note" style="margin:2px 0 0">De tu veredicto.</p>`:`<p class="note">Añade puntos en Veredicto → «Qué vigilar».</p>`}</div>
   </div></details></section>`;
}
function qtrCompanyHtml(q,k8){
  const call=(cur.mgmt&&cur.mgmt.call)||{}, end=q.src.periodo_fin;
  const match=call.periodEnd&&Math.abs(new Date(call.periodEnd)-new Date(end))<25*864e5;
  const N=k8&&k8.nota_resultados, ul=(a,cls)=>`<ul class="thl ${cls||""}">${a.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`;
  const auto=N?`${N.guia?`<div><div class="eyebrow">${esc(N.guia.titulo)}</div>${ul(N.guia.texto.slice(0,6),"plain")}</div>`:""}
      ${N.destacados?`<div><div class="eyebrow">${esc(N.destacados.titulo)}</div>${ul(N.destacados.texto.slice(0,6),"plain")}</div>`:""}
      ${N.cita?`<div class="pquote">«${esc(N.cita.cita)}»${N.cita.quien?`<span class="note"> — ${esc(N.cita.quien)}</span>`:""}</div>`:""}`:"";
  const autoBox=N?`<details class="box"${match?"":" open"}><summary><span>Texto original de la nota <span class="note" style="font-weight:400">· inglés · lectura automática del Exhibit 99.1</span></span></summary><div class="pr-auto" lang="en">${auto}</div></details>`:"";
  if(match){ const cols=[["guia","Guía",""],["dir","Hacia dónde va","up"],["ret","Retos","dn"],["cap","Capital",""]].filter(([k])=>(call[k]||[]).length);
    return `<details class="box"><summary><span>Lo que cuenta la compañía <span class="note" style="font-weight:400">· guía, hacia dónde va, retos y capital (${esc(call.date||"")})</span></span></summary><div class="pr" style="border-top:0;padding:0 14px 12px">
      <div class="prcols">${cols.map(([k,t,c])=>`<div><div class="eyebrow">${t}</div>${ul(call[k].slice(0,4),c)}</div>`).join("")}</div>${autoBox}<a href="#management" class="note">Ver en Directiva →</a></div></details>`; }
  if(N) return `<div class="pr"><div class="prhead"><h3 style="font-size:14px">Lo que cuenta la compañía</h3><span class="note">Tu análisis aún no recoge esta presentación${call.q?` (el resumen de Directiva es del ${esc(call.q)})`:""}: de momento, el texto original de la nota.</span></div>${autoBox}</div>`;
  return "";
}
function qtrHtml(){
  const q=qtrData(); if(!q) return "";
  const {T,Y,P,PY}=q, g=(a,b)=>fin(a)&&fin(b)&&b>0?(a/b-1)*100:NaN, mg=(a,b)=>fin(a)&&fin(b)&&b>0?a/b*100:NaN;
  const gr=g(T.rev,Y.rev), grP=g(P.rev,PY.rev), om=mg(T.op,T.rev), omY=mg(Y.op,Y.rev), nm=mg(T.ni,T.rev), fm=mg(T.fcf,T.rev), fmY=mg(Y.fcf,Y.rev);
  const gm=mg(T.gp,T.rev), gmY=mg(Y.gp,Y.rev), dil=g(T.sh,Y.sh), epsG=g(T.eps,Y.eps), rdm=mg(T.rd,T.rev), rdmY=mg(Y.rd,Y.rev);
  const pp=(a,b)=>fin(a)&&fin(b)?`${a-b>=0?"+":"−"}${nf(Math.abs(a-b),1)} pp`:"";
  const tone=(x,good)=>fin(x)?`<span class="${(x>=0)===good?"up":"dn"}">${x>=0?"+":"−"}${nf(Math.abs(x),1)}${typeof good==="boolean"?"%":""}</span>`:"";
  const good=[], watch=[];
  if(fin(gr)){ if(fin(grP)&&gr-grP>=2) good.push(`El crecimiento de los ingresos se acelera: ${gr>=0?"+":""}${pct(gr,0)} interanual frente al ${grP>=0?"+":""}${pct(grP,0)} del trimestre anterior (${q.pqd}, ${q.pqmes}).`);
    else if(fin(grP)&&grP-gr>=3) watch.push(`El crecimiento de los ingresos se frena: ${gr>=0?"+":""}${pct(gr,0)} interanual frente al ${grP>=0?"+":""}${pct(grP,0)} del trimestre anterior (${q.pqd}, ${q.pqmes}).`);
    else if(gr>=15) good.push(`Los ingresos crecen un ${pct(gr,0)} interanual.`); else if(gr<0) watch.push(`Los ingresos caen un ${pct(Math.abs(gr),0)} interanual.`); }
  if(fin(om)&&fin(omY)){ if(om-omY>=2) good.push(`Mejora el margen operativo: ${pct(om,1)} (${pp(om,omY)} frente al ${q.yad}).`); else if(omY-om>=2) watch.push(`Baja el margen operativo: ${pct(om,1)} (${pp(om,omY)} frente al ${q.yad}).`); }
  if(fin(gm)&&fin(gmY)&&Math.abs(gm-gmY)>=1.5) (gm>gmY?good:watch).push(`Margen bruto ${pct(gm,1)} (${pp(gm,gmY)} interanual).`);
  if(q.sp&&fin(q.sp.sorpresa_pct)){ const s=q.sp.sorpresa_pct; if(s>=3) good.push(`BPA de ${nf(q.sp.bpa_real,2)} $, un ${pct(s,0)} por encima de lo que esperaban los analistas (${nf(q.sp.bpa_estimado,2)} $).`);
    else if(s<=-3) watch.push(`BPA de ${nf(q.sp.bpa_real,2)} $, un ${pct(Math.abs(s),0)} por debajo de lo esperado (${nf(q.sp.bpa_estimado,2)} $).`);
    else good.push(`BPA de ${nf(q.sp.bpa_real,2)} $, en línea con lo esperado (${nf(q.sp.bpa_estimado,2)} $).`); }
  if(fin(fm)&&fin(fmY)){ if(fm-fmY>=3) good.push(`Más caja: margen de FCF del ${pct(fm,0)} (${pp(fm,fmY)}).`); else if(fmY-fm>=3) watch.push(`Menos caja: margen de FCF del ${pct(fm,0)} (${pp(fm,fmY)}).`); }
  if(fin(T.fcf)&&T.fcf<0) watch.push(`El flujo de caja libre del trimestre es negativo (${big(T.fcf/M6)}).`);
  if(fin(dil)){ if(dil>=2) watch.push(`Las acciones diluidas suben un ${pct(dil,1)} en un año: dilución.`); else if(dil<=-1) good.push(`Las acciones diluidas bajan un ${pct(Math.abs(dil),1)} en un año: recompras netas.`); }
  if(fin(T.ni)&&fin(T.op)&&T.op>0&&T.ni>T.op*1.15) watch.push(`El beneficio neto supera al operativo: hay ingresos no recurrentes o fiscales, mira el beneficio operativo.`);
  const it=(lab,val,ch,src)=>`<div class="kpi"><span class="eyebrow">${lab}</span><b>${val}</b>${ch?`<span class="chg">${ch}</span>`:""}${src?srcTag(src):""}</div>`;
  const yoy=x=>fin(x)?`${tone(x,true)} <span class="note">vs ${esc(q.yad)}</span>`:"";
  const link=(u,t)=>u?`<a class="ext" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`:"";
  const k8=q.k8&&q.k8.fecha_presentacion&&Math.abs(new Date(q.k8.fecha_presentacion)-new Date(q.src.periodo_fin))<75*864e5?q.k8:null;
  const nx=q.next&&q.next.fecha?`Próximos resultados: <b>${esc(fecha(q.next.fecha))}</b>${q.next.hora?" ("+esc(q.next.hora)+")":""}${fin(q.next.bpa_estimado)?` · BPA esperado ${nf(q.next.bpa_estimado,2)} $`:""}${fin(q.next.ingresos_estimados)?` · ingresos esperados ${big(q.next.ingresos_estimados/M6)}`:""}`:"";
  return `<section class="card" style="--tc:var(--c1)"><div class="invhead"><h2>Resultados del ${esc(q.qd)} en un vistazo</h2><a class="note" href="resultados.html?t=${encodeURIComponent(cur._t)}" title="Informe de 2 páginas: reportado frente a estimaciones, guía, reacción en bolsa, segmentos y lectura del trimestre">Informe de resultados (PDF) →</a></div>
   <p class="sub"><b style="color:var(--ink)">${esc(q.qd)} = ${esc(q.mes)}</b>${q.fy?` (trimestre del año fiscal ${esc(q.qd.slice(-4))} de la compañía, que no coincide con el año natural)`:""}. Frente al mismo trimestre del año anterior (${esc(q.yad)}, ${esc(q.yames)}). SEC${q.sp?" y Finnhub":""}${k8?` · presentados el ${esc(fecha(k8.fecha_presentacion))}`:""}.</p>
   <div class="official" style="grid-template-columns:repeat(${4+!!q.sp+fin(rdm)===5?5:4+!!q.sp+fin(rdm)===6?3:4},minmax(0,1fr))">
    ${it("Ingresos",big(T.rev/M6),[yoy(gr),fin(grP)?`<span class="note" title="Crecimiento interanual del trimestre anterior (${esc(q.pqmes)})">${esc(q.pqd)}: ${pct(grP,0)}</span>`:""].filter(Boolean).join(" · "),q.pt.rev)}
    ${it("Margen operativo",pct(om,1),fin(omY)?`<span class="${om>=omY?"up":"dn"}">${pp(om,omY)}</span> <span class="note">vs ${esc(q.yad)}</span>`:"",q.pt.op)}
    ${it("Beneficio neto",big(T.ni/M6),[fin(nm)?`margen ${pct(nm,1)}`:"",fin(T.eps)?`BPA ${nf(T.eps,2)} $`:"",fin(epsG)?tone(epsG,true):""].filter(Boolean).join(" · "),q.pt.ni)}
    ${it("Flujo de caja libre",big(T.fcf/M6),fin(fm)?`margen ${pct(fm,1)}${fin(fmY)?` <span class="${fm>=fmY?"up":"dn"}">${pp(fm,fmY)}</span>`:""}`:"",q.pt.fcf)}
    ${q.sp?it("BPA frente a lo esperado",`${nf(q.sp.bpa_real,2)} $`,`<span class="${q.sp.sorpresa_pct>=0?"up":"dn"}">${q.sp.sorpresa_pct>=0?"+":"−"}${nf(Math.abs(q.sp.sorpresa_pct),1)}%</span> <span class="note">esperado ${nf(q.sp.bpa_estimado,2)} $ · Finnhub</span>`,null):""}
    ${fin(rdm)?it("I+D / ingresos",pct(rdm,1),fin(rdmY)?`<span class="note">${pp(rdm,rdmY)} vs ${esc(q.yad)}</span>`:"",null):""}
   </div>
   <div class="g2" style="gap:12px;margin-top:4px">
    <div><div class="eyebrow" style="color:var(--goodText)">Lo positivo</div>${good.length?`<ul class="thl up">${good.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:`<p class="note">Nada destacable.</p>`}</div>
    <div><div class="eyebrow" style="color:var(--critText)">A vigilar</div>${watch.length?`<ul class="thl dn">${watch.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:`<p class="note">Nada destacable en las cifras.</p>`}</div>
   </div>
   ${qtrCompanyHtml(q,k8)}
   <p class="note" style="margin:0">${[link(k8&&k8.url_ex99_1,"Nota de resultados (Exhibit 99.1)"),...((k8&&k8.anexos)||[]).filter(a=>a.tipo!=="EX-99.1"&&a.url).map(a=>link(a.url,a.descripcion&&!/^EX-/i.test(a.descripcion)?`${a.descripcion.charAt(0)+a.descripcion.slice(1).toLowerCase()} (${a.tipo})`:`Anexo ${a.tipo.replace("EX-","")} del 8-K`)),link(q.ui&&(q.ui.url_documento||q.ui.url_indice),(q.ui&&q.ui.formulario)||"Informe"),link(cur.sources&&cur.sources.ir,"Presentación y webcast (web de inversores)")].filter(Boolean).join(" · ")}</p>
  </section>`;
}
function eqTax(f){ const L=f.years.length-1, t=f.ratios.taxEff&&f.ratios.taxEff[L]; return fin(t)&&t>0.05&&t<0.4?t:0.21; }
function eqHtml(){
  if(!cur._data) return ""; let m; try{ m=mctx(); }catch(e){ return ""; }
  const f=m.f, L=m.L, ni=f.ni[L], op=f.profit[L], te=eqTax(f), opat=fin(op)?op*(1-te):NaN, r=ni/opat, ocfNi=f.ratios.ocfNi[L];
  if(!fin(ni)||!fin(opat)) return "";
  const per=MET.per.calc(m).res, perOp=MET.per_operativo.calc(m).res, non=f.nonop[L], gn=f.gains[L];
  const st=r>1.25?["Beneficio neto inflado","down",`El beneficio neto (${big(ni)}) supera en un ${nf((r-1)*100,0)}% al beneficio operativo después de impuestos (${big(opat)}).${fin(non)?` Los otros ingresos no operativos suman ${big(non)}${fin(gn)?`, de ellos ${big(gn)} por revalorizar participaciones`:""}.`:""} Son ganancias que no vienen del negocio y no suelen repetirse: el PER publicado parece más barato de lo que es.`]
    :r<0.75?["Beneficio neto deprimido","mid",`El beneficio neto (${big(ni)}) queda un ${nf((1-r)*100,0)}% por debajo del beneficio operativo después de impuestos (${big(opat)}): intereses altos, pérdidas en participaciones u otros gastos no operativos.`]
    :["Beneficio limpio","up",`El beneficio neto está en línea con el beneficio operativo después de impuestos: no hay extraordinarios relevantes.`];
  const cash=!fin(ocfNi)?null:ocfNi<0.8?["down","La caja operativa no acompaña al beneficio"]:["up","El beneficio se convierte en caja"];
  return `<section class="card"><h2>Calidad del beneficio</h2><p class="sub">¿El beneficio viene del negocio y se convierte en caja? Últimos doce meses, cifras de la SEC.</p>
    <div class="kpis">
      ${kpi("PER publicado"+info("per"),fin(per)?nf(per,1)+"x":"–",`<span class="note">con el beneficio neto</span>`)}
      ${kpi("PER sin extraordinarios"+info("per_operativo"),fin(perOp)?nf(perOp,1)+"x":"–",`<span class="note">beneficio operativo × (1 − ${pct(te*100,0)})</span>`)}
      ${kpi("Beneficio neto / operativo"+info("bn_operativo"),pct(ni/op*100,0),`<span class="pill ${st[1]}">${st[0]}</span>`)}
      ${kpi("Caja operativa / beneficio neto"+info("caja_bn"),fin(ocfNi)?nf(ocfNi,2)+"x":"–",cash?`<span class="pill ${cash[0]}">${cash[1]}</span>`:"")}
    </div><p class="note" style="margin:4px 0 0">${st[2]}</p></section>`;
}
function info(id){ const d=MET[id]; return d?`<button type="button" class="ib" data-metric="${id}" aria-label="Cómo se calcula: ${esc(d.n)}">i</button>`:""; }
function fmtU(v,u){ if(!fin(v)) return "–"; return u==="M"?`${nf(v,0)} M${ccy()}`:u==="acc"?`${nf(v,1)} M`:u==="$"?`${nf(v,2)} ${ccy()}`:u==="%"?pct(v,2):u==="x"?nf(v,2)+"x":u==="pp"?(v>=0?"+":"")+nf(v,1)+" pp":nf(v,2); }
function metricModal(id){
  const d=MET[id]; if(!d) return; let r; try{ r=d.calc(mctx()); }catch(e){ console.error(e); r={terms:[],res:NaN,unit:"n"}; }
  const rows=(r.terms||[]).map(t=>`<tr><td class="op">${esc(t.op||"")}</td><td style="text-align:left;white-space:normal">${esc(t.l)}${t.n?`<div class="note">${esc(t.n)}</div>`:""}${t.p?`<div>${srcTag(t.p)}</div>`:""}</td><td style="white-space:nowrap">${fmtU(t.v,t.u)}</td></tr>`).join("");
  $("modal").innerHTML=`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><div class="eyebrow">${esc(d.g)} · ${esc(cur.meta.name)}</div><h2 id="mTitle">${esc(d.n)}</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <p style="margin:0">${esc(d.q)}</p>
    <div class="formula"><span class="eyebrow">Fórmula</span><b>${esc(d.f)}</b></div>
    ${rows?`<div class="scroll"><table class="calc"><tbody>${rows}<tr class="em"><td class="op">=</td><td style="text-align:left">${esc(d.n)}</td><td style="white-space:nowrap">${fmtU(r.res,r.unit)}</td></tr></tbody></table></div>`:`<p class="empty">No hay datos suficientes para calcularla con las cifras actuales.</p>`}
    <div class="g2" style="gap:12px"><div><div class="eyebrow">Cómo leerlo</div><p style="margin:4px 0 0;font-size:13px">${esc(d.leer)}</p></div><div><div class="eyebrow">Frente a otras fuentes</div><p style="margin:4px 0 0;font-size:13px">${esc(d.dif)}</p></div></div>
    <p class="note" style="margin:0">Cifras en millones salvo indicación. «UDM» = últimos doce meses. Las fuentes enlazan al documento de la SEC del que sale cada cifra.</p>`;
  $("overlay").hidden=false; setTimeout(()=>{const b=$("modal").querySelector("[data-close]"); if(b) b.focus();},0);
}

function growthHistHtml(cagrModel,vz){
  if(!cur._data) return "";
  const m=mctx(), g5=m.cagr(m.f.rev,5), g3=m.cagr(m.f.rev,3), e=MET.cagr_bpa.calc(m), fc=MET.cagr_fcf.calc(m), hist=g5||g3;
  const lab=g=>g?`${g.ys}–${g.ye}`:"";
  const bars=[["Histórico",hist&&hist.v,"--c6",hist?`ingresos ${lab(hist)}`:""],["Tu modelo",cagrModel,"--c1",`${cur.v.year0+1}–${cur.v.year0+5}`],["Descuenta el precio",vz&&vz.ig,"--c4","5 años"]];
  const mx=Math.max(1,...bars.map(b=>fin(b[1])?Math.abs(b[1]):0));
  return `<section class="card" style="--tc:var(--c6)"><h2>Crecimiento: lo que ha hecho, lo que supones y lo que paga el mercado</h2>
    <p class="sub">Crecimiento anual compuesto (CAGR). Histórico con los ejercicios cerrados de la SEC.</p>
    <div class="kpis">
      ${kpi("Ingresos, 5 años"+info("cagr_ingresos"),g5?pct(g5.v):"–",`<span class="note">${lab(g5)||"menos de 5 ejercicios"}</span>`,true)}
      ${kpi("Ingresos, 3 años"+info("cagr_ingresos"),g3?pct(g3.v):"–",`<span class="note">${lab(g3)}</span>`)}
      ${kpi("BPA"+info("cagr_bpa"),pct(e.res),`<span class="note">${e.terms.length?esc(e.terms[1].l.replace("BPA ",""))+"–"+esc(e.terms[0].l.replace("BPA ","")):""}${!fin(e.res)&&e.terms.length?" · no calculable (pérdidas en el año inicial)":""}</span>`)}
      ${kpi("Flujo de caja libre"+info("cagr_fcf"),pct(fc.res),`<span class="note">${!fin(fc.res)&&fc.terms.length?"no calculable (FCF negativo)":fc.terms.length?esc(fc.terms[1].l.replace("FCF ",""))+"–"+esc(fc.terms[0].l.replace("FCF ","")):""}</span>`)}
    </div>
    <div class="ff" style="padding-top:8px">${bars.map(([n,v,c,sub])=>`<div class="ffrow"><div class="ffname">${n}<div class="note">${esc(sub)}</div></div><div class="fftrack" style="height:26px"><div class="ffbar" style="left:0;width:${fin(v)?Math.max(.8,Math.abs(v)/mx*85):0}%;background:var(${c});top:5px"></div><span class="ffval" style="left:calc(${fin(v)?Math.abs(v)/mx*85:0}% + 6px);top:5px;font-weight:700">${fin(v)?pct(v):"–"}</span></div></div>`).join("")}</div>
    <p class="note">Si tu modelo supone bastante más que el histórico, la valoración depende de una aceleración que conviene justificar en «Motores de crecimiento». Si el precio descuenta menos de lo que crees, hay margen.</p>
  </section>`;
}
function roicHtml(){
  if(!cur._data) return "";
  const m=mctx(), roic=MET.roic.calc(m).res, roce=MET.roce.calc(m).res, w=cur.v.wacc, d=roic-w;
  return `<section class="card"><h2>Rentabilidad sobre el capital</h2><p class="sub">Un foso real se nota en un ROIC por encima del coste de capital (WACC) durante años. % anual; la línea discontinua es el WACC de tu modelo.</p>
    <div class="kpis">
      ${kpi("ROIC "+esc(m.y(m.L))+info("roic"),pct(roic),"",true)}
      ${kpi("WACC (tu modelo)",pct(w),`<span class="note">se cambia en Valoración</span>`)}
      ${kpi("Diferencial ROIC − WACC"+info("roic_wacc"),fin(d)?(d>=0?"+":"")+nf(d,1)+" pp":"–",fin(d)?`<span class="pill ${d>=0?"up":"down"}">${d>=0?"crea valor":"destruye valor"}</span>`:"")}
      ${kpi("ROCE "+esc(m.y(m.L))+info("roce"),pct(roce),`<span class="note">ROE ${pct(MET.roe.calc(m).res)}${info("roe")}</span>`)}
    </div>
    ${(()=>{const L=m.L, icv=m.ic[L], as=m.f.asA[L]; return fin(icv)&&fin(as)&&as>0&&icv<0.15*as?`<div class="alert" style="margin-top:8px">El capital invertido (deuda + patrimonio − caja) es muy pequeño frente al activo (${nf(icv/as*100,0)}%), porque la compañía tiene casi tanta caja como patrimonio${m.f.eqA[L]<m.f.eqA[0]?" o ha recomprado muchas acciones":""}. Un ROIC tan alto es poco significativo: fíjate más en el ROCE y en los márgenes.</div>`:"";})()}
    <div class="cv h260" style="margin-top:8px"><canvas id="ch_mt_roic" role="img" aria-label="ROIC, ROCE y ROE frente al WACC"></canvas></div></section>`;
}
function holderHtml(){
  if(!cur._data) return "";
  const m=mctx(), ry=MET.rentab_accionista.calc(m), rb=m.ttm("recompras"), dv=m.ttm("dividendos"), sbc=MET.sbc_ingresos.calc(m), dil=MET.dilucion.calc(m), sbcM=m.f.sbc[m.L];
  return `<section class="card" style="--tc:var(--c5)"><h2>Retribución al accionista</h2><p class="sub">Últimos doce meses, con las cifras de la SEC y la cotización actual.</p>
    <div class="kpis">
      ${kpi("Rentabilidad para el accionista"+info("rentab_accionista"),pct(ry.res),`<span class="note">recompras ${rb?big(rb.valor/M6):"0"} + dividendos ${dv?big(dv.valor/M6):"0"}</span>`,true)}
      ${kpi("Pago en acciones / ingresos"+info("sbc_ingresos"),pct(sbc.res),`<span class="note">${big(sbcM)} en 12 meses${rb&&fin(sbcM)?` · ${rb.valor/M6>=sbcM?"las recompras lo superan":"mayor que las recompras"}`:""}</span>`)}
      ${kpi("Variación de acciones (1 año)"+info("dilucion"),fin(dil.res)?(dil.res>0?"+":"")+pct(dil.res):"–",fin(dil.res)?`<span class="pill ${dil.res<=0?"up":"down"}">${dil.res<=0?"recompra neta":"dilución"}</span>`:"")}
      ${kpi("Dividendos UDM",dv?big(dv.valor/M6):"Sin dividendo",dv?srcTag(dv):"")}
    </div></section>`;
}
function glossaryHtml(){
  const groups={}; Object.entries(MET).forEach(([id,d])=>{(groups[d.g]=groups[d.g]||[]).push([id,d]);});
  const open=lsGet("valorador.glosario")==="1";
  return `<section class="card"><details id="glossary"${open?" open":""}><summary class="glsum"><h2>Glosario de métricas</h2><span class="note">${Object.keys(MET).length} métricas · ${open?"pulsa para plegar":"pulsa para desplegar"}</span></summary><p class="sub">Cómo se calcula cada métrica de esta web. Pulsa <span class="ib" style="pointer-events:none">i</span> junto a cualquier métrica para ver el cálculo con las cifras de ${esc(cur.meta.name)}.</p>
    <div class="note" style="font-size:12.5px;margin-bottom:6px"><b>Convenciones:</b> cifras de SEC EDGAR (XBRL), en millones de dólares. UDM = suma de los últimos cuatro trimestres. Los saldos de balance en las rentabilidades son la media entre dos cierres consecutivos. EBITDA = beneficio operativo + amortizaciones (la SEC no publica EBITDA). Deuda = deuda financiera, sin arrendamientos. Acciones = diluidas medias.</div>
    ${Object.entries(groups).map(([g,list])=>`<h3>${esc(g)}</h3><div class="gloss">${list.map(([id,d])=>`<details class="box"><summary>${esc(d.n)} <span class="note" style="font-weight:400">${esc(d.f)}</span></summary><div style="padding:0 14px 12px;font-size:13px"><p>${esc(d.q)}</p><p><b>Cómo leerlo.</b> ${esc(d.leer)}</p><p style="margin:0"><b>Frente a otras fuentes.</b> ${esc(d.dif)}</p><button type="button" class="add" data-metric="${id}" style="margin-top:8px">Ver el cálculo con las cifras de ${esc(cur.meta.name)}</button></div></details>`).join("")}</div>`).join("")}
  </details></section>`;
}
/* semáforo de riesgo financiero (umbrales orientativos) */
const FIN_RISK=[
  {id:"nd_ebitda",n:"Deuda neta / EBITDA",v:m=>MET.nd_ebitda.calc(m).res,fmt:v=>nf(v,2)+"x",lvl:v=>v<1?0:v<=3?1:2,txt:["< 1x: holgado","1–3x: normal","> 3x: elevado"]},
  {id:"cobertura",n:"Cobertura de intereses",v:m=>MET.cobertura.calc(m).res,fmt:v=>nf(v,1)+"x",lvl:v=>v>8?0:v>=3?1:2,txt:["> 8x: cómoda","3–8x: vigilar","< 3x: riesgo"]},
  {id:"liquidez",n:"Liquidez corriente",v:m=>MET.liquidez.calc(m).res,fmt:v=>nf(v,2)+"x",lvl:v=>v>=1.2?0:v>=0.8?1:2,txt:["≥ 1,2x: holgada","0,8–1,2x: ajustada","< 0,8x: tensa"]},
  {id:"deuda_capital",n:"Deuda / capital",v:m=>MET.deuda_capital.calc(m).res,fmt:v=>pct(v,0),lvl:v=>v<40?0:v<=60?1:2,txt:["< 40%: conservadora","40–60%: media","> 60%: apalancada"]}];
function finRiskHtml(){
  if(!cur._data) return "";
  const m=mctx(), col=["--good","--warn","--crit"], lab=["Bajo","Medio","Alto"];
  const rows=FIN_RISK.map(r=>{let v=NaN; try{v=r.v(m);}catch(e){} const caja=r.id==="nd_ebitda"&&fin(v)&&v<0; const l=fin(v)?(caja?0:r.lvl(v)):null;
    return `<div class="kpi"><span class="eyebrow">${esc(r.n)} ${info(r.id)}</span><b>${fin(v)?(caja?"Caja neta":r.fmt(v)):"–"}</b>${l!=null?`<span class="sev" style="background:color-mix(in srgb,var(${col[l]}) 26%,transparent)"><i style="background:var(${col[l]})"></i>${lab[l]} · ${esc(caja?"más caja que deuda":r.txt[l])}</span>`:`<span class="note">sin datos</span>`}</div>`;}).join("");
  return `<section class="card" style="--tc:var(--c8)"><h2>Riesgo financiero (calculado)</h2><p class="sub">Con las cifras de la SEC de ${esc(m.y(m.L))}. Umbrales orientativos para una empresa industrial o tecnológica; las eléctricas reguladas y las de ingresos muy estables soportan más deuda. No entra en tu puntuación de riesgo: úsalo para calibrarla.</p><div class="kpis">${rows}</div></section>`;
}

function matCoverage(mat,debt){
  const tot=mat.tramos.reduce((a,t)=>a+(fin(t.valor)?t.valor:0),0)/M6;
  if(!fin(debt)||debt<=0||tot>=debt*0.85) return "";
  return `<div class="alert" style="margin:4px 0 8px">Este calendario cubre ${big(tot)} de los ${big(debt)} de deuda actual (${nf(tot/debt*100,0)}%). Las empresas solo publican el desglose por plazos en el 10-K: la deuda emitida después de ${esc(fecha(mat.fecha))} no aparece hasta el próximo informe anual.${(bondState().calOk)?" Abajo tienes el calendario reconstruido emisión por emisión.":""}</div>`;
}
function bondState(){
  const B=cur._data&&cur._data.bonos, E=((B&&B.emisiones)||[]).filter(e=>!e.agregado), debt=cur.sec.debt.m;
  const det=E.filter(e=>e.detalle&&fin(e.en_libros)&&e.en_libros>0), detSum=det.reduce((a,e)=>a+e.en_libros,0)/M6;
  const calOk=det.length>=3&&fin(debt)&&debt>0&&detSum>=0.7*debt;
  return {B,E,det,detSum,calOk,debt};
}
const TIPO_COL={"Bono senior":"--c1","Bono convertible":"--c7","Deuda garantizada":"--c2","Préstamo a plazo":"--c3","Línea de crédito":"--c6","Papel comercial":"--c4","Obligación (debenture)":"--c5","Arrendamiento / obligación financiera":"--c8","Otra deuda":"--muted"};
function vencTxt(e){ if(!e.vencimiento) return "–"; const p=e.vencimiento_precision; return p==="dia"?fecha(e.vencimiento):p==="mes"?mesCorto(e.vencimiento):e.vencimiento.slice(0,4); }
function bondMix(st){
  const rows=st.calOk?[...st.det,...st.E.filter(e=>!e.detalle&&e.tipo!=="Bono senior")]:st.E;
  const by={}; rows.forEach(e=>{ if(fin(e.en_libros)&&e.en_libros>0) by[e.tipo]=(by[e.tipo]||0)+e.en_libros/M6; });
  return Object.entries(by).sort((a,b)=>b[1]-a[1]);
}
function bondsHtml(f,debt,sc){
  const st=bondState(), B=st.B;
  if(f.debtAssumed) return "";
  if(!B||!B.emisiones||!B.emisiones.length) return `<div style="margin-top:12px"><h3>Bonos y tipo de deuda</h3><p class="empty">La compañía no etiqueta en XBRL el detalle de sus emisiones.</p></div>`;
  const today=new Date().toISOString().slice(0,10), yrs=v=>(new Date(v)-new Date(today))/3.15576e10;
  const wc=st.det.filter(e=>fin(e.cupon)), wcs=wc.reduce((a,e)=>a+e.en_libros,0), cup=wcs?wc.reduce((a,e)=>a+e.cupon*e.en_libros,0)/wcs:NaN;
  const vm=st.det.length?st.det.reduce((a,e)=>a+yrs(e.vencimiento)*e.en_libros,0)/st.det.reduce((a,e)=>a+e.en_libros,0):NaN;
  const all=st.E.filter(e=>fin(e.en_libros)&&e.en_libros>0), allSum=all.reduce((a,e)=>a+e.en_libros,0), fx=all.filter(e=>e.moneda&&e.moneda!=="USD").reduce((a,e)=>a+e.en_libros,0);
  const ccys=[...new Set(all.filter(e=>e.moneda&&e.moneda!=="USD").map(e=>e.moneda))];
  const L=f.years.length-1, intr=f.int[L], avgD=fin(f.debtA[L])&&fin(f.debtA[L-1])?(f.debtA[L]+f.debtA[L-1])/2:f.debtA[L], cost=dv2(intr,avgD)*100;
  const nVar=st.E.filter(e=>e.variable).length, mix=bondMix(st);
  const src=B.informes&&B.informes.length?B.informes[B.informes.length-1]:null;
  const nomTxt=e=>fin(e.nominal)&&e.nominal>0?`${nf(e.nominal/M6,0)} M ${esc(e.moneda||"")}`:"–";
  const rows=st.E.map(e=>`<tr><td style="white-space:normal;min-width:200px">${esc(e.nombre)}${e.programa?`<div class="note">Emisión de ${esc(e.emision)} en varios tramos</div>`:""}${e.nueva?` <span class="src man" title="Aparece en un 10-Q posterior al último 10-K">nueva</span>`:""}</td>
    <td style="text-align:left;font-family:var(--f-body)"><span class="sev" style="background:color-mix(in srgb,var(${TIPO_COL[e.tipo]||"--muted"}) 22%,transparent)"><i style="background:var(${TIPO_COL[e.tipo]||"--muted"})"></i>${esc(e.tipo)}</span></td>
    <td>${fin(e.cupon)?pct(e.cupon,3):e.variable?`variable${fin(e.diferencial)?` +${nf(e.diferencial,2)}%`:""}`:"–"}</td><td>${esc(vencTxt(e))}</td><td>${nomTxt(e)}</td><td>${fin(e.en_libros)?nf(e.en_libros/M6,0):"–"}</td>
    <td style="text-align:left">${srcTag(e.fuente&&{fuente:e.fuente.fuente,formulario:e.fuente.formulario,fecha_presentacion:e.fuente.fecha_presentacion,url:e.fuente.url})}</td></tr>`).join("");
  return `<div style="margin-top:16px"><h3 style="margin-top:0">Bonos y tipo de deuda</h3>
    <p class="sub">Emisiones vigentes según el XBRL del último 10-K y los 10-Q posteriores${src?` (el más reciente, ${esc(src.formulario)} del ${esc(fecha(src.fecha_presentacion))})`:""}. Cada empresa etiqueta su deuda a su manera: unas por bono, otras por emisión en varios tramos.</p>
    <div class="kpis">
      ${kpi("Coste efectivo de la deuda"+info("coste_deuda"),fin(cost)?pct(cost,2):"–",`<span class="note">intereses UDM / deuda media</span>`,true)}
      ${kpi("Cupón medio ponderado",fin(cup)?pct(cup,2):"–",`<span class="note">${wc.length?`${wc.length} bonos con cupón publicado`:"la compañía no publica el cupón por emisión"}</span>`)}
      ${kpi("Vencimiento medio",fin(vm)&&st.calOk?nf(vm,1)+" años":"–",`<span class="note">${st.calOk?"ponderado por importe":"no hay vencimiento por emisión"}</span>`)}
      ${kpi("Deuda en otras divisas",allSum?pct(fx/allSum*100,0):"–",`<span class="note">${ccys.length?esc(ccys.join(", ")):"todo en dólares"}${nVar?` · ${nVar} a tipo variable`:""}</span>`)}
    </div>
    <div class="g2" style="margin-top:12px">
      <div><h4 class="eyebrow" style="margin:0 0 6px">Composición por tipo</h4><div class="cv h240"><canvas id="ch_fn_mix" role="img" aria-label="Deuda por tipo"></canvas></div></div>
      <div><h4 class="eyebrow" style="margin:0 0 6px">${st.calOk?"Calendario reconstruido por emisiones":"Calendario por emisiones"}</h4>${st.calOk?`<p class="sub">${sc.u}. Importe en libros de cada emisión por año de vencimiento; incluye la deuda emitida después del 10-K.</p><div class="cv h240"><canvas id="ch_fn_bmat" role="img" aria-label="Vencimientos por año según las emisiones"></canvas></div>`:`<p class="empty">La compañía etiqueta sus emisiones por fecha de emisión y no por vencimiento: no se puede reconstruir el calendario a partir del XBRL.</p>`}</div>
    </div>
    <details class="box" style="margin-top:12px"${st.E.length<=12?" open":""}><summary>Emisiones vigentes (${st.E.length})</summary>
      <div class="scroll" style="padding:0 14px 14px"><table><thead><tr><th>Emisión</th><th style="text-align:left">Tipo</th><th>Cupón</th><th>Vencimiento</th><th>Nominal</th><th>En libros (M USD)</th><th style="text-align:left">Fuente</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">Nominal en la divisa de emisión; importe en libros en dólares. En los bonos a tipo variable se muestra el diferencial sobre el tipo de referencia.</p></div></details>
  </div>`;
}

R.moat=()=>{
  const m=cur.moat, ms=m.sources.map(x=>+x.s), score=(Math.max(...ms.filter(fin))+avg(ms))/2;
  return `
  <div class="kpis">
    ${kpi("Anchura del foso",EDIT?sel("moat.width",["Amplio","Estrecho","Ninguno"]):esc(m.width),"",true)}
    ${kpi("Tendencia",EDIT?ln("moat.trend"):esc(m.trend))}
    ${kpi("Puntuación MOAT",nf(score,1)+" / 5",`<span class="note">media de la mejor fuente y del conjunto</span>`)}
    ${kpi("Fuente más fuerte",esc((m.sources.slice().sort((a,b)=>b.s-a.s)[0]||{}).n||"—"))}
  </div>
  <div class="g2">
    <section class="card"><h2>Fuentes de ventaja</h2><p class="sub">Las cinco fuentes clásicas de foso, de 0 a 5.</p><div class="cv radar"><canvas id="ch_mt_radar" role="img" aria-label="Radar de fuentes de ventaja"></canvas></div></section>
    <section class="card"><h2>Detalle</h2>
      <div class="rowlist">${m.sources.map((x,i)=>`<div class="rowitem"><span class="nm">${ln(`moat.sources.${i}.n`)}</span>${sc(`moat.sources.${i}.s`)}<span class="rn">${EDIT?ln(`moat.sources.${i}.note`,{ph:"Evidencia"}):esc(x.note)+itemSrc(x," ")}</span>${del("moat.sources",i)}</div>`).join("")}</div>
      ${add("moat.sources","sources","Añadir fuente")}
      <h3>Lectura</h3>${tx("moat.note",{rows:4})}
    </section>
  </div>
  <div class="g2">
    <section class="card"><h2>Amenaza de los competidores</h2><p class="sub">De 1 (baja) a 5 (alta).</p><div class="cv h240"><canvas id="ch_mt_comp" role="img" aria-label="Amenaza por competidor"></canvas></div></section>
    <section class="card"><h2>Competidores</h2>
      <div class="rowlist">${m.comps.map((x,i)=>`<div class="rowitem"><span class="nm">${EDIT?"":compLogo(x.n)}${ln(`moat.comps.${i}.n`)}</span>${sc(`moat.comps.${i}.threat`)}<span class="rn">${EDIT?ln(`moat.comps.${i}.note`,{ph:"Por qué"}):esc(x.note)}</span>${del("moat.comps",i)}</div>`).join("")}</div>
      ${add("moat.comps","comps","Añadir competidor")}
    </section>
  </div>
  ${peersHtml()}
  ${roicHtml()}
  <section class="card"><h2>Rentabilidad sostenida</h2><p class="sub">Un foso real se ve en márgenes altos que se mantienen o suben con los años. % sobre ingresos.</p>${marginTrendHtml()}<div class="cv h240"><canvas id="ch_mt_marg" role="img" aria-label="Márgenes históricos"></canvas></div></section>`;
};

function earnHtml(){
  const E=cur._data&&cur._data.resultados_previstos; if(!E) return "";
  const P=E.proximos, S=(E.sorpresas||[]).filter(x=>fin(x.bpa_real)&&fin(x.bpa_estimado));
  const beats=S.filter(x=>x.bpa_real>=x.bpa_estimado).length;
  const Rq=(cur._data.resultados.ingresos.trimestral||[]), lastQ=Rq.at(-1);
  const prevYear=P&&Rq.find(q=>q.periodo===`${P.trimestre}T${String((P.anio-1)%100).padStart(2,"0")}`);
  const gEst=P&&fin(P.ingresos_estimados)&&prevYear?(P.ingresos_estimados/prevYear.valor-1)*100:NaN;
  const days=P?Math.round((Date.parse(P.fecha)-Date.now())/864e5):NaN;
  return `<section class="card"><h2>Próximos resultados y previsiones del mercado</h2><p class="sub">Calendario y previsiones medias de analistas <span class="rsrc off">Finnhub</span>. Sustituyen a lo que antes había que apuntar a mano.</p>
    <div class="g2"><div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      ${kpi("Fecha",P?esc(fecha(P.fecha)):"–",P?`<span class="note">${P.trimestre}T${String(P.anio%100).padStart(2,"0")} · ${esc(P.hora||"")}${fin(days)&&days>=0?` · dentro de ${days} días`:""}</span>`:"")}
      ${kpi("BPA previsto",P&&fin(P.bpa_estimado)?nf(P.bpa_estimado,2)+" "+ccy():"–",`<span class="note">media de analistas para el trimestre</span>`)}
      ${kpi("Ingresos previstos",P&&fin(P.ingresos_estimados)?big(P.ingresos_estimados/M6):"–",fin(gEst)?`<span class="note">${gEst>=0?"+":""}${nf(gEst,1)}% frente al mismo trimestre del año anterior</span>`:"")}
      ${kpi("Historial",S.length?`${beats} de ${S.length}`:"–",`<span class="note">trimestres en que el BPA superó la previsión</span>`)}
    </div>
    <div><div class="cv h200"><canvas id="ch_gr_surp" role="img" aria-label="Sorpresa del BPA frente a la previsión"></canvas></div>
    <p class="note" style="margin:4px 0 0">Sorpresa del BPA: real frente a la previsión media, en %. Verde, superó; rojo, falló.</p></div></div></section>`;
}
function marginTrendHtml(){
  const f=cur.fin, an=f.years.map((y,i)=>[y,i]).filter(([y])=>/^\d{4}$/.test(y)); if(an.length<3) return "";
  const L=f.years.length-1, [y0,i0]=an[0];
  const items=[["Margen bruto",f.gross,"el mejor indicador de poder de precio"],["Margen operativo",f.profit,""],["Margen de FCF",f.fcf,""]].map(([n,a,why])=>{
    const m=i=>fin(a[i])&&f.rev[i]>0?a[i]/f.rev[i]*100:NaN, s=m(i0), e=m(L), d=e-s; if(!fin(d)) return "";
    const v=Math.abs(d)<2?["Estable","mid"]:d>0?["Subiendo","up"]:["Bajando","down"];
    return `<div class="chip" style="min-width:180px"><span>${n}</span><div><b class="num">${pct(s,1)} → ${pct(e,1)}</b> <span class="pill ${v[1]}">${v[0]} ${d>=0?"+":"−"}${nf(Math.abs(d),1)} pp</span></div><span style="text-transform:none;letter-spacing:0;font-weight:400">${esc(y0)} → ${esc(f.years[L])}${why?" · "+why:""}</span></div>`; }).join("");
  return `<div class="chips" style="margin:2px 0 6px">${items}</div>`;
}
R.growth=()=>{
  const g=cur.growth, vz=valuation(cur), q=cur.fin.q, lastQ=q.series[0]?.values.at(-1);
  const proj=vz.ok?vz.base.yrs:[], cagr=proj.length?(Math.pow(proj[4].rev/cur.v.rev0,1/5)-1)*100:NaN;
  return `
  <div class="kpis">
    ${kpi("Puntuación de crecimiento",EDIT?sc("growth.score"):nf(g.score,1)+" / 5",EDIT?"":pips(g.score),true)}
    ${kpi("Último trimestre",pct(lastQ,0),`<span class="note">${esc(q.labels.at(-1)||"")} · ${esc(q.series[0]?.n||"")}</span>`)}
    ${kpi("Crecimiento anual proyectado"+info("crec_modelo"),pct(cagr),`<span class="note">media ${cur.v.year0+1}–${cur.v.year0+5} en el DCF</span>`)}
    ${kpi("Crecimiento que descuenta el precio"+info("crec_implicito"),pct(vz.ig),`<span class="note">anual durante 5 años</span>`)}
  </div>
  ${growthHistHtml(cagr,vz)}
  <section class="card"><h2>Mi lectura del crecimiento</h2>${tx("growth.scoreNote",{rows:2})}</section>
  ${driversHtml()}
  <section class="card"><h2>Mercado y guía</h2><div class="g2" style="gap:16px"><div><h3 style="margin-top:0">Tamaño del mercado</h3>${tx("growth.tam",{rows:3})}</div><div><h3 style="margin-top:0">Guía de la empresa</h3>${tx("growth.guidance",{rows:3})}</div></div></section>
  ${earnHtml()}
  <div class="g2">
    <section class="card"><h2>Crecimiento interanual por trimestre</h2><p class="sub">%. Total: SEC. Las series «manual» salen de fin_manual en analysis/${esc(cur._t)}.json.</p><div class="cv h260"><canvas id="ch_gr_q" role="img" aria-label="Crecimiento trimestral"></canvas></div>
      ${false?`<div class="scroll"><table><thead><tr><th>Serie</th>${q.labels.map((l,i)=>`<th><input type="text" data-p="fin.q.labels.${i}" value="${esc(l)}" aria-label="Trimestre"></th>`).join("")}</tr></thead><tbody>
      ${q.series.map((s,si)=>`<tr><td>${ln(`fin.q.series.${si}.n`)}</td>${q.labels.map((_,i)=>`<td>${nm(`fin.q.series.${si}.values.${i}`)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="toolbar"><button type="button" class="add" data-act="qAdd">+ Trimestre</button><button type="button" class="add" data-act="qDel">− Quitar el primero</button><button type="button" class="add" data-act="sAdd">+ Serie</button></div>`:""}
    </section>
    <section class="card"><h2>Ingresos: histórico y proyección</h2><p class="sub">${finScale().u}. La proyección sale de la pestaña Valoración.</p><div class="cv h260"><canvas id="ch_gr_proj" role="img" aria-label="Ingresos históricos y proyectados"></canvas></div></section>
  </div>
  <div class="g2">

    <section class="card"><h2>Crecimiento anual de ingresos</h2><p class="sub">% frente al año anterior</p><div class="cv h240"><canvas id="ch_gr_yoy" role="img" aria-label="Crecimiento anual"></canvas></div></section>
    <section class="card"><h2>Ingresos por escenario</h2><p class="sub">${finScale().u}. Bajista, base y alcista de la pestaña Valoración.</p><div class="cv h240"><canvas id="ch_gr_scn" role="img" aria-label="Ingresos proyectados por escenario"></canvas></div></section>
  </div>
`;
};

const DRV_ST={temprano:["Temprano","--c4"],"en marcha":["En marcha","--c1"],maduro:["Maduro","--good"]};
function driversHtml(){
  const g=cur.growth, all=arr("growth.drivers").map((d,i)=>({d,i}));
  const list=EDIT?all:all.slice().sort((a,b)=>(+b.d.impact||0)-(+a.d.impact||0));
  const card=({d,i},n)=>{ const st=DRV_ST[String(d.st||"").toLowerCase()];
    const dom=okUrl(d.u)?String(d.u).replace(/^https?:\/\/(www\.)?/,"").split("/")[0]:"";
    return `<article class="dcard">${del("growth.drivers",i)}
      <header class="dch"><span class="dnum">${n+1}</span><div class="dct"><b>${ln(`growth.drivers.${i}.n`,{ph:"Motor"})}</b>
        <div class="dchips">${EDIT?`<label class="note">Estado ${sel(`growth.drivers.${i}.st`,["","temprano","en marcha","maduro"])}</label><label class="note">Horizonte ${ln(`growth.drivers.${i}.h`,{ph:"2026–2028"})}</label><label class="note">Impacto ${sc(`growth.drivers.${i}.impact`)}</label>`
          :`${st?`<span class="dchip" style="--cc:var(${st[1]})">${st[0]}</span>`:""}${d.h?`<span class="dchip plain">🗓 ${esc(d.h)}</span>`:""}<span class="dchip plain" title="Impacto esperado de 1 a 5">Impacto ${pips(d.impact)}</span>`}</div></div></header>
      ${d.k||EDIT?`<div class="dkey">${ln(`growth.drivers.${i}.k`,{ph:"Cifra clave (crecimiento, tamaño, cartera…)"})}${d.peso||EDIT?`<div class="note" style="font-weight:500;margin-top:2px">${ln(`growth.drivers.${i}.peso`,{ph:"Peso hoy (p. ej. 15% de los ingresos)"})}</div>`:""}</div>`:""}
      ${EDIT?tx(`growth.drivers.${i}.d`,{rows:3}):`<p class="dd">${esc(d.d||"")}</p>`}
      ${d.ev||d.r||EDIT?`<dl class="ddl">${d.ev||EDIT?`<dt>📈 Qué vigilar</dt><dd>${ln(`growth.drivers.${i}.ev`,{ph:"Indicador que confirma que funciona"})}</dd>`:""}${d.r||EDIT?`<dt>⚠️ Riesgo</dt><dd>${ln(`growth.drivers.${i}.r`,{ph:"Qué puede fallar"})}</dd>`:""}</dl>`:""}
      ${EDIT?`<div class="note">Fuente: ${ln(`growth.drivers.${i}.u`,{ph:"Enlace"})}</div>`:dom?`<div class="ccs"><a href="${esc(d.u)}" target="_blank" rel="noopener noreferrer">${esc(dom)} ↗</a></div>`:""}
    </article>`; };
  return `<section class="card" id="driversCard"><h2>Motores de crecimiento</h2><p class="sub">Qué puede hacer crecer a la compañía, ordenados por impacto esperado (1 a 5): cifra clave, en qué fase está, qué vigilar y qué puede fallar.</p>
    <div class="dgrid">${list.map(card).join("")||`<p class="note">Sin motores todavía.</p>`}</div>${add("growth.drivers","drivers","Añadir motor")}</section>`;
}
function callCard(k){
  const has=k.q||(k.dir||[]).length||(k.ret||[]).length||(k.guia||[]).length||(k.cap||[]).length;
  const cols=[["dir","Hacia dónde va","--c3"],["ret","Retos y riesgos que reconoce","--c4"],["guia","Guía y perspectivas","--c1"],["cap","Capital: recompras, dividendo y deuda","--c2"]];
  const stale=!!(k.periodEnd&&cur.sources&&cur.sources.secLatest&&cur.sources.secLatest.endIso&&cur.sources.secLatest.endIso>k.periodEnd);
  const link=okUrl(k.url)?`<a class="ext" href="${esc(k.url)}" target="_blank" rel="noopener noreferrer">${esc(k.doc||"Documento oficial")}</a>`:esc(k.doc||"");
  if(!has&&!EDIT) return `<section class="card"><h2>Última presentación de resultados</h2><p class="empty">Sin datos. Pulsa «Editar» para añadir los comentarios de la directiva y el enlace al documento oficial.</p></section>`;
  return `<section class="card"><h2>Última presentación de resultados${k.q?` · ${EDIT?"":esc(k.q)}`:""}</h2>
    ${EDIT?`<div class="g3"><label class="note">Trimestre${ln("mgmt.call.q",{ph:"2T 2026"})}</label><label class="note">Fecha${ln("mgmt.call.date",{ph:"5-ago-2026"})}</label><label class="note">Documento${ln("mgmt.call.doc",{ph:"Nota de resultados (8-K)"})}</label><label class="note">Enlace oficial${ln("mgmt.call.url",{ph:"https://www.sec.gov/..."})}</label><label class="note">Cierre del periodo (AAAA-MM-DD, para avisar si hay informe más nuevo)${ln("mgmt.call.periodEnd",{ph:"2026-06-30"})}</label></div>`
      :`<p class="sub">${esc(k.date||"")}${k.date&&k.doc?" · ":""}${link}</p>`}
    ${stale?`<div class="alert">Hay un informe más reciente en la SEC (${esc(cur.sources.secLatest.form)} presentado el ${esc(cur.sources.secLatest.filed)}). Estos comentarios pueden estar desactualizados.</div>`:""}
    ${EDIT?tx("mgmt.call.nota",{rows:2,ph:"Nota sobre la fuente"}):(k.nota?`<p class="note">${esc(k.nota)}</p>`:"")}
    <div class="g2" style="margin-top:10px">${cols.map(([f,l,c])=>`<div class="mini" style="border-top:3px solid var(${c})"><div class="t">${l}</div>${ls("mgmt.call."+f)}</div>`).join("")}</div>
  </section>`; }
const musd=v=>!fin(v)?"–":v===0?"0 "+ccy():Math.abs(v)>=1e9?big(v/M6):`${nf(v/1e6,Math.abs(v)<1e7?1:0)} M${ccy()}`;
function insiderHtml(){
  const D=cur._data&&cur._data.directivos; if(!D) return "";
  const r=D.resumen, ops=(D.operaciones||[]).filter(o=>(o.codigo==="P"||o.codigo==="S")&&o.importe), net=r.compras_mercado-r.ventas_mercado;
  const byP={}; ops.forEach(o=>{const k=o.persona||"—"; const x=byP[k]||(byP[k]={n:k,cargo:o.cargo,c:0,v:0,ops:0}); if(o.codigo==="P") x.c+=o.importe; else x.v+=o.importe; x.ops++;});
  const people=Object.values(byP).sort((a,b)=>(b.c+b.v)-(a.c+a.v)).slice(0,8);
  const planPct=r.ventas_mercado>0?r.ventas_con_plan/r.ventas_mercado*100:NaN;
  const read=r.n_compras>0?`<span class="pill up">Hay compras en mercado</span> ${esc(r.compradores.join(", "))} ${r.compradores.length===1?"ha comprado":"han comprado"} con su dinero: es la señal más fiable de confianza.`
    :r.n_ventas>0?`<span class="pill neutral">Solo ventas</span> Es lo habitual: los directivos cobran en acciones y venden para diversificar o pagar impuestos.${fin(planPct)?` El ${nf(planPct,0)}% se hizo con un plan 10b5-1 programado de antemano, que no refleja una opinión del momento.`:""}`
    :`<span class="pill neutral">Sin operaciones en mercado</span>`;
  return `<section class="card"><h2>Compras y ventas de directivos</h2><p class="sub">Formularios 4 de la SEC desde el ${esc(fecha(r.desde))} (${D.n_formularios} formularios). Solo cuentan las compras y ventas en mercado: las concesiones de acciones, los ejercicios de opciones y las retenciones fiscales no son decisiones de inversión.</p>
    <div class="kpis">
      ${kpi("Compras en mercado",musd(r.compras_mercado),`<span class="note">${r.n_compras} operaciones</span>`)}
      ${kpi("Ventas en mercado",musd(r.ventas_mercado),`<span class="note">${r.n_ventas} operaciones</span>`)}
      ${kpi("Saldo neto",(net>0?"+":net<0?"−":"")+musd(Math.abs(net)),`<span class="note">compras − ventas</span>`)}
      ${kpi("Ventas con plan 10b5-1",fin(planPct)?pct(planPct,0):"–",`<span class="note">programadas de antemano</span>`)}
    </div>
    <p class="note" style="margin:6px 0 0;color:var(--ink2)">${read}</p>
    ${people.length?`<div class="scroll"><table><thead><tr><th>Persona</th><th style="text-align:left">Cargo</th><th>Compras</th><th>Ventas</th><th>Operaciones</th></tr></thead><tbody>
      ${people.map(x=>`<tr><td>${esc(x.n)}</td><td style="text-align:left;font-family:var(--f-body);white-space:normal">${esc(x.cargo||"")}</td><td>${x.c?musd(x.c):"–"}</td><td>${x.v?musd(x.v):"–"}</td><td>${x.ops}</td></tr>`).join("")}</tbody></table></div>`:""}
    <details class="box"><summary>Últimas operaciones en mercado (${ops.length})</summary><div class="scroll" style="padding:0 14px 14px"><table><thead><tr><th>Fecha</th><th style="text-align:left">Persona</th><th style="text-align:left">Tipo</th><th>Acciones</th><th>Precio</th><th>Importe</th><th>Plan</th></tr></thead><tbody>
      ${ops.slice(0,40).map(o=>`<tr><td><a href="${esc(o.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(fecha(o.fecha))}</a></td><td style="text-align:left;font-family:var(--f-body)">${esc(o.persona||"")}</td><td style="text-align:left;font-family:var(--f-body)">${o.codigo==="P"?'<span class="pill up">Compra</span>':'<span class="pill down">Venta</span>'}</td><td>${nf(o.acciones,0)}</td><td>${nf(o.precio,2)}</td><td>${musd(o.importe)}</td><td>${o.plan_10b5_1?"10b5-1":"–"}</td></tr>`).join("")}
    </tbody></table></div></details></section>`;
}
R.management=()=>{
  const m=cur.mgmt, ma=avg(m.scores.map(x=>+x.s));
  return `
  ${callCard(m.call||{})}
  ${holderHtml()}
  ${insiderHtml()}
  <section class="card"><h2>Quién dirige</h2>
    <div class="cards">${m.people.map((p,i)=>`<div class="mini">${del("mgmt.people",i)}<div class="t">${ln(`mgmt.people.${i}.n`,{ph:"Nombre"})}</div>
      <div class="s">${EDIT?`${ln(`mgmt.people.${i}.role`,{ph:"Cargo"})} ${ln(`mgmt.people.${i}.since`,{ph:"Desde"})}`:`${esc(p.role)}${p.since?" · desde "+esc(p.since):""}`}</div>
      ${EDIT?tx(`mgmt.people.${i}.note`,{rows:3}):`<div style="font-size:13px">${esc(p.note)}</div>`}</div>`).join("")}</div>
    ${add("mgmt.people","people","Añadir directivo")}
  </section>
  <div class="g2">
    <section class="card"><h2>Evaluación de la directiva</h2><p class="sub">De 0 a 5. Media: <b class="num">${nf(ma,1)}</b></p>
      <div class="cv h240"><canvas id="ch_mg_sc" role="img" aria-label="Puntuación de la directiva"></canvas></div>
      <div class="rowlist">${m.scores.map((x,i)=>`<div class="rowitem"><span class="nm">${ln(`mgmt.scores.${i}.n`)}</span>${sc(`mgmt.scores.${i}.s`)}<span class="rn">${EDIT?ln(`mgmt.scores.${i}.note`,{ph:"Por qué"}):esc(x.note)}</span>${del("mgmt.scores",i)}</div>`).join("")}</div>
      ${add("mgmt.scores","scores","Añadir criterio")}
    </section>
    <section class="card"><h2>Asignación de capital</h2><p class="sub">${EDIT?ln("mgmt.alloc.label"):esc(m.alloc.label)}</p>
      <div class="cv h240"><canvas id="ch_mg_alloc" role="img" aria-label="Uso de la caja"></canvas></div>
      ${EDIT?`<div class="scroll"><table><tbody>${m.alloc.items.map((x,i)=>`<tr><td>${ln(`mgmt.alloc.items.${i}.n`)}</td><td>${nm(`mgmt.alloc.items.${i}.v`)}</td><td>${del("mgmt.alloc.items",i)}</td></tr>`).join("")}</tbody></table></div>${add("mgmt.alloc.items","items","Añadir partida")}`:""}
      <h3>Control y gobierno</h3>${tx("mgmt.note",{rows:4})}
    </section>
  </div>
  <div class="g2">
    <section class="card"><h2>Control del voto</h2><p class="sub">${EDIT?ln("mgmt.vote.label"):esc(cur.mgmt.vote.label)}</p><div class="cv h240"><canvas id="ch_mg_vote" role="img" aria-label="Reparto del poder de voto"></canvas></div>
      ${EDIT?`<div class="scroll"><table><tbody>${cur.mgmt.vote.items.map((x,i)=>`<tr><td>${ln(`mgmt.vote.items.${i}.n`)}</td><td>${nm(`mgmt.vote.items.${i}.v`)}</td><td>${del("mgmt.vote.items",i)}</td></tr>`).join("")}</tbody></table></div>${add("mgmt.vote.items","items","Añadir grupo")}`:""}</section>
    <section class="card"><h2>Acciones en circulación</h2><p class="sub">Millones de acciones diluidas medias de cada ejercicio (SEC). Si baja, la empresa recompra; si sube, diluye al accionista.${cur.fin.splits.length?` Ajustado por ${cur.fin.splits.map(x=>`split ${x.factor}×1 en ${x.anio}`).join(", ")}.`:""}${cur.fin.sharesFromEps.length?` En ${cur.fin.sharesFromEps.join(", ")} la SEC solo da las acciones por clase: se estiman como beneficio neto / BPA diluido.`:""}</p><div class="cv h240"><canvas id="ch_mg_sh" role="img" aria-label="Acciones en circulación"></canvas></div></section>
  </div>`;
};

let RIESGOS_ES={};
const riesgoEs=x=>RIESGOS_ES[x]||null;
function risk10kHtml(){
  const K=cur._data&&cur._data.riesgos_10k; if(!K) return "";
  const [a,b]=K.informes||[]; const lk=d=>d?`<a href="${esc(d.url)}" target="_blank" rel="noopener">10-K del ${esc(fecha(d.fecha_presentacion))}</a>`:"";
  if(!K.ok) return `<section class="card"><h2>Qué ha cambiado en los riesgos del 10-K</h2><p class="sub">${esc(K.motivo||"")} Puedes compararlos a mano: ${lk(a)} y ${lk(b)}.</p></section>`;
  const one=x=>{ const es=riesgoEs(x), t=es||x; return `<li${es?` title="${esc(x)}"`:` lang="en"`}>${esc(t.length>260?t.slice(0,260)+"…":t)}${es?"":` <span class="note">(en inglés)</span>`}</li>`; };
  const li=xs=>xs.length?`<ul class="bul">${xs.slice(0,8).map(one).join("")}</ul>${xs.length>8?`<details class="dwhich"><summary>ver ${xs.length-8} más</summary><ul class="bul">${xs.slice(8).map(one).join("")}</ul></details>`:""}`:`<p class="empty">Ninguno.</p>`;
  const dw=a&&b&&b.palabras?(a.palabras/b.palabras-1)*100:NaN;
  return `<section class="card"><h2>Qué ha cambiado en los riesgos del 10-K</h2><p class="sub">Comparación automática del apartado de riesgos (Item 1A) entre el ${lk(a)} y el ${lk(b)}. Orientativa: compara los titulares de cada riesgo; un cambio de redacción puede aparecer como nuevo y eliminado.</p>
    <div class="kpis">
      ${kpi("Riesgos en el último 10-K",String(a.n_riesgos||"–"),`<span class="note">antes ${b.n_riesgos||"–"}</span>`)}
      ${kpi("Nuevos",String(K.n_nuevos),"")}
      ${kpi("Eliminados o reescritos",String(K.n_eliminados),"")}
      ${kpi("Extensión del apartado",fin(dw)?(dw>=0?"+":"")+nf(dw,0)+"%":"–",`<span class="note">${nf(a.palabras,0)} palabras</span>`)}
    </div>
    <div class="g2"><div><h3>Nuevos en el último 10-K</h3>${li(K.nuevos||[])}</div><div><h3>Ya no aparecen (o se han reescrito)</h3>${li(K.eliminados||[])}</div></div>
    <p class="note">Titulares traducidos al español; pasa el ratón por encima para ver el original en inglés. Si alguno nuevo es relevante, añádelo al registro de abajo.</p></section>`;
}
function seguimientosHtml(){
  const S=cur._data&&cur._data.seguimientos; if(!S||!S.length) return "";
  const PILL={cierre:["up","Posible cierre"],cancelacion:["down","Posible cancelación"],riesgo:["down","Señal de riesgo"],mencion:["","Mención"],sin_cambios:["","Sin cambios"]};
  const pill=k=>{const [c,t]=PILL[k]||PILL.mencion; return `<span class="pill ${c}">${t}</span>`;};
  return S.map(s=>{ const H=s.hallazgos||[], e=s.estado||{};
    const rows=H.slice(0,12).map(h=>`<tr><td><a href="${esc(h.url||"#")}" target="_blank" rel="noopener" style="color:inherit">${esc(fecha(h.fecha))}</a></td><td style="text-align:left;font-family:var(--f-body)">${esc(h.fuente||"")}</td><td style="text-align:left">${pill(h.senal)}</td><td style="text-align:left;font-family:var(--f-body);white-space:normal;min-width:260px" lang="en">${esc((h.texto||"").slice(0,420))}</td></tr>`).join("");
    const fo=(s.fuentes_oficiales||[]).map(f=>`<a href="${esc(f.u)}" target="_blank" rel="noopener">${esc(f.t)}</a>`).join(" · ");
    return `<section class="card"><h2>Seguimiento · ${esc(s.titulo)}</h2><p class="sub">${esc(s.descripcion||"")}</p>
    <div class="kpis">${kpi("Estado",esc(e.texto||"–"),pill(e.codigo))}${kpi("Menciones encontradas",String(H.length),`<span class="note">desde ${esc(fecha(s.desde))}</span>`)}${kpi("Documentos SEC leídos",String((s.documentos_leidos||[]).length),`<span class="note">revisado ${esc(fecha(s.revisado))}</span>`)}</div>
    ${H.length?`<div class="scroll"><table><thead><tr><th>Fecha</th><th style="text-align:left">Fuente</th><th style="text-align:left">Señal</th><th style="text-align:left">Fragmento (original)</th></tr></thead><tbody>${rows}</tbody></table></div>`:`<p class="empty">Aún no hay menciones en los documentos de la SEC ni en las noticias desde ${esc(fecha(s.desde))}.</p>`}
    <p class="note">El robot lee cada noche los 8-K, 10-Q y 10-K nuevos y las noticias de la compañía. La señal es automática y orientativa: confirma siempre en el documento.${fo?" Referencias: "+fo+".":""}</p></section>`; }).join("");
}
R.risk=()=>{
  const rs=cur.risks.map((r,i)=>({...r,i0:i,sv:(+r.p)*(+r.i)})); const s=scorecard(cur);
  const sorted=rs.slice().sort((a,b)=>b.sv-a.sv);
  const num=new Map(sorted.map((r,k)=>[r.i0,k+1]));
  let grid=""; for(let p=5;p>=1;p--){ grid+=p===5?`<div class="yl" style="grid-row:1/6">Probabilidad →</div>`:"";
    for(let im=1;im<=5;im++){const sv=sevOf(p*im); const dots=rs.filter(r=>+r.p===p&&+r.i===im).map(r=>`<span class="rdot" title="${esc(r.n)}">${num.get(r.i0)}</span>`).join("");
      grid+=`<div class="cell" style="background:color-mix(in srgb,var(${sv.c}) ${18+p*im}%,var(--surface))">${dots}</div>`;}}
  grid+=`<div></div>${[1,2,3,4,5].map(x=>`<div class="xl">${x}</div>`).join("")}`;
  const counts=SEV.map(x=>({...x,k:rs.filter(r=>sevOf(r.sv)===x).length}));
  return `
  <div class="kpis">
    ${kpi("Riesgos analizados",String(rs.length),"",true)}
    ${kpi("Severidad media",nf(s.riskAvg,1)+" / 25",`<span class="sev" style="background:color-mix(in srgb,var(${sevOf(s.riskAvg).c}) 30%,transparent)"><i style="background:var(${sevOf(s.riskAvg).c})"></i>${sevOf(s.riskAvg).n}</span>`)}
    ${kpi("Altos o críticos",String(counts[2].k+counts[3].k))}
    ${kpi("Puntuación de riesgo",nf(s.dims[4].s,1)+" / 5",`<span class="note">5 = poco riesgo</span>`)}
  </div>
  ${finRiskHtml()}
  <div class="g2">
    <section class="card"><h2>Mapa de riesgos</h2><p class="sub">Eje vertical: probabilidad. Eje horizontal: impacto. Cada número es un riesgo de la tabla.</p>
      <div class="matrix">${grid}</div><div class="xl note" style="text-align:center">Impacto →</div>
      <div class="legendrow">${SEV.map(x=>`<span><i style="background:var(${x.c})"></i>${x.n} (≤${x.max})</span>`).join("")}</div>
    </section>
    <section class="card"><h2>Riesgos por categoría</h2><p class="sub">Severidad acumulada (probabilidad × impacto).</p><div class="cv h240"><canvas id="ch_rk_cat" role="img" aria-label="Severidad por categoría"></canvas></div>
      <h3>Riesgos por nivel de severidad</h3><div class="cv h200"><canvas id="ch_rk_sev" role="img" aria-label="Número de riesgos por severidad"></canvas></div></section>
  </div>
  ${seguimientosHtml()}
  ${risk10kHtml()}
  <section class="card"><h2>Registro de riesgos</h2><p class="sub">Ordenados de mayor a menor severidad.</p>
    <div class="scroll"><table><thead><tr><th>#</th><th style="text-align:left">Riesgo</th><th style="text-align:left">Categoría</th><th>Prob.</th><th>Impacto</th><th>Severidad</th><th style="text-align:left">Evidencia</th>${EDIT?"<th></th>":""}</tr></thead><tbody>
    ${sorted.map(r=>{const sv=sevOf(r.sv);const i=r.i0;return `<tr><td>${num.get(i)}</td><td style="text-align:left;font-family:var(--f-body);white-space:normal;min-width:160px">${EDIT?ln(`risks.${i}.n`):esc(r.n)}</td>
      <td style="text-align:left;font-family:var(--f-body)">${EDIT?ln(`risks.${i}.cat`):esc(r.cat)}</td><td>${EDIT?nm(`risks.${i}.p`):r.p}</td><td>${EDIT?nm(`risks.${i}.i`):r.i}</td>
      <td><span class="sev" style="background:color-mix(in srgb,var(${sv.c}) 28%,transparent)"><i style="background:var(${sv.c})"></i>${sv.n} · ${r.sv}</span></td>
      <td style="text-align:left;font-family:var(--f-body);white-space:normal;min-width:220px;color:var(--ink2)">${EDIT?ln(`risks.${i}.note`):esc(r.note)}</td>${EDIT?`<td>${del("risks",i)}</td>`:""}</tr>`;}).join("")}
    </tbody></table></div>
    ${add("risks","risks","Añadir riesgo")}
    ${EDIT?`<p class="note">Probabilidad e impacto: números enteros de 1 a 5. El orden se actualiza al salir de la pestaña.</p>`:""}
  </section>`;
};

/* ---------- Valoración ---------- */
R.valuation=()=>{
  const P=cur._data&&cur._data.precio, RO={price:P,lo52:P,hi52:P,cMean:"m",cLow:"m",cHigh:"m"}, bad=contradictions(cur);
  const F=(k,l,u,st)=>{ const lab=`<label for="v_${k}">${l}${u?`<span class="u">${u}</span>`:""}</label>`;
    if(k in RO){ const p=RO[k]==="m"?{manual:true,fecha:(cur._manual||{}).fecha,fuente:(cur._manual||{}).fuente||"Introducido a mano"}:RO[k];
      return lab+`<input type="number" id="v_${k}" class="ro" readonly tabindex="-1" value="${fin(cur.v[k])?cur.v[k]:""}" title="${RO[k]==="m"?"Se edita en manual/"+esc(cur._t)+".json":"Dato automático"}"><div class="fieldsrc">${srcTag(p)}</div>`; }
    let hint=""; if(MODEL_SEC.some(x=>x[0]===k)){ const s=cur.sec[k], w=bad.some(x=>x.campo===k&&x.nivel==="aviso"), dec=k==="shares"?1:0;
      const adj=(cur._adj&&cur._adj[k])||[];
      hint=`<div class="fieldsrc ${w?"bad":""}">${cur._auto[k]?(adj.length?`SEC ${nf(s.m,dec)} M ${adj.map(a=>`${a.delta>0?"+":"−"} ${nf(Math.abs(a.delta),dec)} M <span title="${esc(a.porque||"")}">(hechos posteriores${a.fuente&&a.fuente.u?`: <a href="${esc(a.fuente.u)}" target="_blank" rel="noopener">${esc(a.fuente.t||"fuente")}</a>`:""})</span>`).join(" ")}`:"Dato de la SEC"):`SEC: ${s&&fin(s.m)?nf(s.m,dec)+" M":"–"}`} ${srcTag(s&&s.p)}${!cur._auto[k]&&s&&fin(s.m)&&Math.abs(cur.v[k]-s.m)>=0.5?` <button type="button" class="add" data-usesec="${k}">Usar dato SEC</button>`:""}</div>`; }
    return lab+`<input type="number" id="v_${k}" step="${st||"any"}" data-k="num" data-p="v.${k}" value="${fin(cur.v[k])?cur.v[k]:""}">`+hint; };
  const v=cur.v;
  const ovr=MODEL_SEC.some(([k])=>!cur._auto[k])||bad.some(x=>x.codigo==="contradiccion");
  const N=(k,st,lab)=>`<input type="number" id="v_${k}" step="${st}" data-k="num" data-p="v.${k}" value="${fin(v[k])?v[k]:""}" aria-label="${esc(lab)}">`;
  const sub=(t,inp)=>`<label class="note" style="display:flex;flex-direction:column;gap:2px;min-width:0">${t}${inp}</label>`;
  const more=(id,rows)=>`<details class="asmore" data-more="${id}"${ASMORE.has(id)?" open":""}><summary><span class="lm">Ver más</span><span class="ll">Ver menos</span></summary>${rows}</details>`;
  const mrow=(lab,id)=>`<div class="asrow"><span class="eyebrow">${lab}</span><div id="${id}" class="asctx"></div></div>`;
  const card=(id,title,inf,what,inputs)=>`<div class="ascard"><div class="ashead"><h3>${title}${info(inf)}</h3><span class="asverdict" id="ver_${id}"></span></div>
    <p class="aswhat">${what}</p><div class="asinputs">${inputs}</div>
    <div class="asline" id="sum_${id}"></div>
    ${more(id,mrow("Cómo se calcula","fx_"+id)+mrow("Con qué compararlo","ctx_"+id)+mrow("Qué pasa si lo cambias","eff_"+id))}</div>`;
  const drow=(id,title,what,inputs)=>`<div class="drow2"><div class="dname"><b>${title}</b> <span id="ver_${id}"></span><p>${what}</p></div><div class="dinp">${inputs}</div>
    <div><div class="asline" id="sum_${id}"></div>${more(id,mrow("Referencia real","ref_"+id)+mrow("Qué pasa si lo cambias","eff_"+id))}</div></div>`;
  const dgroup=(t,note,body)=>`<div class="dgroup"><h3>${t}</h3><p class="note">${note}</p>${body}</div>`;
  return `<div id="valTop" style="display:flex;flex-direction:column;gap:16px"></div>
  <div class="valout" id="valOut"></div>
  <div id="valBottom"></div>
  <section class="card" id="valIn" style="--tc:var(--c4)"><h2>Supuestos del modelo: qué supones y qué implica</h2>
    <p class="sub">El DCF solo es tan bueno como sus supuestos. Cada uno muestra en una línea cómo se compara con la realidad; en «Ver más» tienes la fórmula con tus números, la referencia y el efecto de cambiarlo. Todo se recalcula al momento.</p>
    <div class="assum" id="asSum"></div>
    <details class="box" id="keyAs"${lsGet("valorador.supclave")==="1"?" open":""}><summary><span>Supuestos clave <span class="note" style="font-weight:400">· crecimiento, margen, WACC y valor terminal</span></span></summary>
    <div class="asgrid" style="padding:0 14px 14px">
      ${card("g","Crecimiento de los ingresos","crec_modelo","Cuánto crecen las ventas cada año. Es el motor del modelo.",
        `<div class="g5" style="grid-column:auto">${[0,1,2,3,4].map(i=>`<div><span>${v.year0+i+1}</span><input type="number" step="0.5" data-k="num" data-p="v.g.${i}" value="${v.g[i]}" aria-label="Crecimiento ${v.year0+i+1}"></div>`).join("")}</div>`)}
      ${card("m","Margen EBITDA","margen_modelo","Qué parte de cada dólar vendido queda como beneficio de explotación.",
        `<div class="as2">${sub(`Año ${v.year0+1} (%)`,N("m1",0.5,"Margen EBITDA año 1"))}${sub(`Año ${v.year0+5} (%)`,N("m5",0.5,"Margen EBITDA año 5"))}</div>`)}
      ${card("w","WACC (tasa de descuento)","wacc","La rentabilidad que exiges. Cuanto más alta, menos vale hoy un dólar futuro.",
        `<div class="as2">${sub("WACC (%)",N("wacc",0.25,"WACC"))}<span></span></div>`)}
      ${card("t","Valor terminal","g_terminal","Lo que vale la empresa a partir del año 5, resumido en una cifra.",
        `<div class="seg" role="group" aria-label="Método de valor terminal" style="margin-bottom:6px">${[["gordon","Crec. perpetuo"],["exit","Múltiplo"],["blend","Media"]].map(([k,l])=>`<button type="button" data-m="${k}" aria-pressed="${v.method===k}">${l}</button>`).join("")}</div>
         <div class="as2">${v.method!=="exit"?sub(`Crecimiento perpetuo (%)`,N("tg",0.25,"Crecimiento perpetuo")):""}${v.method!=="gordon"?sub(`Múltiplo de salida (x EBITDA)`,N("exit",0.5,"Múltiplo de salida")):""}</div>`)}
    </div>
    </details>
    <details class="box" style="margin-top:14px" id="detAs"><summary><span>Supuestos detallados <span class="note" style="font-weight:400">· punto de partida, del EBITDA a la caja, escenarios y múltiplos objetivo</span></span></summary>
      ${dgroup("Punto de partida","De qué ventas arranca la proyección. Si el año base se queda antiguo, todo el modelo arrastra el desfase.",
        drow("rev","Ingresos del año base","La cifra sobre la que se aplica el crecimiento del año 1.",`${sub("Ingresos (M)",N("rev0",1,"Ingresos año base"))}${sub("Año base",N("year0",1,"Año base"))}`))}
      ${dgroup("Del EBITDA al flujo de caja libre","El EBITDA no es caja: hay que restar impuestos, inversiones y lo que se queda atrapado en el circulante. Estos supuestos deciden cuánto del EBITDA llega al accionista.",
        drow("da","Amortizaciones","Desgaste de los activos (% de ventas). No son salida de caja, pero reducen el beneficio sobre el que se pagan impuestos.",`${sub("Año 1 (%)",N("da",0.1,"Amortizaciones año 1"))}${sub("Año 5 (%)",N("da5",0.1,"Amortizaciones año 5"))}`)+
        drow("sbc","Pago en acciones","Sueldos pagados con acciones (% de ventas). El modelo lo trata como un coste real, porque diluye al accionista.",sub("% de ventas",N("sbc",0.1,"Pago en acciones")))+
        drow("capex","Capex (inversión)","Lo que la empresa gasta en centros de datos, equipos o instalaciones (% de ventas). Es la partida que más separa el EBITDA de la caja.",`${sub("Año 1 (%)",N("capex",0.1,"Capex año 1"))}${sub("Año 5 (%)",N("capex5",0.1,"Capex año 5"))}`)+
        drow("nwc","Capital circulante","Qué parte de cada dólar de ventas nuevas queda inmovilizada en clientes e inventario (en % del aumento de ventas).",sub("% del aumento de ventas",N("nwc",1,"Circulante")))+
        drow("tax","Tipo impositivo","Porcentaje del beneficio operativo que se paga en impuestos.",sub("%",N("tax",0.5,"Tipo impositivo"))))}
      ${dgroup("Escenarios","El caso base es una apuesta. Los escenarios mueven crecimiento y margen arriba y abajo y les dan una probabilidad: el «valor ponderado» de arriba es su media.",
        `<div class="scroll"><table class="scnres"><thead><tr><th style="text-align:left">Escenario</th><th>Δ crecimiento (pp/año)</th><th>Δ margen (pp)</th><th>Probabilidad (%)</th><th>Valor por acción</th><th>Frente a cotización</th></tr></thead><tbody>
        ${v.scn.map((c,i)=>`<tr><td style="text-align:left;font-family:var(--f-body)">${esc(c.n)}</td><td><input type="number" step="1" data-k="num" data-p="v.scn.${i}.dg" value="${c.dg}" aria-label="${esc(c.n)}: cambio de crecimiento"></td><td><input type="number" step="0.5" data-k="num" data-p="v.scn.${i}.dm" value="${c.dm}" aria-label="${esc(c.n)}: cambio de margen"></td><td><input type="number" step="5" data-k="num" data-p="v.scn.${i}.p" value="${c.p}" aria-label="${esc(c.n)}: probabilidad"></td><td id="scv_${i}"></td><td id="scu_${i}"></td></tr>`).join("")}
        </tbody></table></div><div class="asctx" id="ctx_scn" style="margin-top:6px"></div>`)}
      ${dgroup("Múltiplos objetivo","Una segunda opinión al DCF: a qué múltiplo crees que debería cotizar. Alimentan las barras «PER objetivo» y «EV/EBITDA objetivo» del rango por método.",
        drow("eps","BPA próximos 12 meses","Beneficio por acción que esperas para el próximo año.",sub("USD por acción",N("eps",0.01,"BPA próximos 12 meses")))+
        drow("pe","PER objetivo","Cuántas veces el beneficio pagarías por la acción.",sub("veces (x)",N("pe",0.5,"PER objetivo")))+
        drow("evm","EV/EBITDA objetivo","Cuántas veces el EBITDA del año 1 pagarías por la empresa entera (incluida la deuda).",sub("veces (x)",N("evm",0.5,"EV/EBITDA objetivo"))))}
    </details>
    <details class="box" style="margin-top:14px" id="detBal"${lsGet("valorador.balance")==="1"?" open":""}><summary><span>Datos de mercado y balance <span class="note" style="font-weight:400">· cotización, caja, inversiones, participaciones, deuda y fondo de maniobra (SEC)</span></span></summary>
      <div class="mktline" style="margin:0 14px 14px"><div class="eyebrow">Lo que entra en el valor por acción</div>
        <div>Cotización <b class="num">${money(v.price)}</b> ${srcTag(P)} · acciones <b class="num">${nf(v.shares,1)} M</b> · caja <b class="num">${nf(v.cash)}</b> · deuda <b class="num">${nf(v.debt)}</b>${v.inv>0?` · participaciones <b class="num">${nf(v.inv)}</b>`:""}${v.pref>0?` · preferentes <b class="num">${nf(v.pref)}</b>`:""} ${MODEL_SEC.every(([k])=>cur._auto[k]||!fin(v[k]))?(Object.keys(cur._adj||{}).length?"(SEC + hechos posteriores)":"(SEC)"):"(con ajustes tuyos)"}</div>
        <details${ovr?" open":""}><summary class="note" style="cursor:pointer">Ajustar acciones, caja o deuda</summary><div class="fields detgrid" style="padding:6px 0 0">${F("shares","Acciones diluidas","M",0.1)}${F("cash","Caja","M",1)}${F("debt","Deuda financiera","M",1)}${F("inv","Participaciones fuera de la caja","M",1)}${F("pref","Acciones preferentes","M",1)}</div>
          <p class="note" style="margin:8px 0 0">${invNote(v)}</p></details>
      </div>
      <div style="margin:0 14px 14px">${balHtml(cur)}</div>
    </details>
    <div class="ascomment" style="margin-top:14px"><label for="v_comentario"><b>Comentario de los supuestos</b> <span class="note" style="font-weight:400">· por qué pusiste cada supuesto y qué dato te haría cambiarlo. Se guarda con el análisis.</span></label>
      <textarea id="v_comentario" data-p="v.comentario" rows="6" style="margin-top:6px" placeholder="Ej.: Margen final 31% por la robótica y el peso de AWS; revisar con el margen de Norteamérica de cada 10-Q. Capex 13% en 2031: pendiente de la guía de capex 2027 (4T, febrero).">${esc(v.comentario||"")}</textarea></div>
  </section>`;
};
/* Explica cómo entran participaciones y preferentes en el valor del accionista */
/* Desglose del balance en los últimos cierres trimestrales: liquidez, participaciones, deuda y
   fondo de maniobra. Todo de la SEC (companyfacts; acciones cotizadas y nombres, del XBRL completo). */
function balHtml(c){
  const d=c._data; if(!d||!d.balance) return `<p class="empty">Todavía no hay datos de balance.</p>`;
  const B=d.balance, R=d.resultados||{}, CA=d.cartera||null;
  const hist=k=>((B[k]&&B[k].historico)||[]).filter(p=>fin(p.valor));
  const dates=[...new Set(hist("caja").map(p=>p.periodo_fin))].sort().slice(-5);
  if(!dates.length) return `<p class="empty">Sin saldos de balance recientes.</p>`;
  const near=(arr,iso)=>arr.find(p=>Math.abs(Date.parse(p.periodo_fin)-Date.parse(iso))<=8*864e5);
  const at=(k,iso)=>{ const p=near(hist(k),iso); return p?p.valor/M6:null; };
  const flowAt=(k,iso)=>{ const p=near(((R[k]&&R[k].trimestral)||[]).filter(x=>fin(x.valor)),iso); return p?p.valor/M6:null; };
  const CH=CA?(CA.historico&&CA.historico.length?CA.historico:[CA]):[];
  const cartP=iso=>near(CH.map(x=>({...x,periodo_fin:x.fecha})),iso);
  const cartAt=(t,iso)=>{ const x=cartP(iso), T=x&&x.totales||{};
    if(t==="cotizada_corto"){ if(T.cotizada_corto) return T.cotizada_corto.valor/M6; if(T.cotizada) return (T.cotizada.valor-(T.cotizada_largo?T.cotizada_largo.valor:0))/M6; return null; }
    return T[t]?T[t].valor/M6:null; };
  const cartSrc=t=>{ const x=CA, T=x&&x.totales||{}, k=t==="cotizada_corto"?(T.cotizada_corto?"cotizada_corto":"cotizada"):t;
    return T[k]?{fuente:x.fuente,formulario:x.formulario,fecha_presentacion:x.fecha_presentacion,url:x.url,etiqueta:T[k].etiqueta,periodo_fin:x.fecha}:null; };
  /* participaciones que la compañía identifica por nombre, con su valor en cada cierre */
  const named=pref=>{ const m=new Map(); CH.forEach(x=>(x.detalle||[]).forEach(d=>{ if(d.tipo.startsWith(pref)&&!m.has(d.nombre)) m.set(d.nombre,d); }));
    return [...m.values()].map(d0=>({n:d0.nombre,i:2,d:d0.tipo==="cotizada_largo"?"cotizada a largo plazo":d0.tipo==="metodo_participacion"?"método de la participación":"",
      f:iso=>{ const x=cartP(iso), y=x&&(x.detalle||[]).find(d=>d.nombre===d0.nombre&&d.tipo===d0.tipo); return y?y.valor/M6:null; },s:cartSrc(d0.tipo.startsWith("cotizada")?"cotizada_corto":d0.tipo)})); };
  const namedCot0=named("cotizada"), shortCot=dates.some(iso=>fin(cartAt("cotizada_corto",iso)));
  const namedCot=namedCot0.length?[...namedCot0,{n:"otras, sin nombre",i:2,s:cartSrc("cotizada_corto"),f:iso=>{ const tot=(fin(cartAt("cotizada_corto",iso))?cartAt("cotizada_corto",iso):0)+(fin(cartAt("cotizada_largo",iso))?cartAt("cotizada_largo",iso):0);
    const sum=namedCot0.reduce((a,r)=>a+(fin(r.f(iso))?r.f(iso):0),0); return sum>0&&tot-sum>0.5?tot-sum:null; }}]:[];
  const last=k=>{ const h=hist(k); return h.length?h.at(-1):null; };
  const lastF=k=>((R[k]&&R[k].trimestral)||[]).filter(x=>fin(x.valor)).at(-1)||null;
  const ratio=(a,b)=>fin(a)&&fin(b)&&b!==0?a/b:null;
  const coste=iso=>{ const v=at("participaciones",iso), u=at("participaciones_subidas",iso), dn=at("participaciones_bajadas",iso); return fin(v)&&fin(u)?v-u+(fin(dn)?dn:0):null; };
  const rows=[
    {g:"Liquidez",n:"Lo que puede usar ya: dinero y activos financieros que se venden en días."},
    {n:"Efectivo y equivalentes",f:iso=>at("efectivo",iso),s:last("efectivo")},
    {n:"Inversiones financieras a corto",d:"bonos, depósitos y acciones cotizadas",f:iso=>at("inversiones_corto",iso),s:last("inversiones_corto")},
    {n:"de ellas, acciones cotizadas",i:1,f:iso=>cartAt("cotizada_corto",iso),s:cartSrc("cotizada_corto"),d:"a valor de mercado"},
    ...(shortCot?namedCot:[]),
    {n:"Caja e inversiones a corto",b:1,m:"en el modelo",f:iso=>at("caja",iso),s:last("caja")},
    {g:"Participaciones a largo plazo",n:"Acciones de otras empresas que no están en la caja ni en los flujos del DCF."},
    {n:"Participaciones fuera de la caja",b:1,m:"en el modelo, menos impuesto latente",d:"no cotizadas y, si las hay, cotizadas a largo plazo",f:iso=>at("participaciones",iso),s:last("participaciones")},
    ...named("no_cotizada"),
    {n:"acciones cotizadas a largo plazo",i:1,d:"p. ej. una participada que ya ha salido a bolsa",f:iso=>{const a=at("cotizadas_largo",iso);return fin(a)?a:cartAt("cotizada_largo",iso);},s:last("cotizadas_largo")||cartSrc("cotizada_largo")},
    ...(shortCot?[]:namedCot),
    {n:"coste de compra",i:1,d:"valor contable − revalorización + deterioros",f:coste},
    {n:"revalorización acumulada",i:1,f:iso=>at("participaciones_subidas",iso),s:last("participaciones_subidas")},
    {n:"deterioros acumulados",i:1,f:iso=>{const x=at("participaciones_bajadas",iso);return fin(x)?-x:null;},s:last("participaciones_bajadas")},
    {n:"Participaciones por el método de la participación",d:"influencia significativa; su resultado ya va en la cuenta de resultados",f:iso=>cartAt("metodo_participacion",iso),s:cartSrc("metodo_participacion")},
    {n:"Ganancias o pérdidas de las participaciones",d:"del trimestre, con la etiqueta estándar de la SEC; algunas compañías anotan las de las no cotizadas en otra partida",f:iso=>flowAt("ganancias_inversiones",iso),s:lastF("ganancias_inversiones")},
    {g:"Deuda",n:"Lo que debe a bancos y bonistas, y lo que pertenece a otros inversores."},
    {n:"Deuda a corto plazo",d:"vence en menos de un año",f:iso=>at("deuda_corto",iso),s:last("deuda_corto")},
    {n:"Deuda financiera total",b:1,m:"en el modelo",f:iso=>at("deuda",iso),s:last("deuda")},
    {n:"Acciones preferentes",m:"en el modelo",f:iso=>at("preferentes",iso),s:last("preferentes")},
    {n:"Caja neta (+) o deuda neta (−)",b:1,f:iso=>{const a=at("caja",iso),b=at("deuda",iso);return fin(a)&&fin(b)?a-b:null;}},
    {g:"Fondo de maniobra",n:"Activo corriente menos pasivo corriente: lo que le queda para operar si pagara hoy todo lo que vence en un año."},
    {n:"Activo corriente",f:iso=>at("activo_corriente",iso),s:last("activo_corriente")},
    {n:"Pasivo corriente",f:iso=>at("pasivo_corriente",iso),s:last("pasivo_corriente")},
    {n:"Fondo de maniobra",b:1,f:iso=>{const a=at("activo_corriente",iso),b=at("pasivo_corriente",iso);return fin(a)&&fin(b)?a-b:null;}},
    {n:"Liquidez (activo / pasivo corriente)",u:"x",f:iso=>ratio(at("activo_corriente",iso),at("pasivo_corriente",iso))},
    {n:"Caja e inversiones sobre el activo corriente",u:"%",f:iso=>{const r=ratio(at("caja",iso),at("activo_corriente",iso));return fin(r)?r*100:null;}},
  ];
  const fmt=(x,u)=>!fin(x)?"–":u==="x"?nf(x,2)+"x":u==="%"?pct(x,0):nf(x);
  let html=`<div class="scroll"><table class="baltab"><thead><tr><th style="text-align:left">${esc(ccy())} M</th>${dates.map(iso=>`<th>${fecha(iso)}</th>`).join("")}<th style="text-align:left">Fuente</th></tr></thead><tbody>`;
  let pendingG=null;
  rows.forEach(r=>{
    if(r.g){ pendingG=r; return; }
    const vals=dates.map(iso=>r.f(iso));
    if(!vals.some(fin)) return;
    if(pendingG){ html+=`<tr class="balg"><td colspan="${dates.length+2}"><b>${pendingG.g}</b> <span class="note">· ${pendingG.n}</span></td></tr>`; pendingG=null; }
    html+=`<tr class="${r.b?"em":""}"><td style="text-align:left;white-space:normal;${r.i?`padding-left:${r.i*18+4}px`:""}">${r.i===2?"– ":r.i?"· ":""}${esc(r.n)}${r.m?` <span class="pill mid" style="font-size:10px">${esc(r.m)}</span>`:""}${r.d?`<div class="note">${esc(r.d)}</div>`:""}</td>${vals.map(x=>`<td>${fmt(x,r.u)}</td>`).join("")}<td style="text-align:left">${r.s?srcTag(r.s):'<span class="note">cálculo</span>'}</td></tr>`;
  });
  html+=`</tbody></table></div>`;
  const gt=R.ganancias_inversiones&&R.ganancias_inversiones.ttm;
  if(gt&&fin(gt.valor)) html+=`<p class="note" style="margin:6px 0 0">Ganancias o pérdidas de las participaciones en los últimos 12 meses: <b class="num">${nf(gt.valor/M6)} M</b> ${srcTag(gt)}. Son en su mayoría revalorizaciones contables, sin entrada de caja hasta que se venden.</p>`;
  return html;
}
function invNote(v){
  const t=[];
  if(v.inv>0){ const tax=v.inv-invNet(v);
    t.push(`<b>Participaciones fuera de la caja</b>: acciones de empresas no cotizadas (valor contable que publica la SEC) y, si las hay, cotizadas a largo plazo. No están en la caja ni en los flujos del DCF, así que se suman aparte`+
      (fin(v.invGain)&&v.invGain>0?`, menos el impuesto que se pagaría al venderlas: ${pct(TAX_LATENTE,0)} (tipo federal) de su revalorización acumulada (${nf(v.invGain)} M) = ${nf(tax)} M. Suman <b>${nf(invNet(v))} M</b>.`
        :`. La SEC no publica su revalorización acumulada, así que no se descuenta impuesto latente: si valen mucho más de lo que costaron, ajusta la cifra a mano.`)); }
  if(v.pref>0) t.push(`<b>Preferentes</b>: pertenecen a otros inversores (o se convertirán en acciones nuevas), así que se restan como la deuda.`);
  if(!t.length) t.push("Las participaciones en no cotizadas y las acciones preferentes se toman de la SEC; esta compañía no tiene o no son relevantes.");
  t.push("Las acciones cotizadas que tenga la compañía ya van dentro de la caja.");
  return t.join(" ");
}
function valOutHtml(){
  const s=cur.v, vz=valuation(cur);
  if(!(s.shares>0&&s.price>0)) return `<p class="warn">Introduce cotización y número de acciones mayores que cero.</p>`;
  if(!vz.ok) return `<p class="warn">El WACC debe ser mayor que el crecimiento perpetuo para usar Gordon. Sube el WACC, baja el crecimiento o cambia a múltiplo de salida.</p>`;
  const base=vz.base, sc=vz.sc, Y=base.yrs, y1=Y[0], mcap=s.price*s.shares, netDebt=netDebtV(s), evNow=mcap+netDebt;
  const row=(lbl,fn,cls="")=>`<tr class="${cls}"><td>${lbl}</td>${Y.map(y=>`<td>${fn(y)}</td>`).join("")}</tr>`;
  const useExit=s.method==="exit", ws=[-2,-1,0,1,2].map(d=>s.wacc+d), cs=useExit?[-4,-2,0,2,4].map(d=>s.exit+d):[-1,-.5,0,.5,1].map(d=>s.tg+d);
  let sens=`<thead><tr><th>WACC</th>${cs.map(c=>`<th>${useExit?nf(c,1)+"x":pct(c,2)}</th>`).join("")}</tr></thead><tbody>`;
  ws.forEach(w=>{sens+=`<tr><td>${pct(w,2)}</td>`+cs.map(c=>{const ok=useExit||w>c; const val=ok?dcf(s,useExit?{wacc:w,exit:c}:{wacc:w,tg:c}).ps:NaN; const u=val/s.price-1;
    const tint=!fin(u)?"":u>=0?`color-mix(in srgb,var(--c1) ${Math.min(55,8+u*90)}%,transparent)`:`color-mix(in srgb,var(--c8) ${Math.min(55,8-u*90)}%,transparent)`;
    return `<td class="${w===s.wacc&&c===(useExit?s.exit:s.tg)?"c":""}" style="background:${tint}">${fin(val)?nf(val,0):"–"}</td>`;}).join("")+"</tr>";});
  return `
  <div class="kpis">
    ${kpi("Valor ponderado",money(sc.w),upPill(sc.w,s.price),true)}
    ${kpi("DCF caso base",money(base.ps),upPill(base.ps,s.price))}
    ${kpi("Crecimiento implícito",fin(vz.ig)?pct(vz.ig)+" / año":"fuera de rango",`<span class="note">el que descuenta la cotización</span>`)}
    ${kpi("Cotización",money(s.price),`<span class="note">Cap. ${big(mcap)} · EV ${big(evNow)}</span>`)}
  </div>
  <section class="card"><h2>Rango de valoración por método</h2><p class="sub">La línea discontinua es la cotización. DCF: ±1 pp de WACC y ±0,5 pp de crecimiento perpetuo. Múltiplos: ±15% sobre el objetivo.</p>
    <div class="ff" id="ff"></div><div class="ffaxis" id="ffaxis"></div></section>
  <div class="g2">
    <section class="card"><h2>Escenarios</h2><p class="sub">Valor por acción de cada escenario frente a la cotización.${Math.abs(sc.tp-100)>0.01?` <span class="warn">Las probabilidades suman ${nf(sc.tp,0)}%; se reescalan a 100.</span>`:""}</p><div class="cv h240"><canvas id="ch_vl_scn" role="img" aria-label="Valor por escenario"></canvas></div></section>
    <section class="card"><h2>Del flujo de caja al valor por acción</h2><p class="sub">Puente de valor, ${finScale().u}</p><div class="cv h240"><canvas id="ch_vl_bridge" role="img" aria-label="Puente de valor"></canvas></div></section>
  </div>
  <section class="card"><h2>Proyección del caso base</h2><p class="sub">Flujo de caja libre no apalancado. El pago en acciones se trata como coste real.</p>
    <div class="cv h240"><canvas id="ch_vl_fcf" role="img" aria-label="FCF proyectado y valor presente"></canvas></div>
    <div class="scroll"><table><thead><tr><th>${esc(ccy())} M</th>${Y.map(y=>`<th>${y.year}e</th>`).join("")}</tr></thead><tbody>
    ${row("Ingresos",y=>nf(y.rev),"em")}${row("Crecimiento",y=>pct(y.g*100))}${row("EBITDA",y=>nf(y.ebitda))}${row("Margen EBITDA",y=>pct(y.m*100))}
    ${row("− Amortizaciones",y=>nf(-y.da))}${row("− Pago en acciones",y=>nf(-y.sbc))}${row("EBIT",y=>nf(y.ebit))}${row("− Impuestos",y=>nf(-y.tax))}
    ${row("− Capex",y=>nf(-y.capex))}${row("− Δ Circulante",y=>nf(-y.dnwc))}${row("FCF no apalancado",y=>nf(y.fcf),"em")}${row("Valor presente",y=>nf(y.pv))}</tbody></table></div>
    <p class="note">VP de los flujos ${nf(base.pv)} + VP del valor terminal ${nf(base.pvTV)} (${pct(base.tvShare*100,0)} del total) = EV ${nf(base.ev)}; + caja ${nf(s.cash)} − deuda ${nf(s.debt)}${invNet(s)>0?` + participaciones ${nf(invNet(s))}`:""}${s.pref>0?` − preferentes ${nf(s.pref)}`:""} = capital ${nf(base.eq)} → <b>${money(base.ps)}</b> por acción. El valor terminal implica ${nf(base.impliedExit,1)}x EBITDA y un crecimiento perpetuo del ${pct(base.impliedG*100)}.</p>
  </section>
`;
}
function niceStep(r){const p=Math.pow(10,Math.floor(Math.log10(r)));const n=r/p;return (n<1.5?1:n<3?2:n<7?5:10)*p;}
function drawRanges(ffId,axId,rows,price){
  const ff=$(ffId), ax=$(axId); if(!ff||!ax) return;
  rows=rows.map(r=>(!fin(r.lo)||!fin(r.hi))&&fin(r.mid)?{...r,lo:r.mid*.995,hi:r.mid*1.005}:r).filter(r=>fin(r.lo)&&fin(r.hi)); if(!rows.length){ff.innerHTML='<p class="empty">Faltan datos para dibujar los rangos.</p>';ax.innerHTML="";return;}
  const all=rows.flatMap(r=>[r.lo,r.hi]).concat(fin(price)?[price]:[]);
  let mn=Math.min(...all), mx=Math.max(...all); const pad=(mx-mn)*.08||1; mn=Math.max(0,mn-pad); mx+=pad;
  const st=niceStep((mx-mn)/5); mn=Math.floor(mn/st)*st; mx=Math.ceil(mx/st)*st;
  const X=v=>(v-mn)/(mx-mn)*100;
  ff.innerHTML=rows.map(r=>{const right=X(r.hi)>84;
    return `<div class="ffrow"><div class="ffname">${r.n}</div><div class="fftrack">
    <div class="ffbar" style="left:${X(r.lo)}%;width:${Math.max(.8,X(r.hi)-X(r.lo))}%;background:${r.c}" title="${nf(r.lo,0)} – ${nf(r.hi,0)}"></div>
    <span class="ffval" style="${right?`left:calc(${X(r.lo)}% - 6px);transform:translateX(-100%)`:`left:calc(${X(r.hi)}% + 6px)`}">${fin(r.mid)?nf(r.mid,0):nf(r.lo,0)+"–"+nf(r.hi,0)}</span></div></div>`;}).join("")+
    (fin(price)?`<div class="ffover"><div class="pline" style="left:${X(price)}%"></div><span class="ptag" style="left:${X(price)}%">${nf(price,0)}</span></div>`:"");
  let h=""; for(let v=mn;v<=mx+1e-9;v+=st) h+=`<span style="left:${X(v)}%">${nf(v,0)}</span>`; ax.innerHTML=h;
}
function drawFootball(){
  const s=cur.v, vz=valuation(cur); if(!vz.ok||!$("ff")) return;
  const base=vz.base, y1=base.yrs[0], netDebt=netDebtV(s), useExit=s.method==="exit";
  const grid=[];[-1,0,1].forEach(dw=>[-.5,0,.5].forEach(dg=>{const o=useExit?{wacc:s.wacc+dw,exit:s.exit+dg*4}:{wacc:s.wacc+dw,tg:s.tg+dg};const v=dcf(s,o).ps;if(fin(v))grid.push(v);}));
  const peV=s.eps*s.pe, evV=(y1.ebitda*s.evm-netDebt)/s.shares, cat=CAT();
  const rows=[
    {n:"DCF (sensibilidad)",lo:Math.min(...grid),hi:Math.max(...grid),mid:base.ps,c:cat[0]},
    {n:"Escenarios",lo:Math.min(...vz.sc.out.map(c=>c.ps)),hi:Math.max(...vz.sc.out.map(c=>c.ps)),mid:vz.sc.w,c:cat[1]},
    {n:"PER objetivo",lo:peV*.85,hi:peV*1.15,mid:peV,c:cat[2]},
    {n:"EV/EBITDA objetivo",lo:evV*.85,hi:evV*1.15,mid:evV,c:cat[3]},
    {n:"Consenso analistas",lo:s.cLow,hi:s.cHigh,mid:s.cMean,c:cat[4]}
  ];
  drawRanges("ff","ffaxis",rows,s.price);
}
/* «Ver más» de cada supuesto: se recuerda cuál dejaste abierto mientras navegas */
const ASMORE=new Set();
document.addEventListener("input",e=>{ if(e.target&&e.target.id==="coBuscar") coFiltrar(e.target.value); });
document.addEventListener("toggle",e=>{ const d=e.target; if(d&&d.matches&&d.matches("details.asmore")){ const k=d.dataset.more; if(d.open) ASMORE.add(k); else ASMORE.delete(k); } },true);
/* ---------- referencia del WACC: CAPM con datos oficiales y de mercado ---------- */
let MKT;
function loadMkt(){ if(MKT!==undefined) return; MKT=null;
  Promise.all(["data/_mercado.json","manual/_mercado.json"].map(u=>fetch(u,{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({}))))
    .then(([a,b])=>{ MKT={bono:a.bono_10a||null,erp:fin(b.prima_riesgo)?b.prima_riesgo:4.5,erpSrc:b.fuente?"manual/_mercado.json":"referencia por defecto"}; if(TAB==="valuation") updateEffects(); }); }
function waccRef(){
  loadMkt(); if(!MKT) return null; const d=cur._data; if(!d) return {why:"sin datos automáticos"};
  if(!MKT.bono) return {why:"falta el bono a 10 años (se descarga cada noche)"};
  const beta=d.precio&&d.precio.beta; if(!fin(beta)) return {why:"Finnhub no da la beta de esta compañía todavía"};
  const rf=MKT.bono.valor, erp=MKT.erp, ke=rf+beta*erp;
  let m=null; try{ m=mctx(); }catch(e){}
  const E=m&&fin(m.mcap)?m.mcap:NaN, D=fin(cur.v.debt)?cur.v.debt:NaN;
  const it=d.resultados&&d.resultados.gastos_intereses&&d.resultados.gastos_intereses.ttm, I=it&&fin(it.valor)?it.valor/M6:NaN;
  let kd=fin(I)&&fin(D)&&D>0?I/D*100:NaN, kdNote="";
  if(!fin(kd)||kd<rf-1||kd>rf+6){ kd=rf+1.5; kdNote="(estimado: bono + 1,5 pp, porque el interés publicado no es representativo)"; } else kdNote="(gastos por intereses UDM / deuda)";
  const t=(fin(cur.v.tax)?cur.v.tax:21)/100, kdAt=kd*(1-t), wd=fin(E)&&fin(D)&&E+D>0?D/(E+D):0;
  return {E,D,t,rf,rfDate:MKT.bono.fecha,beta,erp,erpSrc:MKT.erpSrc==="manual/_mercado.json"?"Damodaran, editable en manual/_mercado.json":"referencia por defecto",ke,kd,kdAt,kdNote,wd,wacc:(1-wd)*ke+wd*kdAt};
}
function updateEffects(){
  const s=cur.v, vz=valuation(cur); if(!vz.ok||!$("valIn")) return; const b=vz.base.ps;
  const pc=v=>{ if(!fin(v)) return "–"; const d=(v/b-1)*100; if(Math.abs(d)<0.5) return "<b>≈0%</b>"; return `<b>${d>=0?"+":"−"}${nf(Math.abs(d),0)}%</b>`; };
  const set=(id,h)=>{const el=$(id); if(el) el.innerHTML=h;};
  const V3=(t,c)=>`<span class="pill ${c}">${t}</span>`;
  const kv=(k,v)=>`<span class="k">${k} <b>${v}</b></span>`, sum=(id,...p)=>set("sum_"+id,p.filter(Boolean).join(""));
  const pm=(lo,hi)=>{ if(!fin(lo)||!fin(hi)) return "–"; const a=(hi/b-1)*100, c=(lo/b-1)*100; return Math.abs(Math.abs(a)-Math.abs(c))<1.5?`±${nf((Math.abs(a)+Math.abs(c))/2,0)}%`:`${a>=0?"+":"−"}${nf(Math.abs(a),0)}% / ${c>=0?"+":"−"}${nf(Math.abs(c),0)}%`; };
  const FX=(gen,num,leg)=>`<div class="fx"><div class="eq gen">${gen}</div>${num?`<div class="eq num">${num}</div>`:""}${leg&&leg.length?`<dl>${leg.map(([k,d])=>`<dt>${k}</dt><dd>${d}</dd>`).join("")}</dl>`:""}</div>`;
  const Y=vz.base.yrs, Mn=x=>nf(x)+" M";
  let m=null; try{ m=mctx(); }catch(e){}
  const val=money(b);
  /* crecimiento */
  { const g5=m&&(m.cagr(m.f.rev,5)||m.cagr(m.f.rev,3)), g3=m&&m.cagr(m.f.rev,3), avgM=s.g.reduce((a,x)=>a+x,0)/5, lq=(cur.fin.q.series[0].values||[]).filter(fin).at(-1);
    const ref=g3&&fin(g3.v)?g3.v:g5&&fin(g5.v)?g5.v:NaN, r=avgM/ref;
    set("ctx_g",`Histórico: <b>${g5?pct(g5.v):"–"}</b> anual en ${g5?g5.ys+"–"+g5.ye:"–"}${g3&&g5&&g3.k!==g5.k?` y <b>${pct(g3.v)}</b> en ${g3.ys}–${g3.ye}`:""}${fin(lq)?`; último trimestre <b>${pct(lq,0)}</b> interanual`:""}. Tu modelo: <b>${pct(avgM)}</b> de media${s.g[4]<s.g[0]?`, frenando de ${pct(s.g[0],0)} a ${pct(s.g[4],0)}`:""}.`);
    set("ver_g",!fin(r)?"":r>1.25?V3("Ambicioso","down"):r<0.8?V3("Conservador","up"):V3("En línea con el histórico","mid"));
    sum("g",kv("Tu media",pct(avgM,1)),fin(ref)?kv("Histórico",pct(ref,1)):"",kv("±1 pp/año →",pm(dcf(s,{adj:{dg:-1,dm:0}}).ps,dcf(s,{adj:{dg:1,dm:0}}).ps))+" del valor");
    set("fx_g",FX(`Ingresos año n = ingresos año n−1 × (1 + crecimiento n)`,
      `${Mn(s.rev0)} <span class="note">(${s.year0})</span> → ${Y.map(y=>`<b>${nf(y.rev)}</b> <span class="note">(${y.year}, ${pct(y.g*100,1)})</span>`).join(" → ")}`,
      [["Total",`las ventas se multiplican por <b>${nf(Y[4].rev/s.rev0,2)}</b> en 5 años, un <b>${pct((Math.pow(Y[4].rev/s.rev0,1/5)-1)*100,1)}</b> anual compuesto`]]));
    set("eff_g",`Cada punto más de crecimiento cada año → ${pc(dcf(s,{adj:{dg:1,dm:0}}).ps)} en el valor; cada punto menos → ${pc(dcf(s,{adj:{dg:-1,dm:0}}).ps)}. Con 3 puntos menos (un frenazo serio) el valor sería ${money(dcf(s,{adj:{dg:-3,dm:0}}).ps)}.`); }
  /* margen */
  { const real=m?MET.margen_ebitda.calc(m).res:NaN, hist=(cur.fin.ebitda||[]).map((e,i)=>fin(e)&&cur.fin.rev[i]>0?e/cur.fin.rev[i]*100:null).filter(fin);
    const d5=s.m5-real;
    set("ctx_m",`Margen EBITDA real: <b>${pct(real)}</b> en ${m?esc(m.y(m.L)):""}${hist.length>2?` (entre ${pct(Math.min(...hist),0)} y ${pct(Math.max(...hist),0)} en los últimos años)`:""}. Supones <b>${pct(s.m1,1)}</b> el primer año y <b>${pct(s.m5,1)}</b> el quinto: ${fin(d5)?`${d5>=0?"+":""}${nf(d5,1)} pp frente al actual`:""}.`);
    set("ver_m",!fin(d5)?"":d5>5?V3("Ambicioso","down"):d5<-3?V3("Conservador","up"):V3("En línea con el actual","mid"));
    sum("m",kv("Tu margen",`${pct(s.m1,1)} → ${pct(s.m5,1)}`),fin(real)?kv("Real",pct(real,1)):"",kv("±1 pp →",pm(dcf(s,{adj:{dg:0,dm:-1}}).ps,dcf(s,{adj:{dg:0,dm:1}}).ps)));
    { const y1=Y[0], y5=Y[4];
      set("fx_m",FX(`EBITDA = ingresos × margen <span class="note">(el margen va en línea recta del año 1 al 5)</span>`,
        `${y1.year}: ${Mn(y1.rev)} × ${pct(y1.m*100,1)} = <b>${Mn(y1.ebitda)}</b> · ${y5.year}: ${Mn(y5.rev)} × ${pct(y5.m*100,1)} = <b>${Mn(y5.ebitda)}</b>`,
        [["Después",`el EBITDA no es caja. Flujo de caja libre = EBITDA − pago en acciones − impuestos − capex − aumento del circulante. En ${y5.year}: ${nf(y5.ebitda)} − ${nf(y5.sbc)} − ${nf(y5.tax)} − ${nf(y5.capex)} − ${nf(y5.dnwc)} = <b>${Mn(y5.fcf)}</b>`]])); }
    set("eff_m",`Un punto más de margen todos los años → ${pc(dcf(s,{adj:{dg:0,dm:1}}).ps)}; un punto menos → ${pc(dcf(s,{adj:{dg:0,dm:-1}}).ps)}. ${Math.abs(s.m5-s.m1)>=3?`Pasar de ${pct(s.m1,0)} a ${pct(s.m5,0)} es una ${s.m5>s.m1?"mejora":"caída"} de ${nf(Math.abs(s.m5-s.m1),1)} puntos que el negocio tiene que demostrar.`:""}`); }
  /* WACC */
  { const w=s.wacc, R=waccRef();
    const rng=`Para grandes empresas de EE. UU. suele estar entre el <b>8%</b> y el <b>11%</b>: más bajo para negocios estables (eléctricas reguladas, consumo), más alto para cíclicos, pequeños o endeudados.`;
    if(R&&fin(R.wacc)){
      const E=R.E, D=R.D, we=1-R.wd;
      set("fx_w",FX(`WACC = E/(D+E) × Ke + D/(D+E) × Kd × (1 − t)<br>Ke = Rf + β × prima de riesgo`,
        `Ke = ${pct(R.rf,2)} + ${nf(R.beta,2)} × ${pct(R.erp,1)} = <b>${pct(R.ke,2)}</b><br>WACC = ${pct(we*100,0)} × ${pct(R.ke,2)}${R.wd>0.005?` + ${pct(R.wd*100,0)} × ${pct(R.kd,2)} × (1 − ${pct(R.t*100,0)})`:""} = <b>${pct(R.wacc,2)}</b>`,
        [["E",`capitalización bursátil: precio × acciones${fin(E)?` = ${Mn(E)}`:""}. Es el dinero de los accionistas.`],
         ["D",`deuda financiera${fin(D)?` = ${Mn(D)}`:""}. Su peso, D/(D+E), es el <b>${pct(R.wd*100,0)}</b>.`],
         ["Ke",`coste del capital: lo que exige el accionista. Se estima con el CAPM.`],
         ["Rf",`rentabilidad sin riesgo: bono del Tesoro de EE. UU. a 10 años, <b>${pct(R.rf,2)}</b> <span class="note">(${esc(fecha(R.rfDate))})</span>.`],
         ["β",`beta: cuánto se mueve la acción frente al mercado (1 = igual que el mercado). <b>${nf(R.beta,2)}</b> <span class="note">(Finnhub)</span>.`],
         ["Prima",`rentabilidad extra que se exige a la bolsa sobre el bono: <b>${pct(R.erp,1)}</b> <span class="note">(${esc(R.erpSrc)})</span>.`],
         ["Kd",`coste de la deuda: interés medio que paga, <b>${pct(R.kd,2)}</b> <span class="note">${R.kdNote}</span>.`],
         ["t",`tipo impositivo, <b>${pct(R.t*100,0)}</b>: los intereses desgravan, por eso la deuda sale más barata (${pct(R.kdAt,2)} tras impuestos).`]]));
      set("ctx_w",`<b>Referencia (CAPM): ${pct(R.wacc,2)}</b>, calculada con datos de hoy (fórmula arriba). Tu WACC: <b>${pct(w,2)}</b> (${w-R.wacc>=0?"+":"−"}${nf(Math.abs(w-R.wacc),2)} pp). ${Math.abs(w-R.wacc)>0.25?`<button type="button" class="add" data-usewacc="${R.wacc.toFixed(2)}">Usar ${pct(R.wacc,2)}</button>`:""}
        <div class="note" style="margin-top:4px">${rng} Con betas muy bajas o muy altas el CAPM se queda corto y conviene redondear con criterio.</div>`);
      sum("w",kv("Tu WACC",pct(w,2)),kv("Referencia CAPM",pct(R.wacc,2)),kv("+1 pp →",pc(dcf(s,{wacc:w+1}).ps)));
      const dd=w-R.wacc;
      set("ver_w",dd>1.5?V3("Más exigente que la referencia","up"):dd<-1.5?V3("Menos exigente que la referencia","down"):V3("En línea con la referencia","mid"));
    } else {
      set("fx_w",FX(`WACC = E/(D+E) × Ke + D/(D+E) × Kd × (1 − t)<br>Ke = Rf + β × prima de riesgo`,"",[["E / D","valor en bolsa del capital y de la deuda"],["Ke","coste del capital (lo que exige el accionista)"],["Rf","bono del Tesoro a 10 años"],["β","cuánto se mueve la acción frente al mercado"],["Kd","interés medio de la deuda"],["t","tipo impositivo"]]));
      sum("w",kv("Tu WACC",pct(w,2)),kv("Rango habitual","8–11%"),kv("+1 pp →",pc(dcf(s,{wacc:w+1}).ps)));
      set("ctx_w",`${rng} Tu WACC: <b>${pct(w,2)}</b>.${R&&R.why?` <span class="note">Referencia CAPM no disponible: ${esc(R.why)}.</span>`:""}`);
      set("ver_w",w<7.5?V3("Poco exigente","down"):w>11.5?V3("Muy exigente","up"):V3("Razonable","mid"));
    }
    set("eff_w",`Un punto más de WACC → ${pc(dcf(s,{wacc:w+1}).ps)}; un punto menos → ${pc(dcf(s,{wacc:w-1}).ps)}. Es el supuesto al que el valor es más sensible: con ${pct(w+2,1)} la acción valdría ${money(dcf(s,{wacc:w+2}).ps)}.`); }
  /* valor terminal */
  { const tv=vz.base.tvShare*100, ie=vz.base.impliedExit, ig=vz.base.impliedG*100, evr=m?MET.ev_ebitda.calc(m).res:NaN;
    set("ctx_t",`${s.method!=="exit"?`Crecimiento perpetuo: la economía de EE. UU. crece en torno al <b>4%</b> nominal a largo plazo; por encima de eso, la empresa acabaría siendo más grande que la economía. `:""}${s.method!=="gordon"?`Múltiplo: hoy cotiza a <b>${fin(evr)?nf(evr,1)+"x":"–"}</b> EBITDA; dentro de 5 años, con menos crecimiento, lo normal es un múltiplo menor. `:""}Tus supuestos equivalen a un múltiplo de salida de <b>${nf(ie,1)}x</b> y a un crecimiento perpetuo del <b>${pct(ig,1)}</b>.`);
    set("ver_t",tv>85?V3(`${nf(tv,0)}% del valor`,"down"):tv>70?V3(`${nf(tv,0)}% del valor`,"mid"):V3(`${nf(tv,0)}% del valor`,"up"));
    const t=[]; if(s.method!=="exit") t.push(`medio punto más de crecimiento perpetuo → ${pc(s.wacc>s.tg+0.5?dcf(s,{tg:s.tg+0.5}).ps:NaN)}`); if(s.method!=="gordon") t.push(`un múltiplo 1x mayor → ${pc(dcf(s,{exit:s.exit+1}).ps)}`);
    sum("t",kv("Implica",`${nf(ie,1)}x EBITDA`),kv("Crec. perpetuo",pct(ig,1)),kv("Peso",`${nf(tv,0)}% del valor`));
    { const y5=Y[4], tvG=s.wacc>s.tg?dcf(s,{method:"gordon"}).tv:NaN, tvM=dcf(s,{method:"exit"}).tv, base=vz.base, gl=[];
      if(s.method!=="exit") gl.push(`Crec. perpetuo: VT = FCF₅ × (1 + g) / (WACC − g) = ${nf(y5.fcf)} × ${nf(1+s.tg/100,3)} / (${pct(s.wacc,2)} − ${pct(s.tg,2)}) = <b>${Mn(tvG)}</b>`);
      if(s.method!=="gordon") gl.push(`Múltiplo: VT = EBITDA₅ × múltiplo = ${nf(y5.ebitda)} × ${nf(s.exit,1)} = <b>${Mn(tvM)}</b>`);
      if(s.method==="blend") gl.push(`Media: (${nf(tvG)} + ${nf(tvM)}) / 2 = <b>${Mn(base.tv)}</b>`);
      set("fx_t",FX(`Valor de hoy = VT / (1 + WACC)⁵`,`${gl.join("<br>")}<br>Hoy: ${nf(base.tv)} / ${nf(1+s.wacc/100,3)}⁵ = <b>${Mn(base.pvTV)}</b>, el ${nf(tv,0)}% del valor de la empresa (${Mn(base.ev)})`,
        [["VT","valor terminal: lo que valdría la empresa al final del año 5"],["FCF₅",`flujo de caja libre del año 5 (${y5.year})`],["g","crecimiento perpetuo, para siempre, a partir del año 5"],["EBITDA₅",`EBITDA del año 5 (${y5.year})`]])); }
    set("eff_t",`${t.join("; ")}. El valor terminal supone el <b>${nf(tv,0)}%</b> de los ${val} por acción: ${tv>85?"casi todo el valor depende de lo que pase después del año 5, así que cualquier error aquí pesa mucho.":tv>70?"es lo habitual en empresas de crecimiento.":"buena parte del valor viene de los próximos 5 años, lo que lo hace más fiable."}`); }
  /* resumen de los supuestos clave (visible con el grupo plegado) */
  { const el=$("asSum"); if(el){ const vh=id=>($("ver_"+id)||{}).innerHTML||"", avg=s.g.reduce((a,x)=>a+x,0)/5;
    const tv=s.method==="gordon"?`${pct(s.tg,1)} perpetuo`:s.method==="exit"?`${nf(s.exit,1)}x EBITDA`:`${pct(s.tg,1)} / ${nf(s.exit,1)}x`;
    el.innerHTML=[["Crecimiento",`${pct(avg,1)} de media`,`${pct(s.g[0],0)} → ${pct(s.g[4],0)}`,"g"],["Margen EBITDA",`${pct(s.m1,1)} → ${pct(s.m5,1)}`,`años ${s.year0+1}–${s.year0+5}`,"m"],
      ["WACC",pct(s.wacc,2),"tasa de descuento","w"],["Valor terminal",tv,`${nf(vz.base.tvShare*100,0)}% del valor`,"t"]]
      .map(([l,v,n,id])=>`<div class="asc"><span class="eyebrow">${l}</span><b>${v}</b><span class="note">${n}</span>${vh(id)}</div>`).join(""); } }
  /* ---- supuestos detallados ---- */
  if(!$("ref_rev")) return;
  const f=cur.fin, L=f.years.length-1, R=(cur._data&&cur._data.resultados)||{}, M6=1e6;
  const an=f.years.map((y,i)=>[y,i]).filter(([y])=>/^\d{4}$/.test(y)).slice(-3).map(x=>x[1]);
  const shr=(a,i)=>a&&fin(a[i])&&f.rev[i]>0?a[i]/f.rev[i]*100:NaN;
  const avg3=a=>{const v=an.map(i=>shr(a,i)).filter(fin); return v.length?v.reduce((x,y)=>x+y,0)/v.length:NaN;};
  const yrsTxt=an.length?`${f.years[an[0]]}–${f.years[an.at(-1)]}`:"";
  const P=(o)=>dcf(Object.assign({},s,o)).ps;
  const cmp=(model,real,tol,costItem)=>!fin(real)||!fin(model)?"":Math.abs(model-real)<=tol?V3("En línea con el real","mid"):(model<real)===costItem?V3("Optimista","down"):V3("Prudente","up");
  const ia0=an.at(-1);
  const realOf=a=>{ const t=shr(a,L), y=ia0!=null?shr(a,ia0):NaN; return fin(t)&&fin(y)&&y>0&&(t/y<0.5||t/y>2)?y:fin(t)?t:y; };
  const histLine=(a,lab)=>{ const last=shr(a,L), ya=ia0!=null&&ia0!==L?shr(a,ia0):NaN, av=avg3(a);
    const odd=fin(last)&&fin(ya)&&ya>0&&(last/ya<0.5||last/ya>2);
    return `${lab} real: <b>${pct(last,1)}</b> en ${esc(f.years[L])}${fin(ya)?`; <b>${pct(ya,1)}</b> en ${esc(f.years[ia0])}`:""}${fin(av)&&an.length>1?`; media ${yrsTxt}: <b>${pct(av,1)}</b>`:""}.${odd?" <span class=\"warn\">El dato de 12 meses se aparta mucho del anual (puede faltar algún trimestre etiquetado): se compara con el anual.</span>":""}`; };
  /* ingresos base */
  { const t=R.ingresos&&R.ingresos.ttm, ttm=t?t.valor/M6:NaN, ia=an.at(-1), la=ia!=null?f.rev[ia]:NaN, d=s.rev0/ttm-1;
    set("ref_rev",`Últimos 12 meses (SEC): <b>${nf(ttm)}</b> M${t?` hasta ${esc(fecha(t.periodo_fin))}`:""}. Último año cerrado (${ia!=null?esc(f.years[ia]):"–"}): <b>${nf(la)}</b> M. Tu base: <b>${nf(s.rev0)}</b> M (${s.year0}).`);
    const est=ia!=null&&+s.year0>+f.years[ia];
    set("ver_rev",!fin(d)?"":Math.abs(d)<=0.05?V3("Cerca de los 12 meses","up"):est?V3(`Estimación: ${d>0?"+":"−"}${nf(Math.abs(d)*100,0)}% sobre 12 meses`,Math.abs(d)>0.25?"down":"mid"):fin(la)&&Math.abs(s.rev0/la-1)<=0.02?V3("Año cerrado","mid"):V3(`${d>0?"+":"−"}${nf(Math.abs(d)*100,0)}% vs 12 meses`,"down"));
    sum("rev",kv("Tu base",Mn(s.rev0)),fin(ttm)?kv("12 meses",Mn(ttm)):"",kv("+5% →",pc(P({rev0:s.rev0*1.05}))));
    set("eff_rev",`Un 5% más de ventas de partida → ${pc(P({rev0:s.rev0*1.05}))}. ${!fin(d)||Math.abs(d)<=0.05?"La base escala todo: un error aquí se arrastra los 5 años.":est?`Tu base es una estimación de ${s.year0}, que aún no ha cerrado: el modelo da por hecho ese ${d>0?"crecimiento":"descenso"} antes incluso del año 1. Compárala con la guía de la compañía.`:"Si los últimos 12 meses ya están publicados, conviene usarlos como base para no proyectar desde un punto antiguo."}`); }
  /* amortizaciones */
  { const real=realOf(f.da);
    set("ref_da",histLine(f.da,"Amortizaciones / ventas")+` Supones <b>${pct(s.da,1)}</b> → <b>${pct(s.da5??s.da,1)}</b>.`);
    set("ver_da",fin(real)?(Math.abs(s.da-real)<=1?V3("En línea con el real","mid"):V3(s.da>real?"Por encima del real":"Por debajo del real","mid")):"");
    sum("da",kv("Tu valor",`${pct(s.da,1)} → ${pct(s.da5??s.da,1)}`),fin(real)?kv("Real",pct(real,1)):"",kv("+1 pp →",pc(P({da:s.da+1,da5:(s.da5??s.da)+1}))));
    set("eff_da",`Un punto más → ${pc(P({da:s.da+1,da5:(s.da5??s.da)+1}))}. Efecto pequeño: solo cambia los impuestos (a más amortización, menos beneficio fiscal). Si la empresa invierte mucho, las amortizaciones irán subiendo detrás del capex.`); }
  /* pago en acciones */
  { const real=realOf(f.sbc);
    set("ref_sbc",histLine(f.sbc,"Pago en acciones / ventas")+` Supones <b>${pct(s.sbc,1)}</b>.`);
    set("ver_sbc",cmp(s.sbc,real,0.75,true));
    sum("sbc",kv("Tu valor",pct(s.sbc,1)),fin(real)?kv("Real",pct(real,1)):"",kv("+1 pp →",pc(P({sbc:s.sbc+1}))));
    set("eff_sbc",`Un punto más → ${pc(P({sbc:s.sbc+1}))}; ponerlo a 0 (como hace el «EBITDA ajustado») → ${pc(P({sbc:0}))}. Ignorarlo infla el valor: es sueldo pagado diluyendo al accionista.`); }
  /* capex */
  { const real=realOf(f.capex), av=avg3(f.capex);
    set("ref_capex",histLine(f.capex,"Capex / ventas")+` Supones <b>${pct(s.capex,1)}</b> el año 1 y <b>${pct(s.capex5??s.capex,1)}</b> el 5.${fin(real)&&fin(av)&&real>av*1.3?" El capex reciente está muy por encima de su media: ¿es un pico temporal o el nuevo normal?":""}`);
    set("ver_capex",cmp(s.capex,real,1.5,true));
    sum("capex",kv("Tu valor",`${pct(s.capex,1)} → ${pct(s.capex5??s.capex,1)}`),fin(real)?kv("Real",pct(real,1)):"",kv("+1 pp →",pc(P({capex:s.capex+1,capex5:(s.capex5??s.capex)+1}))));
    set("eff_capex",`Un punto más de capex todos los años → ${pc(P({capex:s.capex+1,capex5:(s.capex5??s.capex)+1}))}. Con el capex real (${pct(real,1)}) los 5 años → ${fin(real)?pc(P({capex:real,capex5:real})):"–"}.`); }
  /* circulante */
  set("ref_nwc",`No hay un dato directo comparable. Orientación: software y publicidad, <b>0–10%</b>; fabricación con inventario, <b>10–25%</b>; comercio que cobra antes de pagar a proveedores (Amazon), puede ser <b>negativo</b>. Supones <b>${pct(s.nwc,0)}</b>: de cada 100 de ventas nuevas, ${nf(s.nwc,0)} quedan inmovilizados.`);
  set("ver_nwc","");
  sum("nwc",kv("Tu valor",pct(s.nwc,0)),kv("Orientación","0–25%"),kv("+5 pp →",pc(P({nwc:s.nwc+5}))));
  set("eff_nwc",`Cinco puntos más → ${pc(P({nwc:s.nwc+5}))}. Pesa más cuanto más crece la empresa, porque se aplica al aumento de ventas.`);
  /* impuestos */
  { const T=R.impuestos, B=R.beneficio_antes_impuestos;
    const et=T&&B&&T.ttm&&B.ttm&&B.ttm.valor>0?T.ttm.valor/B.ttm.valor*100:NaN;
    const ya=T&&B?(T.anual||[]).map(t=>{const b=(B.anual||[]).find(x=>x.periodo_fin===t.periodo_fin); return b&&b.valor>0?{y:t.periodo,v:t.valor/b.valor*100}:null;}).filter(Boolean).slice(-3):[];
    set("ref_tax",`${fin(et)?`Tipo efectivo real de los últimos 12 meses: <b>${pct(et,1)}</b> (impuestos ${nf(T.ttm.valor/M6)} M / beneficio antes de impuestos ${nf(B.ttm.valor/M6)} M) ${srcTag(T.ttm)}. `:T||B?"":"El tipo efectivo real aparecerá tras la próxima actualización de datos. "}${ya.length?`Años: ${ya.map(x=>`${esc(x.y)} <b>${pct(x.v,1)}</b>`).join(", ")}. `:""}Tipo federal de EE. UU.: <b>21%</b>; con impuestos estatales, en torno al <b>24–25%</b>. Supones <b>${pct(s.tax,1)}</b>.`);
    set("ver_tax",cmp(s.tax,et,2.5,true));
    sum("tax",kv("Tu valor",pct(s.tax,1)),fin(et)?kv("Real",pct(et,1)):"",kv("Federal","21%"),kv("+5 pp →",pc(P({tax:s.tax+5}))));
    set("eff_tax",`Cinco puntos más → ${pc(P({tax:s.tax+5}))}. Un tipo real bajo puede deberse a créditos fiscales o a beneficios en el extranjero que no siempre duran: para 5 años y el valor terminal es prudente acercarse al 21%.`); }
  /* escenarios */
  { const sc=vz.sc, pr=s.price;
    sc.out.forEach((c,i)=>{ set("scv_"+i,money(c.ps)); set("scu_"+i,fin(c.ps)&&pr>0?upPill(c.ps,pr):""); });
    const lo=Math.min(...sc.out.map(c=>c.ps)), hi=Math.max(...sc.out.map(c=>c.ps));
    set("ctx_scn",`Valor ponderado: <b>${money(sc.w)}</b>${Math.abs(sc.tp-100)>0.01?` (las probabilidades suman ${nf(sc.tp,0)}%; se reescalan a 100)`:""}. Entre el peor y el mejor escenario hay un rango de <b>${money(lo)}</b> a <b>${money(hi)}</b>${pr>0?`: ${lo>pr?"incluso el bajista queda por encima de la cotización, un margen de seguridad amplio.":hi<pr?"ni el alcista alcanza la cotización: el mercado descuenta más de lo que supones.":"la cotización está dentro del rango."}`:""}`); }
  /* múltiplos */
  { const m2=m||mctx(), y1=vz.base.yrs[0], niT=R.beneficio_neto&&R.beneficio_neto.ttm, epsT=niT&&s.shares>0?niT.valor/M6/s.shares:NaN;
    const ea=(R.bpa_diluido&&R.bpa_diluido.anual||[]).at(-1), epsM=(y1.ebit-y1.tax)/s.shares;
    set("ref_eps",`BPA de los últimos 12 meses: <b>${fin(epsT)?nf(epsT,2):"–"}</b> (beneficio neto ${niT?nf(niT.valor/M6):"–"} M / ${nf(s.shares,1)} M de acciones)${ea?`; BPA diluido ${esc(ea.periodo)}: <b>${nf(ea.valor,2)}</b> ${srcTag(ea)}`:""}. Tu DCF implica unos <b>${nf(epsM,2)}</b> el año 1 (beneficio operativo después de impuestos, sin intereses).${(()=>{const P=cur._data&&cur._data.resultados_previstos&&cur._data.resultados_previstos.proximos; return P&&fin(P.bpa_estimado)?` Previsión de analistas para el ${P.trimestre}T${String(P.anio%100).padStart(2,"0")}: <b>${nf(P.bpa_estimado,2)}</b> (×4 ≈ ${nf(P.bpa_estimado*4,2)} anual, orientativo) <span class="rsrc off">Finnhub</span>.`:"";})()}`);
    const ge=fin(epsT)&&epsT>0?(s.eps/epsT-1)*100:NaN;
    sum("eps",kv("Tu BPA",nf(s.eps,2)),fin(epsT)?kv("12 meses",nf(epsT,2)):"",kv("DCF año 1",nf(epsM,2)));
    set("ver_eps",!fin(ge)?"":ge>40?V3(`+${nf(ge,0)}% sobre 12 meses`,"down"):ge<0?V3(`${nf(ge,0)}% sobre 12 meses`,"up"):V3(`+${nf(ge,0)}% sobre 12 meses`,"mid"));
    const vPe=s.eps*s.pe;
    set("eff_eps",`Con tu PER objetivo, cada 1 USD de BPA son <b>${nf(s.pe,1)}</b> USD de valor. Hoy: ${money(vPe)} ${s.price>0&&fin(vPe)?upPill(vPe,s.price):""}.`);
    let mh=null; try{ mh=multHistory(); }catch(e){}
    const st=mh&&mh.stPer, perNow=fin(epsT)&&epsT>0?s.price/epsT:NaN;
    set("ref_pe",`PER actual: <b>${fin(perNow)?nf(perNow,1)+"x":"–"}</b> (cotización / BPA 12 meses).${st?` Histórico desde ${esc(fecha(st.desde))}: mediana <b>${nf(st.mean,1)}x</b>, normalmente entre ${nf(st.p10,1)}x y ${nf(st.p90,1)}x.`:""} Media del S&P 500: unas <b>20x</b>.`);
    set("ver_pe",st?(s.pe>st.p90?V3("Por encima de su histórico","down"):s.pe<st.p10?V3("Por debajo de su histórico","up"):V3("Dentro de su histórico","mid")):"");
    sum("pe",kv("Tu PER",nf(s.pe,1)+"x"),fin(perNow)?kv("Actual",nf(perNow,1)+"x"):"",kv("Valor",money(vPe)));
    set("eff_pe",`Valor por PER: <b>${money(vPe)}</b> ${s.price>0&&fin(vPe)?upPill(vPe,s.price):""}. Cada 1x más de PER → +${money(s.eps)} por acción.`);
    const evr=MET.ev_ebitda.calc(m2).res, nd=netDebtV(s), vEv=(y1.ebitda*s.evm-nd)/s.shares;
    set("ref_evm",`EV/EBITDA actual: <b>${fin(evr)?nf(evr,1)+"x":"–"}</b> (con el último EBITDA anual). Tu múltiplo de salida del DCF: <b>${nf(s.exit,1)}x</b>; el valor terminal implica <b>${nf(vz.base.impliedExit,1)}x</b>. Se aplica al EBITDA del año 1: <b>${nf(y1.ebitda)}</b> M.`);
    set("ver_evm",fin(evr)?(s.evm>evr*1.2?V3("Por encima del actual","down"):s.evm<evr*0.8?V3("Por debajo del actual","up"):V3("Cerca del actual","mid")):"");
    sum("evm",kv("Tu múltiplo",nf(s.evm,1)+"x"),fin(evr)?kv("Actual",nf(evr,1)+"x"):"",kv("Valor",money(vEv)));
    set("eff_evm",`Valor por EV/EBITDA: <b>${money(vEv)}</b> ${s.price>0&&fin(vEv)?upPill(vEv,s.price):""}. Cada 1x más → +${money(y1.ebitda/s.shares)} por acción.`); }
}
function renderValOut(){ if(!$("valOut")) return; killCharts(); if($("valTop")) $("valTop").innerHTML=valTopHtml(); $("valOut").innerHTML=valOutHtml(); if($("valBottom")){ const vz=valuation(cur); $("valBottom").innerHTML=vz.ok&&cur.v.price>0?sensHtml(cur.v,vz):""; } drawFootball(); setDefaults(); C.valuation(); drawPriceCharts(); updateEffects(); }
let valT; function scheduleVal(){clearTimeout(valT); valT=setTimeout(()=>{renderValOut(); renderHeader();},140);}

/* ---------- Fuentes ---------- */
const DOCCATS=[["Resultados trimestrales","--c1"],["Formularios SEC","--c2"],["Informe anual","--c3"],["Presentaciones","--c4"],["Transcripciones","--c7"],["Gobierno corporativo","--c5"],["Otros","--c6"]];
const catColor=c=>(DOCCATS.find(x=>x[0]===c)||DOCCATS[6])[1];
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,"");}catch(e){return "";}};
const okUrl=u=>/^https?:\/\/[^\s]+\.[^\s]+/i.test(u||"");
function srcSummary(){
  const d=cur._data||{}, ui=d.ultimo_informe, k8=d.ultimo_8k_resultados, N=d.noticias||[], A=analyzedSources(), P=((cur.social||{}).pulse||[]).filter(x=>fin(x.s)&&x.p!=="Threads");
  const avg=P.length?P.reduce((a,x)=>a+x.s,0)/P.length:NaN, lab=v=>v>=1.5?"Muy alcista":v>=0.5?"Alcista":v>-0.5?"Neutral":v>-1.5?"Bajista":"Muy bajista";
  const wsAll=allWarnings(cur).filter(w=>w.nivel!=="info"), ws=wsAll.filter(w=>!wSeen(w)).length, wsAp=wsAll.length-ws;
  const cell=(k,v,n)=>`<div class="ssum"><span>${k}</span><b>${v}</b><small>${n}</small></div>`;
  return `<section class="srcsum">
    ${cell("Último informe SEC",ui?esc(ui.formulario||""):"–",ui?`presentado el ${esc(fecha(ui.fecha_presentacion))}`:"sin datos")}
    ${cell("Últimos resultados",k8?esc(fecha(k8.fecha_presentacion)):"–",k8?"8-K con la nota de resultados":"sin 8-K de resultados")}
    ${cell("Noticias recientes",String(Math.min(20,N.length)),"últimas tres semanas")}
    ${cell("Fuentes analizadas",String(A.length),"artículos, transcripciones y documentos")}
    ${cell("Sentimiento en redes",fin(avg)?lab(avg):"–",P.length?`media de ${P.length} redes`:"sin valorar")}
    ${cell("Calidad del dato",ws?`${ws} ${ws===1?"aviso":"avisos"}`:wsAp?"Sin avisos pendientes":"Sin avisos",ws?"revisa el detalle al final":wsAp?`${wsAp} ${wsAp===1?"aviso revisado y aprobado":"avisos revisados y aprobados"}`:"el robot no ha detectado problemas")}
  </section>`;
}
R.sources=()=>{
  const S=cur.sources, cik=(S.cik||"").replace(/\D/g,"");
  const ed=t=>`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=${encodeURIComponent(t)}&dateb=&owner=include&count=40`;
  const tiles=[
    {b:"WEB",t:"Web corporativa",s:host(S.web),u:S.web,k:"--c1"},
    {b:"IR",t:"Relación con inversores",s:host(S.ir)+(S.ir&&new URL(S.ir,"https://x.y").pathname!=="/"?new URL(S.ir,"https://x.y").pathname:""),u:S.ir,k:"--c3"},
    {b:"EDGAR",t:"Todos los documentos SEC",s:"Archivo completo en sec.gov",u:cik?ed(""):"",k:"--c7"},
    {b:"10-K",t:"Informes anuales",s:"Cuentas auditadas y riesgos",u:cik?ed("10-K"):"",k:"--c2"},
    {b:"10-Q",t:"Informes trimestrales",s:"Cuentas de cada trimestre",u:cik?ed("10-Q"):"",k:"--c4"},
    {b:"8-K",t:"Hechos relevantes",s:"Resultados, fusiones, cambios",u:cik?ed("8-K"):"",k:"--c8"},
    {b:"DEF 14A",t:"Junta y retribución",s:"Proxy: sueldos y votaciones",u:cik?ed("DEF 14A"):"",k:"--c5"},
    {b:"FORM 4",t:"Operaciones de directivos",s:"Compras y ventas de insiders",u:cik?ed("4"):"",k:"--c6"}];
  const tileHtml=t=>okUrl(t.u)?`<a class="tile" style="--k:var(${t.k})" href="${esc(t.u)}" target="_blank" rel="noopener noreferrer"><span class="badge">${t.b}</span><span class="t ext">${t.t}</span><span class="s">${esc(t.s)}</span></a>`
    :`<div class="tile" style="--k:var(${t.k})"><span class="badge">${t.b}</span><span class="t">${t.t}</span><span class="s">Falta ${t.b==="WEB"?"la web":t.b==="IR"?"la web de inversores":"el CIK de la SEC"}. Pulsa «Editar».</span></div>`;
  const docs=S.docs.map((d,i)=>({...d,i}));
  const groups=DOCCATS.map(([c,k])=>({c,k,items:docs.filter(d=>(DOCCATS.some(x=>x[0]===d.cat)?d.cat:"Otros")===c)})).filter(g=>g.items.length);
  const counts=DOCCATS.map(([c])=>docs.filter(d=>d.cat===c).length);
  const OH=officialHtml(); let OHi=OH.indexOf('<section class="card"><h2>Cifras clave'); if(OHi<0) OHi=OH.length;
  return `
  ${srcSummary()}
  <section class="card"><h2>Accesos directos</h2><p class="sub">Los enlaces de la SEC abren el archivo EDGAR filtrado por tipo de documento, siempre con lo último publicado.</p>
    ${EDIT?`<div class="g3"><label class="note">Web corporativa ${ln("sources.web",{ph:"https://"})}</label><label class="note">Web de inversores ${ln("sources.ir",{ph:"https://"})}</label></div>`:""}
    <div class="tiles">${tiles.map(tileHtml).join("")}</div>
  </section>
  ${newsHtml()}
  ${OH.slice(0,OHi)}
  <div class="g2">
    <section class="card"><h2>Documentos de la compañía</h2><p class="sub">Resultados, formularios, informes anuales y presentaciones usados en este análisis.</p>
      ${EDIT?`<div class="scroll"><table><thead><tr><th style="text-align:left">Tipo</th><th style="text-align:left">Título</th><th>Fecha</th><th style="text-align:left">Enlace</th><th></th></tr></thead><tbody>
        ${docs.map(d=>`<tr><td>${sel(`sources.docs.${d.i}.cat`,DOCCATS.map(x=>x[0]))}</td><td>${ln(`sources.docs.${d.i}.t`)}</td><td>${ln(`sources.docs.${d.i}.d`)}</td><td>${ln(`sources.docs.${d.i}.u`)}</td><td>${del("sources.docs",d.i)}</td></tr>`).join("")}</tbody></table></div>${add("sources.docs","docs","Añadir documento")}`
      :groups.length?groups.map(g=>`<h3 style="--k:var(${g.k})">${g.c}</h3><div class="doclist">${g.items.map(d=>`<div class="doc" style="--k:var(${g.k})"><i></i>${okUrl(d.u)?`<a class="ext" href="${esc(d.u)}" target="_blank" rel="noopener noreferrer">${esc(d.t)}</a>`:`<span>${esc(d.t)}</span>`}<span class="dt">${esc(d.d||"")}</span><span class="m">${esc(host(d.u))}</span></div>`).join("")}</div>`).join("")
      :`<p class="empty">Todavía no hay documentos. Pulsa «Editar» para añadir enlaces.</p>`}
    </section>
    <section class="card"><h2>Documentos por tipo</h2><p class="sub">Cuántos documentos hay guardados de cada clase.</p><div class="cv h240"><canvas id="ch_src_cnt" role="img" aria-label="Documentos por tipo"></canvas></div>
    </section>
  </div>
  ${(()=>{ const pu=socialHtml("pulse"), i=pu.lastIndexOf("</section>"), inner=socialHtml().replace(/<section class="card"/g,'<div class="subsec"').replace(/<\/section>/g,"</div>");
    return pu.slice(0,i)+`<details class="box inbox" id="socialBox"${lsGet("valorador.social")==="1"?" open":""}><summary><span>Redes sociales y vídeos <span class="note" style="font-weight:400">· búsquedas en directo en Reddit, X y YouTube, y vídeos destacados</span></span></summary><div class="inboxbody">${inner}</div></details>`+pu.slice(i); })()}
  ${OH.slice(OHi)}
  ${glossaryHtml()}`;
};

let NEWSTAB=lsGet("valorador.newstab")||"n", NEWSPAGE=0, NEWSFILT=lsGet("valorador.newsfilt")||"todas";
const NEWS_PER=6;
function analyzedSources(){
  const out=[], seen=new Set(), push=(t,u,src,f,ctx)=>{ if(!okUrl(u)||seen.has(u)) return; seen.add(u); out.push({t,u,src:src||host(u),f:f||"",ctx}); };
  (cur.sources.news||[]).forEach(n=>push(n.t,n.u,n.src,n.f,"Noticias y análisis"));
  (cur.sources.docs||[]).forEach(d=>push(d.t,d.u,host(d.u),d.d,d.cat||"Documentos"));
  ((cur.business.clients||{}).conocidos||[]).forEach(c=>push(`${c.n}: ${c.cifra||c.d||""}`,c.u,c.fu,c.f,"Clientes"));
  (cur.growth.drivers||[]).forEach(d=>push(`${d.n}: ${d.k||""}`,d.u,"",d.f,"Motores de crecimiento"));
  return out;
}
function pressLinks(){
  const name=cur.meta.name||"", t=((cur.meta.ticker||cur._t||"").split(":").pop()||"").trim().toUpperCase(), e=encodeURIComponent;
  const g=(site,q)=>`https://www.google.com/search?tbm=nws&q=${e(`site:${site} ${q||name}`)}`;
  return [["Investing",`https://www.investing.com/search/?q=${e(name)}`],["Reuters",`https://www.reuters.com/site-search/?query=${e(name)}`],["CNBC",`https://www.cnbc.com/search/?query=${e(name)}`],
    ["Financial Times",`https://www.ft.com/search?q=${e(name)}`],["Bloomberg",`https://www.bloomberg.com/search?query=${e(name)}`],["MarketWatch",`https://www.marketwatch.com/investing/stock/${e(t.toLowerCase())}`],
    ["Yahoo Finance",`https://finance.yahoo.com/quote/${e(t)}/news`],["Nasdaq",`https://www.nasdaq.com/market-activity/stocks/${e(t.toLowerCase())}/news-headlines`],["Morningstar",g("morningstar.es")],
    ["Business Wire",g("businesswire.com")],["PR Newswire",g("prnewswire.com")],["Transcripciones (Motley Fool)",g("fool.com",name+" earnings call transcript")],["Expansión",g("expansion.com")],["Cinco Días",g("cincodias.elpais.com")]];
}
function newsHtml(){
  const NALL=((cur._data&&cur._data.noticias)||[]).slice(0,30), A=analyzedSources(), D=cur._data||{};
  const NTIPO=x=>x.oficial||x.tipo==="nota_prensa"?"oficial":x.tipo==="sectorial"?"sectorial":"prensa";
  const NF=[["todas","Todas"],["prensa","Prensa financiera"],["sectorial","Medios del sector"],["oficial","Notas de prensa y 8-K"]].map(([k,l])=>[k,l,k==="todas"?NALL.length:NALL.filter(x=>NTIPO(x)===k).length]);
  if(NEWSFILT!=="todas"&&!NALL.some(x=>NTIPO(x)===NEWSFILT)) NEWSFILT="todas";
  const N=NEWSFILT==="todas"?NALL:NALL.filter(x=>NTIPO(x)===NEWSFILT);
  const SCLS=l=>/alcista/i.test(l||"")?"up":/bajista/i.test(l||"")?"down":"neutral";
  const NS=D.noticias_sentimiento, NFU=D.noticias_fuentes||{};
  const T=NEWSTAB==="a"&&A.length?"a":N.length?"n":"a", L=T==="n"?N:A, pages=Math.max(1,Math.ceil(L.length/NEWS_PER));
  NEWSPAGE=Math.min(Math.max(0,NEWSPAGE),pages-1); const rows=L.slice(NEWSPAGE*NEWS_PER,NEWSPAGE*NEWS_PER+NEWS_PER);
  const nrow=n=>{ const tp=NTIPO(n), tag=n.oficial?"Oficial · SEC":n.tipo==="nota_prensa"?"Nota de prensa":tp==="sectorial"?"Sector":"";
    return `<li class="nrow"><time>${esc(fecha(n.fecha))}</time><span class="nsrc" title="${esc(n.medio||"")}">${esc(n.medio||"")}</span><div class="nbody"><a class="ext" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.titular)}</a>${n.resumen?`<p>${esc(n.resumen)}</p>`:""}
      <div class="nmeta">${tag?`<span class="ntag ${tp}">${tag}</span>`:""}${n.sentimiento&&n.sentimiento.etiqueta?`<span class="pill ${SCLS(n.sentimiento.etiqueta)}" title="Sentimiento sobre ${esc(cur.meta.name||"")} (${nf(n.sentimiento.puntuacion,2)}, de −1 a 1)">${esc(n.sentimiento.etiqueta)}</span>`:""}${n.via?`<span class="note">vía ${esc(n.via)}</span>`:""}</div></div></li>`; };
  const arow=n=>`<li class="nrow"><time>${esc(n.f||"")}</time><span class="nsrc">${esc(n.src)}</span><div class="nbody"><a class="ext" href="${esc(n.u)}" target="_blank" rel="noopener noreferrer">${esc(n.t)}</a><p>${esc(n.ctx)}</p></div></li>`;
  const pager=pages>1?`<div class="npager"><span class="note">${NEWSPAGE*NEWS_PER+1}–${Math.min(L.length,(NEWSPAGE+1)*NEWS_PER)} de ${L.length}</span><div>
      <button type="button" data-npage="${NEWSPAGE-1}" ${NEWSPAGE?"":"disabled"} aria-label="Anteriores">‹</button>${Array.from({length:pages},(_,i)=>`<button type="button" data-npage="${i}" aria-pressed="${i===NEWSPAGE}">${i+1}</button>`).join("")}<button type="button" data-npage="${NEWSPAGE+1}" ${NEWSPAGE<pages-1?"":"disabled"} aria-label="Siguientes">›</button></div></div>`:"";
  return `<section class="card" id="newsCard"><div class="invhead"><h2>Noticias y prensa</h2><div class="seg tbl" role="group" style="width:max-content;max-width:100%">${[["n",`Noticias recientes`,NALL.length],["a",`Fuentes analizadas`,A.length]].map(([k,l,c])=>`<button type="button" data-newstab="${k}" aria-pressed="${T===k}">${l} <span class="note">${c}</span></button>`).join("")}</div></div>
    <p class="sub">${T==="n"?`Último mes, hasta 30 titulares: prensa financiera (Finnhub${(NFU.proveedores&&NFU.proveedores.Marketaux)?", Marketaux":""}${(NFU.proveedores&&NFU.proveedores["Alpha Vantage"])?", Alpha Vantage":""}), medios del sector${(NFU.medios_sectoriales||[]).length?" ("+esc(NFU.medios_sectoriales.join(", "))+")":""}, agencias de notas de prensa y los 8-K presentados a la SEC. Sin duplicados y con tope por medio; se actualizan cada noche.`:"Artículos, transcripciones, documentos y notas usados para escribir este análisis, con el apartado donde se usaron."}</p>
    ${T==="n"&&NALL.length?`<div class="nfilt">${NF.filter(f=>f[2]||f[0]==="todas").map(([k,l,c])=>`<button type="button" data-newsfilt="${k}" aria-pressed="${NEWSFILT===k}">${l} <span class="note">${c}</span></button>`).join("")}
      ${NS?`<span class="nsent">Sentimiento medio <span class="pill ${SCLS(NS.etiqueta)}" title="${esc(NS.fuente||"")}">${esc(NS.etiqueta)}</span> <span class="note">${NS.noticias} noticias</span></span>`:""}</div>`:""}
    ${rows.length?`<ol class="nlist2">${rows.map(T==="n"?nrow:arow).join("")}</ol>`:`<p class="empty">Sin elementos todavía.</p>`}${pager}
    <div class="presschips"><span class="eyebrow">Buscar ${esc(cur.meta.name||"")} en</span>${pressLinks().map(([l,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(l)}</a>`).join("")}</div>
  </section>`;
}
function socialHtml(part){
  const name=cur.meta.name||"", sym=((cur.meta.ticker||"").split(":").pop()||"").trim().toUpperCase(), e=encodeURIComponent;
  const q=sym?`${name} ${sym}`:name;
  const subs=[["stocks","r/stocks"],["investing","r/investing"],["wallstreetbets","r/wallstreetbets"],["ValueInvesting","r/ValueInvesting"],["SpainFIRE","r/SpainFIRE"]];
  const P=[
    {n:"Reddit",k:"--c2",d:"Hilos de inversores particulares. Ordenado por lo más reciente.",links:[["Todo Reddit",`https://www.reddit.com/search/?q=${e(q)}&sort=new`,"reciente"],
      ...subs.map(([sr,l])=>[l,`https://www.reddit.com/r/${sr}/search/?q=${e(sym||name)}&restrict_sr=1&sort=new`,"subforo"]),
      ...(name.toLowerCase()==="reddit"?[]:[[`r/${name.replace(/\s+/g,"")}`,`https://www.reddit.com/r/${e(name.replace(/\s+/g,""))}/`,"comunidad"]])]},
    {n:"X",k:"--ink2",d:"Comentarios en directo de analistas, traders y periodistas.",links:[
      ...(sym?[[`$${sym} en directo`,`https://x.com/search?q=${e("$"+sym)}&f=live`,"cashtag"],[`$${sym} destacados`,`https://x.com/search?q=${e("$"+sym)}&f=top`,"top"],[`$${sym} en español`,`https://x.com/search?q=${e("$"+sym+" lang:es")}&f=live`,"es"]]:[]),
      [name,`https://x.com/search?q=${e(name)}&f=live`,"nombre"]]},
    {n:"YouTube",k:"--c8",d:"Análisis en vídeo, llamadas de resultados y entrevistas.",links:[
      ["Análisis más recientes",`https://www.youtube.com/results?search_query=${e(name+" stock analysis")}&sp=CAI%253D`,"fecha"],
      ["Análisis en español",`https://www.youtube.com/results?search_query=${e(name+" acciones análisis")}&sp=CAI%253D`,"es"],
      ["Llamadas de resultados",`https://www.youtube.com/results?search_query=${e(name+" earnings call")}&sp=CAI%253D`,"fecha"],
      ["Entrevistas a directivos",`https://www.youtube.com/results?search_query=${e(name+" CEO interview")}&sp=CAI%253D`,"fecha"]]}];
  const S=cur.social||{pulse:[],videos:[]};
  const OPTS=[["","Sin valorar"],["2","Muy alcista"],["1","Alcista"],["0","Neutral / dividido"],["-1","Bajista"],["-2","Muy bajista"]];
  S.pulse=(S.pulse||[]).filter(x=>x.p!=="Threads"); const anyPulse=S.pulse.some(x=>fin(x.s));
  if(part==="pulse") return `
    <section class="card" style="--tc:var(--c1)" id="pulseCard"><h2>Redes sociales y sentimiento</h2><p class="sub">${S.pulseFuente?esc(S.pulseFuente)+" ":""}Tono general de cada red sobre ${esc(name)}. ${EDIT?"Cámbialo con tu propia lectura.":"Pulsa «Editar» para ajustarlo con tu propia lectura."}</p>${(()=>{ const rd=((cur._data||{}).redes||{}).reddit; if(!rd) return "";
        const top=(rd.destacadas||[]).slice(0,5).map(p=>`<a href="${esc(p.url)}" target="_blank" rel="noopener">Publicación en r/${esc(p.foro)}</a> <span class="note">(${esc(fecha(p.fecha))}, ${nf(p.votos,0)} votos, ${nf(p.comentarios,0)} coment.)</span>`).join("<br>");
        return `<p class="note" style="margin:0 0 10px">💬 <b>Reddit (automático)</b>: ${nf(rd.publicaciones_7d,0)} publicaciones y ${nf(rd.comentarios_7d,0)} comentarios en 7 días${(rd.foros||[]).length?` en ${rd.foros.map(f=>"r/"+esc(f)).join(", ")}`:""} · ${esc(fecha(rd.fecha))}${top?`<br>${top}`:""}</p>`; })()}${(()=>{ const st=((cur._data||{}).redes||{}).stocktwits; if(!st||!st.mensajes) return "";
        const p=st.pct_alcista, cls=!fin(p)?"neutral":p>=60?"up":p<=40?"down":"mid";
        return `<p class="note" style="margin:0 0 10px">📊 <b>StockTwits (automático)</b>: <span class="pill ${cls}">${fin(p)?p+" % alcista":"sin etiquetas"}</span> en ${st.alcistas+st.bajistas} de los ${st.mensajes} últimos mensajes${st.desde?` (${esc(fecha(st.desde))} – ${esc(fecha(st.hasta))})`:""}${fin(st.seguidores)?` · ${nf(st.seguidores,0)} seguidores`:""} · <a href="${esc(st.url)}" target="_blank" rel="noopener">fuente</a>, ${esc(fecha(st.fecha))}</p>`; })()}
      <div class="pulsegrid"><div>${EDIT?`<div class="pulse">${S.pulse.map((x,i)=>`<b>${esc(x.p)}</b><select data-p="social.pulse.${i}.s" data-k="num" aria-label="Sentimiento en ${esc(x.p)}">${OPTS.map(([v,l])=>`<option value="${v}" ${(v===""?!fin(x.s):+v===x.s)?"selected":""}>${l}</option>`).join("")}</select><input type="text" data-p="social.pulse.${i}.note" value="${esc(x.note||"")}" placeholder="Qué se comenta" aria-label="Nota sobre ${esc(x.p)}">`).join("")}</div>`:`<div class="spl">${S.pulse.map(x=>{ const o=OPTS.find(([v])=>v!==""&&+v===x.s); const cls=!fin(x.s)?"neutral":x.s>0?"up":x.s<0?"down":"mid";
        return `<div class="spr"><b>${esc(x.p)}</b><span class="pill ${cls}">${o?esc(o[1]):"Sin valorar"}</span><p>${esc(x.note||"")}</p></div>`; }).join("")}</div>`}</div>
      <div>${anyPulse?`<div class="cv h240"><canvas id="ch_src_pulse" role="img" aria-label="Sentimiento por red social"></canvas></div><p class="note" style="text-align:center">De −2 (muy bajista) a +2 (muy alcista)</p>`:`<p class="empty">Cuando valores al menos una red, aquí aparece el gráfico comparativo.</p>`}</div></div>
    </section>
`;
  return `
  <section class="card"><h2>Qué se dice en internet</h2><p class="sub">Cada enlace abre la búsqueda en directo en la red social, así siempre ves lo último que se publica sobre ${esc(name)}.</p>
    <div class="social">${P.map(pl=>`<div class="sp" style="--k:var(${pl.k})"><div class="hd"><span class="badge">${pl.n.toUpperCase()}</span><b>${pl.n}</b></div><span class="s">${pl.d}</span>
      ${pl.links.map(([l,u,t])=>`<a class="lk" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span class="ext">${esc(l)}</span><small>${t}</small></a>`).join("")}</div>`).join("")}</div>
  </section>
    <section class="card" style="--tc:var(--c8)"><h2>Vídeos destacados en YouTube</h2><p class="sub">Selección de análisis recientes. Para lo último, usa «Análisis más recientes».</p>
      ${EDIT?`<div class="scroll"><table><tbody>${S.videos.map((v,i)=>`<tr><td>${ln(`social.videos.${i}.t`)}</td><td>${ln(`social.videos.${i}.u`)}</td><td>${del("social.videos",i)}</td></tr>`).join("")}</tbody></table></div>${add("social.videos","videos","Añadir vídeo")}`
      :S.videos.length?`<div class="doclist">${S.videos.map(v=>`<div class="doc" style="--k:var(--c8)"><i></i>${okUrl(v.u)?`<a class="ext" href="${esc(v.u)}" target="_blank" rel="noopener noreferrer">${esc(v.t)}</a>`:esc(v.t)}<span class="dt">YouTube</span></div>`).join("")}</div>`:`<p class="empty">Sin vídeos guardados. Pulsa «Editar» para añadir.</p>`}
    </section>
`;
}

/* ---------- Veredicto ---------- */
/* Historial de veredictos: analysis.veredictos. Una fila solo se crea con «Registrar veredicto»;
   se corrige en modo edición y se borra desde la propia tabla. El valor se recalcula con los supuestos
   guardados en cada fila y las cifras de la SEC actuales. */
const VSUP_FUERA=new Set(["price","lo52","hi52","cMean","cLow","cHigh","shares","cash","debt","inv","pref","invGain","comentario"]);
const VSUP_LAB={g:"crecimiento",m1:"margen año 1",m5:"margen año 5",wacc:"WACC",tg:"crec. perpetuo",exit:"múltiplo de salida",method:"método del valor terminal",rev0:"ingresos base",year0:"año base",
  da:"amortizaciones año 1",da5:"amortizaciones año 5",sbc:"pago en acciones",capex:"capex año 1",capex5:"capex año 5",nwc:"circulante",tax:"impuestos",eps:"BPA",pe:"PER objetivo",evm:"EV/EBITDA objetivo",scn:"escenarios"};
const VSUP_ORD=["wacc","g","m1","m5","tg","exit","method","capex","capex5","rev0","year0","tax","sbc","da","da5","nwc","scn","eps","pe","evm"];
const MET_TV={gordon:"perpetuo",exit:"múltiplo",blend:"media"};
function vSnap(){ const o={}; Object.keys(cur.v||{}).forEach(k=>{ if(!VSUP_FUERA.has(k)&&cur.v[k]!==undefined) o[k]=clone(cur.v[k]); }); return o; }
const hoyIso=()=>{ const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
function vFmt(k,x){ if(x==null) return "–"; if(k==="method") return MET_TV[x]||x; if(k==="g") return (x||[]).map(v=>nf(v,v%1?1:0)).join("/");
  if(k==="scn") return (x||[]).map(c=>`${nf(c.p,0)}%`).join("/"); if(typeof x==="number") return nf(x,Math.abs(x)>=1000||Number.isInteger(x)?0:(Math.abs(x)<10?2:1)); return String(x); }
function vChanges(x,prev){
  if(!prev) return null; const out=[], A=prev.supuestos||{}, B=x.supuestos||{};
  if(prev.recomendacion!==x.recomendacion) out.push({grp:"v",lab:"Recomendación",a:prev.recomendacion||"–",b:x.recomendacion||"–"});
  if(+prev.conviccion!==+x.conviccion) out.push({grp:"v",lab:"Convicción",a:fin(+prev.conviccion)?nf(prev.conviccion,prev.conviccion%1?1:0)+"/5":"–",b:fin(+x.conviccion)?nf(x.conviccion,x.conviccion%1?1:0)+"/5":"–"});
  if(+prev.comprar_por_debajo!==+x.comprar_por_debajo) out.push({grp:"v",lab:"Comprar por debajo de",a:money(+prev.comprar_por_debajo),b:money(+x.comprar_por_debajo)});
  const ks=[...new Set([...VSUP_ORD,...Object.keys(A),...Object.keys(B)])].filter(k=>!VSUP_FUERA.has(k));
  ks.forEach(k=>{ if(A[k]===undefined||B[k]===undefined||JSON.stringify(A[k])===JSON.stringify(B[k])) return;
    const L=VSUP_LAB[k]||k, lab=L.charAt(0).toUpperCase()+L.slice(1);
    if(k==="g"&&Array.isArray(A.g)&&Array.isArray(B.g)){ const y0=+(B.year0??A.year0)||0; B.g.forEach((v,j)=>{ if(A.g[j]!==v) out.push({grp:"s",lab:`Crecimiento ${y0?y0+j+1:"año "+(j+1)}`,a:pct(A.g[j],1),b:pct(v,1)}); }); return; }
    const pctK=new Set(["m1","m5","wacc","tg","da","da5","sbc","capex","capex5","nwc","tax"]);
    out.push({grp:"s",lab,a:pctK.has(k)?pct(A[k],k==="wacc"||k==="tg"?2:1):k==="exit"||k==="pe"||k==="evm"?nf(A[k],1)+"x":vFmt(k,A[k]),b:pctK.has(k)?pct(B[k],k==="wacc"||k==="tg"?2:1):k==="exit"||k==="pe"||k==="evm"?nf(B[k],1)+"x":vFmt(k,B[k])}); });
  return out;
}
function vChangesModal(i){
  const x=cur.veredictos[i], prev=cur.veredictos[i-1], L=vChanges(x,prev)||[], v0=vValue(prev), v1=vValue(x), d=fin(v0)&&fin(v1)&&v0>0?(v1/v0-1)*100:NaN;
  const tb=(t,g)=>{ const r=L.filter(c=>c.grp===g); return r.length?`<tr class="grp"><td colspan="3">${t}</td></tr>${r.map(c=>`<tr><td style="text-align:left;font-family:var(--f-body)">${esc(c.lab)}</td><td>${esc(c.a)}</td><td><b>${esc(c.b)}</b></td></tr>`).join("")}`:""; };
  $("modal").innerHTML=`<div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><div class="eyebrow">${esc(cur.meta.name)} · veredicto del ${esc(fecha(x.fecha))}</div><h2 id="mTitle">Qué cambió frente al ${esc(fecha(prev.fecha))}</h2></div><button type="button" class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="scroll"><table><thead><tr><th style="text-align:left">Concepto</th><th>Antes</th><th>Ahora</th></tr></thead><tbody>${tb("Tu veredicto","v")}${tb("Supuestos del DCF","s")}</tbody></table></div>
    ${fin(v0)&&fin(v1)?`<p class="note" style="margin:0">Valor con esos supuestos: <b>${money(v0)}</b> → <b>${money(v1)}</b>${fin(d)?` (<span style="color:${d>=0?"var(--goodText)":"var(--critText)"}">${d>=0?"+":"−"}${nf(Math.abs(d),1)}%</span>)`:""}, con las cifras de la SEC actuales.</p>`:""}
    ${x.nota?`<div><span class="eyebrow">Nota</span><p style="margin:2px 0 0">${esc(x.nota)}</p></div>`:""}`;
  $("overlay").hidden=false; setTimeout(()=>{const b=$("modal").querySelector("[data-close]"); if(b) b.focus();},0);
}
function vPrice(x){ if(fin(+x.precio)&&+x.precio>0) return +x.precio; const Hs=cur._data&&cur._data.historico_precio&&cur._data.historico_precio.serie; if(!Hs||!x.fecha) return NaN; let p=null; for(const q of Hs){ if(q[0]<=x.fecha) p=q; else break; } return p?p[1]:NaN; }
function vValue(x){ try{ return valuation({v:Object.assign({},cur.v,x.supuestos||{},{price:cur.v.price})}).w; }catch(e){ return NaN; } }
function vRegister(){
  if(!cur) return; cur.veredictos=cur.veredictos||[]; const v=cur.verdict||{};
  const e={id:Date.now().toString(36),fecha:hoyIso(),recomendacion:v.rating||"",conviccion:fin(+v.conviction)?+v.conviction:null,comprar_por_debajo:fin(+v.buyBelow)?+v.buyBelow:null,
    horizonte:v.horizon||"",precio:fin(cur.v.price)?+(+cur.v.price).toFixed(2):null,nota:"",supuestos:vSnap()};
  const last=cur.veredictos.at(-1), same=last&&["recomendacion","conviccion","comprar_por_debajo"].every(k=>last[k]===e[k])&&JSON.stringify(last.supuestos)===JSON.stringify(e.supuestos);
  if(same&&last.fecha===e.fecha){ toast("Ese veredicto ya está registrado hoy"); return; }
  cur.veredictos.push(e); save(); renderTab(); renderHeader();
  toast(ghToken()?"Veredicto registrado. Pulsa «Guardar en GitHub» para conservarlo.":"Veredicto registrado en el borrador.");
}
function histHtml(){
  const L=(cur.veredictos||[]).map((x,i)=>({x,i})), P=cur.v.price;
  const rows=L.slice().reverse().map(({x,i},j,arr)=>{ const prev=i>0?cur.veredictos[i-1]:null, p0=vPrice(x), val=vValue(x), ch=fin(p0)&&fin(P)?(P/p0-1)*100:NaN, chg=vChanges(x,prev), b=`veredictos.${i}`;
    const chgTxt=!chg?`<span class="note">Primer veredicto</span>`:!chg.length?`<span class="note">Sin cambios</span>`:`<button type="button" class="vchg" data-vchg="${i}">${chg.length} ${chg.length===1?"cambio":"cambios"} <span aria-hidden="true">›</span></button>`;
    return `<tr><td>${esc(fecha(x.fecha))}</td>
      <td style="text-align:left;font-family:var(--f-body)">${EDIT?sel(b+".recomendacion",RATINGS):ratingPill(x.recomendacion)}</td>
      <td>${EDIT?nm(b+".conviccion",{lab:"Convicción",step:0.5}):fin(+x.conviccion)?nf(x.conviccion,x.conviccion%1?1:0)+"/5":"–"}</td>
      <td>${EDIT?nm(b+".comprar_por_debajo",{lab:"Comprar por debajo de"}):fin(+x.comprar_por_debajo)?money(+x.comprar_por_debajo):"–"}</td>
      <td>${money(val)}</td><td>${fin(p0)?money(p0):"–"}</td>
      <td>${fin(ch)?`<span style="color:${ch>=0?"var(--goodText)":"var(--critText)"}">${ch>=0?"+":""}${nf(ch,1)}%</span>`:"–"}</td>
      <td class="chg">${chgTxt}${EDIT?`<input type="text" class="ed" data-p="${b}.nota" value="${esc(x.nota||"")}" placeholder="Nota (opcional): por qué lo registras" aria-label="Nota">`:x.nota?`<span class="vn" title="${esc(x.nota)}">Con nota</span>`:""}</td>
      <td><button type="button" class="vx" data-vdel="${i}" aria-label="Borrar el veredicto del ${esc(fecha(x.fecha))}" title="Borrar">×</button></td></tr>`; }).join("");
  const Hs=cur._data&&cur._data.historico_precio&&cur._data.historico_precio.serie;
  const fvc=L.length&&Hs?`<section class="card" style="--tc:var(--c4)"><h2>Valor razonable frente al precio</h2><p class="sub">El precio diario frente al valor que daba tu DCF en cada veredicto registrado, tu precio de compra y el precio objetivo medio de los analistas. La distancia entre tu valor y el precio es el margen de seguridad; la distancia entre tu valor y el de los analistas, cuánto te separas del consenso.</p>
    <div class="cv h300"><canvas id="ch_vd_fv" role="img" aria-label="Valor razonable frente al precio"></canvas></div>
    <p class="note" style="margin:0">${(()=>{ const w=valuation(cur).w, p=cur.v.price; return fin(w)&&fin(p)?`Hoy: valor ${money(w)} y precio ${money(p)} → margen de seguridad <b style="color:${w>=p?"var(--goodText)":"var(--critText)"}">${w>=p?"+":"−"}${nf(Math.abs(w/p-1)*100,0)}%</b>. `:""; })()}${(()=>{ const w=valuation(cur).w, c=cur.v.cMean; return fin(w)&&fin(c)?`Analistas: ${money(c)} → tu valor está un <b>${nf(Math.abs(w/c-1)*100,0)}% ${w>=c?"por encima":"por debajo"}</b>. `:""; })()}Precio: Twelve Data (cierre diario, ajustado por splits). Analistas: precio objetivo medio, apuntado tras cada presentación de resultados. Valor: los supuestos de cada veredicto con las cifras de la SEC actuales; las líneas punteadas llevan tu valor y tu precio de compra de hoy hacia atrás, como referencia.</p></section>`:"";
  return fvc+`<section class="card vhist" id="vhist"><div class="vhhead"><h2>Historial de veredictos</h2><button type="button" class="btn-acc" id="btnVReg">Registrar veredicto de hoy</button></div>
    <p class="sub">Cada fila es un veredicto que registraste: tu recomendación, tu precio de compra y los supuestos del DCF de ese día. Probar y guardar supuestos no crea filas; solo el botón. ${EDIT?"Puedes corregir recomendación, convicción, precio de compra y nota.":"Para corregir una fila pulsa «Editar»; para borrarla, la ×."}</p>
    ${L.length?`<div class="scroll"><table><thead><tr><th>Fecha</th><th style="text-align:left">Recomendación</th><th>Convicción</th><th>Comprar por debajo de</th><th>Valor con esos supuestos</th><th>Precio ese día</th><th>Desde entonces</th><th style="text-align:left">Cambios</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">«Valor con esos supuestos» se recalcula con los supuestos de cada fila y las cifras de la SEC actuales, así que dos filas con el mismo valor tienen los mismos supuestos. «Cambios» compara con la fila anterior: púlsalo para ver el detalle. Hoy: ${money(P)}. Los cambios se conservan al pulsar «Guardar en GitHub».</p>`:`<p class="empty">Aún no hay veredictos registrados. Cuando tengas tu recomendación y tus supuestos listos, pulsa «Registrar veredicto de hoy».</p>`}</section>`;
}
function retHtml(vz,s){
  if(!vz.ok||!fin(cur.v.price)) return "";
  const P=cur.v.price, H=horizonMonths(), out=vz.sc.out.slice().sort((a,b)=>a.ps-b.ps);
  const up=v=>(v/P-1)*100, sg=(v,d=1)=>fin(v)?(v>=0?"+":"−")+nf(Math.abs(v),d)+"%":"–";
  const exp=up(vz.w), ann=(Math.pow(vz.w/P,12/H)-1)*100;
  const bear=out[0], bull=out.at(-1), downside=up(bear.ps), upside=up(bull.ps);
  const ratio=downside<0&&upside>0?upside/Math.abs(downside):NaN;
  const pLoss=out.filter(o=>o.ps<P).reduce((a,o)=>a+(+o.p||0),0);
  const w=vz.w, lad=[["Comprar",w/1.25,"--good"],["Acumular",w/1.10,"--c3"],["Mantener",w/0.90,"--c4"],["Reducir",Infinity,"--crit"]];
  let prev=0; const steps=lad.map(([n,hi,c])=>{ const r={n,lo:prev,hi,c}; prev=hi; return r; });
  const curStep=steps.find(x=>P>=x.lo&&P<x.hi)||steps.at(-1);
  const maxV=Math.max(w/0.90*1.12,P*1.05), minV=Math.min(P*0.9,w/1.25*0.8), Xp=v=>Math.max(0,Math.min(100,(v-minV)/(maxV-minV)*100));
  const tile=(k,v,n,cls)=>`<div class="rtile"><span>${k}</span><b class="num ${cls||""}">${v}</b><small>${n}</small></div>`;
  return `<section class="card" id="retCard"><h2>¿Cuánto puedo ganar o perder?</h2>
    <p class="sub">Con tus escenarios de la pestaña Valoración y la cotización de hoy (${money(P)}), a ${H} meses. Sin contar dividendos.</p>
    <div class="rtiles">
      ${tile("Rentabilidad esperada",sg(exp),`ponderada por probabilidad · ${sg(ann)} anual`,exp>=0?"up":"dn")}
      ${tile("Si sale bien",sg(upside),`escenario ${esc(bull.n.toLowerCase())} · ${money(bull.ps)}`,"up")}
      ${tile("Si sale mal",sg(downside),`escenario ${esc(bear.n.toLowerCase())} · ${money(bear.ps)}`,downside>=0?"up":"dn")}
      ${tile("Asimetría",fin(ratio)?nf(ratio,1)+" a 1":downside>=0?"Sin pérdida":"–",fin(ratio)?(ratio>=2?"se puede ganar bastante más de lo que se arriesga":ratio>=1?"algo más de subida que de bajada":"se arriesga más de lo que se puede ganar"):"ningún escenario queda por debajo de la cotización")}
      ${tile("Probabilidad de perder",nf(pLoss,0)+"%",pLoss?"suma de los escenarios por debajo de la cotización":"ningún escenario por debajo del precio actual",pLoss>=40?"dn":"")}
    </div>
    <div class="g2" style="margin-top:14px;gap:18px;align-items:start">
      <div><div class="pxh">Escenarios</div><div class="scroll"><table><thead><tr><th>Escenario</th><th>Prob.</th><th>Valor</th><th>Potencial</th></tr></thead><tbody>
        ${out.map(o=>`<tr><td>${esc(o.n)}</td><td>${nf(o.p,0)}%</td><td>${money(o.ps)}</td><td><span class="pill ${o.ps>=P?"up":"down"}">${sg(up(o.ps))}</span></td></tr>`).join("")}
        <tr class="em"><td>Ponderado</td><td>100%</td><td>${money(w)}</td><td><span class="pill ${w>=P?"up":"down"}">${sg(exp)}</span></td></tr></tbody></table></div></div>
      <div><div class="pxh">Qué haría según el precio</div>
        <div class="ladder">${steps.map(x=>`<span style="flex:${Math.max(6,Xp(Math.min(x.hi,maxV))-Xp(Math.max(x.lo,minV)))};--lc:var(${x.c})" class="${x===curStep?"on":""}">${x.n}</span>`).join("")}<i style="left:${Xp(P)}%"></i></div>
        <div class="lrows">${steps.map(x=>`<div class="${x===curStep?"on":""}"><i style="background:var(${x.c})"></i><b>${x.n}</b><span>${x.lo<=0?`por debajo de ${money(x.hi)}`:x.hi===Infinity?`por encima de ${money(x.lo)}`:`de ${money(x.lo)} a ${money(x.hi)}`}</span></div>`).join("")}</div>
        <p class="note" style="margin-top:6px">Tramos según la regla del modelo (potencial frente a tu valor de ${money(w)}). Hoy: <b>${esc(curStep.n)}</b>${s.total<50?"; con una puntuación inferior a 50 el modelo sugiere evitarla":curStep.n==="Comprar"&&s.total<65?"; para «Comprar» el modelo pide además una puntuación de 65":""}. Tu zona de compra: por debajo de ${money(cur.verdict.buyBelow)}.</p></div>
    </div>
  </section>`;
}
R.verdict=()=>{
  const vz=valuation(cur), s=scorecard(cur,vz), v=cur.verdict;
  return `
  <div class="g3">
    <section class="card"><h2>Puntuación global</h2><div class="gaugebox cv h200"><canvas id="ch_vd_gauge" role="img" aria-label="Puntuación global"></canvas><div class="gaugeval"><b>${nf(s.total,0)}</b><span class="note">de 100</span></div></div></section>
    <section class="card"><h2>Recomendación</h2>
      <div class="eyebrow">Mi recomendación</div><div class="bigrate">${EDIT?sel("verdict.rating",RATINGS):esc(v.rating)}</div>
      <div>${ratingPill(v.rating)}</div>
      <div class="eyebrow" style="margin-top:8px">Sugerencia del modelo</div><div>${ratingPill(s.sug)} <span class="note">puntuación ${nf(s.total,0)}, potencial ${pct(s.up*100)}</span></div>
      <div class="eyebrow" style="margin-top:8px">Convicción</div><div>${sc("verdict.conviction")}</div>
      <div class="eyebrow" style="margin-top:8px">Horizonte</div><div>${ln("verdict.horizon",{ph:"Horizonte"})}</div>
    </section>
    <section class="card"><h2>Desglose</h2>
      <div class="scroll"><table><thead><tr><th>Área</th><th>Nota</th><th>Peso</th><th>Puntos</th></tr></thead><tbody>
      ${s.dims.map(d=>`<tr><td><a href="#${d.tab}" data-go="${d.tab}" style="color:inherit">${d.n}</a></td><td>${nf(d.s,1)}</td><td>${d.w}%</td><td>${fin(d.s)?nf(d.s/5*d.w,1):"–"}</td></tr>`).join("")}
      <tr class="em"><td>Total</td><td></td><td>100%</td><td>${nf(s.total,1)}</td></tr></tbody></table></div>
      <p class="note">Sugerencia: Comprar con puntuación ≥ 65 y potencial ≥ 25%; Acumular con potencial ≥ 10%; Mantener entre −10% y +10%; Reducir por debajo; Evitar si la puntuación baja de 50.</p>
    </section>
  </div>
  <div class="g2">
    <section class="card"><h2>Perfil de la compañía</h2><div class="cv h300"><canvas id="ch_vd_radar" role="img" aria-label="Radar de puntuación"></canvas></div></section>
    <section class="card"><h2>Precio frente a niveles</h2><p class="sub">Dónde cotiza respecto a la zona de compra, el valor del modelo y el consenso.</p>
      <div id="levels" class="levels"></div>
      <div class="facts" style="margin-top:12px">
        <div class="k">Zona de compra por debajo de</div><div class="v">${EDIT?nm("verdict.buyBelow",{lab:"Zona de compra"}):money(v.buyBelow)}</div><div></div>
        <div class="k">Valor razonable (modelo)</div><div class="v">${money(vz.w)}</div><div></div>
        <div class="k">Consenso de analistas</div><div class="v">${money(cur.v.cMean)}</div><div></div>
        <div class="k">Margen de seguridad hoy</div><div class="v">${pct((1-cur.v.price/vz.w)*100)}</div><div></div>
      </div></section>
  </div>
  ${retHtml(vz,s)}
  <section class="card conclusion"><h2>Conclusión</h2>${tx("verdict.summary",{rows:5})}</section>
  ${histHtml()}
  <div class="g3">
    <section class="card listcard" style="--tc:var(--c3)"><h2>A favor</h2>${ls("verdict.bull")}</section>
    <section class="card listcard" style="--tc:var(--c8)"><h2>En contra</h2>${ls("verdict.bear")}</section>
    <section class="card listcard" style="--tc:var(--c4)"><h2>Qué vigilar</h2>${ls("verdict.watch")}</section>
  </div>
  <section class="card"><h2>Notas</h2><textarea data-p="notes" rows="5" aria-label="Notas" placeholder="Tus notas sobre la compañía: dudas, ideas, cuándo revisar la tesis...">${esc(cur.notes||"")}</textarea></section>
  <p class="note">Herramienta de análisis, no una recomendación de inversión personalizada. ${esc(dataStamp())}</p>`;
};
function drawLevels(){
  const el=$("levels"); if(!el) return; const vz=valuation(cur), P=cur.v.price;
  const pts=[{n:"Zona de compra",v:cur.verdict.buyBelow,c:"--good"},{n:"Valor del modelo",v:vz.w,c:"--tcx"},{n:"Consenso",v:cur.v.cMean,c:"--c4"}].filter(p=>fin(p.v));
  if(!fin(P)){el.innerHTML="";return;}
  const all=[P,...pts.map(p=>p.v)]; let mn=Math.min(...all), mx=Math.max(...all); const pad=(mx-mn)*.1||mx*.1; mn-=pad; mx+=pad;
  const X=v=>(v-mn)/(mx-mn)*100, bb=cur.verdict.buyBelow;
  pts.sort((a,b)=>a.v-b.v); let lastX=-99, row=0; pts.forEach(p=>{ const x=X(p.v); row=x-lastX<16?1-row:0; p.row=row; lastX=x; });
  const up=v=>(v/P-1)*100, sg=v=>(v>=0?"+":"−")+nf(Math.abs(v),0)+"%";
  el.innerHTML=`<div class="track">${fin(bb)?`<i class="buyz" style="width:${Math.max(0,Math.min(100,X(bb)))}%"></i>`:""}</div>
    <div class="now ${X(P)<14?"l":X(P)>86?"r":""}" style="left:${X(P)}%"><b>Hoy ${money(P)}</b><i></i></div>`+
    pts.map(p=>`<div class="mk r${p.row}" style="left:${X(p.v)}%;--mc:var(${p.c})"><i></i><b>${nf(p.v,0)}</b><span>${p.n}</span><em>${sg(up(p.v))}</em></div>`).join("");
}

/* ================= PESTAÑAS: GRÁFICOS ================= */
const C={};
function radarCfg(labels,data,color,max=5){return {type:"radar",data:{labels,datasets:[{label:"Puntuación",data,borderColor:color,backgroundColor:alpha(color,.18),pointBackgroundColor:color,pointRadius:4}]},
  options:{plugins:{legend:{display:false},tooltip:tipU("/ 5")},scales:{r:{min:0,max,ticks:{stepSize:1,backdropColor:"transparent",color:V("--muted")},grid:{color:V("--grid")},angleLines:{color:V("--grid")},pointLabels:{color:V("--ink2"),font:{size:11.5,weight:"600"}}}}}};}
function hbarCfg(labels,data,color,max,u=""){return {type:"bar",data:{labels,datasets:[{data,backgroundColor:color,borderRadius:4}]},
  options:{indexAxis:"y",plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>nf(c.parsed.x,1)+" "+u}}},scales:{x:{...axisY({max}),min:0},y:{grid:{display:false},border:{display:false},ticks:{color:V("--ink2")}}}}};}
let SEGMODE=lsGet("valorador.segmode")||"";
const GENERIC=/^(product|service|products|services|product and service|other revenue|other)$/i;
const SEG_ES={"Retail Energy Charge In ERCOT": "Venta minorista de luz en Texas", "Retail Energy Charge In Northeast/Midwest": "Venta minorista en el noreste y medio oeste", "Wholesale Generation Revenue From ERCOT": "Venta mayorista de energía (ERCOT, PJM y otros mercados)", "Revenue From Other Wholesale Contracts": "Otros contratos mayoristas", "Capacity Revenue": "Pagos por capacidad (neto)", "Business Interruption Insurance Proceeds": "Indemnizaciones de seguros", "Transferable Production Tax Credit Revenues": "Créditos fiscales transferibles (nuclear y solar)", "Transferable Nuclear Production Tax Credit Revenues": "Créditos fiscales nucleares transferibles", "Total Other Revenues": "Otros ingresos (total)", "Intangible Amortization And Other Revenues": "Amortización de intangibles y otros ingresos", "Retail Segment": "Minorista (venta de luz)", "East Segment": "Generación Este (PJM y Nueva Inglaterra)", "Texas Segment": "Generación Texas", "West Segment": "Generación Oeste (California)", "Asset Closure Segment": "Cierre de centrales", "Google Services": "Servicios de Google", "Google Cloud": "Google Cloud", "Other Operating Segment": "Otras actividades", "Google Advertising Revenue": "Publicidad de Google", "Google Search & Other": "Búsqueda y otros", "Subscriptions, Platforms, And Devices Revenue": "Suscripciones, plataformas y dispositivos", "YouTube Advertising Revenue": "Publicidad en YouTube", "Google Network": "Red de socios de Google", "Advertising": "Publicidad", "Other Revenue": "Otros ingresos", "North America Segment": "Norteamérica", "Amazon Web Services Segment": "AWS (nube)", "International Segment": "Internacional", "Online Stores": "Tiendas online", "Third-Party Seller Services": "Servicios a vendedores externos", "Advertising Services": "Publicidad", "Subscription Services": "Suscripciones", "Physical Stores": "Tiendas físicas", "Other Services": "Otros servicios", "Amazon Web Services": "AWS (nube)", "Semiconductor Solutions": "Semiconductores", "Infrastructure Software": "Software de infraestructura (VMware)", "Product": "Productos", "Service": "Servicios", "Subscriptions and Services": "Suscripciones y servicios", "PepsiCo Beverages North America": "Bebidas Norteamérica", "PepsiCo Foods North America": "Alimentos Norteamérica", "Europe, Middle East & Africa (Segment)": "Europa, Oriente Medio y África", "Latin America Foods (Segment)": "Alimentos Latinoamérica", "International Beverage Franchise": "Franquicia internacional de bebidas", "Asia Pacific Foods (Segment)": "Alimentos Asia-Pacífico", "License": "Licencias", "Professional Services and Other": "Servicios profesionales y otros", "Reportable Segment": "Segmento único", "Cloud Revenues": "Nube (total)", "Cloud Infrastructure": "Infraestructura en la nube (OCI)", "Software Revenues": "Software (total)", "Software Support": "Soporte de software", "Cloud Applications": "Aplicaciones en la nube", "Software License": "Licencias de software", "Cloud And Software Business": "Nube y software", "Services Business": "Servicios", "Hardware Business": "Hardware"};
const segName=n=>{ const m=(cur.business&&cur.business.segNames)||{}; return m[n]||SEG_ES[n]||n; };
let SKP=lsGet("valorador.skp")||"q";
function sankeyHtml(){
  if(!window.Cuenta) return "";
  const P=Cuenta.periods(cur._data); if(!P.length) return "";
  const per=P.find(p=>p.id===SKP)||P[0], B=Cuenta.build(cur._data,per,{segName}), M=B&&B.model;
  const btn=P.map(p=>`<button type="button" data-skp="${p.id}" aria-pressed="${p.id===per.id}">${esc(p.name)}</button>`).join("");
  const body=B?B.svg:`<p class="empty">Faltan cifras de la SEC (ingresos, beneficio operativo o neto) para dibujar este periodo.</p>`;
  const notes=[]; if(M){ if(!fin(M.gp)) notes.push("La compañía no declara coste de ventas: los costes van en un solo bloque."); if(!M.segs) notes.push("Sin desglose de ingresos que cuadre con el total en la SEC.");
    if(M.op>=0&&M.nonop>0) notes.push(`Otros ingresos no operativos de ${nf(M.nonop)} (intereses, inversiones…).`); }
  return `<section class="card"><div style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between"><h2 style="margin:0">La cuenta de resultados de un vistazo</h2><div class="seg" role="group" aria-label="Periodo">${btn}</div></div>
    <p class="sub">De los ingresos al beneficio neto, en M ${esc(ccy())}: en verde lo que queda, en rojo lo que se va en costes, impuestos y otros gastos. ${M&&M.segs?"Los ingresos se desglosan por segmento o producto según la SEC.":""}</p>
    <div class="scroll">${body}</div>
    <p class="note">Fuente: SEC EDGAR · ${esc(per.form||"")} · <a href="${esc(per.url||"#")}" target="_blank" rel="noopener">${esc(per.name)}</a>${per.fecha?" · presentado el "+esc(fecha(per.fecha)):""}. ${M&&M.items.some(x=>/^Otros/.test(x.n))?"«Otros gastos/costes operativos» es la diferencia hasta el beneficio operativo (logística, amortizaciones, deterioros…).":""}${notes.length?" "+esc(notes.join(" ")):""}</p></section>`;
}
function autoSegs(kind){
  const S=cur._data&&cur._data.segmentos; if(!S) return null;
  let rows=(S[kind]||[]).filter(x=>!x.ajuste&&(x.trimestral||[]).length);
  if(kind==="producto"){ const spec=rows.filter(x=>!GENERIC.test(x.nombre.trim())); if(spec.length>=3) rows=spec; }
  if(rows.length<2) return null;
  const lastEnd=rows.map(x=>x.trimestral.at(-1).periodo_fin).sort().at(-1);
  rows=rows.filter(x=>x.trimestral.at(-1).periodo_fin===lastEnd);
  /* subtotales (p. ej. «Google Advertising» = Search + YouTube + Network): se quitan */
  const lv=x=>x.trimestral.at(-1).valor;
  rows=rows.filter(x=>{ const others=rows.filter(y=>y!==x&&lv(y)<lv(x)); const n=others.length; if(n<2||n>12) return true;
    for(let mask=3;mask<(1<<n);mask++){ if((mask&(mask-1))===0) continue; let t=0; for(let i=0;i<n;i++) if(mask&(1<<i)) t+=lv(others[i]); if(Math.abs(t/lv(x)-1)<0.001) return false; } return true; });
  if(rows.length<2) return null;
  const totQ=((cur._data.resultados.ingresos||{}).trimestral||[]).find(q=>q.periodo_fin===lastEnd);
  { const ref=totQ?totQ.valor:rows.reduce((a,x)=>a+Math.max(0,lv(x)),0); rows=rows.filter(x=>lv(x)>0&&lv(x)>=ref*0.01); if(rows.length<2) return null; }   /* negativos y partidas de menos del 1% van a «Otros y ajustes» */
  const sum0=rows.reduce((a,x)=>a+lv(x),0);
  if(totQ&&Math.abs(totQ.valor-sum0)>sum0*0.01){ const rest=totQ.valor-sum0;
    rows=rows.concat([{nombre:"Otros y ajustes (resto de líneas, coberturas y eliminaciones)",trimestral:[{periodo:rows[0].trimestral.at(-1).periodo,periodo_fin:lastEnd,valor:rest}],resto:true}]); }
  const prevLab=l=>{const m=/^(\d)T(\d{2})$/.exec(l); return m?`${m[1]}T${String(+m[2]-1).padStart(2,"0")}`:"";};
  const tot=rows.reduce((a,x)=>a+x.trimestral.at(-1).valor,0);
  return {kind,lastEnd,lastLab:rows[0].trimestral.at(-1).periodo,tot,fuente:S.informes&&S.informes.at(-1),rows:rows.map(x=>{const t=x.trimestral, l=t.at(-1), pv=t.find(q=>q.periodo===prevLab(l.periodo));
    const op=(x.operativo_trimestral||[]).find(q=>q.periodo_fin===l.periodo_fin);
    return {n:segName(x.nombre),resto:!!x.resto,t,v:l.valor,share:l.valor/tot*100,yoy:pv&&pv.valor>0?(l.valor/pv.valor-1)*100:NaN,opm:op&&l.valor>0?op.valor/l.valor*100:NaN};})};
}
function segPick(){ const sg=autoSegs("segmento"), pr=autoSegs("producto");
  const pref=SEGMODE||((cur.business&&cur.business.segView)||"");
  const want=pref==="producto"?pr||sg:pref==="segmento"?sg||pr:(pr&&pr.rows.length>=3?pr:sg||pr); return {sg,pr,cur:want}; }
function segHtml(){
  const {sg,pr,cur:A}=segPick(); if(!A) return "";
  const seg=sg&&pr?`<div class="seg tbl" role="group" aria-label="Desglose" style="width:max-content;max-width:100%">${[["segmento","Segmentos"],["producto","Productos"]].map(([k,l])=>`<button type="button" data-segmode="${k}" aria-pressed="${A.kind===k}">${l}</button>`).join("")}</div>`:"";
  const src=A.fuente?`<a class="rsrc off" href="${esc(A.fuente.url)}" target="_blank" rel="noopener" title="${esc(A.fuente.fuente)}">${esc(A.fuente.formulario)} · ${esc(fecha(A.fuente.fecha_presentacion))}</a>`:"";
  const hasOp=A.rows.some(r=>fin(r.opm));
  return `<section class="card"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start"><div><h2>Ingresos por ${A.kind==="segmento"?"segmento":"línea de producto"} (SEC)</h2>
    <p class="sub">Automático, del XBRL de los informes ${src}. Nombres traducidos; las partidas negativas o pequeñas se agrupan en «Otros y ajustes». Millones de ${esc(ccy())}.</p>${cur.business&&cur.business.segExplain?`<p class="metaline">💡 ${esc(cur.business.segExplain)}</p>`:""}</div>${seg}</div>
    <div class="g2"><div class="cv ${A.rows.filter(r=>!r.resto).length>4?"h340":"h300"}"><canvas id="ch_bz_segq" role="img" aria-label="Ingresos trimestrales por segmento"></canvas></div>
    <div class="scroll"><table><thead><tr><th>${esc(A.lastLab)}</th><th>Ingresos</th><th>% del total</th><th>Interanual</th>${hasOp?"<th>Margen op.</th>":""}</tr></thead><tbody>
    ${A.rows.map(r=>`<tr><td style="white-space:normal">${esc(r.n)}</td><td>${nf(r.v/M6)}</td><td>${pct(r.share,0)}</td><td>${fin(r.yoy)?`<span style="color:${r.yoy>=0?"var(--goodText)":"var(--critText)"}">${r.yoy>=0?"+":""}${nf(r.yoy,1)}%</span>`:"–"}</td>${hasOp?`<td>${pct(r.opm,0)}</td>`:""}</tr>`).join("")}
    <tr class="em"><td>Total</td><td>${nf(A.tot/M6)}</td><td>100%</td><td></td>${hasOp?"<td></td>":""}</tr></tbody></table></div></div></section>`;
}
function segQCfg(){ const A0=segPick().cur; if(!A0) return null; const cat=CAT(), A={...A0,rows:A0.rows.filter(r=>!r.resto)};
  const labs=[...new Set(A.rows.flatMap(r=>r.t.map(q=>q.periodo_fin)))].sort().slice(-8);
  const lab=pf=>{for(const r of A.rows){const q=r.t.find(x=>x.periodo_fin===pf); if(q) return q.periodo;} return pf;};
  return {type:"bar",data:{labels:labs.map(lab),datasets:A.rows.map((r,i)=>({label:r.n,data:labs.map(pf=>{const q=r.t.find(x=>x.periodo_fin===pf); return q?q.valor/M6:null;}),backgroundColor:cat[i%8]}))},
    options:{plugins:{legend:legend(A.rows.length),tooltip:tipU("M"+ccy())},scales:{x:{...axisX,stacked:true},y:{...axisY(),stacked:true}}}};
}
function mixCfg(){ const A=segPick().cur;
  const segs=A?A.rows.map(r=>({n:r.n,v:r.v/M6})):cur.business.segments.filter(s=>fin(+s.v)&&+s.v>0), cat=CAT(), tot=segs.reduce((a,s)=>a+ +s.v,0);
  return {type:"doughnut",data:{labels:segs.map(s=>s.n),datasets:[{data:segs.map(s=>+s.v),backgroundColor:segs.map((_,i)=>cat[i%8]),borderColor:V("--surface"),borderWidth:2}]},
    options:{cutout:"58%",plugins:{legend:{position:"right",labels:{color:V("--ink2"),generateLabels:ch=>ch.data.labels.map((l,i)=>({text:`${l} · ${nf(ch.data.datasets[0].data[i]/tot*100,0)}%`,fillStyle:ch.data.datasets[0].backgroundColor[i],strokeStyle:"transparent",pointStyle:"circle",index:i,fontColor:V("--ink2")}))}},
      tooltip:{callbacks:{label:c=>`${c.label}: ${nf(c.parsed,0)} (${nf(c.parsed/tot*100,1)}%)`}}}}};}
function marginSets(){const f=cur.fin, cat=CAT(); const mg=k=>f.rev.map((v,i)=>fin(v)&&fin(f[k][i])?f[k][i]/v*100:null);
  return [{label:"Margen bruto",data:mg("gross"),borderColor:cat[6],backgroundColor:cat[6]},{label:"Margen EBITDA",data:mg("ebitda"),borderColor:cat[3],backgroundColor:cat[3]},{label:"Margen "+lc(f.profitLabel),data:mg("profit"),borderColor:cat[0],backgroundColor:cat[0]},{label:"Margen neto",data:mg("ni"),borderColor:cat[2],backgroundColor:cat[2]},{label:"Margen de FCF",data:mg("fcf"),borderColor:cat[1],backgroundColor:cat[1]}].filter(d=>(d.data||[]).some(fin));}
C.overview=()=>{
  const s=scorecard(cur), f=cur.fin, sc=finScale(), cat=CAT();
  mk("ch_ov_radar",radarCfg(s.dims.map(d=>d.n),s.dims.map(d=>fin(d.s)?+d.s.toFixed(2):null),V("--tcx")));
  mk("ch_ov_rev",{type:"bar",data:{labels:f.years,datasets:[{label:"Ingresos",data:sc1(f.rev,sc.d),backgroundColor:cat[0]},{label:f.profitLabel,data:sc1(f.profit,sc.d),backgroundColor:cat[1]}]},
    options:{plugins:{legend:legend(2),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}});
};
C.business=()=>{
  { const G=geoRows(); if(G&&G.rows.length&&$("ch_bz_geo")) mk("ch_bz_geo",hbarCfg(G.rows.map(r=>r.n),G.rows.map(r=>+(r.share||0).toFixed(1)),V("--tcx"),Math.min(100,Math.ceil(Math.max(...G.rows.map(r=>r.share||0))/10)*10),"%")); }
  mk("ch_bz_mix",mixCfg()); { const c=segQCfg(); if(c) mk("ch_bz_segq",c); }
  const q=cur.business.quality; mk("ch_bz_q",hbarCfg(q.map(x=>x.n),q.map(x=>+x.s),V("--tcx"),5,"/ 5"));
};
const INV_VIEWS=[
 {id:"capex",b:"Capex",sub:"Capex sobre ingresos, sobre caja operativa y frente a las amortizaciones, en %. Por encima del 100% de la caja operativa invierte más de lo que genera; por encima del 100% de las amortizaciones invierte para crecer, no solo para mantener."},
 {id:"sbc",b:"Acciones",sub:"La inversión «oculta» de las compañías de software: el pago en acciones a empleados. Barras: FCF antes y después de restarlo. Líneas: pago en acciones sobre ingresos y variación anual de las acciones diluidas (%)."},
 {id:"id",b:"I+D",sub:"Lo que invierte en producto e ingeniería, que en las compañías de software y tecnología pesa más que el capex. Barras: gasto en I+D. Líneas: I+D sobre ingresos y reinversión total (I+D + capex) sobre ingresos, en %."},
 {id:"uso",b:"Destino de la caja",sub:"Qué hace la compañía con la caja que genera: FCF frente a recompras y dividendos, y el pago en acciones que las recompras tienen que compensar."}];
const hasRD=()=>!!(cur.fin.rd||[]).some(v=>fin(v)&&v>0);
const invViews=()=>INV_VIEWS.filter(v=>v.id!=="id"||hasRD());
const rdIsTech=()=>/Technology/.test(cur.fin.rdTag||"");
function invAuto(){ const f=cur.fin, L=f.years.length-1, r=f.rev[L], cx=f.capex[L], sb=f.sbc[L], rd=(f.rd||[])[L];
  if(fin(r)&&r>0&&fin(cx)&&cx/r>0.08) return "capex"; if(hasRD()&&fin(r)&&r>0&&fin(rd)&&rd/r>0.15) return "id"; if(fin(r)&&r>0&&fin(sb)&&sb/r>0.08) return "sbc"; return "uso"; }
function invView(){ const m=lsGet("valorador.inv."+cur._t), a=cur.vistaInversion, ok=id=>invViews().some(v=>v.id===id); return ok(m)?m:ok(a)?a:invAuto(); }
function invSub(id){ const v=INV_VIEWS.find(x=>x.id===id); return v.sub+(id==="id"&&rdIsTech()?" La compañía no publica I+D como tal: se usa su partida «Tecnología e infraestructura» (incluye también servidores y centros de datos), por eso sale alta.":""); }
function invFoot(id){ return id==="capex"?`Cómo se calculan: <span>Capex / ingresos${info("capex_ingresos")}</span><span>Capex / caja operativa${info("capex_ocf")}</span><span>Capex / amortizaciones</span>`
  :id==="id"?`Cómo se calculan: <span>I+D / ingresos</span><span>(I+D + capex) / ingresos</span><span>Fuente: ${rdIsTech()?"«Technology and infrastructure» (etiqueta propia de la compañía)":"ResearchAndDevelopmentExpense"} · SEC</span>`
  :id==="sbc"?`Cómo se calculan: <span>Pago en acciones / ingresos${info("sbc_ingresos")}</span><span>Variación de acciones${info("dilucion")}</span><span>FCF − pago en acciones</span>`
  :`Cómo se calculan: <span>FCF${info("fcf")}</span><span>Rentabilidad para el accionista${info("rentab_accionista")}</span><span>Recompras y dividendos: estado de flujos de caja (SEC)</span>`; }
function invChart(){ const f=cur.fin, sc=finScale(), cat=CAT(), id=invView(), yrs=f.years;
  const pc=(a,b)=>a.map((v,i)=>fin(v)&&fin(b[i])&&b[i]>0?v/b[i]*100:null);
  if(id==="capex"){ const ds=[{label:"Capex / ingresos",data:pc(f.capex,f.rev),borderColor:cat[0],backgroundColor:cat[0]},{label:"Capex / caja operativa",data:pc(f.capex,f.ocf),borderColor:cat[1],backgroundColor:cat[1]},
      {label:"Capex / amortizaciones",data:pc(f.capex,f.da),borderColor:cat[2],backgroundColor:cat[2],hidden:false},
      {label:"100%",data:yrs.map(()=>100),borderColor:V("--muted"),borderDash:[4,4],borderWidth:1.5,pointRadius:0,pointHoverRadius:0}].filter(d=>d.data.some(fin));
    return {type:"line",data:{labels:yrs,datasets:ds},options:{plugins:{legend:legend(ds.length),tooltip:{filter:it=>it.dataset.label!=="100%",callbacks:{label:c=>`${c.dataset.label}: ${nf(c.parsed.y,0)}%`}}},scales:{x:axisX,y:axisY({suf:"%"})}}}; }
  if(id==="id"){ const i0=Math.max(0,f.rd.findIndex(v=>fin(v)&&v>0)), i1=f.rd.length-[...f.rd].reverse().findIndex(v=>fin(v)&&v>0), cut=a=>(a||[]).slice(i0,i1), yrs2=yrs.slice(i0,i1);
    const rd=cut(f.rd), rv=cut(f.rev), cx=cut(f.capex), mx=Math.max(0,...rd.filter(fin));
    const sc=mx>=20000?{d:1000,u:"mil M"+ccy()}:{d:1,u:"M"+ccy()};
    const tot=rd.map((v,i)=>fin(v)?v+(fin(cx[i])?cx[i]:0):null);
    const ds=[{type:"bar",label:rdIsTech()?"Tecnología e infraestructura":"Gasto en I+D",data:sc1(rd,sc.d),backgroundColor:alpha(cat[0],.75),yAxisID:"y"},
      {type:"line",label:rdIsTech()?"Tecnología / ingresos":"I+D / ingresos",data:pc(rd,rv),borderColor:cat[1],backgroundColor:cat[1],yAxisID:"y1",order:-1},
      {type:"line",label:rdIsTech()?"(Tecnología + capex) / ingresos":"(I+D + capex) / ingresos",data:pc(tot,rv),borderColor:cat[2],backgroundColor:cat[2],borderDash:[5,4],yAxisID:"y1",order:-1}].filter(d=>d.data.some(fin));
    return {type:"bar",data:{labels:yrs2,datasets:ds},options:{plugins:{legend:(()=>{const l=legend(ds.length); l.labels={...(l.labels||{}),sort:(a,b)=>a.datasetIndex-b.datasetIndex}; return l;})(),tooltip:{callbacks:{label:c=>c.dataset.yAxisID==="y1"?`${c.dataset.label}: ${nf(c.parsed.y,1)}%`:`${c.dataset.label}: ${nf(c.parsed.y,sc.d>1?1:0)} ${sc.u}`}}},
      scales:{x:axisX,y:axisY(),y1:{...axisY({suf:"%"}),position:"right",grid:{drawOnChartArea:false}}}}}; }
  if(id==="sbc"){ const after=f.fcf.map((v,i)=>fin(v)&&fin(f.sbc[i])?v-f.sbc[i]:null);
    const dil=f.dilA.map((v,i)=>i>0&&fin(v)&&fin(f.dilA[i-1])&&f.dilA[i-1]>0?(v/f.dilA[i-1]-1)*100:null);
    const ds=[{type:"bar",label:"FCF",data:sc1(f.fcf,sc.d),backgroundColor:alpha(cat[0],.45),yAxisID:"y"},{type:"bar",label:"FCF después del pago en acciones",data:sc1(after,sc.d),backgroundColor:cat[0],yAxisID:"y"},
      {type:"line",label:"Pago en acciones / ingresos",data:pc(f.sbc,f.rev),borderColor:cat[1],backgroundColor:cat[1],yAxisID:"y1",order:-1},
      {type:"line",label:"Variación de acciones",data:dil,borderColor:cat[3]||cat[2],backgroundColor:cat[3]||cat[2],yAxisID:"y1",order:-1}].filter(d=>d.data.some(fin));
    return {type:"bar",data:{labels:yrs,datasets:ds},options:{plugins:{legend:(()=>{const l=legend(ds.length); l.labels={...(l.labels||{}),sort:(a,b)=>a.datasetIndex-b.datasetIndex}; return l;})(),tooltip:{callbacks:{label:c=>c.dataset.yAxisID==="y1"?`${c.dataset.label}: ${nf(c.parsed.y,1)}%`:`${c.dataset.label}: ${nf(c.parsed.y,sc.d>1?1:0)} ${sc.u}`}}},
      scales:{x:axisX,y:axisY(),y1:{...axisY({suf:"%"}),position:"right",grid:{drawOnChartArea:false}}}}}; }
  const neg=a=>a.map(v=>fin(v)?-Math.abs(v):null);
  const ds=[{label:"FCF generado",data:sc1(f.fcf,sc.d),backgroundColor:cat[0],stack:"a"},
    {label:"Recompras",data:sc1(neg(f.buyb),sc.d),backgroundColor:cat[1],stack:"b"},{label:"Dividendos",data:sc1(neg(f.divs),sc.d),backgroundColor:cat[2],stack:"b"},
    {type:"line",label:"Pago en acciones",data:sc1(neg(f.sbc),sc.d),borderColor:V("--muted"),backgroundColor:V("--muted"),borderDash:[4,4],borderWidth:1.5}].filter(d=>d.data.some(v=>fin(v)&&v!==0));
  return {type:"bar",data:{labels:yrs,datasets:ds},options:{plugins:{legend:legend(ds.length),tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${nf(Math.abs(c.parsed.y),sc.d>1?1:0)} ${sc.u}`}}},scales:{x:{...axisX,stacked:true},y:{...axisY(),stacked:true}}}}; }
C.financial=()=>{
  drawRatioCharts();
  const f=cur.fin, sc=finScale(), cat=CAT();
  mk("ch_fn_rev",{type:"bar",data:{labels:f.years,datasets:[{label:"Ingresos",data:sc1(f.rev,sc.d),backgroundColor:cat[0]},{label:f.profitLabel,data:sc1(f.profit,sc.d),backgroundColor:cat[1]}]},options:{plugins:{legend:legend(2),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}});
  const mds=marginSets();
  mk("ch_fn_mg",{type:"line",data:{labels:f.years,datasets:mds},options:{spanGaps:false,plugins:{legend:legend(mds.length),tooltip:tipU("%")},scales:{x:axisX,y:axisY({suf:"%",zero:false})}}});
  const cds=[{label:"Beneficio neto",data:sc1(f.ni,sc.d),backgroundColor:cat[0]},{label:"Flujo de caja libre",data:sc1(f.fcf,sc.d),backgroundColor:cat[1]},{label:"Capex",data:sc1(f.capex,sc.d),backgroundColor:cat[2]}].filter(d=>d.data.some(v=>v!=null));
  mk("ch_fn_cash",{type:"bar",data:{labels:f.years,datasets:cds},options:{plugins:{legend:legend(cds.length),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}});
  { const q=f.qrev; if(q){const big1=Math.max(...q.values.filter(fin))>=20000, d=big1?1000:1;
    mk("ch_fn_q",{type:"bar",data:{labels:q.labels,datasets:[{label:"Ingresos",data:q.values.map(v=>fin(v)?v/d:null),backgroundColor:q.labels.map(l=>/gu[ií]a|e$/i.test(l)?alpha(V("--tcx"),.45):V("--tcx"))}]},options:{plugins:{legend:{display:false},tooltip:tipU(big1?"mil M"+ccy():"M"+ccy())},scales:{x:axisX,y:axisY()}}});}
    mk("ch_fn_conv",invChart()); }
  { const lab=f.years, nd=f.debtA.map((d,i)=>fin(d)&&fin(f.cashA[i])?(d-f.cashA[i])/sc.d:null);
    mk("ch_fn_debt",{type:"bar",data:{labels:lab,datasets:[{label:"Deuda",data:sc1(f.debtA,sc.d),backgroundColor:cat[1]},{label:"Caja",data:sc1(f.cashA,sc.d),backgroundColor:cat[0]},{type:"line",label:"Deuda neta",data:nd,borderColor:V("--ink"),backgroundColor:V("--ink"),borderDash:[5,4],pointRadius:3}]},
      options:{plugins:{legend:legend(3),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY({zero:false})}}});
    { const st=bondState(), mix=bondMix(st);
      if(mix.length) mk("ch_fn_mix",{type:"doughnut",data:{labels:mix.map(x=>x[0]),datasets:[{data:mix.map(x=>x[1]/sc.d),backgroundColor:mix.map(x=>V(TIPO_COL[x[0]]||"--muted")),borderColor:V("--surface"),borderWidth:2}]},
        options:{cutout:"58%",plugins:{legend:{position:"right",labels:{color:V("--ink2")}},tooltip:{callbacks:{label:c=>`${c.label}: ${nf(c.parsed,1)} ${sc.u}`}}}}});
      if(st.calOk){ const by={}; st.det.forEach(e=>{const y=e.vencimiento.slice(0,4); by[y]=(by[y]||0)+e.en_libros/M6;}); const ys=Object.keys(by).sort();
        mk("ch_fn_bmat",{type:"bar",data:{labels:ys,datasets:[{label:"Vence",data:ys.map(y=>by[y]/sc.d),backgroundColor:cat[7]}]},options:{plugins:{legend:{display:false},tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}}); } }
    const m=f.maturities; if(m&&m.tramos.length) mk("ch_fn_mat",{type:"bar",data:{labels:m.tramos.map(t=>t.tramo),datasets:[{label:"Vencimientos",data:m.tramos.map(t=>t.valor/M6/sc.d),backgroundColor:cat[7]}]},options:{plugins:{legend:{display:false},tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}}); }
  mk("ch_fn_bal",{type:"bar",data:{labels:f.bal.labels,datasets:[{label:"Caja",data:sc1(f.bal.cash,sc.d),backgroundColor:cat[0]},{label:"Deuda",data:sc1(f.bal.debt,sc.d),backgroundColor:cat[1]}]},options:{plugins:{legend:legend(2),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}});
};
C.moat=()=>{ const m=cur.moat; drawPeers();
  mk("ch_mt_radar",radarCfg(m.sources.map(x=>x.n),m.sources.map(x=>+x.s),V("--tcx")));
  mk("ch_mt_comp",hbarCfg(m.comps.map(x=>x.n),m.comps.map(x=>+x.threat),V("--tcx"),5,"/ 5"));
  { const f=cur.fin, r=f.ratios||{}, cat=CAT(), p=a=>(a||[]).map(v=>fin(v)?v*100:null);
    const ds=[{label:"ROIC",data:p(r.roic),borderColor:cat[0],backgroundColor:cat[0]},{label:"ROCE",data:p(r.roce),borderColor:cat[2],backgroundColor:cat[2]},{label:"ROE",data:p(r.roe),borderColor:cat[6],backgroundColor:cat[6]},
      {label:"WACC (tu modelo)",data:f.years.map(()=>cur.v.wacc),borderColor:V("--ink"),borderDash:[6,4],borderWidth:1.5,pointRadius:0,pointHoverRadius:0}].filter(d=>d.data.some(fin));
    if(ds.length>1) mk("ch_mt_roic",{type:"line",data:{labels:f.years,datasets:ds},options:{plugins:{legend:legend(ds.length),tooltip:tipU("%")},scales:{x:axisX,y:axisY({suf:"%",zero:false})}}}); }
  const ms=marginSets(); mk("ch_mt_marg",{type:"line",data:{labels:cur.fin.years,datasets:ms},options:{plugins:{legend:legend(ms.length),tooltip:tipU("%")},scales:{x:axisX,y:axisY({suf:"%",zero:false})}}});
};
function qChart(id){const q=cur.fin.q, cat=CAT(); const ds=q.series.map((s,i)=>({label:s.n,data:s.values.map(v=>fin(v)?v:null),borderColor:cat[i%8],backgroundColor:cat[i%8],tension:.25}));
  mk(id,{type:"line",data:{labels:q.labels,datasets:ds},options:{plugins:{legend:legend(ds.length),tooltip:tipU("%",0)},scales:{x:axisX,y:axisY({suf:"%"})}}});}
C.growth=()=>{
  { const E=cur._data&&cur._data.resultados_previstos, S=E?(E.sorpresas||[]).filter(x=>fin(x.bpa_real)&&fin(x.bpa_estimado)):[];
    if(S.length) mk("ch_gr_surp",{type:"bar",data:{labels:S.map(x=>`${x.trimestre}T${String(x.anio%100).padStart(2,"0")}`),datasets:[{label:"Sorpresa",data:S.map(x=>fin(x.sorpresa_pct)?x.sorpresa_pct:(x.bpa_real/x.bpa_estimado-1)*100),backgroundColor:S.map(x=>x.bpa_real>=x.bpa_estimado?V("--good"):V("--crit"))}]},
      options:{plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const x=S[c.dataIndex]; return `Real ${nf(x.bpa_real,2)} frente a ${nf(x.bpa_estimado,2)} previsto (${c.parsed.y>=0?"+":""}${nf(c.parsed.y,1)}%)`;}}}},scales:{x:axisX,y:axisY({suf:"%",zero:true})}}}); }
  qChart("ch_gr_q");
  const f=cur.fin, sc=finScale(), vz=valuation(cur), cat=CAT();
  if(vz.ok){ const py=vz.base.yrs.map(y=>String(y.year)+"p"); const labels=[...f.years,...py], n=f.years.length;
    const hist=[...sc1(f.rev,sc.d),...py.map(()=>null)];
    const proj=[...f.years.map((_,i)=>i===n-1?cur.v.rev0/sc.d:null),...vz.base.yrs.map(y=>y.rev/sc.d)];
    mk("ch_gr_proj",{type:"line",data:{labels,datasets:[{label:"Histórico",data:hist,borderColor:cat[0],backgroundColor:cat[0]},{label:"Proyección (caso base)",data:proj,borderColor:cat[1],backgroundColor:cat[1],borderDash:[6,4]}]},
      options:{plugins:{legend:legend(2),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}});}
  { const yoy=f.rev.map((v,i)=>i&&fin(v)&&fin(f.rev[i-1])?(v/f.rev[i-1]-1)*100:null);
    mk("ch_gr_yoy",{type:"bar",data:{labels:f.years,datasets:[{label:"Crecimiento",data:yoy,backgroundColor:yoy.map(v=>v!=null&&v<0?V("--c8"):V("--tcx"))}]},options:{plugins:{legend:{display:false},tooltip:tipU("%")},scales:{x:axisX,y:axisY({suf:"%",zero:true})}}});
    if(vz.ok){ const s=cur.v, cols=[cat[1],cat[0],cat[2]];
      const sets=s.scn.map((c,i)=>({label:c.n,data:[s.rev0/sc.d,...project(s,{dg:c.dg,dm:c.dm}).map(y=>y.rev/sc.d)],borderColor:cols[i]||cat[i%8],backgroundColor:cols[i]||cat[i%8],borderDash:c.n==="Base"?[]:[5,4]}));
      mk("ch_gr_scn",{type:"line",data:{labels:[String(s.year0),...[1,2,3,4,5].map(k=>String(s.year0+k)+"p")],datasets:sets},options:{plugins:{legend:legend(sets.length),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY({zero:false})}}}); } }

};
C.management=()=>{ const m=cur.mgmt;
  mk("ch_mg_sc",hbarCfg(m.scores.map(x=>x.n),m.scores.map(x=>+x.s),V("--tcx"),5,"/ 5"));
  const it=m.alloc.items; mk("ch_mg_alloc",hbarCfg(it.map(x=>x.n),it.map(x=>+x.v||0),V("--tcx"),undefined,"M"+ccy()));
  const vt=(m.vote&&m.vote.items||[]).filter(x=>fin(+x.v)&&+x.v>0), cat=CAT();
  mk("ch_mg_vote",{type:"doughnut",data:{labels:vt.map(x=>x.n),datasets:[{data:vt.map(x=>+x.v),backgroundColor:[V("--tcx"),V("--grid"),cat[0],cat[2]],borderColor:V("--surface"),borderWidth:2}]},
    options:{cutout:"62%",plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>`${c.label}: ${nf(c.parsed,1)}%`}}}}});
  const sh=cur.fin.shares; if(sh) mk("ch_mg_sh",{type:"line",data:{labels:sh.labels,datasets:[{label:"Acciones (M)",data:sh.values.map(v=>fin(v)?v:null),borderColor:V("--tcx"),backgroundColor:alpha(V("--tcx"),.15),fill:true,tension:.2}]},
    options:{plugins:{legend:{display:false},tooltip:tipU("M",1)},scales:{x:axisX,y:axisY({zero:false})}}});
};
C.risk=()=>{ const by={}; cur.risks.forEach(r=>{const k=r.cat||"Sin categoría"; by[k]=(by[k]||0)+(+r.p)*(+r.i);});
  const e=Object.entries(by).sort((a,b)=>b[1]-a[1]); mk("ch_rk_cat",hbarCfg(e.map(x=>x[0]),e.map(x=>x[1]),V("--c8"),undefined,"puntos"));
  const cnt=SEV.map(x=>cur.risks.filter(r=>sevOf((+r.p)*(+r.i))===x).length);
  mk("ch_rk_sev",{type:"bar",data:{labels:SEV.map(x=>x.n),datasets:[{label:"Riesgos",data:cnt,backgroundColor:SEV.map(x=>V(x.c))}]},options:{plugins:{legend:{display:false}},scales:{x:axisX,y:axisY({})}}});};
C.sources=()=>{ const S=cur.social; if(S&&S.pulse.some(x=>fin(x.s))){ const L=["Muy bajista","Bajista","Neutral","Alcista","Muy alcista"];
  mk("ch_src_pulse",{type:"bar",data:{labels:S.pulse.map(x=>x.p),datasets:[{label:"Sentimiento",data:S.pulse.map(x=>fin(x.s)?(x.s===0?0.08:x.s):null),backgroundColor:S.pulse.map(x=>x.s>0?V("--c1"):x.s<0?V("--c8"):V("--muted"))}]},
   options:{indexAxis:"y",plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>L[Math.round(c.parsed.x)+2]}}},scales:{x:{min:-2,max:2,grid:{color:V("--grid")},border:{display:false},ticks:{stepSize:1,callback:v=>L[v+2]}},y:{grid:{display:false},border:{display:false},ticks:{color:V("--ink2")}}}}}); }
  const cnt=DOCCATS.map(([c])=>cur.sources.docs.filter(d=>(DOCCATS.some(x=>x[0]===d.cat)?d.cat:"Otros")===c).length);
  const keep=DOCCATS.map((x,i)=>({n:x[0],c:V(x[1]),v:cnt[i]})).filter(x=>x.v>0);
  mk("ch_src_cnt",{type:"bar",data:{labels:keep.map(x=>x.n),datasets:[{label:"Documentos",data:keep.map(x=>x.v),backgroundColor:keep.map(x=>x.c)}]},options:{indexAxis:"y",plugins:{legend:{display:false}},scales:{x:{...axisY({}),ticks:{stepSize:1}},y:{grid:{display:false},border:{display:false},ticks:{color:V("--ink2")}}}}});};
C.valuation=()=>{
  const vz=valuation(cur); if(!vz.ok) return; const s=cur.v, cat=CAT(), sc=finScale();
  const out=vz.sc.out; mk("ch_vl_scn",{type:"bar",data:{labels:out.map(o=>`${o.n} (${o.p}%)`),datasets:[{type:"line",label:"Cotización",data:out.map(()=>s.price),borderColor:V("--ink"),borderDash:[5,4],pointRadius:0,borderWidth:2},{label:"Valor por acción",data:out.map(o=>o.ps),backgroundColor:out.map((_,i)=>[cat[1],cat[0],cat[2]][i]||cat[i%8])}]},
    options:{plugins:{legend:{display:true,position:"top",align:"start"},tooltip:tipU(ccy(),0)},scales:{x:axisX,y:axisY()}}});
  const b=vz.base, d=sc.d, steps=[["VP flujos 5 años",b.pv],["VP valor terminal",b.pvTV],["Caja",s.cash],["Deuda",-s.debt],...(invNet(s)>0?[["Participaciones",invNet(s)]]:[]),...(s.pref>0?[["Preferentes",-s.pref]]:[])];
  let acc=0; const fl=steps.map(([n,v])=>{const a=acc; acc+=v; return [a/d,acc/d];});
  mk("ch_vl_bridge",{type:"bar",data:{labels:[...steps.map(x=>x[0]),"Valor del capital"],datasets:[{label:"Importe",data:[...fl,[0,b.eq/d]],backgroundColor:[...steps.map(([n,v],i)=>i<2?cat[0]:v>=0?cat[2]:cat[7]),V("--accent")]}]},
    options:{plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const r=c.raw;return nf(r[1]-r[0],1)+" "+sc.u;}}}},scales:{x:axisX,y:axisY()}}});
  const Y=b.yrs; mk("ch_vl_fcf",{type:"bar",data:{labels:Y.map(y=>y.year+"e"),datasets:[{label:"FCF no apalancado",data:Y.map(y=>y.fcf/d),backgroundColor:cat[0]},{label:"Valor presente",data:Y.map(y=>y.pv/d),backgroundColor:cat[1]}]},
    options:{plugins:{legend:legend(2),tooltip:tipU(sc.u)},scales:{x:axisX,y:axisY()}}});
};
function fvChart(){
  const VS=cur.veredictos||[], Hs=cur._data&&cur._data.historico_precio&&cur._data.historico_precio.serie; if(!VS.length||!Hs||!$("ch_vd_fv")) return;
  const pts=VS.map(x=>({t:TS(x.fecha),v:vValue(x),b:+x.comprar_por_debajo})).filter(p=>fin(p.t)).sort((a,b)=>a.t-b.t);
  if(!pts.length) return;
  const cv=valuation(cur).w; let now=TS(Hs.at(-1)[0]); pts.forEach(p=>{ if(p.t>now) now=p.t; });
  if(fin(cv)&&(!pts.length||Math.abs(cv-pts.at(-1).v)>0.5)) pts.push({t:now,v:cv,b:+cur.verdict.buyBelow,draft:true});
  const t0=Math.min(pts[0].t-60*864e5, now-182*864e5), cb=+cur.verdict.buyBelow;
  const price=Hs.filter(q=>TS(q[0])>=t0).map(q=>({x:TS(q[0]),y:q[1]}));
  const step=k=>{ const o=[]; pts.forEach((p,i)=>{ if(fin(p[k])&&p[k]>0) o.push({x:p.t,y:p[k]}); }); const l=o.at(-1); if(l&&l.x<now) o.push({x:now,y:l.y}); return o; };
  const fv=step("v"), bb=step("b"), cat=CAT();
  /* precio objetivo medio de los analistas: el manual como punto de partida y luego cada cambio automático */
  const man=cur._manual||{}, an=[];
  { const H=(man.historial_objetivo||[]).filter(p=>p&&p[0]&&fin(+p[1])).slice().sort((a,b)=>a[0]<b[0]?-1:1), mi=parseEsDate(man.fecha);
    if(mi&&fin(+man.precio_objetivo_medio)&&!H.some(p=>p[0]===mi)) H.push([mi,+man.precio_objetivo_medio]);
    H.sort((a,b)=>a[0]<b[0]?-1:1).forEach(([d,v])=>an.push({x:Math.max(TS(d),t0),y:+v}));
    if(an.length&&an.at(-1).x<now) an.push({x:now,y:an.at(-1).y}); }
  const ys=[...price.map(p=>p.y),...fv.map(p=>p.y),...bb.map(p=>p.y),...an.map(p=>p.y),cv,cb].filter(v=>fin(v)&&v>0), lo=Math.min(...ys), hi=Math.max(...ys), pad=(hi-lo)*0.08;
  const ds=[{label:"Precio",data:price,borderColor:V("--ink"),backgroundColor:V("--ink"),borderWidth:1.6,pointRadius:0,pointHoverRadius:3,tension:0},
    {label:"Valor razonable (tu DCF)",data:fv,borderColor:V("--tcx"),backgroundColor:V("--tcx"),borderWidth:2.2,stepped:"before",pointRadius:fv.map((_,i)=>i<fv.length-1||!pts.at(-1).draft?3:5),pointHoverRadius:5},
    ...(fin(cv)?[{label:"Tu valor de hoy",data:[{x:t0,y:cv},{x:now,y:cv}],borderColor:alpha(V("--tcx"),.45),borderDash:[3,3],borderWidth:1.2,pointRadius:0,pointHoverRadius:0}]:[]),
    ...(fin(cb)&&cb>0?[{label:"Tu precio de compra de hoy",data:[{x:t0,y:cb},{x:now,y:cb}],borderColor:alpha(V("--good"),.5),backgroundColor:alpha(V("--good"),.08),borderDash:[3,3],borderWidth:1.2,pointRadius:0,pointHoverRadius:0,fill:"start"}]:[]),
    ...(an.length?[{label:"Precio objetivo de los analistas",data:an,borderColor:V("--c4"),backgroundColor:V("--c4"),borderWidth:2,stepped:"before",pointRadius:0,pointHoverRadius:4}]:[]),
    ...(bb.length?[{label:"Comprar por debajo de",data:bb,borderColor:alpha(V("--good"),.85),backgroundColor:alpha(V("--good"),.85),borderDash:[5,4],borderWidth:1.5,stepped:"before",pointRadius:0}]:[])];
  mk("ch_vd_fv",{type:"line",data:{datasets:ds},options:{parsing:true,interaction:{mode:"nearest",axis:"x",intersect:false},plugins:{legend:legend(ds.length),
      tooltip:{callbacks:{title:it=>it.length?fecha(new Date(it[0].parsed.x).toISOString().slice(0,10)):"",label:c=>`${c.dataset.label}: ${money(c.parsed.y)}`},filter:it=>!/de hoy$/.test(it.dataset.label)||it.dataIndex===0}},
    scales:{x:{type:"linear",min:t0,max:now,grid:{display:false},border:{color:V("--line")},ticks:{maxTicksLimit:8,callback:v=>mesCorto(new Date(v).toISOString().slice(0,10))}},y:{...axisY({zero:false}),min:Math.max(0,lo-pad),max:hi+pad}}}});
}
C.verdict=()=>{
  const s=scorecard(cur), t=fin(s.total)?s.total:0;
  const col=t>=70?V("--good"):t>=50?V("--warn"):V("--crit");
  mk("ch_vd_gauge",{type:"doughnut",data:{labels:["Puntuación","Resto"],datasets:[{data:[t,100-t],backgroundColor:[col,V("--grid")],borderWidth:0}]},
    options:{rotation:-90,circumference:180,cutout:"74%",plugins:{legend:{display:false},tooltip:{enabled:false}}}});
  fvChart();
  mk("ch_vd_radar",radarCfg(s.dims.map(d=>d.n),s.dims.map(d=>fin(d.s)?+d.s.toFixed(2):null),V("--tcx")));
  drawLevels();
};

/* ================= EVENTOS ================= */
document.addEventListener("input",e=>{ if(e.target.dataset&&(e.target.dataset.pe||e.target.dataset.pl)) propEdit(e.target); });
document.addEventListener("input",e=>{const t=e.target; const p=t.dataset&&t.dataset.p; if(!p) return;
  let v=t.value; const k=t.dataset.k; if(k==="num") v=v===""||isNaN(parseFloat(v))?null:parseFloat(v); else if(k==="list") v=v.split("\n").map(x=>x.trim()).filter(Boolean);
  setPath(cur,p,v); if(/^v\.(shares|cash|debt)$/.test(p)) delete cur._auto[p.slice(2)]; save();
  if(t.type==="range"&&t.nextElementSibling) t.nextElementSibling.textContent=nf(v,1);
  if(p.startsWith("v.")&&p!=="v.comentario") scheduleVal();
  if(p.startsWith("meta.")) renderHeader();
});
document.addEventListener("change",e=>{const t=e.target; const p=t.dataset&&t.dataset.p; if(!p||p.startsWith("v.")||p==="notes") return;
  if(t.tagName==="SELECT") {renderHeader(); renderTab(); return;}
  if(t.type==="number"||t.type==="range"||t.type==="text") {rebuildCharts(); renderHeader(); if(TAB==="verdict") drawLevels();}
});
document.addEventListener("click",e=>{
  if(e.target.closest&&e.target.closest(".pe-ul")){ e.preventDefault(); return; }
  if(e.target.closest("[data-mapa=toggle]")){ mapaToggle(); return; }
  if(e.target.closest("[data-mapa=actualizar]")){ mapaActualizar(); return; }
  const cr=e.target.closest("[data-calr]"); if(cr){ const a=cr.dataset.calr; if(a==="prev") CALR.sem--; else if(a==="next") CALR.sem++; else if(a==="hoy") CALR.sem=0;
    else if(a.startsWith("dia:")){ const k=a.slice(4); CALR.abiertos[k]=!CALR.abiertos[k]; } calrPintar(); return; }
  const crf=e.target.closest("[data-calrf]"); if(crf){ CALR.filtro=crf.dataset.calrf; lsSet("valorador.calr.filtro",CALR.filtro); calrPintar(); return; }
  if(e.target.closest("[data-agcal=toggle]")){ agCalToggle(); return; }
  const mf=e.target.closest("[data-mapafuente]"); if(mf){ MAPA.fuente=mf.dataset.mapafuente; lsSet("valorador.mapa.fuente",MAPA.fuente);
    document.querySelectorAll("[data-mapafuente]").forEach(b=>b.setAttribute("aria-pressed",b===mf)); mapaCargar(); return; }
  if(e.target.closest("[data-mkpopx]")){ mkPopClose(true); return; }
  const mki=e.target.closest("[data-mki]"); if(mki){ if(MKH.info===mki.dataset.mki) mkPopClose(); else mkPopOpen(mki,mki.dataset.mki); return; }
  const fgv=e.target.closest("[data-fgv]"); if(fgv){ FGV.vista=fgv.dataset.fgv; lsSet("valorador.fgvista",FGV.vista); const h=$("ihHero"); if(h) h.innerHTML=ihHero(); const nb=document.querySelector(`[data-fgv="${FGV.vista}"]`); if(nb) nb.focus(); return; }
  const ihb=e.target.closest("[data-ih]"); if(ihb){ ihClick(ihb.dataset.ih); return; }
  const mkb=e.target.closest("[data-mk]"); if(mkb){ const a=mkb.dataset.mk;
    if(a==="editar") ihManualModal(); else if(a==="cerrar") closeModal(); else if(a==="guardar") mkGuardar(); return; }
  const mi=e.target.closest("[data-metric]"); if(mi){e.preventDefault(); metricModal(mi.dataset.metric); return;}
  const cl=e.target.closest("[data-cli]"); if(cl){e.preventDefault(); clientModal(+cl.dataset.cli); return;}
  if(e.target.closest("[data-close]")||e.target.id==="overlay"){closeModal(); return;}
  const tb=e.target.closest(".tab"); if(tb){goTab(tb.dataset.tab);return;}
  const nfl=e.target.closest("[data-newsfilt]"); if(nfl){ NEWSFILT=nfl.dataset.newsfilt; NEWSPAGE=0; lsSet("valorador.newsfilt",NEWSFILT); const c=$("newsCard"); if(c) c.outerHTML=newsHtml(); return; }
  const nt=e.target.closest("[data-newstab]"); if(nt){ NEWSTAB=nt.dataset.newstab; NEWSPAGE=0; lsSet("valorador.newstab",NEWSTAB); const c=$("newsCard"); if(c) c.outerHTML=newsHtml(); return; }
  const np=e.target.closest("[data-npage]"); if(np&&!np.disabled){ NEWSPAGE=+np.dataset.npage; const c=$("newsCard"); if(c){ c.outerHTML=newsHtml(); const n=$("newsCard"); if(n&&n.getBoundingClientRect().top<0) n.scrollIntoView({block:"start"}); } return; }
  const pr=e.target.closest("[data-prange]"); if(pr){PRANGE=pr.dataset.prange; lsSet("valorador.prange",PRANGE); renderValOut(); return;}
  const mc=e.target.closest("[data-mchart]"); if(mc){MCHART=mc.dataset.mchart; lsSet("valorador.mchart",MCHART); renderValOut(); return;}
  const sn=e.target.closest("[data-sens]"); if(sn){SENSMODE=sn.dataset.sens; lsSet("valorador.sens",SENSMODE); renderValOut(); return;}
  const px=e.target.closest("[data-peerx]"); if(px){PEERX=px.dataset.peerx; lsSet("valorador.peerx",PEERX); if(TAB==="valuation") renderValOut(); else renderTab(); return;}
  const hm=e.target.closest("[data-home]"); if(hm){ const v=hm.dataset.home; if(v==="salir"){ exitWatch(); renderTab(); syncUrl(); return; }
    closeMenus();
    WVIEW=v; WATCH=true; CEDIT=null; renderWatch(); syncUrl(); window.scrollTo(0,0); return; }
  const ts=e.target.closest("[data-themeset]"); if(ts){ lsSet("valorador.tema",ts.dataset.themeset); applyTheme(ts.dataset.themeset); renderWatch(); return; }
  const ft=e.target.closest("[data-favt]"); if(ft){ const c=store.companies[ft.dataset.favt]; if(c){ c.meta.fav=!c.meta.fav; saveFavs(); renderHeader(); renderWatch(); } return; }
  if(e.target.closest("[data-gosetup]")){ const g=$("ajGh"); if(g){ g.scrollIntoView({behavior:"smooth",block:"start"}); setTimeout(()=>{const i=$("ghTok"); if(i) i.focus();},300); } return; }
  { const b=e.target.closest("[data-coarch]"); if(b){ archivarCo(b.dataset.coarch); return; } }
  { const b=e.target.closest("[data-coreact]"); if(b){ reactivarCo(b.dataset.coreact); return; } }
  if(e.target.closest("[data-revreset]")){ try{ const ks=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i)||""; if(k.startsWith("valorador.avisorev.")) ks.push(k); } ks.forEach(k=>localStorage.removeItem(k)); }catch(_){} renderHeader(); renderWatch(); return; }
  const ce=e.target.closest("[data-cedit]"); if(ce){ CEDIT=+ce.dataset.cedit; renderWatch(); setTimeout(()=>{ const f=$("carEdit"); if(f) f.scrollIntoView({behavior:"smooth",block:"center"}); },50); return; }
  const cd=e.target.closest("[data-cdel]"); if(cd){ const C=carLoad(), p=C.posiciones[+cd.dataset.cdel]; if(p&&confirmLite(`¿Eliminar la posición en ${p.t}?`)){ C.posiciones.splice(+cd.dataset.cdel,1); carSave(C); CEDIT=null; renderWatch(); } return; }
  if(e.target.closest("[data-cancel]")){ CEDIT=null; renderWatch(); return; }
  if(e.target.closest("[data-cexp]")){ const blob=new Blob([JSON.stringify(Object.assign({esquema:1,exportada:new Date().toISOString()},carLoad()),null,1)],{type:"application/json"}); const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="cartera-valorador.json"; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); return; }
  if(e.target.closest("[data-cclear]")){ if(confirmLite("¿Vaciar toda la cartera de este navegador?")){ carSave({posiciones:[],efectivo:0}); CEDIT=null; renderWatch(); } return; }
  const wo=e.target.closest("[data-wopen]"); if(wo){ exitWatch(); TAB="overview"; renderTabs(); selectCo(wo.dataset.wopen); window.scrollTo(0,0); return; }
  const wsh=e.target.closest("[data-wsort]"); if(wsh){ const k=wsh.dataset.wsort; if(WSORT===k) WASC=!WASC; else { WSORT=k; WASC=["name","eDays","toBuy","age"].includes(k); } lsSet("valorador.wsort",WSORT); lsSet("valorador.wasc",WASC?"1":"0"); renderWatch(); return; }
  if(e.target.closest("#btnResults")){ location.href="resultados.html?t="+encodeURIComponent(cur._t); return; }
  if(e.target.closest("#btnReport")){ if(WATCH) exitWatch(); REPORT=true; renderReport(); return; }
  if(e.target.closest("#btnPrint")){ window.print(); return; }
  if(e.target.closest("#btnReportExit")){ exitReport(); return; }
  if(e.target.closest("#btnAddCo")){ closePicker(); addCoModal(); return; }
  const mb=e.target.closest(".moreb"); if(mb){ const sp=mb.previousElementSibling; const open=sp.hidden; sp.hidden=!open; mb.textContent=open?"menos":"más"; mb.setAttribute("aria-expanded",open); return; }
  const rv=e.target.closest("[data-rview]"), rc=e.target.closest("[data-rcat]");
  if(rv||rc){ if(rv) lsSet("valorador.ratios.vista",rv.dataset.rview); if(rc) lsSet("valorador.ratios.cat",rc.dataset.rcat);
    const card=$("ratioCard"); if(card){ card.querySelectorAll("canvas").forEach(c=>{ const o=window.Chart&&Chart.getChart(c); if(o){ o.destroy(); charts=charts.filter(x=>x!==o); } }); card.outerHTML=ratioCardHtml(); shortenSubs($("ratioCard").parentNode); drawRatioCharts(); } return; }
  const iv=e.target.closest("[data-inv]"); if(iv){ lsSet("valorador.inv."+cur._t,iv.dataset.inv); document.querySelectorAll("#invCard [data-inv]").forEach(b=>b.setAttribute("aria-selected",b===iv)); const v=INV_VIEWS.find(x=>x.id===iv.dataset.inv); document.getElementById("invSub").textContent=invSub(v.id); document.getElementById("invFoot").innerHTML=invFoot(v.id); { const old=window.Chart&&Chart.getChart($("ch_fn_conv")); if(old){ old.destroy(); charts=charts.filter(x=>x!==old); } } mk("ch_fn_conv",invChart()); return; }
  const wk=e.target.closest("[data-wok]"); if(wk){ const ids=new Set(wk.dataset.wok.split("|")); approveWarnings(allWarnings(cur).filter(w=>ids.has(wId(w)))); return; }
  if(e.target.closest("[data-wall]")){ approveWarnings(WPEND); return; }
  const wu=e.target.closest("[data-wundo]"); if(wu){ const ids=new Set(wu.dataset.wundo.split("|")); unapproveWarnings(allWarnings(cur).filter(w=>ids.has(wId(w)))); return; }
  const sgm=e.target.closest("[data-segmode]"); if(sgm){SEGMODE=sgm.dataset.segmode; lsSet("valorador.segmode",SEGMODE); renderTab(); return;}
  const sk=e.target.closest("[data-skp]"); if(sk){SKP=sk.dataset.skp; lsSet("valorador.skp",SKP); renderTab(); return;}
  const fm=e.target.closest("[data-fmode]"); if(fm){FINMODE=fm.dataset.fmode; lsSet("valorador.finmode",FINMODE); renderTab(); return;}
  if(e.target.closest("#btnDl")){downloadAnalysis(cur);return;}
  if(e.target.closest("#btnGhSave")){ ghSave(); return; }
  if(e.target.closest("[data-ajdl]")){ const c=store.companies[($("ajCo")||{}).value]; if(c) downloadAnalysis(c); return; }
  if(e.target.closest("[data-ajcopy]")){ const c=store.companies[($("ajCo")||{}).value]; if(!c) return; const t=JSON.stringify(exportAnalysis(c),null,1);
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>toast("JSON copiado"),()=>toast("No se pudo copiar")); else toast("Este navegador no permite copiar"); return; }
  if(e.target.closest("#btnProp")){ propModal(); return; }
  if(e.target.closest("#btnAutoOk")||e.target.closest("#btnAutoVer")){ const R=autoRecent(cur,7); if(R.length) lsSet("valorador.autovisto."+cur._t,autoKey(R)); autoMarkSeen(cur).catch(()=>{});
    if(e.target.closest("#btnAutoVer")){ lsSet("valorador.autolist","1"); goTab("sources"); setTimeout(()=>{const a=$("autoCard"); if(a) a.scrollIntoView({behavior:"smooth"});},60); } else renderStale(); return; }
  const au=e.target.closest("[data-autoundo]"); if(au){ autoUndo(+au.dataset.autoundo); return; }
  if(e.target.closest("#btnPropApply")){ propApply(); return; }
  if(e.target.closest("#btnPropAll")){ const cbs=[...$("modal").querySelectorAll("[data-pi]")]; const all=cbs.every(x=>x.checked); cbs.forEach(x=>x.checked=!all); return; }
  if(e.target.closest("#btnPropDrop")){ propDrop(); return; }
  if(e.target.closest("#btnGhSetup")){ WVIEW="ajustes"; WATCH=true; renderWatch(); syncUrl(); setTimeout(()=>{ const g=$("ajGh"); if(g) g.scrollIntoView({behavior:"smooth",block:"start"}); const i=$("ghTok"); if(i) i.focus({preventScroll:true}); },80); return; }
  if(e.target.closest("#btnGhSaveTok")){ const v=($("ghTok").value||"").trim(); if(!/^(github_pat_|ghp_)/.test(v)){ $("ghMsg").textContent="El token debe empezar por github_pat_"; return; } lsSet("valorador.ghtoken",v); renderGhBox(); ghTest().then(()=>renderDraft()); return; }
  if(e.target.closest("#btnGhTest")){ ghTest(); return; }
  if(e.target.closest("#btnGhForget")){ lsSet("valorador.ghtoken",null); renderGhBox(); renderDraft(); toast("Token olvidado en este navegador"); return; }
  const dc=e.target.closest("#btnDiscard"); if(dc){ if(dc.dataset.armed!=="1"){dc.dataset.armed="1"; dc.textContent="¿Seguro? Pulsa otra vez"; setTimeout(()=>{if(dc.isConnected){dc.dataset.armed=""; dc.textContent="Descartar";}},3000); return;} discardDraft(); return;}
  if(e.target.closest("#btnVReg")){ vRegister(); return; }
  const vc=e.target.closest("[data-vchg]"); if(vc){ vChangesModal(+vc.dataset.vchg); return; }
  const vd=e.target.closest("[data-vdel]"); if(vd){ if(vd.dataset.armed!=="1"){ vd.dataset.armed="1"; vd.classList.add("armed"); vd.textContent="¿Borrar?"; setTimeout(()=>{ if(vd.isConnected){ vd.dataset.armed=""; vd.classList.remove("armed"); vd.textContent="×"; } },3000); return; }
    cur.veredictos.splice(+vd.dataset.vdel,1); save(); renderTab(); renderHeader(); toast(ghToken()?"Veredicto borrado. Pulsa «Guardar en GitHub» para conservarlo.":"Veredicto borrado del borrador."); return; }
  const uw=e.target.closest("[data-usewacc]"); if(uw){ cur.v.wacc=+uw.dataset.usewacc; save(); renderTab(); renderHeader(); return; }
  const us=e.target.closest("[data-usesec]"); if(us){const k=us.dataset.usesec; delete cur.v[k]; applyData(cur); save(); renderTab(); renderHeader(); return;}
  const co=e.target.closest("[data-co]"); if(co){ if(WATCH) exitWatch(); store.current=co.dataset.co; cur=store.companies[store.current]; lsSet("valorador.actual",store.current); renderHeader(); renderTab(); return;}
  const go=e.target.closest("[data-go]"); if(go){e.preventDefault();goTab(go.dataset.go);window.scrollTo({top:0});return;}
  const ad=e.target.closest("[data-add]"); if(ad){const a=get(ad.dataset.add)||[]; a.push(clone(TPL[ad.dataset.tpl])); setPath(cur,ad.dataset.add,a); save(); renderTab(); return;}
  const dl=e.target.closest("[data-del]"); if(dl){const a=get(dl.dataset.del); a.splice(+dl.dataset.i,1); save(); renderTab(); renderHeader(); return;}
  const m=e.target.closest(".seg button[data-m]"); if(m){cur.v.method=m.dataset.m; save(); const y=window.scrollY; renderTab(); renderHeader(); requestAnimationFrame(()=>window.scrollTo(0,y)); return;}
  const act=e.target.closest("[data-act]"); if(act){const f=cur.fin, a=act.dataset.act;
    if(a==="ser+"||a==="ser-"){const o=get(act.dataset.base); if(a==="ser+"){o.labels.push("nuevo"); o.values.push(null);} else if(o.labels.length>2){o.labels.shift(); o.values.shift();} save(); renderTab(); return;}
    if(a==="yearAdd"){const ly=f.years.at(-1)||"2025"; f.years.push(String((parseInt(ly)||2025)+1)); ["rev","profit","ni","fcf","capex"].forEach(k=>f[k].push(null));}
    if(a==="yearDel"&&f.years.length>2){f.years.shift(); ["rev","profit","ni","fcf","capex"].forEach(k=>f[k].shift());}
    if(a==="balAdd"){f.bal.labels.push("nueva"); f.bal.cash.push(null); f.bal.debt.push(null);}
    if(a==="balDel"&&f.bal.labels.length>1){f.bal.labels.shift(); f.bal.cash.shift(); f.bal.debt.shift();}
    if(a==="qAdd"){f.q.labels.push("nuevo"); f.q.series.forEach(s=>s.values.push(null));}
    if(a==="qDel"&&f.q.labels.length>2){f.q.labels.shift(); f.q.series.forEach(s=>s.values.shift());}
    if(a==="sAdd"){f.q.series.push({n:"Nueva serie",values:f.q.labels.map(()=>null)});}
    save(); renderTab(); }
});
$("btnEdit").addEventListener("click",()=>{EDIT=!EDIT; $("btnEdit").classList.toggle("on",EDIT); $("btnEdit").setAttribute("aria-pressed",EDIT); $("btnEdit").textContent=EDIT?"✓ Terminar edición":"✎ Editar"; $("btnTools").classList.toggle("on",EDIT); $("btnTools").querySelector(".ml").textContent=EDIT?"Editando":"Herramientas"; renderTab();});
const THEMES=[["auto","automático"],["light","claro"],["dark","oscuro"]];
function applyTheme(t){ if(t==="light"||t==="dark") document.documentElement.setAttribute("data-theme",t); else document.documentElement.removeAttribute("data-theme"); }
applyTheme(lsGet("valorador.tema")||"auto");
["toolsMenu","moreMenu"].forEach(id=>document.body.appendChild($(id)));
function confirmLite(msg){ try{ return window.confirm(msg); }catch(e){ return true; } }
document.addEventListener("submit",ev=>{ if(ev.target.id!=="carForm") return; ev.preventDefault(); const f=new FormData(ev.target), C=carLoad();
  const p={t:String(f.get("t")),acciones:+String(f.get("n")).replace(",","."),precio:+String(f.get("pm")).replace(",","."),fecha:String(f.get("f")||"")};
  if(!p.t||!(p.acciones>0)||!(p.precio>0)) return; if(CEDIT!=null) C.posiciones[CEDIT]=p; else C.posiciones.push(p); carSave(C); CEDIT=null; renderWatch(); });
document.addEventListener("change",ev=>{ if(ev.target.id!=="carImp"||!ev.target.files[0]) return; const rd=new FileReader(); rd.onload=()=>{ try{ const j=JSON.parse(rd.result); if(!Array.isArray(j.posiciones)) throw 0;
  carSave({posiciones:j.posiciones.filter(p=>p&&p.t&&+p.acciones>0&&+p.precio>0),efectivo:+j.efectivo||0}); renderWatch(); }catch(e){ alert("El archivo no es una cartera exportada desde el valorador."); } }; rd.readAsText(ev.target.files[0]); });
/* Menús de la barra: Herramientas y Más (con el seguimiento). Solo uno abierto a la vez. */
const MENUS=[["btnTools","toolsMenu"],["btnMore","moreMenu"]];
function closeMenus(focusBtn){ MENUS.forEach(([b,m])=>{ const el=$(m); if(el&&!el.hidden){ el.hidden=true; $(b).setAttribute("aria-expanded","false"); if(focusBtn) $(b).focus(); } }); }
function fillSeg(){ let h=""; try{ h=segItemsHtml(); }catch(e){ h=`<button type="button" role="menuitem" data-home="lista">📋 Lista de seguimiento</button><button type="button" role="menuitem" data-home="favoritas">★ Favoritas</button><button type="button" role="menuitem" data-home="cartera">💼 Cartera</button>`; }
  $("moreMenu").querySelector(".segitems").innerHTML=h; }
MENUS.forEach(([b,id])=>$(b).addEventListener("click",ev=>{ ev.stopPropagation(); const m=$(id), open=m.hidden; closeMenus(); if(!open) return;
  if(id!=="toolsMenu") fillSeg(); m.hidden=false; const r=$(b).getBoundingClientRect(); const w=m.offsetWidth||230; m.style.top=(r.bottom+6)+"px"; m.style.left=Math.max(8,Math.min(r.right-w,window.innerWidth-w-8))+"px"; $(b).setAttribute("aria-expanded","true"); }));
document.addEventListener("click",ev=>{ if(!ev.target.closest(".menuwrap,.menu")||ev.target.closest(".menu button")) closeMenus(); });
document.addEventListener("keydown",ev=>{ if(ev.key==="Escape"&&$("mkpop")){ mkPopClose(true); return; } if(ev.key==="Escape") closeMenus(true); });
document.addEventListener("pointerdown",e=>{ if($("mkpop")&&!e.target.closest("#mkpop")&&!e.target.closest("[data-mki]")) mkPopClose(); },true);
addEventListener("resize",()=>mkPopClose()); addEventListener("scroll",e=>{ if(innerWidth>560&&$("mkpop")&&!(e.target&&e.target.closest&&e.target.closest("#mkpop"))) mkPopClose(); },true);
try{ matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>{ if(MAPA.abierto&&$("mkmapBox")) mapaCargar(); }); }catch(e){}
document.addEventListener("toggle",e=>{ const d=e.target; if(d&&d.id==="peerCards") lsSet("valorador.peercards",d.open?"1":"0"); if(d&&d.id==="warnDet") lsSet("valorador.avisosabiertos",d.open?"1":"0"); if(d&&d.id==="keyAs") lsSet("valorador.supclave",d.open?"1":"0"); if(d&&d.id==="detBal") lsSet("valorador.balance",d.open?"1":"0"); if(d&&d.id==="srcKeys") lsSet("valorador.srckeys",d.open?"1":"0"); if(d&&d.id==="srcWarn") lsSet("valorador.srcwarn",d.open?"1":"0"); if(d&&d.id==="autoList") lsSet("valorador.autolist",d.open?"1":"0"); if(d&&d.id==="socialBox") lsSet("valorador.social",d.open?"1":"0"); if(d&&d.id==="glossary"){ lsSet("valorador.glosario",d.open?"1":"0"); const n=d.querySelector(".glsum .note"); if(n) n.textContent=n.textContent.replace(/pulsa para (plegar|desplegar)/,d.open?"pulsa para plegar":"pulsa para desplegar"); } },true);
window.addEventListener("hashchange",()=>{ if(store.current&&location.hash!=="#"+curHash()){ applyHash(); syncUrl(true); } });
try{const mq=matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener("change",()=>rebuildCharts());}catch(e){}
new MutationObserver(()=>{rebuildCharts(); if(TAB==="valuation") drawFootball();}).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});

/* ---------- Cifras oficiales (Overview) y documentos oficiales (Fuentes) ---------- */
/* variaciones para las cifras oficiales: interanual y frente al trimestre anterior */
/* «Datos clave»: la primera cifra como titular, el primer % entre paréntesis como etiqueta y el resto como detalle */
function kfTile(f){
  const v=String(f.v||"").trim(); let head=v, rest="", pillTxt="";
  /* corta en el primer «(», «; », «, » o «: » (no en la coma decimal de «2,34») */
  let cut=-1; ["(","; ",", ",": "].forEach(sp=>{ const i=v.indexOf(sp); if(i>0&&(cut<0||i<cut)) cut=i; });
  if(cut>0&&/\d/.test(v.slice(0,cut))){
    head=v.slice(0,cut).trim(); let tail=v.slice(cut);
    if(tail.startsWith("(")){ const close=tail.indexOf(")"); let inner=close>0?tail.slice(1,close):tail.slice(1); tail=close>0?tail.slice(close+1):"";
      const pm=/^\s*(~?[+\-−]\d[\d.,]*\s*%)\s*[;,]?\s*(.*)$/.exec(inner);
      if(pm){ pillTxt=pm[1].replace(/\s+/g,""); inner=pm[2]; }
      rest=[inner.trim(),tail.replace(/^\s*[,;:]\s*/,"").trim()].filter(Boolean).join(" · "); }
    else rest=tail.replace(/^\s*[,;:]\s*/,"").trim();
  }
  const neg=/^[−-]/.test(head), up=pillTxt&&!/^~?[−-]/.test(pillTxt);
  return `<div class="kf"><span class="eyebrow">${esc(f.k||"")}</span><b class="${neg?"neg":""}">${esc(head)}</b>
    ${pillTxt?`<span class="pill ${up?"up":"down"}">${up?"▲":"▼"} ${esc(pillTxt)}</span>`:""}${rest?`<span class="kfd">${esc(rest)}</span>`:""}</div>`;
}
function officialChanges(){
  const d=cur._data||{}, R=d.resultados||{}, B=d.balance||{};
  const Q=k=>((R[k]&&R[k].trimestral)||[]).slice().sort((a,b)=>a.periodo_fin.localeCompare(b.periodo_fin));
  const days=(a,b)=>(Date.parse(a)-Date.parse(b))/864e5;
  const ttmEnd=(arr,end)=>{ const i=arr.findIndex(x=>x.periodo_fin===end); if(i<3) return NaN; const w=arr.slice(i-3,i+1); const sp=days(w[3].periodo_fin,w[0].periodo_fin); return sp>240&&sp<300?w.reduce((a,x)=>a+x.valor,0):NaN; };
  const yearAgo=(arr,end)=>{ const t=arr.filter(x=>Math.abs(days(end,x.periodo_fin)-364)<25); return t.length?t.at(-1):null; };
  const rev=Q("ingresos"), last=rev.at(-1); if(!last) return {};
  const end=last.periodo_fin, ya=yearAgo(rev,end), endYA=ya&&ya.periodo_fin, prevQ=rev.at(-2);
  const ttmPair=k=>{ const a=Q(k); return [ttmEnd(a,end),endYA?ttmEnd(a,endYA):NaN]; };
  const [revT,revTY]=ttmPair("ingresos"), [niT,niTY]=ttmPair("beneficio_neto"), [ocT,ocTY]=ttmPair("caja_operativa"), [cxT,cxTY]=ttmPair("capex");
  const H=k=>((B[k]&&B[k].historico)||[]).slice().sort((a,b)=>a.periodo_fin.localeCompare(b.periodo_fin));
  const bal=k=>{ const h=H(k); const l=h.at(-1); if(!l) return {}; const y=yearAgo(h,l.periodo_fin), q=h.length>1?h.at(-2):null; return {now:l.valor,ya:y&&y.valor,pq:q&&q.valor}; };
  const sh=Q("acciones_diluidas_media"), shL=sh.at(-1), shY=shL&&yearAgo(sh,shL.periodo_fin);
  const P=d.precio||{}, Hs=d.historico_precio&&d.historico_precio.serie; let p1y=null;
  if(Hs&&Hs.length){ const t=Date.parse(Hs.at(-1)[0])-365*864e5; for(const x of Hs){ if(Date.parse(x[0])<=t) p1y=x[1]; else break; } }
  return {revQ:{yoy:ya?last.valor/ya.valor-1:NaN,qoq:prevQ?last.valor/prevQ.valor-1:NaN,ya:ya&&ya.periodo,pq:prevQ&&prevQ.periodo},
    revT:{now:revT,ya:revTY}, niT:{now:niT,ya:niTY,marg:fin(niT)&&fin(revT)?niT/revT:NaN,margYA:fin(niTY)&&fin(revTY)?niTY/revTY:NaN},
    fcf:{now:ocT-cxT,ya:ocTY-cxTY}, cash:bal("caja"), debt:bal("deuda"),
    shares:{yoy:shL&&shY?shL.valor/shY.valor-1:NaN}, price:{day:fin(P.valor)&&fin(P.cierre_anterior)?P.valor/P.cierre_anterior-1:NaN,y1:p1y&&fin(P.valor)?P.valor/p1y-1:NaN}};
}
function chgLine(parts){ const ok=parts.filter(Boolean); return ok.length?`<span class="chg">${ok.join('<span class="sep">·</span>')}</span>`:""; }
function chg(r,lab,good=1){ if(!fin(r)) return ""; const v=r*100, cls=Math.abs(v)<0.05?"":(v*good>0?"up":"dn");
  return `<span class="${cls}">${v>=0?"▲ +":"▼ −"}${nf(Math.abs(v),1)}%</span> ${lab}`; }
function chgAbs(now,ya,lab){ if(!fin(now)||!fin(ya)) return ""; if(ya>0&&now>0) return chg(now/ya-1,lab); return `<span class="${now>=ya?"up":"dn"}">${big(ya)} ${lab}</span>`; }
function officialCard(){
  if(!cur._data) return "";
  const s=cur.sec, P=cur._data.precio, rq=s.revQ.p, X=officialChanges();
  const t=(lab,m,p,extra="",ch="")=>`<div class="kpi"><span class="eyebrow">${lab}</span><b>${fin(m)?big(m):"–"}</b>${ch}${extra}${srcTag(p)}</div>`;
  const fcf=fin(s.ocfTTM.m)&&fin(s.capexTTM.m)?s.ocfTTM.m-s.capexTTM.m:NaN;
  return `<section class="card"><h2>Cifras oficiales</h2><p class="sub">Del último informe en la SEC y de Finnhub. Pasa el ratón por la fuente para ver la etiqueta XBRL y el periodo; haz clic para abrir el documento. UDM = últimos doce meses.</p>
   <div class="official">
    ${t("Ingresos "+esc(rq?qtxt(rq.periodo):""),s.revQ.m,rq,"",chgLine([X.revQ&&chg(X.revQ.yoy,"vs "+(X.revQ.ya?qtxt(X.revQ.ya):"hace un año")),X.revQ&&chg(X.revQ.qoq,"vs "+(X.revQ.pq?qtxt(X.revQ.pq):"trim. anterior"))]))}
    ${t("Ingresos UDM",s.revTTM.m,s.revTTM.p,"",chgLine([X.revT&&chgAbs(X.revT.now,X.revT.ya,"interanual")]))}
    ${t("Beneficio neto UDM",s.niTTM.m,s.niTTM.p,"",chgLine([X.niT&&chgAbs(X.niT.now,X.niT.ya,"interanual"),X.niT&&fin(X.niT.marg)?`margen ${pct(X.niT.marg*100,1)}${fin(X.niT.margYA)?` (antes ${pct(X.niT.margYA*100,1)})`:""}`:""]))}
    ${t("FCF UDM",fcf,s.ocfTTM.p,fin(fcf)?`<span class="note">caja operativa ${big(s.ocfTTM.m)} − capex ${big(s.capexTTM.m)}</span>`:"",chgLine([X.fcf&&fin(X.fcf.ya)?(X.fcf.ya>0&&X.fcf.now>0?chg(X.fcf.now/X.fcf.ya-1,"interanual"):`<span class="${X.fcf.now>=X.fcf.ya?"up":"dn"}">hace un año ${big(X.fcf.ya/M6)}</span>`):""]))}
    ${t("Caja e inversiones a corto",s.cash.m,s.cash.p,"",chgLine([X.cash&&X.cash.ya?chg(X.cash.now/X.cash.ya-1,"interanual"):"",X.cash&&X.cash.pq?chg(X.cash.now/X.cash.pq-1,"trimestral"):""]))}
    ${t("Deuda financiera",s.debt.m,s.debt.p,"",chgLine([X.debt&&X.debt.ya?chg(X.debt.now/X.debt.ya-1,"interanual",-1):"",X.debt&&X.debt.pq?chg(X.debt.now/X.debt.pq-1,"trimestral",-1):""]))}
    <div class="kpi"><span class="eyebrow">Acciones</span><b>${fin(s.shares.m)?nf(s.shares.m,1)+" M":"–"}</b>${chgLine([X.shares&&chg(X.shares.yoy,X.shares&&X.shares.yoy>0?"interanual (dilución)":"interanual (recompras)",-1)])}${srcTag(s.shares.p)}</div>
    <div class="kpi"><span class="eyebrow">Cotización</span><b>${money(cur.v.price)}</b>${chgLine([X.price&&chg(X.price.day,"en la sesión"),X.price&&chg(X.price.y1,"en un año")])}${srcTag(P)}</div>
   </div></section>`;
}
function officialHtml(){
  const d=cur._data; if(!d) return `<section class="card"><h2>Documentos oficiales</h2><p class="empty">Sin datos automáticos todavía.</p></section>`;
  const ui=d.ultimo_informe, k8=d.ultimo_8k_resultados, ca=d.consenso_automatico, m=cur._manual||{};
  const doc=(r,t)=>r?`<div class="doc" style="--k:var(--c2)"><i></i><a class="ext" href="${esc(r.url_documento||r.url_indice)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a><span class="dt">${esc(fecha(r.fecha_presentacion))}</span><span class="m">${esc(r.formulario)}${r.fecha_periodo?" · periodo a "+esc(fecha(r.fecha_periodo)):""} · <a href="${esc(r.url_indice)}" target="_blank" rel="noopener noreferrer">índice del filing</a></span></div>`:"";
  const ex=k8&&k8.url_ex99_1?`<div class="doc" style="--k:var(--c1)"><i></i><a class="ext" href="${esc(k8.url_ex99_1)}" target="_blank" rel="noopener noreferrer">Nota de resultados (Exhibit 99.1)</a><span class="dt">${esc(fecha(k8.fecha_presentacion))}</span><span class="m">8-K · Item 2.02</span></div>`:"";
  const rec=ca?[["Compra fuerte",ca.compra_fuerte,"--c3"],["Compra",ca.compra,"--c6"],["Mantener",ca.mantener,"--c4"],["Venta",ca.venta,"--c2"],["Venta fuerte",ca.venta_fuerte,"--c8"]]:[];
  const tot=rec.reduce((a,r)=>a+(r[1]||0),0), S=cur.sec;
  const groupsK=[["Cuenta de resultados",[["Ingresos (último trimestre)",S.revQ.p],["Ingresos UDM",S.revTTM.p],["Beneficio neto UDM",S.niTTM.p]]],
    ["Flujo de caja",[["Caja operativa UDM",S.ocfTTM.p],["Capex UDM",S.capexTTM.p]]],
    ["Balance y acciones",[["Caja e inversiones a corto",S.cash.p],["Deuda financiera",S.debt.p],["Acciones",S.shares.p]]]];
  const nK=groupsK.reduce((a,g)=>a+g[1].length,0);
  const kRow=([n,p])=>`<tr><td>${n}</td><td>${p&&fin(p.valor)?nf(p.valor/M6,n==="Acciones"?1:0):"–"}</td><td style="text-align:left">${p?esc(p.periodo_inicio?fecha(p.periodo_inicio)+" → "+fecha(p.periodo_fin):p.periodo_fin?"a "+fecha(p.periodo_fin):""):""}</td><td style="text-align:left;white-space:normal;font-size:11.5px;min-width:200px">${esc((p&&p.etiqueta)||"")}${p&&p.derivado?`<div class="note">${esc(p.derivado)}</div>`:""}</td><td style="text-align:left">${srcTag(p)}</td></tr>`;
  const ws=allWarnings(cur);
  return `<div>
   <section class="card" style="--tc:var(--c2)"><h2>Últimos documentos oficiales</h2><p class="sub">De EDGAR (submissions de la SEC), revisados cada noche. El consenso de analistas está en la pestaña Valoración.</p>
     ${ui||k8?`<div class="doclist">${doc(ui,"Último informe periódico ("+(ui?ui.formulario:"")+")")}${doc(k8,"8-K de resultados")}${ex}</div>`:`<p class="empty">Sin documentos.</p>`}</section>
  </div>
  <section class="card"><h2>Cifras clave y calidad del dato</h2><p class="sub">De dónde sale cada cifra y qué ha detectado el robot al leerla. Despliega cada grupo para ver el detalle.</p>
   <details class="box" id="srcKeys"${lsGet("valorador.srckeys")==="1"?" open":""}><summary><span>Cifras clave y su origen <span class="note" style="font-weight:400">· ${nK} cifras: resultados, caja y balance · cada una enlaza a su filing</span></span></summary>
   <div style="padding:0 14px 12px"><div class="scroll"><table><thead><tr><th>Concepto</th><th>Valor (M)</th><th style="text-align:left">Periodo</th><th style="text-align:left">Etiqueta XBRL</th><th style="text-align:left">Fuente</th></tr></thead><tbody>
   ${groupsK.map(([g,list])=>`<tr class="grp"><td colspan="5">${esc(g)}</td></tr>${list.map(kRow).join("")}`).join("")}
   </tbody></table></div></div></details>
   ${(()=>{ const av=ws.filter(w=>w.nivel!=="info"), nt=ws.filter(w=>w.nivel==="info"&&!w.historico), hi=ws.filter(w=>w.historico), nap=ws.filter(w=>wSeen(w)).length;
     const sum=[av.length?`${av.length} aviso${av.length>1?"s":""}`:"sin avisos",nt.length?`${nt.length} nota${nt.length>1?"s":""} técnica${nt.length>1?"s":""}`:"",hi.length?`${hi.length} histórico${hi.length>1?"s":""}`:"",av.length?(av.every(wSeen)?"avisos aprobados":`${av.filter(wSeen).length} de ${av.length} avisos aprobados`):""].filter(Boolean).join(" · ");
     return `<details class="box" id="srcWarn"${lsGet("valorador.srcwarn")==="1"?" open":""}><summary><span>Avisos de calidad de datos <span class="note" style="font-weight:400">· ${sum}</span></span></summary>
     <div style="padding:0 14px 12px">${!ws.length?`<p class="empty">Sin avisos.</p>`:
       `${av.length?`<div class="eyebrow" style="margin:4px 0 2px">Avisos · revisa si afectan a tu análisis</div>${warnList(av,"fuentes")}`:""}
        ${nt.length?`<details class="wsec" style="margin-top:10px"><summary>Notas técnicas (${nt.length}) · cómo se han leído los datos, no requieren acción</summary>${warnList(nt,"fuentes")}</details>`:""}
        ${hi.length?`<details class="wsec" style="margin-top:6px"><summary>Históricos (${hi.length}) · saltos de hace más de dos años, no requieren acción</summary>${warnList(hi,"fuentes")}</details>`:""}`}</div></details>`; })()}
  </section>`+autoCard();
}
function cellTitle(k,i){const map={rev:"rev",profit:"profit",ni:"ni",capex:"capex",ocf:"ocf",fcf:"ocf",gross:"gross",ebitda:"profit",sbc:"sbc",int:"int"}; const p=cur.fin.pts[map[k]]&&cur.fin.pts[map[k]][i];
  return p?[p.etiqueta,`Presentado ${fecha(p.fecha_presentacion)} (${p.formulario||""})`,p.derivado||"",k==="fcf"?"FCF = caja operativa − capex":k==="ebitda"?"EBITDA = beneficio operativo + amortizaciones":k==="gross"&&!(cur.fin.pts.gross[i])?"Bruto = ingresos − coste de ventas":""].filter(Boolean).join("\n"):"";}
function dataStamp(){const d=cur._data, P=d&&d.precio; return [d&&d.referencia_fecha_datos?`Cifras financieras: SEC EDGAR hasta ${fecha(d.referencia_fecha_datos)}`:"Sin cifras de la SEC",P?`cotización: Finnhub, ${fecha(P.fecha)}`:"",`análisis propio: ${cur.meta.asOf||"sin fecha"}`].filter(Boolean).join("; ")+".";}

/* ================= PRECIO EN VIVO (Cloudflare Worker con la clave de Finnhub) =================
   Solo cambia la cotización que se muestra y los cálculos que dependen de ella (potencial, capitalización,
   múltiplos). Nunca se escribe en /data: el dato guardado sigue siendo el cierre de cada noche. */
const LIVE={url:"",estado:"off",mercado:null,q:{},at:0,err:null,timer:null};
function nyNow(){ const p={}; new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).forEach(x=>{p[x.type]=x.value;});
  return {dow:p.weekday,min:(+p.hour)*60+(+p.minute)}; }
function enHorario(){ const n=nyNow(); return n.dow!=="Sat"&&n.dow!=="Sun"&&n.min>=570&&n.min<960; }
function dayPct(c){ const L=c._live; if(L&&fin(L.var_pct)) return L.var_pct;
  const P=(c._data&&c._data.precio)||{}; return fin(P.valor)&&fin(P.cierre_anterior)&&P.cierre_anterior>0?(P.valor/P.cierre_anterior-1)*100:NaN; }
function liveTag(c){ const L=c._live; if(!L) return "";
  const h=new Date(L.hora), mins=(Date.now()-h)/60000, hh=h.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});
  const tip=`Finnhub vía tu Worker de Cloudflare. Última operación: ${h.toLocaleString("es-ES")}. Se actualiza cada minuto durante la sesión. El cierre de cada noche sigue guardado en /data.`;
  if(LIVE.estado==="vivo") return `<span class="src live${mins>15?" lag":""}" title="${esc(tip)}">${mins>15?"retrasado · "+hh:mins<1.5?"en vivo · ahora":"en vivo · "+hh}</span>`;
  if(LIVE.estado==="error") return `<span class="src warn" title="${esc("No se pudo actualizar: "+(LIVE.err||"")+". Se reintentará en 2 minutos.")}">sin conexión · ${hh}</span>`;
  return `<span class="src" title="${esc(tip)}">Finnhub · cierre ${esc(h.toLocaleDateString("es-ES",{day:"numeric",month:"short"}))}</span>`;
}
function liveRerender(changedCur){
  const a=document.activeElement, typing=a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&$("main").contains(a);
  if(WATCH){ if(!typing&&WVIEW!=="ajustes"&&!(WVIEW==="inicio"&&MKH.editar)) renderWatch(); return; }
  renderHeader();
  if(!changedCur||typing||EDIT||REPORT) return;
  if(TAB==="valuation") renderValOut(); else if(TAB==="overview"||TAB==="verdict") renderTab();
}
async function livePoll(){
  clearTimeout(LIVE.timer); LIVE.timer=null;
  if(!LIVE.url||document.hidden) return;                     // se reanuda al volver a la pestaña
  const abiertoReloj=enHorario();
  if(!abiertoReloj&&LIVE.at){                                   // fuera de sesión: solo vigilar cuándo abre
    if(LIVE.estado==="vivo"){ LIVE.estado="cerrado"; liveRerender(false); }
    LIVE.timer=setTimeout(livePoll,5*60e3); return; }
  const before=cur&&cur.v.price;
  try{
    const r=await fetch(LIVE.url+(LIVE.url.includes("?")?"&":"?")+"s="+encodeURIComponent([...new Set([...Object.keys(store.companies),...mkLiveTickers()])].join(",")),{cache:"no-store"});
    const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||("HTTP "+r.status));
    const abierto=j.mercado?j.mercado.abierto:abiertoReloj;
    LIVE.mercado=j.mercado; LIVE.q=j.cotizaciones||{}; LIVE.at=Date.now(); LIVE.err=null; LIVE.estado=abierto?"vivo":"cerrado";
    Object.entries(store.companies).forEach(([t,c])=>{ const q=(j.cotizaciones||{})[t], P=c._data&&c._data.precio;
      // fuera de sesión solo se usa si es más reciente que el cierre guardado esta noche
      const util=q&&fin(q.precio)&&(abierto||!P||!P.fecha||q.hora.slice(0,10)>P.fecha);
      c._live=util?q:null; const base=P&&fin(P.valor)?P.valor:NaN; c.v.price=util?q.precio:base; });
  }catch(e){ LIVE.err=e.message; LIVE.estado="error"; console.warn("Precio en vivo:",e.message); }
  liveRerender(!!cur&&cur.v.price!==before);
  LIVE.timer=setTimeout(livePoll,LIVE.estado==="vivo"?60e3:LIVE.estado==="error"?120e3:5*60e3);
}
async function liveStart(){
  try{ const a=await getJSON("ajustes.json"); LIVE.url=String(a.precio_vivo_url||"").trim().replace(/\/$/,""); }catch(e){ return; }
  if(!/^https:\/\//.test(LIVE.url)){ LIVE.url=""; return; }
  document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&!LIVE.timer) livePoll(); });
  livePoll();
}

/* ================= ARRANQUE ================= */
async function boot(){
  $("main").innerHTML='<p class="note" style="padding:24px 0">Cargando datos…</p>';
  try{
    const [cos,tpl,idx]=await Promise.all([getJSON("companies.json"),getJSON("analysis/_plantilla.json").catch(()=>({})),getJSON("data/_indice.json").catch(()=>null)]);
    INDICE=idx;
    TEMPLATE=tpl||{};
    getJSON("i18n/riesgos_es.json").then(j=>{ RIESGOS_ES=(j&&j.t)||{}; if(TAB==="risk"&&!WATCH&&!REPORT) renderTab(); }).catch(()=>{});
    COS_ALL=cos.companies.slice(); ARCHIVADAS=cos.companies.filter(co=>co.archivada);
    const rows=await Promise.all(cos.companies.filter(co=>!co.archivada).map(async co=>{ const t=co.ticker.toUpperCase();
      const [an,d,man,prop]=await Promise.all([getJSON(`analysis/${t}.json`).catch(()=>null),getJSON(`data/${t}.json`).catch(()=>null),getJSON(`manual/${t}.json`).catch(()=>null),getJSON(`propuestas/${t}.json`).catch(()=>null)]);
      const c=buildCompany(co,an,d,man); c._prop=propPending(co,an,d,man,prop); return [t,c]; }));
    rows.forEach(([t,c])=>{store.companies[t]=c;});
  }catch(e){
    console.error(e);
    $("main").innerHTML=`<section class="card"><h2>No se han podido cargar los datos</h2><p>${location.protocol==="file:"?"Has abierto el archivo directamente desde el disco y el navegador no deja leer los JSON así. Ábrelo desde GitHub Pages, o en local con <code>python -m http.server</code> en la carpeta del repositorio.":esc(e.message)}</p></section>`;
    return;
  }
  const keys=Object.keys(store.companies); if(!keys.length) return;
  const saved=lsGet("valorador.actual");
  store.current=store.companies[saved]?saved:(keys.find(k=>store.companies[k].meta.fav)||keys[0]);
  cur=store.companies[store.current];
  renderHeader(); renderTabs(); applyHash(); syncUrl(true);
  { const nt=Object.keys(draftNotes); if(nt.length){ const gone=nt.filter(t=>draftNotes[t]!=="partial");
    toast(gone.length?`Borrador${gone.length>1?"es":""} de ${gone.join(", ")} retirado${gone.length>1?"s":""}: ya está publicado lo más reciente.`:`Borrador de ${nt.join(", ")} actualizado con la versión publicada.`); } }
  if(ghToken()) (async()=>{ for(const [t,c] of Object.entries(store.companies)){ const R=autoRecent(c,7);
    if(R.length&&R.some(x=>!x.visto)&&lsGet("valorador.autovisto."+t)===autoKey(R)){ try{ await autoMarkSeen(c); }catch(e){} } } })();
  mkLoad().finally(liveStart); calrLoad();
}
boot();
document.addEventListener("toggle",e=>{ if(e.target.matches&&e.target.matches("[data-mkdet]")) MKH.abierto=e.target.open; },true);
