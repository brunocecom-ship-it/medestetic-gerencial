/* ================= IMPORTAR ARQUIVOS (empenhos, atas, planilhas) ================= */
let IMP=[];               // fila de arquivos lidos, aguardando conferência
let _pdfjs=null;
async function pdfLib(){
 if(_pdfjs)return _pdfjs;
 await new Promise((ok,erro)=>{const s=document.createElement('script');s.src='lib/pdf.min.js';s.onload=ok;s.onerror=()=>erro(new Error('não carregou o leitor de PDF'));document.head.appendChild(s)});
 window.pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';return _pdfjs=window.pdfjsLib;
}
const orgLista=()=>Object.entries(D.orgs).map(([id,o])=>({id,nome:o.nome,apelidos:o.alias||[],contatos:o.contatos||{}}));
const atasDoOrg=o=>D.atas.filter(a=>a.org===o);
const numSo=s=>String(s||'').replace(/\D/g,'').replace(/^0+/,'');

function imp(){
 $('main').innerHTML=`<h1>Importar arquivos</h1><p class="sub">Solte notas de empenho, autorizações de fornecimento, atas (PDF) ou planilhas. O sistema lê o arquivo, preenche os campos e você confere antes de gravar. O arquivo fica anexado ao registro.</p>
 <div class="drop" id="drop"><b>Solte os arquivos aqui</b>PDF ou Excel · vários de uma vez · ou <a href="#" id="impEsc">escolha no computador</a><input type="file" id="impFile" multiple accept=".pdf,.xlsx,.xls,.csv" style="display:none"></div>
 <div id="impFila" style="margin-top:16px"></div>`;
 const dr=$('drop');
 dr.ondragover=e=>{e.preventDefault();dr.classList.add('hover')};dr.ondragleave=()=>dr.classList.remove('hover');
 dr.ondrop=e=>{e.preventDefault();dr.classList.remove('hover');receber([...e.dataTransfer.files])};
 $('impEsc').onclick=e=>{e.preventDefault();$('impFile').click()};$('impFile').onchange=e=>{receber([...e.target.files]);e.target.value=''};
 desenhaFila();
}

async function receber(files){
 if(!podeEditar()){toast('Seu acesso não permite importar');return}
 for(const f of files){
  const reg={k:Date.now()+Math.random(),file:f,status:'lendo'};IMP.unshift(reg);desenhaFila();
  try{await lerArquivo(reg)}catch(err){reg.status='erro';reg.erro=String(err.message||err)}
  desenhaFila();
 }
}

async function lerArquivo(reg){
 const f=reg.file,n=f.name.toLowerCase();
 if(/\.(xlsx|xls|csv)$/.test(n)){
  const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:null});const p=Leitor.lerPlanilha(rows);
  const tipo=/empenho|\bne\b|af\b/.test(n)?'empenho':'ata';
  reg.r={tipo,itens:p.itens,cnpjs:[],datas:[],legivel:true,planilha:true};
  if(!p.itens.length){reg.status='erro';reg.erro='Não achei na planilha uma linha de cabeçalho com descrição e quantidade.';return}
 }else if(/\.pdf$/.test(n)){
  const lib=await pdfLib();const {texto}=await Leitor.textoPDF(new Uint8Array(await f.arrayBuffer()),lib);
  reg.texto=texto;reg.r=Leitor.ler(texto);
 }else{reg.status='erro';reg.erro='Tipo de arquivo não suportado (use PDF ou Excel).';return}
 if(!reg.r.legivel&&/empenho|\bne\b|\baf\b|nota/.test(n))reg.r.tipo='empenho';
 prepara(reg);reg.status=reg.r.legivel?'conferir':'escaneado';
}

/* monta o rascunho editável a partir do que foi lido */
function prepara(reg){
 const r=reg.r;const org=reg.texto?Leitor.casaOrgao(r,orgLista(),reg.texto):null;
 const d={tipo:r.tipo,orgao:org?org.id:'',orgPor:org?org.por:'',numero:r.numero||'',data:r.data||D.hoje,prazo:'',pregao:r.pregao||'',objeto:r.objeto||'',vigencia:r.vigencia||'',
  vigMeses:r.vigencia_meses||null,situacao:'Vigente',ata:'',itens:(r.itens||[]).map(i=>({...i}))};
 if(d.tipo==='ata'&&!d.vigencia&&d.vigMeses){/* sem data de assinatura confiável: deixa em branco para conferir */}
 if(!d.orgao&&d.numero){const e=d.tipo==='empenho'?D.empenhos.find(e=>numSo(e.num)===numSo(d.numero)):null;if(e){d.orgao=e.org;d.orgPor='nº já cadastrado'}}
 reg.d=d;achaAta(reg);
}
function achaAta(reg){const d=reg.d;if(d.tipo!=='empenho'||!d.orgao)return;
 const alvo=numSo((reg.r.ata||'').split('/')[0]);
 const cand=atasDoOrg(d.orgao);let a=null;
 if(alvo)a=cand.find(x=>numSo(String(x.num).split('/')[0].replace(/^\D+/,''))===alvo);
 if(!a){ // a ata cujos itens batem mais com os preços do empenho
  let best=null;for(const x of cand){const s=d.itens.filter(i=>x.itens.some(t=>Math.abs(t.pu-i.valor_unit)<0.0051)).length;if(s&&(!best||s>best.s))best={s,a:x}}a=best&&best.a}
 d.ata=a?a.id:'';casaItensEmp(d);
}
function casaItensEmp(d){const a=d.ata&&ATA[d.ata];if(!a){d.itens.forEach(i=>i.ata_item_id='');return}
 const its=a.itens.map(t=>({id:t.id,item:t.n,produto:t.desc,valor_unit:t.pu}));
 d.itens=Leitor.casaItens(d.itens,its)}

function desenhaFila(){
 const box=$('impFila');if(!box)return;
 if(!IMP.length){box.innerHTML=`<div class="card"><div class="empty">Nenhum arquivo ainda. Experimente uma nota de empenho em PDF.</div></div>`;return}
 box.innerHTML=IMP.map(cardImp).join('');
 IMP.forEach(ligaImp);
}

function cardImp(reg){
 const nome=esc(reg.file.name),kb=(reg.file.size/1024).toFixed(0)+' KB';
 const topo=(pill,extra='')=>`<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;margin-bottom:10px"><div><b>${nome}</b> <span class="small">${kb}</span> ${pill}</div><div>${extra}<button class="btn sec" data-imp-x="${reg.k}">Descartar</button></div></div>`;
 if(reg.status==='lendo')return `<div class="card">${topo('<span class="pill p-info">lendo…</span>')}</div>`;
 if(reg.status==='erro')return `<div class="card">${topo('<span class="pill p-bad">não deu</span>')}<div class="small">${esc(reg.erro||'')}</div></div>`;
 if(reg.status==='gravado')return `<div class="card" style="opacity:.75">${topo('<span class="pill p-ok">gravado</span>')}<div class="small">${reg.msg||''}</div></div>`;
 const d=reg.d,emp=d.tipo==='empenho';
 const aviso=reg.status==='escaneado'?`<div class="res" style="background:var(--warnb);margin-bottom:10px">Este PDF é uma imagem escaneada: não tem texto para ler. Preencha os campos à mão; o arquivo será anexado ao registro.</div>`:'';
 const dup=duplicado(d);
 const orgs=Object.entries(D.orgs).sort((a,b)=>a[1].nome.localeCompare(b[1].nome));
 const optOrg=`<option value="">— escolha o órgão —</option>`+orgs.map(([id,o])=>`<option value="${id}" ${id===d.orgao?'selected':''}>${esc(o.nome)}</option>`).join('');
 const atasO=d.orgao?atasDoOrg(d.orgao):[];
 const optAta=`<option value="">— sem ata vinculada —</option>`+atasO.map(a=>`<option value="${a.id}" ${a.id===d.ata?'selected':''}>${esc(a.num)} · ${esc(a.pe)}${a.situacao&&a.situacao!=='Vigente'?' ('+esc(a.situacao)+')':''}</option>`).join('');
 const total=d.itens.reduce((s,i)=>s+(+i.qtd||0)*(+i.valor_unit||0),0);
 const lido=reg.r.valor?`<span class="small"> · valor no documento: <b>${brl(reg.r.valor)}</b>${Math.abs(reg.r.valor-total)>0.05&&d.itens.length?' <span class="pill p-warn">não bate com a soma dos itens</span>':''}</span>`:'';
 const ataItens=d.ata&&ATA[d.ata]?ATA[d.ata].itens:[];
 const linhas=d.itens.map((i,k)=>`<tr data-k="${k}">
   ${emp?'':`<td><input data-f="item" value="${esc(i.item||'')}" style="width:52px"></td>`}
   <td><textarea data-f="descricao" rows="2" style="width:100%;min-width:220px">${esc(i.descricao||'')}</textarea></td>
   ${emp?'':`<td><input data-f="unidade" value="${esc(i.unidade||'')}" style="width:64px"></td>`}
   <td><input data-f="qtd" type="number" step="any" value="${i.qtd??''}" style="width:96px"></td>
   <td><input data-f="valor_unit" type="number" step="any" value="${i.valor_unit??''}" style="width:96px"></td>
   <td class="num">${brl((+i.qtd||0)*(+i.valor_unit||0))}</td>
   ${emp?`<td><select data-f="ata_item_id" style="max-width:260px"><option value="">${d.ata?'— item não encontrado na ata —':'—'}</option>${ataItens.map(t=>`<option value="${t.id}" ${t.id===i.ata_item_id?'selected':''}>Item ${esc(t.n)} · ${esc(t.desc).slice(0,60)} · ${brl(t.pu)}</option>`).join('')}</select></td>`:''}
   <td><button class="btn sec" data-del="${k}" title="Tirar linha">×</button></td></tr>`).join('');
 const campos=emp?`
   <label>Nº do empenho<input data-c="numero" value="${esc(d.numero)}"></label>
   <label>Data<input data-c="data" type="date" value="${d.data||''}"></label>
   <label>Prazo de entrega<input data-c="prazo" type="date" value="${d.prazo||''}"></label>
   <label class="full">Ata vinculada<select data-c="ata">${optAta}</select></label>`:`
   <label>Nº da ata<input data-c="numero" value="${esc(d.numero)}" placeholder="Ata 123/2026"></label>
   <label>Pregão<input data-c="pregao" value="${esc(d.pregao)}"></label>
   <label>Vigência até<input data-c="vigencia" type="date" value="${d.vigencia||''}"></label>
   <label>Situação<select data-c="situacao">${['Vigente','Vigência a confirmar','Vencida'].map(s=>`<option ${s===d.situacao?'selected':''}>${s}</option>`).join('')}</select></label>
   <label class="full">Objeto<input data-c="objeto" value="${esc(d.objeto)}"></label>`;
 return `<div class="card" id="imp-${String(reg.k).replace('.','_')}">${topo(`<span class="pill ${emp?'p-info':'p-ok'}">${emp?'Empenho':'Ata'}</span>`,`<button class="btn" data-imp-ok="${reg.k}" ${podeGravar(d)?'':'disabled'}>Gravar</button> `)}
  ${aviso}${dup?`<div class="res" style="background:var(--badb);margin-bottom:10px">${dup}</div>`:''}
  <div class="form">
   <label>Tipo<select data-c="tipo"><option value="empenho" ${emp?'selected':''}>Empenho / AF</option><option value="ata" ${emp?'':'selected'}>Ata / contrato</option></select></label>
   <label class="full">Órgão ${d.orgPor?`<span class="small">(reconhecido pelo ${d.orgPor})</span>`:'<span class="small" style="color:var(--bad)">não reconhecido, escolha</span>'}<select data-c="orgao">${optOrg}</select></label>
   ${campos}
  </div>
  ${!emp&&d.vigMeses&&!d.vigencia?`<div class="small" style="margin:-4px 0 8px">O documento fala em vigência de ${d.vigMeses} meses a partir da assinatura/publicação: confira a data e preencha.</div>`:''}
  <h2 style="margin:14px 0 6px">Itens <span class="small">${d.itens.length} · total ${brl(total)}</span>${lido}</h2>
  ${emp&&d.ata?`<div class="small" style="margin-bottom:6px">Os itens foram casados com a ata pelo preço e pela descrição. Confira a coluna "Item da ata": é ela que abate o saldo.</div>`:''}
  <div style="overflow:auto"><table><thead><tr>${emp?'':'<th>Item</th>'}<th>Descrição</th>${emp?'':'<th>Unid.</th>'}<th>Qtd</th><th>V. unit.</th><th>Total</th>${emp?'<th>Item da ata</th>':''}<th></th></tr></thead><tbody>${linhas||`<tr><td colspan="8" class="empty">Nenhum item lido. Adicione à mão.</td></tr>`}</tbody></table></div>
  <div style="margin-top:8px"><button class="btn sec" data-add="1">+ Adicionar item</button></div>
 </div>`;
}

function podeGravar(d){return d.orgao&&d.numero.trim()&&d.itens.length&&d.itens.every(i=>(+i.qtd>0)&&(+i.valor_unit>=0)&&String(i.descricao||'').trim())&&!duplicado(d)}
function duplicado(d){if(!d.numero)return '';
 if(d.tipo==='empenho'){const e=D.empenhos.find(e=>numSo(e.num)===numSo(d.numero)&&(!d.orgao||e.org===d.orgao));return e?`Já existe o empenho <b>${esc(e.num)}</b> deste órgão no sistema. Abra-o em Empenhos em vez de importar de novo.`:''}
 const a=D.atas.find(a=>a.org===d.orgao&&numSo(a.num)===numSo(d.numero));return a?`Já existe a <b>${esc(a.num)}</b> deste órgão no sistema.`:''}

function ligaImp(reg){
 const c=document.getElementById('imp-'+String(reg.k).replace('.','_'));
 document.querySelectorAll(`[data-imp-x="${reg.k}"]`).forEach(b=>b.onclick=()=>{IMP=IMP.filter(x=>x!==reg);desenhaFila()});
 if(!c)return;const d=reg.d;
 c.querySelectorAll('[data-c]').forEach(el=>el.onchange=()=>{const k=el.dataset.c;d[k]=el.value;
  if(k==='orgao'){d.orgPor=d.orgao?'escolha':'';d.ata='';achaAta(reg)}
  if(k==='ata')casaItensEmp(d);
  if(k==='tipo'){d.ata='';if(d.tipo==='empenho')achaAta(reg)}
  desenhaFila()});
 c.querySelectorAll('[data-c]').forEach(el=>{if(el.tagName==='INPUT')el.oninput=()=>{d[el.dataset.c]=el.value;const b=c.querySelector('[data-imp-ok]');if(b)b.disabled=!podeGravar(d)}});
 c.querySelectorAll('tr[data-k]').forEach(tr=>{const i=d.itens[+tr.dataset.k];
  tr.querySelectorAll('[data-f]').forEach(el=>{const f=el.dataset.f;const upd=()=>{i[f]=['qtd','valor_unit'].includes(f)?(el.value===''?null:+el.value):el.value;const b=c.querySelector('[data-imp-ok]');if(b)b.disabled=!podeGravar(d)};
   el.oninput=upd;el.onchange=()=>{upd();if(['qtd','valor_unit','ata_item_id'].includes(f)){if(f==='ata_item_id'&&i.ata_item_id&&!String(i.descricao||'').trim())i.descricao=ITEM[i.ata_item_id].desc;desenhaFila()}}})});
 c.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{d.itens.splice(+b.dataset.del,1);desenhaFila()});
 c.querySelector('[data-add]').onclick=()=>{d.itens.push({item:String(d.itens.length+1),descricao:'',unidade:'UN',qtd:null,valor_unit:null,ata_item_id:''});desenhaFila()};
 const ok=c.querySelector('[data-imp-ok]');if(ok)ok.onclick=()=>gravarImp(reg,ok);
}

async function gravarImp(reg,btn){
 const d=reg.d;if(!podeGravar(d))return;btn.disabled=true;btn.textContent='Gravando…';
 try{
  if(d.tipo==='empenho'){
   const [e]=await insere('empenhos',[{numero:d.numero.trim(),orgao_id:d.orgao,data:d.data||null,prazo_entrega:d.prazo||null,entrega:'Pendente',fonte:'Importado: '+reg.file.name,recebido_em:D.hoje}]);
   try{await insere('empenho_itens',d.itens.map(i=>({empenho_id:e.id,ata_item_id:i.ata_item_id||null,descricao:String(i.descricao).trim(),qtd:+i.qtd,valor_unit:+i.valor_unit})),false)}
   catch(err){await sb.from('empenhos').delete().eq('id',e.id);throw err}
   try{await enviarDoc('empenho',e.id,reg.file)}catch(err){toast('Empenho gravado, mas o anexo falhou: '+err.message)}
   const semAta=d.itens.filter(i=>!i.ata_item_id).length;
   reg.msg=`Empenho <b>${esc(d.numero)}</b> gravado com ${d.itens.length} ${d.itens.length>1?'itens':'item'} e o PDF anexado.${semAta?` ${semAta} ${semAta>1?'itens ficaram':'item ficou'} sem item de ata: não abatem saldo.`:' Saldo da ata atualizado.'}`;
  }else{
   const base=(d.orgao+'-'+(numSo(d.numero.split('/')[0])||'X')).toUpperCase();let id=base,n=2;while(ATA[id])id=base+'-'+(n++);
   await insere('atas',[{id,numero:d.numero.trim(),orgao_id:d.orgao,pregao:d.pregao||null,objeto:d.objeto||null,vigencia:d.vigencia||null,situacao:d.vigencia?d.situacao:'Vigência a confirmar',documento:reg.file.name}],false);
   const usados=new Set();
   try{await insere('ata_itens',d.itens.map((i,k)=>{let iid=`${id}-${(i.item||k+1)}`.replace(/\s/g,'');while(usados.has(iid))iid+='b';usados.add(iid);
     return {id:iid,ata_id:id,item:i.item||String(k+1),produto:String(i.descricao).trim(),unidade:i.unidade||null,valor_unit:+i.valor_unit,qtd_contratada:+i.qtd}}),false)}
   catch(err){await sb.from('atas').delete().eq('id',id);throw err}
   try{await enviarDoc('ata',id,reg.file)}catch(err){toast('Ata gravada, mas o anexo falhou: '+err.message)}
   reg.msg=`<b>${esc(d.numero)}</b> gravada com ${d.itens.length} ${d.itens.length>1?'itens':'item'} e o PDF anexado. Já aparece em Atas e saldo.`;
  }
  await aprendeCnpj(reg);
  reg.status='gravado';await carregar();nav();toast('Gravado');
 }catch(err){btn.disabled=false;btn.textContent='Gravar';toast('Não gravou: '+(err.message||err))}
 desenhaFila();
}

/* guarda o CNPJ do órgão lido no documento, para reconhecer direto da próxima vez */
async function aprendeCnpj(reg){try{const d=reg.d,c=(reg.r.cnpjs||[])[0];if(!c||d.orgPor==='CNPJ')return;
 const o=D.orgs[d.orgao];if(!o||(o.contatos||{}).cnpj)return;
 const ja=Object.entries(D.orgs).some(([id,x])=>id!==d.orgao&&String((x.contatos||{}).cnpj||'').replace(/\D/g,'')===c);if(ja)return;
 const ct={...(o.contatos||{}),cnpj:c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5')};
 await grava('orgaos',d.orgao,{contatos:ct});o.contatos=ct}catch(e){}}
