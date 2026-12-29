const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Fits a canvas to its element and calls `draw` for each frame while it is visible, or only on request if `still`. */
function animate(canvas, draw, still = false) {
  const g = canvas.getContext("2d");
  let [width, height, last, frame, visible] = [0, 0, 0, 0, false];
  const step = (now) => {
    frame = 0;
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    g.clearRect(0, 0, width, height);
    draw(g, width, height, passed);
    if (visible && !still && !calm.matches) next();
  };
  const next = () => (frame ||= requestAnimationFrame(step));
  new ResizeObserver(() => {
    const scale = Math.min(devicePixelRatio, 2);
    [width, height] = [canvas.clientWidth, canvas.clientHeight];
    [canvas.width, canvas.height] = [width * scale, height * scale];
    g.setTransform(scale, 0, 0, scale, 0, 0);
    next();
  }).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) next();
  }).observe(canvas);
  calm.addEventListener("change", next);
  return next;
}

// The background behind the glass: orange liquid beside a dark sea. It moves with the page only.
{
  const canvas = document.getElementById("sea");
  const panel = document.querySelector(".panel");
  const currents = ["#12748c", "#ff8a2a", "#0e5a74", "#1fa39a", "#d9560f", "#0f6680", "#ffb347"];
  const next = animate(canvas, (g, W, H) => {
    const s = calm.matches ? 0 : scrollY / 620;
    const beside = panel.clientWidth < innerWidth - 40;
    const from = beside ? panel.clientWidth : 0;
    currents.forEach((color, i) => {
      const middle = (x) => H * (i / 5 - 0.08) + Math.sin((x / 900) * 2.6 + i * 1.9 + s * (0.7 + i * 0.12)) * H * 0.13 + (x - from) * 0.12;
      const half = (x) => H * (0.05 + 0.03 * Math.sin(x / 260 + i * 2.3 - s));
      g.globalAlpha = i % 3 === 1 ? 0.8 : 0.62;
      g.fillStyle = color;
      g.beginPath();
      for (let x = from - 20; x <= W + 20; x += 16) g.lineTo(x, middle(x) - half(x));
      for (let x = W + 20; x >= from - 20; x -= 16) g.lineTo(x, middle(x) + half(x));
      g.fill();
    });
    g.globalAlpha = 1;
    if (!beside) return;
    const shore = (color, out, turn) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 0);
      for (let y = 0; y <= H + 12; y += 12) g.lineTo(from + out + Math.sin((y / H) * 5 + s * 1.3 + turn) * out * 0.55 + Math.sin((y / H) * 11 - s + turn) * out * 0.2, y);
      g.lineTo(0, H);
      g.fill();
    };
    shore("#b8430866", 190, 1.1);
    shore("#f4600c99", 125, 0.5);
    const orange = g.createLinearGradient(0, 0, from * 0.7, H);
    [["#ffc13a", 0], ["#ff9a2b", 0.45], ["#ff7a18", 0.8], ["#f4600c", 1]].forEach(([c, at]) => orange.addColorStop(at, c));
    shore(orange, 62, 0);
  }, true);
  addEventListener("scroll", next, { passive: true });
}

// Refraction at the edge of the glass. Only Chromium applies SVG filters to the background; other browsers show blurred glass.
if (navigator.userAgentData) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("style", "position:absolute;width:0;height:0");
  svg.setAttribute("aria-hidden", "true");
  document.body.append(svg);
  /** Displacement map of a rounded glass body: red and green hold the direction towards its middle. */
  const map = (w, h, edge) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const g = canvas.getContext("2d");
    const image = g.createImageData(w, h);
    const r = Math.min(w, h) / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - Math.min(w - r, Math.max(r, x + 0.5));
        const dy = y + 0.5 - Math.min(h - r, Math.max(r, y + 0.5));
        const away = Math.hypot(dx, dy) || 1;
        const bend = Math.max(0, 1 - Math.max(0, r - away) / edge) ** 2;
        image.data.set([127.5 - (dx / away) * bend * 127, 127.5 - (dy / away) * bend * 127, 128, 255], (y * w + x) * 4);
      }
    }
    g.putImageData(image, 0, 0);
    return canvas.toDataURL();
  };
  const fit = new ResizeObserver((all) => {
    for (const { target } of all) {
      const [w, h] = [target.offsetWidth, target.offsetHeight];
      if (!w || !h) continue;
      const strong = target.className === "lens";
      const id = (target.dataset.lens ||= `lens${svg.childElementCount}`);
      let filter = document.getElementById(id);
      if (!filter) {
        filter = document.createElementNS(NS, "filter");
        filter.id = id;
        svg.append(filter);
      }
      const size = `x="0" y="0" width="${w}" height="${h}"`;
      filter.outerHTML = `<filter id="${id}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB" ${size}><feImage href="${map(w, h, strong ? 34 : 20)}" ${size} preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${strong ? 90 : 46}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
      target.style.setProperty("--lens", `url(#${id})`);
    }
  });
  for (const e of document.querySelectorAll(".tabs, .button, .lens")) fit.observe(e);
}

// Streams that run into the icon and leave it as one. Its line continues as the reading progress.
{
  const canvas = document.getElementById("streams");
  const tile = document.getElementById("tile");
  const bar = document.querySelector(".tabs");
  const colors = ["#ffd98a", "#ffb740", "#ff8420", "#ffcf68", "#ff7212", "#ffc65a", "#ffa036", "#f75c08", "#ffdc94"];
  const count = colors.length;
  let [time, began, push, before] = [4, 0, 0, scrollY];
  const ease = (t) => t * t * (3 - 2 * t);

  addEventListener("scroll", () => {
    push = Math.min(5, push + Math.abs(scrollY - before) / 90);
    before = scrollY;
    const all = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty("--read", all > 0 ? Math.min(1, scrollY / all).toFixed(4) : 0);
  }, { passive: true });

  animate(canvas, (g, W, H, passed) => {
    push *= Math.exp(-passed * 2.5);
    time += passed * (1 + push);
    began ||= performance.now();
    const opened = calm.matches ? 1 : Math.min(1, (performance.now() - began) / 1500);
    const [box, own] = [tile.parentElement.getBoundingClientRect(), canvas.getBoundingClientRect()];
    const gap = parseFloat(getComputedStyle(tile.parentElement).paddingLeft);
    const cx = (box.left + gap + box.right) / 2 - own.left;
    const cy = (box.top + box.bottom) / 2 - own.top;
    const beside = own.width < innerWidth - 40;
    const exit = beside ? bar.getBoundingClientRect().bottom - own.top - 5 : cy - 60;
    const shown = cx * (1 - (1 - opened) ** 3);

    const line = (i, x) => {
      const u = x / cx;
      const apart = 1 - ease(Math.min(1, Math.max(0, u)));
      const from = H * (-0.08 + (i / (count - 1)) * 0.98);
      return cy + (from - cy) * apart + Math.sin(u * 4 + i * 1.7 + time * 0.5) * H * 0.03 * apart;
    };
    const half = (i, x) => H * (0.05 + 0.014 * Math.sin((x / cx) * 5 + i * 2 - time * 0.7)) * (1 - 0.8 * ease(Math.min(1, x / cx)));
    const ribbon = (i, from, to, thick) => {
      g.beginPath();
      for (let x = from; x < to; x += 10) g.lineTo(x, line(i, x) - half(i, x) * thick);
      g.lineTo(to, line(i, to) - half(i, to) * thick);
      for (let x = to; x > from; x -= 10) g.lineTo(x, line(i, x) + half(i, x) * thick);
      g.lineTo(from, line(i, from) + half(i, from) * thick);
      g.fill();
    };
    for (let i = 0; i < count; i++) {
      g.globalAlpha = 0.6;
      g.fillStyle = colors[i];
      ribbon(i, -20, shown, 1);
      // Parts of the file on their way
      g.globalAlpha = 0.75;
      g.strokeStyle = "#fff0c8";
      g.lineCap = "round";
      for (let n = 0; n < 2; n++) {
        const at = ((time * (0.1 + (i % 4) * 0.022) + i * 0.37 + n * 0.5) % 1.2) * cx - cx * 0.12;
        const end = Math.min(shown, at + cx * 0.13);
        if (end - at < 6) continue;
        g.lineWidth = 3 + half(i, at) * 0.16;
        g.beginPath();
        for (let x = at; x < end; x += 5) g.lineTo(x, line(i, x));
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    if (opened < 1) return;
    // The complete file
    const y = (x) => cy + (exit - cy) * ease(Math.min(1, (x - cx) / (W - cx)));
    g.strokeStyle = "#fff0c8";
    g.lineWidth = 4;
    g.beginPath();
    for (let x = cx; x < W + 8; x += 8) g.lineTo(x, y(x));
    g.stroke();
    g.fillStyle = "#fffaf0";
    for (let n = 0; n < 2; n++) {
      const x = cx + ((time * 0.42 + n * 0.5) % 1) * (W - cx);
      g.beginPath();
      g.arc(x, y(x), 7, 0, 7);
      g.fill();
    }
  });
}

// The icon as a solid body that turns towards the pointer.
{
  const tile = document.getElementById("tile");
  const size = tile.clientWidth;
  const add = (kind, z, more) => {
    const part = document.createElement("div");
    part.className = kind;
    part.style.transform = `translateZ(${((z * size) / 100).toFixed(2)}px)`;
    more(part);
    tile.append(part);
  };
  const BOLT = "M154 40 88 130H118L108 156H68L128 220 188 156H149L172 108H140Z";
  const bolt = (color) => (part) => {
    part.innerHTML = `<svg viewBox="0 0 256 256" width="100%" height="100%"><path d="${BOLT}" transform="translate(0 -1)" fill="${color}" stroke="${color}" stroke-width="10" stroke-linejoin="round"/></svg>`;
  };
  tile.replaceChildren();
  add("shade", -34, (part) => (part.style.inset = "10% -6% -14% 14%"));
  for (let z = -22; z < 0; z++) {
    const outer = z === -22;
    add("body", z, (part) => (part.style.cssText += `background:#ff9d3a${outer ? "70" : "0b"};box-shadow:inset 0 0 0 1.5px ${outer ? "#fff3d6b0" : "#ffe3b233"},inset 0 0 18px #ff6a0024`));
  }
  add("body", 0, (part) => (part.style.cssText += "background:radial-gradient(circle at 18% 4%,#ffffffa8,#ffffff00 46%),radial-gradient(circle at 88% 100%,#ffe9b880,#ffe9b800 42%),linear-gradient(135deg,#ffc84a59,#ff7a1873 60%,#e14f0099);box-shadow:inset 0 0 0 2px #ffffffb0,inset 0 0 26px #ffffff66"));
  for (let z = 0.8; z < 9; z += 0.8) add("bolt", z, bolt("#e39a52"));
  add("bolt", 9.4, bolt("#fffdf8"));

  const wanted = { x: 0, y: 0 };
  const now = { x: 0, y: 0 };
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const box = tile.parentElement.getBoundingClientRect();
    wanted.y = Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / (innerWidth / 2)));
    wanted.x = Math.max(-1, Math.min(1, (e.clientY - box.top - box.height / 2) / (innerHeight / 2)));
  }, { passive: true });
  let frame = 0;
  let visible = false;
  const turn = (time) => {
    frame = 0;
    now.x += (wanted.x - now.x) * 0.07;
    now.y += (wanted.y - now.y) * 0.07;
    const t = calm.matches ? 0 : time / 1000;
    tile.style.setProperty("--x", `${(12 - now.x * 20 + Math.sin(t * 0.8) * 4).toFixed(2)}deg`);
    tile.style.setProperty("--y", `${(-28 + now.y * 42 + Math.sin(t * 0.55) * 9).toFixed(2)}deg`);
    if (visible && !calm.matches) frame = requestAnimationFrame(turn);
  };
  const next = () => (frame ||= requestAnimationFrame(turn));
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) next();
  }).observe(tile.parentElement);
  calm.addEventListener("change", next);
}

// The tab of the visible section.
{
  const bar = document.querySelector(".row");
  const links = [...bar.querySelectorAll("a")];
  const here = bar.querySelector(".here");
  const mark = () => {
    const link = bar.querySelector("[aria-current]") ?? links[0];
    here.style.setProperty("--l", `${link.offsetLeft}px`);
    here.style.setProperty("--w", `${link.offsetWidth}px`);
  };
  new ResizeObserver(mark).observe(links[0]);
  const seen = new IntersectionObserver((all) => {
    for (const e of all.filter((e) => e.isIntersecting)) {
      for (const link of links) {
        if (link.hash !== `#${e.target.id}`) link.removeAttribute("aria-current");
        else {
          link.setAttribute("aria-current", "true");
          mark();
          bar.scrollTo({ left: link.offsetLeft - (bar.clientWidth - link.clientWidth) / 2 });
        }
      }
    }
  }, { rootMargin: "-30% 0px -69% 0px" });
  for (const link of links) seen.observe(document.querySelector(link.hash));
}

// Packages.
{
  const tabs = [...document.querySelectorAll("[role=tab]")];
  const show = (tab) => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", t === tab);
      t.tabIndex = t === tab ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = t !== tab;
    }
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => show(tab));
    tab.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const to = tabs[(i + step + tabs.length) % tabs.length];
      show(to);
      to.focus();
    });
  });
  const linux = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
  show(tabs[linux ? 1 : 0]);
  if (linux) {
    const { href } = document.querySelector('[data-package="x86_64.AppImage"]');
    for (const a of document.querySelectorAll("[data-system]")) {
      Object.assign(a, { href, textContent: "Download for Linux" });
      a.dataset.package = "x86_64.AppImage";
    }
  }
  for (const button of document.querySelectorAll("[data-copy]")) {
    button.addEventListener("click", async () => {
      const text = document.getElementById(button.dataset.copy).textContent;
      button.textContent = await navigator.clipboard.writeText(text).then(() => "Copied", () => "Not copied");
      setTimeout(() => (button.textContent = "Copy"), 1800);
    });
  }
}

// Torrents without the VPN.
{
  const box = document.getElementById("vpn");
  const button = document.getElementById("drop");
  button.addEventListener("click", () => {
    const off = box.classList.toggle("off");
    button.textContent = off ? "Reconnect the VPN" : "Disconnect the VPN";
    document.getElementById("link").textContent = off
      ? "VPN disconnected. Torrents have stopped."
      : "VPN connected. Torrents are running.";
  });
}

// Simulated download: parts, connections and interruptions.
{
  const canvas = document.getElementById("map");
  const percent = document.getElementById("percent");
  const status = document.getElementById("status");
  const pause = document.getElementById("pause");
  const cut = document.getElementById("cut");
  const CONNECTIONS = 8;
  let parts = [];
  let state = calm.matches ? "paused" : "running";
  let wait = 0;
  let note = 0;

  const start = (done) => {
    parts = Array.from({ length: CONNECTIONS }, (_, i) => {
      const [from, end] = [i / CONNECTIONS, (i + 1) / CONNECTIONS];
      const share = Math.min(0.96, done * (0.7 + ((i * 5) % 8) * 0.1));
      return { from, at: from + (end - from) * share, end, pace: 0.55 + ((i * 3) % 7) * 0.13 };
    });
  };
  const say = (text) => {
    if (status.textContent !== text) status.textContent = text;
  };
  const done = () => parts.reduce((sum, p) => sum + p.at - p.from, 0);

  const advance = (passed) => {
    for (const p of parts.filter((p) => p.at < p.end)) {
      p.at = Math.min(p.end, p.at + p.pace * passed * 0.0055);
      if (p.at < p.end) continue;
      // The free connection takes half of the largest rest.
      const rest = parts.reduce((a, b) => (b.end - b.at > a.end - a.at ? b : a));
      if (rest.end - rest.at < 0.004) continue;
      const half = (rest.at + rest.end) / 2;
      parts.push({ from: half, at: half, end: rest.end, pace: p.pace });
      rest.end = half;
    }
  };

  const next = animate(canvas, (g, W, H, passed) => {
    if (state === "running") {
      advance(passed);
      note = Math.max(0, note - passed);
      const active = parts.filter((p) => p.at < p.end).length;
      if (!active) [state, wait] = ["done", 4];
      else if (!note) say(`${active} connections`);
    } else if (state === "lost" || state === "done") {
      wait -= passed;
      if (state === "lost") say(`Connection lost, retry in ${Math.max(1, Math.ceil(wait))} s`);
      else say("Completed");
      if (wait <= 0 && state === "lost") {
        [state, note] = ["running", 2.5];
        say(`Resumed at ${Math.floor(done() * 100)} %`);
      } else if (wait <= 0) {
        start(0);
        state = "running";
      }
    }
    cut.disabled = state !== "running";
    pause.disabled = state === "lost" || state === "done";
    percent.textContent = `${Math.floor(done() * 100 + 1e-6)} %`;

    const size = 26;
    const rows = Math.floor(H / size);
    const columns = Math.ceil(W / size) + 1;
    const all = rows * columns;
    const left = (W - columns * size) / 2;
    const fill = new Uint8Array(all);
    for (const p of parts) {
      for (let i = Math.floor(p.from * all); i < Math.floor(p.at * all); i++) fill[i] = 1;
      if (p.at < p.end) fill[Math.min(all - 1, Math.floor(p.at * all))] = state === "running" ? 2 : 3;
    }
    const colors = ["#ffffff17", state === "lost" ? "#a8622c" : "#ff8a2a", "#ffffff", "#ffffff66"];
    for (let i = 0; i < all; i++) {
      g.fillStyle = colors[fill[i]];
      g.beginPath();
      g.roundRect(left + (i % columns) * size + 2, Math.floor(i / columns) * size + 2, size - 4, size - 4, 5);
      g.fill();
    }
  });

  pause.addEventListener("click", () => {
    state = state === "paused" ? "running" : "paused";
    pause.textContent = state === "paused" ? "Resume" : "Pause";
    if (state === "paused") say(`Paused at ${Math.floor(done() * 100)} %`);
    next();
  });
  cut.addEventListener("click", () => {
    [state, wait] = ["lost", 3];
    next();
  });
  start(0.46);
  if (state === "paused") {
    pause.textContent = "Resume";
    say("Paused");
  }
}

// Dark and light theme.
{
  const slider = document.getElementById("slider");
  slider.addEventListener("input", () => slider.parentElement.style.setProperty("--at", `${slider.value}%`));
}

// Links to the packages of the latest release. Without an answer, the links in the page remain.
const downloads = [...document.querySelectorAll("[data-package]")];
const project = downloads[0].pathname.split("/").slice(1, 3).join("/");
fetch(`https://api.github.com/repos/${project}/releases/latest`)
  .then((r) => (r.ok ? r.json() : { assets: [] }))
  .then(({ assets }) => {
    for (const { name, browser_download_url: address } of assets) {
      for (const a of downloads) if (name.endsWith(a.dataset.package)) a.href = address;
      for (const e of document.querySelectorAll("[data-name]")) if (name.endsWith(e.dataset.name)) e.textContent = name;
    }
  })
  .catch(() => {});
