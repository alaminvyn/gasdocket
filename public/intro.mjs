const palette = {
  violet: ['#b7a2ff', '#825afc', '#4c31a2', '#231b52'],
  blue: ['#a3b9ff', '#5576f8', '#304cb5', '#151f54'],
  silver: ['#ecf1ff', '#a1b1e6', '#6476b1', '#2b3b71'],
  amber: ['#ffe4a3', '#fbbd65', '#bb6f35', '#67412e'],
};
const limit = value => Math.max(0, Math.min(1, value));
const ease = value => { const t = limit(value); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const lerp = (a, b, t) => a.map((n, index) => mix(n, b[index], t));
const points = [
  [-1,0,-0.65], [1,0,-0.65], [1,0,0.65], [-1,0,0.65],
  [-1,-0.14,-0.65], [1,-0.14,-0.65], [1,-0.14,0.65], [-1,-0.14,0.65],
];

function stage(canvas, seconds, hero = false) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const unit = Math.min(width / 8.9, height / 4.7);
  const origin = [width * .5, height * .50];
  const angle = .59;
  function project([x, y, z]) {
    const along = z * Math.cos(angle) + x * Math.sin(angle);
    const across = x * Math.cos(angle) - z * Math.sin(angle);
    const perspective = 8.2 / (8.2 + along);
    return [origin[0] + across * unit * perspective,
      origin[1] + (along * .49 - y * .88) * unit * perspective];
  }
  function path(vertices) {
    ctx.beginPath();
    vertices.forEach((point, index) => {
      const [x, y] = project(point);
      if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
  }
  function line(vertices, color, size = 1) {
    path(vertices); ctx.strokeStyle = color; ctx.lineWidth = size; ctx.stroke();
  }
  function fill(vertices, color, edge) {
    path(vertices); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function tile(position, color, scale, alpha = 1) {
    const p = ([x,y,z]) => [position[0] + x * scale, position[1] + y * scale, position[2] + z * scale];
    const vertices = points.map(p);
    const [shine, face, side, edge] = palette[color];
    ctx.globalAlpha = alpha;
    fill([1, 2, 6, 5].map(i => vertices[i]), edge, shine + '49');
    fill([2, 3, 7, 6].map(i => vertices[i]), side, shine + '66');
    const [ax, ay] = project(vertices[0]);
    const [bx, by] = project(vertices[2]);
    const gradient = ctx.createLinearGradient(ax, ay, bx, by);
    gradient.addColorStop(0, shine);
    gradient.addColorStop(.38, face);
    gradient.addColorStop(1, side);
    fill(vertices.slice(0, 4), gradient, shine);
    for (let i = 0; i < 4; i++) {
      const z = -.33 + i * .21;
      line([p([-.69, .005, z]), p([i === 3 ? .17 : .59, .005, z])], '#f1efff93');
      line([p([.70, .005, z]), p([.77, .005, z])], '#ffffffb0', 1.5);
    }
    ctx.globalAlpha = 1;
  }

  ctx.clearRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(...origin, 3, ...origin, width * .46);
  glow.addColorStop(0, hero ? '#5141d845' : '#4e39b842');
  glow.addColorStop(1, '#19153200');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
  const floor = -.78;
  for (let i = -5; i < 6; i++) {
    line([[i, floor, -5], [i, floor, 5]], '#aaa3ef12');
    line([[-5, floor, i], [5, floor, i]], '#aaa3ef12');
  }
  for (let i = 0; i < 23; i++) {
    const t = i * 2.39996;
    const p = project([Math.cos(t) * (1.7 + i % 5 * .48), floor + .015, Math.sin(t) * (1.7 + i % 5 * .48)]);
    ctx.fillStyle = i % 3 ? '#b1b2f05e' : '#ab92ffad';
    ctx.fillRect(p[0], p[1], i % 3 ? 2 : 3, 2);
  }

  if (hero) {
    [['silver', [-1.02,-.20,-1.27], .82], ['blue', [.10,.01,-.17], .93],
      ['violet', [.85,.36,.95], 1.02]].forEach(([color, point, scale], index) =>
      tile([point[0], point[1] + Math.sin(seconds * .83 + index) * .055, point[2]], color, scale));
    return;
  }
  const gather = ease((seconds - .85) / 1.65);
  const split = ease((seconds - 2.45) / .65) * (1 - ease((seconds - 4.08) / .8));
  const resolve = ease((seconds - 4.12) / 1.03);
  const fade = (1 - ease((seconds - 5.18) / .65));
  [['silver', [-1.6,-.36,-1.25]], ['blue', [-.8,.07,0]], ['violet', [1.62,.36,1.16]]].forEach(([color, start], index) => {
    const p = lerp(start, [0, -.19 + index * .25, 0], gather);
    const arrive = ease((seconds - index * .13) / .5);
    line([[start[0] * 1.65,-.38,start[2] * 1.52], [p[0],-.38,p[2]]],
      color === 'blue' ? '#7490ff6b' : '#b9a2ff7a', 2);
    tile(p, color, .9 + gather * .13, arrive * fade * (1 - split * .23));
  });
  if (split > .005) {
    tile([-1.85 * split, .04, 1.19 * split], 'amber', .68, split * fade);
    tile([1.78 * split, .34, -.72 * split], 'violet', .68, split * fade);
  }
  if (resolve > .005) tile([0, .64, 0], 'blue', .83, resolve * fade);
}

export function animateHero(canvas) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame;
  const paint = time => {
    if (!canvas.isConnected) return;
    stage(canvas, time / 1000, true);
    if (!motion.matches) frame = requestAnimationFrame(paint);
  };
  paint(0);
  return () => cancelAnimationFrame(frame);
}

export function wireIntro(isStudio) {
  const dialog = document.querySelector('#intro');
  const canvas = document.querySelector('#intro-canvas');
  const phase = document.querySelector('#intro-phase');
  const progress = document.querySelector('#intro-progress');
  const brand = document.querySelector('#intro-brand');
  const launch = document.querySelector('#launch');
  const replay = document.querySelector('#replay');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame;
  let shown = false;
  function close() {
    cancelAnimationFrame(frame);
    if (dialog.open) dialog.close();
    try { sessionStorage.setItem('gasdocket-intro-seen', '1'); } catch {}
  }
  function open() {
    if (dialog.open) return;
    shown = true;
    dialog.showModal();
    const started = performance.now();
    const render = time => {
      const seconds = motion.matches ? 6.4 : Math.min(6.4, (time - started) / 1000);
      stage(canvas, seconds);
      brand.classList.toggle('visible', seconds >= 5.55);
      launch.disabled = seconds < 6.4;
      phase.textContent = seconds < 1.6 ? 'Three independent reports' :
        seconds < 2.7 ? 'Encrypted aggregation' : seconds < 4.08 ? 'Balanced total. Two exceptions.' :
        seconds < 5.48 ? 'Correction reconciled' : 'GasDocket';
      progress.value = seconds / 6.4;
      if (seconds < 6.4 && dialog.open) frame = requestAnimationFrame(render);
    };
    render(started);
  }
  replay.addEventListener('click', open);
  launch.addEventListener('click', close);
  document.querySelector('#skip-intro').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  let seen = false;
  try { seen = Boolean(sessionStorage.getItem('gasdocket-intro-seen')); } catch {}
  if (isStudio && !seen && !shown) open();
}
