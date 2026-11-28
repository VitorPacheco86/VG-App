/* JavaScript exclusivo da página inicial. Não contém login, Pluggy ou WebSocket. */
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Revela os blocos suavemente ao entrarem na área visível.
  const revealItems = document.querySelectorAll('[data-reveal]');

  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14 });

    revealItems.forEach((item) => revealObserver.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  }

  // Campo de estrelas em canvas: leve, responsivo e sem dependências externas.
  const canvas = document.getElementById('starfield');
  const context = canvas?.getContext('2d');

  if (!canvas || !context) return;

  let stars = [];
  let width = 0;
  let height = 0;
  let animationFrame = 0;

  const makeStars = () => {
    const density = Math.min(190, Math.max(70, Math.floor((width * height) / 8500)));
    stars = Array.from({ length: density }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 1.15 + 0.25,
      alpha: Math.random() * 0.56 + 0.16,
      speed: Math.random() * 0.012 + 0.003,
      phase: Math.random() * Math.PI * 2
    }));
  };

  const resize = () => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * pixelRatio);
    canvas.height = Math.floor(height * pixelRatio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    makeStars();
    draw(0);
  };

  const draw = (time) => {
    context.clearRect(0, 0, width, height);

    stars.forEach((star) => {
      const pulse = reduceMotion ? 0 : (Math.sin(time * star.speed + star.phase) + 1) * 0.22;
      const opacity = Math.min(0.92, star.alpha + pulse);
      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      context.fillStyle = `rgba(224, 205, 255, ${opacity})`;
      context.shadowBlur = star.radius > 1 ? 7 : 3;
      context.shadowColor = 'rgba(177, 127, 255, .72)';
      context.fill();
    });

    context.shadowBlur = 0;
    if (!reduceMotion) animationFrame = window.requestAnimationFrame(draw);
  };

  resize();
  window.addEventListener('resize', () => {
    window.cancelAnimationFrame(animationFrame);
    resize();
    if (!reduceMotion) animationFrame = window.requestAnimationFrame(draw);
  }, { passive: true });

  if (!reduceMotion) animationFrame = window.requestAnimationFrame(draw);
})();
