/* ================= Propostas e pedidos ================= */
D.propostas=[];D.pedidos=[];D.empresa={};
const LOGO_URL=new URL('logo.jpeg',location.href).href;
let LOGO_DATA=null;fetch(LOGO_URL).then(r=>r.blob()).then(b=>new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.readAsDataURL(b)})).then(d=>LOGO_DATA=d).catch(()=>{});
const STP=['Rascunho','Enviada','Aceita','Recusada'];
const STV=['Aberto','Separado','Conferido','Liberado','Faturado','Cancelado'];
const STCP=['Aberto','Enviado ao fornecedor','Recebido','Cancelado'];
const ETAPAS=[['separado','Separado por'],['conferido','Conferido por'],['liberado','Liberado por'],['faturado','Faturado por']];

async function carregarProp(){
 const [pr,pi,pd,pdi,cf]=await Promise.all([todas('propostas','*','numero'),todas('proposta_itens','*','ordem'),todas('pedidos','*','numero'),todas('pedido_itens','*','ordem'),sb.from('empresa_config').select('*').eq('id',1).maybeSingle()]);
 const g=(arr,k)=>{const o={};arr.forEach(x=>(o[x[k]]=o[x[k]]||[]).push(x));return o};
 const pis=g(pi,'proposta_id'),pds=g(pdi,'pedido_id');
 D.propostas=pr.map(p=>({...p,itens:(pis[p.id]||[]).map(normItem)}));
 D.pedidos=pd.map(p=>({...p,itens:(pds[p.id]||[]).map(normItem)}));
 D.empresa=(cf.data&&cf.data.dados)||{};
}
function normItem(i){const o={...i};['qtd','valor_unit'].forEach(k=>o[k]=o[k]==null?null:+o[k]);return o}
const E=k=>D.empresa[k]||'';
function nf4(v){return v==null||v===''?'':(+v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4})}
function totalItens(it){return it.reduce((s,i)=>s+(+i.qtd||0)*(+i.valor_unit||0),0)}
function numDoc(p){return String(p.numero).padStart(3,'0')+'/'+String(p.data||D.hoje).slice(0,4)}

/* ---------- valor por extenso ---------- */
function extenso(v){
 v=Math.round((+v||0)*100);const reais=Math.floor(v/100),cent=v%100;
 const U=['','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
 const DZ=['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
 const C=['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
 const ate999=n=>{if(n===0)return'';if(n===100)return'cem';const c=Math.floor(n/100),r=n%100,p=[];if(c)p.push(C[c]);if(r){if(r<20)p.push(U[r]);else{p.push(DZ[Math.floor(r/10)]+(r%10?' e '+U[r%10]:''))}}return p.join(' e ')};
 const grupos=n=>{if(n===0)return'zero';const g=[];let i=0;while(n>0){g.push(n%1000);n=Math.floor(n/1000);i++}
  const nomes=[['',''],['mil','mil'],['milhão','milhões'],['bilhão','bilhões']];const partes=[];
  for(let k=g.length-1;k>=0;k--){const x=g[k];if(!x)continue;let t=k===1&&x===1?'mil':ate999(x)+(k?' '+(x===1?nomes[k][0]:nomes[k][1]):'');partes.push({t,x,k})}
  return partes.map((p,i)=>{if(i===0)return p.t;const last=i===partes.length-1;return((last&&(p.x<100||p.x%100===0))?' e ':', ')+p.t}).join('')};
 let s='';if(reais)s=grupos(reais)+(reais===1?' real':(reais%1000000===0?' de reais':' reais'));
 if(cent)s+=(reais?' e ':'')+grupos(cent)+(cent===1?' centavo':' centavos');
 return s||'zero reais';
}

/* ---------- página ---------- */
state.propTab='propostas';
function prop(){
 const tabs=[['propostas','Propostas e orçamentos'],['venda','Pedidos de venda'],['compra','Pedidos de compra'],['empresa','Dados da empresa']];
 $('main').innerHTML=`<h1>Propostas e pedidos</h1><p class="sub">Propostas ajustadas pós-lance e orçamentos para órgãos, pedidos de venda para o comercial e a separação, e pedidos de compra para os fornecedores. Tudo sai em PDF, Word e Excel com a logo da MedEstetic.</p>
 <div class="tools"><div class="seg">${tabs.map(([k,t])=>`<button class="${state.propTab===k?'on':''}" data-t="${k}">${t}</button>`).join('')}</div><span style="flex:1"></span>
 ${podeEditar()&&state.propTab!=='empresa'?`<button class="btn" id="novoDoc">+ ${state.propTab==='propostas'?'Nova proposta':state.propTab==='venda'?'Novo pedido de venda':'Novo pedido de compra'}</button>`:''}</div><div id="propB"></div>`;
 document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{state.propTab=b.dataset.t;prop()});
 if($('novoDoc'))$('novoDoc').onclick=()=>state.propTab==='propostas'?novaProposta():novoPedido(state.propTab);
 ({propostas:listaPropostas,venda:()=>listaPedidos('venda'),compra:()=>listaPedidos('compra'),empresa:telaEmpresa})[state.propTab]();
}
function pillSt(s){const c={Rascunho:'p-mut',Enviada:'p-info',Aceita:'p-ok',Recusada:'p-bad',Aberto:'p-warn',Separado:'p-info',Conferido:'p-info',Liberado:'p-info',Faturado:'p-ok',Cancelado:'p-mut','Enviado ao fornecedor':'p-info',Recebido:'p-ok'}[s]||'p-mut';return `<span class="pill ${c}">${esc(s)}</span>`}
function listaPropostas(){
 const L=[...D.propostas].sort((a,b)=>b.numero-a.numero);
 $('propB').innerHTML=`<div class="card" style="padding:6px 10px">${L.length?`<table><thead><tr><th>Nº</th><th>Tipo</th><th>Destinatário</th><th>Edital / referência</th><th>Data</th><th class="num">Itens</th><th class="num">Valor</th><th>Situação</th></tr></thead><tbody>
 ${L.map(p=>`<tr class="click" data-id="${p.id}"><td><b>${numDoc(p)}</b></td><td>${p.tipo==='ajustada'?'Proposta ajustada':'Orçamento'}</td><td>${esc(p.destinatario||org(p.orgao_id)||'—')}</td><td>${esc(p.edital||'—')}</td><td>${dtf(p.data)}</td><td class="num">${p.itens.length}</td><td class="num">${brl(totalItens(p.itens))}</td><td>${pillSt(p.status)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nenhuma proposta ainda. Comece por "+ Nova proposta" ou abra uma licitação na agenda e use "Gerar proposta".</div>'}</div>`;
 document.querySelectorAll('#propB tr.click').forEach(tr=>tr.onclick=()=>abrirProposta(tr.dataset.id));
}
function listaPedidos(tipo){
 const L=D.pedidos.filter(p=>p.tipo===tipo).sort((a,b)=>b.numero-a.numero);
 $('propB').innerHTML=`<div class="card" style="padding:6px 10px">${L.length?`<table><thead><tr><th>Nº</th><th>${tipo==='venda'?'Cliente':'Fornecedor'}</th><th>${tipo==='venda'?'Empenho':'Para atender'}</th><th>Data</th><th class="num">Itens</th><th class="num">Valor</th><th>Situação</th></tr></thead><tbody>
 ${L.map(p=>{const e=D.empenhos.find(x=>x._id===p.empenho_id);return `<tr class="click" data-id="${p.id}"><td><b>${String(p.numero).padStart(3,'0')}</b></td><td>${esc(tipo==='venda'?org(p.orgao_id):(p.fornecedor||'—'))}</td><td>${e?esc(e.num)+(tipo==='compra'?' · '+esc(org(e.org)):''):'—'}</td><td>${dtf(p.data)}</td><td class="num">${p.itens.length}</td><td class="num">${brl(totalItens(p.itens))}</td><td>${pillSt(p.status)}</td></tr>`}).join('')}</tbody></table>`:`<div class="empty">Nenhum pedido ainda. Use o botão acima ou abra um empenho e clique em "Gerar pedido de ${tipo}".</div>`}</div>`;
 document.querySelectorAll('#propB tr.click').forEach(tr=>tr.onclick=()=>abrirPedido(tr.dataset.id));
}

/* ---------- dados da empresa ---------- */
function telaEmpresa(){
 const ed=USER.papel==='lic';
 const F=[['razao','Razão social'],['fantasia','Nome fantasia (cabeçalho)'],['cnpj','CNPJ'],['endereco','Endereço completo'],['endereco_curto','Endereço no rodapé'],['cidade','Cidade (local e data)'],['telefone','Telefone'],['email','E-mail'],
  ['banco','Banco'],['agencia','Agência'],['conta','Conta corrente'],['rep_nome','Representante legal (nome)'],['rep_cargo','Cargo do representante'],['rep_cpf','CPF do representante'],['validade_dias','Validade da proposta (dias)'],['prazo_entrega','Prazo de entrega padrão'],['pagamento','Condição de pagamento padrão (orçamentos)'],['vendedor','Vendedor padrão (pedido de venda)']];
 $('propB').innerHTML=`<div class="card"><h2>Dados usados nas propostas e pedidos</h2><p class="small" style="margin-top:-6px">Ficam guardados no banco, protegidos por login, e não no código do site. ${ed?'':'Só o papel Licitação altera.'}</p>
 <div class="form" style="grid-template-columns:repeat(2,minmax(0,1fr))">${F.map(([k,t])=>`<label>${t}<input data-k="${k}" value="${esc(D.empresa[k]??'')}" ${ed?'':'disabled'}></label>`).join('')}</div>
 ${ed?'<button class="btn" id="empS">Salvar dados</button>':''}</div>`;
 if(ed)$('empS').onclick=async()=>{const d={...D.empresa};document.querySelectorAll('#propB [data-k]').forEach(i=>d[i.dataset.k]=i.dataset.k==='validade_dias'?(+i.value||120):i.value.trim());
  const {error}=await sb.from('empresa_config').update({dados:d,atualizado_em:new Date().toISOString()}).eq('id',1);if(error){toast('Não salvou: '+error.message);return}D.empresa=d;toast('Dados da empresa salvos')};
}

/* ---------- nova proposta ---------- */
function novaProposta(licId){
 const lics=AG.filter(l=>l.itens.length).sort((a,b)=>(b.data||'').localeCompare(a.data||''));
 $('mbox').innerHTML=`<h2 style="margin:0 0 4px;font-size:17px">Nova proposta</h2>
 <div class="form"><label class="full">Tipo<select id="npT"><option value="ajustada">Proposta ajustada (pós-lance)</option><option value="orcamento">Orçamento (dispensa / cotação de órgão)</option></select></label>
 <label class="full">Itens vêm de<select id="npO"><option value="lic">Uma licitação da agenda</option><option value="planilha">Planilha do órgão (Excel)</option><option value="branco">Em branco</option></select></label>
 <label class="full" id="npLw">Licitação<select id="npL">${lics.map(l=>`<option value="${l.id}" ${l.id===licId?'selected':''}>${dtf(l.data)} · ${esc(l.org)} · ${esc(l.pe)}</option>`).join('')}</select></label>
 <label class="full" id="npSw"><span><input type="checkbox" id="npS" checked style="width:auto"> Só os itens marcados SIM na cotação</span></label>
 <div class="full drop" id="npDz" style="display:none;padding:16px"><b style="font-size:14px">Arraste a planilha de itens</b><input type="file" id="npF" accept=".xlsx,.xls"><div id="npR" class="small"></div></div></div>
 <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn sec" onclick="$('modal').classList.remove('on')">Cancelar</button><button class="btn" id="npOk">Criar</button></div>`;
 $('modal').classList.add('on');
 let plan=null;
 const vis=()=>{const o=$('npO').value;$('npLw').style.display=o==='lic'?'':'none';$('npSw').style.display=o==='lic'?'':'none';$('npDz').style.display=o==='planilha'?'':'none'};
 $('npO').onchange=vis;if(!lics.length)$('npO').value='branco';vis();
 if(licId){$('npO').value='lic';vis()}
 wireDrop($('npDz'),$('npF'),async f=>{plan=await lerPlanilha(f);plan.nome=f.name;$('npR').textContent=plan.itens.length?plan.itens.length+' itens lidos de '+f.name:'Não achei itens nessa planilha'});
 $('npOk').onclick=async()=>{
  const tipo=$('npT').value,o=$('npO').value;let cab={tipo,data:D.hoje,validade_dias:+E('validade_dias')||120,prazo_entrega:E('prazo_entrega')||null,status:'Rascunho'},itens=[];
  if(o==='lic'){const l=L($('npL').value);if(!l)return;cab={...cab,licitacao_id:l.id,destinatario:l.org,edital:l.pe,objeto:l.obj};
   itens=l.itens.filter(it=>!$('npS').checked||part(l,it,itC(l,it))).map(it=>{const c=itC(l,it);return {item:it.n,descricao:it.desc,marca:c.marca||'',unidade:it.un||'',qtd:it.q,valor_unit:preco(l,c)}});}
  else if(o==='planilha'){if(!plan||!plan.itens.length){toast('Arraste a planilha primeiro');return}
   const g=k=>(plan.cond.find(([a])=>a.toLowerCase().startsWith(k))||[])[1]||'';cab={...cab,destinatario:g('órgão')||'',edital:g('edital')||plan.nome,objeto:g('objeto')||''};
   itens=plan.itens.map(it=>({item:it.n,descricao:it.desc,marca:it.marca||'',unidade:it.un||'',qtd:it.q,valor_unit:it.custo?Math.round(it.custo*1.5*10000)/10000:it.vu}))}
  $('npOk').disabled=true;
  try{const p=await salvarDoc('propostas','proposta_itens','proposta_id',null,cab,itens);$('modal').classList.remove('on');state.propTab='propostas';if(state.page!=='prop')go('prop');else prop();abrirProposta(p.id)}catch(e){$('npOk').disabled=false}
 };
}

/* ---------- novo pedido ---------- */
function novoPedido(tipo,empId){
 const emps=[...D.empenhos].sort((a,b)=>(b.data||'').localeCompare(a.data||''));
 $('mbox').innerHTML=`<h2 style="margin:0 0 4px;font-size:17px">${tipo==='venda'?'Novo pedido de venda':'Novo pedido de compra'}</h2>
 <div class="form"><label class="full">A partir do empenho<select id="ppE"><option value="">— em branco —</option>${emps.map(e=>`<option value="${e._id}" ${e._id===empId?'selected':''}>${esc(e.num)} · ${esc(org(e.org))} · ${brl(empValor(e))}</option>`).join('')}</select></label>
 ${tipo==='compra'?'<label class="full">Fornecedor<input id="ppF" placeholder="ex.: distribuidor ou fabricante"></label><label class="full">Contato do fornecedor<input id="ppC" placeholder="e-mail ou telefone"></label>':`<label class="full">Cliente (órgão)<select id="ppO">${Object.entries(D.orgs).sort((a,b)=>a[1].nome.localeCompare(b[1].nome)).map(([k,o])=>`<option value="${k}">${esc(o.nome)}</option>`).join('')}</select></label>`}</div>
 <div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn sec" onclick="$('modal').classList.remove('on')">Cancelar</button><button class="btn" id="ppOk">Criar</button></div>`;
 $('modal').classList.add('on');
 const sync=()=>{const e=D.empenhos.find(x=>x._id===$('ppE').value);if(e&&$('ppO'))$('ppO').value=e.org};$('ppE').onchange=sync;sync();
 $('ppOk').onclick=async()=>{
  const e=D.empenhos.find(x=>x._id===$('ppE').value);
  const ata=e&&e.linhas.find(l=>l.item)?ATA[ITEM[e.linhas.find(l=>l.item).item].ata]:null;
  const cab={tipo,data:D.hoje,empenho_id:e?e._id:null,status:'Aberto',etapas:{}};
  if(tipo==='venda'){Object.assign(cab,{orgao_id:$('ppO').value,forma_pagamento:'Transferência Bancária',prazo_dias:30,vendedor:E('vendedor')||null,
   observacoes:e?`Nº Empenho: ${e.num}${ata?` (Referência: ${ata.pe} · ${ata.num})`:''}`:null})}
  else Object.assign(cab,{fornecedor:$('ppF').value.trim()||null,contato:$('ppC').value.trim()||null,orgao_id:e?e.org:null,forma_pagamento:'Boleto bancário',prazo_dias:30,
   observacoes:e?`Para atender o empenho ${e.num} – ${org(e.org)}`:null});
  const itens=e?e.linhas.map(l=>({descricao:l.desc,unidade:l.item&&ITEM[l.item]?ITEM[l.item].unid:'UND',qtd:l.q,valor_unit:tipo==='venda'?l.pu:null,marca:''})):[];
  $('ppOk').disabled=true;
  try{const p=await salvarDoc('pedidos','pedido_itens','pedido_id',null,cab,itens);$('modal').classList.remove('on');state.propTab=tipo;if(state.page!=='prop')go('prop');else prop();abrirPedido(p.id)}catch(err){$('ppOk').disabled=false}
 };
}

/* ---------- gravação (cabeçalho + itens) ---------- */
async function salvarDoc(tab,tabItens,fk,id,cab,itens){
 let reg;
 if(id){const {data,error}=await sb.from(tab).update(cab).eq('id',id).select();if(error){toast('Não salvou: '+error.message);throw error}reg=data[0];
  const del=await sb.from(tabItens).delete().eq(fk,id);if(del.error){toast('Não salvou os itens: '+del.error.message);throw del.error}}
 else{const r=await insere(tab,[cab]);reg=r[0]}
 const linhas=itens.map((it,k)=>({[fk]:reg.id,ordem:k+1,...it}));
 const salvos=linhas.length?await insere(tabItens,linhas):[];
 const obj={...reg,itens:salvos.sort((a,b)=>a.ordem-b.ordem).map(normItem)};
 const lista=tab==='propostas'?D.propostas:D.pedidos;const i=lista.findIndex(x=>x.id===reg.id);if(i>=0)lista[i]=obj;else lista.push(obj);
 return obj;
}

/* ---------- editor de proposta ---------- */
function abrirProposta(id){
 const p=structuredClone(D.propostas.find(x=>x.id===id));const ed=podeEditar();
 const desenha=()=>{
  $('drawer').innerHTML=`<button class="x" onclick="closeD()">Fechar ✕</button>
  <h1>${p.tipo==='ajustada'?'Proposta ajustada':'Orçamento'} nº ${numDoc(p)}</h1>
  <div class="meta"><div>${pillSt(p.status)}</div><div><span>Valor global:</span> <b>${brl(totalItens(p.itens))}</b></div>${p.licitacao_id&&L(p.licitacao_id)?`<div><span>Licitação:</span> ${esc(L(p.licitacao_id).org)} · ${dtf(L(p.licitacao_id).data)}</div>`:''}</div>
  <div class="card"><div class="form" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
   <label class="full">Destinatário (órgão)<input data-h="destinatario" value="${esc(p.destinatario||'')}"></label>
   <label>${p.tipo==='ajustada'?'Edital nº':'Referência (pedido de cotação)'}<input data-h="edital" value="${esc(p.edital||'')}"></label>
   <label>Data<input type="date" data-h="data" value="${p.data||D.hoje}"></label>
   <label>Situação<select data-h="status">${STP.map(s=>`<option ${s===p.status?'selected':''}>${s}</option>`).join('')}</select></label>
   <label class="full">Objeto<input data-h="objeto" value="${esc(p.objeto||'')}"></label>
   <label>Validade (dias)<input type="number" data-h="validade_dias" value="${p.validade_dias??''}"></label>
   <label class="full" style="grid-column:span 2">Prazo de entrega<input data-h="prazo_entrega" value="${esc(p.prazo_entrega||'')}"></label>
   <label class="full">Observações (saem no documento)<textarea data-h="observacoes" rows="2">${esc(p.observacoes||'')}</textarea></label>
  </div></div>
  ${editorItens(p.itens,'proposta')}
  <div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">${ed?'<button class="btn" id="dSave">Salvar</button>':''}
   <span style="flex:1"></span><button class="btn sec" id="dPdf">PDF</button><button class="btn sec" id="dDoc">Word</button><button class="btn sec" id="dXls">Excel</button>${ed?'<button class="btn sec" id="dDup">Duplicar</button><button class="btn sec" id="dDel" style="color:var(--bad)">Excluir</button>':''}</div>
  ${!E('banco')||!E('rep_nome')?`<div class="res" style="background:var(--warnb)">Faltam dados da empresa (banco, conta, representante legal). Preencha em <b>Propostas e pedidos → Dados da empresa</b> para saírem no documento.</div>`:''}`;
  openD();ligaEditor(p,desenha,'proposta');
  const lerCab=()=>{document.querySelectorAll('#drawer [data-h]').forEach(i=>{const k=i.dataset.h;p[k]=k==='validade_dias'?(i.value===''?null:+i.value):(i.value===''&&k==='data'?D.hoje:i.value)})};
  if($('dSave'))$('dSave').onclick=async()=>{lerCab();await salvarProposta(p);toast('Proposta salva');desenha();if(state.page==='prop')listaRef()};
  $('dPdf').onclick=()=>{lerCab();gerarPDF(htmlProposta(p),`Proposta ${numDoc(p).replace('/','-')}`)};
  $('dDoc').onclick=()=>{lerCab();baixarWord(htmlProposta(p,true),nomeArq(p,'Proposta')+'.doc')};
  $('dXls').onclick=()=>{lerCab();xlsProposta(p)};
  if($('dDup'))$('dDup').onclick=async()=>{lerCab();const {id:_,numero:__,itens,criado_em,criado_por,...cab}=p;const n=await salvarDoc('propostas','proposta_itens','proposta_id',null,{...cab,status:'Rascunho',data:D.hoje},itens.map(({id,proposta_id,ordem,...r})=>r));toast('Cópia criada: nº '+numDoc(n));abrirProposta(n.id);listaRef()};
  if($('dDel'))$('dDel').onclick=async()=>{if(!confirm('Excluir a proposta nº '+numDoc(p)+'?'))return;const {error}=await sb.from('propostas').delete().eq('id',p.id);if(error){toast(error.message);return}D.propostas=D.propostas.filter(x=>x.id!==p.id);closeD();listaRef();toast('Proposta excluída')};
 };
 desenha();
}
function listaRef(){if(state.page==='prop')prop()}
async function salvarProposta(p){const {id,numero,itens,criado_em,criado_por,...cab}=p;await salvarDoc('propostas','proposta_itens','proposta_id',id,cab,itens.map(({id,proposta_id,ordem,...r})=>r))}
function nomeArq(p,t){return `${t} ${numDoc(p).replace('/','-')} - ${(p.destinatario||org(p.orgao_id)||p.fornecedor||'').replace(/[^\wÀ-ú .-]+/g,' ').trim().slice(0,50)}`}

/* tabela de itens editável (proposta e pedidos) */
function editorItens(itens,modo){
 const ed=podeEditar();
 const cols=modo==='proposta'?[['item','Item',55],['descricao','Descrição',0],['marca','Marca',110],['anvisa','ANVISA',110],['unidade','Und.',60],['qtd','Qtd',110],['valor_unit','V. unitário',110]]
  :modo==='venda'?[['codigo','Código',70],['descricao','Descrição',0],['unidade','Apres.',60],['marca','Marca',100],['qtd','Qtd',105],['valor_unit','Vl. unit.',100],['lote','Lote',90],['validade','Validade',125]]
  :[['codigo','Código',70],['descricao','Descrição',0],['unidade','Und.',60],['marca','Marca',100],['qtd','Qtd',105],['valor_unit','Custo unit.',100]];
 return `<div class="card"><h2>Itens <span class="c">${itens.length} · total ${brl(totalItens(itens))}</span></h2><div style="overflow-x:auto"><table class="cot" id="edT"><thead><tr>${cols.map(c=>`<th${c[2]?` style="width:${c[2]}px"`:''}>${c[1]}</th>`).join('')}<th class="num">Total</th>${ed?'<th></th>':''}</tr></thead><tbody>
 ${itens.map((it,i)=>`<tr data-i="${i}">${cols.map(([k])=>`<td>${k==='descricao'?`<textarea rows="2" data-k="${k}" ${ed?'':'disabled'} style="width:100%;min-width:240px;font-size:13px">${esc(it[k]??'')}</textarea>`:`<input data-k="${k}" ${['qtd','valor_unit'].includes(k)?'type="number" step="any"':k==='validade'?'type="date"':''} value="${esc(it[k]??'')}" ${ed?'':'disabled'}>`}</td>`).join('')}<td class="num tt">${brl((+it.qtd||0)*(+it.valor_unit||0))}</td>${ed?`<td><button class="btn sec" style="padding:3px 8px" data-rm="${i}">✕</button></td>`:''}</tr>`).join('')||`<tr><td colspan="${cols.length+2}" class="empty">Nenhum item.</td></tr>`}
 </tbody></table></div>${ed?'<div style="margin-top:10px"><button class="btn sec" id="edAdd">+ Adicionar item</button></div>':''}</div>`;
}
function ligaEditor(p,desenha){
 document.querySelectorAll('#edT [data-k]').forEach(inp=>inp.oninput=()=>{const tr=inp.closest('tr'),it=p.itens[+tr.dataset.i],k=inp.dataset.k;
  it[k]=['qtd','valor_unit'].includes(k)?(inp.value===''?null:+inp.value):(inp.value||null);tr.querySelector('.tt').textContent=brl((+it.qtd||0)*(+it.valor_unit||0))});
 document.querySelectorAll('#edT [data-rm]').forEach(b=>b.onclick=()=>{p.itens.splice(+b.dataset.rm,1);desenha()});
 if($('edAdd'))$('edAdd').onclick=()=>{p.itens.push({item:String(p.itens.length+1),descricao:'',qtd:1,valor_unit:null,unidade:'UND'});desenha()};
}

/* ---------- editor de pedido ---------- */
function abrirPedido(id){
 const p=structuredClone(D.pedidos.find(x=>x.id===id));p.etapas=p.etapas||{};const ed=podeEditar();const venda=p.tipo==='venda';
 const o=D.orgs[p.orgao_id]||{contatos:{}};
 const desenha=()=>{
  const e=D.empenhos.find(x=>x._id===p.empenho_id);
  $('drawer').innerHTML=`<button class="x" onclick="closeD()">Fechar ✕</button>
  <h1>${venda?'Pedido de venda':'Pedido de compra'} nº ${String(p.numero).padStart(3,'0')}</h1>
  <div class="meta"><div>${pillSt(p.status)}</div><div><span>Total:</span> <b>${brl(totalItens(p.itens))}</b></div>${e?`<div><span>Empenho:</span> ${esc(e.num)} · ${esc(org(e.org))}</div>`:''}</div>
  <div class="card"><div class="form" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
   ${venda?`<label class="full">Cliente<select data-h="orgao_id">${Object.entries(D.orgs).sort((a,b)=>a[1].nome.localeCompare(b[1].nome)).map(([k,x])=>`<option value="${k}" ${k===p.orgao_id?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></label>
    <label>CNPJ do cliente<input id="cliC" value="${esc(o.contatos.cnpj||'')}"></label><label class="full" style="grid-column:span 2">Endereço do cliente<input id="cliE" value="${esc(o.contatos.endereco||'')}"></label>`
   :`<label class="full" style="grid-column:span 2">Fornecedor<input data-h="fornecedor" value="${esc(p.fornecedor||'')}"></label><label>Contato<input data-h="contato" value="${esc(p.contato||'')}"></label>`}
   <label>Data<input type="date" data-h="data" value="${p.data||D.hoje}"></label>
   <label>Forma de pagamento<input data-h="forma_pagamento" value="${esc(p.forma_pagamento||'')}"></label>
   <label>Prazo (dias)<input type="number" data-h="prazo_dias" value="${p.prazo_dias??''}"></label>
   ${venda?`<label>Vendedor<input data-h="vendedor" value="${esc(p.vendedor||'')}"></label>`:''}
   <label>Situação<select data-h="status">${(venda?STV:STCP).map(s=>`<option ${s===p.status?'selected':''}>${s}</option>`).join('')}</select></label>
   <label class="full">Observações<textarea data-h="observacoes" rows="2">${esc(p.observacoes||'')}</textarea></label>
  </div></div>
  ${editorItens(p.itens,venda?'venda':'compra')}
  ${venda?`<div class="card"><h2>Separação e faturamento</h2><div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px">${ETAPAS.map(([k,t])=>{const x=p.etapas[k];return `<div class="kpi" style="padding:10px"><div class="l">${t}</div>${x?`<div><b>${esc(x.por)}</b></div><div class="small">${new Date(x.em).toLocaleString('pt-BR')}</div>`:(ed?`<button class="btn sec" style="margin-top:6px" data-et="${k}">Marcar</button>`:'<div class="small">—</div>')}</div>`}).join('')}</div></div>`:''}
  <div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">${ed?'<button class="btn" id="dSave">Salvar</button>':''}<span style="flex:1"></span>
   <button class="btn sec" id="dPdf">PDF</button><button class="btn sec" id="dDoc">Word</button><button class="btn sec" id="dXls">Excel</button>${ed?'<button class="btn sec" id="dDel" style="color:var(--bad)">Excluir</button>':''}</div>`;
  openD();ligaEditor(p,desenha);
  const lerCab=()=>{document.querySelectorAll('#drawer [data-h]').forEach(i=>{const k=i.dataset.h;p[k]=k==='prazo_dias'?(i.value===''?null:+i.value):(i.value||null)});if(!p.data)p.data=D.hoje;
   if(venda){const oo=D.orgs[p.orgao_id];if(oo){oo.contatos={...oo.contatos,cnpj:$('cliC').value.trim(),endereco:$('cliE').value.trim()}}}};
  const salvar=async()=>{lerCab();const {id,numero,itens,criado_em,criado_por,...cab}=p;await salvarDoc('pedidos','pedido_itens','pedido_id',id,cab,itens.map(({id,pedido_id,ordem,...r})=>({...r,validade:r.validade||null})));
   if(venda&&D.orgs[p.orgao_id])await grava('orgaos',p.orgao_id,{contatos:D.orgs[p.orgao_id].contatos})};
  if($('dSave'))$('dSave').onclick=async()=>{await salvar();toast('Pedido salvo');desenha();listaRef()};
  document.querySelectorAll('[data-et]').forEach(b=>b.onclick=async()=>{p.etapas[b.dataset.et]={por:USER.nome,em:new Date().toISOString()};const ult=ETAPAS.filter(([k])=>p.etapas[k]).pop();
   p.status={separado:'Separado',conferido:'Conferido',liberado:'Liberado',faturado:'Faturado'}[ult[0]];await salvar();toast('Etapa registrada');desenha();listaRef()});
  $('dPdf').onclick=()=>{lerCab();gerarPDF(venda?htmlPedidoVenda(p):htmlPedidoCompra(p),`Pedido ${p.numero}`)};
  $('dDoc').onclick=()=>{lerCab();baixarWord(venda?htmlPedidoVenda(p,true):htmlPedidoCompra(p,true),`${venda?'Pedido de venda':'Pedido de compra'} ${String(p.numero).padStart(3,'0')}.doc`)};
  $('dXls').onclick=()=>{lerCab();xlsPedido(p)};
  if($('dDel'))$('dDel').onclick=async()=>{if(!confirm('Excluir o pedido nº '+p.numero+'?'))return;const {error}=await sb.from('pedidos').delete().eq('id',p.id);if(error){toast(error.message);return}D.pedidos=D.pedidos.filter(x=>x.id!==p.id);closeD();listaRef();toast('Pedido excluído')};
 };
 desenha();
}

/* ================= Documentos (HTML para PDF e Word) ================= */
const CSSDOC=`@page{size:A4;margin:12mm 14mm 14mm}
body{font:10.5pt/1.4 Calibri,Arial,sans-serif;color:#111;margin:0}
.pg{width:100%;border-collapse:collapse}.pg>thead td,.pg>tfoot td{padding:0}
.cab{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #b9a77a;padding-bottom:6px;margin-bottom:14px}
.cab .t{font-size:10pt;color:#333}.cab img{height:52px}
.rod{border-top:1px solid #b9a77a;margin-top:12px;padding-top:5px;font-size:8.5pt;color:#555;display:flex;justify-content:space-between}
h2{font-size:12pt;text-align:center;margin:16px 0 10px;letter-spacing:.5px}
.dest{font-weight:bold;line-height:1.5;margin-bottom:6px}
.sec{font-weight:bold;margin:14px 0 4px}
table.it{width:100%;border-collapse:collapse;margin:10px 0;font-size:9pt}
table.it th,table.it td{border:1px solid #777;padding:4px 5px;vertical-align:middle}
table.it th{background:#efe9da;text-align:center}
table.it td.c{text-align:center}table.it td.n{text-align:right;white-space:nowrap}
table.it tr{page-break-inside:avoid}
.tot td{font-weight:bold;background:#f6f3ea}
.ass{margin-top:40px;text-align:center}.ass .l{border-top:1px solid #111;width:280px;margin:0 auto 4px}
ol{margin:4px 0 0 18px;padding:0}li{margin-bottom:3px;text-align:justify}
.box{border:1px solid #777;padding:6px 8px;margin-bottom:8px}
.sig{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:40px;text-align:center;font-size:9pt}.sig div{border-top:1px solid #111;padding-top:3px}
p{margin:4px 0;text-align:justify}`;
function cabRod(word){
 const cab=`<div class="cab"><div class="t"><b>${esc(E('fantasia')||'MED ESTETIC')}</b><br>CNPJ ${esc(E('cnpj'))}</div><img src="${word?LOGO_URL:(LOGO_DATA||LOGO_URL)}" alt="Med Estetic"></div>`;
 const rod=`<div class="rod"><span>${esc(E('email'))}</span><span>${esc(E('telefone'))}</span><span>${esc(E('endereco_curto')||E('endereco'))}</span></div>`;
 return {cab,rod};
}
function doc(titulo,corpo,word){
 const {cab,rod}=cabRod(word);
 const inner=word?`${cab}${corpo}${rod}`:`<table class="pg"><thead><tr><td>${cab}</td></tr></thead><tfoot><tr><td>${rod}</td></tr></tfoot><tbody><tr><td>${corpo}</td></tr></tbody></table>`;
 return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSSDOC}</style></head><body>${inner}</body></html>`;
}
function dataExtenso(d){return new Date((d||D.hoje)+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'})}
function htmlProposta(p,word){
 const tot=totalItens(p.itens),aj=p.tipo==='ajustada',dest=p.destinatario||org(p.orgao_id)||'';
 const linhas=p.itens.map(i=>`<tr><td class="c">${esc(i.item||'')}</td><td>${esc(i.descricao||'')}</td><td class="c">${esc(i.marca||'')}</td><td class="c">${esc(i.anvisa||'')}</td><td class="c">${esc(i.unidade||'')}</td><td class="c">${nf(i.qtd)}</td><td class="n">R$ ${nf4(i.valor_unit)}</td><td class="n">${brl((+i.qtd||0)*(+i.valor_unit||0))}</td></tr>`).join('');
 const corpo=`<div class="dest">${/^(prefeitura|universidade|empresa|fundação|fundacao|secretaria|câmara)/i.test(dest)?'À':'AO'}<br>${esc(dest.toUpperCase())}<br>${aj?'EDITAL Nº ':'REFERÊNCIA: '}${esc(p.edital||'')}<br>${aj?'A/C COMISSÃO PERMANENTE DE LICITAÇÕES':'A/C SETOR DE COMPRAS'}</div>
 <h2>${aj?'PROPOSTA COMERCIAL':'PROPOSTA DE PREÇOS / ORÇAMENTO'}${aj?'':' Nº '+numDoc(p)}</h2>
 ${p.objeto?`<p><b>OBJETO:</b> ${esc(p.objeto)}</p>`:''}
 <div class="sec">IDENTIFICAÇÃO DO ${aj?'LICITANTE':'FORNECEDOR'}</div>
 <p>Razão Social: ${esc(E('razao'))} · CNPJ: ${esc(E('cnpj'))}<br>Endereço: ${esc(E('endereco'))}<br>Telefone: ${esc(E('telefone'))}<br>E-mail: ${esc((E('email')||'').toUpperCase())}</p>
 <p>${aj?'Apresentamos a nossa Proposta Comercial para fornecimento dos itens abaixo discriminados, que atendem à integralidade das especificações técnicas constantes no Termo de Referência, que integra o instrumento convocatório em epígrafe.':'Apresentamos nosso orçamento para fornecimento dos itens abaixo discriminados, conforme solicitado.'}</p>
 <table class="it"><thead><tr><th>ITEM</th><th>DESCRIÇÃO</th><th>MARCA</th><th>ANVISA</th><th>UND.</th><th>QTD</th><th>V. UNITÁRIO (R$)</th><th>V. TOTAL (R$)</th></tr></thead><tbody>${linhas}
 <tr class="tot"><td colspan="7" class="n">VALOR GLOBAL</td><td class="n">${brl(tot)}</td></tr></tbody></table>
 <p>No preço proposto acima estão inclusos todos os custos operacionais, encargos previdenciários, trabalhistas, tributários, comerciais e quaisquer outros que incidam direta ou indiretamente na execução do objeto.</p>
 <p><b>VALOR GLOBAL DA PROPOSTA: ${brl(tot)} (${extenso(tot)}).</b></p>
 <p><b>VALIDADE DA PROPOSTA:</b> ${p.validade_dias||E('validade_dias')||120} (${extenso(p.validade_dias||E('validade_dias')||120).replace(/ reais?$/,'')}) dias.</p>
 ${p.prazo_entrega?`<p><b>PRAZO DE ENTREGA:</b> ${esc(p.prazo_entrega)}</p>`:''}
 ${!aj&&E('pagamento')?`<p><b>CONDIÇÃO DE PAGAMENTO:</b> ${esc(E('pagamento'))}</p>`:''}
 ${p.observacoes?`<p>${esc(p.observacoes).replace(/\n/g,'<br>')}</p>`:''}
 <div class="sec">Dados para crédito em conta corrente:</div><p>Banco: ${esc(E('banco')||'________')} · Agência: ${esc(E('agencia')||'________')} · Conta Corrente: ${esc(E('conta')||'________')}</p>
 ${aj?`<div class="sec">Dados do responsável para assinatura do Contrato:</div><p>Nome: ${esc(E('rep_nome')||'________')} · ${esc(E('rep_cargo')||'Representante Legal')}${E('rep_cpf')?' · CPF: '+esc(E('rep_cpf')):''}</p>
 <p style="margin-top:10px">A empresa, por intermédio de seu representante legal abaixo identificado, para todos os efeitos legais e administrativos, sob as penas da lei, DECLARA:</p>
 <ol><li>Que se responsabiliza pelas transações efetuadas em seu nome, assumindo como firmes e verdadeiras suas propostas e lances, inclusive os atos praticados diretamente ou por seu representante, não cabendo à Administração ou à Plataforma de Licitações responsabilidade por eventuais danos decorrentes de uso indevido da senha do Sistema, ainda que por terceiros.</li>
 <li>Que concorda integralmente com as condições estipuladas na presente licitação e, se vencedora deste certame, se submeterá ao cumprimento de seus termos.</li>
 <li>Que não foi declarada inidônea nem se encontra suspensa ou impedida de licitar e contratar com a Administração Pública.</li>
 <li>Que não possui sócio, cotista ou dirigente, nem possui em seu quadro funcional ou irá contratar empregados com incompatibilidades com as autoridades contratantes ou ocupantes de cargos de direção, chefia ou assessoramento, membro da comissão de licitação, pregoeiro ou autoridade ligada à contratação.</li>
 <li>Que esta declaração possui validade enquanto perdurar o prazo de vigência/execução do instrumento contratual e que qualquer alteração nas condições aqui declaradas será imediatamente comunicada à Administração.</li></ol>`:''}
 <p style="text-align:right;margin-top:14px">${esc(E('cidade')||'Curitiba')}, ${dataExtenso(p.data)}.</p>
 <div class="ass"><div class="l"></div><b>${esc(E('razao'))}</b><br>CNPJ ${esc(E('cnpj'))}${E('rep_nome')?`<br>${esc(E('rep_nome'))} – ${esc(E('rep_cargo')||'Representante Legal')}`:''}</div>`;
 return doc((aj?'Proposta ':'Orçamento ')+numDoc(p),corpo,word);
}
function htmlPedidoVenda(p,word){
 const o=D.orgs[p.orgao_id]||{nome:'',contatos:{}},tot=totalItens(p.itens);
 const venc=p.prazo_dias!=null?isoLocal(new Date(new Date((p.data||D.hoje)+'T12:00:00').getTime()+p.prazo_dias*864e5)):null;
 const linhas=p.itens.map(i=>`<tr><td class="c">${esc(i.codigo||'')}</td><td>${esc(i.descricao||'')}${i.lote||i.validade?`<br><span style="font-size:8.5pt;color:#444">Lote: ${esc(i.lote||'—')} · Qtd.: ${nf(i.qtd)} · Validade: ${dtf(i.validade)}</span>`:''}</td><td class="c">${esc(i.unidade||'')}</td><td class="c">${esc(i.marca||'')}</td><td class="c">${nf(i.qtd)}</td><td class="n">${nf4(i.valor_unit)}</td><td class="n">${nf((+i.qtd||0)*(+i.valor_unit||0))}</td></tr>`).join('');
 const corpo=`<div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0;text-align:left">RESERVA DE PEDIDO</h2><b>Pedido Nº: ${p.numero}</b></div>
 <div class="box" style="margin-top:10px"><b>Cliente:</b> ${esc(o.nome)}<br>C.N.P.J: ${esc(o.contatos.cnpj||'—')}<br>${esc(o.contatos.endereco||'')}</div>
 <p><b>Data:</b> ${dtf(p.data)}</p>
 <table class="it"><thead><tr><th>Código</th><th>Descrição do Produto</th><th>Apres.</th><th>Marca</th><th>Qtd</th><th>Vl. Unit.</th><th>Vl. Total</th></tr></thead><tbody>${linhas}
 <tr class="tot"><td colspan="6" class="n">Valor Total do Pedido: R$</td><td class="n">${nf(tot)}</td></tr></tbody></table>
 ${p.observacoes?`<p><b>Obs. do Pedido:</b> ${esc(p.observacoes)}</p>`:''}
 <table class="it"><thead><tr><th>Parcela</th><th>Forma de pagamento</th><th>Dias</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody><tr><td class="c">1</td><td>${esc(p.forma_pagamento||'')}</td><td class="c">${p.prazo_dias??''}</td><td class="c">${dtf(venc)}</td><td class="n">${nf(tot)}</td></tr></tbody></table>
 <p>Local e data: ${esc((E('cidade')||'Curitiba').toUpperCase())}, ${dataExtenso(p.data)}</p><p>Vendedor: ${esc(p.vendedor||'')}</p>
 <div class="sig">${ETAPAS.map(([k,t])=>`<div>${p.etapas&&p.etapas[k]?esc(p.etapas[k].por)+'<br>':''}${t}</div>`).join('')}</div>`;
 return doc('Pedido de venda '+p.numero,corpo,word);
}
function htmlPedidoCompra(p,word){
 const tot=totalItens(p.itens),e=D.empenhos.find(x=>x._id===p.empenho_id);
 const linhas=p.itens.map((i,k)=>`<tr><td class="c">${k+1}</td><td class="c">${esc(i.codigo||'')}</td><td>${esc(i.descricao||'')}</td><td class="c">${esc(i.unidade||'')}</td><td class="c">${esc(i.marca||'')}</td><td class="c">${nf(i.qtd)}</td><td class="n">${i.valor_unit==null?'':'R$ '+nf4(i.valor_unit)}</td><td class="n">${i.valor_unit==null?'':brl((+i.qtd||0)*(+i.valor_unit||0))}</td></tr>`).join('');
 const corpo=`<h2>PEDIDO DE COMPRA Nº ${String(p.numero).padStart(3,'0')}/${String(p.data||D.hoje).slice(0,4)}</h2>
 <div class="box"><b>Fornecedor:</b> ${esc(p.fornecedor||'—')}${p.contato?' · '+esc(p.contato):''}</div>
 <div class="box"><b>Faturar para:</b> ${esc(E('razao'))} · CNPJ ${esc(E('cnpj'))}<br>${esc(E('endereco'))} · ${esc(E('telefone'))} · ${esc(E('email'))}</div>
 <p><b>Data:</b> ${dtf(p.data)}${e?` · <b>Para atender:</b> empenho ${esc(e.num)} – ${esc(org(e.org))}`:''}</p>
 <table class="it"><thead><tr><th>#</th><th>Código</th><th>Descrição</th><th>Und.</th><th>Marca</th><th>Qtd</th><th>Valor unit.</th><th>Total</th></tr></thead><tbody>${linhas}
 <tr class="tot"><td colspan="7" class="n">TOTAL DO PEDIDO</td><td class="n">${tot?brl(tot):'a confirmar'}</td></tr></tbody></table>
 <p><b>Condição de pagamento:</b> ${esc(p.forma_pagamento||'')}${p.prazo_dias!=null?' · '+p.prazo_dias+' dias':''}</p>
 ${p.observacoes?`<p><b>Observações:</b> ${esc(p.observacoes)}</p>`:''}
 <p>Favor confirmar o recebimento deste pedido, o prazo de entrega, o lote e a validade dos produtos.</p>
 <p style="text-align:right;margin-top:14px">${esc(E('cidade')||'Curitiba')}, ${dataExtenso(p.data)}.</p>
 <div class="ass"><div class="l"></div><b>${esc(E('razao'))}</b><br>${esc(USER.nome||'')}</div>`;
 return doc('Pedido de compra '+p.numero,corpo,word);
}
function gerarPDF(html,titulo){
 const w=window.open('','_blank');if(!w){toast('O navegador bloqueou a janela. Libere pop-ups para este site.');return}
 w.document.open();w.document.write(html.replace('</body>',`<script>document.title=${JSON.stringify(titulo)};const im=[...document.images];Promise.all(im.map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))).then(()=>setTimeout(()=>window.print(),250))<\/script></body>`));w.document.close();
 toast('Na janela de impressão, escolha "Salvar como PDF"');
}
function baixar(nome,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function baixarWord(html,nome){
 const h=html.replace('<html>','<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">').replace('.cab img{height:52px}','.cab img{height:52px;width:196px}');
 baixar(nome,new Blob(['﻿',h],{type:'application/msword'}));
}
function xlsProposta(p){
 if(typeof XLSX==='undefined'){toast('Leitor de Excel não carregou');return}
 const cab=[[E('razao')+' · CNPJ '+E('cnpj')],[(p.tipo==='ajustada'?'PROPOSTA COMERCIAL':'ORÇAMENTO')+' nº '+numDoc(p)],['Destinatário',p.destinatario||''],[p.tipo==='ajustada'?'Edital':'Referência',p.edital||''],['Objeto',p.objeto||''],['Data',dtf(p.data)],[],['Item','Descrição','Marca','ANVISA','Und.','Qtd','V. unitário (R$)','V. total (R$)']];
 const rows=p.itens.map(i=>[i.item,i.descricao,i.marca,i.anvisa,i.unidade,i.qtd,i.valor_unit,(+i.qtd||0)*(+i.valor_unit||0)]);
 const ws=XLSX.utils.aoa_to_sheet([...cab,...rows,[],['','','','','','','VALOR GLOBAL',totalItens(p.itens)],['Validade (dias)',p.validade_dias||''],['Prazo de entrega',p.prazo_entrega||'']]);
 ws['!cols']=[{wch:6},{wch:60},{wch:14},{wch:14},{wch:7},{wch:9},{wch:15},{wch:15}];
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Proposta');XLSX.writeFile(wb,nomeArq(p,'Proposta')+'.xlsx');
}
function xlsPedido(p){
 if(typeof XLSX==='undefined'){toast('Leitor de Excel não carregou');return}
 const venda=p.tipo==='venda';
 const cab=[[E('razao')+' · CNPJ '+E('cnpj')],[(venda?'RESERVA DE PEDIDO':'PEDIDO DE COMPRA')+' nº '+p.numero],[venda?'Cliente':'Fornecedor',venda?org(p.orgao_id):(p.fornecedor||'')],['Data',dtf(p.data)],['Observações',p.observacoes||''],[],venda?['Código','Descrição','Apres.','Marca','Qtd','Vl. unit.','Vl. total','Lote','Validade']:['Código','Descrição','Und.','Marca','Qtd','Custo unit.','Total']];
 const rows=p.itens.map(i=>venda?[i.codigo,i.descricao,i.unidade,i.marca,i.qtd,i.valor_unit,(+i.qtd||0)*(+i.valor_unit||0),i.lote,i.validade]:[i.codigo,i.descricao,i.unidade,i.marca,i.qtd,i.valor_unit,(+i.qtd||0)*(+i.valor_unit||0)]);
 const ws=XLSX.utils.aoa_to_sheet([...cab,...rows,[],['','','','','','TOTAL',totalItens(p.itens)]]);ws['!cols']=[{wch:8},{wch:55},{wch:8},{wch:14},{wch:9},{wch:12},{wch:13},{wch:12},{wch:12}];
 const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Pedido');XLSX.writeFile(wb,`${venda?'Pedido de venda':'Pedido de compra'} ${String(p.numero).padStart(3,'0')}.xlsx`);
}
