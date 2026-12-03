/* Resize the viewport without passing handle gestures to the globe camera. */
(() => {
  const shell = document.getElementById('globeShell');
  const workspace = document.querySelector('.workspace');
  const left = document.querySelector('.left-rail');
  const right = document.querySelector('.right-rail');
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  new ResizeObserver(() => {
    shell.style.setProperty('--map-height', `${shell.clientHeight}px`);
    shell.style.setProperty('--map-width', `${shell.clientWidth}px`);
  }).observe(shell);

  for (const edge of ['left', 'right', 'bottom']) {
    const handle = document.createElement('div');
    handle.className = `map-resize map-resize-${edge}`;
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', edge === 'bottom' ? 'horizontal' : 'vertical');
    handle.setAttribute('aria-label', edge === 'bottom' ? '调整地图高度' : `调整地图${edge === 'left' ? '左' : '右'}边界`);
    handle.title = '拖动调整地图大小；方向键微调；双击恢复';
    shell.append(handle);
    let start;
    function measure() {
      return {height: shell.getBoundingClientRect().height, width: shell.clientWidth,
        left: left.getBoundingClientRect().width, right: right.getBoundingClientRect().width};
    }
    function resize(dx, dy, original) {
      if (edge === 'bottom') {
        document.body.classList.add('map-layout-expanded');
        shell.style.height = `${clamp(original.height + dy, 320, Math.max(1000, innerHeight * 2))}px`;
        shell.classList.add('map-height-custom');
      } else {
        const key = edge === 'left' ? 'left' : 'right';
        const value = clamp(original[key] + (edge === 'left' ? dx : -dx), 180, original[key] + original.width - 360);
        workspace.style.setProperty('--rail-left', `${key === 'left' ? value : original.left}px`);
        workspace.style.setProperty('--rail-right', `${key === 'right' ? value : original.right}px`);
      }
      handle.setAttribute('aria-valuenow', Math.round(edge === 'bottom' ? shell.getBoundingClientRect().height : shell.clientWidth));
    }
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      start = {...measure(), x: e.clientX, y: e.clientY};
      handle.setPointerCapture(e.pointerId);
      handle.classList.add('dragging');
    });
    handle.addEventListener('pointermove', e => {
      if (start) resize(e.clientX - start.x, e.clientY - start.y, start);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      handle.addEventListener(event, () => { start = null; handle.classList.remove('dragging'); });
    }
    handle.addEventListener('keydown', e => {
      const delta = {ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20]}[e.key];
      if (delta) { e.preventDefault(); resize(...delta, measure()); }
    });
    handle.addEventListener('dblclick', () => {
      shell.style.removeProperty('height');
      shell.classList.remove('map-height-custom');
      document.body.classList.remove('map-layout-expanded');
      workspace.style.removeProperty('--rail-left');
      workspace.style.removeProperty('--rail-right');
    });
  }
})();
