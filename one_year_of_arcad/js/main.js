/* =========================================================
   2026 · Unwrapped — interactions & animation
   GSAP 3 + ScrollTrigger + Lenis smooth scroll
   ========================================================= */
(() => {
  "use strict";

  const cfg = window.SITE_CONFIG || { owner: "", people: {} };
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGSAP = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const chapters = $$(".chapter");
  const ambient = $(".ambient");

  /* ---------- 1. Names from config ---------- */
  $$("[data-owner]").forEach(el => (el.textContent = cfg.owner));
  $$("[data-person]").forEach(el => (el.textContent = cfg.people[el.dataset.person] || el.dataset.person));

  /* ---------- 2. Per-chapter colours ---------- */
  chapters.forEach(sec => {
    ["g1", "g2", "g3"].forEach(k => sec.dataset[k] && sec.style.setProperty(`--${k}`, sec.dataset[k]));
  });

  /* ---------- 3. Missing photo placeholders ---------- */
  $$(".frame img, .polaroid img, .filmstrip img").forEach(img => {
    const box = img.closest(".frame, .polaroid, .filmstrip figure");
    box.dataset.file = img.getAttribute("src");
    const mark = () => box.classList.add("missing");
    const ok = () => { box.classList.remove("missing"); scheduleLayout(); };
    if (img.complete) { img.naturalWidth === 0 ? mark() : null; }
    img.addEventListener("error", mark);
    img.addEventListener("load", ok);
  });

  /* ---------- 4. Split headings into characters ---------- */
  function split(el) {
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.textContent = "";
    text.split(/(\s+)/).forEach(tok => {
      if (!tok) return;
      if (/^\s+$/.test(tok)) { el.append(" "); return; }
      const w = document.createElement("span");
      w.className = "w"; w.setAttribute("aria-hidden", "true");
      for (const ch of tok) {
        const c = document.createElement("span");
        c.className = "c"; c.textContent = ch; w.append(c);
      }
      el.append(w);
    });
    el.classList.add("is-split");
    el.style.position = "relative";
  }
  $$(".title, .split").forEach(split);

  // give each char its x offset so the gradient flows continuously across the word
  function paintGradients() {
    $$(".grad.is-split").forEach(h => {
      $$(".c", h).forEach(c => c.style.setProperty("--x", c.offsetLeft + "px"));
    });
  }

  /* ---------- 5. Dots nav + HUD ---------- */
  const dotsNav = $(".dots");
  chapters.forEach((sec, i) => {
    const a = document.createElement("a");
    a.href = "#" + sec.id;
    a.dataset.label = `${String(i + 1).padStart(2, "0")} · ${sec.dataset.title}`;
    a.setAttribute("aria-label", a.dataset.label);
    dotsNav.append(a);
  });
  const dots = $$("a", dotsNav);
  const hudNum = $(".hud-num"), hudTitle = $(".hud-title");
  let current = 0;

  function setActive(i) {
    current = i;
    const sec = chapters[i];
    hudNum.textContent = String(i + 1).padStart(2, "0");
    hudTitle.textContent = sec.dataset.title;
    dots.forEach((d, k) => d.classList.toggle("active", k === i));
    if (sec.dataset.amb1) ambient.style.setProperty("--amb1", sec.dataset.amb1);
    if (sec.dataset.amb2) ambient.style.setProperty("--amb2", sec.dataset.amb2);
  }
  ambient.style.transition = "--amb1 1.6s ease, --amb2 1.6s ease";

  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) setActive(chapters.indexOf(e.target)); });
  }, { rootMargin: "-45% 0px -45% 0px" });
  chapters.forEach(s => io.observe(s));
  setActive(0);

  /* ---------- 6. Smooth scroll (Lenis) ---------- */
  let lenis = null;
  if (!reduceMotion && typeof window.Lenis !== "undefined") {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
    if (hasGSAP) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(t => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  }
  function goTo(target) {
    if (lenis) lenis.scrollTo(target, { duration: 1.6, easing: t => 1 - Math.pow(1 - t, 4) });
    else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    const t = $(a.getAttribute("href"));
    if (t) { e.preventDefault(); goTo(t); }
  }));
  addEventListener("keydown", e => {
    if (["PageDown", "ArrowRight"].includes(e.key)) { e.preventDefault(); goTo(chapters[Math.min(current + 1, chapters.length - 1)]); }
    if (["PageUp", "ArrowLeft"].includes(e.key))    { e.preventDefault(); goTo(chapters[Math.max(current - 1, 0)]); }
  });

  /* ---------- 7. The journey path ---------- */
  const journey = $(".journey");
  const svg = $(".path-svg");
  const line = $(".path-line"), ghost = $(".path-ghost"), traveler = $(".traveler");
  let pathLen = 0, samples = [];

  function buildPath() {
    const jr = journey.getBoundingClientRect();
    const W = journey.offsetWidth, H = journey.offsetHeight;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.style.height = H + "px";

    const markers = [$(".start-marker"), ...$$(".milestone"), $(".destination")];
    const pts = markers.map(m => {
      const r = m.getBoundingClientRect();
      return { x: r.left + r.width / 2 - jr.left, y: r.top + r.height / 2 - jr.top };
    });
    // segment k runs alongside chapter k (cover has no milestone, so offset by one)
    const narrow = W < 860;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], dy = b.y - a.y;
      const sec = chapters[k - 1];
      const left = sec && sec.dataset.media === "left";
      let bx = left ? W * 0.22 : W * 0.78;
      if (narrow) bx = k % 2 ? W * 0.12 : W * 0.88;
      if (k === 1) bx = W * 0.5; // short hop from the cover
      d += ` C ${bx} ${a.y + dy * 0.3}, ${bx} ${a.y + dy * 0.7}, ${b.x} ${b.y}`;
    }
    line.setAttribute("d", d);
    ghost.setAttribute("d", d);
    pathLen = line.getTotalLength();
    line.style.strokeDasharray = pathLen;

    samples = [];
    const N = 600;
    for (let i = 0; i <= N; i++) {
      const l = (pathLen * i) / N;
      samples.push({ l, y: line.getPointAtLength(l).y });
    }
    updatePath(true);
  }

  // small chevrons that stream along the drawn path towards the traveller
  const flowG = $(".flow");
  const SVGNS = "http://www.w3.org/2000/svg";
  const CHEVRONS = 6, GAP = 54, TRAIL = CHEVRONS * GAP;
  const chevrons = Array.from({ length: CHEVRONS }, () => {
    const c = document.createElementNS(SVGNS, "path");
    c.setAttribute("d", "M -4 -5 L 3 0 L -4 5");
    c.setAttribute("class", "chevron");
    flowG.append(c);
    return c;
  });

  let targetLen = 0, curLen = 0, lastY = -1, lastT = performance.now();
  const angleAt = l => {
    const a = line.getPointAtLength(Math.max(0, l - 2)), b = line.getPointAtLength(Math.min(pathLen, l + 2));
    return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  };

  function measureTarget() {
    const y = scrollY;
    const jTop = journey.getBoundingClientRect().top + y;
    const target = reduceMotion ? Infinity : y - jTop + innerHeight * 0.58;
    let len = pathLen;
    for (let i = 0; i < samples.length; i++) {
      if (samples[i].y >= target) {
        const p = samples[i - 1] || samples[i], n = samples[i];
        const f = n.y === p.y ? 0 : (target - p.y) / (n.y - p.y);
        len = p.l + (n.l - p.l) * Math.max(0, Math.min(1, f));
        break;
      }
    }
    targetLen = len;
  }

  function updatePath(force) {
    if (!samples.length) return;
    const now = performance.now(), dt = Math.min(64, now - lastT); lastT = now;
    const y = scrollY;
    if (force || y !== lastY) {
      lastY = y; measureTarget();
      const max = document.documentElement.scrollHeight - innerHeight;
      $(".hud-progress span").style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    }
    if (force || reduceMotion) curLen = targetLen;
    else curLen += (targetLen - curLen) * (1 - Math.pow(0.0015, dt / 1000)); // smooth glide

    const len = Math.max(0, curLen);
    line.style.strokeDashoffset = pathLen - len;
    const pt = line.getPointAtLength(len);
    traveler.setAttribute("transform", `translate(${pt.x} ${pt.y}) rotate(${angleAt(len)})`);
    traveler.style.opacity = len <= 1 ? 0 : 1;

    // stream of arrows flowing along the travelled path
    const t = reduceMotion ? 0 : now / 1000;
    chevrons.forEach((c, k) => {
      const off = (t * 70 + k * GAP) % TRAIL;          // 0 → TRAIL
      const l = len - TRAIL + off;
      if (l <= 4 || len - l < 22) { c.style.opacity = 0; return; }
      const p = line.getPointAtLength(l);
      c.setAttribute("transform", `translate(${p.x} ${p.y}) rotate(${angleAt(l)})`);
      c.style.opacity = (off / TRAIL) * 0.9;
    });
  }

  let layoutTimer;
  function scheduleLayout() {
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(() => {
      paintGradients();
      if (hasGSAP) ScrollTrigger.refresh();
      buildPath();
    }, 120);
  }
  addEventListener("resize", scheduleLayout);
  const loop = () => { if (!document.hidden) updatePath(false); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);

  /* ---------- 8. Fireflies ---------- */
  (function fireflies() {
    const cv = $(".fireflies"); if (!cv || reduceMotion) return;
    const ctx = cv.getContext("2d");
    let w, h, dpr, flies = [];
    const colors = ["255,214,140", "180,240,170", "160,235,225"];
    function size() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.width = innerWidth * dpr; h = cv.height = innerHeight * dpr;
      const n = Math.round(Math.min(46, innerWidth / 32));
      flies = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: (Math.random() * 1.6 + .6) * dpr,
        vx: (Math.random() - .5) * .25 * dpr, vy: (Math.random() - .5) * .25 * dpr,
        p: Math.random() * Math.PI * 2, s: Math.random() * .02 + .008,
        c: colors[(Math.random() * colors.length) | 0],
      }));
    }
    function tick() {
      ctx.clearRect(0, 0, w, h);
      for (const f of flies) {
        f.p += f.s; f.x += f.vx + Math.sin(f.p) * .15; f.y += f.vy + Math.cos(f.p * .7) * .12;
        if (f.x < 0) f.x = w; if (f.x > w) f.x = 0; if (f.y < 0) f.y = h; if (f.y > h) f.y = 0;
        const a = (Math.sin(f.p * 2) + 1) / 2 * .7 + .1;
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 6);
        g.addColorStop(0, `rgba(${f.c},${a})`); g.addColorStop(1, `rgba(${f.c},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 6, 0, Math.PI * 2); ctx.fill();
      }
      if (!document.hidden) requestAnimationFrame(tick);
    }
    document.addEventListener("visibilitychange", () => { if (!document.hidden) requestAnimationFrame(tick); });
    addEventListener("resize", size);
    size(); requestAnimationFrame(tick);
  })();

  /* ---------- 9. Count-up stats ---------- */
  const statIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      statIO.unobserve(e.target);
      const end = +e.target.dataset.count, t0 = performance.now(), dur = reduceMotion ? 1 : 1600;
      const step = now => {
        const p = Math.min(1, (now - t0) / dur);
        e.target.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: .6 });
  $$("[data-count]").forEach(el => statIO.observe(el));

  /* ---------- 10. Cinematic GSAP animations ---------- */
  // skip tweens whose target list is empty (keeps the console clean)
  if (typeof window.gsap !== "undefined") {
    const P = gsap.core.Timeline.prototype, orig = P.from;
    P.from = function (t, v, pos) { return Array.isArray(t) && !t.length ? this : orig.call(this, t, v, pos); };
  }
  function chapterTimeline(sec, opts = {}) {
    const fromLeft = sec.dataset.media === "left";
    const frame = $(".frame", sec), img = $(".frame img", sec);
    const round = frame.classList.contains("arch") ? "round 999px 999px 28px 28px" : "round 28px";
    const tl = gsap.timeline(opts);
    tl.fromTo(frame,
        { clipPath: (fromLeft ? "inset(0% 100% 0% 0% " : "inset(0% 0% 0% 100% ") + round + ")" },
        { clipPath: "inset(0% 0% 0% 0% " + round + ")", duration: 1.3, ease: "expo.inOut" })
      .from(img, { scale: 1.35, duration: 1.8, ease: "expo.out" }, "<0.25")
      .fromTo(frame.closest(".media"), { "--ring": 0 }, { "--ring": 0.85, duration: 1.2, ease: "power2.out" }, "<0.3")
      .from($$(".kicker", sec).slice(0, 1), { x: fromLeft ? 40 : -40, opacity: 0, duration: .7, ease: "power3.out" }, "<0.1")
      .from($$(".title .c", sec), {
          yPercent: 120, rotate: () => gsap.utils.random(-14, 14), opacity: 0,
          stagger: .028, duration: .95, ease: "back.out(1.6)" }, "<0.1")
      .from($$(".subtitle .c", sec), { yPercent: 100, opacity: 0, stagger: .015, duration: .6, ease: "power3.out" }, "<0.3")
      .from($$(".copy > p, .copy > .cta", sec), { x: fromLeft ? 60 : -60, opacity: 0, stagger: .12, duration: .85, ease: "power3.out" }, "<0.2")
      .from($$(".chips li, .steps li", sec), { y: 18, opacity: 0, scale: .9, stagger: .05, duration: .5, ease: "back.out(2)" }, "<0.3")
      .from($$(".polaroid", sec), { y: 80, opacity: 0, rotate: (i) => (i % 2 ? -25 : 25), stagger: .15, duration: 1, ease: "expo.out", clearProps: "transform" }, "<-0.4")
      .from($$(".badge-float", sec), { scale: 0, opacity: 0, rotate: -40, duration: .8, ease: "back.out(2.2)" }, "<0.2")
      .from($$(".milestone span", sec), { scale: .4, opacity: 0, duration: .6, ease: "back.out(2)" }, 0)
      .from($$(".filmstrip figure", sec), { y: 70, opacity: 0, rotate: (i) => (i % 2 ? 4 : -4), stagger: .08, duration: .9, ease: "expo.out" }, "<0.6");
    return tl;
  }

  function initGSAP() {
    gsap.registerPlugin(ScrollTrigger);

    chapters.forEach((sec, i) => {
      if (i === 0) return; // cover animates after loader
      chapterTimeline(sec, {
        scrollTrigger: { trigger: sec, start: "top 72%", end: "bottom 15%", toggleActions: "play none none reverse" },
      });
      // gentle parallax on the main photo
      gsap.fromTo($(".frame img", sec), { yPercent: -7 }, {
        yPercent: 3, ease: "none",
        scrollTrigger: { trigger: sec, start: "top bottom", end: "bottom top", scrub: true },
      });
      // copy drifts slightly slower than the photo: depth
      gsap.fromTo($(".copy", sec), { y: 40 }, {
        y: -40, ease: "none",
        scrollTrigger: { trigger: sec, start: "top bottom", end: "bottom top", scrub: true },
      });
    });

    // finale wrapped cards
    gsap.from(".stat", {
      y: 60, opacity: 0, scale: .9, stagger: .1, duration: .9, ease: "back.out(1.6)",
      scrollTrigger: { trigger: ".wrapped", start: "top 80%", toggleActions: "play none none reverse" },
    });
    gsap.from(".outro", {
      opacity: 0, y: 30, letterSpacing: "0.2em", duration: 1.4, ease: "power3.out",
      scrollTrigger: { trigger: ".outro", start: "top 90%", toggleActions: "play none none reverse" },
    });

    // cover: loader → reveal
    const cover = chapters[0];
    const coverTl = chapterTimeline(cover, { paused: true });
    coverTl.from(".start-marker", { opacity: 0, y: 20, duration: .6 }, "-=0.4")
           .from(".hud", { y: -80, opacity: 0, duration: .8, ease: "power3.out" }, 0.4)
           .from(".dots a", { x: 30, opacity: 0, stagger: .04, duration: .5 }, 0.6);

    const loader = $(".loader"), num = $(".loader-num");
    const intro = gsap.timeline({
      onComplete: () => { loader.classList.add("done"); document.body.classList.remove("is-loading"); },
    });
    intro.to(".loader-bar span", { width: "100%", duration: 1.3, ease: "power2.inOut" })
      .to(num, { yPercent: -100, opacity: 0, duration: .35, ease: "power2.in" }, "-=0.35")
      .add(() => { num.textContent = "2026"; })
      .fromTo(num, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .5, ease: "back.out(2)" })
      .to(loader, { clipPath: "inset(0 0 100% 0)", duration: 1.1, ease: "expo.inOut" }, "+=0.35")
      .add(() => coverTl.play(), "-=0.55");

    // safety net: if frames are throttled (background tab etc.), finish the intro anyway
    setTimeout(() => {
      if (intro.progress() < 1) intro.progress(1);
      if (coverTl.progress() < 1) coverTl.progress(1);
    }, 5500);
  }

  /* ---------- 11. Boot ---------- */
  document.body.classList.add("is-loading");
  const ready = (document.fonts && document.fonts.ready) || Promise.resolve();
  ready.then(() => {
    paintGradients();
    if (hasGSAP && !reduceMotion) {
      initGSAP();
    } else {
      $(".loader").classList.add("done");
      document.body.classList.remove("is-loading");
    }
    buildPath();
    if (hasGSAP) ScrollTrigger.refresh();
  });
  addEventListener("load", scheduleLayout);
})();
