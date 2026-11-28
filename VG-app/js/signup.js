/* Cadastro, WebSocket e integração Pluggy. Responsabilidade exclusiva da página cadastro.html. */
(() => {
  'use strict';

  const socket = new WebSocket('ws://localhost:8765');
  const formulario = document.getElementById('formCadastro');
  const mensagem = document.getElementById('mensagem');
  const mensagemConexao = document.getElementById('mensagemConexao');
  const etapaCadastro = document.getElementById('etapaCadastro');
  const etapaConexao = document.getElementById('etapaConexao');
  const botaoCadastro = document.getElementById('botaoCadastro');
  const botaoConectar = document.getElementById('botaoConectar');
  const botaoDepois = document.getElementById('botaoDepois');
  const signupProgress = document.getElementById('signupProgress');
  const stepNumber = document.getElementById('stepNumber');

  // Campo estelar animado: partículas em diferentes profundidades se deslocam
  // lentamente pelo céu, com alguns rastros ocasionais de estrelas cadentes.
  const iniciarCampoEstelar = () => {
    const canvas = document.getElementById('signupStarfield');
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let stars = [];
    let meteors = [];
    let frameId = 0;
    let lastTime = 0;
    let nextMeteor = 3200 + Math.random() * 4300;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(220, Math.max(90, Math.floor((width * height) / 6500)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: .35 + Math.random() * 1.25,
        alpha: .24 + Math.random() * .62,
        vx: (Math.random() - .4) * .0045,
        vy: (Math.random() - .55) * .0055,
        phase: Math.random() * Math.PI * 2,
        twinkle: .0007 + Math.random() * .0017
      }));
    };

    const draw = (time) => {
      const delta = Math.min(32, time - (lastTime || time));
      lastTime = time;
      context.clearRect(0, 0, width, height);

      stars.forEach((star) => {
        if (!movimentoReduzido) {
          star.x += star.vx * delta;
          star.y += star.vy * delta;
          if (star.x < -4) star.x = width + 4;
          if (star.x > width + 4) star.x = -4;
          if (star.y < -4) star.y = height + 4;
          if (star.y > height + 4) star.y = -4;
        }

        const shimmer = movimentoReduzido ? 0 : (Math.sin(time * star.twinkle + star.phase) + 1) * .2;
        const opacity = Math.min(.98, star.alpha + shimmer);
        context.beginPath();
        context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(230, 211, 255, ${opacity})`;
        context.shadowBlur = star.radius > 1 ? 9 : 4;
        context.shadowColor = 'rgba(176, 123, 255, .82)';
        context.fill();
      });

      if (!movimentoReduzido && time > nextMeteor) {
        meteors.push({
          x: Math.random() * width * .82 + width * .08,
          y: Math.random() * height * .42,
          vx: 0.38 + Math.random() * .4,
          vy: 0.18 + Math.random() * .28,
          life: 0,
          duration: 700 + Math.random() * 450,
          length: 34 + Math.random() * 45
        });
        nextMeteor = time + 5500 + Math.random() * 7800;
      }

      meteors = meteors.filter((meteor) => meteor.life < meteor.duration);
      meteors.forEach((meteor) => {
        meteor.life += delta;
        meteor.x += meteor.vx * delta;
        meteor.y += meteor.vy * delta;
        const opacity = Math.sin(Math.PI * meteor.life / meteor.duration) * .72;
        const tail = context.createLinearGradient(
          meteor.x, meteor.y, meteor.x - meteor.length, meteor.y - meteor.length * .45
        );
        tail.addColorStop(0, `rgba(248, 235, 255, ${opacity})`);
        tail.addColorStop(1, 'rgba(174, 119, 245, 0)');
        context.beginPath();
        context.moveTo(meteor.x, meteor.y);
        context.lineTo(meteor.x - meteor.length, meteor.y - meteor.length * .45);
        context.strokeStyle = tail;
        context.lineWidth = 1.35;
        context.shadowBlur = 12;
        context.shadowColor = 'rgba(190, 143, 255, .9)';
        context.stroke();
      });

      context.shadowBlur = 0;
      if (!movimentoReduzido) frameId = window.requestAnimationFrame(draw);
    };

    resize();
    draw(0);
    window.addEventListener('resize', () => {
      window.cancelAnimationFrame(frameId);
      resize();
      if (!movimentoReduzido) frameId = window.requestAnimationFrame(draw);
    }, { passive: true });
    if (!movimentoReduzido) frameId = window.requestAnimationFrame(draw);
  };

  iniciarCampoEstelar();

  let usuarioAtual = null;
  let pluggyConnect = null;
  let aguardandoToken = false;
  let cadastroEmAndamento = false;

  const definirMensagem = (elemento, texto, tipo = 'info') => {
    if (!elemento) return;
    elemento.textContent = texto;
    elemento.className = elemento.id === 'mensagemConexao'
      ? 'signup-form-message signup-form-message--connection'
      : 'signup-form-message';
    if (texto) elemento.classList.add(`is-${tipo}`);
  };

  const alternarEtapa = () => {
    etapaCadastro.classList.add('is-switching');
    window.setTimeout(() => {
      etapaCadastro.hidden = true;
      etapaCadastro.classList.remove('is-switching', 'is-active');
      etapaConexao.hidden = false;
      etapaConexao.classList.add('is-active');
      signupProgress.style.width = '100%';
      stepNumber.textContent = '02';
      definirMensagem(mensagemConexao, 'Sua conta foi criada. Agora você pode conectar seu banco.', 'success');
    }, 260);
  };

  // Mostra/oculta senhas sem alterar os valores enviados ao servidor.
  document.querySelectorAll('[data-toggle-password]').forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const input = document.getElementById(toggle.dataset.togglePassword);
      if (!input) return;
      const mostrar = input.type === 'password';
      input.type = mostrar ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(mostrar));
      toggle.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    });
  });

  socket.addEventListener('open', () => {
    console.log('Conectado ao servidor WebSocket!');
  });

  socket.addEventListener('error', () => {
    console.error('Erro na conexão WebSocket.');
    definirMensagem(mensagem, 'Não foi possível conectar ao servidor. Verifique se o WB.py está em execução.', 'error');
    botaoCadastro.disabled = false;
    cadastroEmAndamento = false;
    definirMensagem(mensagemConexao, 'Conexão com o servidor indisponível.', 'error');
    botaoConectar.disabled = false;
    aguardandoToken = false;
  });

  socket.addEventListener('close', () => {
    console.log('Conexão com o servidor encerrada.');
    if (!etapaCadastro.hidden && cadastroEmAndamento) {
      definirMensagem(mensagem, 'A conexão com o servidor foi encerrada. Atualize a página e tente novamente.', 'error');
      botaoCadastro.disabled = false;
      cadastroEmAndamento = false;
    }
  });

  socket.addEventListener('message', (event) => {
    let resposta;
    try {
      resposta = JSON.parse(event.data);
    } catch (error) {
      console.error('Resposta inválida do servidor:', event.data, error);
      definirMensagem(mensagem, 'O servidor enviou uma resposta que não conseguimos interpretar.', 'error');
      botaoCadastro.disabled = false;
      cadastroEmAndamento = false;
      return;
    }

    console.log('Resposta do servidor:', resposta);

    // Cadastro realizado.
    if (resposta.status === 'sucesso_cadastro') {
      usuarioAtual = resposta.usuario;
      cadastroEmAndamento = false;

      if (!usuarioAtual) {
        definirMensagem(mensagem, 'Cadastro realizado, mas o servidor não retornou o usuário.', 'error');
        botaoCadastro.disabled = false;
        return;
      }

      sessionStorage.setItem('usuario', usuarioAtual);
      // O backend pode devolver session_token quando o cadastro tambem autenticar a sessao.
      const sessionToken = resposta.session_token || resposta.sessionToken || resposta.token;
      if (sessionToken) sessionStorage.setItem('vg_session_token', sessionToken);
      botaoCadastro.disabled = true;
      definirMensagem(mensagem, 'Cadastro realizado com sucesso!', 'success');
      alternarEtapa();
    }
    else if (resposta.status === 'erro_cadastro') {
      cadastroEmAndamento = false;
      botaoCadastro.disabled = false;
      definirMensagem(mensagem, resposta.mensagem || 'Não foi possível criar a conta.', 'error');
    }

    // Connect Token recebido.
    else if (resposta.status === 'connect_token') {
      aguardandoToken = false;
      botaoConectar.disabled = false;
      const token = resposta.connectToken;
      if (!token) {
        definirMensagem(mensagemConexao, 'O servidor não enviou o Connect Token.', 'error');
        return;
      }
      abrirPluggy(token);
    }
    else if (resposta.status === 'erro_connect_token') {
      aguardandoToken = false;
      botaoConectar.disabled = false;
      definirMensagem(mensagemConexao, resposta.mensagem || 'Não foi possível iniciar a conexão bancária.', 'error');
    }

    // ID do item bancário salvo no usuário atual.
    else if (resposta.status === 'item_salvo') {
      definirMensagem(mensagemConexao, 'Conta bancária conectada com sucesso! Entrando no VG App...', 'success');
      window.setTimeout(() => {
        if (typeof window.vgNavigateTo === 'function') window.vgNavigateTo('dashboard.html');
        else window.location.href = 'dashboard.html';
      }, 850);
    }
    else if (resposta.status === 'erro_item') {
      definirMensagem(mensagemConexao, resposta.mensagem || 'Erro ao salvar a conexão bancária.', 'error');
    }
    else if (resposta.status === 'erro_login') {
      definirMensagem(mensagem, resposta.mensagem || 'Não foi possível autenticar.', 'error');
    }
    else {
      console.warn('Status não tratado pelo frontend:', resposta.status);
      if (!etapaCadastro.hidden && cadastroEmAndamento) {
        cadastroEmAndamento = false;
        botaoCadastro.disabled = false;
        definirMensagem(mensagem, resposta.mensagem || 'O servidor retornou uma resposta inesperada.', 'error');
      } else if (!etapaConexao.hidden) {
        botaoConectar.disabled = false;
        aguardandoToken = false;
        definirMensagem(mensagemConexao, resposta.mensagem || 'O servidor retornou uma resposta inesperada.', 'error');
      }
    }
  });

  // Envia o cadastro mantendo o contrato de mensagem esperado pelo WB.py.
  formulario.addEventListener('submit', (event) => {
    event.preventDefault();
    if (cadastroEmAndamento) return;

    const nome = document.getElementById('nome').value.trim();
    const senha = document.getElementById('senha').value;
    const confirmarSenha = document.getElementById('confirmarSenha').value;

    if (!nome) {
      definirMensagem(mensagem, 'Digite seu nome para continuar.', 'error');
      document.getElementById('nome').focus();
      return;
    }
    if (!senha || !confirmarSenha) {
      definirMensagem(mensagem, 'Preencha os dois campos de senha.', 'error');
      return;
    }
    if (senha !== confirmarSenha) {
      definirMensagem(mensagem, 'As senhas não coincidem. Confira os campos.', 'error');
      document.getElementById('confirmarSenha').focus();
      return;
    }
    if (socket.readyState !== WebSocket.OPEN) {
      definirMensagem(mensagem, 'Servidor desconectado. Inicie o WB.py e tente novamente.', 'error');
      return;
    }

    cadastroEmAndamento = true;
    botaoCadastro.disabled = true;
    definirMensagem(mensagem, 'Criando seu universo financeiro...', 'info');
    socket.send(JSON.stringify({ tipo: 'cadastro', nome, senha }));
  });

  // Solicita ao backend um Connect Token Pluggy.
  botaoConectar.addEventListener('click', () => {
    if (socket.readyState !== WebSocket.OPEN) {
      definirMensagem(mensagemConexao, 'Servidor desconectado. Tente novamente.', 'error');
      return;
    }
    if (aguardandoToken) return;

    aguardandoToken = true;
    botaoConectar.disabled = true;
    definirMensagem(mensagemConexao, 'Preparando uma conexão segura com seu banco...', 'info');
    socket.send(JSON.stringify({ tipo: 'gerar_connect_token' }));
  });

  function abrirPluggy(token) {
    if (typeof PluggyConnect === 'undefined') {
      definirMensagem(mensagemConexao, 'Não foi possível carregar o Pluggy Connect. Verifique sua conexão.', 'error');
      return;
    }

    definirMensagem(mensagemConexao, 'Aguardando autorização bancária...', 'info');
    pluggyConnect = new PluggyConnect({
      connectToken: token,
      onSuccess: (itemData) => {
        console.log('Conexão Pluggy realizada:', itemData);
        const itemId = itemData.item?.id || itemData.id;

        if (!itemId) {
          definirMensagem(mensagemConexao, 'A conexão foi realizada, mas não recebemos o identificador do banco.', 'error');
          return;
        }
        if (socket.readyState !== WebSocket.OPEN) {
          definirMensagem(mensagemConexao, 'A conexão bancária foi autorizada, mas perdemos a comunicação com o servidor. Entre novamente e tente salvar a conexão.', 'error');
          return;
        }

        definirMensagem(mensagemConexao, 'Conexão realizada! Salvando sua conta...', 'info');
        // Importante: o nome da chave é item_id, igual ao esperado no WB.py.
        socket.send(JSON.stringify({ tipo: 'salvar_item_pluggy', item_id: itemId }));
      },
      onError: (erro) => {
        console.error('Erro Pluggy:', erro);
        definirMensagem(mensagemConexao, erro?.message || 'Não foi possível conectar sua conta.', 'error');
        botaoConectar.disabled = false;
      },
      onClose: () => {
        console.log('Pluggy Connect fechado.');
      }
    });

    pluggyConnect.init();
  }

  // Mantém o comportamento atual: permitir seguir ao dashboard sem conectar agora.
  botaoDepois.addEventListener('click', () => {
    if (typeof window.vgNavigateTo === 'function') window.vgNavigateTo('dashboard.html');
    else window.location.href = 'dashboard.html';
  });
})();
