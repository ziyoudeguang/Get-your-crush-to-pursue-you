
(() => {
  'use strict';

  const ticker = document.querySelector('.ticker');
  const track = ticker?.querySelector('.ticker-track');

  if (!ticker || !track) return;

  // 保存原始文案，只生成一次模板
  const template = document.createElement('div');
  template.className = 'ticker-group';

  while (track.firstChild) {
    template.appendChild(track.firstChild);
  }

  let resizeTimer = 0;
  let animationFrame = 0;

  function buildTicker() {
    if (animationFrame) {
      cancelAnimationFrame(animationFrame);
    }

    animationFrame = requestAnimationFrame(() => {
      animationFrame = 0;

      track.replaceChildren(template.cloneNode(true));

      const firstGroup = track.firstElementChild;
      if (!firstGroup) return;

      const groupWidth = firstGroup.getBoundingClientRect().width;
      const viewportWidth = ticker.getBoundingClientRect().width;

      if (!groupWidth || !viewportWidth) return;

      // 自动复制内容，填满整个滚动区域
      const copyCount = Math.max(
        2,
        Math.ceil((viewportWidth + groupWidth) / groupWidth)
      );

      for (let index = 1; index < copyCount; index += 1) {
        const copy = template.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        track.appendChild(copy);
      }

      // 精确移动一组内容，实现无缝循环
      track.style.setProperty(
        '--ticker-shift',
        `${-groupWidth}px`
      );

      // 控制滚动速度
      track.style.setProperty(
        '--ticker-duration',
        `${Math.max(12, groupWidth / 42)}s`
      );
    });
  }

  function scheduleBuild() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(buildTicker, 120);
  }

  // 初始化
  buildTicker();

  // 等字体加载完成后重新计算
  if (document.fonts?.ready) {
    document.fonts.ready.then(buildTicker).catch(() => {});
  }

  // 监听窗口和容器尺寸变化
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(scheduleBuild);
    observer.observe(ticker);
  } else {
    window.addEventListener('resize', scheduleBuild, {
      passive: true
    });
  }
})();
