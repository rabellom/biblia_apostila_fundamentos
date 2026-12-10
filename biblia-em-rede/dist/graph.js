const turn = Math.PI * (3 - Math.sqrt(5));

function graphPalette(canvas) {
  const style = getComputedStyle(canvas);
  const color = (key) => style.getPropertyValue(`--graph-${key}`).trim();
  return {
    colors: { AT: color('at'), NT: color('nt'), note: color('note'), lesson: color('lesson'), handout: color('handout'), root: color('root') },
    center: color('center'), middle: color('middle'), edge: color('edge'),
    stars: color('stars'), line: color('line'), activeLine: color('active-line'),
  };
}

const isLesson = (type) => type === 'lesson' || type === 'handout';

function wrapLabel(ctx, label, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of label.split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines;
}

export function createGraph(canvas, onSelect) {
  const ctx = canvas.getContext('2d');
  let points = [];
  let edges = [];
  let projected = [];
  let width = 0;
  let height = 0;
  let yaw = -.32;
  let pitch = .23;
  let zoom = 1;
  let hovered = '';
  let drag = null;
  let dense = false;
  let palette = graphPalette(canvas);

  function project(point) {
    const x = point.x * Math.cos(yaw) - point.z * Math.sin(yaw);
    const z = point.x * Math.sin(yaw) + point.z * Math.cos(yaw);
    const y = point.y * Math.cos(pitch) - z * Math.sin(pitch);
    const depth = point.y * Math.sin(pitch) + z * Math.cos(pitch);
    const perspective = 1 / (1 + depth * .42);
    const scale = Math.min(width, height) * .36 * zoom * perspective;
    return { ...point, sx: width / 2 + x * scale, sy: height / 2 + y * scale, depth, perspective };
  }

  function draw() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const gradient = ctx.createRadialGradient(width * .5, height * .5, 8, width * .5, height * .5, Math.max(width, height) * .52);
    gradient.addColorStop(0, palette.center);
    gradient.addColorStop(.62, palette.middle);
    gradient.addColorStop(1, palette.edge);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = palette.stars;
    for (let i = 0; i < 310; i++) {
      const radius = Math.sqrt(i / 310) * Math.min(width, height) * .46;
      const x = width / 2 + Math.cos(i * turn) * radius;
      const y = height / 2 + Math.sin(i * turn) * radius;
      ctx.beginPath();
      ctx.arc(x, y, i % 9 === 0 ? 1 : .47, 0, Math.PI * 2);
      ctx.fill();
    }
    projected = points.map(project).sort((a, b) => b.depth - a.depth);
    const display = new Map(projected.map((node) => [node.id, node]));
    const base = new Path2D();
    const highlighted = new Path2D();
    for (const [from, to, active] of edges) {
      const a = display.get(from);
      const b = display.get(to);
      if (!a || !b) continue;
      const line = active || hovered === from || hovered === to ? highlighted : base;
      line.moveTo(a.sx, a.sy);
      line.lineTo(b.sx, b.sy);
    }
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = dense ? .38 : .72;
    ctx.globalAlpha = dense ? .36 : 1;
    ctx.stroke(base);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.65;
    ctx.strokeStyle = palette.activeLine;
    ctx.stroke(highlighted);

    const backgroundNodes = new Map();
    const foregroundNodes = [];
    const labels = [];
    for (const node of projected) {
      const active = node.active || node.id === hovered;
      if (node.root || active || node.weight > 2 && node.depth < .38 && !dense) labels.push(node);
      if (dense && !node.root && !active) {
        if (!backgroundNodes.has(node.type)) backgroundNodes.set(node.type, new Path2D());
        const path = backgroundNodes.get(node.type);
        const radius = (isLesson(node.type) ? 2.8 : 1.05 + node.weight * .2) * node.perspective;
        path.moveTo(node.sx + radius, node.sy);
        path.arc(node.sx, node.sy, radius, 0, Math.PI * 2);
      } else foregroundNodes.push(node);
    }
    for (const [type, path] of backgroundNodes) {
      ctx.fillStyle = palette.colors[type];
      ctx.globalAlpha = isLesson(type) ? .9 : .58;
      ctx.fill(path);
    }
    ctx.globalAlpha = 1;

    for (const node of foregroundNodes) {
      const active = node.active || node.id === hovered;
      const color = palette.colors[node.root ? 'root' : node.type];
      const radius = (node.root ? 7.5 : active ? 5.8 : 2.6 + node.weight * .43) * node.perspective;
      ctx.fillStyle = `${color}${node.root || active ? '40' : '20'}`;
      ctx.beginPath();
      ctx.arc(node.sx, node.sy, radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(node.sx, node.sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    const priority = (node) => node.id === hovered ? 3 : node.root ? 2 : node.active ? 1 : 0;
    labels.sort((a, b) => priority(b) - priority(a));
    const placed = [];
    for (const node of labels) {
      const primary = priority(node) >= 2;
      ctx.font = `${primary ? '600 ' : ''}${primary ? 13 : 11}px ui-monospace, Consolas, monospace`;
      const limit = Math.min(primary ? 275 : 172, width * (primary ? .78 : .4));
      const lesson = isLesson(node.type);
      const lines = lesson ? wrapLabel(ctx, node.label, limit) : [node.label.length > 28 ? `${node.label.slice(0, 25)}…` : node.label];
      const labelWidth = Math.min(limit, Math.max(...lines.map((line) => ctx.measureText(line).width)));
      const lineHeight = primary ? 16 : 13;
      const labelHeight = lines.length * lineHeight;
      const candidates = node.sx >= width / 2 ? [node.sx + 10, node.sx - labelWidth - 10] : [node.sx - labelWidth - 10, node.sx + 10];
      const xPositions = candidates.map((x) => Math.min(width - labelWidth - 8, Math.max(8, x)));
      const tops = lesson ? [node.sy - labelHeight / 2, node.sy - labelHeight - 10, node.sy + 11] : [node.sy - 20];
      const choices = tops.flatMap((top) => xPositions.map((left) => [left, Math.max(3, Math.min(top, height - labelHeight - 28))]));
      const available = choices.find(([x, y]) => !placed.some(([left, top, right, bottom]) =>
        x < right + 4 && x + labelWidth + 4 > left && y < bottom + 4 && y + labelHeight + 4 > top));
      if (!available && !primary) continue;
      const [x, y] = available || choices[0];
      placed.push([x, y, x + labelWidth, y + labelHeight]);
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = 3;
      ctx.fillStyle = palette.colors[node.root ? 'root' : node.type];
      for (const [i, line] of lines.entries()) {
        const baseline = y + (i + 1) * lineHeight - 3;
        ctx.strokeText(line, x, baseline, limit);
        ctx.fillText(line, x, baseline, limit);
      }
    }
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  function hit(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let closest;
    let distance = Infinity;
    for (const node of projected) {
      const delta = Math.hypot(node.sx - x, node.sy - y);
      const radius = node.root ? 19 : node.active || isLesson(node.type) || !dense ? 13 : 6;
      if (delta > radius) continue;
      const score = delta / radius;
      if (score < distance) { closest = node; distance = score; }
    }
    return closest;
  }

  function changeZoom(factor) {
    zoom = Math.min(3, Math.max(.48, zoom * factor));
    draw();
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    drag = { x: event.clientX, y: event.clientY, yaw, pitch };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag && event.isPrimary) {
      yaw = drag.yaw + (event.clientX - drag.x) * .012;
      pitch = drag.pitch + (event.clientY - drag.y) * .012;
    } else if (event.pointerType === 'mouse') {
      hovered = hit(event)?.id || '';
      canvas.style.cursor = hovered ? 'pointer' : 'grab';
    }
    draw();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!drag || !event.isPrimary) return;
    const moved = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
    drag = null;
    const node = moved < 7 ? hit(event) : null;
    if (node) onSelect(node);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { hovered = ''; draw(); });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    changeZoom(Math.exp(-event.deltaY * .0014));
  }, { passive: false });
  new ResizeObserver(resize).observe(canvas);

  return {
    changeZoom,
    refreshTheme() { palette = graphPalette(canvas); draw(); },
    reset() { yaw = -.32; pitch = .23; zoom = 1; draw(); },
    set(nodes, links, { dense: compact = false } = {}) {
      dense = compact;
      const grouped = {};
      points = nodes.map((node) => {
        if (node.root) return { ...node, x: 0, y: 0, z: 0 };
        if (node.position) {
          const [x, y, z] = node.position;
          return { ...node, x, y, z };
        }
        const index = grouped[node.type] = (grouped[node.type] || 0) + 1;
        const cluster = { AT: [-.46, -.31, .12], NT: [.45, .09, -.17], note: [-.17, .51, .1] }[node.type];
        const distance = .16 + Math.min(.69, Math.sqrt(index / 36) * .72);
        const angle = index * turn;
        return { ...node, x: cluster[0] + Math.cos(angle) * distance, y: cluster[1] + Math.sin(angle) * distance, z: cluster[2] + Math.cos(angle * 1.7) * .61 };
      });
      edges = links;
      hovered = '';
      resize();
    },
  };
}
