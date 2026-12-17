/* ================= Conexão com o Supabase ================= */
const sb = supabase.createClient(window.CONFIG.SUPABASE_URL, window.CONFIG.SUPABASE_KEY, {auth:{persistSession:true,autoRefreshToken:true}});
const USER = {email:null, nome:null, papel:null};

async function todas(tabela, select='*', ordem){
  let out=[], de=0; const passo=1000;
  for(;;){
    let q=sb.from(tabela).select(select).range(de,de+passo-1);
    if(ordem) q=q.order(ordem);
    const {data,error}=await q;
    if(error) throw new Error(tabela+': '+error.message);
    out=out.concat(data); if(data.length<passo) break; de+=passo;
  }
  return out;
}

/* Carrega tudo do banco e monta a mesma estrutura que as telas usam */
function emailLogin(v){v=(v||'').trim();return v.includes('@')?v:v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'.')+'@gestor.medestetic.com.br'}
async function carregar(){
  const [orgs,atas,itens,emps,eits,cobs,mails,lics,litens]=await Promise.all([
    todas('orgaos'),todas('atas'),todas('ata_itens','*','id'),todas('empenhos','*','data'),todas('empenho_itens'),
    todas('cobrancas','*','cobrado_em'),todas('emails','*','enviado_em'),todas('licitacoes'),todas('licitacao_itens','*','ordem')]);
  D.orgs={};orgs.forEach(o=>D.orgs[o.id]={nome:o.nome,uf:o.uf,alias:o.apelidos||[],contatos:o.contatos||{},obs:o.obs});
  const porAta={};itens.forEach(i=>(porAta[i.ata_id]=porAta[i.ata_id]||[]).push({id:i.id,n:i.item,desc:i.produto,unid:i.unidade||'',pu:+i.valor_unit,reg:+i.qtd_contratada}));
  D.atas=atas.map(a=>({id:a.id,org:a.orgao_id,num:a.numero,pe:a.pregao||'—',obj:a.objeto,vig:a.vigencia,situacao:a.situacao,obs:a.obs,documento:a.documento,
    aviso:a.aviso_saldo_em,contato:a.contato,resposta:a.resposta_aviso,itens:(porAta[a.id]||[]).sort((x,y)=>(parseFloat(x.n)||0)-(parseFloat(y.n)||0))}));
  const porEmp={};eits.forEach(l=>(porEmp[l.empenho_id]=porEmp[l.empenho_id]||[]).push({_id:l.id,desc:l.descricao,q:+l.qtd,pu:+l.valor_unit,item:l.ata_item_id,obs:l.obs}));
  D.empenhos=emps.map(e=>({_id:e.id,num:e.numero,org:e.orgao_id,data:e.data,prazo:e.prazo_entrega,entrega:e.entrega,recebido:e.recebido_em,fonte:e.fonte,ocorrencia:e.ocorrencia,obs:e.obs,linhas:porEmp[e.id]||[]}));
  D.cobrancas=cobs.map(c=>({_id:c.id,org:c.orgao_id,ata:c.ata_id,empenhos:c.empenhos||'',nfs:c.notas_fiscais||'',valor:c.valor_cobrado==null?null:+c.valor_cobrado,cobrado:c.cobrado_em,contato:c.contato,status:c.status,pago:c.data_pagamento,recebido:c.valor_recebido==null?null:+c.valor_recebido,comprovante:c.comprovante,obs:c.obs}));
  D.emails=mails.map(m=>{const t=m.enviado_em?new Date(m.enviado_em):null;return {_id:m.id,data:t?isoLocal(t):null,hora:t?t.toTimeString().slice(0,5):'',org:m.orgao_id,tipo:m.tipo||'',valor:m.valor==null?null:+m.valor,status:m.status,para:m.para,assunto:m.assunto,ref:m.referencia,obs:m.obs}});
  const porLic={};litens.forEach(i=>(porLic[i.licitacao_id]=porLic[i.licitacao_id]||[]).push({_id:i.id,n:i.n,lote:i.lote,desc:i.descricao,un:i.unidade,q:i.qtd==null?null:+i.qtd,vu:i.valor_estimado==null?null:+i.valor_estimado,part:i.participacao,custo:i.custo==null?null:+i.custo,marca:i.marca||'',forn:i.fornecedor||'',por:i.atualizado_por}));
  AG=lics.map(l=>({id:l.id,data:l.data_sessao,hora:l.hora||'',org:l.orgao||'',pe:l.pregao||'',portal:l.portal||'',obj:l.objeto||'',estimado:l.estimado,status:l.status,resp:l.responsavel||'',
    prazo:l.prazo_cotacao||'',margem:+l.margem,valorRes:l.valor_ganho==null?null:+l.valor_ganho,cond:l.condicoes||[],alertas:l.alertas||[],aviso:l.aviso,arquivo:l.arquivo,itens:porLic[l.id]||[]}));
  indexar();
  D.docs=await todas('documentos');
  await carregarProp();
  const eq=await sb.from('equipe').select('*');state.equipe=eq.data||[];
}
function isoLocal(t){return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`}

async function grava(tabela, id, campos, chave='id'){
  const {error}=await sb.from(tabela).update(campos).eq(chave,id);
  if(error){toast('Não salvou: '+error.message);throw error}
}
async function insere(tabela, linhas, select=true){
  let q=sb.from(tabela).insert(linhas); if(select) q=q.select();
  const {data,error}=await q;
  if(error){toast('Não salvou: '+error.message);throw error}
  return data;
}

/* ---------- Login ---------- */
function telaLogin(msg){
  document.body.classList.add('login');
  $('main').innerHTML='';$('nav').innerHTML='';
  $('loginBox').innerHTML=`<div class="lbox"><div class="logo2">MED ESTETIC <small>Gestor de Licitações</small></div>
   <p class="sub" style="margin:4px 0 16px">Entre com o seu e-mail da equipe.</p>
   ${msg?`<div class="res" style="background:var(--warnb)">${msg}</div>`:''}
   <form id="fLogin"><label>E-mail ou usuário<input id="lgE" type="text" autocomplete="username" required></label>
   <label>Senha<input id="lgS" type="password" autocomplete="current-password" required minlength="6"></label>
   <button class="btn" style="width:100%;margin-top:6px">Entrar</button></form>
   <div class="small" style="margin-top:14px;display:flex;justify-content:space-between;gap:8px"><a href="#" id="lgNovo">Primeiro acesso: criar senha</a><a href="#" id="lgEsq">Esqueci a senha</a></div></div>`;
  $('fLogin').onsubmit=async e=>{e.preventDefault();
    const {error}=await sb.auth.signInWithPassword({email:emailLogin($('lgE').value),password:$('lgS').value});
    if(error) telaLogin(error.message.includes('Invalid')?'E-mail ou senha incorretos.':error.message.includes('not confirmed')?'Confirme o seu e-mail pelo link que o Supabase enviou e tente de novo.':esc(error.message));};
  $('lgNovo').onclick=async e=>{e.preventDefault();const em=$('lgE').value.trim(),pw=$('lgS').value;
    if(!em||pw.length<6){telaLogin('Para criar o acesso, preencha o e-mail e uma senha com pelo menos 6 caracteres e clique em "Primeiro acesso" de novo.');return}
    const {error}=await sb.auth.signUp({email:em,password:pw,options:{emailRedirectTo:location.href.split('#')[0]}});
    telaLogin(error?esc(error.message):'Pronto. Enviamos um e-mail de confirmação para '+esc(em)+'. Clique no link e depois entre com a senha que você criou.');};
  $('lgEsq').onclick=async e=>{e.preventDefault();const em=$('lgE').value.trim();if(!em){telaLogin('Preencha o e-mail e clique em "Esqueci a senha" de novo.');return}
    const {error}=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.href.split('#')[0]});
    telaLogin(error?esc(error.message):'Enviamos um link para trocar a senha para '+esc(em)+'.');};
}
function telaNovaSenha(){
  document.body.classList.add('login');
  $('loginBox').innerHTML=`<div class="lbox"><div class="logo2">Nova senha</div><form id="fNs"><label>Senha nova<input id="nsS" type="password" minlength="6" required autocomplete="new-password"></label><button class="btn" style="width:100%">Salvar senha</button></form></div>`;
  $('fNs').onsubmit=async e=>{e.preventDefault();const {error}=await sb.auth.updateUser({password:$('nsS').value});if(error)toast(error.message);else{toast('Senha alterada');iniciar()}};
}

async function iniciar(){
  const {data:{session}}=await sb.auth.getSession();
  if(!session){telaLogin();return}
  USER.email=session.user.email;
  const {data:eq}=await sb.from('equipe').select('*').ilike('email',USER.email).maybeSingle();
  if(!eq||!eq.ativo){telaLogin(`O e-mail <b>${esc(USER.email)}</b> entrou, mas ainda não foi liberado na equipe. Peça para o Bruno liberar em Equipe.`);await sb.auth.signOut();return}
  USER.nome=eq.nome||USER.email.split('@')[0];USER.papel=eq.papel;state.role=eq.papel;
  document.body.classList.remove('login');$('loginBox').innerHTML='';
  $('who').textContent=USER.nome;$('role').style.display=USER.papel==='lic'?'':'none';$('roleLbl').style.display=USER.papel==='lic'?'':'none';$('role').value=USER.papel;
  $('main').innerHTML='<div class="empty">Carregando os dados…</div>';
  try{await carregar()}catch(e){$('main').innerHTML=`<div class="res" style="background:var(--badb)">Não consegui carregar os dados: ${esc(e.message)}</div>`;return}
  ouvir();
  state.page=ROLES[state.role][0];go(state.page);
}
sb.auth.onAuthStateChange((ev)=>{if(ev==='PASSWORD_RECOVERY')telaNovaSenha();if(ev==='SIGNED_IN'&&!USER.papel)iniciar();if(ev==='SIGNED_OUT'){USER.papel=null;telaLogin()}});

/* Atualização ao vivo: cotação, agenda e empenhos */
function ouvir(){
  sb.channel('mudancas')
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'licitacao_itens'},p=>{
     const r=p.new;const l=AG.find(x=>x.id===r.licitacao_id);if(!l)return;const it=l.itens.find(i=>i._id===r.id);if(!it)return;
     if(r.atualizado_por&&r.atualizado_por===USER.email)return;
     Object.assign(it,{custo:r.custo==null?null:+r.custo,marca:r.marca||'',forn:r.fornecedor||'',por:r.atualizado_por});
     const aberto=$('drawer').classList.contains('on')&&$('cotCard');if(aberto&&state.licAberta===l.id&&!document.activeElement.closest?.('#cotCard'))drawCot(l);
   })
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'licitacoes'},p=>{
     const r=p.new;const l=AG.find(x=>x.id===r.id);if(!l)return;
     Object.assign(l,{status:r.status,resp:r.responsavel||'',prazo:r.prazo_cotacao||'',margem:+r.margem,valorRes:r.valor_ganho==null?null:+r.valor_ganho});
     if(state.page==='agenda'&&!$('drawer').classList.contains('on'))agenda();
   })
   .subscribe();
}
async function sair(){await sb.auth.signOut();location.reload()}

iniciar();
