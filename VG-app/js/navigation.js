/* Navegação e transição cinematográfica entre páginas. Não contém autenticação. */
(() => {
  'use strict';

  const curtain = document.getElementById('vgPageTransition');
  const emberCanvas = document.getElementById('vgBurnCanvas');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!curtain) return;

  const destinationByFile = new Map([
    ['login.html', 'login'],
    ['cadastro.html', 'signup'],
    ['dashboard.html', 'dashboard']
  ]);

  let navigationStarted = false;
  let emberFrame = 0;

  const animateEmbers = (duration) => {
    if (!emberCanvas || reduceMotion) return;
    const context = emberCanvas.getContext('2d');
    if (!context) return;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      emberCanvas.width = Math.floor(window.innerWidth * ratio);
      emberCanvas.height = Math.floor(window.innerHeight * ratio);
      emberCanvas.style.width = `${window.innerWidth}px`;
      emberCanvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    resize();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const particles = [];
    let startedAt = 0;
    let lastTime = 0;

    const frame = (time) => {
      if (!startedAt) startedAt = time;
      const elapsed = time - startedAt;
      const delta = Math.min(28, time - (lastTime || time));
      lastTime = time;
      const progress = Math.min(1, elapsed / duration);
      const frontierY = (-.02 + progress * 1.04) * height;

      context.clearRect(0, 0, width, height);
      for (let i = 0; i < 5; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: frontierY + (Math.random() - .5) * 27,
          vx: (Math.random() - .5) * 1.3,
          vy: -(.35 + Math.random() * 2.35),
          radius: .7 + Math.random() * 2.1,
          life: 360 + Math.random() * 760,
          age: 0,
          alpha: .42 + Math.random() * .58,
          tail: 4 + Math.random() * 16
        });
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const particle = particles[i];
        particle.age += delta;
        particle.x += particle.vx * delta * .055;
        particle.y += particle.vy * delta * .055;
        const lifeProgress = particle.age / particle.life;
        if (lifeProgress >= 1) {
          particles.splice(i, 1);
          continue;
        }

        const alpha = particle.alpha * (1 - lifeProgress);
        context.beginPath();
        context.moveTo(particle.x, particle.y);
        context.lineTo(particle.x - particle.vx * particle.tail, particle.y + particle.tail * .42);
        context.strokeStyle = `rgba(216, 180, 255, ${alpha * .55})`;
        context.lineWidth = particle.radius * .8;
        context.shadowBlur = 10;
        context.shadowColor = 'rgba(177, 116, 255, .95)';
        context.stroke();

        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(247, 231, 255, ${alpha})`;
        context.shadowBlur = 14;
        context.shadowColor = 'rgba(186, 132, 255, .95)';
        context.fill();
      }

      context.shadowBlur = 0;
      if (elapsed < duration || particles.length) {
        emberFrame = window.requestAnimationFrame(frame);
      } else {
        context.clearRect(0, 0, width, height);
      }
    };

    window.cancelAnimationFrame(emberFrame);
    emberFrame = window.requestAnimationFrame(frame);
  };

  // A página de destino lê a chave no início do carregamento e continua a mesma frente luminosa.
  let incomingTarget = null;
  try {
    incomingTarget = sessionStorage.getItem('vg-page-transition');
    if (incomingTarget === 'login' || incomingTarget === 'signup' || incomingTarget === 'dashboard') {
      sessionStorage.removeItem('vg-page-transition');
    } else {
      incomingTarget = null;
    }
  } catch (error) {
    console.warn('Não foi possível acessar sessionStorage:', error);
  }

  if (incomingTarget) {
    document.body.classList.add('vg-rebuilding');
    curtain.classList.add('is-covered');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        curtain.classList.add('is-revealing');
        animateEmbers(1480);
      });
    });

    curtain.addEventListener('animationend', (event) => {
      if (event.animationName !== 'vg-burn-reveal') return;
      curtain.classList.remove('is-covered', 'is-revealing');
      document.documentElement.classList.remove('vg-transition-in');
      window.setTimeout(() => document.body.classList.remove('vg-rebuilding'), 420);
    });
  }

  // Navegação compartilhada: pode ser chamada por links ou após login/cadastro.
  const navegarPara = (destino, target) => {
    if (navigationStarted) return;
    navigationStarted = true;

    if (reduceMotion || !curtain) {
      window.location.href = destino;
      return;
    }

    try {
      sessionStorage.setItem('vg-page-transition', target);
    } catch (error) {
      console.warn('A transição continuará sem sessionStorage:', error);
    }

    curtain.classList.remove('is-revealing', 'is-covered');
    curtain.classList.add('is-covering');
    animateEmbers(1220);
    window.setTimeout(() => { window.location.href = destino; }, 1240);
  };

  // API utilizada pelo login e cadastro depois de uma autenticação bem-sucedida.
  window.vgNavigateTo = (arquivo) => {
    const url = new URL(arquivo, window.location.href);
    const file = url.pathname.split('/').pop();
    const target = destinationByFile.get(file);
    if (!target) {
      window.location.href = url.href;
      return;
    }
    navegarPara(url.href, target);
  };

  // Intercepta links para manter a mesma transição entre landing, login, cadastro e dashboard.
  document.querySelectorAll('a[href]').forEach((link) => {
    const file = link.getAttribute('href')?.split(/[?#]/)[0].split('/').pop();
    const target = destinationByFile.get(file);
    if (!target) return;

    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navegarPara(link.href, target);
    });
  });
})();
