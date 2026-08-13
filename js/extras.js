/** Optional games & effects used by terminal.js */
window.PortfolioExtras = {
  cowsay(text, width = 40) {
    const words = String(text || "moo").split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      if ((line + " " + word).trim().length > width) {
        lines.push(line.trim());
        line = word;
      } else {
        line = `${line} ${word}`.trim();
      }
    });
    if (line) lines.push(line);
    const max = Math.max(...lines.map((l) => l.length), 1);
    const top = ` ${"_".repeat(max + 2)}`;
    const bottom = ` ${"-".repeat(max + 2)}`;
    const body = lines.map((l, i) => {
      const pad = " ".repeat(max - l.length);
      if (lines.length === 1) return `< ${l}${pad} >`;
      if (i === 0) return `/ ${l}${pad} \\`;
      if (i === lines.length - 1) return `\\ ${l}${pad} /`;
      return `| ${l}${pad} |`;
    });
    const cow = [
      "        \\   ^__^",
      "         \\  (oo)\\_______",
      "            (__)\\       )\\/\\",
      "                ||----w |",
      "                ||     ||",
    ];
    return [top, ...body, bottom, ...cow];
  },

  confetti(root = document.body) {
    const canvas = document.createElement("canvas");
    canvas.className = "confetti";
    canvas.setAttribute("aria-hidden", "true");
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = "100vw";
      canvas.style.height = "100vh";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const colors = ["#3dff9a", "#f0c674", "#7fd4c4", "#ff6b6b", "#7fd4ff"];
    const bits = Array.from({ length: 90 }, () => ({
      x: Math.random() * window.innerWidth,
      y: -20 - Math.random() * 120,
      w: 4 + Math.random() * 5,
      h: 6 + Math.random() * 8,
      vy: 2 + Math.random() * 3.5,
      vx: -2 + Math.random() * 4,
      rot: Math.random() * Math.PI,
      vr: -0.2 + Math.random() * 0.4,
      color: colors[(Math.random() * colors.length) | 0],
    }));

    let frame = 0;
    let raf = 0;
    const tick = () => {
      frame += 1;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      bits.forEach((b) => {
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vr;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      });
      if (frame < 96) raf = requestAnimationFrame(tick);
      else {
        cancelAnimationFrame(raf);
        canvas.remove();
      }
    };
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      raf = requestAnimationFrame(tick);
    } else {
      canvas.remove();
    }
  },

  createTopPanel(skills, mount) {
    const panel = document.createElement("div");
    panel.className = "line top-panel";
    const flat = Object.entries(skills).flatMap(([group, items]) =>
      items.map((item) => ({ group, ...item }))
    );
    const rows = flat
      .sort((a, b) => b.level - a.level)
      .slice(0, 8)
      .map((item, i) => {
        const load = Math.max(5, Math.min(99, item.level + Math.round((Math.random() - 0.5) * 8)));
        return `<div class="top-row"><span class="line--dim">${String(i + 1).padStart(2, "0")}</span> <span class="line--ok">${item.name.padEnd(18)}</span> <span class="top-meter"><i style="--level:${load}%"></i></span> <span class="line--warn">${load}%</span> <span class="line--dim">${item.group}</span></div>`;
      })
      .join("");
    panel.innerHTML = `<div class="line--accent">top - portfolio processes</div><div class="line--dim">CPU: skills · Mem: curiosity · Tasks: ${flat.length}</div>${rows}`;
    mount.appendChild(panel);
    return panel;
  },

  startQuiz({ questions, printLine, onDone, wait }) {
    let index = 0;
    let score = 0;
    let active = true;

    const ask = async () => {
      if (!active) return;
      if (index >= questions.length) {
        active = false;
        printLine(`Quiz complete: ${score}/${questions.length}`, score === questions.length ? "ok" : "warn");
        onDone?.(score, questions.length);
        return null;
      }
      const q = questions[index];
      printLine(`Q${index + 1}. ${q.prompt}`, "accent");
      q.choices.forEach((choice, i) => {
        printLine(`  ${i + 1}) ${choice}`);
      });
      printLine("Answer with: quiz 1 | quiz 2 | quiz 3", "dim");
      return q;
    };

    return {
      get active() {
        return active;
      },
      async begin() {
        printLine("Portfolio quiz — how well do you know me?", "ok");
        await wait(120);
        return ask();
      },
      async answer(n) {
        if (!active) return;
        const q = questions[index];
        if (!q) return;
        const pick = Number(n) - 1;
        if (Number.isNaN(pick) || pick < 0 || pick >= q.choices.length) {
          printLine("Pick 1, 2, or 3.", "warn");
          return;
        }
        if (pick === q.answer) {
          score += 1;
          printLine("Correct.", "ok");
        } else {
          printLine(`Nope — answer was: ${q.choices[q.answer]}`, "error");
        }
        index += 1;
        await wait(180);
        return ask();
      },
      abort() {
        active = false;
        printLine("Quiz aborted.", "warn");
      },
    };
  },

  figletLite(text) {
    // Minimal block letters for short words
    const map = {
      A: ["█▀█", "█▀█", "▀ ▀"],
      H: ["█ █", "███", "█ █"],
      S: ["▀▀█", "▀▀▄", "██▀"],
      N: ["█▄█", "█ █", "█ █"],
      I: ["█", "█", "█"],
      " ": [" ", " ", " "],
    };
    const chars = String(text || "")
      .toUpperCase()
      .split("")
      .filter((c) => map[c]);
    if (!chars.length) return ["(figlet)", text];
    const rows = [0, 1, 2].map((r) => chars.map((c) => map[c][r]).join(" "));
    return rows;
  },
};
