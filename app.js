const D={orgs:{},atas:[],empenhos:[],emails:[],cobrancas:[]};
{const t=new Date();D.hoje=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`}
const HOJE=new Date(D.hoje+'T12:00:00');
const brl=v=>v==null?'—':v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const nf=v=>v==null?'—':v.toLocaleString('pt-BR');
const dtf=s=>s?s.split('-').reverse().join('/'):'—';
const dias=s=>s?Math.round((new Date(s+'T12:00:00')-HOJE)/864e5):null;
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const org=k=>D.orgs[k]?.nome||k;
const $=id=>document.getElementById(id);
function toast(t){const e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',2800)}

/* ---------- cálculos ---------- */
let ITEM={},ATA={};
function indexar(){ITEM={};ATA={};D.atas.forEach(a=>{ATA[a.id]=a;a.itens.forEach(it=>{it.ata=a.id;ITEM[it.id]=it})})}
function uso(){const u={};D.empenhos.forEach(e=>e.linhas.forEach(l=>{if(l.item){u[l.item]=u[l.item]||{q:0,v:0,emp:[]};u[l.item].q+=l.q;u[l.item].v+=l.q*(ITEM[l.item]?ITEM[l.item].pu:l.pu);u[l.item].emp.push(e.num)}}));return u}
function itemCalc(it,U){
 const u=U[it.id]||{q:0,v:0};
 if(it.saldoFixo!=null){return {regV:it.saldoFixo+u.v,empV:u.v,saldoV:it.saldoFixo,saldoQ:null,pct:(u.v)/(it.saldoFixo+u.v)}}
 const sq=it.reg-u.q;return {regV:it.reg*it.pu,empV:u.q*it.pu,saldoQ:sq,saldoV:sq*it.pu,empQ:u.q,pct:u.q/it.reg}
}
function ataCalc(a,U){let r=0,e=0,s=0,low=0,neg=0;a.itens.forEach(it=>{const c=itemCalc(it,U);r+=c.regV;e+=c.empV;s+=c.saldoV;if(c.saldoQ!=null&&c.saldoQ<0)neg++;else if(c.pct>=.8&&c.saldoV>0)low++});return {regV:r,empV:e,saldoV:s,pct:r?e/r:0,low,neg,dv:dias(a.vig)}}
function fora(a){return /vencid|cancel|esgot/i.test(a.situacao||'')||(a.vig&&dias(a.vig)<0)}
function empValor(e){return e.linhas.reduce((s,l)=>s+l.q*l.pu,0)}
function empAta(e){const s=new Set(e.linhas.filter(l=>l.item).map(l=>ITEM[l.item].ata));return [...s]}
function nucleo(x){return (String(x).match(/\d{3,}/)||[''])[0]}
function cobDe(e){const k=nucleo(e.num);return k?D.cobrancas.filter(c=>(c.empenhos.match(/\d{3,}/g)||[]).includes(k)):[]}
const ABERTA=c=>!['Pago','Cancelada'].includes(c.status);

/* ---------- alertas ---------- */
function alertas(){
 const U=uso(),A=[];
 D.atas.forEach(a=>{const c=ataCalc(a,U);
  if(!fora(a)&&c.dv!=null&&c.dv>=0&&c.dv<=120&&c.saldoV>0)A.push({n:c.dv<=60?'bad':'warn',t:`${org(a.org)}: ${a.num} vence em ${c.dv} dias com ${brl(c.saldoV)} de saldo`,m:'Vencimento da ata · ofereça o saldo ao órgão',go:()=>openAta(a.id)});
  if(a.vig==null)A.push({n:'info',t:`${org(a.org)}: ${a.pe} sem vigência cadastrada`,m:'Cadastro incompleto · confira na ata',go:()=>openAta(a.id)});
  a.itens.forEach(it=>{const ic=itemCalc(it,U);
   if(ic.saldoQ!=null&&ic.saldoQ<0)A.push({n:'bad',t:`${org(a.org)}: item ${it.n} estourou o saldo em ${nf(-ic.saldoQ)} ${it.unid}`,m:'Saldo estourado',go:()=>openAta(a.id)});
   else if(ic.saldoQ!=null&&ic.pct>=.8&&ic.saldoQ>0)A.push({n:'warn',t:`${org(a.org)}: item ${it.n} (${it.desc}) com só ${Math.round((1-ic.pct)*100)}% de saldo`,m:'Saldo baixo',go:()=>openAta(a.id)});
  });
 });
 D.empenhos.forEach(e=>{
  if(e.ocorrencia)A.push({n:'bad',t:`${org(e.org)} · ${e.num}: ${e.ocorrencia}`,m:'Ocorrência em aberto',go:()=>openEmp(e)});
  if(e.entrega!=='Entregue'&&e.prazo&&dias(e.prazo)<0)A.push({n:'bad',t:`${org(e.org)} · ${e.num}: prazo de entrega venceu em ${dtf(e.prazo)}`,m:'Prazo de entrega',go:()=>openEmp(e)});
 });
 const pend=D.empenhos.filter(e=>e.entrega==='Pendente'&&e.data&&dias(e.data)<-30&&!e.prazo);
 if(pend.length)A.push({n:'warn',t:`${pend.length} empenhos com mais de 30 dias ainda aparecem como não entregues`,m:'Entrega · confirme com a logística',go:()=>{state.empFiltro='Pendente';go('emp')}});
 const conf=D.empenhos.filter(e=>e.entrega==='A confirmar');
 if(conf.length)A.push({n:'info',t:`${conf.length} empenhos sem situação de entrega informada`,m:'Cadastro · marque Entregue ou Pendente na tela de Empenhos',go:()=>{state.empFiltro='A confirmar';go('emp')}});
 const cob=D.cobrancas.filter(c=>c.status==='Aguardando resposta'||c.status==='A cobrar');
 if(cob.length)A.push({n:'warn',t:`${cob.length} cobranças sem resposta ou ainda não feitas (${brl(cob.reduce((s,c)=>s+(c.valor||0),0))})`,m:'Pagamento atrasado',go:()=>go('cob')});
 A.push(...agAlertas());
 const ord={bad:0,warn:1,info:2};return A.sort((a,b)=>ord[a.n]-ord[b.n]);
}

/* ---------- navegação ---------- */
const PAGES=[['painel','Painel','◧'],['agenda','Agenda de licitações','◷'],['atas','Atas e saldo','▤'],['emp','Empenhos','▦'],['cob','Cobranças e e-mails','✉'],['org','Órgãos','⌂'],['prop','Propostas e pedidos','✎'],['rel','Relatórios','▥'],['imp','Importar arquivos','⇪'],['equipe','Equipe e acessos','☺']];
const ROLES={lic:['painel','agenda','atas','emp','cob','org','prop','rel','imp','equipe'],com:['painel','agenda','atas','cob','org','prop','rel'],log:['painel','emp','prop','rel','imp'],fin:['painel','emp','cob','org','prop','rel'],cot:['agenda']};
const state={page:'painel',role:'lic',empFiltro:'todos'};
function nav(){const al=alertas().filter(a=>a.n==='bad').length;
 $('nav').innerHTML=PAGES.filter(p=>ROLES[state.role].includes(p[0])).map(p=>`<button class="${state.page===p[0]?'on':''}" onclick="go('${p[0]}')"><span>${p[2]}</span><span class="t">${p[1]}</span>${p[0]==='painel'&&al?`<span class="badge">${al}</span>`:''}</button>`).join('')+
 `<div class="note">Conectado como <b>${esc(USER.nome||'')}</b><br>${esc(USER.email||'')}<br><br><button class="btn sec" style="width:100%" onclick="sair()">Sair</button>${USER.papel==='lic'?'<br><br>Em <b>Ver como</b>, no topo, você vê o sistema com os olhos de cada papel.':''}</div>`}
function go(p){state.page=p;nav();closeD&&closeD();({painel,agenda,atas,emp,cob,orgs,prop,rel,imp,equipe}[p==='org'?'orgs':p])();window.scrollTo(0,0)}
$('role').onchange=e=>{if(USER.papel!=='lic')return;state.role=e.target.value;if(!ROLES[state.role].includes(state.page))state.page=ROLES[state.role][0];go(state.page)};

/* ---------- Painel ---------- */
function painel(){
 const U=uso();let saldo=0,ativas=0,conf=0;D.atas.forEach(a=>{const c=ataCalc(a,U);if(a.situacao==='Vigente'){saldo+=c.saldoV;if(c.saldoV>0)ativas++}else if(!fora(a))conf+=c.saldoV});
 const naoEnt=D.empenhos.filter(e=>e.entrega==='Pendente'||e.entrega==='Parcial');
 const cob=D.cobrancas.filter(c=>ABERTA(c)&&c.valor);
 const A=alertas();
 const porOrg={};D.atas.filter(a=>!fora(a)).forEach(a=>{porOrg[a.org]=(porOrg[a.org]||0)+ataCalc(a,U).saldoV});
 const ord=Object.entries(porOrg).filter(x=>x[1]>0.005).sort((a,b)=>b[1]-a[1]);const mx=ord.length?ord[0][1]:1;
 const show=A.slice(0,9);
 $('main').innerHTML=`<h1>Olá, ${esc(USER.nome)}</h1><p class="sub">Resumo de ${dtf(D.hoje)} · atas, empenhos e cobranças da MEDESTETIC</p>
 <div class="kpis">
  <div class="kpi"><div class="l">Saldo em atas vigentes</div><div class="v">${brl(saldo)}</div><div class="s">${ativas} atas com saldo · + ${brl(conf)} com vigência a confirmar</div></div>
  <div class="kpi"><div class="l">Empenhos não entregues</div><div class="v">${naoEnt.length}</div><div class="s">${brl(naoEnt.reduce((s,e)=>s+empValor(e),0))} · ${D.empenhos.filter(e=>e.entrega==='A confirmar').length} a confirmar</div></div>
  <div class="kpi"><div class="l">Cobranças em aberto</div><div class="v">${brl(cob.reduce((s,c)=>s+(c.valor||0),0))}</div><div class="s">${cob.length} cobranças sem pagamento</div></div>
  <div class="kpi"><div class="l">Avisos de saldo enviados</div><div class="v">${D.emails.filter(m=>m.tipo.startsWith('Aviso')).length}</div><div class="s">aguardando pedido dos órgãos</div></div>
 </div>
 <div id="prox"></div>
 <div class="grid2">
  <div class="card"><h2>O que precisa de atenção <span class="c">${A.length} avisos</span></h2>
   ${show.map((a,i)=>`<div class="alert a-${a.n}" data-i="${i}"><div class="ic">${a.n==='bad'?'!':a.n==='warn'?'▲':'i'}</div><div><b>${esc(a.t)}</b><div class="m">${esc(a.m)}</div></div></div>`).join('')}
   ${A.length>show.length?`<div class="small">e mais ${A.length-show.length} avisos menores</div>`:''}
  </div>
  <div class="card"><h2>Saldo por órgão <span class="c">atas vigentes e a confirmar</span></h2>
   ${ord.map(([k,v])=>`<div class="hbar"><div class="t" title="${esc(org(k))}">${esc(org(k))}</div><div class="bar"><i style="width:${Math.max(1,v/mx*100)}%"></i></div><div class="num">${brl(v)}</div></div>`).join('')}
  </div>
 </div>`;
 document.querySelectorAll('.alert').forEach(el=>el.onclick=()=>show[+el.dataset.i].go());
 drawProx();
}

/* ---------- Atas ---------- */
function atas(){
 const U=uso();
 const L=[...D.atas].sort((a,b)=>(a.vig||'9999').localeCompare(b.vig||'9999'));
 $('main').innerHTML=`<h1>Atas e saldo</h1><p class="sub">Saldo calculado item por item: quantidade registrada menos o que já foi empenhado. Clique numa ata para ver os itens.</p>
 <div class="card" style="padding:6px 10px"><table><thead><tr><th>Órgão</th><th>Ata / Pregão</th><th>Vigência</th><th class="num">Registrado</th><th class="num">Empenhado</th><th class="num">Saldo</th><th>Consumo</th><th>Situação</th></tr></thead><tbody>
 ${L.map(a=>{const c=ataCalc(a,U);const dv=c.dv;
  let st=/cancel/i.test(a.situacao||'')?'<span class="pill p-bad">Cancelada</span>':/esgot/i.test(a.situacao||'')?'<span class="pill p-mut">Esgotada</span>':fora(a)?'<span class="pill p-mut">Vencida</span>':c.neg?'<span class="pill p-bad">Saldo estourado</span>':dv!=null&&dv<=120?'<span class="pill p-warn">Vence em '+dv+' dias</span>':a.vig==null?'<span class="pill p-mut">Sem vigência</span>':c.low?'<span class="pill p-warn">Item com saldo baixo</span>':c.empV===0?'<span class="pill p-info">Sem pedidos ainda</span>':'<span class="pill p-ok">Em andamento</span>';
  return `<tr class="click" onclick="openAta('${a.id}')"><td><b>${esc(org(a.org))}</b>${a.participantes?`<div class="small">+ ${a.participantes.length-1} órgão participante</div>`:''}</td><td>${esc(a.num)}<div class="small">${esc(a.pe)}${docsDe('ata',a.id).length?' · '+docsDe('ata',a.id).length+' anexo(s)':''}</div></td><td>${dtf(a.vig)}${a.vigAprox?' <span class="small">(aprox.)</span>':''}<div class="small">${dv!=null?dv+' dias':''}</div></td><td class="num">${brl(c.regV)}</td><td class="num">${brl(c.empV)}</td><td class="num"><b>${brl(c.saldoV)}</b></td><td><div class="bar ${c.pct>=.8?'w':''}"><i style="width:${Math.min(100,c.pct*100)}%"></i></div><div class="small">${Math.round(c.pct*100)}% usado</div></td><td>${st}</td></tr>`}).join('')}
 </tbody></table></div>`;
}
function openAta(id){
 const a=ATA[id],U=uso(),c=ataCalc(a,U);
 const emps=D.empenhos.filter(e=>empAta(e).includes(id));
 const mails=D.emails.filter(m=>m.org===a.org||(a.participantes||[]).includes(m.org));
 $('drawer').innerHTML=`<button class="x" onclick="closeD()">Fechar ✕</button>
 <h1>${esc(org(a.org))}</h1><div class="meta"><div><span>Ata:</span> ${esc(a.num)}</div><div><span>Pregão:</span> ${esc(a.pe)}</div><div><span>Vigência:</span> ${dtf(a.vig)}${a.vigAprox?' (aprox.)':''}</div><div><span>Saldo:</span> <b>${brl(c.saldoV)}</b> de ${brl(c.regV)}</div></div>
 ${a.participantes?`<div class="res" style="background:var(--infob)">Órgãos na ata: ${a.participantes.map(org).join(', ')}. Na versão final cada órgão participante terá a própria quantidade registrada.</div>`:''}
 ${a.obs?`<div class="res" style="background:var(--warnb)">${esc(a.obs)}</div>`:''}
 <div class="meta" style="margin-top:-6px"><div><span>Objeto:</span> ${esc(a.obj||'—')}</div><div><span>Situação:</span> ${esc(a.situacao||'—')}</div><div><span>Documento na pasta:</span> ${esc(a.documento||'—')}</div>${a.aviso?`<div><span>Aviso de saldo:</span> ${dtf(a.aviso)} · ${esc(a.resposta||'')}</div>`:''}</div>
 <div class="card"><h2>Itens da ata <span class="c">${a.itens.length}</span><span style="flex:1"></span>${ROLES[state.role].includes('emp')||state.role==='com'?`<button class="btn" onclick="novoEmp('${id}')">+ Lançar empenho</button>`:''}</h2>
 <table><thead><tr><th>Item</th><th>Descrição</th><th class="num">Preço</th><th class="num">Registrado</th><th class="num">Empenhado</th><th class="num">Saldo</th><th class="num">Saldo R$</th><th>Uso</th></tr></thead><tbody>
 ${a.itens.map(it=>{const k=itemCalc(it,U);return `<tr><td>${esc(it.n)}</td><td>${esc(it.desc)}</td><td class="num">${it.pu!=null?brl(it.pu):'—'}</td><td class="num">${it.reg!=null?nf(it.reg)+' '+it.unid:'—'}</td><td class="num">${it.reg!=null?nf(k.empQ):brl(k.empV)}</td><td class="num ${k.saldoQ<0?'est':''}">${k.saldoQ!=null?nf(k.saldoQ):'—'}</td><td class="num"><b>${brl(k.saldoV)}</b></td><td><div class="bar ${k.saldoQ<0?'b':k.pct>=.8?'w':''}"><i style="width:${Math.min(100,k.pct*100)}%"></i></div></td></tr>`}).join('')}
 </tbody></table>
 ${a.itens.some(it=>it.saldoFixo!=null)?`<p class="small">Linhas com "—" ainda não têm os itens cadastrados um a um; o sistema usa o saldo informado no e-mail de 11/12.</p>`:''}</div>
 ${cardDocs('ata',a.id)}
 <div class="card"><h2>Empenhos desta ata <span class="c">${emps.length}</span></h2>
 ${emps.length?`<table><thead><tr><th>Empenho</th><th>Órgão</th><th>Data</th><th>Itens</th><th class="num">Valor</th><th>Entrega</th></tr></thead><tbody>${emps.map(e=>`<tr><td><b>${esc(e.num)}</b></td><td>${esc(org(e.org))}</td><td>${dtf(e.data)}</td><td>${e.linhas.filter(l=>l.item&&ITEM[l.item].ata===id).map(l=>`${nf(l.q)} × ${esc(l.desc)}${l.estimado?' <span class="est" title="quantidade deduzida pelo valor">*</span>':''}`).join('<br>')}</td><td class="num">${brl(empValor(e))}</td><td>${pillEnt(e.entrega)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nenhum empenho lançado ainda.</div>'}
 ${emps.some(e=>e.linhas.some(l=>l.estimado))?'<p class="small"><span class="est">*</span> quantidade deduzida pelo valor total, confirmar no documento.</p>':''}</div>
 <div class="card"><h2>E-mails e contatos</h2>
 ${mails.length?mails.map(m=>`<div style="margin-bottom:8px"><span class="pill ${m.tipo.startsWith('Cob')?'p-warn':'p-info'}">${esc(m.tipo)}</span> ${dtf(m.data)} ${m.hora} → ${esc(m.para)}<div class="small">${esc(m.assunto)} · ${esc(m.status)}</div></div>`).join(''):'<div class="empty">Nenhum e-mail registrado.</div>'}
 </div>`;
 openD();ligarDocs('ata',a.id,()=>{const t=$('drawer').scrollTop;openAta(id);$('drawer').scrollTop=t});
}
function pillEnt(s){return `<span class="pill ${s==='Entregue'?'p-ok':s==='Parcial'?'p-warn':s==='Pendente'?'p-bad':'p-mut'}">${s}</span>`}
function openD(){$('drawer').classList.add('on');$('dbg').classList.add('on');$('drawer').scrollTop=0}
function closeD(){$('drawer').classList.remove('on');$('dbg').classList.remove('on')}
$('dbg').onclick=closeD;

/* ---------- Lançar empenho ---------- */
function novoEmp(ataId){
 const a=ATA[ataId];const its=a.itens.filter(it=>it.reg!=null);
 if(!its.length){toast('Cadastre os itens desta ata antes de lançar empenho');return}
 $('mbox').innerHTML=`<h2 style="margin:0 0 4px;font-size:17px">Lançar empenho</h2><div class="small">${esc(org(a.org))} · ${esc(a.num)} · ${esc(a.pe)}</div>
 <div class="form">
  <label>Nº do empenho<input id="fNum" placeholder="ex.: 2026NE004120"></label>
  <label>Data do empenho<input id="fData" type="date" value="${D.hoje}"></label>
  <label class="full">Item da ata<select id="fItem">${its.map(it=>`<option value="${it.id}">Item ${esc(it.n)} – ${esc(it.desc)}</option>`).join('')}</select></label>
  <label>Quantidade<input id="fQ" type="number" min="1" value="100"></label>
  <label>Prazo de entrega (dias)<input id="fPz" type="number" value="10"></label>
 </div><div id="fRes" class="res"></div>
 <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn sec" onclick="$('modal').classList.remove('on')">Cancelar</button><button class="btn" id="fOk">Lançar</button></div>`;
 $('modal').classList.add('on');
 const upd=()=>{const it=ITEM[$('fItem').value],k=itemCalc(it,uso()),q=+$('fQ').value||0,r=k.saldoQ-q;
  const ok=q>0&&r>=0&&$('fNum').value.trim();
  $('fRes').style.background=r<0?'var(--badb)':'var(--okb)';
  $('fRes').innerHTML=r<0?`<b>Saldo insuficiente.</b> O item tem ${nf(k.saldoQ)} ${it.unid} e o empenho pede ${nf(q)}. Confira com o órgão antes de aceitar.`:`Valor do empenho: <b>${brl(q*it.pu)}</b> · saldo do item depois: <b>${nf(r)} ${it.unid}</b> (${brl(r*it.pu)})`;
  $('fOk').disabled=!ok};
 ['fItem','fQ','fNum'].forEach(i=>$(i).oninput=upd);upd();
 $('fOk').onclick=async()=>{const it=ITEM[$('fItem').value];const d=$('fData').value;const pz=new Date(d+'T12:00:00');pz.setDate(pz.getDate()+(+$('fPz').value||0));$('fOk').disabled=true;
  try{const [e]=await insere('empenhos',[{numero:$('fNum').value.trim(),orgao_id:a.org,data:d,prazo_entrega:isoLocal(pz),entrega:'Pendente',fonte:'Lançado no sistema',recebido_em:D.hoje}]);
   const [l]=await insere('empenho_itens',[{empenho_id:e.id,ata_item_id:it.id,descricao:it.desc,qtd:+$('fQ').value,valor_unit:it.pu}]);
   D.empenhos.push({_id:e.id,num:e.numero,org:a.org,data:d,prazo:e.prazo_entrega,entrega:'Pendente',fonte:e.fonte,linhas:[{_id:l.id,desc:it.desc,q:+l.qtd,pu:+l.valor_unit,item:it.id}]});
   $('modal').classList.remove('on');openAta(ataId);nav();toast('Empenho lançado e saldo atualizado');}catch(err){$('fOk').disabled=false}};
}

/* ---------- Empenhos ---------- */
function emp(){
 const orgsE=[...new Set(D.empenhos.map(e=>e.org))].sort((a,b)=>org(a).localeCompare(org(b)));
 $('main').innerHTML=`<h1>Empenhos</h1><p class="sub">${D.empenhos.length} empenhos · ${D.empenhos.reduce((s,e)=>s+e.linhas.length,0)} itens. Clique para ver os itens e a cobrança.</p>
 <div class="tools"><input id="q" placeholder="Buscar empenho ou produto" style="width:240px"><select id="fo"><option value="">Todos os órgãos</option>${orgsE.map(o=>`<option value="${o}">${esc(org(o))}</option>`).join('')}</select>
 <select id="fe"><option value="todos">Todas as entregas</option><option value="naoent">Não entregues</option><option value="Pendente">Pendentes</option><option value="A confirmar">A confirmar</option><option value="Entregue">Entregues</option></select></div>
 <div class="card" style="padding:6px 10px"><table><thead><tr><th>Empenho</th><th>Órgão</th><th>Data</th><th>Ata</th><th class="num">Valor</th><th>Entrega</th><th>Financeiro</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
 $('fe').value=state.empFiltro;
 const draw=()=>{const q=$('q').value.toLowerCase(),fo=$('fo').value,fe=$('fe').value;state.empFiltro=fe;
  const L=D.empenhos.filter(e=>(!fo||e.org===fo)&&(fe==='todos'||(fe==='naoent'?(e.entrega==='Pendente'||e.entrega==='Parcial'):e.entrega===fe))&&(!q||e.num.toLowerCase().includes(q)||e.linhas.some(l=>l.desc.toLowerCase().includes(q)))).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  $('tb').innerHTML=L.map((e,i)=>{const at=empAta(e),c=cobDe(e);const idx=D.empenhos.indexOf(e);
   return `<tr class="click" data-i="${idx}"><td><b>${esc(e.num)}</b>${e.ocorrencia?' <span class="pill p-bad">Ocorrência</span>':''}</td><td>${esc(org(e.org))}</td><td>${dtf(e.data)}</td><td>${at.length?at.map(x=>esc(ATA[x].num==='Ata (nº a confirmar)'?ATA[x].pe:ATA[x].num)).join(', '):'<span class="small">não vinculada</span>'}</td><td class="num">${brl(empValor(e))}</td><td>${pillEnt(e.entrega)}</td><td>${c.length?c.map(x=>`<span class="pill ${x.status==='Pago'?'p-ok':'p-warn'}">${esc(x.nfs||'NF')}: ${esc(x.status)}</span>`).join(' '):'<span class="small">—</span>'}</td><td>${e.entrega!=='Entregue'&&ROLES[state.role].includes('emp')?`<button class="btn sec" style="padding:4px 10px;white-space:nowrap" data-ent="${idx}">Registrar entrega</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="8" class="empty">Nada encontrado.</td></tr>';
  $('tb').querySelectorAll('tr.click').forEach(tr=>tr.onclick=ev=>{if(ev.target.dataset.ent){const e=D.empenhos[+ev.target.dataset.ent];grava('empenhos',e._id,{entrega:'Entregue'}).then(()=>{e.entrega='Entregue';toast('Entrega registrada');draw();nav()});return}openEmp(D.empenhos[+tr.dataset.i])});
 };
 ['q','fo','fe'].forEach(i=>$(i).oninput=draw);draw();
}
function openEmp(e){
 const c=cobDe(e);
 $('drawer').innerHTML=`<button class="x" onclick="closeD()">Fechar ✕</button><h1>Empenho ${esc(e.num)}</h1>
 <div class="meta"><div><span>Órgão:</span> ${esc(org(e.org))}</div><div><span>Data:</span> ${dtf(e.data)}</div>${e.prazo?`<div><span>Prazo de entrega:</span> ${dtf(e.prazo)}</div>`:''}<div><span>Valor:</span> <b>${brl(empValor(e))}</b></div><div>${pillEnt(e.entrega)}</div></div>
 ${e.ocorrencia?`<div class="res" style="background:var(--badb)"><b>Ocorrência:</b> ${esc(e.ocorrencia)}</div>`:''}
 <div class="card"><h2>Itens</h2><table><thead><tr><th>Produto</th><th class="num">Qtd</th><th class="num">Unitário</th><th class="num">Total</th><th>Ata / item</th></tr></thead><tbody>
 ${e.linhas.map(l=>`<tr><td>${esc(l.desc)}${l.estimado?' <span class="est">*</span>':''}</td><td class="num">${nf(l.q)}</td><td class="num">${brl(l.pu)}</td><td class="num">${brl(l.q*l.pu)}</td><td>${l.item?`<a href="#" onclick="closeD();setTimeout(()=>openAta('${ITEM[l.item].ata}'),220);return false">${esc(ATA[ITEM[l.item].ata].pe)} · item ${esc(ITEM[l.item].n)}</a>`:'<span class="small">ata não cadastrada</span>'}</td></tr>`).join('')}
 </tbody></table>${e.linhas.some(l=>l.estimado)?'<p class="small"><span class="est">*</span> quantidade deduzida pelo valor total, confirmar no documento.</p>':''}</div>
 <div class="card"><h2>Entregas, NF e pagamento</h2>
 <div class="form" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0 0 12px"><label>Situação da entrega<select id="eEnt" ${podeEditar()?'':'disabled'}>${['A confirmar','Pendente','Parcial','Entregue'].map(x=>`<option ${x===e.entrega?'selected':''}>${x}</option>`).join('')}</select></label><label>Prazo de entrega<input id="ePz" type="date" value="${e.prazo||''}" ${podeEditar()?'':'disabled'}></label><label>Recebido por e-mail em<input type="date" value="${e.recebido||''}" disabled></label></div>
 ${c.map(x=>`<div class="res" style="background:${x.status==='Pago'?'var(--okb)':'var(--warnb)'}"><b>${esc(x.nfs||'Cobrança')}</b> · ${esc(x.status)}${x.valor?' · cobrado '+brl(x.valor):''}${x.cobrado?' em '+dtf(x.cobrado):''}${x.pago?' · pago em '+dtf(x.pago):''}${x.recebido?' · recebido '+brl(x.recebido):''}<div class="small">${esc(x.obs||'')}</div></div>`).join('')||'<div class="small">Nenhuma cobrança ligada a este empenho.</div>'}
 ${e.obs?`<p class="small">Observação: ${esc(e.obs)}</p>`:''}</div>
 ${podeEditar()?`<div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="margin-right:auto">Pedidos</b>${D.pedidos.filter(x=>x.empenho_id===e._id).map(x=>`<a href="#" data-ped="${x.id}">${x.tipo==='venda'?'Venda':'Compra'} nº ${x.numero} · ${esc(x.status)}</a>`).join(' · ')}<button class="btn sec" id="eGV">Gerar pedido de venda</button><button class="btn sec" id="eGC">Gerar pedido de compra</button></div>`:''}
 ${cardDocs('empenho',e._id)}
 <p class="small">Origem: ${esc(e.fonte)}</p>`;
 openD();if($('eGV')){$('eGV').onclick=()=>novoPedido('venda',e._id);$('eGC').onclick=()=>novoPedido('compra',e._id);document.querySelectorAll('[data-ped]').forEach(a=>a.onclick=ev=>{ev.preventDefault();abrirPedido(a.dataset.ped)})}
 ligarDocs('empenho',e._id,()=>{const t=$('drawer').scrollTop;openEmp(e);$('drawer').scrollTop=t});
 if(podeEditar()){$('eEnt').onchange=ev=>grava('empenhos',e._id,{entrega:ev.target.value}).then(()=>{e.entrega=ev.target.value;toast('Entrega atualizada');nav();if(state.page==='emp')emp()});
  $('ePz').onchange=ev=>grava('empenhos',e._id,{prazo_entrega:ev.target.value||null}).then(()=>{e.prazo=ev.target.value||null;toast('Prazo salvo')})}
}
function podeEditar(){return ['lic','com','log','fin'].includes(USER.papel)}

/* ---------- Cobranças ---------- */
const STC=['A cobrar','Aguardando resposta','Em processamento','Pago','Cancelada'];
const STE=['Aguardando resposta','Respondido','Pedido recebido','Vai comprar depois','Sem interesse','Sem retorno','Não enviado'];
function cob(){
 const ed=podeEditar();
 const ab=D.cobrancas.filter(c=>ABERTA(c)),pg=D.cobrancas.filter(c=>c.status==='Pago');
 const av=D.emails.filter(m=>m.tipo.startsWith('Aviso')),ou=D.emails.filter(m=>!m.tipo.startsWith('Aviso'));
 $('main').innerHTML=`<h1>Cobranças e e-mails</h1><p class="sub">Cobranças de pagamento por nota fiscal e tudo o que foi enviado aos órgãos. Atualize a situação quando o órgão responder ou pagar.</p>
 <div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="kpi"><div class="l">A receber (em aberto)</div><div class="v">${brl(ab.reduce((s,c)=>s+(c.valor||0),0))}</div><div class="s">${ab.length} cobranças</div></div>
 <div class="kpi"><div class="l">Recebido (registrado)</div><div class="v">${brl(pg.reduce((s,c)=>s+(c.recebido||0),0))}</div><div class="s">${pg.length} pagamentos</div></div>
 <div class="kpi"><div class="l">Saldo oferecido em avisos</div><div class="v">${brl(av.reduce((s,m)=>s+(m.valor||0),0))}</div><div class="s">${av.filter(m=>m.status==='Pedido recebido').length} pedidos recebidos</div></div></div>
 <div class="card"><h2>Cobranças de pagamento <span class="c">${D.cobrancas.length}</span></h2><div style="overflow-x:auto"><table><thead><tr><th>Órgão</th><th>Empenhos / NFs</th><th class="num">Cobrado</th><th>Cobrado em</th><th>Situação</th><th>Pago em</th><th class="num">Recebido</th></tr></thead><tbody>
 ${D.cobrancas.map((c,i)=>`<tr><td><b>${esc(org(c.org))}</b><div class="small">${esc(c.ata?(ATA[c.ata]?.num||c.ata):'')}${c.contato?' · '+esc(c.contato):''}</div></td><td>${esc(c.nfs)}<div class="small">${esc(c.empenhos)}</div>${c.obs?`<div class="small">${esc(c.obs)}</div>`:''}</td><td class="num">${brl(c.valor)}</td><td>${dtf(c.cobrado)}</td>
  <td><select data-c="${i}" data-k="status" ${ed?'':'disabled'}>${STC.map(x=>`<option ${x===c.status?'selected':''}>${x}</option>`).join('')}</select></td>
  <td><input type="date" data-c="${i}" data-k="data_pagamento" value="${c.pago||''}" ${ed?'':'disabled'}></td><td><input type="number" step="0.01" style="width:110px" data-c="${i}" data-k="valor_recebido" value="${c.recebido??''}" ${ed?'':'disabled'}></td></tr>`).join('')}
 </tbody></table></div>${ed?'<div style="margin-top:12px"><button class="btn sec" id="novaCob">+ Nova cobrança</button></div>':''}</div>
 ${[['Avisos de saldo de ata',av],['Outros e-mails enviados',ou]].filter(x=>x[1].length).map(([t,L])=>`<div class="card"><h2>${t} <span class="c">${L.length}</span></h2><div style="overflow-x:auto"><table><thead><tr><th>Enviado</th><th>Órgão</th><th>Referência</th><th class="num">Valor</th><th>Status</th></tr></thead><tbody>
 ${L.map(m=>{const i=D.emails.indexOf(m);return `<tr><td>${dtf(m.data)} ${m.hora}</td><td><b>${esc(org(m.org))}</b><div class="small">${esc(m.para)}</div></td><td>${esc(m.ref)}${m.obs?`<div class="small">${esc(m.obs)}</div>`:''}</td><td class="num">${brl(m.valor)}</td><td><select data-m="${i}" ${ed?'':'disabled'}>${(STE.includes(m.status)?STE:[m.status,...STE]).map(s=>`<option ${s===m.status?'selected':''}>${s}</option>`).join('')}</select></td></tr>`}).join('')}</tbody></table></div></div>`).join('')}`;
 const MAP={status:'status',data_pagamento:'pago',valor_recebido:'recebido'};
 document.querySelectorAll('[data-c]').forEach(el=>el.onchange=()=>{const c=D.cobrancas[+el.dataset.c],k=el.dataset.k;let v=el.value===''?null:(k==='valor_recebido'?+el.value:el.value);
  grava('cobrancas',c._id,{[k]:v}).then(()=>{c[MAP[k]]=v;toast('Cobrança atualizada');nav()})});
 document.querySelectorAll('select[data-m]').forEach(el=>el.onchange=()=>{const m=D.emails[+el.dataset.m];grava('emails',m._id,{status:el.value}).then(()=>{m.status=el.value;toast('Status atualizado')})});
 if($('novaCob'))$('novaCob').onclick=novaCob;
}
function novaCob(){
 $('mbox').innerHTML=`<h2 style="margin:0 0 4px;font-size:17px">Nova cobrança</h2><div class="form">
  <label class="full">Órgão<select id="cO">${Object.entries(D.orgs).sort((a,b)=>a[1].nome.localeCompare(b[1].nome)).map(([k,o])=>`<option value="${k}">${esc(o.nome)}</option>`).join('')}</select></label>
  <label>Empenhos<input id="cE" placeholder="ex.: 10623/2026"></label><label>Notas fiscais<input id="cN" placeholder="ex.: NF 8"></label>
  <label>Valor cobrado (R$)<input id="cV" type="number" step="0.01"></label><label>Cobrado em<input id="cD" type="date" value="${D.hoje}"></label>
  <label class="full">Contato<input id="cC"></label></div>
  <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn sec" onclick="$('modal').classList.remove('on')">Cancelar</button><button class="btn" id="cS">Salvar</button></div>`;
 $('modal').classList.add('on');
 $('cO').onchange=()=>{const o=D.orgs[$('cO').value];$('cC').value=o.contatos.financeiro||o.contatos.compras||''};$('cO').onchange();
 $('cS').onclick=async()=>{const [c]=await insere('cobrancas',[{orgao_id:$('cO').value,empenhos:$('cE').value,notas_fiscais:$('cN').value,valor_cobrado:$('cV').value===''?null:+$('cV').value,cobrado_em:$('cD').value||null,contato:$('cC').value,status:'Aguardando resposta'}]);
  D.cobrancas.push({_id:c.id,org:c.orgao_id,ata:null,empenhos:c.empenhos||'',nfs:c.notas_fiscais||'',valor:c.valor_cobrado==null?null:+c.valor_cobrado,cobrado:c.cobrado_em,contato:c.contato,status:c.status,pago:null,recebido:null,obs:null});
  $('modal').classList.remove('on');cob();nav();toast('Cobrança cadastrada')};
}

/* ---------- Órgãos ---------- */
function orgs(){
 const U=uso();
 const rows=Object.entries(D.orgs).map(([k,o])=>{const at=D.atas.filter(a=>a.org===k);return {k,o,at:at.length,saldo:at.reduce((s,a)=>s+ataCalc(a,U).saldoV,0),emp:D.empenhos.filter(e=>e.org===k).length}}).sort((a,b)=>b.saldo-a.saldo||b.emp-a.emp);
 $('main').innerHTML=`<h1>Órgãos</h1><p class="sub">Um nome padrão para cada órgão. A coluna "Aparecia como" mostra os nomes diferentes usados nas planilhas, que a importação junta num só.</p>
 <div class="card" style="padding:6px 10px"><table><thead><tr><th>Órgão</th><th>Aparecia como</th><th>Contatos</th><th class="num">Atas</th><th class="num">Saldo</th><th class="num">Empenhos</th></tr></thead><tbody>
 ${rows.map(r=>`<tr><td><b>${esc(r.o.nome)}</b></td><td class="small">${r.o.alias.map(esc).join(', ')||'—'}</td><td class="small">${Object.entries(r.o.contatos).map(([t,e])=>`<div><b>${t}:</b> ${esc(e)}</div>`).join('')||'<span style="color:var(--bad)">sem contato</span>'}</td><td class="num">${r.at||'—'}</td><td class="num">${r.saldo?brl(r.saldo):'—'}</td><td class="num">${r.emp||'—'}</td></tr>`).join('')}
 </tbody></table></div>`;
}

/* ---------- Importar ---------- */
function tipoArq(n){n=n.toLowerCase();if(/\.(xlsx|xls|csv)$/.test(n))return ['Planilha','Lê as linhas, padroniza órgãos e produtos e mostra o que vai entrar e o que está duplicado'];
 if(/empenho|\bne\b|nota_de|pedido/.test(n))return ['Nota de empenho','Extrai nº, órgão, itens, quantidades e valores, acha a ata e abate o saldo'];
 if(/ata|arp/.test(n))return ['Ata de registro de preços','Extrai vigência, órgãos participantes e itens com quantidade e preço'];
 if(/contrato/.test(n))return ['Contrato','Extrai vigência, itens e valores; vira um "contrato sem ata" com saldo próprio'];
 if(/edital|termo|tr\b/.test(n))return ['Edital','Cria a licitação na triagem com data da sessão, itens e exigências'];
 if(/nf|nota|danfe/.test(n))return ['Nota fiscal','Registra a entrega no empenho e abre a previsão de pagamento'];
 return ['Documento','A IA identifica o tipo pelo conteúdo e pede sua confirmação']}
function imp(){
 $('main').innerHTML=`<h1>Importar arquivos</h1><p class="sub">Arraste editais, atas, empenhos, contratos, NFs ou planilhas. Na versão instalável a IA lê cada arquivo, preenche os campos e você só confere antes de salvar.</p>
 <div class="drop" id="drop"><b>Solte os arquivos aqui</b>PDF, Excel, imagem ou ZIP · vários de uma vez</div>
 <div class="card" style="margin-top:16px"><h2>Arquivos recebidos</h2><div id="fl"><div class="empty">Nenhum ainda. Teste com um PDF de empenho ou de ata do seu Downloads.</div></div></div>`;
 const dr=$('drop');
 dr.ondragover=e=>{e.preventDefault();dr.classList.add('hover')};dr.ondragleave=()=>dr.classList.remove('hover');
 dr.ondrop=e=>{e.preventDefault();dr.classList.remove('hover');const fs=[...e.dataTransfer.files];
  $('fl').innerHTML=`<table><thead><tr><th>Arquivo</th><th>Tipo identificado</th><th>O que o sistema faz</th></tr></thead><tbody>${fs.map(f=>{const t=tipoArq(f.name);return `<tr><td>${esc(f.name)}<div class="small">${(f.size/1024).toFixed(0)} KB</div></td><td><span class="pill p-info">${t[0]}</span></td><td>${t[1]}</td></tr>`}).join('')}</tbody></table><p class="small">Protótipo: aqui o tipo é adivinhado pelo nome. Na versão final o conteúdo é lido de verdade.</p>`};
}

/* ================= AGENDA DE LICITAÇÕES ================= */
let AG=[];
const STATUS=[['edital','Edital baixado','p-mut'],['planilha','Planilha lançada','p-info'],['cotando','Em cotação','p-warn'],['cotado','Cotação concluída','p-ok'],['proposta','Proposta enviada','p-ok'],['realizada','Sessão realizada','p-mut'],['ganhou','Ganhou','p-ok'],['parcial','Ganhou parte','p-ok'],['perdeu','Perdeu','p-bad'],['fracassada','Fracassada / deserta','p-mut']];
const STN=Object.fromEntries(STATUS.map(s=>[s[0],s]));
let RESP=['','Bruno','Funcionária de cotação'];
function allLic(){return AG}
function L(id){return allLic().find(l=>l.id===id)}
function M(l){return {status:l.status,resp:l.resp||'',margem:l.margem,prazo:l.prazo||'',valorRes:l.valorRes}}
const COLS={status:'status',resp:'responsavel',prazo:'prazo_cotacao',margem:'margem',valorRes:'valor_ganho'};
function setM(l,k,v){l[k]=v;return grava('licitacoes',l.id,{[COLS[k]]:v===''?null:v})}
function itC(l,it){return {custo:it.custo??null,marca:it.marca||'',forn:it.forn||''}}
function preco(l,c){return c.custo?Math.round(c.custo*(1+M(l).margem)*10000)/10000:null}
function part(l,it,c){const p=preco(l,c);if(p==null)return null;return it.vu?p<it.vu:true}
function resumo(l){let cot=0,sim=0,vProp=0,vEst=0;l.itens.forEach(it=>{const c=itC(l,it);if(c.custo){cot++;if(part(l,it,c)){sim++;vProp+=preco(l,c)*(it.q||0);vEst+=(it.vu||0)*(it.q||0)}}});return {n:l.itens.length,cot,sim,vProp,vEst,pct:l.itens.length?cot/l.itens.length:0}}
function stPill(l){const s=STN[M(l).status]||STN.edital;return `<span class="pill ${s[2]}">${s[1]}</span>`}
function quando(l){const d=dias(l.data);return d==null?'':d===0?'hoje':d===1?'amanhã':d>0?`em ${d} dias`:`há ${-d} dias`}

function respOpts(){const cot=(state.equipe||[]).filter(p=>p.papel==='cot'&&p.ativo).map(p=>p.nome||p.email);RESP=['',USER.nome,...cot,'Funcionária de cotação'].filter((x,i,a)=>a.indexOf(x)===i);return RESP}
function agAlertas(){const A=[];
 allLic().forEach(l=>{const d=dias(l.data),m=M(l),r=resumo(l);if(d==null||d<0||d>5)return;
  if(!l.itens.length)A.push({n:d<=1?'bad':'warn',t:`${l.org}: sessão ${quando(l)} (${dtf(l.data)}) e a planilha de itens ainda não foi lançada`,m:'Agenda de licitações',go:()=>openLic(l.id)});
  else if(r.pct<1&&!['cotado','proposta'].includes(m.status))A.push({n:d<=1?'bad':'warn',t:`${l.org}: sessão ${quando(l)} com ${r.n-r.cot} itens sem cotação`,m:'Agenda de licitações · cotação',go:()=>openLic(l.id)});
 });return A}

function drawProx(){const el=$('prox');if(!el)return;
 const P=allLic().filter(l=>{const d=dias(l.data);return d!=null&&d>=0&&d<=14}).sort((a,b)=>(a.data+a.hora).localeCompare(b.data+b.hora));
 el.innerHTML=`<div class="card"><h2>Próximas sessões <span class="c">${P.length} nos próximos 14 dias</span><span style="flex:1"></span><button class="btn sec" onclick="go('agenda')">Abrir agenda</button></h2>
 ${P.length?`<table><tbody>${P.map(l=>{const r=resumo(l);return `<tr class="click" onclick="openLic('${l.id}')"><td style="white-space:nowrap"><b>${dtf(l.data)}</b> ${esc(l.hora)}<div class="small">${quando(l)}</div></td><td><b>${esc(l.org)}</b><div class="small">${esc(l.pe)} · ${esc(l.portal)} · ${esc(l.obj)}</div></td><td style="width:170px">${l.itens.length?`<div class="bar ${r.pct<1?'w':''}"><i style="width:${r.pct*100}%"></i></div><div class="small">${r.cot} de ${r.n} itens cotados</div>`:'<span class="small">sem planilha de itens</span>'}</td><td>${stPill(l)}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">Nenhuma sessão marcada.</div>'}</div>`}

state.agView='lista';state.agFiltro='todas';
function agenda(){
 const cot=state.role==='cot';
 $('main').innerHTML=`<h1>Agenda de licitações</h1><p class="sub">${cot?'Licitações enviadas para você cotar. Abra uma, preencha custo e marca de cada item e marque a cotação como concluída.':'Lance a planilha de itens de cada edital e envie para a cotação. A funcionária preenche custo e marca, e o sistema calcula o preço com a margem e diz se vale participar.'}</p>
 <div class="tools"><div class="seg"><button id="vL" class="${state.agView==='lista'?'on':''}">Lista</button><button id="vC" class="${state.agView==='cal'?'on':''}">Calendário</button></div>
 <select id="agF"><option value="todas">Todas</option><option value="prox">Próximas</option><option value="cot">Em cotação</option><option value="pass">Realizadas</option></select>
 <span style="flex:1"></span>${cot?'':'<button class="btn" onclick="novaLic()">+ Nova licitação</button>'}</div><div id="agB"></div>`;
 $('agF').value=state.agFiltro;
 $('vL').onclick=()=>{state.agView='lista';agenda()};$('vC').onclick=()=>{state.agView='cal';agenda()};$('agF').onchange=e=>{state.agFiltro=e.target.value;agenda()};
 let ls=allLic().filter(l=>{const d=dias(l.data),m=M(l);
  if(cot&&!(m.resp===USER.nome||m.resp==='Funcionária de cotação'||m.status==='cotando'))return false;
  return state.agFiltro==='todas'||(state.agFiltro==='prox'&&d>=0)||(state.agFiltro==='pass'&&d<0)||(state.agFiltro==='cot'&&m.status==='cotando')});
 if(state.agView==='cal'){calendario(ls);return}
 const fut=ls.filter(l=>dias(l.data)>=0).sort((a,b)=>(a.data+a.hora).localeCompare(b.data+b.hora)),pas=ls.filter(l=>dias(l.data)<0).sort((a,b)=>(b.data+b.hora).localeCompare(a.data+a.hora));
 const grp=(arr)=>{const g={};arr.forEach(l=>(g[l.data]=g[l.data]||[]).push(l));return Object.entries(g).map(([d,xs])=>`<div class="day">${dtf(d)} <span class="small">${new Date(d+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long'})} · ${quando(xs[0])}</span></div><div class="card" style="padding:4px 10px"><table><tbody>${xs.map(rowLic).join('')}</tbody></table></div>`).join('')};
 $('agB').innerHTML=(fut.length?'<h2 style="font-size:15px;margin:6px 0 0">Próximas</h2>'+grp(fut):'')+(pas.length?'<h2 style="font-size:15px;margin:22px 0 0">Realizadas</h2>'+grp(pas):'')||'<div class="card empty">Nenhuma licitação aqui.</div>';
}
function rowLic(l){const r=resumo(l),m=M(l);return `<tr class="click" onclick="openLic('${l.id}')"><td style="width:58px"><b>${esc(l.hora)||'—'}</b></td><td><b>${esc(l.org)}</b><div class="small">${esc(l.pe)} · ${esc(l.portal)} · ${esc(l.obj)}</div></td><td class="num" style="width:150px">${l.estimado?esc(String(l.estimado).split(' (')[0].split(' –')[0]):'—'}<div class="small">estimado</div></td><td style="width:170px">${l.itens.length?`<div class="bar ${r.pct<1?'w':''}"><i style="width:${r.pct*100}%"></i></div><div class="small">${r.cot}/${r.n} cotados · ${r.sim} participa</div>`:'<span class="small">sem planilha</span>'}</td><td style="width:150px" class="small">${esc(m.resp)||'sem responsável'}</td><td style="width:140px">${stPill(l)}</td></tr>`}
function calendario(ls){
 const ref=new Date(HOJE.getFullYear(),HOJE.getMonth(),1);state.calM=state.calM||0;ref.setMonth(ref.getMonth()+state.calM);
 const y=ref.getFullYear(),mo=ref.getMonth(),first=(new Date(y,mo,1).getDay()+6)%7,nd=new Date(y,mo+1,0).getDate();
 let cells='';for(let i=0;i<first;i++)cells+='<div class="d out"></div>';
 for(let d=1;d<=nd;d++){const iso=`${y}-${String(mo+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;const xs=ls.filter(l=>l.data===iso);
  cells+=`<div class="d ${iso===D.hoje?'today':''}"><b>${d}</b>${xs.map(l=>`<span class="chip ${dias(l.data)<0?'past':''}" title="${esc(l.org)}" onclick="openLic('${l.id}')">${esc(l.hora)} ${esc(l.org)}</span>`).join('')}</div>`}
 $('agB').innerHTML=`<div class="tools" style="align-items:center"><button class="btn sec" onclick="state.calM--;agenda()">‹</button><b style="min-width:150px;text-align:center">${ref.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</b><button class="btn sec" onclick="state.calM++;agenda()">›</button></div>
 <div class="cal">${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(x=>`<div class="h">${x}</div>`).join('')}${cells}</div>`}

state.cotF='todos';
function openLic(id){
 state.licAberta=id;const l=L(id),m=M(l),r=resumo(l),cot=state.role==='cot',passada=dias(l.data)<0;
 $('drawer').innerHTML=`<button class="x" onclick="closeD()">Fechar ✕</button>
 <h1>${esc(l.org)}</h1>
 <div class="meta"><div><span>Sessão:</span> <b>${dtf(l.data)} ${esc(l.hora)}</b> (${quando(l)})</div><div><span>Pregão:</span> ${esc(l.pe)}</div><div><span>Portal:</span> ${esc(l.portal)}</div><div><span>Estimado:</span> ${esc(l.estimado||'—')}</div></div>
 ${l.aviso?`<div class="res" style="background:var(--warnb)">${esc(l.aviso)}</div>`:''}
 <div class="card"><div class="form" style="grid-template-columns:repeat(4,minmax(0,1fr));margin:0">
  <label>Situação<select id="lSt" ${cot?'disabled':''}>${STATUS.map(s=>`<option value="${s[0]}" ${s[0]===m.status?'selected':''}>${s[1]}</option>`).join('')}</select></label>
  <label>Responsável pela cotação<select id="lRe" ${cot?'disabled':''}>${respOpts().map(x=>`<option ${x===m.resp?'selected':''} value="${x}">${x||'—'}</option>`).join('')}</select></label>
  <label>Cotar até<input id="lPz" type="date" value="${m.prazo||''}" ${cot?'disabled':''}></label>
  <label>Margem sobre o custo (%)<input id="lMg" type="number" step="1" value="${Math.round(m.margem*100)}" ${cot?'disabled':''}></label>
 </div>
 <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">${!cot&&!['cotando','cotado','proposta'].includes(m.status)&&l.itens.length&&!passada?`<button class="btn" id="lEnv">Enviar para a funcionária cotar</button>`:''}${!cot&&l.itens.length?`<button class="btn sec" id="lProp">Gerar proposta</button>`:''}${D.propostas.filter(x=>x.licitacao_id===l.id).map(x=>`<a href="#" data-prop="${x.id}" style="align-self:center">Proposta nº ${numDoc(x)} · ${esc(x.status)}</a>`).join(' ')}</div>
 ${passada&&!cot?`<div class="form" style="grid-template-columns:repeat(4,minmax(0,1fr));margin:12px 0 0"><label>Resultado<select id="lRs"><option value="">—</option>${['ganhou','parcial','perdeu','fracassada'].map(k=>`<option value="${k}" ${m.status===k?'selected':''}>${STN[k][1]}</option>`).join('')}</select></label><label>Valor ganho (R$)<input id="lVr" type="number" step="0.01" value="${m.valorRes??''}"></label></div>`:''}
 </div>
 ${l.cond.length||l.alertas.length?`<details class="card"><summary style="cursor:pointer;font-weight:600">Condições do edital e alertas (${l.cond.length} · ${l.alertas.length})</summary><div class="kv" style="margin-top:12px">${l.cond.map(([k,v])=>`<div>${esc(k)}</div><div>${esc(v)}</div>`).join('')}</div>${l.alertas.length?`<h2 style="margin-top:16px">Alertas</h2>${l.alertas.map(a=>`<div class="alert a-warn" style="cursor:default"><div class="ic">▲</div><div><b>Itens ${esc(a[0])}</b><div class="m">${esc(a[1])}</div></div></div>`).join('')}`:''}</details>`:''}
 ${cardDocs('licitacao',l.id)}
 <div class="card" id="cotCard"></div>
 <p class="small">Arquivo de origem: ${esc(l.arquivo||'—')}</p>`;
 openD();
 if($('lProp'))$('lProp').onclick=()=>novaProposta(l.id);document.querySelectorAll('[data-prop]').forEach(a=>a.onclick=ev=>{ev.preventDefault();closeD();state.propTab='propostas';go('prop');abrirProposta(a.dataset.prop)});
 if(!cot){$('lSt').onchange=e=>{setM(l,'status',e.target.value);refresh(l)};$('lRe').onchange=e=>{setM(l,'resp',e.target.value);refresh(l)};$('lPz').onchange=e=>setM(l,'prazo',e.target.value);
  $('lMg').onchange=e=>{setM(l,'margem',(+e.target.value||0)/100);drawCot(l)};
  if($('lEnv'))$('lEnv').onclick=async()=>{const r=respOpts().find(x=>x&&x!==USER.nome)||'Funcionária de cotação';const pz=l.prazo||(()=>{const d=new Date(l.data+'T12:00:00');d.setDate(d.getDate()-1);return isoLocal(d)})();
   l.status='cotando';l.resp=r;l.prazo=pz;await grava('licitacoes',l.id,{status:'cotando',responsavel:r,prazo_cotacao:pz});toast('Enviado para cotação: '+r);openLic(l.id);refresh(l)};
  if($('lRs')){$('lRs').onchange=e=>{setM(l,'status',e.target.value||'realizada');refresh(l)};$('lVr').onchange=e=>setM(l,'valorRes',e.target.value===''?null:+e.target.value)}}
 ligarDocs('licitacao',l.id,()=>{const t=$('drawer').scrollTop;openLic(l.id);$('drawer').scrollTop=t});
 drawCot(l);
}
function refresh(){if(state.page==='agenda')agenda();if(state.page==='painel')painel();nav()}
function drawCot(l){
 const el=$('cotCard'),cot=state.role==='cot';
 if(!l.itens.length){el.innerHTML=`<h2>Itens para cotação</h2><div class="drop" id="dz"><b>Arraste aqui a planilha de itens deste edital</b>Excel (.xlsx) no formato das nossas análises: aba Itens com Item, Descrição, Unidade, Quantidade e Valor Unitário<br><br><input type="file" id="fz" accept=".xlsx,.xls"></div><div id="dzR"></div>`;
  wireDrop($('dz'),$('fz'),async f=>{const p=await lerPlanilha(f);if(!p.itens.length){$('dzR').innerHTML='<div class="res" style="background:var(--badb)">Não achei a lista de itens nessa planilha.</div>';return}
   await salvarItens(l,p.itens);const up={status:'planilha',arquivo:f.name};if(p.cond.length){up.condicoes=p.cond;l.cond=p.cond}if(p.alertas.length){up.alertas=p.alertas;l.alertas=p.alertas}
   l.status='planilha';l.arquivo=f.name;await grava('licitacoes',l.id,up);toast(`${p.itens.length} itens lançados`);openLic(l.id);refresh(l)});return}
 const r=resumo(l),m=M(l),q=(state.cotQ||'').toLowerCase();
 const rows=l.itens.filter(it=>{const c=itC(l,it),pa=part(l,it,c);return (state.cotF==='todos'||(state.cotF==='acotar'&&!c.custo)||(state.cotF==='cotados'&&c.custo)||(state.cotF==='sim'&&pa)||(state.cotF==='nao'&&pa===false))&&(!q||(it.desc||'').toLowerCase().includes(q)||String(it.n)===q)});
 el.innerHTML=`<h2>Cotação <span class="c">${r.cot} de ${r.n} itens cotados · margem ${Math.round(m.margem*100)}%</span></h2>
 <div class="kpis" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:12px">
  <div class="kpi"><div class="l">Cotados</div><div class="v">${Math.round(r.pct*100)}%</div><div class="bar" style="margin-top:6px"><i style="width:${r.pct*100}%"></i></div></div>
  <div class="kpi"><div class="l">Vale participar (SIM)</div><div class="v">${r.sim}</div><div class="s">preço abaixo do estimado</div></div>
  <div class="kpi"><div class="l">Nossa proposta (itens SIM)</div><div class="v" style="font-size:18px">${brl(r.vProp)}</div><div class="s">estimado desses itens: ${brl(r.vEst)}</div></div>
  <div class="kpi"><div class="l">Margem bruta prevista</div><div class="v" style="font-size:18px">${brl(r.vProp-r.vProp/(1+m.margem))}</div><div class="s">se ganhar todos os SIM</div></div></div>
 <div class="tools"><div class="seg">${[['todos','Todos'],['acotar','A cotar'],['cotados','Cotados'],['sim','SIM'],['nao','NÃO']].map(([k,t])=>`<button class="${state.cotF===k?'on':''}" data-f="${k}">${t}</button>`).join('')}</div>
 <input id="cotQ" placeholder="Buscar produto ou nº do item" value="${esc(state.cotQ||'')}" style="width:220px"><span style="flex:1"></span>
 <button class="btn sec" id="cpX">Copiar para Excel</button>${cot&&M(l).status==='cotando'?'<button class="btn" id="cotOk">Concluir cotação</button>':''}</div>
 <div style="overflow-x:auto"><table class="cot"><thead><tr>${l.itens.some(i=>i.lote)?'<th>Lote</th>':''}<th>Item</th><th>Descrição</th><th>Un</th><th class="num">Qtd</th><th class="num">Estimado</th><th style="width:105px">Custo forn.</th><th style="width:110px">Marca</th><th style="width:120px">Fornecedor</th><th class="num">Preço venda</th><th>Part.</th></tr></thead>
 <tbody>${rows.map(it=>{const c=itC(l,it),p=preco(l,c),pa=part(l,it,c);return `<tr class="${c.custo?'ok':''}" data-n="${it._id}">${l.itens.some(i=>i.lote)?`<td>${esc(it.lote||'')}</td>`:''}<td>${esc(it.n)}</td><td><div class="d" title="${esc(it.desc)}">${esc(it.desc)}</div>${it.part?`<div class="small">${esc(it.part)}</div>`:''}</td><td>${esc(it.un)}</td><td class="num">${nf(it.q)}</td><td class="num">${it.vu!=null?brl(it.vu):'—'}</td>
  <td><input type="number" step="0.0001" min="0" data-k="custo" value="${c.custo??''}"></td><td><input data-k="marca" value="${esc(c.marca)}"></td><td><input data-k="forn" value="${esc(c.forn)}"></td>
  <td class="num pv">${p!=null?brl(p):'—'}</td><td class="pa">${pa==null?'':pa?'<span class="pill p-ok">SIM</span>':'<span class="pill p-bad">NÃO</span>'}</td></tr>`}).join('')||'<tr><td colspan="11" class="empty">Nenhum item neste filtro.</td></tr>'}</tbody></table></div>
 <p class="small">Preço de venda = custo × (1 + margem). SIM quando o preço fica abaixo do valor estimado do edital (mesma regra das nossas planilhas).</p>`;
 el.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{state.cotF=b.dataset.f;drawCot(l)});
 $('cotQ').onchange=e=>{state.cotQ=e.target.value;drawCot(l)};
 el.querySelectorAll('tbody input').forEach(inp=>inp.oninput=()=>{const tr=inp.closest('tr'),n=tr.dataset.n,it=l.itens.find(i=>i._id===n);
  const k=inp.dataset.k;it[k]=k==='custo'?(inp.value===''?null:+inp.value):inp.value;const col={custo:'custo',marca:'marca',forn:'fornecedor'}[k];
  clearTimeout(inp._t);inp._t=setTimeout(()=>grava('licitacao_itens',it._id,{[col]:it[k]}).then(()=>{it.por=USER.email}).catch(()=>{}),500);
  const c=itC(l,it),p=preco(l,c),pa=part(l,it,c);tr.querySelector('.pv').textContent=p!=null?brl(p):'—';tr.querySelector('.pa').innerHTML=pa==null?'':pa?'<span class="pill p-ok">SIM</span>':'<span class="pill p-bad">NÃO</span>';tr.classList.toggle('ok',!!c.custo);
  clearTimeout(drawCot._t);drawCot._t=setTimeout(()=>{const rr=resumo(l);el.querySelector('h2 .c').textContent=`${rr.cot} de ${rr.n} itens cotados · margem ${Math.round(M(l).margem*100)}%`},150)});
 $('cpX').onclick=()=>copiar([['Item','Descrição','Unidade','Quantidade','Valor estimado','Custo fornecedor','Marca','Fornecedor','Preço venda','S/N'],...l.itens.map(it=>{const c=itC(l,it),p=preco(l,c),pa=part(l,it,c);return [it.n,it.desc,it.un,it.q,it.vu,c.custo,c.marca,c.forn,p,pa==null?'':pa?'SIM':'NAO']})]);
 if($('cotOk'))$('cotOk').onclick=async()=>{await setM(l,'status','cotado');toast('Cotação concluída. Já aparece para o Bruno na agenda.');openLic(l.id);refresh(l)};
}
function copiar(rows){const t=rows.map(r=>r.map(v=>v==null?'':typeof v==='number'?String(v).replace('.',','):String(v).replace(/[\t\n]/g,' ')).join('\t')).join('\n');
 navigator.clipboard.writeText(t).then(()=>toast(`${rows.length-1} linhas copiadas. Cole no Excel.`)).catch(()=>toast('O navegador bloqueou a cópia'))}
async function salvarItens(l,itens){
 const linhas=itens.map((it,k)=>({licitacao_id:l.id,ordem:k+1,n:String(it.n),lote:it.lote||null,descricao:it.desc,unidade:it.un==null?null:String(it.un),qtd:it.q||null,valor_estimado:it.vu,participacao:it.part||null,custo:it.custo||null,marca:it.marca||null}));
 let salvos=[];for(let k=0;k<linhas.length;k+=300){salvos=salvos.concat(await insere('licitacao_itens',linhas.slice(k,k+300)))}
 l.itens=salvos.sort((a,b)=>a.ordem-b.ordem).map(i=>({_id:i.id,n:i.n,lote:i.lote,desc:i.descricao,un:i.unidade,q:i.qtd==null?null:+i.qtd,vu:i.valor_estimado==null?null:+i.valor_estimado,part:i.participacao,custo:i.custo==null?null:+i.custo,marca:i.marca||'',forn:''}));
}

/* --- leitura de planilha no navegador --- */
function wireDrop(dz,fi,cb){dz.ondragover=e=>{e.preventDefault();dz.classList.add('hover')};dz.ondragleave=()=>dz.classList.remove('hover');
 dz.ondrop=e=>{e.preventDefault();dz.classList.remove('hover');const f=e.dataTransfer.files[0];if(f)cb(f)};if(fi)fi.onchange=()=>fi.files[0]&&cb(fi.files[0])}
async function lerPlanilha(f){
 if(typeof XLSX==='undefined'){toast('Leitor de Excel não carregou');return {itens:[],cond:[],alertas:[]}}
 const wb=XLSX.read(await f.arrayBuffer());const nm=wb.SheetNames.find(n=>/itens/i.test(n))||wb.SheetNames[0];
 const A=XLSX.utils.sheet_to_json(wb.Sheets[nm],{header:1,raw:true,defval:null});
 const hi=A.findIndex(r=>r.some(c=>/descri/i.test(String(c??''))));if(hi<0)return {itens:[],cond:[],alertas:[]};
 const H=A[hi].map(h=>h==null?'':String(h).trim().toLowerCase());
 const f1=(...ns)=>{for(const n of ns){const i=H.findIndex(h=>h===n||h.startsWith(n));if(i>=0)return i}return -1};
 const c={n:H.findIndex(h=>h==='item'),lote:H.findIndex(h=>h==='lote'),d:f1('descri'),u:f1('unidade','un'),q:f1('quantidade total','quantidade','qtd'),vu:f1('valor unitário','valor unit','vlr unit','preço unit'),p:f1('participação','tratamento')};
 const mi=A[hi].findIndex(h=>typeof h==='number'&&h>0&&h<3);let mc=f1('marca');if(mc<0&&mi>=0)mc=mi-1;const cc=mc>=0?mc-1:-1;
 const itens=[];A.slice(hi+1).forEach((r,k)=>{const n=c.n>=0?r[c.n]:k+1;const d=r[c.d];if(n==null||n===''||!d)return;
  const it={n:String(n),desc:String(d).replace(/\s+/g,' ').trim(),un:c.u>=0?r[c.u]:'',q:c.q>=0?+r[c.q]||0:0,vu:c.vu>=0&&r[c.vu]!=null?+r[c.vu]:null};
  if(c.lote>=0&&r[c.lote]!=null)it.lote=String(r[c.lote]);if(c.p>=0&&r[c.p])it.part=String(r[c.p]);
  if(cc>=0&&typeof r[cc]==='number'&&r[cc]>0)it.custo=r[cc];if(mc>=0&&r[mc])it.marca=String(r[mc]);itens.push(it)});
 const kv=n=>{const s=wb.SheetNames.find(x=>new RegExp(n,'i').test(x));return s?XLSX.utils.sheet_to_json(wb.Sheets[s],{header:1,defval:null}).slice(1).filter(r=>r[0]):[]};
 return {itens,margem:mi>=0?A[hi][mi]:0.5,cond:kv('condi').map(r=>[String(r[0]),String(r[1]??'')]),alertas:kv('alerta').map(r=>[String(r[1]??''),String(r[2]??'')])}
}
function novaLic(){
 $('mbox').innerHTML=`<h2 style="margin:0 0 4px;font-size:17px">Nova licitação</h2><div class="small">Arraste a planilha de itens. Data, órgão e condições são lidos do nome do arquivo e da aba Condições; confira antes de salvar.</div>
 <div class="drop" id="nz" style="margin:12px 0;padding:24px"><b>Solte a planilha aqui</b>ou <input type="file" id="nf" accept=".xlsx,.xls"></div><div id="nR"></div>`;
 $('modal').classList.add('on');
 wireDrop($('nz'),$('nf'),async f=>{const p=await lerPlanilha(f);
  const mm=f.name.match(/(\d{4})[._](\d{2})[._](\d{2})[ _]+(.+?)[ _]*\(([^)]+)\)/);const g=k=>(p.cond.find(([a])=>a.toLowerCase().startsWith(k))||[])[1]||'';
  const dt=mm?`${mm[1]}-${mm[2]}-${mm[3]}`:D.hoje;const orgN=g('órgão')||(mm?mm[4].replace(/_/g,' '):f.name);const sess=g('sessão');const hr=(sess.match(/(\d{1,2})h(\d{2})?/)||[]);
  const portal=/bll/i.test(f.name+sess)?'BLL':/compras/i.test(sess)?'Compras.gov.br':'';
  $('nR').innerHTML=`<div class="res" style="background:${p.itens.length?'var(--okb)':'var(--badb)'}">${p.itens.length?`<b>${p.itens.length} itens</b> lidos de ${esc(f.name)}${p.itens.some(i=>i.custo)?` · ${p.itens.filter(i=>i.custo).length} já com custo`:''}`:'Não achei a lista de itens nessa planilha.'}</div>
  <div class="form"><label class="full">Órgão<input id="nO" value="${esc(orgN)}"></label><label>Data da sessão<input id="nD" type="date" value="${dt}"></label><label>Hora<input id="nH" value="${hr[1]?hr[1].padStart(2,'0')+':'+(hr[2]||'00'):''}"></label>
  <label>Pregão<input id="nP" value="${esc((g('edital').match(/preg[ãa]o[^–,]*?n[ºo°]?\s*([\d./-]+)/i)||[])[1]?'PE '+(g('edital').match(/preg[ãa]o[^–,]*?n[ºo°]?\s*([\d./-]+)/i))[1]:'')}"></label><label>Portal<input id="nPo" value="${portal}"></label><label class="full">Objeto<input id="nOb" value="${esc(g('objeto'))}"></label></div>
  <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn sec" onclick="$('modal').classList.remove('on')">Cancelar</button><button class="btn" id="nS" ${p.itens.length?'':'disabled'}>Salvar na agenda</button></div>`;
  $('nS').onclick=async()=>{$('nS').disabled=true;const l={id:'N'+Date.now(),data:$('nD').value,hora:$('nH').value,org:$('nO').value,pe:$('nP').value||'(nº a confirmar)',portal:$('nPo').value,obj:$('nOb').value,status:'planilha',resp:'',margem:p.margem||0.5,estimado:g('valor estimado')||null,itens:p.itens,cond:p.cond,alertas:p.alertas,arquivo:f.name};
   try{await insere('licitacoes',[{id:l.id,data_sessao:l.data||null,hora:l.hora,orgao:l.org,pregao:l.pe,portal:l.portal,objeto:l.obj,estimado:l.estimado,status:'planilha',margem:l.margem,condicoes:l.cond,alertas:l.alertas,arquivo:l.arquivo}],false);
    const its=l.itens;l.itens=[];l.prazo='';l.valorRes=null;AG.push(l);await salvarItens(l,its);}catch(e){$('nS').disabled=false;return}
   $('modal').classList.remove('on');toast('Licitação salva na agenda');go('agenda');openLic(l.id)}});
}

/* ================= RELATÓRIOS ================= */
const REL=[
 ['saldo','Saldo de atas por órgão','Quanto ainda dá para vender em cada órgão'],
 ['itens','Itens de ata com saldo','Item por item, para oferecer aos órgãos'],
 ['vencer','Atas a vencer','Vigência nos próximos dias, com saldo'],
 ['entrega','Empenhos pendentes de entrega','Para a logística'],
 ['receber','Cobranças e contas a receber','Para o financeiro'],
 ['emporg','Empenhos por órgão','Valor empenhado no ano'],
 ['agenda','Agenda de licitações','Sessões do período'],
 ['cotacao','Andamento das cotações','Itens cotados, SIM/NÃO e valor da proposta'],
 ['result','Resultado das licitações','Ganhas, perdidas e valor'],
];
state.rel='saldo';state.relP=90;
function rel(){
 $('main').innerHTML=`<h1>Relatórios</h1><p class="sub">Escolha o relatório, ajuste o filtro e copie para o Excel. <button class="btn sec" style="margin-left:8px" onclick="exportarTudo()">Baixar backup completo (Excel)</button></p>
 <div class="rel"><div class="list">${REL.map(([k,t,d])=>`<button class="${state.rel===k?'on':''}" data-r="${k}">${t}<small>${d}</small></button>`).join('')}</div><div id="relB"></div></div>`;
 document.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{state.rel=b.dataset.r;rel()});
 drawRel();
}
function relData(k){const U=uso();
 if(k==='saldo'){const g={};D.atas.forEach(a=>{const c=ataCalc(a,U),o=g[a.org]=g[a.org]||{n:0,r:0,e:0,s:0,v:null};o.n++;o.r+=c.regV;o.e+=c.empV;o.s+=c.saldoV;if(a.vig&&(!o.v||a.vig<o.v))o.v=a.vig});
  const R=Object.entries(g).sort((a,b)=>b[1].s-a[1].s).map(([o,x])=>[org(o),x.n,x.r,x.e,x.s,dtf(x.v)]);return {c:['Órgão','Atas','Registrado','Empenhado','Saldo','1ª vigência a vencer'],m:[2,3,4],R}}
 if(k==='itens'){const R=[];D.atas.forEach(a=>a.itens.forEach(it=>{const c=itemCalc(it,U);if(c.saldoV>0.005)R.push([org(a.org),a.num==='Ata (nº a confirmar)'?a.pe:a.num,it.n,it.desc,it.pu,c.saldoQ,c.saldoV,dtf(a.vig)])}));R.sort((a,b)=>b[6]-a[6]);return {c:['Órgão','Ata','Item','Descrição','Preço','Saldo (qtd)','Saldo R$','Vigência'],m:[4,6],R,q:[5]}}
 if(k==='vencer'){const R=D.atas.map(a=>[a,ataCalc(a,U)]).filter(([a,c])=>a.vig&&c.dv<=state.relP&&c.saldoV>0).sort((x,y)=>x[1].dv-y[1].dv).map(([a,c])=>[org(a.org),a.num==='Ata (nº a confirmar)'?a.pe:a.num,dtf(a.vig),c.dv,c.saldoV,Math.round(c.pct*100)+'%']);return {c:['Órgão','Ata','Vigência','Dias','Saldo','Usado'],m:[4],R,per:true}}
 if(k==='entrega'){const R=D.empenhos.filter(e=>e.entrega!=='Entregue').sort((a,b)=>(a.data||'').localeCompare(b.data||'')).map(e=>[e.num,org(e.org),dtf(e.data),e.data?-dias(e.data):'',e.linhas.map(l=>`${nf(l.q)} ${l.desc}`).join('; '),empValor(e),e.entrega]);return {c:['Empenho','Órgão','Data','Dias','Itens','Valor','Situação'],m:[5],R,nota:'Situação de entrega vem da planilha de 26/10.'}}
 if(k==='receber'){const R=D.cobrancas.map(c=>[org(c.org),c.nfs,c.empenhos,dtf(c.cobrado),c.status,c.valor,dtf(c.pago),c.recebido]);return {c:['Órgão','Notas fiscais','Empenhos','Cobrado em','Situação','Valor cobrado','Pago em','Recebido'],m:[5,7],R}}
 if(k==='emporg'){const g={};D.empenhos.forEach(e=>{const o=g[e.org]=g[e.org]||{n:0,v:0,p:0};o.n++;o.v+=empValor(e);if(e.entrega!=='Entregue')o.p+=empValor(e)});const R=Object.entries(g).sort((a,b)=>b[1].v-a[1].v).map(([o,x])=>[org(o),x.n,x.v,x.p]);return {c:['Órgão','Empenhos','Valor empenhado','Não entregue'],m:[2,3],R}}
 if(k==='agenda'){const R=allLic().filter(l=>{const d=dias(l.data);return state.relP>=0?d>=0&&d<=state.relP:true}).sort((a,b)=>(a.data+a.hora).localeCompare(b.data+b.hora)).map(l=>{const r=resumo(l);return [dtf(l.data),l.hora,l.org,l.pe,l.portal,l.obj,l.itens.length,(STN[M(l).status]||STN.edital)[1],M(l).resp]});return {c:['Data','Hora','Órgão','Pregão','Portal','Objeto','Itens','Situação','Responsável'],m:[],R,per:true}}
 if(k==='cotacao'){const R=allLic().filter(l=>l.itens.length).sort((a,b)=>b.data.localeCompare(a.data)).map(l=>{const r=resumo(l);return [dtf(l.data),l.org,r.n,r.cot,Math.round(r.pct*100)+'%',r.sim,r.vProp,r.vEst,(STN[M(l).status]||STN.edital)[1]]});return {c:['Sessão','Órgão','Itens','Cotados','%','Participa (SIM)','Nossa proposta','Estimado (SIM)','Situação'],m:[6,7],R}}
 if(k==='result'){const R=allLic().filter(l=>['ganhou','parcial','perdeu','fracassada'].includes(M(l).status)).map(l=>[dtf(l.data),l.org,l.pe,STN[M(l).status][1],M(l).valorRes]);return {c:['Sessão','Órgão','Pregão','Resultado','Valor ganho'],m:[4],R,nota:R.length?'':'Ainda não há resultados registrados. Registre na agenda, abrindo uma licitação já realizada.'}}
}
function drawRel(){const k=state.rel,d=relData(k),t=REL.find(r=>r[0]===k);
 const fmt=(v,i)=>d.m.includes(i)?brl(v):(d.q||[]).includes(i)&&typeof v==='number'?nf(v):typeof v==='number'?nf(v):esc(v??'');
 const tot=d.m.map(i=>d.R.reduce((s,r)=>s+(+r[i]||0),0));
 $('relB').innerHTML=`<div class="card"><h2>${t[1]} <span class="c">${d.R.length} linhas · emitido em ${dtf(D.hoje)}</span><span style="flex:1"></span>
 ${d.per?`<select id="rP">${[[30,'Próximos 30 dias'],[90,'Próximos 90 dias'],[180,'Próximos 180 dias'],[365,'Próximos 12 meses'],[-1,'Todos']].map(([v,x])=>`<option value="${v}" ${state.relP==v?'selected':''}>${x}</option>`).join('')}</select>`:''}
 <button class="btn sec" id="rC">Copiar para Excel</button></h2>
 <div style="overflow-x:auto"><table><thead><tr>${d.c.map((c,i)=>`<th class="${d.m.includes(i)?'num':''}">${c}</th>`).join('')}</tr></thead><tbody>
 ${d.R.map(r=>`<tr>${r.map((v,i)=>`<td class="${typeof v==='number'?'num':''}">${fmt(v,i)}</td>`).join('')}</tr>`).join('')||`<tr><td colspan="${d.c.length}" class="empty">Nada neste período.</td></tr>`}
 ${d.m.length&&d.R.length?`<tr class="tot">${d.c.map((c,i)=>`<td class="${d.m.includes(i)?'num':''}">${i===0?'Total':d.m.includes(i)?brl(tot[d.m.indexOf(i)]):''}</td>`).join('')}</tr>`:''}
 </tbody></table></div>${d.nota?`<p class="small">${esc(d.nota)}</p>`:''}</div>`;
 if($('rP'))$('rP').onchange=e=>{state.relP=+e.target.value;drawRel()};
 $('rC').onclick=()=>copiar([d.c,...d.R]);
}

function exportarTudo(){
 if(typeof XLSX==='undefined'){toast('Leitor de Excel não carregou');return}
 const U=uso(),wb=XLSX.utils.book_new();
 const add=(nome,cab,linhas)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([cab,...linhas]),nome);
 add('Atas e contratos',['Chave','Ata / contrato','Órgão','Pregão','Objeto','Vigência','Situação','Contratado','Empenhado','Saldo'],D.atas.map(a=>{const c=ataCalc(a,U);return [a.id,a.num,org(a.org),a.pe,a.obj,a.vig,a.situacao,c.regV,c.empV,c.saldoV]}));
 add('Saldo por item',['Chave','Ata','Órgão','Item','Produto','Unidade','Valor unitário','Contratado','Empenhado','Saldo','Saldo R$'],D.atas.flatMap(a=>a.itens.map(it=>{const c=itemCalc(it,U);return [it.id,a.num,org(a.org),it.n,it.desc,it.unid,it.pu,it.reg,c.empQ,c.saldoQ,c.saldoV]})));
 add('Empenhos',['Empenho','Órgão','Data','Item','Quantidade','Valor unitário','Valor total','Item da ata','Entrega'],D.empenhos.flatMap(e=>e.linhas.map(l=>[e.num,org(e.org),e.data,l.desc,l.q,l.pu,l.q*l.pu,l.item,e.entrega])));
 add('Cobranças',['Órgão','Empenhos','NFs','Valor cobrado','Cobrado em','Situação','Pago em','Recebido','Observação'],D.cobrancas.map(c=>[org(c.org),c.empenhos,c.nfs,c.valor,c.cobrado,c.status,c.pago,c.recebido,c.obs]));
 add('E-mails',['Data','Hora','Órgão','Tipo','Valor','Status','Para','Referência'],D.emails.map(m=>[m.data,m.hora,org(m.org),m.tipo,m.valor,m.status,m.para,m.ref]));
 add('Agenda',['Sessão','Hora','Órgão','Pregão','Portal','Objeto','Situação','Itens','Cotados'],AG.map(l=>{const r=resumo(l);return [l.data,l.hora,l.org,l.pe,l.portal,l.obj,(STN[l.status]||STN.edital)[1],r.n,r.cot]}));
 add('Cotações',['Sessão','Órgão','Item','Descrição','Qtd','Estimado','Custo','Marca','Fornecedor','Preço venda'],AG.flatMap(l=>l.itens.map(it=>[l.data,l.org,it.n,it.desc,it.q,it.vu,it.custo,it.marca,it.forn,preco(l,itC(l,it))])));
 XLSX.writeFile(wb,`Backup gestor de licitacoes ${D.hoje}.xlsx`);
}

/* ---------- Equipe ---------- */
async function equipe(){
 const {data,error}=await sb.from('equipe').select('*').order('criado_em');
 if(error){$('main').innerHTML=`<div class="res" style="background:var(--badb)">${esc(error.message)}</div>`;return}
 state.equipe=data;
 const NOMES={lic:'Licitação (administra)',com:'Comercial / Diretoria',log:'Logística',fin:'Financeiro',cot:'Cotação'};
 $('main').innerHTML=`<h1>Equipe e acessos</h1><p class="sub">Só entra quem está nesta lista. A pessoa cria a própria senha em "Primeiro acesso" na tela de entrada, com o mesmo e-mail cadastrado aqui.</p>
 <div class="card" style="padding:6px 10px"><table><thead><tr><th>E-mail</th><th>Nome</th><th>Papel</th><th>Ativo</th></tr></thead><tbody>
 ${data.map((p,i)=>`<tr><td>${esc(p.email)}</td><td><input data-i="${i}" data-k="nome" value="${esc(p.nome||'')}"></td><td><select data-i="${i}" data-k="papel">${Object.entries(NOMES).map(([k,t])=>`<option value="${k}" ${k===p.papel?'selected':''}>${t}</option>`).join('')}</select></td><td><input type="checkbox" data-i="${i}" data-k="ativo" ${p.ativo?'checked':''}></td></tr>`).join('')}
 </tbody></table></div>
 <div class="card"><h2>Adicionar pessoa</h2><div class="form" style="grid-template-columns:2fr 1.4fr 1.4fr auto;align-items:end;margin:0"><label>E-mail<input id="qE" type="email"></label><label>Nome<input id="qN"></label><label>Papel<select id="qP">${Object.entries(NOMES).map(([k,t])=>`<option value="${k}" ${k==='cot'?'selected':''}>${t}</option>`).join('')}</select></label><button class="btn" id="qS">Adicionar</button></div>
 <p class="small">Papéis: Licitação vê e edita tudo e cadastra a equipe. Comercial, Logística e Financeiro editam o que é deles. Cotação vê só a agenda e preenche custo, marca e fornecedor dos itens enviados para ela.</p></div>`;
 document.querySelectorAll('[data-k]').forEach(el=>el.onchange=()=>{const p=data[+el.dataset.i],k=el.dataset.k,v=k==='ativo'?el.checked:el.value;
  grava('equipe',p.email,{[k]:v},'email').then(()=>{p[k]=v;toast('Equipe atualizada')})});
 $('qS').onclick=async()=>{const em=$('qE').value.trim().toLowerCase();if(!em)return;await insere('equipe',[{email:em,nome:$('qN').value.trim()||null,papel:$('qP').value}],false);toast('Pessoa adicionada');equipe()};
}

/* ================= início ================= */


/* ================= Documentos anexados ================= */
function docsDe(tipo,id){return (D.docs||[]).filter(d=>d.tipo===tipo&&d.ref_id===String(id)).sort((a,b)=>(b.enviado_em||'').localeCompare(a.enviado_em||''))}
function kb(n){return n==null?'':n>1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB'}
function cardDocs(tipo,id){const L=docsDe(tipo,id),ed=podeEditar();
 return `<div class="card" id="docs_${tipo}"><h2>Documentos <span class="c">${L.length?L.length+' anexo'+(L.length>1?'s':''):'nenhum anexo'}</span></h2>
 ${L.length?`<table><tbody>${L.map(d=>`<tr><td><a href="#" data-abrir="${d.id}"><b>${esc(d.nome)}</b></a><div class="small">${kb(d.tamanho)} · enviado em ${dtf((d.enviado_em||D.hoje).slice(0,10))}${d.enviado_por?' por '+esc(d.enviado_por):''}</div></td>
  <td style="width:190px;text-align:right;white-space:nowrap"><button class="btn sec" style="padding:4px 10px" data-abrir="${d.id}">Abrir</button>${ed?` <button class="btn sec" style="padding:4px 10px;color:var(--bad)" data-apagar="${d.id}">Excluir</button>`:''}</td></tr>`).join('')}</tbody></table>`:''}
 ${ed?`<div class="drop" data-drop="1" style="padding:18px;margin-top:${L.length?12:0}px"><b style="font-size:14px">Arraste os arquivos aqui</b>PDF, imagem, Word, Excel… ou <input type="file" multiple data-file="1"></div><div class="small" data-st="1"></div>`:''}</div>`}
function ligarDocs(tipo,id,redesenha){
 const box=$('docs_'+tipo);if(!box)return;
 box.querySelectorAll('[data-abrir]').forEach(b=>b.onclick=ev=>{ev.preventDefault();abrirDoc(D.docs.find(d=>d.id===b.dataset.abrir))});
 box.querySelectorAll('[data-apagar]').forEach(b=>b.onclick=async()=>{const d=D.docs.find(x=>x.id===b.dataset.apagar);
  if(!confirm('Excluir o anexo "'+d.nome+'"? Ele sai do sistema para todos.'))return;
  const r1=await sb.storage.from('documentos').remove([d.caminho]);if(r1.error){toast('Não excluiu: '+r1.error.message);return}
  const r2=await sb.from('documentos').delete().eq('id',d.id);if(r2.error){toast('Não excluiu: '+r2.error.message);return}
  D.docs=D.docs.filter(x=>x.id!==d.id);toast('Anexo excluído');redesenha()});
 const dz=box.querySelector('[data-drop]');if(!dz)return;const fi=box.querySelector('[data-file]'),st=box.querySelector('[data-st]');
 const envia=async fs=>{if(!fs.length)return;let ok=0;for(const f of fs){st.textContent=`Enviando ${f.name}…`;try{await enviarDoc(tipo,id,f);ok++}catch(e){toast('Não enviou '+f.name+': '+e.message)}}
  toast(ok+' arquivo'+(ok>1?'s':'')+' anexado'+(ok>1?'s':''));redesenha()};
 dz.ondragover=e=>{e.preventDefault();dz.classList.add('hover')};dz.ondragleave=()=>dz.classList.remove('hover');
 dz.ondrop=e=>{e.preventDefault();dz.classList.remove('hover');envia([...e.dataTransfer.files])};fi.onchange=()=>envia([...fi.files]);
}
function slugArq(n){return n.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/_+/g,'_').slice(-120)}
async function enviarDoc(tipo,id,f){
 const caminho=`${tipo}/${slugArq(String(id))}/${Date.now()}_${slugArq(f.name)}`;
 const up=await sb.storage.from('documentos').upload(caminho,f,{contentType:f.type||'application/octet-stream',upsert:false});
 if(up.error)throw up.error;
 const {data,error}=await sb.from('documentos').insert([{tipo,ref_id:String(id),nome:f.name,caminho,tamanho:f.size}]).select();
 if(error){await sb.storage.from('documentos').remove([caminho]);throw error}
 (D.docs=D.docs||[]).push(data[0]);return data[0];
}
async function abrirDoc(d){
 const w=window.open('','_blank');
 const {data,error}=await sb.storage.from('documentos').createSignedUrl(d.caminho,600);
 if(error){if(w)w.close();toast('Não abriu: '+error.message);return}
 if(w)w.location=data.signedUrl;else location.href=data.signedUrl;
}
