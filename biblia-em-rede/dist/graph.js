const turn = Math.PI * (3 - Math.sqrt(5));

function graphPalette(canvas) {
  const style = getComputedStyle(canvas);
  const color = (key) => style.getPropertyValue(`--graph-${key}`).trim();
  return {
    colors: { AT: color('at'), NT: color('nt'), note: color('note'), root: color('root') },
    center: color('center'), middle: color('middle'), edge: color('edge'),
    stars: color('stars'), line: color('line'), activeLine: color('active-line'),
  };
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
    for (const [from, to] of edges) {
      const a = display.get(from);
      const b = display.get(to);
      if (!a || !b) continue;
      const highlight = hovered && (hovered === from || hovered === to);
      ctx.strokeStyle = highlight ? palette.activeLine : palette.line;
      ctx.lineWidth = highlight ? 1.3 : .72;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }
    const labels = [];
    for (const node of projected) {
      const active = node.id === hovered;
      const color = palette.colors[node.root ? 'root' : node.type];
      const radius = (node.root ? 7 : active ? 5.5 : 2.6 + node.weight * .43) * node.perspective;
      ctx.fillStyle = `${color}${node.root ? '33' : '20'}`;
      ctx.beginPath();
      ctx.arc(node.sx, node.sy, radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(node.sx, node.sy, radius, 0, Math.PI * 2);
      ctx.fill();
      if (node.root || active || node.weight > 2 && node.depth < .38) labels.push(node);
    }
    labels.sort((a, b) => Number(b.root || b.id === hovered) - Number(a.root || a.id === hovered));
    const placed = [];
    for (const node of labels) {
      const primary = node.root || node.id === hovered;
      const label = node.label.length > 28 ? `${node.label.slice(0, 25)}…` : node.label;
      ctx.font = `${primary ? '600 ' : ''}${primary ? 13 : 11}px ui-monospace, Consolas, monospace`;
      const labelWidth = ctx.measureText(label).width;
      const x = Math.min(width - labelWidth - 8, Math.max(8, node.sx + 10));
      const y = node.sy - 8;
      if (!primary && placed.some(([left, top, right]) => x < right && x + labelWidth > left && Math.abs(y - top) < 15)) continue;
      placed.push([x, y, x + labelWidth]);
      ctx.strokeStyle = palette.edge;
      ctx.lineWidth = 3;
      ctx.strokeText(label, x, y);
      ctx.fillStyle = palette.colors[node.root ? 'root' : node.type];
      ctx.fillText(label, x, y);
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
    return [...projected].reverse().find((node) => Math.hypot(node.sx - x, node.sy - y) < (node.root ? 19 : 13));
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
    set(nodes, links) {
      const grouped = {};
      points = nodes.map((node) => {
        if (node.root) return { ...node, x: 0, y: 0, z: 0 };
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
