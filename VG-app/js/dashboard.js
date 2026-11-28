/*
 * Dashboard VG App
 *
 * INTEGRACAO BACKEND (a implementar no WB.py):
 * 1) O login/cadastro deve devolver um token de sessao em `session_token`.
 * 2) Esta pagina envia { tipo: 'autenticar_dashboard', session_token }.
 * 3) O WB.py valida o token, associa a conexao ao usuario e responde:
 *    { status: 'dashboard_autenticado', usuario: 'Nome' }.
 * 4) Depois, responde a { tipo: 'obter_dados_dashboard' } com:
 *    { status: 'dashboard_dados', dados: { resumo, contas, transacoes,
 *      despesas_categoria, fluxo_mensal, investimentos, contas_pagar } }.
 * 5) O backend deve buscar os dados da Pluggy usando o plugID do usuario autenticado.
 * Nunca envie CLIENT_SECRET, senha bancaria ou token privado da Pluggy para o navegador.
 */
(() => {
  'use strict';

  const CONFIG = {
    websocketUrl: 'ws://localhost:8765',
    sessionTokenKey: 'vg_session_token',
    // true permite visualizar apenas os dados demonstrativos enquanto o WB.py
    // ainda nao implementa a autenticacao por token. Nao usar como seguranca em producao.
    allowVisualPreviewWithoutToken: true,
    currency: 'BRL'
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: CONFIG.currency });
  const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });

  const refs = {
    username: $('#nomeUsuario'),
    usernameTop: $('#nomeUsuarioTopo'),
    avatar: $('#avatarUsuario'),
    date: $('#dataAtual'),
    dataMode: $('#modoDados'),
    balance: $('#saldoTotal'),
    balanceLegend: $('#legendaSaldo'),
    balanceUpdated: $('#atualizacaoSaldo'),
    income: $('#entradasMes'),
    expenses: $('#despesasMes'),
    invested: $('#totalInvestido'),
    statusPluggy: $('#statusPluggy'),
    bankList: $('#listaBancos'),
    transactions: $('#listaTransacoes'),
    categoryLegend: $('#legendaCategorias'),
    categoryChart: $('#graficoCategorias'),
    categoryTotal: $('#totalCategorias'),
    investmentSummary: $('#resumoInvestimentos'),
    investmentCount: $('#quantidadeInvestimentos'),
    bills: $('#listaContasPagar'),
    modal: $('#modalLancamento'),
    modalTitle: $('#tituloModal'),
    billType: $('#tipoLancamento'),
    billForm: $('#formLancamento'),
    billMessage: $('#mensagemLancamento'),
    toast: $('#dashboardToast'),
    socket: null
  };

  const nomeDaSessao = (() => {
    try { return sessionStorage.getItem('usuario') || ''; }
    catch (error) { console.warn('sessionStorage indisponivel:', error); return ''; }
  })();

  const demonstracao = {
    resumo: {
      saldo_total: 12840.56,
      entradas_mes: 5250,
      saidas_mes: 2180.40,
      total_investido: 3400,
      variacao_saldo: '+8,4%',
      atualizado_em: 'Dados ilustrativos'
    },
    contas: [],
    transacoes: [
      { id: 'demo-1', descricao: 'Mercado Central', categoria: 'Alimentação', data: '2026-11-26', valor: -248.90, tipo: 'despesa', icone: '⌂' },
      { id: 'demo-2', descricao: 'Salário', categoria: 'Renda', data: '2026-11-25', valor: 4200, tipo: 'receita', icone: '↗' },
      { id: 'demo-3', descricao: 'Assinatura de streaming', categoria: 'Assinaturas', data: '2026-11-23', valor: -39.90, tipo: 'despesa', icone: '▶' },
      { id: 'demo-4', descricao: 'Transporte por aplicativo', categoria: 'Transporte', data: '2026-11-22', valor: -32.50, tipo: 'despesa', icone: '⌁' }
    ],
    despesas_categoria: [
      { nome: 'Moradia', valor: 920, cor: '#a77adb' },
      { nome: 'Alimentação', valor: 545, cor: '#76539e' },
      { nome: 'Transporte', valor: 390, cor: '#d58eae' },
      { nome: 'Outros', valor: 325.40, cor: '#473257' }
    ],
    fluxo_mensal: [],
    investimentos: [],
    contas_pagar: []
  };

  let dadosAtuais = structuredClone(demonstracao);
  let socket = null;
  let backendAutenticado = false;
  let autenticacaoEmAndamento = false;
  let tokenTimeout = 0;
  let toastTimeout = 0;
  let saldoVisivel = true;
  let pluggyConnect = null;
  let aguardandoConnectToken = false;
  let lancamentosLocais = [];

  function formatarMoeda(valor) {
    const numero = Number(valor);
    return moeda.format(Number.isFinite(numero) ? numero : 0);
  }

  function nomeCurto(nome) {
    const limpo = String(nome || '').trim();
    if (!limpo) return 'Visitante';
    return limpo.split(/\s+/)[0];
  }

  function definirUsuario(nome) {
    const exibicao = nomeCurto(nome);
    if (refs.username) refs.username.textContent = exibicao;
    if (refs.usernameTop) refs.usernameTop.textContent = exibicao;
    if (refs.avatar) refs.avatar.textContent = exibicao.charAt(0).toLocaleUpperCase('pt-BR');
  }

  function mostrarToast(texto) {
    if (!refs.toast) return;
    refs.toast.textContent = texto;
    refs.toast.classList.add('is-visible');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => refs.toast.classList.remove('is-visible'), 3300);
  }

  function definirModoDados(modo, texto) {
    if (!refs.dataMode) return;
    refs.dataMode.classList.toggle('is-live', modo === 'live');
    refs.dataMode.classList.toggle('is-warning', modo !== 'live');
    refs.dataMode.innerHTML = `<i></i> ${texto}`;
  }

  function definirStatusPluggy(conectado, texto) {
    if (!refs.statusPluggy) return;
    refs.statusPluggy.classList.toggle('is-connected', Boolean(conectado));
    refs.statusPluggy.innerHTML = `<i></i> ${texto}`;
  }

  function formatarData(valor) {
    if (!valor) return 'Data não informada';
    const data = new Date(`${valor}`.length === 10 ? `${valor}T12:00:00` : valor);
    if (Number.isNaN(data.getTime())) return String(valor);
    return dataCurta.format(data);
  }

  // Atribui conteudo como texto para impedir que nomes vindos do banco virem HTML executavel.
  function criarElemento(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined && texto !== null) elemento.textContent = String(texto);
    return elemento;
  }

  function renderizarTransacoes(transacoes = []) {
    if (!refs.transactions) return;
    refs.transactions.replaceChildren();
    if (!transacoes.length) {
      refs.transactions.append(criarElemento('div', 'empty-state', 'Nenhuma movimentação recebida do backend ainda.'));
      return;
    }

    transacoes.slice(0, 6).forEach((item) => {
      const linha = criarElemento('div', 'transaction-row');
      linha.append(criarElemento('span', 'transaction-icon', item.icone || (Number(item.valor) >= 0 ? '↗' : '✦')));
      const principal = criarElemento('div', 'transaction-main');
      principal.append(criarElemento('b', '', item.descricao || item.nome || 'Movimentação'));
      principal.append(criarElemento('small', '', `${item.categoria || 'Outros'} · ${formatarData(item.data || item.date)}`));
      const valor = Number(item.valor ?? item.amount ?? 0);
      const valorBox = criarElemento('div', 'transaction-amount');
      const valorTexto = criarElemento('b', valor >= 0 ? 'amount-positive' : 'amount-negative', `${valor >= 0 ? '+' : '−'} ${formatarMoeda(Math.abs(valor))}`);
      valorBox.append(valorTexto, criarElemento('small', '', item.status || (valor >= 0 ? 'Entrada' : 'Saída')));
      linha.append(principal, valorBox);
      refs.transactions.append(linha);
    });
  }

  function renderizarContas(contas = []) {
    if (!refs.bankList) return;
    refs.bankList.replaceChildren();
    if (!contas.length) {
      const icon = criarElemento('div', 'bank-empty-icon');
      icon.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 12 16 4l12 8M7 13v12m6-12v12m6-12v12m6-12v12M4 27h24"/></svg>';
      refs.bankList.append(icon, criarElemento('b', '', 'Nenhuma conta bancária recebida'), criarElemento('p', '', 'Quando o backend consultar sua conexão Pluggy, os bancos e saldos aparecerão aqui.'));
      definirStatusPluggy(false, 'Aguardando');
      return;
    }

    contas.forEach((conta) => {
      const row = criarElemento('div', 'bank-account-row');
      const info = criarElemento('span');
      info.append(criarElemento('b', '', conta.instituicao || conta.institution || conta.nome || conta.name || 'Conta bancária'));
      info.append(criarElemento('small', '', conta.tipo || conta.type || 'Conta conectada'));
      row.append(info, criarElemento('strong', '', formatarMoeda(conta.saldo ?? conta.balance ?? 0)));
      refs.bankList.append(row);
    });
    definirStatusPluggy(true, `${contas.length} ${contas.length === 1 ? 'conta' : 'contas'} conectada${contas.length === 1 ? '' : 's'}`);
  }

  function renderizarCategorias(categorias = []) {
    if (!refs.categoryLegend || !refs.categoryChart) return;
    refs.categoryLegend.replaceChildren();
    if (!categorias.length) {
      refs.categoryLegend.append(criarElemento('div', 'empty-state', 'As categorias serão calculadas com suas transações.'));
      refs.categoryChart.style.background = 'conic-gradient(#473257 0 100%)';
      return;
    }

    const total = categorias.reduce((sum, item) => sum + Math.max(0, Number(item.valor ?? item.amount ?? 0)), 0);
    let cursor = 0;
    const stops = [];
    categorias.slice(0, 5).forEach((item, index) => {
      const valor = Math.max(0, Number(item.valor ?? item.amount ?? 0));
      const percentual = total > 0 ? (valor / total) * 100 : 0;
      const cor = item.cor || ['#a77adb', '#76539e', '#d58eae', '#557899', '#473257'][index % 5];
      stops.push(`${cor} ${cursor}% ${cursor + percentual}%`);
      cursor += percentual;
      const linha = criarElemento('div', 'spending-legend__item');
      const nome = criarElemento('span');
      const ponto = criarElemento('i');
      ponto.style.setProperty('--category-color', cor);
      nome.append(ponto, document.createTextNode(item.nome || item.name || 'Outros'));
      linha.append(nome, criarElemento('b', '', formatarMoeda(valor)));
      refs.categoryLegend.append(linha);
    });
    refs.categoryChart.style.background = `conic-gradient(${stops.join(',')})`;
    if (refs.categoryTotal) refs.categoryTotal.textContent = formatarMoeda(total).replace(',00', '');
  }

  function renderizarFluxoMensal(fluxo = []) {
    const area = $('.chart-bars');
    if (!area || !Array.isArray(fluxo) || !fluxo.length) return;
    const linhas = area.querySelector('.chart-gridlines');
    area.replaceChildren();
    if (linhas) area.append(linhas);
    const maximo = Math.max(1, ...fluxo.flatMap((item) => [Number(item.entradas ?? item.income ?? 0), Number(item.saidas ?? item.expenses ?? 0)]));
    fluxo.slice(-6).forEach((item) => {
      const mes = criarElemento('div', 'chart-month');
      const barras = criarElemento('div', 'chart-month__bars');
      const entrada = criarElemento('i', 'bar-income');
      const saida = criarElemento('i', 'bar-expense');
      entrada.style.height = `${Math.max(4, Number(item.entradas ?? item.income ?? 0) / maximo * 92)}%`;
      saida.style.height = `${Math.max(4, Number(item.saidas ?? item.expenses ?? 0) / maximo * 92)}%`;
      barras.append(entrada, saida);
      mes.append(barras, criarElemento('span', '', String(item.mes || item.month || '').slice(0, 3).toLocaleUpperCase('pt-BR')));
      area.append(mes);
    });
  }

  function renderizarInvestimentos(investimentos = []) {
    const total = investimentos.reduce((sum, item) => sum + Number(item.valor_atual ?? item.saldo ?? item.balance ?? item.amount ?? 0), 0);
    if (investimentos.length) {
      if (refs.investmentSummary) refs.investmentSummary.textContent = formatarMoeda(total);
      if (refs.investmentCount) refs.investmentCount.textContent = `${investimentos.length} ${investimentos.length === 1 ? 'posição' : 'posições'}`;
    } else {
      if (refs.investmentCount) refs.investmentCount.textContent = 'Aguardando dados';
    }
  }

  function renderizarContasPagar() {
    if (!refs.bills) return;
    refs.bills.replaceChildren();
    const todas = [...(dadosAtuais.contas_pagar || []), ...lancamentosLocais];
    if (!todas.length) {
      refs.bills.append(criarElemento('div', 'bill-empty', 'Suas contas adicionadas e os próximos vencimentos aparecerão aqui.'));
      return;
    }

    todas.sort((a, b) => String(a.vencimento || a.data || '').localeCompare(String(b.vencimento || b.data || ''))).forEach((conta) => {
      const linha = criarElemento('div', 'bill-row');
      linha.append(criarElemento('span', 'bill-row__icon', conta.tipo === 'fatura' ? '▤' : '⌂'));
      const descricao = criarElemento('span', 'bill-row__description');
      descricao.append(criarElemento('b', '', conta.nome || conta.descricao || 'Conta a pagar'));
      descricao.append(criarElemento('small', '', `${conta.categoria || 'Outros'} · ${conta.origem || 'Adicionado neste painel'}`));
      linha.append(descricao);
      linha.append(criarElemento('strong', 'bill-row__value', formatarMoeda(conta.valor)));
      const data = criarElemento('span', 'bill-row__date', `Vence ${formatarData(conta.vencimento || conta.data)}`);
      linha.append(data);
      const pago = criarElemento('button', 'bill-row__paid', conta.pago ? 'Pago' : 'Marcar pago');
      pago.type = 'button';
      pago.disabled = Boolean(conta.pago);
      pago.addEventListener('click', () => {
        conta.pago = true;
        renderizarContasPagar();
        mostrarToast('Pagamento marcado nesta visualização. A persistência será ligada ao backend.');
        // TODO BACKEND: enviar { tipo: 'marcar_conta_paga', id: conta.id } e aguardar confirmacao.
      });
      linha.append(pago);
      refs.bills.append(linha);
    });
  }

  function aplicarDadosFinanceiros(payload) {
    if (!payload || typeof payload !== 'object') return;
    const resumo = payload.resumo || payload.summary || {};
    dadosAtuais = {
      ...dadosAtuais,
      ...payload,
      resumo: { ...dadosAtuais.resumo, ...resumo },
      contas: payload.contas || payload.accounts || dadosAtuais.contas,
      transacoes: payload.transacoes || payload.transactions || dadosAtuais.transacoes,
      despesas_categoria: payload.despesas_categoria || payload.expenses_by_category || payload.categories || dadosAtuais.despesas_categoria,
      fluxo_mensal: payload.fluxo_mensal || payload.monthly_flow || dadosAtuais.fluxo_mensal,
      investimentos: payload.investimentos || payload.investments || dadosAtuais.investimentos,
      contas_pagar: payload.contas_pagar || payload.bills || dadosAtuais.contas_pagar
    };

    const r = dadosAtuais.resumo;
    if (refs.balance && r.saldo_total !== undefined) refs.balance.textContent = formatarMoeda(r.saldo_total);
    if (refs.income && r.entradas_mes !== undefined) refs.income.textContent = formatarMoeda(r.entradas_mes);
    if (refs.expenses && r.saidas_mes !== undefined) refs.expenses.textContent = formatarMoeda(r.saidas_mes);
    if (refs.invested && r.total_investido !== undefined) refs.invested.textContent = formatarMoeda(r.total_investido);
    if (refs.investmentSummary && r.total_investido !== undefined && !(dadosAtuais.investimentos || []).length) refs.investmentSummary.textContent = formatarMoeda(r.total_investido);
    if (refs.balanceLegend) refs.balanceLegend.textContent = payload.contas?.length || payload.accounts?.length ? 'Saldo consolidado das contas conectadas' : 'Visão consolidada das suas contas';
    if (refs.balanceUpdated) refs.balanceUpdated.textContent = r.atualizado_em || 'Atualizado pelo backend';
    ['saldoTotal', 'entradasMes', 'despesasMes', 'totalInvestido', 'resumoInvestimentos', 'totalCategorias'].forEach((id) => {
      const element = document.getElementById(id);
      if (element && !saldoVisivel) element.dataset.originalValue = element.textContent;
    });
    const variacao = $('#variacaoSaldo');
    if (variacao && r.variacao_saldo) variacao.textContent = r.variacao_saldo;

    renderizarContas(dadosAtuais.contas);
    renderizarTransacoes(dadosAtuais.transacoes);
    renderizarFluxoMensal(dadosAtuais.fluxo_mensal);
    renderizarCategorias(dadosAtuais.despesas_categoria);
    renderizarInvestimentos(dadosAtuais.investimentos);
    renderizarContasPagar();
    definirModoDados('live', 'DADOS ATUALIZADOS');
  }

  function mostrarPreview() {
    dadosAtuais = structuredClone(demonstracao);
    definirUsuario(nomeDaSessao || 'Visitante');
    if (refs.balance) refs.balance.textContent = formatarMoeda(demonstracao.resumo.saldo_total);
    if (refs.income) refs.income.textContent = formatarMoeda(demonstracao.resumo.entradas_mes);
    if (refs.expenses) refs.expenses.textContent = formatarMoeda(demonstracao.resumo.saidas_mes);
    if (refs.invested) refs.invested.textContent = formatarMoeda(demonstracao.resumo.total_investido);
    if (refs.balanceUpdated) refs.balanceUpdated.textContent = 'Valores fictícios para visualizar o painel';
    if (refs.balanceLegend) refs.balanceLegend.textContent = 'Exemplo visual · não representa saldo real';
    renderizarTransacoes(demonstracao.transacoes);
    renderizarContas(demonstracao.contas);
    renderizarCategorias(demonstracao.despesas_categoria);
    renderizarInvestimentos(demonstracao.investimentos);
    renderizarContasPagar();
    definirModoDados('preview', 'MODO DEMONSTRAÇÃO');
  }

  function enviarMensagemBackend(mensagem) {
    if (!backendAutenticado || !socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(mensagem));
    return true;
  }

  function solicitarDadosDashboard() {
    const enviado = enviarMensagemBackend({ tipo: 'obter_dados_dashboard' });
    if (!enviado) console.info('Aguardando autenticacao do backend para solicitar dados financeiros.');
  }

  function iniciarAutenticacaoBackend() {
    let sessionToken = '';
    try { sessionToken = sessionStorage.getItem(CONFIG.sessionTokenKey) || ''; }
    catch (error) { console.warn('Nao foi possivel ler o token de sessao:', error); }

    if (!sessionToken) {
      if (CONFIG.allowVisualPreviewWithoutToken) {
        mostrarPreview();
        mostrarToast('Painel em modo demonstrativo. A autenticação segura será ativada quando o WB.py emitir tokens de sessão.');
        return;
      }
      window.location.replace('login.html');
      return;
    }

    autenticacaoEmAndamento = true;
    definirModoDados('pending', 'VALIDANDO SESSÃO');
    socket = new WebSocket(CONFIG.websocketUrl);
    refs.socket = socket;

    tokenTimeout = window.setTimeout(() => {
      if (!autenticacaoEmAndamento) return;
      autenticacaoEmAndamento = false;
      socket?.close();
      mostrarPreview();
      mostrarToast('O backend não confirmou a sessão. O painel está em modo demonstrativo.');
    }, 7000);

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ tipo: 'autenticar_dashboard', session_token: sessionToken }));
    });

    socket.addEventListener('message', (event) => {
      let resposta;
      try { resposta = JSON.parse(event.data); }
      catch (error) { console.error('Resposta WebSocket inválida:', error); return; }
      console.log('Resposta do dashboard:', resposta);

      if (resposta.status === 'dashboard_autenticado') {
        autenticacaoEmAndamento = false;
        window.clearTimeout(tokenTimeout);
        backendAutenticado = true;
        definirUsuario(resposta.usuario || nomeDaSessao);
        definirModoDados('live', 'SESSÃO AUTENTICADA');
        mostrarToast('Acesso validado pelo backend. Buscando suas informações...');
        if (resposta.dados) aplicarDadosFinanceiros(resposta.dados);
        solicitarDadosDashboard();
        return;
      }

      if (resposta.status === 'dashboard_dados' || resposta.status === 'pluggy_dados') {
        if (resposta.dados) aplicarDadosFinanceiros(resposta.dados);
        return;
      }

      if (resposta.status === 'erro_autenticacao' || resposta.status === 'dashboard_nao_autenticado') {
        autenticacaoEmAndamento = false;
        window.clearTimeout(tokenTimeout);
        try { sessionStorage.removeItem(CONFIG.sessionTokenKey); } catch (_) { /* sem acao */ }
        backendAutenticado = false;
        mostrarPreview();
        mostrarToast(resposta.mensagem || 'Sessão não validada. Exibindo somente dados demonstrativos.');
        return;
      }

      if (resposta.status === 'connect_token') {
        aguardandoConnectToken = false;
        abrirPluggyConnect(resposta.connectToken);
        return;
      }
      if (resposta.status === 'erro_connect_token') {
        aguardandoConnectToken = false;
        mostrarToast(resposta.mensagem || 'Não foi possível iniciar a conexão bancária.');
        return;
      }
      if (resposta.status === 'item_salvo') {
        mostrarToast('Banco conectado. Atualizando seu painel...');
        solicitarDadosDashboard();
        return;
      }
      if (resposta.status === 'lancamento_salvo') {
        mostrarToast('Lançamento salvo no backend.');
      }
    });

    socket.addEventListener('error', () => {
      if (autenticacaoEmAndamento) {
        autenticacaoEmAndamento = false;
        window.clearTimeout(tokenTimeout);
        mostrarPreview();
        mostrarToast('Não foi possível validar a sessão com o backend.');
      }
    });

    socket.addEventListener('close', () => {
      backendAutenticado = false;
      if (autenticacaoEmAndamento) {
        autenticacaoEmAndamento = false;
        window.clearTimeout(tokenTimeout);
        mostrarPreview();
      }
    });
  }

  function abrirModal(tipo) {
    refs.billType.value = tipo;
    refs.modalTitle.textContent = tipo === 'fatura' ? 'Adicionar fatura' : 'Adicionar conta a pagar';
    refs.billMessage.textContent = '';
    refs.modal.classList.add('is-open');
    refs.modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => $('#nomeLancamento')?.focus(), 80);
  }

  function fecharModal() {
    refs.modal.classList.remove('is-open');
    refs.modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function adicionarLancamento(event) {
    event.preventDefault();
    const nome = $('#nomeLancamento').value.trim();
    const valor = Number($('#valorLancamento').value);
    const vencimento = $('#dataLancamento').value;
    const categoria = $('#categoriaLancamento').value;
    const tipo = refs.billType.value;

    if (!nome || !Number.isFinite(valor) || valor <= 0 || !vencimento) {
      refs.billMessage.textContent = 'Informe nome, valor maior que zero e data de vencimento.';
      return;
    }

    const lancamento = {
      id: `local-${Date.now()}`,
      nome,
      valor,
      vencimento,
      categoria,
      tipo,
      pago: false,
      origem: backendAutenticado ? 'Aguardando confirmação do backend' : 'Somente nesta visualização'
    };
    lancamentosLocais.unshift(lancamento);
    renderizarContasPagar();

    if (backendAutenticado) {
      const enviado = enviarMensagemBackend({ tipo: 'adicionar_lancamento', lancamento });
      if (enviado) mostrarToast('Lançamento enviado ao backend para salvar.');
      else mostrarToast('Lançamento adicionado somente nesta visualização.');
    } else {
      mostrarToast('Lançamento adicionado nesta visualização. A gravação será conectada ao backend depois.');
    }

    refs.billForm.reset();
    fecharModal();
  }

  function solicitarConexaoBanco() {
    if (!backendAutenticado) {
      mostrarToast('Conecte o banco após a autenticação segura do backend.');
      return;
    }
    if (aguardandoConnectToken) return;
    aguardandoConnectToken = true;
    const enviado = enviarMensagemBackend({ tipo: 'gerar_connect_token' });
    if (!enviado) {
      aguardandoConnectToken = false;
      mostrarToast('Não foi possível comunicar com o backend.');
      return;
    }
    mostrarToast('Preparando conexão segura com a Pluggy...');
  }

  function abrirPluggyConnect(connectToken) {
    if (!connectToken) {
      mostrarToast('O backend não retornou o Connect Token.');
      return;
    }
    if (typeof window.PluggyConnect !== 'function') {
      mostrarToast('Pluggy Connect não foi carregado nesta página.');
      return;
    }
    pluggyConnect = new window.PluggyConnect({
      connectToken,
      onSuccess: (itemData) => {
        const itemId = itemData?.item?.id || itemData?.id;
        if (!itemId) {
          mostrarToast('A Pluggy não retornou o identificador da conexão.');
          return;
        }
        if (!enviarMensagemBackend({ tipo: 'salvar_item_pluggy', item_id: itemId })) {
          mostrarToast('A conexão foi autorizada, mas a sessão do backend foi encerrada.');
          return;
        }
        mostrarToast('Conexão recebida. Salvando seu banco...');
      },
      onError: (error) => {
        console.error('Erro no Pluggy Connect:', error);
        mostrarToast(error?.message || 'Não foi possível conectar o banco.');
      },
      onClose: () => console.info('Pluggy Connect fechado.')
    });
    pluggyConnect.init();
  }

  function iniciarCampoEstelar() {
    const canvas = $('#dashboardStarfield');
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let stars = [];
    let frame = 0;
    let lastTime = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = Array.from({ length: Math.min(190, Math.max(75, Math.floor(width * height / 8500))) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: .35 + Math.random() * 1.1,
        a: .2 + Math.random() * .58,
        vx: (Math.random() - .5) * .012,
        vy: (Math.random() - .5) * .009,
        phase: Math.random() * 6.28
      }));
    };

    const draw = (time) => {
      const delta = Math.min(32, time - (lastTime || time));
      lastTime = time;
      context.clearRect(0, 0, width, height);
      stars.forEach((star) => {
        if (!reduceMotion) {
          star.x += star.vx * delta;
          star.y += star.vy * delta;
          if (star.x < 0) star.x = width;
          if (star.x > width) star.x = 0;
          if (star.y < 0) star.y = height;
          if (star.y > height) star.y = 0;
        }
        const shimmer = reduceMotion ? 0 : (Math.sin(time * .001 + star.phase) + 1) * .16;
        context.beginPath();
        context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        context.fillStyle = `rgba(232, 214, 255, ${Math.min(.95, star.a + shimmer)})`;
        context.shadowBlur = star.r > 1 ? 8 : 4;
        context.shadowColor = 'rgba(184, 131, 255, .8)';
        context.fill();
      });
      context.shadowBlur = 0;
      if (!reduceMotion) frame = window.requestAnimationFrame(draw);
    };

    resize();
    draw(0);
    if (!reduceMotion) frame = window.requestAnimationFrame(draw);
    window.addEventListener('resize', () => {
      window.cancelAnimationFrame(frame);
      resize();
      draw(0);
      if (!reduceMotion) frame = window.requestAnimationFrame(draw);
    }, { passive: true });
  }

  function configurarEventos() {
    if (refs.date) refs.date.textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date());
    definirUsuario(nomeDaSessao || 'Visitante');

    $$('.dashboard-nav a').forEach((link) => link.addEventListener('click', () => {
      $$('.dashboard-nav a').forEach((item) => item.classList.remove('is-current'));
      link.classList.add('is-current');
    }));

    $$('#alternarSaldo').forEach((button) => button.addEventListener('click', () => {
      saldoVisivel = !saldoVisivel;
      const ids = ['saldoTotal', 'entradasMes', 'despesasMes', 'totalInvestido', 'resumoInvestimentos', 'totalCategorias'];
      ids.forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;
        if (saldoVisivel) {
          element.dataset.originalValue = element.dataset.originalValue || element.textContent;
          element.textContent = element.dataset.originalValue;
        } else {
          if (!element.dataset.originalValue) element.dataset.originalValue = element.textContent;
          element.textContent = '••••••';
        }
      });
      button.setAttribute('aria-pressed', String(!saldoVisivel));
      button.setAttribute('aria-label', saldoVisivel ? 'Ocultar saldo' : 'Mostrar saldo');
    }));

    $$('[data-open-bill]').forEach((button) => button.addEventListener('click', () => abrirModal(button.dataset.openBill)));
    $$('[data-close-modal]').forEach((button) => button.addEventListener('click', fecharModal));
    refs.billForm?.addEventListener('submit', adicionarLancamento);
    refs.modal?.addEventListener('click', (event) => { if (event.target.classList.contains('dashboard-modal__backdrop')) fecharModal(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && refs.modal?.classList.contains('is-open')) fecharModal(); });

    $('#botaoConectarBanco')?.addEventListener('click', solicitarConexaoBanco);
    $('#botaoSair')?.addEventListener('click', () => {
      try {
        sessionStorage.removeItem('usuario');
        sessionStorage.removeItem(CONFIG.sessionTokenKey);
        sessionStorage.removeItem('plugID');
      } catch (error) { console.warn('Não foi possível limpar a sessão:', error); }
      window.location.href = 'index.html';
    });
    $('#verTodasTransacoes')?.addEventListener('click', () => mostrarToast('A listagem completa de transações será adicionada na próxima etapa.'));
  }

  // API pública: permite que futuras partes do frontend atualizem o painel sem reescrever renderizadores.
  // Também serve para testes locais no console: VGDashboard.aplicarDadosPluggy({...}).
  window.VGDashboard = {
    aplicarDadosPluggy: aplicarDadosFinanceiros,
    aplicarDadosBackend: aplicarDadosFinanceiros,
    obterEstado: () => ({ backendAutenticado, dados: dadosAtuais }),
    solicitarAtualizacao: solicitarDadosDashboard
  };

  iniciarCampoEstelar();
  configurarEventos();
  mostrarPreview();
  iniciarAutenticacaoBackend();
})();
