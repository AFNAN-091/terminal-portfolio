(() => {
  const data = window.PORTFOLIO;
  if (!data) {
    console.error("PORTFOLIO data missing. Load content.js first.");
    return;
  }

  const outputEl = document.getElementById("output");
  const form = document.getElementById("prompt-form");
  const input = document.getElementById("command-input");
  const screen = document.getElementById("screen");
  const hintsEl = document.getElementById("hints");
  const clockEl = document.getElementById("clock");
  const ghostEl = document.getElementById("ghost");
  const suggestEl = document.getElementById("suggest");
  const caret = document.querySelector(".caret");
  const promptUser = document.getElementById("prompt-user");
  const promptPath = document.getElementById("prompt-path");
  const brandName = document.getElementById("brand-name");
  const brandRole = document.getElementById("brand-role");
  const brandAvail = document.getElementById("brand-avail");
  const statCmds = document.getElementById("stat-cmds");
  const statXp = document.getElementById("stat-xp");
  const statTheme = document.getElementById("stat-theme");
  const statSound = document.getElementById("stat-sound");
  const statUptime = document.getElementById("stat-uptime");
  const windowTitle = document.getElementById("window-title");
  const terminalEl = document.getElementById("terminal");
  const toastEl = document.getElementById("toast");
  const palette = document.getElementById("palette");
  const paletteInput = document.getElementById("palette-input");
  const paletteList = document.getElementById("palette-list");
  const shortcutsDlg = document.getElementById("shortcuts");
  const screensaver = document.getElementById("screensaver");
  const saverCard = document.getElementById("screensaver-card");
  const saverText = document.getElementById("screensaver-text");
  const spotlight = document.getElementById("spotlight");

  brandName.textContent = data.name;
  brandRole.textContent = data.role;
  brandAvail.textContent = data.availability;
  promptUser.textContent = `S@1dur@portfolio`;
  document.title = `${data.name} — Terminal Portfolio`;
  windowTitle.textContent = `S@1dur@portfolio:~`;

  const history = loadHistory();
  let historyIndex = -1;
  let bootDone = false;
  let bootSkip = false;
  let cmdCount = Number(localStorage.getItem("portfolio-cmds") || 0);
  let suggestIndex = 0;
  let suggestItems = [];
  let cwd = "~";
  let lastProjectList = data.projects.map((p) => p.name);
  const startedAt = Date.now();
  const THEMES = ["phosphor", "amber", "ice", "noir"];
  let theme = localStorage.getItem("portfolio-theme") || "phosphor";
  let soundOn = localStorage.getItem("portfolio-sound") === "1";
  let audioCtx = null;
  let idleTimer = null;
  let saverAnim = null;
  let toastTimer = null;
  let lastHashCmd = "";
  let quizSession = null;
  let topTimer = null;
  const konami = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let konamiIdx = 0;
  const unlocked = new Set(JSON.parse(localStorage.getItem("portfolio-achievements") || "[]"));
  const usedCommands = new Set(JSON.parse(localStorage.getItem("portfolio-used") || "[]"));
  const Extras = window.PortfolioExtras || null;

  const ACHIEVEMENTS = [
    { id: "first-boot", title: "Shell Access", desc: "Boot the portfolio terminal", test: () => true },
    { id: "curious", title: "Curious Mind", desc: "Run 5 unique commands", test: () => usedCommands.size >= 5 },
    { id: "explorer", title: "Directory Explorer", desc: "Use cd / ls / tree", test: () => ["cd", "ls", "tree"].every((c) => usedCommands.has(c)) },
    { id: "recruiter", title: "Hiring Mode", desc: "Open hire or contact", test: () => usedCommands.has("hire") || usedCommands.has("contact") },
    { id: "stylist", title: "Theme Hopper", desc: "Change the theme", test: () => usedCommands.has("theme") },
    { id: "archivist", title: "Archivist", desc: "Download the resume", test: () => usedCommands.has("download") },
    { id: "hacker", title: "Rain Dancer", desc: "Trigger matrix mode", test: () => usedCommands.has("matrix") },
    { id: "quiz-kid", title: "Quiz Kid", desc: "Finish the portfolio quiz", test: () => usedCommands.has("quiz") && unlocked.has("quiz-done") },
    { id: "secret", title: "Konami Club", desc: "Unlock the noir theme", test: () => unlocked.has("noir-theme") },
    { id: "completionist", title: "Completionist", desc: "Unlock every other badge", test: () => [...unlocked].filter((id) => id !== "completionist").length >= 9 },
  ];

  function loadHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem("portfolio-history") || "[]");
      return Array.isArray(saved) ? saved.slice(0, 80) : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    localStorage.setItem("portfolio-history", JSON.stringify(history.slice(0, 80)));
  }

  function xpScore() {
    return Math.min(100, usedCommands.size * 8 + unlocked.size * 6);
  }

  function updateXp() {
    const xp = xpScore();
    statXp.innerHTML = `xp ${xp}<span class="xp-fill"><i style="--xp:${xp}%"></i></span>`;
  }

  function persistProgress() {
    localStorage.setItem("portfolio-achievements", JSON.stringify([...unlocked]));
    localStorage.setItem("portfolio-used", JSON.stringify([...usedCommands]));
    localStorage.setItem("portfolio-cmds", String(cmdCount));
    updateXp();
  }

  function checkAchievements() {
    ACHIEVEMENTS.forEach((a) => {
      if (unlocked.has(a.id)) return;
      if (a.id === "first-boot") return;
      if (a.id === "completionist" && [...unlocked].filter((id) => id !== "completionist").length < 9) return;
      if (a.test()) {
        unlocked.add(a.id);
        toast(`Achievement: ${a.title}`);
        printLine(`<span class="achieve">★ unlocked:</span> ${escapeHtml(a.title)} — ${escapeHtml(a.desc)}`, "warn");
        beep(780, 0.07);
      }
    });
    if (!unlocked.has("completionist") && unlocked.size >= 7) {
      unlocked.add("completionist");
      toast("Achievement: Completionist");
    }
    persistProgress();
  }

  const TREE = {
    "~": ["about", "projects", "skills", "resume.txt", "contact.txt", "README.md"],
    "~/about": ["bio.txt", "education.txt", "facts.txt"],
    "~/projects": data.projects.map((p) => p.name),
    "~/skills": Object.keys(data.skills),
  };

  const COMMANDS = {
    help: { desc: "List available commands", run: () => printHelp() },
    about: { desc: "Who I am", run: () => printAbout() },
    skills: { desc: "Stack with proficiency bars", run: (a) => printSkills(a[0]) },
    projects: { desc: "Work list / filter by name or tag", run: (a) => printProjects(a) },
    open: { desc: "Open a project link", run: (a) => openProject(a[0]) },
    experience: { desc: "Work history", run: () => printExperience() },
    education: { desc: "Education", run: () => printEducation() },
    contact: { desc: "How to reach me", run: () => printContact() },
    email: { desc: "Copy email to clipboard", run: () => copyEmail() },
    whoami: { desc: "Identity card", run: () => printWhoami() },
    neofetch: { desc: "Alias for whoami", run: () => printWhoami() },
    social: { desc: "Social links", run: () => printSocial() },
    resume: { desc: "Resume summary", run: (a) => printResume(a) },
    download: { desc: "Download resume.txt", run: () => downloadResume() },
    hire: { desc: "Availability & next steps", run: () => printHire() },
    facts: { desc: "Random fun facts", run: () => printFacts() },
    banner: { desc: "Show welcome banner", run: () => printBanner() },
    tour: { desc: "Guided walkthrough", run: () => runTour() },
    search: { desc: "Search portfolio content", run: (a) => searchPortfolio(a.join(" ")) },
    share: { desc: "Copy shareable command link", run: (a) => shareCommand(a[0]) },
    matrix: { desc: "Trigger matrix rain burst", run: () => burstMatrix() },
    theme: { desc: "Themes: phosphor | amber | ice | noir | auto", run: (a) => setTheme(a[0]) },
    tip: { desc: "Tip of the day", run: () => printTip() },
    weather: { desc: "Playful local forecast", run: () => printWeather() },
    time: { desc: "Pretty local time", run: () => printPrettyTime() },
    sound: { desc: "Toggle terminal beeps", run: () => toggleSound() },
    ls: { desc: "List current directory", run: () => printLs() },
    cd: { desc: "Change directory", run: (a) => changeDir(a[0]) },
    cat: { desc: "Read a section file", run: (a) => catFile(a[0]) },
    pwd: { desc: "Print working directory", run: () => printLine(resolvePath(cwd), "accent") },
    date: { desc: "Current date/time", run: () => printLine(new Date().toString(), "accent") },
    echo: { desc: "Echo text back", run: (a) => printLine(escapeHtml(a.join(" "))) },
    history: { desc: "Show command history", run: () => printHistory() },
    clear: { desc: "Clear the screen", run: () => { outputEl.innerHTML = ""; } },
    tree: { desc: "Show portfolio directory tree", run: () => printTree() },
    man: { desc: "Manual for a command", run: (a) => printMan(a[0]) },
    git: { desc: "git status | git log", run: (a) => runGit(a) },
    fortune: { desc: "Random fun fact", run: () => printFortune() },
    now: { desc: "What I'm listening to", run: () => printNow() },
    testimonials: { desc: "Kind words from collaborators", run: () => printTestimonials() },
    quote: { desc: "Alias for testimonials", run: () => printTestimonials() },
    achievements: { desc: "Show unlocked badges + XP", run: () => printAchievements() },
    stats: { desc: "Session & exploration stats", run: () => printStats() },
    shortcuts: { desc: "Keyboard shortcut reference", run: () => openShortcuts() },
    ping: { desc: "Fake latency check", run: () => runPing() },
    top: { desc: "Live skills process monitor", run: () => runTop() },
    quiz: { desc: "Short about-me quiz", run: (a) => runQuiz(a[0]) },
    cowsay: { desc: "ASCII cow says your text", run: (a) => runCowsay(a.join(" ")) },
    figlet: { desc: "Tiny banner text", run: (a) => runFiglet(a.join(" ")) },
    changelog: { desc: "Portfolio version history", run: () => printChangelog() },
    export: { desc: "Download portfolio JSON", run: () => exportJson() },
    book: { desc: "Open booking / email compose", run: () => openBooking() },
    ssh: { desc: "Easter egg", run: (a) => runSsh(a[0]) },
    zoom: { desc: "zoom in | zoom out | zoom reset", run: (a) => runZoom(a[0]) },
    sudo: { desc: "Nice try", run: () => printLine("Permission denied. You're already root of this portfolio.", "warn") },
    exit: { desc: "Nice try", run: () => printLine("Session locked open. Try `hire` or `contact`.", "warn") },
  };

  const HINTS = window.matchMedia("(max-width: 640px)").matches
    ? ["help", "about", "projects", "skills", "hire", "theme"]
    : ["help", "quiz", "top", "projects", "hire", "cowsay hello", "changelog", "theme"];

  applyTheme(theme, false);
  updateSoundStat();
  updateXp();
  statCmds.textContent = `cmds ${cmdCount}`;

  function resolvePath(path) {
    if (path === "~") return `/home/${data.handle}/portfolio`;
    return `/home/${data.handle}/portfolio/${path.replace(/^~\//, "")}`;
  }

  function setPath(next) {
    cwd = next;
    promptPath.textContent = cwd;
    windowTitle.textContent = `${data.handle}@portfolio:${cwd}`;
  }

  function printLine(text = "", className = "") {
    const line = document.createElement("div");
    line.className = `line${className ? ` line--${className}` : ""}`;
    line.innerHTML = text;
    wireCmdLinks(line);
    outputEl.appendChild(line);
    scrollToBottom();
    return line;
  }

  function printLines(lines, className = "") {
    lines.forEach((line) => printLine(escapeHtml(line), className));
  }

  function printBlock(html) {
    const wrap = document.createElement("div");
    wrap.className = "line block";
    wrap.innerHTML = html;
    wireCmdLinks(wrap);
    outputEl.appendChild(wrap);
    scrollToBottom();
  }

  function wireCmdLinks(root) {
    root.querySelectorAll("[data-cmd]").forEach((el) => {
      el.addEventListener("click", () => {
        if (!bootDone) return;
        runFromUi(el.getAttribute("data-cmd"));
      });
    });
  }

  function cmdLink(cmd, label = cmd) {
    return `<button type="button" class="cmd-link" data-cmd="${escapeHtml(cmd)}">${escapeHtml(label)}</button>`;
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function linkify(url, label = url) {
    return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
  }

  function bar(level) {
    return `<span class="skill-bar"><i style="--level:${level}%"></i></span><span class="skill-pct">${level}%</span>`;
  }

  function beep(freq = 520, dur = 0.045, type = "square", gain = 0.03) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.value = gain;
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.stop(audioCtx.currentTime + dur);
    } catch {
      /* ignore */
    }
  }

  function toast(message) {
    toastEl.hidden = false;
    toastEl.textContent = message;
    requestAnimationFrame(() => toastEl.classList.add("is-on"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("is-on");
      setTimeout(() => {
        toastEl.hidden = true;
      }, 220);
    }, 2200);
  }

  function glitch() {
    terminalEl.classList.remove("terminal--glitch");
    void terminalEl.offsetWidth;
    terminalEl.classList.add("terminal--glitch");
  }

  function printBanner() {
    const art = [
      "  ╔═════════════════════════════════╗",
      "  ║  S @ 1 D U R · PORTFOLIO     ║",
      "  ╚═════════════════════════════════╝",
    ];
    art.forEach((row) => printLine(escapeHtml(row), "ok"));
    printLine("");
    printLine(escapeHtml(data.name), "accent");
    printLine(escapeHtml(`${data.role} — ${data.location}`), "dim");
    printLine(escapeHtml(data.tagline));
    printLine("");
    printLine(
      `Status: <span class="line--warn">${escapeHtml(data.availability)}</span> · ${cmdLink("tour")} · ${cmdLink("help")} · ${cmdLink("tip")}`,
      "dim"
    );
    printTip(true);
  }

  function printTip(quiet = false) {
    const tips = data.tips || ["Type help to explore."];
    const tip = tips[Math.floor(Math.random() * tips.length)];
    if (quiet) {
      printLine(`tip ▸ ${escapeHtml(tip)}`, "dim");
      return;
    }
    printLine("Tip of the day", "warn");
    printLine(escapeHtml(tip), "accent");
  }

  function printWeather() {
    const w = data.weather || { city: data.location, conditions: ["Clear"] };
    const condition = w.conditions[Math.floor(Math.random() * w.conditions.length)];
    const temp = 22 + Math.floor(Math.random() * 8);
    printLine(`Weather — ${escapeHtml(w.city)}`, "accent");
    printLine(`  ${escapeHtml(condition)}`);
    printLine(`  ${temp}°C · wind ${(1 + Math.random() * 4).toFixed(1)} m/s · uptime high`, "dim");
    printLine(`  Advice: perfect weather to ${cmdLink("hire")} someone great.`, "ok");
  }

  function printPrettyTime() {
    const now = new Date();
    printLine(now.toLocaleString([], { dateStyle: "full", timeStyle: "medium" }), "accent");
    printLine(`Timezone offset: UTC${now.getTimezoneOffset() <= 0 ? "+" : "-"}${Math.abs(now.getTimezoneOffset() / 60)}`, "dim");
  }

  function printHelp() {
    printLine("Command reference", "accent");
    printLine("");
    Object.entries(COMMANDS).forEach(([name, meta]) => {
      printLine(
        `${cmdLink(name, name.padEnd(12))}<span class="line--dim">${escapeHtml(meta.desc)}</span>`
      );
    });
    printLine("");
    printLine(
      `Try ${cmdLink("projects signalboard")} · ${cmdLink("cd projects")} · ${cmdLink("search api")} · ${cmdLink("theme ice")}`,
      "dim"
    );
  }

  function printAbout() {
    printLines(data.about, "ok");
    printLine("");
    printLine(escapeHtml(`${data.years}+ years shipping product`), "accent");
  }

  function printSkills(group) {
    const groups = Object.entries(data.skills);
    const filtered = group
      ? groups.filter(([key]) => key.startsWith(group.toLowerCase()))
      : groups;

    if (!filtered.length) {
      printLine(`Unknown skill group. Try: ${Object.keys(data.skills).join(", ")}`, "error");
      return;
    }

    filtered.forEach(([key, items]) => {
      printLine(escapeHtml(key), "warn");
      items.forEach((item) => {
        const row = document.createElement("div");
        row.className = "line skill-row";
        row.innerHTML = `<span>${escapeHtml(item.name)}</span>${bar(item.level)}`;
        outputEl.appendChild(row);
      });
      printLine("");
    });
    scrollToBottom();
  }

  function findProject(query) {
    if (!query) return null;
    const q = query.toLowerCase();
    return data.projects.find(
      (p) => p.name.toLowerCase() === q || p.name.toLowerCase().startsWith(q)
    );
  }

  function printProjects(args = []) {
    const tagFlag = args.findIndex((a) => a === "--tag" || a === "-t");
    const tag = tagFlag >= 0 ? args[tagFlag + 1] : null;
    const name = args.find((a, i) => !a.startsWith("-") && (tagFlag < 0 || (i !== tagFlag && i !== tagFlag + 1)));

    let list = data.projects;
    if (tag) {
      list = list.filter((p) => p.tags.some((t) => t.toLowerCase().includes(tag.toLowerCase())));
      if (!list.length) {
        printLine(`No projects tagged "${escapeHtml(tag)}"`, "error");
        return;
      }
    }

    if (name && !tag) {
      const project = findProject(name);
      if (!project) {
        printLine(`Project not found: ${escapeHtml(name)}`, "error");
        printLine(`Try: ${data.projects.map((p) => p.name).join(", ")}`, "dim");
        return;
      }
      const projectLinks = [
        project.link ? linkify(project.link, "GitHub") : null,
        project.paper ? linkify(project.paper, "Paper") : null,
      ]
        .filter(Boolean)
        .join(" · ");

      printBlock(
        `<div class="line--accent">${escapeHtml(project.name)}</div>` +
          `<div class="line--dim">${escapeHtml(project.stack)} · ${escapeHtml(String(project.year))}</div>` +
          `<div>${escapeHtml(project.blurb)}</div>` +
          `<div>${projectLinks || "No links available"} · tags: ${escapeHtml(project.tags.join(", "))}</div>` +
          `<div class="line--dim">${cmdLink(`open ${project.name}`)} · ${cmdLink(`share projects`)}</div>`
      );
      return;
    }

    lastProjectList = list.map((p) => p.name);
    list.forEach((project, i) => {
      printBlock(
        `<div><span class="line--ok">${escapeHtml(String(i + 1).padStart(2, "0"))}</span>  ${cmdLink(`projects ${project.name}`, project.name)} <span class="line--dim">${escapeHtml(String(project.year))}</span></div>` +
          `<div class="line--dim">${escapeHtml(project.stack)} · ${escapeHtml(project.tags.join(" · "))}</div>` +
          `<div>${escapeHtml(project.blurb)}</div>`
      );
    });
    printLine(`Filter: ${cmdLink("projects --tag cli")} · press 1-${Math.min(9, list.length)} to open · ${cmdLink("open inkfolio")}`, "dim");
  }

  function openProject(name) {
    if (!name) {
      printLine("Usage: open <project>", "warn");
      return;
    }
    const project = findProject(name);
    if (!project) {
      printLine(`Project not found: ${escapeHtml(name)}`, "error");
      return;
    }
    printLine(`Opening ${escapeHtml(project.name)} ...`, "ok");
    beep(660, 0.05);
    window.open(project.link, "_blank", "noopener,noreferrer");
  }

  function printExperience() {
    const wrap = document.createElement("div");
    wrap.className = "line timeline";
    data.experience.forEach((job) => {
      const item = document.createElement("div");
      item.className = "timeline__item";
      item.innerHTML =
        `<div><span class="line--ok">${escapeHtml(job.role)}</span> @ ${escapeHtml(job.org)}</div>` +
        `<div class="line--dim">${escapeHtml(job.when)}</div>` +
        `<div>${escapeHtml(job.note)}</div>`;
      wrap.appendChild(item);
    });
    outputEl.appendChild(wrap);
    scrollToBottom();
  }

  function printTree() {
    const lines = [
      `${data.handle}/portfolio`,
      "├── about/",
      "│   ├── bio.txt",
      "│   ├── education.txt",
      "│   └── facts.txt",
      "├── projects/",
      ...data.projects.map((p, i) => `${i === data.projects.length - 1 ? "│   └──" : "│   ├──"} ${p.name}/`),
      "├── skills/",
      "├── resume.txt",
      "├── contact.txt",
      "└── README.md",
    ];
    lines.forEach((line) => printLine(escapeHtml(line), "tree-line"));
    printLine(`Tip: ${cmdLink("cd projects")} then ${cmdLink("ls")}`, "dim");
  }

  function printMan(name) {
    if (!name) {
      printLine("Usage: man <command>", "warn");
      printLine(`Example: ${cmdLink("man projects")}`, "dim");
      return;
    }
    const cmd = COMMANDS[name.toLowerCase()];
    if (!cmd) {
      printLine(`No manual entry for ${escapeHtml(name)}`, "error");
      return;
    }
    printLine(`NAME`, "warn");
    printLine(`    ${escapeHtml(name)} - ${escapeHtml(cmd.desc)}`);
    printLine(`SYNOPSIS`, "warn");
    printLine(`    ${escapeHtml(name)} [args...]`);
    printLine(`DESCRIPTION`, "warn");
    printLine(`    Part of portfolio.sh interactive resume.`);
    if (name === "projects") {
      printLine(`    projects [name] [--tag <tag>]`);
      printLine(`    Then press 1-9 to open a listed project.`);
    }
    if (name === "theme") printLine(`    theme [phosphor|amber|ice]`);
    if (name === "git") printLine(`    git status | git log`);
  }

  function runGit(args) {
    const sub = (args[0] || "status").toLowerCase();
    if (sub === "status") {
      printLine("On branch main", "ok");
      printLine("Your portfolio is up to date with 'origin/main'.", "dim");
      printLine("");
      printLine("Changes ready to share:", "warn");
      data.projects.forEach((p) => printLine(`  new file:   projects/${escapeHtml(p.name)}`));
      printLine(`  modified:   resume.txt`);
      printLine("");
      printLine(`Tip: ${cmdLink("git log")} · ${cmdLink("download")}`, "dim");
      return;
    }
    if (sub === "log") {
      const commits = [
        ...data.experience.map((j) => ({ when: j.when, msg: `${j.role} @ ${j.org}` })),
        ...data.projects.map((p) => ({ when: String(p.year), msg: `ship ${p.name}` })),
      ];
      commits.forEach((c, i) => {
        printLine(`commit ${escapeHtml((i + 1).toString(16).padStart(7, "0"))}`, "warn");
        printLine(`Date: ${escapeHtml(c.when)}`, "dim");
        printLine(`    ${escapeHtml(c.msg)}`);
        printLine("");
      });
      return;
    }
    printLine(`git: '${escapeHtml(sub)}' is not a portfolio git command. Try status or log.`, "error");
  }

  function printFortune() {
    const fact = data.funFacts[Math.floor(Math.random() * data.funFacts.length)];
    printLine(`“${escapeHtml(fact)}”`, "accent");
  }

  function printNow() {
    printLine(`♪ now playing: ${escapeHtml(data.nowPlaying || "silence — deep work mode")}`, "ok");
  }

  function printTestimonials() {
    (data.testimonials || []).forEach((t) => {
      const el = document.createElement("div");
      el.className = "line quote";
      el.innerHTML = `“${escapeHtml(t.quote)}”<cite>— ${escapeHtml(t.by)}</cite>`;
      outputEl.appendChild(el);
    });
    if (!(data.testimonials || []).length) printLine("No testimonials yet.", "dim");
    scrollToBottom();
  }

  function printAchievements() {
    printLine("Achievements", "accent");
    printLine("");
    ACHIEVEMENTS.forEach((a) => {
      const on = unlocked.has(a.id) || (a.id === "first-boot" && bootDone);
      printLine(
        `${on ? "<span class=\"achieve\">★</span>" : "<span class=\"line--dim\">☆</span>"}  ${escapeHtml(a.title.padEnd(18))} ${escapeHtml(a.desc)}`
      );
    });
    printLine("");
    printLine(`XP ${xpScore()}/100 · unique commands ${usedCommands.size}`, "dim");
  }

  function printStats() {
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    printLine("Session stats", "accent");
    printLine(`  commands this browser : ${cmdCount}`);
    printLine(`  unique commands       : ${usedCommands.size}`);
    printLine(`  achievements          : ${unlocked.size}/${ACHIEVEMENTS.length}`);
    printLine(`  session uptime        : ${elapsed}s`);
    printLine(`  theme                 : ${theme}`);
    printLine(`  cwd                   : ${cwd}`);
    printLine(`  history entries       : ${history.length}`);
  }

  function openShortcuts() {
    shortcutsDlg?.showModal();
  }

  async function runPing() {
    printLine(`PING portfolio.sh (${data.location})`, "dim");
    for (let i = 1; i <= 3; i += 1) {
      await wait(reduced() ? 0 : 280 + Math.random() * 220);
      const ms = (8 + Math.random() * 18).toFixed(1);
      printLine(`seq=${i} ttl=64 time=${ms} ms`, "ok");
      beep(400 + i * 40, 0.025, "square", 0.015);
    }
    printLine("3 packets transmitted, 3 received, 0% loss", "accent");
  }

  function printEducation() {
    data.education.forEach((ed) => {
      printLine(`<span class="line--ok">${escapeHtml(ed.degree)}</span> — ${escapeHtml(ed.school)}`);
      printLine(escapeHtml(ed.when), "dim");
      printLine("");
    });
  }

  function printContact() {
    printLine(`email     ${linkify(`mailto:${data.contact.email}`, data.contact.email)}`);
    printLine(`github    ${linkify(data.contact.github)}`);
    printLine(`linkedin  ${linkify(data.contact.linkedin)}`);
    printLine(`website   ${linkify(data.contact.website)}`);
    printLine("");
    printLine(`Tip: ${cmdLink("email")} copies the address · ${cmdLink("hire")} for next steps`, "dim");
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(data.contact.email);
      printLine(`Copied ${escapeHtml(data.contact.email)} to clipboard.`, "ok");
      toast("Email copied");
      beep(740, 0.06);
    } catch {
      printLine(`Could not copy. Email: ${escapeHtml(data.contact.email)}`, "warn");
    }
  }

  function printWhoami() {
    const avatar = [
      "      .--.",
      "     |o_o |",
      "     |:_/ |",
      "    //   \\ \\",
      "   (|     | )",
      "  /'\\_   _/`\\",
      "  \\___)=(___/",
    ];
    avatar.forEach((row) => printLine(escapeHtml(row), "ok"));
    printLine("");
    [
      `${data.handle}@portfolio`,
      "-----------------",
      `Name:     ${data.name}`,
      `Role:     ${data.role}`,
      `Years:    ${data.years}+`,
      `Loc:      ${data.location}`,
      `CWD:      ${cwd}`,
      `Theme:    ${theme}`,
      `Sound:    ${soundOn ? "on" : "off"}`,
      `Status:   ${data.availability}`,
    ].forEach((row, i) => {
      printLine(escapeHtml(row), i === 0 ? "ok" : i === 1 ? "dim" : "accent");
    });
  }

  function printSocial() {
    data.social.forEach((item) => {
      printLine(
        `<span class="line--warn">${escapeHtml(item.label.padEnd(10))}</span>${escapeHtml(item.value)}`
      );
    });
  }

  function resumeText() {
    return [
      `${data.name} — ${data.role}`,
      data.tagline,
      "",
      "EXPERIENCE",
      ...data.experience.map((j) => `- ${j.role} @ ${j.org} (${j.when})\n  ${j.note}`),
      "",
      "PROJECTS",
      ...data.projects.map((p) => `- ${p.name}: ${p.blurb} [${p.stack}]`),
      "",
      "CONTACT",
      data.contact.email,
      data.contact.github,
      data.contact.linkedin,
    ].join("\n");
  }

  function printResume(args = []) {
    if (args.includes("--download") || args.includes("-d")) {
      downloadResume();
      return;
    }
    printLine(escapeHtml(`${data.name} — ${data.role}`), "ok");
    printLine(escapeHtml(data.tagline), "dim");
    printLine("");
    printLine("Experience", "warn");
    data.experience.forEach((job) => {
      printLine(escapeHtml(`  ${job.role} @ ${job.org} (${job.when})`));
    });
    printLine("");
    printLine("Highlights", "warn");
    printLine(escapeHtml(`  ${data.years}+ years · ${data.projects.length} featured projects`));
    printLine("");
    printLine(`Contact: ${linkify(`mailto:${data.contact.email}`, data.contact.email)}`);
    printLine(`Download: ${cmdLink("download")} or ${cmdLink("resume --download")}`, "dim");
  }

  function downloadResume() {
    const blob = new Blob([resumeText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.handle}-resume.txt`;
    a.click();
    URL.revokeObjectURL(url);
    usedCommands.add("download");
    printLine("Downloaded resume.txt", "ok");
    toast("Resume downloaded");
    beep(620, 0.05);
    checkAchievements();
  }

  function printHire() {
    glitch();
    beep(480, 0.05);
    setTimeout(() => beep(640, 0.07), 80);
    Extras?.confetti?.(document.body);
    printLine("Let's work together.", "ok");
    printLine(escapeHtml(data.availability), "warn");
    printLine("");
    printLine("Best fit:", "accent");
    printLine("  · Product UI / design systems");
    printLine("  · Full-stack web apps");
    printLine("  · Realtime dashboards & tooling");
    printLine("");
    printLine(`Next step → ${linkify(`mailto:${data.contact.email}`, data.contact.email)} · ${cmdLink("email")} · ${cmdLink("book")}`);
  }

  function printChangelog() {
    printLine("changelog", "accent");
    (data.changelog || []).forEach((line) => printLine(`  ${escapeHtml(line)}`));
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.handle}-portfolio.json`;
    a.click();
    URL.revokeObjectURL(url);
    printLine("Exported portfolio JSON.", "ok");
    toast("JSON exported");
  }

  function openBooking() {
    const href = data.booking || `mailto:${data.contact.email}`;
    printLine("Opening booking channel...", "ok");
    window.location.href = href;
  }

  function runCowsay(text) {
    if (!Extras?.cowsay) {
      printLine(escapeHtml(text || "moo"));
      return;
    }
    Extras.cowsay(text || `${data.name} is available for hire`).forEach((line) =>
      printLine(escapeHtml(line), "ok")
    );
  }

  function runFiglet(text) {
    const word = (text || data.handle).slice(0, 8);
    const lines = Extras?.figletLite?.(word) || [word];
    lines.forEach((line) => printLine(escapeHtml(line), "figlet ok"));
  }

  function runTop() {
    clearInterval(topTimer);
    printLine("Launching process monitor (3 samples)...", "dim");
    const sample = () => {
      if (Extras?.createTopPanel) Extras.createTopPanel(data.skills, outputEl);
      else printSkills();
      scrollToBottom();
    };
    sample();
    let n = 1;
    topTimer = setInterval(() => {
      n += 1;
      sample();
      if (n >= 3) clearInterval(topTimer);
    }, 1200);
  }

  async function runQuiz(answer) {
    if (!data.quiz?.length) {
      printLine("No quiz questions configured.", "warn");
      return;
    }
    if (answer && quizSession?.active) {
      await quizSession.answer(answer);
      return;
    }
    if (quizSession?.active) {
      printLine("Quiz already running. Answer with: quiz 1", "warn");
      return;
    }
    if (!Extras?.startQuiz) {
      printLine("Quiz module missing (extras.js).", "error");
      return;
    }
    quizSession = Extras.startQuiz({
      questions: data.quiz,
      printLine: (t, c) => printLine(escapeHtml(t), c),
      wait,
      onDone: (score, total) => {
        unlocked.add("quiz-done");
        if (score === total) {
          toast("Perfect quiz score!");
          Extras?.confetti?.(document.body);
        } else {
          toast(`Quiz score ${score}/${total}`);
        }
        checkAchievements();
        persistProgress();
      },
    });
    await quizSession.begin();
  }

  function runSsh(target) {
    const host = target || "s@1dur@portfolio";
    printLine(`Connecting to ${escapeHtml(host)}...`, "dim");
    setTimeout(() => {
      printLine("Connection established. Motd:", "ok");
      printLine(escapeHtml(data.tagline), "accent");
      printLine(`Try ${cmdLink("whoami")} or ${cmdLink("hire")}`, "dim");
    }, reduced() ? 0 : 450);
  }

  function runZoom(mode) {
    const root = document.documentElement;
    const current = Number(root.style.getPropertyValue("--ui-scale") || 1);
    let next = current;
    if (mode === "in") next = Math.min(1.25, current + 0.08);
    else if (mode === "out") next = Math.max(0.85, current - 0.08);
    else next = 1;
    root.style.setProperty("--ui-scale", String(next));
    document.body.style.zoom = String(next);
    printLine(`Zoom set to ${Math.round(next * 100)}%`, "ok");
  }

  function printFacts() {
    [...data.funFacts]
      .sort(() => Math.random() - 0.5)
      .forEach((fact, i) => printLine(`${i + 1}. ${escapeHtml(fact)}`));
  }

  function printLs() {
    if (cwd.startsWith("~/projects/") && cwd !== "~/projects") {
      printLine("<span class=\"line--accent\">-rw-r--r--</span>  README.md");
      printLine("<span class=\"line--accent\">-rw-r--r--</span>  link.url");
      printLine("");
      printLine(`Open with ${cmdLink(`open ${cwd.split("/").pop()}`)}`, "dim");
      return;
    }

    const entries = TREE[cwd];
    if (!entries) {
      printLine("ls: cannot access directory", "error");
      return;
    }
    entries.forEach((name) => {
      const dir = cwd === "~" ? `~/${name}` : `${cwd}/${name}`;
      const folder = Boolean(TREE[dir]) || (cwd === "~" && ["about", "projects", "skills"].includes(name));
      printLine(
        folder
          ? `<span class="line--ok">drwxr-xr-x</span>  ${escapeHtml(name)}/`
          : `<span class="line--accent">-rw-r--r--</span>  ${escapeHtml(name)}`
      );
    });
    printLine("");
    printLine(`Use ${cmdLink("cd projects")} · ${cmdLink("cat README.md")}`, "dim");
  }

  function changeDir(target) {
    if (!target || target === "~" || target === "/") {
      setPath("~");
      printLine(resolvePath("~"), "dim");
      return;
    }
    if (target === "..") {
      if (cwd === "~") {
        printLine("Already at home.", "warn");
        return;
      }
      const parts = cwd.split("/");
      parts.pop();
      setPath(parts.join("/") || "~");
      return;
    }

    let next = target.startsWith("~/")
      ? target
      : target.startsWith("~")
        ? target
        : cwd === "~"
          ? `~/${target.replace(/\/$/, "")}`
          : `${cwd}/${target.replace(/\/$/, "")}`;

    next = next.replace(/\/$/, "");
    if (!TREE[next] && !["~/about", "~/projects", "~/skills"].includes(next)) {
      // allow project drill as fake dirs under projects
      if (cwd === "~/projects" && findProject(target)) {
        setPath(`~/projects/${findProject(target).name}`);
        printLine(escapeHtml(`Entered project ${findProject(target).name}`), "ok");
        return;
      }
      printLine(`cd: no such directory: ${escapeHtml(target)}`, "error");
      return;
    }
    setPath(next);
    beep(400, 0.03);
  }

  function catFile(name) {
    if (!name) {
      printLine("Usage: cat <file>", "warn");
      return;
    }
    const key = name.toLowerCase();
    const map = {
      "about.txt": printAbout,
      "bio.txt": printAbout,
      "skills.txt": () => printSkills(),
      "projects.txt": () => printProjects([]),
      "contact.txt": printContact,
      "resume.txt": () => printResume([]),
      "education.txt": printEducation,
      "facts.txt": printFacts,
      "readme.md": () => {
        printLine("# portfolio.sh", "ok");
        printLine("Interactive resume terminal.");
        printLine(`Run ${cmdLink("tour")} to explore.`);
      },
    };

    // cat project from projects dir
    if (cwd.startsWith("~/projects")) {
      const projectName = cwd === "~/projects" ? key : cwd.split("/").pop();
      const project = findProject(projectName);
      if (project && (key === "readme.md" || key === project.name || cwd !== "~/projects")) {
        printProjects([project.name]);
        return;
      }
    }

    const fn = map[key];
    if (!fn) {
      printLine(`cat: ${escapeHtml(name)}: No such file`, "error");
      return;
    }
    fn();
  }

  function searchPortfolio(query) {
    if (!query.trim()) {
      printLine("Usage: search <query>", "warn");
      return;
    }
    const q = query.toLowerCase();
    const hits = [];

    data.about.forEach((line) => {
      if (line.toLowerCase().includes(q)) hits.push({ source: "about", text: line });
    });
    data.projects.forEach((p) => {
      const blob = `${p.name} ${p.blurb} ${p.stack} ${p.tags.join(" ")}`.toLowerCase();
      if (blob.includes(q)) hits.push({ source: "projects", text: `${p.name}: ${p.blurb}` });
    });
    Object.entries(data.skills).forEach(([group, items]) => {
      items.forEach((item) => {
        if (item.name.toLowerCase().includes(q) || group.includes(q)) {
          hits.push({ source: "skills", text: `${group} / ${item.name}` });
        }
      });
    });
    data.experience.forEach((job) => {
      const blob = `${job.role} ${job.org} ${job.note}`.toLowerCase();
      if (blob.includes(q)) hits.push({ source: "experience", text: `${job.role} @ ${job.org}` });
    });

    if (!hits.length) {
      printLine(`No matches for "${escapeHtml(query)}"`, "warn");
      return;
    }

    printLine(`${hits.length} match(es) for "${escapeHtml(query)}"`, "accent");
    hits.slice(0, 12).forEach((hit) => {
      const highlighted = escapeHtml(hit.text).replace(
        new RegExp(`(${escapeRegExp(query)})`, "ig"),
        '<span class="match">$1</span>'
      );
      printLine(`<span class="line--warn">${escapeHtml(hit.source.padEnd(11))}</span>${highlighted}`);
    });
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  async function shareCommand(cmd) {
    const target = cmd || "about";
    const url = `${location.origin}${location.pathname}#${encodeURIComponent(target)}`;
    try {
      await navigator.clipboard.writeText(url);
      printLine(`Share link copied: ${escapeHtml(url)}`, "ok");
      toast("Share link copied");
    } catch {
      printLine(escapeHtml(url), "accent");
    }
  }

  function printHistory() {
    if (!history.length) {
      printLine("History is empty.", "dim");
      return;
    }
    [...history].reverse().forEach((cmd, i) => {
      printLine(`${String(i + 1).padStart(3)}  ${escapeHtml(cmd)}`);
    });
  }

  function burstMatrix() {
    if (window.MatrixRain) {
      window.MatrixRain.burst();
      printLine("Matrix rain intensified.", "ok");
      beep(220, 0.08, "sawtooth", 0.02);
    } else {
      printLine("Matrix module offline.", "warn");
    }
  }

  async function runTour() {
    const steps = [
      ["about", "A quick intro"],
      ["skills", "What I use daily"],
      ["projects", "Selected work"],
      ["hire", "How to reach out"],
    ];
    printLine("Starting guided tour...", "accent");
    for (const [cmd, note] of steps) {
      await wait(reduced() ? 0 : 400);
      printLine(`→ ${escapeHtml(note)}`, "dim");
      COMMANDS[cmd].run([]);
    }
    printLine(`Tour complete. Try ${cmdLink("search typescript")} or ${cmdLink("theme ice")}.`, "ok");
  }

  function applyTheme(name, announce = true) {
    const next = THEMES.includes(name) ? name : "phosphor";
    theme = next;
    if (next === "phosphor") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    localStorage.setItem("portfolio-theme", next);
    statTheme.textContent = `theme ${next}`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      next === "ice" ? "#0a141c" : next === "amber" ? "#14100a" : next === "noir" ? "#050505" : "#0a100e"
    );
    if (announce) {
      glitch();
      printLine(`Theme set to ${next}.`, next === "amber" || next === "noir" ? "warn" : "ok");
      beep(500 + THEMES.indexOf(next) * 80, 0.05);
    }
  }

  function unlockNoirTheme() {
    unlocked.add("noir-theme");
    applyTheme("noir");
    const hint = document.getElementById("konami-hint");
    if (hint) {
      hint.hidden = false;
      setTimeout(() => {
        hint.hidden = true;
      }, 2400);
    }
    toast("Secret theme: noir");
    Extras?.confetti?.(document.body);
    checkAchievements();
    persistProgress();
  }

  function setTheme(name) {
    if (!name) {
      applyTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]);
      return;
    }
    const key = name.toLowerCase();
    if (key === "auto") {
      const hour = new Date().getHours();
      const next = hour >= 7 && hour < 17 ? "phosphor" : hour < 21 ? "amber" : "ice";
      printLine(`Auto theme for ${hour}:00 → ${next}`, "dim");
      applyTheme(next);
      return;
    }
    if (!THEMES.includes(key)) {
      printLine(`Unknown theme. Options: ${THEMES.join(", ")}, auto`, "error");
      return;
    }
    applyTheme(key);
  }

  function toggleSound() {
    soundOn = !soundOn;
    localStorage.setItem("portfolio-sound", soundOn ? "1" : "0");
    updateSoundStat();
    printLine(`Sound ${soundOn ? "enabled" : "disabled"}.`, soundOn ? "ok" : "dim");
    if (soundOn) beep(660, 0.06);
    toast(`Sound ${soundOn ? "on" : "off"}`);
  }

  function updateSoundStat() {
    statSound.textContent = `sound ${soundOn ? "on" : "off"}`;
  }

  function scrollToBottom() {
    screen.scrollTop = screen.scrollHeight;
  }

  function measure(text) {
    const mirror = document.createElement("span");
    mirror.textContent = text;
    mirror.style.cssText =
      "position:absolute;visibility:hidden;white-space:pre;font:inherit;font-size:1rem;";
    document.body.appendChild(mirror);
    const width = mirror.getBoundingClientRect().width;
    document.body.removeChild(mirror);
    return width;
  }

  function getSuggestions(value) {
    const parts = value.trimEnd().split(/\s+/);
    if (!value.trim()) return [];

    if (parts.length === 1) {
      return Object.keys(COMMANDS)
        .filter((cmd) => cmd.startsWith(parts[0].toLowerCase()))
        .map((cmd) => ({ value: cmd, desc: COMMANDS[cmd].desc }));
    }

    const head = parts[0].toLowerCase();
    const q = (parts[1] || "").toLowerCase();
    if (head === "projects" || head === "open" || head === "share") {
      return data.projects
        .map((p) => p.name)
        .filter((n) => n.toLowerCase().startsWith(q))
        .map((n) => ({ value: `${parts[0]} ${n}`, desc: "project" }));
    }
    if (head === "theme") {
      return [...THEMES, "auto"]
        .filter((t) => t.startsWith(q))
        .map((t) => ({ value: `theme ${t}`, desc: "theme" }));
    }
    if (head === "zoom") {
      return ["in", "out", "reset"]
        .filter((s) => s.startsWith(q))
        .map((s) => ({ value: `zoom ${s}`, desc: "zoom" }));
    }
    if (head === "quiz" && quizSession?.active) {
      return ["1", "2", "3"]
        .filter((s) => s.startsWith(q))
        .map((s) => ({ value: `quiz ${s}`, desc: "answer" }));
    }
    if (head === "git") {
      return ["status", "log"]
        .filter((s) => s.startsWith(q))
        .map((s) => ({ value: `git ${s}`, desc: "git" }));
    }
    if (head === "man") {
      return Object.keys(COMMANDS)
        .filter((c) => c.startsWith(q))
        .slice(0, 8)
        .map((c) => ({ value: `man ${c}`, desc: "manual" }));
    }
    if (head === "cd") {
      const options = cwd === "~" ? ["about", "projects", "skills", "..", "~"] : ["..", "~"];
      return options.filter((n) => n.startsWith(q)).map((n) => ({ value: `cd ${n}`, desc: "directory" }));
    }
    if (head === "cat") {
      const files = ["about.txt", "skills.txt", "projects.txt", "contact.txt", "resume.txt", "README.md"];
      return files.filter((f) => f.toLowerCase().startsWith(q)).map((f) => ({ value: `cat ${f}`, desc: "file" }));
    }
    if (head === "skills") {
      return Object.keys(data.skills)
        .filter((g) => g.startsWith(q))
        .map((g) => ({ value: `skills ${g}`, desc: "group" }));
    }
    return [];
  }

  function renderSuggest() {
    suggestItems = getSuggestions(input.value).slice(0, 7);
    suggestIndex = 0;
    if (!suggestItems.length || document.activeElement !== input) {
      suggestEl.hidden = true;
      suggestEl.innerHTML = "";
      return;
    }
    suggestEl.hidden = false;
    suggestEl.innerHTML = suggestItems
      .map(
        (item, i) =>
          `<li role="option" aria-selected="${i === 0}" data-value="${escapeHtml(item.value)}"><span>${escapeHtml(item.value)}</span><span class="suggest__desc">${escapeHtml(item.desc)}</span></li>`
      )
      .join("");
    suggestEl.querySelectorAll("li").forEach((li) => {
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        input.value = li.dataset.value;
        hideSuggest();
        updateCaretAndGhost();
        input.focus();
      });
    });
  }

  function hideSuggest() {
    suggestEl.hidden = true;
    suggestEl.innerHTML = "";
    suggestItems = [];
  }

  function updateCaretAndGhost() {
    const value = input.value;
    const width = measure(value);
    if (caret) caret.style.transform = `translate(${width}px, -50%)`;

    const items = getSuggestions(value);
    const match = items[0]?.value;
    if (match && match.toLowerCase().startsWith(value.toLowerCase()) && match.toLowerCase() !== value.toLowerCase()) {
      ghostEl.textContent = value + match.slice(value.length);
    } else {
      ghostEl.textContent = "";
    }
    renderSuggest();
  }

  async function typeLines(lines, className = "system", delay = 12) {
    for (const text of lines) {
      if (bootSkip) {
        printLine(escapeHtml(text), className);
        continue;
      }
      const line = printLine("", className);
      for (let i = 0; i < text.length; i += 1) {
        if (bootSkip) {
          line.textContent = text;
          break;
        }
        line.textContent += text[i];
        scrollToBottom();
        if (!reduced()) await wait(delay);
      }
      if (soundOn && text.includes("ok")) beep(880, 0.02, "square", 0.015);
      await wait(reduced() || bootSkip ? 0 : 25);
    }
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function reduced() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  async function boot() {
    input.disabled = true;
    await wait(reduced() ? 0 : 350);
    terminalEl.classList.remove("terminal--boot");
    const bootLines = [
      "booting portfolio.sh ...",
      "loading profile ............. ok",
      "mounting projects ............ ok",
      "calibrating phosphor ......... ok",
      "starting shell ............... ok",
      "",
    ];
    if (!bootSkip && !reduced()) {
      printLine("Press Esc to skip boot", "dim");
      await typeLines(bootLines, "system", 9);
    } else {
      bootLines.forEach((line) => printLine(escapeHtml(line), "system"));
    }
    if (bootSkip) printLine("boot skipped.", "warn");
    printBanner();
    bootDone = true;
    if (!unlocked.has("first-boot")) {
      unlocked.add("first-boot");
      toast("Achievement: Shell Access");
    }
    persistProgress();
    input.disabled = false;
    input.focus();
    handleDeepLink();
    resetIdle();
  }

  function resolveAlias(raw) {
    const [name, ...rest] = raw.trim().split(/\s+/);
    const alias = (data.aliases || {})[name];
    if (!alias) return raw.trim();
    return [alias, ...rest].join(" ").trim();
  }

  function runCommand(raw, { echo = true } = {}) {
    const trimmed = resolveAlias(raw);
    if (!trimmed) return;

    if (echo) {
      printLine(
        `<span class="line--ok">${escapeHtml(promptUser.textContent)}</span><span class="line--accent">:${escapeHtml(promptPath.textContent)}</span>$ ${escapeHtml(raw.trim())}`
      );
    }

    const [name, ...args] = trimmed.split(/\s+/);
    const key = name.toLowerCase();
    const command = COMMANDS[key];
    cmdCount += 1;
    statCmds.textContent = `cmds ${cmdCount}`;
    lastHashCmd = trimmed;
    const nextHash = `#${encodeURIComponent(trimmed)}`;
    if (location.hash !== nextHash) {
      location.hash = encodeURIComponent(trimmed);
    }

    if (!command) {
      const guess = Object.keys(COMMANDS).find((cmd) => levenshtein(key, cmd) <= 2);
      printLine(`Command not found: ${escapeHtml(name)}. Type 'help'.`, "error");
      if (guess) printLine(`Did you mean: ${cmdLink(guess)}?`, "warn");
      beep(180, 0.08, "square", 0.025);
      return;
    }

    usedCommands.add(key);
    beep(520, 0.03);
    command.run(args);
    checkAchievements();
    persistProgress();
  }

  function runFromUi(cmd) {
    history.unshift(cmd);
    runCommand(cmd);
    input.value = "";
    updateCaretAndGhost();
  }

  function levenshtein(a, b) {
    const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
    for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
    for (let i = 1; i <= a.length; i += 1) {
      for (let j = 1; j <= b.length; j += 1) {
        dp[i][j] =
          a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return dp[a.length][b.length];
  }

  function autocomplete() {
    if (ghostEl.textContent) {
      input.value = ghostEl.textContent;
      updateCaretAndGhost();
      return;
    }
    if (suggestItems[suggestIndex]) {
      input.value = suggestItems[suggestIndex].value;
      updateCaretAndGhost();
    }
  }

  function renderHints() {
    hintsEl.innerHTML = "";
    HINTS.forEach((cmd) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hint";
      btn.textContent = cmd;
      btn.addEventListener("click", () => {
        if (!bootDone) return;
        runFromUi(cmd);
      });
      hintsEl.appendChild(btn);
    });
  }

  function tickClock() {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const elapsed = Math.floor((Date.now() - startedAt) / 1000);
    const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const ss = String(elapsed % 60).padStart(2, "0");
    statUptime.textContent = `uptime ${mm}:${ss}`;
  }

  function handleDeepLink() {
    const raw = decodeURIComponent((location.hash || "").replace(/^#/, "")).trim();
    if (!raw || raw === lastHashCmd) return;
    const cmd = raw.split(/\s+/)[0].toLowerCase();
    if (!COMMANDS[cmd]) return;
    lastHashCmd = raw;
    printLine(`Deep link → ${escapeHtml(raw)}`, "dim");
    runCommand(raw, { echo: true });
  }

  /* Command palette */
  function openPalette() {
    if (!bootDone) return;
    palette.showModal();
    paletteInput.value = "";
    renderPalette("");
    paletteInput.focus();
  }

  function renderPalette(q) {
    const items = Object.keys(COMMANDS)
      .filter((cmd) => cmd.includes(q.toLowerCase()) || COMMANDS[cmd].desc.toLowerCase().includes(q.toLowerCase()))
      .slice(0, 8);
    paletteList.innerHTML = items
      .map(
        (cmd, i) =>
          `<li role="option" aria-selected="${i === 0}" data-cmd="${cmd}"><span>${cmd}</span><span class="suggest__desc">${escapeHtml(COMMANDS[cmd].desc)}</span></li>`
      )
      .join("");
    paletteList.querySelectorAll("li").forEach((li) => {
      li.addEventListener("click", () => {
        palette.close();
        runFromUi(li.dataset.cmd);
      });
    });
  }

  paletteInput.addEventListener("input", () => renderPalette(paletteInput.value.trim()));
  paletteInput.addEventListener("keydown", (e) => {
    const options = [...paletteList.querySelectorAll("li")];
    const selected = options.findIndex((li) => li.getAttribute("aria-selected") === "true");
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(options.length - 1, selected + 1);
      options.forEach((li, i) => li.setAttribute("aria-selected", String(i === next)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.max(0, selected - 1);
      options.forEach((li, i) => li.setAttribute("aria-selected", String(i === next)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const li = options[selected] || options[0];
      if (li) {
        palette.close();
        runFromUi(paletteInput.value.trim() || li.dataset.cmd);
      }
    }
  });

  /* Window controls */
  document.getElementById("btn-close").addEventListener("click", () => {
    printLine("Nice try. This terminal refuses to close.", "warn");
    toast("Close denied");
    beep(160, 0.1);
  });
  document.getElementById("btn-min").addEventListener("click", () => {
    showScreensaver(true);
  });
  document.getElementById("btn-max").addEventListener("click", () => {
    terminalEl.classList.toggle("terminal--max");
    terminalEl.style.left = "";
    terminalEl.style.top = "";
    terminalEl.style.position = terminalEl.classList.contains("terminal--max") ? "fixed" : "";
    toast(terminalEl.classList.contains("terminal--max") ? "Maximized" : "Windowed");
  });

  document.getElementById("btn-copy")?.addEventListener("click", async () => {
    const text = outputEl.innerText.trim().slice(-2500);
    try {
      await navigator.clipboard.writeText(text || data.tagline);
      toast("Output copied");
      beep(700, 0.04);
    } catch {
      toast("Copy failed");
    }
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (!bootDone) return;
      document.querySelectorAll(".tab").forEach((t) => {
        t.classList.toggle("is-active", t === tab);
        t.setAttribute("aria-selected", String(t === tab));
      });
      const cmd = tab.getAttribute("data-tab-cmd");
      if (cmd === "banner") {
        runFromUi("banner");
        return;
      }
      runFromUi(cmd);
    });
  });

  /* Drag window by chrome (desktop) */
  (() => {
    const chrome = document.getElementById("chrome");
    if (!chrome || window.matchMedia("(pointer: coarse)").matches) return;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    chrome.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button") || event.target.closest("a")) return;
      if (terminalEl.classList.contains("terminal--max")) return;
      dragging = true;
      const rect = terminalEl.getBoundingClientRect();
      terminalEl.style.position = "relative";
      terminalEl.style.left = `${terminalEl.offsetLeft}px`;
      terminalEl.style.top = `${terminalEl.offsetTop}px`;
      startX = event.clientX;
      startY = event.clientY;
      origX = terminalEl.offsetLeft;
      origY = terminalEl.offsetTop;
      terminalEl.classList.add("is-dragging");
      chrome.setPointerCapture(event.pointerId);
    });

    chrome.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      terminalEl.style.left = `${origX + dx}px`;
      terminalEl.style.top = `${origY + dy}px`;
    });

    const endDrag = () => {
      dragging = false;
      terminalEl.classList.remove("is-dragging");
    };
    chrome.addEventListener("pointerup", endDrag);
    chrome.addEventListener("pointercancel", endDrag);
  })();

  /* Fake battery drain for fun */
  (() => {
    const el = document.getElementById("battery");
    if (!el) return;
    let level = 100;
    setInterval(() => {
      level = Math.max(12, level - (Math.random() > 0.7 ? 1 : 0));
      el.textContent = `${level < 25 ? "🪫" : "🔋"} ${level}%`;
    }, 15000);
  })();

  /* Screensaver */
  function resetIdle() {
    clearTimeout(idleTimer);
    hideScreensaver();
    idleTimer = setTimeout(() => showScreensaver(false), 90000);
  }

  function showScreensaver(manual) {
    screensaver.hidden = false;
    const lines = [
      data.tagline,
      data.availability,
      `${data.projects.length} projects online`,
      "type help to explore",
    ];
    let i = 0;
    saverText.textContent = lines[0];
    let x = 12;
    let y = 18;
    let dx = 0.35;
    let dy = 0.28;
    cancelAnimationFrame(saverAnim);
    const tick = () => {
      x += dx;
      y += dy;
      if (x < 4 || x > 70) dx *= -1;
      if (y < 8 || y > 70) dy *= -1;
      saverCard.style.left = `${x}%`;
      saverCard.style.top = `${y}%`;
      saverAnim = requestAnimationFrame(tick);
    };
    if (!reduced()) saverAnim = requestAnimationFrame(tick);
    const rotate = setInterval(() => {
      i = (i + 1) % lines.length;
      saverText.textContent = lines[i];
      if (screensaver.hidden) clearInterval(rotate);
    }, 2400);
    if (!manual) toast("Screensaver");
  }

  function hideScreensaver() {
    if (screensaver.hidden) return;
    screensaver.hidden = true;
    cancelAnimationFrame(saverAnim);
  }

  screensaver.addEventListener("click", () => {
    hideScreensaver();
    input.focus();
    resetIdle();
  });

  ["mousemove", "keydown", "pointerdown", "touchstart"].forEach((evt) => {
    document.addEventListener(evt, resetIdle, { passive: true });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!bootDone) return;
    const value = input.value;
    if (value.trim()) {
      history.unshift(value);
      if (history.length > 80) history.pop();
      saveHistory();
    }
    historyIndex = -1;
    hideSuggest();
    runCommand(value);
    input.value = "";
    updateCaretAndGhost();
  });

  screen.addEventListener("mousemove", (event) => {
    if (!spotlight || window.matchMedia("(pointer: coarse)").matches) return;
    const rect = screen.getBoundingClientRect();
    spotlight.style.left = `${event.clientX - rect.left}px`;
    spotlight.style.top = `${event.clientY - rect.top}px`;
  });

  input.addEventListener("keydown", (event) => {
    if (!suggestEl.hidden && suggestItems.length) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        suggestIndex = (suggestIndex + 1) % suggestItems.length;
        [...suggestEl.children].forEach((li, i) =>
          li.setAttribute("aria-selected", String(i === suggestIndex))
        );
        return;
      }
      if (event.key === "ArrowUp" && historyIndex === -1) {
        event.preventDefault();
        suggestIndex = (suggestIndex - 1 + suggestItems.length) % suggestItems.length;
        [...suggestEl.children].forEach((li, i) =>
          li.setAttribute("aria-selected", String(i === suggestIndex))
        );
        return;
      }
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      hideSuggest();
      if (historyIndex < history.length - 1) {
        historyIndex += 1;
        input.value = history[historyIndex] || "";
        updateCaretAndGhost();
      }
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex > 0) {
        historyIndex -= 1;
        input.value = history[historyIndex] || "";
      } else {
        historyIndex = -1;
        input.value = "";
      }
      updateCaretAndGhost();
    } else if (event.key === "Tab" || (event.key === "ArrowRight" && input.selectionStart === input.value.length && ghostEl.textContent)) {
      event.preventDefault();
      autocomplete();
    } else if (event.key === "Escape") {
      hideSuggest();
    } else if (event.key === "?" && input.value === "") {
      event.preventDefault();
      openShortcuts();
    } else if (event.key === "c" && event.ctrlKey) {
      printLine("^C", "warn");
      input.value = "";
      updateCaretAndGhost();
    } else if (event.key === "l" && event.ctrlKey) {
      event.preventDefault();
      outputEl.innerHTML = "";
    } else if (event.key === "k" && event.ctrlKey) {
      event.preventDefault();
      openPalette();
    }
  });

  input.addEventListener("input", () => {
    if (soundOn && Math.random() > 0.7) beep(420 + Math.random() * 180, 0.015, "square", 0.012);
    updateCaretAndGhost();
  });

  input.addEventListener("blur", () => setTimeout(hideSuggest, 120));

  screen.addEventListener("click", () => input.focus());

  terminalEl.classList.add("has-tilt");
  stageTilt();
  function stageTilt() {
    const stage = document.querySelector(".stage");
    if (!stage || window.matchMedia("(pointer: coarse)").matches || reduced()) return;
    stage.addEventListener("mousemove", (event) => {
      const rect = terminalEl.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width - 0.5;
      const py = (event.clientY - rect.top) / rect.height - 0.5;
      terminalEl.style.transform = `perspective(1200px) rotateX(${(-py * 3).toFixed(2)}deg) rotateY(${(px * 4).toFixed(2)}deg)`;
    });
    stage.addEventListener("mouseleave", () => {
      terminalEl.style.transform = "";
    });
  }

  document.addEventListener("keydown", (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === konami[konamiIdx]) {
      if (konamiIdx >= 8) event.preventDefault();
      konamiIdx += 1;
      if (konamiIdx === konami.length) {
        konamiIdx = 0;
        unlockNoirTheme();
      }
    } else if (key === konami[0]) {
      konamiIdx = 1;
    } else {
      konamiIdx = 0;
    }

    if (!bootDone && event.key === "Escape") {
      bootSkip = true;
      return;
    }

    if (event.key === "?" && bootDone && !palette.open && document.activeElement !== input) {
      event.preventDefault();
      openShortcuts();
      return;
    }

    if (
      bootDone &&
      !palette.open &&
      document.activeElement !== input &&
      /^[1-9]$/.test(event.key) &&
      lastProjectList[Number(event.key) - 1]
    ) {
      event.preventDefault();
      openProject(lastProjectList[Number(event.key) - 1]);
      return;
    }

    if (palette.open) return;
    if (event.target === input || event.target === paletteInput) {
      if (event.key === "?" && input.value === "") {
        event.preventDefault();
        openShortcuts();
      }
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) {
      if (event.key === "k" && event.ctrlKey) {
        event.preventDefault();
        openPalette();
      }
      return;
    }
    if (event.key.length === 1 || event.key === "Backspace") input.focus();
  });

  window.addEventListener("hashchange", () => {
    if (!bootDone) return;
    handleDeepLink();
  });

  renderHints();
  tickClock();
  setInterval(tickClock, 1000);
  updateCaretAndGhost();
  boot();
})();
