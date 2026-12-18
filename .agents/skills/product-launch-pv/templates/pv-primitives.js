/* ==========================================================================
   Product Launch PV v4 — Story-Arc Cinema & Inside-the-UI Motion Primitives
   New in v4:
     - createWorkspaceMacroStage (Inside-the-UI 2.4x macro focusPoint, pullBack, boxSelect, spotlight)
     - phaseSwap (Zero-overlap exclusive intra-scene handoff — eliminates double-text bleed!)
     - buildFullBleedMacroKeyboard + animateMacroKeyPress (Wufan 01:24 full-frame 3D macro keyboard)
     - createBrandBadgeMascot (Brand-native rounded-square OR orb living mascot)
     - buildFiveStepTwistHtml + mountFiveStepTwist (100% deterministic 2-beat silence + cursor pill flip)
     - buildVisualCallbackWallHtml (Real screenshots + multi-aesthetic mini-UI finale callback wall)
     - Motivated Transition Engine (panel-wipe / zoom-through / morph-element / aperture-iris / themed-door-open;
       ZERO hardcoded red shipping containers unless explicitly opted in!)
   STRICT DETERMINISM: Every fromTo uses immediateRender:false; zero tl.call() DOM mutations.
   ========================================================================== */

(function () {
  "use strict";

  const LUCIDE_SVGS = {
    chat: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    team: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`,
    apps: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
    docs: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
    explore: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/></svg>`,
    arrowUp: `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    cursor: `<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 4L7 28L13.5 22.3L18.2 31.2L22 29.2L17.4 20.4L26.2 20.4L7 4Z" fill="#14161A" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
  };

  let _svgBlurSeq = 0;

  function applyProductTokens(productTruth) {
    if (!productTruth || !productTruth.tokens) return;
    const root = document.documentElement;
    const map = {
      bg: "--pv-bg",
      surface: "--pv-surface",
      ink: "--pv-ink",
      muted: "--pv-muted",
      accent: "--pv-accent",
      accentSoft: "--pv-accent-soft",
      highlight: "--pv-highlight",
      success: "--pv-success",
      danger: "--pv-danger",
      darkBg: "--pv-dark-bg",
      electricA: "--pv-electric-a",
      electricB: "--pv-electric-b",
      radiusCard: "--pv-radius",
    };
    for (const [k, cssVar] of Object.entries(map)) {
      if (productTruth.tokens[k]) root.style.setProperty(cssVar, productTruth.tokens[k]);
    }
  }

  function createDirectionalBlurFilter() {
    const id = "pv-mblur-" + ++_svgBlurSeq;
    let svg = document.getElementById("pv-svg-filters");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = "pv-svg-filters";
      svg.setAttribute("style", "position:absolute;width:0;height:0;pointer-events:none;");
      document.body.appendChild(svg);
    }
    const defs = svg.querySelector("defs") || svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "defs"));
    const filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
    filter.setAttribute("id", id);
    filter.setAttribute("x", "-20%");
    filter.setAttribute("y", "-20%");
    filter.setAttribute("width", "140%");
    filter.setAttribute("height", "140%");
    const blur = document.createElementNS("http://www.w3.org/2000/svg", "feGaussianBlur");
    blur.setAttribute("in", "SourceGraphic");
    blur.setAttribute("stdDeviation", "0 0");
    filter.appendChild(blur);
    defs.appendChild(filter);
    return { id, blurEl: blur };
  }

  function pulseDirectionalBlur(tl, targetEl, axis, peakPx, tSec, dur) {
    const { id, blurEl } = createDirectionalBlurFilter();
    const state = { v: 0 };
    const half = dur * 0.48;
    const applyVal = () => {
      if (state.v <= 0.2) {
        targetEl.style.filter = "";
        blurEl.setAttribute("stdDeviation", "0 0");
      } else {
        targetEl.style.filter = `url(#${id})`;
        blurEl.setAttribute("stdDeviation", axis === "y" ? `0 ${state.v.toFixed(1)}` : `${state.v.toFixed(1)} 0`);
      }
    };
    tl.to(state, { v: peakPx, duration: half, ease: "power2.in", onUpdate: applyVal }, tSec);
    tl.to(state, { v: 0, duration: dur - half, ease: "power2.out", onUpdate: applyVal, onComplete: applyVal }, tSec + half);
  }

  function normalizeCamProps(props) {
    const out = Object.assign({}, props);
    if (out.rx !== undefined) { out.rotationX = out.rx; delete out.rx; }
    if (out.ry !== undefined) { out.rotationY = out.ry; delete out.ry; }
    if (out.rz !== undefined) { out.rotationZ = out.rz; delete out.rz; }
    return out;
  }

  function createCameraRig(rigEl) {
    function getParallaxLayers() {
      return [...rigEl.querySelectorAll("[data-depth]")].map((node) => ({
        node,
        depth: parseFloat(node.dataset.depth || "1") || 1,
      }));
    }

    function driveParallax(tl, props, tSec, dur, ease, isSet) {
      const hasX = typeof props.x === "number";
      const hasY = typeof props.y === "number";
      if (!hasX && !hasY) return;
      const layers = getParallaxLayers();
      for (const { node, depth } of layers) {
        const factor = depth - 1.0;
        if (Math.abs(factor) < 0.01) continue;
        const p = {};
        if (hasX) p.x = Math.round(props.x * factor * 0.65);
        if (hasY) p.y = Math.round(props.y * factor * 0.65);
        if (isSet) {
          tl.set(node, p, tSec);
        } else {
          tl.to(node, Object.assign({ duration: dur, ease: ease || "power3.inOut" }, p), tSec);
        }
      }
    }

    return {
      el: rigEl,
      set(tl, props, tSec) {
        const norm = normalizeCamProps(props);
        tl.set(rigEl, norm, tSec);
        driveParallax(tl, norm, tSec, 0, null, true);
      },
      glide(tl, props, tSec, dur, ease) {
        const d = dur || 0.75;
        const ez = ease || "power3.inOut";
        const norm = normalizeCamProps(props);
        tl.to(rigEl, Object.assign({ duration: d, ease: ez }, norm), tSec);
        driveParallax(tl, norm, tSec, d, ez, false);
      },
      whipPan(tl, props, tSec, dur) {
        const d = dur || 0.44;
        const axis = props.axis || "x";
        const blurPx = props.blurPx ?? 24;
        const clean = normalizeCamProps(props);
        delete clean.axis;
        delete clean.blurPx;
        tl.to(rigEl, Object.assign({ duration: d, ease: "power4.inOut" }, clean), tSec);
        driveParallax(tl, clean, tSec, d, "power4.inOut", false);
        pulseDirectionalBlur(tl, rigEl, axis, blurPx, tSec, d);
      },
      rackFocus(tl, bgEl, blurPx, tSec, dur) {
        tl.to(
          bgEl,
          {
            filter: blurPx > 0 ? `blur(${blurPx}px) saturate(0.92)` : "blur(0px) saturate(1)",
            duration: dur || 0.45,
            ease: "power2.inOut",
          },
          tSec
        );
      },
    };
  }

  /**
   * v4 Exclusive Intra-Scene Phase Swap:
   * Guarantees outEl finishes fading out cleanly (+gap) BEFORE inEl enters — zero double-text overlap!
   */
  function phaseSwap(tl, outEl, inEl, tSec, opts) {
    const outDur = (opts && opts.outDur) ?? 0.24;
    const gap = (opts && opts.gap) ?? 0.06;
    const inDur = (opts && opts.inDur) ?? 0.36;
    const dir = (opts && opts.dir) || "up";
    const outY = dir === "up" ? -56 : dir === "down" ? 56 : 0;
    const inY = dir === "up" ? 48 : dir === "down" ? -48 : 0;

    if (outEl) {
      tl.to(outEl, { y: outY, scale: 0.92, autoAlpha: 0, duration: outDur, ease: "power3.in" }, tSec);
    }
    if (inEl) {
      tl.fromTo(
        inEl,
        { y: inY, scale: 0.94, autoAlpha: 0 },
        { y: 0, scale: 1, autoAlpha: 1, duration: inDur, ease: "power3.out", immediateRender: false },
        tSec + outDur + gap
      );
    }
    return tSec + outDur + gap + inDur;
  }

  /**
   * v4 Inside-the-UI Camera Travel Stage:
   * Mounts a real logged-in workspace screenshot (or full 16:9 HTML shell) and lets the camera
   * travel seamlessly from 2.4x macro focus -> 1.0x full-workspace pull-back -> live boxSelect!
   */
  function createWorkspaceMacroStage(container, opts) {
    const imgSrc = opts && opts.imgSrc;
    const innerHtml = opts && opts.innerHtml;
    const imgPosition = (opts && opts.imgPosition) || "left top";

    const stage = document.createElement("div");
    stage.className = "pv-ws-stage";
    stage.innerHTML = `
      <div class="pv-ws-world">
        <div class="pv-ws-shell">
          ${imgSrc ? `<img class="pv-ws-img" src="${imgSrc}" style="object-position:${imgPosition};" alt="" />` : innerHtml || ""}
          <div class="pv-ws-overlay">
            <div class="pv-ws-spotlight"></div>
            <div class="pv-ws-boxsel">
              <div class="pv-ws-boxsel-tag">框选问助理</div>
              <span class="pv-ws-boxsel-handle tl"></span>
              <span class="pv-ws-boxsel-handle tr"></span>
              <span class="pv-ws-boxsel-handle bl"></span>
              <span class="pv-ws-boxsel-handle br"></span>
            </div>
          </div>
        </div>
      </div>
    `;
    container.appendChild(stage);

    const world = stage.querySelector(".pv-ws-world");
    const shell = stage.querySelector(".pv-ws-shell");
    const overlay = stage.querySelector(".pv-ws-overlay");
    const boxSel = stage.querySelector(".pv-ws-boxsel");
    const boxTag = stage.querySelector(".pv-ws-boxsel-tag");
    const spot = stage.querySelector(".pv-ws-spotlight");

    // Compute translation so that pixel (x, y) inside the 1920x1080 world lands dead-center at given scale
    function focusTransform(p) {
      const sc = p.scale ?? 1.0;
      const fx = p.x ?? 960;
      const fy = p.y ?? 540;
      return {
        x: Math.round((960 - fx) * sc),
        y: Math.round((540 - fy) * sc),
        scale: sc,
        rotationX: p.rx ?? 0,
        rotationY: p.ry ?? 0,
        rotationZ: p.rz ?? 0,
      };
    }

    return {
      stage,
      world,
      shell,
      overlay,
      setFocus(tl, p, tSec) {
        tl.set(world, focusTransform(p), tSec);
      },
      focusPoint(tl, p, tSec, dur, ease) {
        tl.to(
          world,
          Object.assign({ duration: dur ?? 0.85, ease: ease || "power3.inOut" }, focusTransform(p)),
          tSec
        );
      },
      pullBack(tl, tSec, dur, opts2) {
        const sc = (opts2 && opts2.scale) ?? 0.98;
        tl.to(
          world,
          {
            x: (opts2 && opts2.x) ?? 0,
            y: (opts2 && opts2.y) ?? 0,
            scale: sc,
            rotationX: (opts2 && opts2.rx) ?? 2.5,
            rotationY: (opts2 && opts2.ry) ?? -2,
            rotationZ: (opts2 && opts2.rz) ?? 0,
            duration: dur ?? 0.95,
            ease: (opts2 && opts2.ease) || "power3.inOut",
          },
          tSec
        );
      },
      boxSelect(tl, rect, tSec, dur) {
        if (rect.label) boxTag.textContent = rect.label;
        tl.fromTo(
          boxSel,
          { left: rect.x, top: rect.y, width: 24, height: 24, autoAlpha: 0 },
          {
            left: rect.x,
            top: rect.y,
            width: rect.w,
            height: rect.h,
            autoAlpha: 1,
            duration: dur ?? 0.55,
            ease: "power3.out",
            immediateRender: false,
          },
          tSec
        );
      },
      clearBoxSelect(tl, tSec) {
        tl.to(boxSel, { autoAlpha: 0, duration: 0.22 }, tSec);
      },
      spotlight(tl, rect, tSec, dur) {
        tl.fromTo(
          spot,
          { left: rect.x, top: rect.y, width: rect.w, height: rect.h, scale: 1.06, autoAlpha: 0 },
          {
            left: rect.x,
            top: rect.y,
            width: rect.w,
            height: rect.h,
            scale: 1,
            autoAlpha: 1,
            duration: dur ?? 0.35,
            ease: "power2.out",
            immediateRender: false,
          },
          tSec
        );
      },
    };
  }

  /**
   * v4 Full-Bleed 3D Macro Mechanical Keyboard (Wufan 01:24 Signature!)
   */
  function buildFullBleedMacroKeyboardHtml(opts) {
    const heroLabel = (opts && opts.heroLabel) || "合并 ↵";
    const rowTop = (opts && opts.rowTop) || ["3", "4", "5", "6", "7", "8", "9"];
    const rowMid = (opts && opts.rowMid) || ["E", "R", "T", "Y", "U", "I", "O"];
    const rowHeroLeft = (opts && opts.rowHeroLeft) || ["F", "G"];
    const rowHeroRight = (opts && opts.rowHeroRight) || ["H", "J"];
    const rowBot = (opts && opts.rowBot) || ["C", "V", "B", "N", "M", ",", "."];

    const renderRow = (keys) =>
      `<div class="pv-macro-kbd-row">${keys.map((k) => `<div class="pv-macro-cap">${k}</div>`).join("")}</div>`;

    return `
      <div class="pv-macro-kbd-stage">
        <div class="pv-macro-kbd-board">
          ${renderRow(rowTop)}
          ${renderRow(rowMid)}
          <div class="pv-macro-kbd-row">
            ${rowHeroLeft.map((k) => `<div class="pv-macro-cap">${k}</div>`).join("")}
            <div class="pv-macro-cap hero-enter">${heroLabel}</div>
            ${rowHeroRight.map((k) => `<div class="pv-macro-cap">${k}</div>`).join("")}
          </div>
          ${renderRow(rowBot)}
        </div>
      </div>
    `;
  }

  function animateMacroKeyPress(tl, rootEl, tSec, opts) {
    const hero = rootEl.querySelector(".pv-macro-cap.hero-enter");
    if (!hero) return;
    const hold = (opts && opts.hold) ?? 0.14;
    tl.to(
      hero,
      {
        y: 22,
        boxShadow:
          "0 4px 0 #1B3BB8, 0 14px 26px rgba(37, 99, 235, 0.38), inset 0 5px 8px rgba(255,255,255,0.46)",
        duration: 0.09,
        ease: "power3.in",
      },
      tSec
    );
    tl.to(
      hero,
      {
        y: 0,
        boxShadow:
          "0 26px 0 #1B3BB8, 0 44px 72px rgba(37, 99, 235, 0.44), inset 0 5px 8px rgba(255,255,255,0.46), inset 0 -10px 18px rgba(23,47,148,0.34)",
        duration: 0.24,
        ease: "back.out(2.2)",
      },
      tSec + hold
    );
  }

  /**
   * v4 Brand-Native Living Mascot (rounded-square logo OR glossy orb, deterministic eyes)
   */
  function createBrandBadgeMascot(container, opts) {
    const size = (opts && opts.size) || 190;
    const shape = (opts && opts.shape) || "rounded-square";
    const letter = (opts && opts.letter) || "";
    const gradient = (opts && opts.gradient) || "";

    const wrap = document.createElement("div");
    wrap.className = `pv-brand-mascot ${shape}`;
    wrap.style.width = size + "px";
    wrap.style.height = size + "px";
    if (gradient) wrap.style.background = gradient;

    if (letter) {
      wrap.innerHTML = `
        <div class="pv-brand-mascot-face">
          <div class="pv-brand-mascot-letter" style="font-size:${Math.round(size * 0.36)}px;">${letter}</div>
          <div class="pv-clay-eyes" style="height:26%;gap:${Math.round(size * 0.09)}px;">
            <div class="pv-clay-eye" style="width:16%;height:100%;"></div>
            <div class="pv-clay-eye" style="width:16%;height:100%;"></div>
          </div>
        </div>
      `;
    } else {
      wrap.innerHTML = `
        <div class="pv-brand-mascot-face">
          <div class="pv-clay-eyes">
            <div class="pv-clay-eye"></div>
            <div class="pv-clay-eye"></div>
          </div>
        </div>
      `;
    }
    container.appendChild(wrap);

    const eyesBox = wrap.querySelector(".pv-clay-eyes");
    const eyes = wrap.querySelectorAll(".pv-clay-eye");

    return {
      el: wrap,
      blink(tl, tSec) {
        tl.to(eyes, { scaleY: 0.1, duration: 0.08, ease: "power2.in" }, tSec);
        tl.to(eyes, { scaleY: 1, duration: 0.12, ease: "back.out(2)" }, tSec + 0.09);
      },
      squint(tl, tSec, holdDur) {
        const h = holdDur || 0.65;
        tl.to(eyes, { scaleY: 0.16, scaleX: 1.18, duration: 0.14, ease: "power2.out" }, tSec);
        tl.to(eyes, { scaleY: 1, scaleX: 1, duration: 0.18, ease: "back.out(1.8)" }, tSec + h);
      },
      lookAt(tl, dx, dy, tSec, dur) {
        tl.to(eyesBox, { x: dx, y: dy, duration: dur || 0.3, ease: "power2.out" }, tSec);
      },
      hop(tl, tSec) {
        tl.to(wrap, { scaleX: 1.1, scaleY: 0.88, y: 10, duration: 0.12, ease: "power2.in" }, tSec);
        tl.to(wrap, { scaleX: 0.94, scaleY: 1.08, y: -28, duration: 0.2, ease: "power2.out" }, tSec + 0.12);
        tl.to(wrap, { scaleX: 1, scaleY: 1, y: 0, duration: 0.24, ease: "bounce.out" }, tSec + 0.32);
      },
    };
  }

  /**
   * v4 Five-Step Grand Silence Twist (Wufan 02:07-02:23 Exact Rhythm, 100% Deterministic!)
   * Returns { mount(tl, t0, dur), syncAt(tSec, s0) } so zero tl.call() DOM mutations occur.
   */
  function setupFiveStepTwist(el, opts) {
    const baseText = (opts && opts.baseText) || "这就是产品";
    const oldLead = (opts && opts.oldLead) || "除了";
    const oldTag = (opts && opts.oldTag) || "一起做事";
    const newLead = (opts && opts.newLead) || "还能";
    const newTag = (opts && opts.newTag) || "一起创造";
    const subLine = (opts && opts.subLine) || "";
    const cursorName = (opts && opts.cursorName) || "我";
    const cursorColor = (opts && opts.cursorColor) || "#14161A";
    const mascotOpts = (opts && opts.mascot) || { size: 138, shape: "rounded-square", letter: "" };

    const silence1Sec = (opts && opts.silence1Sec) ?? 1.85;
    const silence2Sec = (opts && opts.silence2Sec) ?? 1.25;
    const riserSec = (opts && opts.riserSec) ?? 1.2;
    const qAt = silence1Sec;
    const riseAt = silence1Sec + silence2Sec;
    const burstAt = riseAt + riserSec;
    const flipAt = burstAt + 1.05;

    el.classList.add("bg-dark-void");
    el.innerHTML = `
      <div class="pv-twist-glow"></div>
      <div class="pv-twist-ring"></div>
      <div class="pv-twist-void">
        <div class="pv-twist-line">
          <span>${baseText}</span><span class="pv-twist-period">。</span><span class="pv-twist-qmark" style="display:none;">吗？</span>
        </div>
      </div>
      <div class="pv-twist-electric bg-electric-burst">
        <div class="pv-twist-frame-lines"></div>
        <div class="pv-twist-swap-row">
          <div class="pv-twist-mascot-slot"></div>
          <span class="pv-twist-lead">${oldLead}</span>
          <span class="pv-twist-pill">${oldTag}</span>
        </div>
        ${subLine ? `<div class="pv-twist-sub" style="opacity:0;">${subLine}</div>` : ""}
      </div>
    `;

    const glow = el.querySelector(".pv-twist-glow");
    const ring = el.querySelector(".pv-twist-ring");
    const line = el.querySelector(".pv-twist-line");
    const period = el.querySelector(".pv-twist-period");
    const qmark = el.querySelector(".pv-twist-qmark");
    const electric = el.querySelector(".pv-twist-electric");
    const leadEl = el.querySelector(".pv-twist-lead");
    const pillEl = el.querySelector(".pv-twist-pill");
    const subEl = el.querySelector(".pv-twist-sub");
    const mascot = createBrandBadgeMascot(el.querySelector(".pv-twist-mascot-slot"), mascotOpts);
    const cursor = createMultiplayerCursor(electric, { name: cursorName, color: cursorColor });

    return {
      timings: { qAt, riseAt, burstAt, flipAt },
      syncAt(tSec, s0) {
        const local = tSec - s0;
        const showQ = local >= qAt;
        period.style.display = showQ ? "none" : "inline";
        qmark.style.display = showQ ? "inline-block" : "none";

        const flipped = local >= flipAt;
        leadEl.textContent = flipped ? newLead : oldLead;
        pillEl.textContent = flipped ? newTag : oldTag;
      },
      mount(tl, t0) {
        tl.set(line, { autoAlpha: 0, scale: 0.94 }, t0);
        tl.set(glow, { opacity: 0 }, t0);
        tl.set(electric, { autoAlpha: 0, clipPath: "circle(0% at 50% 50%)" }, t0);

        // Beat 2: Vacuum silence statement
        tl.to(line, { autoAlpha: 1, scale: 1, duration: 0.42, ease: "power2.out" }, t0 + 0.14);

        // Beat 3: Punctuation twist into lemon-yellow "吗？" + 1.25s second suspense hold!
        tl.fromTo(
          qmark,
          { scale: 1.75, y: -22, rotate: -10, autoAlpha: 0 },
          { scale: 1, y: 0, rotate: 0, autoAlpha: 1, duration: 0.3, ease: "back.out(2.2)", immediateRender: false },
          t0 + qAt
        );

        // Beat 4: Smooth midnight-indigo lift + energy build-up
        tl.to(glow, { opacity: 1, duration: riserSec, ease: "power2.in" }, t0 + riseAt);
        tl.to(line, { scale: 1.09, duration: riserSec, ease: "power1.in" }, t0 + riseAt);

        // Beat 5: Radial shockwave -> full electric blue burst -> cursor physically flips yellow pill!
        tl.fromTo(
          ring,
          { scale: 0.25, opacity: 1 },
          { scale: 11, opacity: 0, duration: 0.52, ease: "power3.out", immediateRender: false },
          t0 + burstAt - 0.04
        );
        tl.to(line, { scale: 1.24, autoAlpha: 0, duration: 0.22, ease: "power3.in" }, t0 + burstAt - 0.04);
        tl.to(
          electric,
          { autoAlpha: 1, clipPath: "circle(115% at 50% 50%)", duration: 0.42, ease: "power4.out" },
          t0 + burstAt
        );
        mascot.blink(tl, t0 + burstAt + 0.35);

        cursor.place(tl, 1520, 740, t0 + burstAt + 0.32);
        cursor.moveTo(tl, 1290, 578, t0 + burstAt + 0.38, 0.52);
        cursor.click(tl, t0 + flipAt - 0.06);

        // Tactile squash-flip of the yellow keyword capsule
        tl.to(pillEl, { scale: 0.84, rotate: -5, duration: 0.1, ease: "power2.in" }, t0 + flipAt - 0.08);
        tl.to(pillEl, { scale: 1.06, rotate: 0, duration: 0.28, ease: "back.out(2.2)" }, t0 + flipAt + 0.02);
        tl.to(pillEl, { scale: 1.0, duration: 0.2, ease: "power2.out" }, t0 + flipAt + 0.3);
        mascot.hop(tl, t0 + flipAt + 0.04);

        if (subEl) {
          tl.fromTo(
            subEl,
            { y: 26, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.38, ease: "power3.out", immediateRender: false },
            t0 + flipAt + 0.26
          );
        }
      },
    };
  }

  /**
   * v4 Visual Callback Wall (Replaces text-only KPI Bento wall with real screenshots & mini-UI art!)
   */
  function buildVisualCallbackWallHtml(tiles) {
    const items = (tiles || [])
      .map((t) => {
        if (t.type === "screenshot") {
          return `
            <div class="pv-callback-tile shot">
              <img src="${t.imgSrc}" style="object-position:${t.pos || "left top"};" alt="${t.caption || ""}" />
              ${t.caption ? `<div class="pv-callback-caption">${t.caption}</div>` : ""}
            </div>
          `;
        }
        if (t.type === "hero-center") {
          return `
            <div class="pv-callback-tile hero-center">
              <div style="font-size:20px;font-weight:800;opacity:0.84;">${t.tag || ""}</div>
              <div style="font-size:74px;font-weight:900;letter-spacing:-0.04em;line-height:1;">${t.title || ""}</div>
              <div style="font-size:26px;font-weight:800;opacity:0.94;">${t.sub || ""}</div>
            </div>
          `;
        }
        return `
          <div class="pv-callback-tile mini-ui" style="${t.bg ? `background:${t.bg};` : ""}${t.color ? `color:${t.color};` : ""}">
            ${t.html || ""}
          </div>
        `;
      })
      .join("");
    return `<div class="pv-callback-world"><div class="pv-callback-grid">${items}</div></div>`;
  }

  function splitTextToGlyphs(el) {
    if (el.dataset.pvGlyphsReady === "1") return [...el.querySelectorAll(".pv-glyph")];
    const glyphs = [];
    function walk(node) {
      if (node.nodeType === 3) {
        const txt = node.nodeValue || "";
        if (!txt.trim() && !txt.includes(" ")) return;
        const frag = document.createDocumentFragment();
        for (const ch of [...txt]) {
          if (ch === "\n" || ch === "\r") continue;
          const span = document.createElement("span");
          span.className = "pv-glyph";
          span.innerHTML = ch === " " ? "&nbsp;" : ch;
          frag.appendChild(span);
          glyphs.push(span);
        }
        node.parentNode.replaceChild(frag, node);
      } else if (node.nodeType === 1 && node.tagName !== "BR" && !node.classList.contains("pv-glyph")) {
        [...node.childNodes].forEach(walk);
      }
    }
    [...el.childNodes].forEach(walk);
    el.dataset.pvGlyphsReady = "1";
    return glyphs;
  }

  function animateKineticText(tl, el, tSec, opts) {
    const glyphs = splitTextToGlyphs(el);
    if (!glyphs.length) return;
    const mode = (opts && opts.mode) || "rise";
    const stagger = (opts && opts.stagger) ?? 0.026;
    const dur = (opts && opts.duration) ?? 0.34;
    const fromState =
      mode === "slam"
        ? { y: -40, scale: 1.24, autoAlpha: 0 }
        : mode === "pop"
        ? { y: 18, scale: 0.72, autoAlpha: 0 }
        : { y: 36, scale: 0.9, autoAlpha: 0 };
    tl.set(glyphs, fromState, Math.max(0, tSec - 0.01));
    tl.fromTo(
      glyphs,
      fromState,
      {
        y: 0,
        scale: 1,
        autoAlpha: 1,
        duration: dur,
        stagger,
        ease: mode === "slam" ? "power4.out" : "back.out(1.65)",
        immediateRender: false,
      },
      tSec
    );
  }

  function staggerPop(tl, targets, tSec, opts) {
    const list = Array.isArray(targets) ? targets : [...targets];
    if (!list.length) return;
    const dy = (opts && opts.y) ?? 26;
    const stagger = (opts && opts.stagger) ?? 0.06;
    const dur = (opts && opts.duration) ?? 0.38;
    const ease = (opts && opts.ease) || "back.out(1.45)";
    tl.fromTo(
      list,
      { y: dy, scale: 0.92, autoAlpha: 0 },
      { y: 0, scale: 1, autoAlpha: 1, duration: dur, stagger, ease, immediateRender: false },
      tSec
    );
  }

  function shatterIntoCards(tl, sourceEl, shardEls, destOffsets, tSec, opts) {
    const dur = (opts && opts.duration) || 0.62;
    tl.to(sourceEl, { scaleX: 1.07, scaleY: 0.91, duration: 0.12, ease: "power2.in" }, tSec);
    tl.to(sourceEl, { scale: 0.42, rotationY: 36, autoAlpha: 0, duration: 0.24, ease: "power3.in" }, tSec + 0.12);
    shardEls.forEach((shard, idx) => {
      const d = destOffsets[idx] || { x: (idx - 1) * 420, y: 0, rot: 0 };
      const delay = idx * 0.055;
      tl.fromTo(
        shard,
        { x: 0, y: 0, scale: 0.48, rotationY: -24, rotationZ: (idx - 1) * -6, autoAlpha: 0 },
        {
          x: d.x || 0,
          y: d.y || 0,
          scale: 1,
          rotationY: 0,
          rotationZ: d.rot || 0,
          autoAlpha: 1,
          duration: dur,
          ease: "back.out(1.38)",
          immediateRender: false,
        },
        tSec + 0.16 + delay
      );
    });
  }

  function buildRealProductProofHtml(opts) {
    const imgSrc = (opts && opts.imgSrc) || "./screens/01_workspace_main.png";
    const badge = (opts && opts.badge) || "真实产品工作台";
    const reticleStyle = opts && opts.reticle
      ? `left:${opts.reticle.x}px;top:${opts.reticle.y}px;width:${opts.reticle.w || 220}px;height:${opts.reticle.h || 64}px;`
      : "display:none;";
    return `
      <div class="pv-proof-stage">
        <div class="pv-proof-frame">
          <div class="pv-proof-badge"><span class="pv-proof-dot"></span><span>${badge}</span></div>
          <div class="pv-proof-viewport">
            <img src="${imgSrc}" alt="${badge}" />
            <div class="pv-proof-reticle" style="${reticleStyle}"></div>
          </div>
        </div>
      </div>
    `;
  }

  function buildCollageWallHtml(tiles) {
    const items = (tiles || [])
      .map(
        (t) => `
          <div class="pv-collage-tile ${t.accent ? "accent-tile" : ""}">
            <div class="pv-collage-tile-tag">${t.tag || ""}</div>
            <div class="pv-collage-tile-stat" style="${t.color && !t.accent ? `color:${t.color}` : ""}">${t.stat || ""}</div>
            <div class="pv-collage-tile-title">${t.title || ""}</div>
          </div>
        `
      )
      .join("");
    return `<div class="pv-collage-world"><div class="pv-collage-grid">${items}</div></div>`;
  }

  function createLivingBrandOrb(container, opts) {
    return createBrandBadgeMascot(container, Object.assign({ shape: "orb" }, opts));
  }

  function createMultiplayerCursor(container, opts) {
    const color = (opts && opts.color) || "#3F76FF";
    const name = (opts && opts.name) || "我";
    const avatar = (opts && opts.avatar) || "";
    const el = document.createElement("div");
    el.className = "pv-cursor";
    const avatarHtml = avatar ? `<span class="pv-cursor-avatar"><img src="${avatar}" alt="" /></span>` : "";

    el.innerHTML =
      `<div class="pv-cursor-ripple" style="border-color:${color}"></div>` +
      `<div class="pv-cursor-arrow">${LUCIDE_SVGS.cursor.replace("#14161A", color)}</div>` +
      `<div class="pv-cursor-pill" style="background:${color};${avatar ? "padding:5px 14px 5px 8px;" : ""}">${avatarHtml}<span>${name}</span></div>`;
    container.appendChild(el);

    const arrow = el.querySelector(".pv-cursor-arrow");
    const ripple = el.querySelector(".pv-cursor-ripple");

    return {
      el,
      place(tl, x, y, tSec) {
        tl.set(el, { x, y, autoAlpha: 1 }, tSec);
      },
      moveTo(tl, x, y, tSec, dur) {
        tl.to(el, { x, y, autoAlpha: 1, duration: dur || 0.48, ease: "power3.inOut" }, tSec);
      },
      click(tl, tSec) {
        tl.to(arrow, { scale: 0.82, duration: 0.07, ease: "power2.in" }, tSec);
        tl.to(arrow, { scale: 1.0, duration: 0.16, ease: "back.out(2.2)" }, tSec + 0.07);
        tl.fromTo(
          ripple,
          { scale: 0.25, opacity: 0.9 },
          { scale: 1.95, opacity: 0, duration: 0.4, ease: "power2.out", immediateRender: false },
          tSec + 0.03
        );
      },
      hide(tl, tSec) {
        tl.to(el, { autoAlpha: 0, duration: 0.18 }, tSec);
      },
    };
  }

  function createOdometer(el, opts) {
    const prefix = (opts && opts.prefix) || "";
    const suffix = (opts && opts.suffix) || "";
    const useCommas = (opts && opts.commas) !== false;
    const customFormat = opts && opts.format;

    el.classList.add("pv-odometer");
    const initial = (opts && opts.initial) ?? 0;

    function smoothCarry(f, threshold) {
      if (f <= threshold) return 0;
      const t = (f - threshold) / (1 - threshold);
      return t * t * (3 - 2 * t);
    }

    function renderValue(val, isSettled) {
      if (customFormat) {
        el.innerHTML = prefix + customFormat(val) + suffix;
        return;
      }

      const neg = val < 0;
      const absV = Math.max(0, Math.abs(val));
      const intFloor = isSettled ? Math.round(absV) : Math.floor(absV);
      const numDigits = Math.max(1, String(intFloor).length);
      const html = [];

      if (prefix) html.push(`<span class="pv-odo-sep">${prefix}</span>`);
      if (neg) html.push(`<span class="pv-odo-sep">-</span>`);

      for (let posFromLeft = 0; posFromLeft < numDigits; posFromLeft++) {
        const place = numDigits - 1 - posFromLeft;
        const pow = Math.pow(10, place);
        const q = absV / pow;
        const dCurr = isSettled ? Math.floor(Math.round(absV) / pow) % 10 : Math.floor(q) % 10;
        const dNext = (dCurr + 1) % 10;

        let offset = 0;
        if (!isSettled) {
          const rawFrac = q - Math.floor(q);
          offset = place === 0 ? rawFrac : smoothCarry(rawFrac, 0.78);
        }

        const shiftEm = (-offset * 1.08).toFixed(4);
        html.push(
          `<span class="pv-odo-slot"><span class="pv-odo-strip" style="transform:translateY(${shiftEm}em)">` +
            `<span class="pv-odo-cell">${dCurr}</span>` +
            `<span class="pv-odo-cell">${dNext}</span>` +
          `</span></span>`
        );

        if (useCommas && place > 0 && place % 3 === 0) {
          html.push(`<span class="pv-odo-sep">,</span>`);
        }
      }

      if (suffix) {
        const isUnit = suffix.trim().length > 1;
        if (isUnit) {
          html.push(
            `<span style="margin-left:0.18em;font-size:0.46em;font-weight:800;opacity:0.86;letter-spacing:0;line-height:1;">${suffix.trim()}</span>`
          );
        } else {
          html.push(`<span class="pv-odo-sep">${suffix}</span>`);
        }
      }
      el.innerHTML = html.join("");
    }

    renderValue(initial, true);

    return {
      animate(tl, fromVal, toVal, tSec, dur) {
        const state = { v: fromVal };
        tl.set(state, { v: fromVal }, Math.max(0, tSec - 0.01));
        tl.to(
          state,
          {
            v: toVal,
            duration: dur || 1.1,
            ease: "power3.inOut",
            onUpdate() {
              const p = this.progress();
              const settled = p <= 0.001 || p >= 0.999;
              renderValue(settled ? (p >= 0.999 ? toVal : fromVal) : state.v, settled);
            },
            onComplete() {
              renderValue(toVal, true);
            },
          },
          tSec
        );
      },
      set(val) {
        renderValue(val, true);
      },
    };
  }

  function buildTiltedWindowHtml(productTruth, opts) {
    const brandName = (productTruth && productTruth.brand && productTruth.brand.name) || "Product";
    const logoMark = (productTruth && productTruth.brand && productTruth.brand.logoMarkText) || "(··";
    const sidebarIcons = (productTruth && productTruth.chrome && productTruth.chrome.sidebarIcons) || [
      "chat", "team", "apps", "docs", "explore",
    ];
    const activeTab = (opts && opts.activeTab) || "chat";
    const crumbParent = (opts && opts.crumbParent) || brandName;
    const crumbCurrent = (opts && opts.crumbCurrent) || "工作台";
    const actions = (opts && opts.topActions) || (productTruth && productTruth.chrome && productTruth.chrome.topActions) || [
      "数据", "发布", "框选", "问助理",
    ];
    const bodyHtml = (opts && opts.bodyHtml) || "";

    const sideHtml = sidebarIcons
      .map((key) => `<div class="pv-win-nav-icon ${key === activeTab ? "active" : ""}">${LUCIDE_SVGS[key] || LUCIDE_SVGS.apps}</div>`)
      .join("");

    const actionsHtml = actions
      .map((label, idx) => `<div class="pv-win-action-btn ${idx === actions.length - 1 ? "primary-pill" : ""}">${label}</div>`)
      .join("");

    return `
      <div class="pv-window-stage">
        <div class="pv-window-3d">
          <div class="pv-win-sidebar">
            <div class="pv-win-logo-dot">${logoMark}</div>
            ${sideHtml}
          </div>
          <div class="pv-win-main">
            <div class="pv-win-topbar">
              <div class="pv-win-crumb">
                <span class="muted">${crumbParent}</span><span class="muted">›</span><span>${crumbCurrent}</span>
              </div>
              <div class="pv-win-actions">${actionsHtml}</div>
            </div>
            <div class="pv-win-body">${bodyHtml}</div>
          </div>
        </div>
      </div>
    `;
  }

  function mountPromptPill(container, opts) {
    const prefix = opts.prefix || "帮我做个";
    const subject = opts.subject || "智能看板";
    const kind = opts.kind || "应用";
    const wrap = document.createElement("div");
    wrap.className = "pv-prompt-pill";
    wrap.innerHTML = `
      <div class="pv-prompt-text">
        <span class="p-prefix"></span>
        <span class="pv-hl-yellow p-subject" style="display:none"></span>
        <span class="pv-hl-blue p-kind" style="display:none"></span>
        <span class="pv-prompt-caret"></span>
      </div>
      <div class="pv-prompt-send">
        <div class="pv-prompt-ring"></div>
        ${LUCIDE_SVGS.arrowUp}
      </div>
    `;
    container.appendChild(wrap);

    const elPrefix = wrap.querySelector(".p-prefix");
    const elSubject = wrap.querySelector(".p-subject");
    const elKind = wrap.querySelector(".p-kind");
    const elSend = wrap.querySelector(".pv-prompt-send");
    const elRing = wrap.querySelector(".pv-prompt-ring");

    const full = [
      ...prefix.split("").map((c) => ({ slot: "p", c })),
      ...subject.split("").map((c) => ({ slot: "s", c })),
      ...kind.split("").map((c) => ({ slot: "k", c })),
    ];

    return {
      el: wrap,
      play(tl, t0, typeDur) {
        const d = typeDur || 0.9;
        const prog = { n: 0 };
        tl.fromTo(
          wrap,
          { y: 36, scale: 0.92, autoAlpha: 0 },
          { y: 0, scale: 1, autoAlpha: 1, duration: 0.26, ease: "back.out(1.5)", immediateRender: false },
          t0
        );
        tl.to(
          prog,
          {
            n: full.length,
            duration: d,
            ease: "none",
            onUpdate() {
              const count = Math.round(prog.n);
              let p = "", s = "", k = "";
              for (let i = 0; i < count; i++) {
                if (full[i].slot === "p") p += full[i].c;
                else if (full[i].slot === "s") s += full[i].c;
                else k += full[i].c;
              }
              elPrefix.textContent = p;
              elSubject.style.display = s ? "inline-block" : "none";
              elSubject.textContent = s;
              elKind.style.display = k ? "inline-block" : "none";
              elKind.textContent = k;
            },
          },
          t0 + 0.12
        );
        const clickT = t0 + 0.12 + d + 0.06;
        tl.to(elSend, { scale: 0.84, duration: 0.07, ease: "power2.in" }, clickT);
        tl.to(elSend, { scale: 1.08, duration: 0.13, ease: "back.out(2)" }, clickT + 0.07);
        tl.fromTo(
          elRing,
          { scale: 0.75, opacity: 0.9 },
          { scale: 1.9, opacity: 0, duration: 0.34, ease: "power2.out", immediateRender: false },
          clickT + 0.04
        );
        return clickT + 0.15;
      },
    };
  }

  /**
   * Wire v4 Motivated Physical Match-Cut Transitions (ALL immediateRender:false!)
   */
  function attachTransition(masterTl, prevEl, nextEl, sc, fxRefs) {
    const trans = sc.transition || "whip-left";
    const s0 = sc.startSec;
    if (!prevEl || trans === "none") {
      gsap.set(nextEl, { autoAlpha: 1, x: 0, y: 0, scale: 1 });
      return;
    }

    if (trans === "whip-left") {
      const start = Math.max(0, s0 - 0.14);
      masterTl.to(prevEl, { x: -1920, autoAlpha: 0.2, duration: 0.24, ease: "power4.in" }, start);
      masterTl.set(prevEl, { autoAlpha: 0 }, s0 + 0.1);
      masterTl.fromTo(nextEl, { x: 1920, autoAlpha: 1 }, { x: 0, autoAlpha: 1, duration: 0.28, ease: "power4.out", immediateRender: false }, s0 - 0.04);
      pulseDirectionalBlur(masterTl, prevEl, "x", 32, start, 0.22);
      pulseDirectionalBlur(masterTl, nextEl, "x", 30, Math.max(0, s0 - 0.04), 0.24);
      return;
    }

    if (trans === "whip-up") {
      const start = Math.max(0, s0 - 0.14);
      masterTl.to(prevEl, { y: -1080, autoAlpha: 0.2, duration: 0.24, ease: "power4.in" }, start);
      masterTl.set(prevEl, { autoAlpha: 0 }, s0 + 0.1);
      masterTl.fromTo(nextEl, { y: 1080, autoAlpha: 1 }, { y: 0, autoAlpha: 1, duration: 0.28, ease: "power4.out", immediateRender: false }, s0 - 0.04);
      pulseDirectionalBlur(masterTl, prevEl, "y", 26, start, 0.22);
      pulseDirectionalBlur(masterTl, nextEl, "y", 24, Math.max(0, s0 - 0.04), 0.24);
      return;
    }

    if (trans === "barcode-wipe") {
      const bc = fxRefs.barcode;
      masterTl.to(prevEl, { scale: 1.32, duration: 0.2, ease: "power3.in" }, Math.max(0, s0 - 0.2));
      masterTl.fromTo(bc, { autoAlpha: 0, scaleX: 1.8, x: 0 }, { autoAlpha: 1, scaleX: 1, duration: 0.12, ease: "power2.out", immediateRender: false }, Math.max(0, s0 - 0.1));
      masterTl.set(prevEl, { autoAlpha: 0 }, s0);
      masterTl.set(nextEl, { autoAlpha: 1, scale: 1, x: 0, y: 0 }, s0);
      masterTl.to(bc, { x: -1980, autoAlpha: 0, duration: 0.32, ease: "power3.inOut" }, s0 + 0.04);
      masterTl.set(bc, { x: 0, autoAlpha: 0 }, s0 + 0.4);
      return;
    }

    if (trans === "panel-wipe" || trans === "themed-door-open" || trans === "door-slide") {
      const dl = fxRefs.doorLeft;
      const dr = fxRefs.doorRight;
      const style = sc.doorStyle || (sc.tone === "cyber-cockpit" ? "dark-slate" : sc.tone === "mint" ? "mint-shutter" : "frost-glass");
      masterTl.set([dl, dr], { attr: { "data-style": style }, autoAlpha: 1, xPercent: 0 }, Math.max(0, s0 - 0.06));
      masterTl.set(prevEl, { autoAlpha: 0 }, s0);
      masterTl.fromTo(nextEl, { autoAlpha: 1, scale: 0.96 }, { autoAlpha: 1, scale: 1, duration: 0.4, ease: "power3.out", immediateRender: false }, s0);
      masterTl.to(dl, { xPercent: -105, duration: 0.38, ease: "power3.inOut" }, s0);
      masterTl.to(dr, { xPercent: 105, duration: 0.38, ease: "power3.inOut" }, s0);
      masterTl.set([dl, dr], { autoAlpha: 0, xPercent: 0 }, s0 + 0.42);
      return;
    }

    if (trans === "aperture-iris" || trans === "shutter-iris") {
      const sh = fxRefs.shutter;
      masterTl.fromTo(
        sh,
        { autoAlpha: 1, clipPath: "circle(0% at 50% 50%)" },
        { autoAlpha: 1, clipPath: "circle(100% at 50% 50%)", duration: 0.15, ease: "power3.in", immediateRender: false },
        Math.max(0, s0 - 0.15)
      );
      masterTl.set(prevEl, { autoAlpha: 0 }, s0);
      masterTl.fromTo(nextEl, { autoAlpha: 1, scale: 1.07 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "power3.out", immediateRender: false }, s0);
      masterTl.to(sh, { clipPath: "circle(0% at 50% 50%)", duration: 0.25, ease: "power3.out" }, s0 + 0.03);
      masterTl.set(sh, { autoAlpha: 0 }, s0 + 0.3);
      return;
    }

    if (trans === "radial-punch") {
      const rp = fxRefs.radial;
      masterTl.fromTo(rp, { scale: 0.02, autoAlpha: 1 }, { scale: 1.2, autoAlpha: 1, duration: 0.26, ease: "power3.in", immediateRender: false }, Math.max(0, s0 - 0.16));
      masterTl.set(prevEl, { autoAlpha: 0 }, s0);
      masterTl.fromTo(nextEl, { autoAlpha: 1, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.34, ease: "back.out(1.2)", immediateRender: false }, s0);
      masterTl.to(rp, { autoAlpha: 0, duration: 0.22, ease: "power2.out" }, s0 + 0.06);
      return;
    }

    if (trans === "zoom-through" || trans === "morph-element" || trans === "card-fly-in" || trans === "dot-eyes-zoom") {
      masterTl.to(prevEl, { scale: 1.38, autoAlpha: 0, duration: 0.22, ease: "power3.in" }, Math.max(0, s0 - 0.12));
      masterTl.fromTo(nextEl, { scale: 0.86, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.32, ease: "power3.out", immediateRender: false }, Math.max(0, s0 - 0.02));
      return;
    }

    if (trans === "cross-breathe") {
      masterTl.to(prevEl, { autoAlpha: 0, scale: 0.98, duration: 0.38, ease: "power2.inOut" }, Math.max(0, s0 - 0.12));
      masterTl.fromTo(nextEl, { autoAlpha: 0, scale: 1.02 }, { autoAlpha: 1, scale: 1, duration: 0.44, ease: "power2.out", immediateRender: false }, s0);
      return;
    }

    masterTl.to(prevEl, { x: -240, autoAlpha: 0, duration: 0.26, ease: "power3.in" }, Math.max(0, s0 - 0.1));
    masterTl.fromTo(nextEl, { x: 260, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.34, ease: "power3.out", immediateRender: false }, Math.max(0, s0 - 0.04));
  }

  function bootPVComposition(beatSheet, productTruth, sceneBuilders) {
    applyProductTokens(productTruth);

    const mount = document.getElementById("scenes-mount");
    const fxOverlay = document.getElementById("pv-fx-overlay");
    fxOverlay.innerHTML = `
      <div class="fx-barcode-curtain"></div>
      <div class="fx-door-left" data-style="frost-glass"></div>
      <div class="fx-door-right" data-style="frost-glass"></div>
      <div class="fx-shutter"></div>
      <div class="fx-radial-pulse"></div>
    `;
    const fxRefs = {
      barcode: fxOverlay.querySelector(".fx-barcode-curtain"),
      doorLeft: fxOverlay.querySelector(".fx-door-left"),
      doorRight: fxOverlay.querySelector(".fx-door-right"),
      shutter: fxOverlay.querySelector(".fx-shutter"),
      radial: fxOverlay.querySelector(".fx-radial-pulse"),
    };

    const masterTl = gsap.timeline({ paused: true });
    const built = [];

    for (const sc of beatSheet.scenes) {
      const builder = sceneBuilders[sc.id] || sceneBuilders[sc.archetype];
      const el = document.createElement("section");
      el.className = "pv-scene";
      el.dataset.sceneId = sc.id;
      mount.appendChild(el);

      let hooks = {};
      if (typeof builder === "function") {
        hooks = builder(el, sc, { beatSheet, productTruth, P: window.PVPrimitives }) || {};
      }
      built.push({ sc, el, hooks });
    }

    built.forEach((item, idx) => {
      const prevEl = idx > 0 ? built[idx - 1].el : null;
      const scObj = idx === 0 && !item.sc.transition ? Object.assign({}, item.sc, { transition: "none" }) : item.sc;
      attachTransition(masterTl, prevEl, item.el, scObj, fxRefs);
      if (typeof item.hooks.mount === "function") {
        item.hooks.mount(masterTl, item.sc.startSec, item.sc.endSec - item.sc.startSec);
      }
    });

    masterTl.to({}, { duration: 0.001 }, Math.max(0, beatSheet.meta.durationSec - 0.001));

    function onUpdate() {
      const tSec = masterTl.time();
      for (const item of built) {
        if (typeof item.hooks.syncAt === "function") {
          item.hooks.syncAt(tSec, item.sc.startSec, item.sc.endSec);
        }
      }
    }

    masterTl.eventCallback("onUpdate", onUpdate);
    masterTl.time(0);
    onUpdate();

    window.__timelines = window.__timelines || {};
    window.__timelines["root"] = masterTl;
    window.__pvMeta = beatSheet.meta;
  }

  window.PVPrimitives = {
    LUCIDE_SVGS,
    applyProductTokens,
    pulseDirectionalBlur,
    createCameraRig,
    phaseSwap,
    createWorkspaceMacroStage,
    buildFullBleedMacroKeyboardHtml,
    animateMacroKeyPress,
    createBrandBadgeMascot,
    setupFiveStepTwist,
    buildVisualCallbackWallHtml,
    animateKineticText,
    staggerPop,
    shatterIntoCards,
    buildRealProductProofHtml,
    buildCollageWallHtml,
    createLivingBrandOrb,
    createMultiplayerCursor,
    createOdometer,
    buildTiltedWindowHtml,
    mountPromptPill,
    bootPVComposition,
  };
})();
