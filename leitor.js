/* ============ Leitor de documentos (empenhos, atas, planilhas) ============
   Lê o texto do PDF no próprio navegador (pdf.js) e procura os campos de sempre.
   Funções puras: também rodam no Node para teste. */
(function(G){
const N=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();
const NOSSO_CNPJ='22109976000130';
const soDig=s=>(s||'').replace(/\D/g,'');
// "1.234,56" -> 1234.56 ; "1234.56" -> 1234.56 ; "6000,00" -> 6000
function num(t){if(t==null)return null;t=String(t).replace(/R\$\s*/,'').trim();if(!/\d/.test(t))return null;
 if(/,\d{1,5}$/.test(t))t=t.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(\.\d{3})+$/.test(t))t=t.replace(/\./g,'');
 const v=parseFloat(t);return isNaN(v)?null:v}
const NUMRE=/(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,5})?|\d+(?:,\d{1,5})?)(?![\d.]*\/)/g;

/* ---------- texto do PDF (pdf.js), em linhas, com espaços largos entre colunas ---------- */
async function textoPDF(buf,pdfjs){
 const doc=await pdfjs.getDocument({data:buf,isEvalSupported:false}).promise;const linhas=[];
 for(let p=1;p<=doc.numPages;p++){const pg=await doc.getPage(p);const tc=await pg.getTextContent();
  const its=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width,h:Math.abs(i.transform[3])||8}));
  its.sort((a,b)=>b.y-a.y||a.x-b.x);const rows=[];
  for(const it of its){const r=rows.find(r=>Math.abs(r.y-it.y)<=Math.max(2,it.h*0.35));if(r)r.it.push(it);else rows.push({y:it.y,it:[it]})}
  rows.sort((a,b)=>b.y-a.y);
  for(const r of rows){r.it.sort((a,b)=>a.x-b.x);let s='',fim=null;
   for(const it of r.it){if(fim!=null){const gap=it.x-fim;s+=gap>it.h*1.2?'   ':(gap>it.h*0.12?' ':'')}s+=it.s;fim=it.x+it.w}
   linhas.push(s.replace(/\s+$/,''))}
  linhas.push('\f')}
 return {texto:linhas.join('\n'),paginas:doc.numPages}}

/* ---------- itens: acha (valor unitário, total) e a quantidade que fecha a conta ---------- */
const toksDe=l=>[...l.matchAll(NUMRE)].map(m=>({t:m[0],i:m.index,f:m.index+m[0].length,v:num(m[0])}));
const ehDinheiro=t=>/,\d{2,4}$/.test(t.t.replace(/\s/g,''))||/R\$/.test(t.t);
function itensDoTexto(L,ini,fim){
 const out=[],usada=new Set();
 for(let i=ini;i<fim;i++){const l=L[i];if(/^\s*(total|valor total|subtotal|saldo|valor global|p[aá]gina)/i.test(l))continue;
  if(/valor (total|global)|perfazendo|importa(ndo)? em|\(.*reais/i.test(l))continue;
  const tk=toksDe(l);if(tk.length<2)continue;
  // total = último número em formato de dinheiro (pode sobrar uma marca/palavra depois)
  const t=tk[tk.length-1];if(usada.has(i))continue;
  if(!ehDinheiro(t)||!(t.v>0))continue;
  if(l.slice(t.f).trim().split(/\s+/).filter(Boolean).length>3)continue;
  const tol=Math.max(0.011,t.v*0.004);let q=null,ql=-1,qt=null,u=null;
  // 1) quantidade e unitário na mesma linha, em qualquer ordem (preferindo "R$" no unitário e qtd antes do unitário)
  let melhor=null;
  for(let x=0;x<tk.length-1;x++)for(let y=0;y<tk.length-1;y++){if(x===y)continue;const a=tk[x],b=tk[y];
   if(!(a.v>0&&b.v>0&&ehDinheiro(b)&&Math.abs(a.v*b.v-t.v)<=tol))continue;if(a.v===1&&b.v===t.v&&tk.length>3)continue;
   const sc=(/R\$/.test(b.t)?2:0)+(/R\$/.test(a.t)?-2:0)+(x<y?1:0)+(y===tk.length-2?0.5:0);if(!melhor||sc>melhor.sc)melhor={sc,a,b}}
  if(melhor){q=melhor.a.v;qt=melhor.a;u=melhor.b;ql=i}
  // 2) unitário na linha, quantidade numa linha vizinha (célula quebrada)
  if(q==null){const us=tk.slice(0,-1).filter(ehDinheiro);u=us[us.length-1];if(!u||!(u.v>0)||t.v<u.v*0.999)continue;
   const viz=[];for(let d=1;d<=16;d++){viz.push(i-d);if(d<=8)viz.push(i+d)}
   for(const j of viz){if(j<ini||j>=fim||usada.has(j))continue;for(const c of toksDe(L[j])){if(c.v>0&&Math.abs(c.v*u.v-t.v)<=tol){q=c.v;ql=j;qt=c;break}}if(q!=null)break}
   if(q==null){if(Math.abs(u.v-t.v)<=tol){q=1;ql=i;qt=null}else continue}}
  // descrição: do começo da linha da quantidade até antes do unitário
  const qLinha=ql;
  const j0=Math.min(qLinha??i,i),j1=Math.max(qLinha??i,i);
  let partes=[];for(let j=j0;j<=j1;j++){let s=L[j];if(j===i){s=s.slice(0,t.i);if(u&&u.i<s.length)s=s.slice(0,u.i)+' '+s.slice(u.f)}if(j===qLinha&&qt){const k=s.indexOf(qt.t);if(k>=0)s=s.slice(0,k)+' '+s.slice(k+qt.t.length)}partes.push(s);usada.add(j)}
  let txt=partes.join(' ');
  let item=null;const m=txt.match(/^\s*(?:LOTE:?\s*\d+\s*[-–]?\s*)?(\d{1,4})(?=\s|[A-Za-z])/);if(m&&!/^\s*\d{1,4}[.,]\d/.test(txt)){item=m[1];txt=txt.slice(m[0].length)}
  const ic=txt.match(/Item compra:\s*0*(\d+)\s*-\s*/i);if(ic){item=ic[1];txt=txt.slice(ic.index+ic[0].length)}
  out.push({linha:j0,qtd:q,valor_unit:u.v,txt,item})}
 return out}

function limpaDesc(s){return (s||'').replace(/R\$/g,' ').replace(/\b\d{2}\/\d{2}\/\d{4}\b/g,' ').replace(/\b(Inclus[aã]o|Refor[cç]o|Anula[cç][aã]o)\b/gi,' ').replace(/\s{2,}/g,' ').replace(/^[\s\-–:;.,]+|[\s\-–:;.,]+$/g,'').trim()}
const UNID=/\b(UN|UND|UNID|UNIDADE|CX|CAIXA|FR|FRASCO|PCT|PACOTE|RL|ROL|ROLO|PC|PCA|PECA|AMP|AMPOLA|TB|TUBO|GL|GALAO|KG|LT|L|M|METRO|PAR|KIT|JG|JOGO|ENV|ENVELOPE|BL|BOLSA|CJ|CONJUNTO)\.?\b/;

function montaItem(L,x){
 let desc=limpaDesc(x.txt),item=x.item,un=null;
 const um=N(' '+desc+' ').match(/\s(UN|UND|UNID\.?|UNIDADE|CX|CAIXA|FR\.?|FRASCO|PCT|PACOTE|RL|ROL|ROLO|PC|PCA|AMP|AMPOLA|TB|TUBO|GL|KG|LT|METRO|PAR|KIT|JG|ENV|BL|CJ)\s/);if(um)un=um[1].replace('.','');
 // SIAFI: descrição fica nas linhas de cima ("Item compra: 00027 - ...")
 if(desc.replace(/[^A-Za-z]/g,'').length<6){for(let j=x.linha-1;j>=Math.max(0,x.linha-14);j--){const ic2=L[j].match(/Item compra:\s*0*(\d+)\s*-\s*(.*)$/i);
   if(ic2){item=item||ic2[1];desc=limpaDesc(ic2[2].replace(/\s{2,}[\d.,]+\s*$/,''));let k=j+1;while(k<x.linha&&!/Data\s+Opera/i.test(L[k])&&desc.length<200){desc+=' '+limpaDesc(L[k]);k++}break}}}
 desc=desc.replace(/^(UN|UND|UNID\.?|CX|FR|PCT|RL|ROL|PC|AMP)\s+/i,'');
 return {item,descricao:limpaDesc(desc).slice(0,300),unidade:un,qtd:x.qtd,valor_unit:x.valor_unit}}

/* ---------- campos ---------- */
function acha(T,res){for(const re of res){const m=T.match(re);if(m)return m}return null}
function datas(T){return [...T.matchAll(/\b(\d{2})[\/.-](\d{2})[\/.-](\d{4})\b/g)].map(m=>`${m[3]}-${m[2]}-${m[1]}`).filter(d=>d>'2015'&&d<'2035')}
function cnpjs(T){return [...new Set([...T.matchAll(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g)].map(m=>soDig(m[0])).filter(c=>c.length===14&&c!==NOSSO_CNPJ))]}

function tipoDoc(T){const U=N(T),C=U.slice(0,2500);
 if(/NOTA DE EMPENHO|AUTORIZACAO DE FORNECIMENTO|ORDEM DE FORNECIMENTO/.test(C))return 'empenho';
 const e0=['DOTACAO','CREDOR','FAVORECIDO','ORCAMENTARI','VALOR EMPENHADO','339030','ELEMENTO DE DESPESA'].filter(k=>U.includes(k)).length;
 if(e0>=2&&!/ATA DE REGISTRO DE PRECOS?\s*N/.test(C.slice(0,800)))return 'empenho';
 if(/ATA DE REGISTRO|\bARP\b|EXTRATO DA ATA/.test(C.slice(0,1500))&&!/EMPENHO/.test(C.slice(0,600)))return 'ata';
 const e=['EMPENHO','DOTACAO','CREDOR','FAVORECIDO','ORCAMENTARI','VALOR EMPENHADO','339030','ELEMENTO DE DESPESA','ORDINARIO','ESTIMATIVO'].filter(k=>U.includes(k)).length;
 const a=['ATA DE REGISTRO','PRECOS REGISTRADOS','DETENTORA','VIGENCIA DA ATA','FORNECEDOR REGISTRADO','CADASTRO DE RESERVA','ADESAO'].filter(k=>U.includes(k)).length;
 return e>a?'empenho':'ata'}

function lerEmpenho(T){const U=N(T);const r={tipo:'empenho'};
 let m=U.match(/\b(20\d{2})\s*NE\s*0*(\d{1,6})\b/);
 if(m)r.numero=`${m[1]}NE${m[2].padStart(6,'0')}`;
 if(!r.numero&&(m=U.match(/ANO\s+TIPO\s+NUMERO\s*\n\s*(20\d{2})\s+NE\s+(\d{1,6})/)))r.numero=`${m[1]}NE${m[2].padStart(6,'0')}`;
 if(!r.numero&&(m=U.match(/AUTORIZACAO DE FORNECIMENTO\s*[-–:Nº°O.]*\s*(\d{2,7})/)))r.numero='AF '+m[1];
 if(!r.numero&&(m=U.match(/NOTA DE EMPENHO[\s\S]{0,200}?\b(\d{2,7}\/20\d{2})\b/)))r.numero=m[1];
 if(!r.numero&&(m=U.slice(0,400).match(/^\s*0*(\d{2,7}\/20\d{2})\s*$/m)))r.numero=m[1];
 if(!r.numero&&(m=U.match(/EMPENHO\s*(?:N[ºO°.]*|NUMERO)\s*[:.]?\s*(\d[\d.\/-]{1,15})/)))r.numero=m[1];
 m=U.match(/DATA (?:DE EMISSAO|DO PEDIDO|EMISSAO)[^\n]{0,40}?(\d{2}[\/-]\d{2}[\/-]\d{4})/)||U.match(/DATA DE EMISSAO[^\n]*\n\s*(\d{2}\/\d{2}\/\d{4})/)||U.match(/EMITIDO EM[\s\S]{0,120}?(\d{2}\/\d{2}\/\d{4})/);
 const ds=datas(T);r.data=m?m[1].replace(/(\d{2})[\/-](\d{2})[\/-](\d{4})/,'$3-$2-$1'):(ds[0]||null);
 m=U.match(/ATA\.?\s*(?:N[ºO°.]*|DE REGISTRO DE PRECOS N[ºO°.]*)?\s*[:.]?\s*(\d{1,5}\s*\/\s*20\d{2})/);if(m)r.ata=m[1].replace(/\s/g,'');
 m=U.match(/(?:PREGAO|PE)\s*(?:ELETRONICO)?\s*(?:N[ºO°.]*)?\s*[:.]?\s*(\d{1,6}[.\/]?\d{0,3}\s*\/\s*20\d{2})/);if(m)r.pregao=m[1].replace(/\s/g,'');
 m=U.match(/VALOR TOTAL(?: DO)?(?: PEDIDO| EMPENHO)?\s*:?\s*(?:R\$)?\s*([\d.]+,\d{2})/)||U.match(/VALOR EMPENHADO\s*\n?[^\n]*?\n?\s*R\$\s*([\d.]+,\d{2})/);
 if(m)r.valor=num(m[1]);
 return r}

function lerAta(T){const U=N(T);const r={tipo:'ata'};
 let m=U.match(/ATA DE REGISTRO DE PRECOS?\s*(?:N[ºO°.]*|NUMERO)?\s*[:.]?\s*(\d{1,6}\s*[\/.-]\s*20\d{2})/)||U.match(/\bARP\s*(?:N[ºO°.]*)?\s*(\d{1,6}\s*[\/.-]\s*20\d{2})/)||U.match(/ATA DE REGISTRO DE[\s\S]{0,80}?(\d{1,6}\s*\/\s*20\d{2})/);
 if(m)r.numero='Ata '+m[1].replace(/\s/g,'').replace(/[.-]/,'/').replace(/^0+/,'');
 if(!r.numero&&(m=U.match(/CONTRATO\s*(?:N[ºO°.]*)?\s*(\d{1,6}\s*\/\s*20\d{2})/)))r.numero='Contrato '+m[1].replace(/\s/g,'');
 m=U.match(/PREGAO\s*(?:ELETRONICO)?\s*(?:[A-Z]{2,4}\s*)?(?:N[ºO°.]*)?\s*[:.]?\s*(\d{1,6}[.]?\d{0,3}\s*\/\s*20\d{2})/);if(m)r.pregao='PE '+m[1].replace(/\s/g,'');
 m=U.match(/DATA VENCIMENTO\s*(\d{2}\/\d{2}\/\d{4})/)||U.match(/VIGENCIA[^\n]{0,60}?ATE\s*(\d{2}\/\d{2}\/\d{4})/);
 if(m)r.vigencia=m[1].replace(/(\d{2})\/(\d{2})\/(\d{4})/,'$3-$2-$1');
 m=U.match(/VIGENCIA[^.]{0,120}?(\d{1,2})\s*\(\s*[A-Z ]+\)\s*(MESES|ANO)/)||U.match(/VALIDADE[^.]{0,120}?(\d{1,2})\s*\(\s*[A-Z ]+\)\s*(MESES|ANO)/);
 if(m)r.vigencia_meses=(m[2]==='ANO'?12*+m[1]:+m[1]);
 m=U.match(/OBJETO[^\n]*?(?:REGISTRO DE PRECOS PARA (?:A )?(?:EVENTUAL )?(?:CONTRATACAO DE |AQUISICAO DE )?)([^\n.]{8,140})/);if(m)r.objeto=m[1].trim().toLowerCase().replace(/^./,c=>c.toUpperCase());
 return r}

/* ---------- itens da Med Estetic em atas com vários fornecedores ---------- */
// cabeçalhos de fornecedor (linha com razão social de empresa + CNPJ por perto)
function fornecedores(L){const U=L.map(N);const hs=[];
 for(let i=0;i<U.length;i++){const u=U[i];
  if(/MED ESTETIC|M ED ESTETIC|22\.?109\.?976/.test(u)){hs.push({i,nosso:true});continue}
  if(!/\b(LTDA|EIRELI|S\/A|S\.A\.?|EPP|ME)\b/.test(u))continue;
  const perto=(U[i]+' '+(U[i+1]||'')+' '+(U[i-1]||''));const cs=[...perto.matchAll(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g)].map(m=>m[0].replace(/\D/g,''));
  if(cs.some(c=>c!==NOSSO_CNPJ))hs.push({i,nosso:false})}
 return hs}
function trechoNosso(L){return [0,L.length]}
function doNosso(hs,linha){let ult=null;for(const h of hs){if(h.i<=linha)ult=h;else break}return !ult||ult.nosso||!hs.some(h=>h.nosso)}

function ler(texto){
 const L=texto.split('\n');const tipo=tipoDoc(texto);
 const cab=tipo==='empenho'?lerEmpenho(texto):lerAta(texto);
 const hs=tipo==='ata'?fornecedores(L):[];
 let its=itensDoTexto(L,0,L.length).filter(x=>doNosso(hs,x.linha)).map(x=>montaItem(L,x));
 // ata sem total por linha (qtd + valor): segunda passada
 if(tipo==='ata'&&!its.length)its=itensSemTotal(L);
 its=its.filter(i=>i.qtd>0&&i.valor_unit>0&&i.valor_unit<1e6);
 cab.cnpjs=cnpjs(texto);cab.datas=datas(texto).slice(0,6);
 if(cab.tipo==='empenho'&&!cab.valor&&its.length)cab.valor=+its.reduce((s,i)=>s+i.qtd*i.valor_unit,0).toFixed(2);
 const legivel=texto.replace(/\s/g,'').length>200;
 return {...cab,itens:its,legivel}}

function itensSemTotal(L){const out=[];
 for(const l of L){const m=l.match(/^\s*(\d{1,4})\s+(.{4,}?)\s+(\d[\d.]*(?:,\d+)?)\s+(?:R\$\s*)?(\d[\d.]*,\d{2,4})\s*$/);
  if(m)out.push({item:m[1],descricao:limpaDesc(m[2]).slice(0,300),unidade:null,qtd:num(m[3]),valor_unit:num(m[4])})}
 return out}

/* ---------- casar com o que já existe ---------- */
function casaOrgao(r,orgaos,texto){
 for(const o of orgaos){const c=soDig((o.contatos||{}).cnpj||o.cnpj||'');if(c&&r.cnpjs.includes(c))return {id:o.id,por:'CNPJ'}}
 const U=N(texto.slice(0,4000));let best=null;
 for(const o of orgaos){for(const nome of [o.nome,...(o.apelidos||[])]){const n=N(nome).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();if(n.length<4)continue;
   const toks=n.split(' ').filter(t=>t.length>3&&!['PREFEITURA','MUNICIPIO','MUNICIPAL','SECRETARIA','FUNDO','SAUDE','HOSPITAL'].includes(t));if(!toks.length)continue;
   const hit=toks.filter(t=>U.includes(t)).length/toks.length;if(hit>=0.99&&(!best||toks.length>best.n))best={id:o.id,n:toks.length,por:'nome'}}}
 return best?{id:best.id,por:best.por}:null}

function sim(a,b){const A=new Set(N(a).split(/\W+/).filter(t=>t.length>2)),B=new Set(N(b).split(/\W+/).filter(t=>t.length>2));if(!A.size||!B.size)return 0;let k=0;A.forEach(t=>{if(B.has(t))k++});return k/Math.min(A.size,B.size)}
function casaItens(itens,ataItens){
 return itens.map(it=>{let best=null;
  for(const a of ataItens){const pu=+a.valor_unit;const dp=pu?Math.abs(pu-it.valor_unit)/pu:1;const s=sim(it.descricao,a.produto)+(dp<0.005?1:dp<0.05?0.4:0)+(it.item&&String(a.item)===String(+it.item)?0.3:0);
   if(!best||s>best.s)best={s,id:a.id}}
  return {...it,ata_item_id:best&&best.s>=0.9?best.id:''}})}

/* ---------- planilhas (SheetJS) ---------- */
function lerPlanilha(rows){
 // acha a linha de cabeçalho com descrição + quantidade + valor
 const H=i=>(rows[i]||[]).map(c=>N(String(c==null?'':c)));let hi=-1;
 for(let i=0;i<Math.min(rows.length,30);i++){const h=H(i);if(h.some(c=>/DESCRI|PRODUTO|ESPECIFICA|MATERIAL/.test(c))&&h.some(c=>/QT|QUANT/.test(c))){hi=i;break}}
 if(hi<0)return {itens:[],cab:null};
 const h=H(hi);const col=re=>h.findIndex(c=>re.test(c));
 const ci={item:col(/^ITEM|^N[ºO°]?$|^LOTE/),desc:col(/DESCRI|PRODUTO|ESPECIFICA|MATERIAL/),un:col(/^UN|UNID|APRES/),qtd:col(/QT|QUANT/),vu:col(/UNIT|V\.?\s*UN|PRECO|VALOR UN|VL\.? UN/),marca:col(/MARCA/)};
 const itens=[];
 for(let i=hi+1;i<rows.length;i++){const r=rows[i]||[];const d=r[ci.desc];if(!d||String(d).trim().length<3)continue;
  const q=typeof r[ci.qtd]==='number'?r[ci.qtd]:num(String(r[ci.qtd]||''));const v=ci.vu>=0?(typeof r[ci.vu]==='number'?r[ci.vu]:num(String(r[ci.vu]||''))):null;
  if(!q)continue;itens.push({item:ci.item>=0&&r[ci.item]!=null?String(r[ci.item]):String(itens.length+1),descricao:String(d).trim().slice(0,300),unidade:ci.un>=0?String(r[ci.un]||''):null,qtd:q,valor_unit:v||0})}
 return {itens,cab:h}}

const API={trechoNosso,itensDoTexto,ler,textoPDF,casaOrgao,casaItens,lerPlanilha,num,N};
if(typeof module!=='undefined')module.exports=API;else G.Leitor=API;
})(typeof window!=='undefined'?window:globalThis);
