export const inkTools = {
  ballpoint: { width: 2, opacity: .92, color: '#285b99', darkColor: '#91baff', profile: [.65, .65] },
  pencil: { width: 3, opacity: .65, color: '#b53b57', darkColor: '#ff9da9', profile: [.36, .9] },
  ink: { width: 3, opacity: 1, color: '#272321', darkColor: '#f0ede5', profile: [.2, 1.45] },
  brush: { width: 10, opacity: .85, color: '#5b3380', darkColor: '#c5a4f0', profile: [.15, 1.85] },
  marker: { width: 14, opacity: .38, color: '#efc247' },
  text: { width: 1, opacity: .38, color: '#efc247' },
};

export function paintStroke(ctx, stroke) {
  const { points, type, width, opacity, color } = stroke;
  if (!points.length) return;
  const [base, sensitivity] = inkTools[type].profile || [1, 0];
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = opacity;
  const dot = ([x, y], radius) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  if (points.length === 1) {
    dot(points[0], width * (base + points[0][2] * sensitivity) / 2);
    return;
  }
  if (type === 'marker') {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...points[0].slice(0, 2));
    for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
    ctx.stroke();
    return;
  }
  for (let i = 1; i < points.length; i++) {
    const [x, y, pressure] = points[i];
    const previous = points[i - 1];
    const mean = (pressure + previous[2]) / 2;
    ctx.lineWidth = width * (base + mean * sensitivity);
    ctx.globalAlpha = type === 'pencil' ? opacity * (.4 + .52 * mean) : opacity;
    ctx.beginPath();
    ctx.moveTo(previous[0], previous[1]);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (type !== 'pencil') continue;
    ctx.globalAlpha = opacity * .28;
    for (let grain = 0; grain < 5; grain++) {
      const angle = (i * 1.9 + grain * 2.4);
      const distance = ctx.lineWidth * (.32 + grain * .11);
      dot([x + Math.cos(angle) * distance, y + Math.sin(angle) * distance], .2 + mean * .24);
    }
  }
}

export function strokeBounds(points) {
  let top = Infinity;
  let bottom = -Infinity;
  for (const [, y] of points) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  return [top, bottom];
}

export function touchesStroke([x, y], stroke) {
  const radius = 8 + stroke.width / 2;
  if (y < stroke.bounds[0] - radius || y > stroke.bounds[1] + radius) return false;
  return stroke.points.some(([bx, by], i) => {
    const [ax, ay] = stroke.points[Math.max(0, i - 1)];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(ax + dx * t - x, ay + dy * t - y) <= radius;
  });
}
