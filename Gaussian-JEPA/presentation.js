(() => {
  "use strict";
  const figure = document.querySelector('.hero-visual');
  const play = document.querySelector('#story-play');
  const label = document.querySelector('#story-play-label');
  const symbol = play.querySelector('.play-symbol');
  const steps = [...document.querySelectorAll('[data-story-step]')];
  const bars = [...document.querySelectorAll('.walkthrough-progress i')];
  const rotate = document.querySelector('#viewer-rotate');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let playing = false, timer = 0, advancing = false, startedRotation = false;
  let lastStep = -1;

  function run(action) { advancing = true; try { action(); } finally { advancing = false; } }
  function stop(finished = false, keepRotation = false) {
    clearTimeout(timer);
    playing = false;
    figure.dataset.playing = 'false';
    play.setAttribute('aria-pressed', 'false');
    label.textContent = finished ? 'Replay guided tour' : 'Play guided tour';
    symbol.textContent = '▶';
    if (!keepRotation && startedRotation && rotate.getAttribute('aria-pressed') === 'true') run(() => rotate.click());
    startedRotation = false;
    bars.forEach(bar => bar.classList.remove('is-current'));
  }
  function showStep(index) {
    run(() => steps[index].click());
    // The renderer stops rotation on every task change. During the explicit
    // tour only, restart it after the new task has been applied.
    if (!reduced && !rotate.disabled && rotate.getAttribute('aria-pressed') !== 'true') run(() => rotate.click());
    bars.forEach((bar, i) => {
      bar.classList.toggle('is-complete', i < index);
      bar.classList.toggle('is-current', i === index);
    });
    timer = setTimeout(() => {
      if (index < steps.length - 1) showStep(index + 1);
      else { bars.forEach(bar => bar.classList.add('is-complete')); stop(true); }
    }, 6000);
  }
  play.addEventListener('click', () => {
    if (playing) { stop(); return; }
    playing = true;
    figure.dataset.playing = 'true';
    play.setAttribute('aria-pressed', 'true');
    label.textContent = 'Stop guided tour';
    symbol.textContent = '■';
    startedRotation = !reduced && rotate.getAttribute('aria-pressed') !== 'true';
    showStep(0);
  });
  function manualInteraction(event) {
    if (playing && !advancing && !event.target.closest('#story-play')) stop(false, Boolean(event.target.closest('#viewer-rotate')));
  }
  figure.addEventListener('pointerdown', manualInteraction);
  figure.addEventListener('click', manualInteraction);
  figure.addEventListener('change', manualInteraction);
  figure.addEventListener('wheel', manualInteraction, {passive:true});
  figure.addEventListener('keydown', event => { if (event.key !== 'Tab') manualInteraction(event); });
  document.addEventListener('keydown', event => { if (playing && event.key === 'Escape') stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
  new IntersectionObserver(entries => { if (!entries[0].isIntersecting && playing) stop(); }).observe(figure);
  const enable = () => { play.disabled = steps[0].disabled; };
  document.addEventListener('gaussian-story-ready', enable);
  enable();
  document.querySelector('.hero-actions .primary').addEventListener('click', () => {
    if (playing) stop();
    requestAnimationFrame(() => {
      const canvas = document.querySelector('#hero-canvas');
      if (!canvas.hidden) canvas.focus({preventScroll:true});
      else if (!play.disabled) play.focus({preventScroll:true});
    });
  });
  document.addEventListener('gaussian-story-state', event => {
    figure.dataset.activeStoryStep = String(event.detail.step);
    if (event.detail.step !== lastStep && !reduced) {
      document.querySelector('.story-explanation').animate(
        [{opacity:.45, transform:'translateY(5px)'},{opacity:1, transform:'translateY(0)'}],
        {duration:250, easing:'ease-out'}
      );
    }
    lastStep = event.detail.step;
  });

  const nav = [...document.querySelectorAll('.site-header nav a')];
  const sections = nav.map(a => document.querySelector(a.hash));
  let frame = 0;
  function readingPosition() {
    frame = 0;
    const available = document.documentElement.scrollHeight - innerHeight;
    document.documentElement.style.setProperty('--reading-progress', available > 0 ? String(Math.min(1, Math.max(0, scrollY / available))) : '0');
    let current = -1;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= 160) current = i; });
    nav.forEach((link, i) => { if (i === current) link.setAttribute('aria-current','location'); else link.removeAttribute('aria-current'); });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(readingPosition); }
  addEventListener('scroll', schedule, {passive:true});
  addEventListener('resize', schedule);
  readingPosition();
})();
