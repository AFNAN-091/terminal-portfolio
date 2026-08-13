(() => {
  const canvas = document.getElementById("matrix");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const glyphs = "01<>[]{}/\\|$#@*+=AlexPORTFOLIO";
  let columns = [];
  let raf = 0;
  let last = 0;
  let active = true;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine)");

  function color() {
    const styles = getComputedStyle(document.documentElement);
    return styles.getPropertyValue("--phosphor").trim() || "#3dff9a";
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const fontSize = window.innerWidth < 640 ? 12 : 14;
    const cols = Math.ceil(window.innerWidth / fontSize);
    columns = Array.from({ length: cols }, () => Math.random() * -40);
    ctx.font = `${fontSize}px "IBM Plex Mono", monospace`;
  }

  function frame(ts) {
    if (!active || reduced.matches) return;
    if (ts - last < 42) {
      raf = requestAnimationFrame(frame);
      return;
    }
    last = ts;

    const fontSize = window.innerWidth < 640 ? 12 : 14;
    ctx.fillStyle = "rgba(7, 11, 9, 0.085)";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.fillStyle = color();

    columns.forEach((y, i) => {
      const ch = glyphs[(Math.random() * glyphs.length) | 0];
      const x = i * fontSize;
      ctx.globalAlpha = 0.18 + Math.random() * 0.35;
      ctx.fillText(ch, x, y * fontSize);
      if (y * fontSize > window.innerHeight && Math.random() > 0.975) {
        columns[i] = 0;
      } else {
        columns[i] = y + 0.85 + Math.random() * 0.4;
      }
    });
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (reduced.matches || !finePointer.matches) {
      canvas.style.display = "none";
      return;
    }
    canvas.style.display = "block";
    active = true;
    resize();
    ctx.fillStyle = "#070b09";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    active = false;
    cancelAnimationFrame(raf);
  }

  window.MatrixRain = {
    start,
    stop,
    burst() {
      if (reduced.matches) return;
      canvas.style.display = "block";
      active = true;
      for (let i = 0; i < columns.length; i += 1) {
        columns[i] = Math.random() * -20;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
      setTimeout(() => {
        /* keep running softly after burst */
      }, 0);
    },
  };

  window.addEventListener("resize", () => {
    if (active) resize();
  });

  reduced.addEventListener("change", start);
  start();
})();
