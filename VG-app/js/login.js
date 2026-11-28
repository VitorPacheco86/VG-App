/* Login e WebSocket. Responsabilidade exclusiva da página login.html. */
(() => {
  'use strict';

  const socket = new WebSocket('ws://localhost:8765');
  const formulario = document.getElementById('formLogin');
  const mensagem = document.getElementById('mensagem');
  const botaoLogin = document.getElementById('botaoLogin');
  const campoNome = document.getElementById('nome');
  const campoSenha = document.getElementById('senha');

  let nomeEmAutenticacao = '';
  let loginEmAndamento = false;
  let timeoutResposta = 0;

  const definirMensagem = (texto, tipo = 'info') => {
    mensagem.textContent = texto;
    mensagem.className = 'signup-form-message login-message';
    if (texto) mensagem.classList.add(`is-${tipo}`);
  };

  const finalizarTentativa = () => {
    loginEmAndamento = false;
    botaoLogin.disabled = false;
    if (timeoutResposta) {
      window.clearTimeout(timeoutResposta);
      timeoutResposta = 0;
    }
  };

  // Campo estelar com movimento lento, brilho e meteoros ocasionais.
  const iniciarCampoEstelar = () => {
    const canvas = document.getElementById('loginStarfield');
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let stars = [];
    let meteors = [];
    let frameId = 0;
    let lastTime = 0;
    let nextMeteor = 3400 + Math.random() * 4200;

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
          vx: .38 + Math.random() * .4,
          vy: .18 + Math.random() * .28,
          life: 0,
          duration: 700 + Math.random() * 450,
          length: 34 + Math.random() * 45
        });
        nextMeteor = time + 5500 + Math.random() * 7800;
      }

      meteors = meteors.filter((meteor) => meteor.life < meteor.duration);
      meteors.forEach((meteor) => {
        meteor.life += delta;
        const opacity = Math.max(0, 1 - meteor.life / meteor.duration);
        context.beginPath();
        context.moveTo(meteor.x, meteor.y);
        context.lineTo(meteor.x - meteor.length, meteor.y - meteor.length * .48);
        context.strokeStyle = `rgba(219, 190, 255, ${opacity * .72})`;
        context.lineWidth = 1.2;
        context.shadowBlur = 12;
        context.shadowColor = '#b98af7';
        context.stroke();
        meteor.x += meteor.vx * delta;
        meteor.y += meteor.vy * delta;
      });

      context.shadowBlur = 0;
      if (!movimentoReduzido) frameId = window.requestAnimationFrame(draw);
    };

    resize();
    draw(0);
    if (!movimentoReduzido) frameId = window.requestAnimationFrame(draw);
    window.addEventListener('resize', () => {
      window.cancelAnimationFrame(frameId);
      resize();
      draw(0);
      if (!movimentoReduzido) frameId = window.requestAnimationFrame(draw);
    }, { passive: true });
  };

  iniciarCampoEstelar();

  // Mostrar/ocultar senha sem modificar o valor que será enviado ao backend.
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
    finalizarTentativa();
    definirMensagem('Não foi possível conectar ao servidor. Verifique se o WB.py está em execução.', 'error');
  });

  socket.addEventListener('close', () => {
    console.log('Conexão com o servidor encerrada.');
    if (loginEmAndamento) {
      finalizarTentativa();
      definirMensagem('A conexão com o servidor foi encerrada. Atualize a página e tente novamente.', 'error');
    }
  });

  socket.addEventListener('message', (event) => {
    let resposta;
    try {
      resposta = JSON.parse(event.data);
    } catch (error) {
      console.error('Resposta inválida do servidor:', event.data, error);
      if (loginEmAndamento) {
        finalizarTentativa();
        definirMensagem('O servidor enviou uma resposta que não conseguimos interpretar.', 'error');
      }
      return;
    }

    console.log('Resposta do servidor:', resposta);

    if (resposta.status === 'sucesso') {
      finalizarTentativa();
      const usuario = resposta.usuario || nomeEmAutenticacao;
      try {
        sessionStorage.setItem('usuario', usuario);
        // O WB.py deve passar a devolver session_token após validar as credenciais.
        const sessionToken = resposta.session_token || resposta.sessionToken || resposta.token;
        if (sessionToken) sessionStorage.setItem('vg_session_token', sessionToken);
      } catch (error) {
        console.warn('Não foi possível salvar a sessão:', error);
      }
      definirMensagem('Login realizado! Preparando seu espaço financeiro...', 'success');
      botaoLogin.disabled = true;
      window.setTimeout(() => {
        if (typeof window.vgNavigateTo === 'function') window.vgNavigateTo('dashboard.html');
        else window.location.href = 'dashboard.html';
      }, 450);
      return;
    }

    if (resposta.status === 'erro_login' || resposta.status === 'erro') {
      finalizarTentativa();
      definirMensagem(resposta.mensagem || 'Não foi possível entrar. Confira seu nome e sua senha.', 'error');
      return;
    }

    if (loginEmAndamento) {
      finalizarTentativa();
      definirMensagem(resposta.mensagem || 'O servidor retornou uma resposta inesperada.', 'error');
    }
  });

  formulario.addEventListener('submit', (event) => {
    event.preventDefault();
    if (loginEmAndamento) return;

    nomeEmAutenticacao = campoNome.value.trim();
    const senha = campoSenha.value;

    if (!nomeEmAutenticacao) {
      definirMensagem('Digite seu nome de usuário para continuar.', 'error');
      campoNome.focus();
      return;
    }
    if (!senha) {
      definirMensagem('Digite sua senha para continuar.', 'error');
      campoSenha.focus();
      return;
    }
    if (socket.readyState !== WebSocket.OPEN) {
      definirMensagem('Servidor desconectado. Inicie o WB.py e tente novamente.', 'error');
      return;
    }

    loginEmAndamento = true;
    botaoLogin.disabled = true;
    definirMensagem('Verificando seus dados...', 'info');

    socket.send(JSON.stringify({
      tipo: 'login',
      nome: nomeEmAutenticacao,
      senha
    }));

    // Evita deixar o botão travado caso o backend não envie nenhuma resposta.
    timeoutResposta = window.setTimeout(() => {
      if (!loginEmAndamento) return;
      finalizarTentativa();
      definirMensagem('O servidor não respondeu ao login. Confira o fluxo de resposta do WB.py e tente novamente.', 'error');
    }, 12000);
  });
})();
