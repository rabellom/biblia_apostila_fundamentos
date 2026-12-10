const paths = {
  logo: '<path d="M12 2v20M5.5 8.5h13M8.5 22h7m-9-15 2 1.5L6.5 10m11-3-2 1.5 2 1.5M10 4l2 2 2-2"/>',
  book: '<path d="M12 6v14m0-14C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Z"/>',
  graph: '<circle cx="5" cy="12" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="19" cy="16" r="2"/><circle cx="9" cy="19" r="2"/><path d="m6.7 10.9 6.6-4.7m2.4.7 2.6 7.2M7 12.5l10.1 3m-6 3 5.9-2"/>',
  notes: '<path d="M7 3h7l5 5v13H5V3h2Zm7 0v6h5M8 13h8m-8 4h8"/>',
  search: '<circle cx="10.7" cy="10.7" r="5.9"/><path d="m15 15 4 4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  strong: '<path d="M6 19 12 5l6 14M8 15h8M3 19h5m8 0h5"/>',
  link: '<path d="m9 15 6-6m-6 4-1 1a3.55 3.55 0 0 1-5-5l4-4a3.55 3.55 0 0 1 5 0m0 14a3.55 3.55 0 0 0 5 0l4-4a3.55 3.55 0 0 0-5-5l-1 1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  focus: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/>',
  pen: '<path d="m15 5 4 4M4 20l5-1L20 8a1.5 1.5 0 0 0 0-2l-2-2a1.5 1.5 0 0 0-2 0L5 15z"/>',
  undo: '<path d="M8 7l-4 4 4 4m-4-4h11a4 4 0 0 1 4 4v2"/>',
  redo: '<path d="m16 7 4 4-4 4m4-4H9a4 4 0 0 0-4 4v2"/>',
};

export function renderIcons(root = document) {
  for (const mark of root.querySelectorAll('[data-icon]:empty')) {
    const path = paths[mark.dataset.icon];
    if (path) mark.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  }
}
