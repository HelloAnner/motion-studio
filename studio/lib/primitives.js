/* ==========================================================================
   Motion Studio — Shared Runtime & Reusable Motion Primitives
   Episodes register bespoke scene builders via window.EPISODE_SCENES = { ... }
   ========================================================================== */

(function () {
  "use strict";

  const ARROW_CURSOR_SVG = `<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 4.5L8 27.5L13.8 22.1L17.9 30.8L21.5 29.1L17.4 20.5L25.4 20.5L8 4.5Z" fill="#23211D" stroke="#FFFFFF" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

  /**
   * Reusable 2.5D camera push + radial shallow depth-of-field + highlighter sweep + cursor.
   * Works on any .dof-stage inside a bespoke episode scene.
   */
  function animateDofFocus(tl, rootEl, hlSelector, opts) {
    const camera = rootEl.querySelector(".dof-camera");
    const sheet = rootEl.querySelector(".dof-sheet");
    const sharp = rootEl.querySelector(".dof-layer-sharp");
    const blur = rootEl.querySelector(".dof-layer-blur");
    const cursor = rootEl.querySelector(".studio-cursor");
    const hlEl = sharp && sharp.querySelector(hlSelector);
    const blurHlEl = blur && blur.querySelector(hlSelector);
    if (!camera || !sheet || !sharp || !hlEl) return;

    const sheetRect = sheet.getBoundingClientRect();
    const hlRect = hlEl.getBoundingClientRect();
    const relCx = hlRect.left - sheetRect.left + hlRect.width / 2;
    const relCy = hlRect.top - sheetRect.top + hlRect.height / 2;
    const fxPct = ((relCx / sheetRect.width) * 100).toFixed(1) + "%";
    const fyPct = ((relCy / sheetRect.height) * 100).toFixed(1) + "%";

    const zoom = Math.min(opts.zoom || 1.26, 1.32);
    const offsetX = Math.max(-150, Math.min(150, (sheetRect.width / 2 - relCx) * zoom * 0.35));
    const offsetY = (sheetRect.height / 2 - relCy) * zoom * 0.72 - 20;
    const t0 = opts.timeSec;

    tl.to(
      camera,
      {
        scale: zoom,
        x: offsetX,
        y: offsetY,
        rotateX: opts.rotateX ?? 2.0,
        rotateY: opts.rotateY ?? -1.2,
        duration: 0.65,
        ease: "power3.inOut",
      },
      t0
    );
    tl.to(sharp, { "--fx": fxPct, "--fy": fyPct, duration: 0.55, ease: "power2.inOut" }, t0);

    const rects = hlEl.getClientRects();
    const firstR = rects[0] || hlRect;
    const lastR = rects[rects.length - 1] || hlRect;
    const startX = firstR.left - sheetRect.left - 4;
    const startY = firstR.top - sheetRect.top + firstR.height * 0.65;
    const endX = lastR.right - sheetRect.left + 4;
    const endY = lastR.top - sheetRect.top + lastR.height * 0.68;

    if (cursor) {
      tl.set(cursor, { x: startX, y: startY }, t0 + 0.14);
      tl.to(cursor, { opacity: 1, duration: 0.14 }, t0 + 0.14);
      tl.to(cursor, { x: endX, y: endY, duration: 0.52, ease: "power2.out" }, t0 + 0.2);
    }
    tl.to(
      [hlEl, blurHlEl].filter(Boolean),
      { "--hl-p": "100%", duration: 0.52, ease: "power2.out" },
      t0 + 0.2
    );
  }

  /**
   * Build a dual-layer shallow-DOF sheet container HTML string from inner markup.
   */
  function buildDofMarkup(innerHtml, sheetClass) {
    return (
      '<div class="dof-stage">' +
      '<div class="dof-camera">' +
      '<div class="dof-sheet ' + (sheetClass || "") + '">' +
      '<div class="dof-layer-blur">' + innerHtml + "</div>" +
      '<div class="dof-layer-sharp">' + innerHtml + "</div>" +
      '<div class="studio-cursor">' + ARROW_CURSOR_SVG + "</div>" +
      "</div>" +
      "</div>" +
      "</div>"
    );
  }

  /**
   * Build a cinematic real-webpage screenshot stage (2.5D camera + radial DOF blur +
   * multiply-blended yellow highlighter bars + floating Chinese callout + macOS cursor).
   */
  function buildRealWebStage(opts) {
    const imgSrc = opts.src;
    const domain = opts.domain || "";
    const theme = opts.dark ? "dark" : "light";
    // Exact 16:10 (1.60:1) inner image viewport matching 1440x900 captures 1:1 with zero vertical stretch!
    const width = opts.width || 1360;
    const chromeH = domain ? 42 : 0;
    const imgH = Math.round(width / 1.6);
    const height = imgH + chromeH;

    const chromeHtml = domain
      ? '<div class="web-chrome ' + theme + '">' +
        '<div class="web-dots"><span></span><span></span><span></span></div>' +
        '<div class="web-url">' + domain + "</div>" +
        '<div class="web-live-dot">LIVE CAPTURE</div>' +
        "</div>"
      : "";

    const hlHtml = (opts.highlights || [])
      .map(
        (h) =>
          '<div class="web-hl ' + (h.dark ? "on-dark" : "on-light") + '" data-whl="' + h.id + '" ' +
          'style="left:' + h.x + "%;top:" + h.y + "%;width:" + h.w + "%;height:" + h.h + '%;">' +
          "</div>"
      )
      .join("");

    const calloutHtml = (opts.callouts || [])
      .map(
        (c) =>
          '<div class="web-callout" data-wcall="' + c.id + '" style="left:' + c.x + "%;top:" + c.y + '%;">' +
          '<span class="wc-dot"></span><span>' + c.text + "</span></div>"
      )
      .join("");

    const cropTopPct = opts.cropTopPct || 0;
    const imgStyle = cropTopPct
      ? 'style="height:' + (100 + cropTopPct).toFixed(2) + "%;transform:translateY(-" + (cropTopPct * (100 / (100 + cropTopPct))).toFixed(2) + '%);"'
      : "";

    const bodyBlur =
      '<div class="web-viewport" style="height:' + imgH + 'px;">' +
      '<img class="web-img" src="' + imgSrc + '" ' + imgStyle + " />" +
      "</div>";

    const bodySharp =
      '<div class="web-viewport" style="height:' + imgH + 'px;">' +
      '<img class="web-img" src="' + imgSrc + '" ' + imgStyle + " />" +
      '<div class="web-hl-layer">' + hlHtml + "</div>" +
      "</div>";

    return (
      '<div class="dof-stage">' +
      '<div class="dof-camera">' +
      '<div class="dof-sheet web-sheet ' + theme + '" style="width:' + width + "px;height:" + height + 'px;">' +
      chromeHtml +
      '<div class="web-stack" style="height:' + imgH + 'px;">' +
      '<div class="dof-layer-blur web-blur-layer">' + bodyBlur + "</div>" +
      '<div class="dof-layer-sharp web-sharp-layer">' + bodySharp + "</div>" +
      '<div class="web-callout-layer">' + calloutHtml + "</div>" +
      '<div class="studio-cursor">' + ARROW_CURSOR_SVG + "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>"
    );
  }

  /**
   * Animate 2.5D camera push + radial DOF spotlight + yellow highlighter sweep + cursor
   * onto a specific percentage region { x, y, w, h } on a real webpage screenshot.
   */
  function animateWebFocus(tl, rootEl, hlId, opts) {
    const camera = rootEl.querySelector(".dof-camera");
    const stack = rootEl.querySelector(".web-stack");
    const sharp = rootEl.querySelector(".web-sharp-layer");
    const cursor = rootEl.querySelector(".studio-cursor");
    const hlEl = sharp && sharp.querySelector('[data-whl="' + hlId + '"]');
    if (!camera || !stack || !sharp || !hlEl) return;

    const stRect = stack.getBoundingClientRect();
    const cxPct = opts.cx ?? (parseFloat(hlEl.style.left) + parseFloat(hlEl.style.width) / 2);
    const cyPct = opts.cy ?? (parseFloat(hlEl.style.top) + parseFloat(hlEl.style.height) / 2);
    const rx = opts.blurRx || 520;
    const ry = opts.blurRy || 210;

    const zoom = opts.zoom || 1.48;
    const relCx = (cxPct / 100) * stRect.width;
    const relCy = (cyPct / 100) * stRect.height;
    const offsetX = Math.max(-420, Math.min(420, (stRect.width / 2 - relCx) * zoom * 0.72));
    const offsetY = Math.max(-320, Math.min(320, (stRect.height / 2 - relCy) * zoom * 0.78 - 22));
    const t0 = opts.timeSec;

    tl.set(
      sharp,
      {
        maskImage: "radial-gradient(ellipse " + rx + "px " + ry + "px at var(--fx, 50%) var(--fy, 50%), #000 48%, rgba(0,0,0,0.82) 72%, transparent 100%)",
        webkitMaskImage: "radial-gradient(ellipse " + rx + "px " + ry + "px at var(--fx, 50%) var(--fy, 50%), #000 48%, rgba(0,0,0,0.82) 72%, transparent 100%)",
      },
      t0
    );

    tl.to(
      camera,
      {
        scale: zoom,
        x: offsetX,
        y: offsetY,
        rotateX: opts.rotateX ?? 2.2,
        rotateY: opts.rotateY ?? -1.5,
        duration: 0.72,
        ease: "power3.inOut",
      },
      t0
    );
    tl.to(sharp, { "--fx": cxPct.toFixed(1) + "%", "--fy": cyPct.toFixed(1) + "%", duration: 0.6, ease: "power2.inOut" }, t0);

    const startX = (parseFloat(hlEl.style.left) / 100) * stRect.width - 4;
    const endX = ((parseFloat(hlEl.style.left) + parseFloat(hlEl.style.width)) / 100) * stRect.width + 4;
    const curY = ((parseFloat(hlEl.style.top) + parseFloat(hlEl.style.height) * 0.7) / 100) * stRect.height;

    if (cursor && opts.cursor !== false) {
      tl.set(cursor, { x: startX, y: curY }, t0 + 0.14);
      tl.to(cursor, { opacity: 1, duration: 0.14 }, t0 + 0.14);
      tl.to(cursor, { x: endX, duration: 0.55, ease: "power2.out" }, t0 + 0.22);
    }
    // Fade previous highlights gently unless keepPrev is true
    if (!opts.keepPrev) {
      const otherHls = Array.from(sharp.querySelectorAll(".web-hl")).filter((n) => n !== hlEl);
      if (otherHls.length) {
        tl.to(otherHls, { opacity: 0.18, duration: 0.3 }, t0);
      }
    }
    tl.to(hlEl, { scaleX: 1, opacity: 1, duration: 0.55, ease: "power2.out" }, t0 + 0.22);

    if (opts.calloutId) {
      const cEl = rootEl.querySelector('[data-wcall="' + opts.calloutId + '"]');
      if (cEl) {
        tl.to(cEl, { opacity: 1, y: 0, duration: 0.42, ease: "back.out(1.4)" }, t0 + 0.35);
      }
    }
  }

  const _arollCalloutCues = [];
  const _arollSpeedCues = [];

  /**
   * Workflow B (demo-led-hybrid): Screen-Studio-style 2.5D zoom/pan spotlight on #aroll-camera.
   * boxPct: { x, y, w, h } in 0..100 coordinates on the 1920x1080 recording.
   */
  function animateScreencastZoom(tl, opts) {
    const cam = document.getElementById("aroll-camera");
    const box = document.getElementById("aroll-focus-box");
    const callout = document.getElementById("aroll-callout");
    if (!cam) return;

    const t0 = opts.timeSec;
    const dur = opts.duration || 0.65;
    const zoom = opts.zoom || 1.55;
    const b = opts.boxPct || { x: 25, y: 25, w: 50, h: 45 };
    const cx = (b.x + b.w / 2) / 100;
    const cy = (b.y + b.h / 2) / 100;
    const maxShiftX = (1920 * (zoom - 1)) / 2;
    const maxShiftY = (1080 * (zoom - 1)) / 2;
    const tx = Math.max(-maxShiftX, Math.min(maxShiftX, (0.5 - cx) * 1920 * zoom * 0.72));
    const ty = Math.max(-maxShiftY, Math.min(maxShiftY, (0.5 - cy) * 1080 * zoom * 0.72));

    tl.to(cam, { scale: zoom, x: tx, y: ty, duration: dur, ease: "power3.inOut" }, t0);
    if (box && opts.spotlight !== false) {
      tl.set(box, { left: b.x + "%", top: b.y + "%", width: b.w + "%", height: b.h + "%" }, t0);
      tl.to(box, { opacity: 1, duration: 0.35, ease: "power2.out" }, t0 + 0.16);
    }
    if (callout && opts.callout) {
      _arollCalloutCues.push({ timeSec: t0, text: opts.callout });
      _arollCalloutCues.sort((a, b) => a.timeSec - b.timeSec);
      tl.to(callout, { opacity: 1, y: 0, duration: 0.36, ease: "back.out(1.4)" }, t0 + 0.22);
    }
  }

  /**
   * Reset #aroll-camera back to clean full-frame (or PiP left-half) view.
   */
  function resetScreencastCamera(tl, timeSec, opts) {
    const cam = document.getElementById("aroll-camera");
    const box = document.getElementById("aroll-focus-box");
    const callout = document.getElementById("aroll-callout");
    const speedPill = document.getElementById("aroll-speed-pill");
    const o = opts || {};
    if (cam) {
      tl.to(
        cam,
        { scale: o.scale ?? 1.0, x: o.x ?? 0, y: o.y ?? 0, duration: o.duration ?? 0.48, ease: "power3.inOut" },
        timeSec
      );
    }
    if (box) tl.to(box, { opacity: 0, duration: 0.25 }, timeSec);
    if (callout) tl.to(callout, { opacity: 0, y: 14, duration: 0.22 }, timeSec);
    if (speedPill && !o.keepSpeed) tl.to(speedPill, { opacity: 0, duration: 0.2 }, timeSec);
  }

  /**
   * Show fast-forward badge during Workflow B speed-ramp segments.
   */
  function showSpeedBadge(tl, timeSec, label) {
    const pill = document.getElementById("aroll-speed-pill");
    if (!pill) return;
    _arollSpeedCues.push({ timeSec, text: label || "3× FAST FORWARD" });
    _arollSpeedCues.sort((a, b) => a.timeSec - b.timeSec);
    tl.to(pill, { opacity: 1, duration: 0.2 }, timeSec);
  }

  /**
   * Workflow C (talking-head-pro): Fake 2-camera punch-in / punch-out locked onto the speaker's eye line.
   * Prevents jump-cut jitter and never chops off headroom.
   */
  function animatePunchIn(tl, opts) {
    const cam = document.getElementById("aroll-camera");
    if (!cam) return;
    const eye = opts.eyeCenter || { x: 50, y: 34 };
    const scale = opts.scale ?? 1.16;
    const dur = opts.duration ?? 0.04; // near-instant fake-2-cam snap on jump-cut seam
    const t0 = opts.timeSec;
    tl.set(cam, { transformOrigin: eye.x + "% " + eye.y + "%" }, t0);
    tl.to(cam, { scale, x: opts.x ?? 0, y: opts.y ?? 0, duration: dur, ease: "power2.out" }, t0);
  }

  /**
   * Workflow C (talking-head-pro): Slow documentary push-in locked on eye line during key insight.
   */
  function animateSmoothPush(tl, opts) {
    const cam = document.getElementById("aroll-camera");
    if (!cam) return;
    const eye = opts.eyeCenter || { x: 50, y: 34 };
    const fromScale = opts.fromScale ?? 1.0;
    const toScale = opts.toScale ?? 1.11;
    const dur = opts.duration ?? 3.8;
    const t0 = opts.timeSec;
    tl.set(cam, { transformOrigin: eye.x + "% " + eye.y + "%" }, t0);
    tl.fromTo(cam, { scale: fromScale, x: 0, y: 0 }, { scale: toScale, x: 0, y: 0, duration: dur, ease: "none" }, t0);
  }

  /**
   * Workflow C (talking-head-pro): Build a floating on-camera research proof / point card.
   */
  function buildTalkingOverlayCard(opts) {
    const idAttr = opts.id ? ' id="' + opts.id + '"' : "";
    const theme = opts.light ? " light" : "";
    const style = opts.style || "right:72px;top:140px;width:540px;";
    const imgHtml = opts.imgSrc ? '<img class="th-oc-img" src="' + opts.imgSrc + '" />' : "";
    const tagHtml = opts.tag ? '<div class="th-oc-tag">' + opts.tag + "</div>" : "";
    const subHtml = opts.sub ? '<div class="th-oc-sub">' + opts.sub + "</div>" : "";
    return (
      '<div class="th-overlay-card' + theme + '"' + idAttr + ' style="' + style + '">' +
      imgHtml +
      '<div class="th-oc-body">' +
      tagHtml +
      '<div class="th-oc-title">' + (opts.title || "") + "</div>" +
      subHtml +
      "</div></div>"
    );
  }

  function renderSubtitleWithHighlights(subEl, text, highlights) {
    subEl.textContent = "";
    if (!text) return;
    const terms = (highlights || []).filter(Boolean).sort((a, b) => b.length - a.length);
    if (!terms.length) {
      subEl.textContent = text;
      return;
    }
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp("(" + escaped.join("|") + ")", "g");
    const parts = text.split(re);
    for (const part of parts) {
      if (!part) continue;
      if (terms.includes(part)) {
        const sp = document.createElement("span");
        sp.className = "sub-hl";
        sp.textContent = part;
        subEl.appendChild(sp);
      } else {
        subEl.appendChild(document.createTextNode(part));
      }
    }
  }

  /**
   * Initialize the HyperFrames deterministic runtime for any episode.
   */
  function bootStudio(timelineData, waveformData, episodeBuilders) {
    const scenesLayer = document.getElementById("scenes-layer");
    const chapterEl = document.getElementById("hud-chapter-text");
    const subEl = document.getElementById("hud-subtitle-text");
    const progressFill = document.getElementById("hud-progress-fill");

    const masterTl = gsap.timeline({ paused: true });
    const ctx = {
      timeline: timelineData,
      waveform: waveformData,
      primitives: {
        ARROW_CURSOR_SVG,
        animateDofFocus,
        buildDofMarkup,
        buildRealWebStage,
        animateWebFocus,
        animateScreencastZoom,
        resetScreencastCamera,
        showSpeedBadge,
        animatePunchIn,
        animateSmoothPush,
        buildTalkingOverlayCard,
      },
    };

    const built = timelineData.scenes.map((sc) => {
      const builder = episodeBuilders[sc.id] || episodeBuilders[sc.template];
      if (!builder) throw new Error("Missing bespoke scene builder for: " + sc.id);
      const instance = builder(sc, ctx);
      scenesLayer.appendChild(instance.el);
      return { scene: sc, instance };
    });

    masterTl.to(progressFill, { width: "100%", duration: timelineData.durationSec, ease: "none" }, 0);

    // Match-Cut & Continuity Scene Transitions (replaces flat crossfades)
    built.forEach(({ scene, instance }, idx) => {
      const s0 = scene.startSec;
      const trans = scene.transition || (idx === 0 ? "none" : "match-slide-left");
      const prev = idx > 0 ? built[idx - 1] : null;

      if (idx === 0) {
        gsap.set(instance.el, { autoAlpha: 1, x: 0, y: 0, scale: 1 });
      } else if (trans === "match-slide-left") {
        if (prev) masterTl.to(prev.instance.el, { x: -120, autoAlpha: 0, duration: 0.34, ease: "power3.in" }, Math.max(0, s0 - 0.12));
        masterTl.fromTo(
          instance.el,
          { x: 140, autoAlpha: 0 },
          { x: 0, autoAlpha: 1, duration: 0.42, ease: "power3.out" },
          Math.max(0, s0 - 0.04)
        );
      } else if (trans === "match-slide-up") {
        if (prev) masterTl.to(prev.instance.el, { y: -90, autoAlpha: 0, duration: 0.34, ease: "power3.in" }, Math.max(0, s0 - 0.12));
        masterTl.fromTo(
          instance.el,
          { y: 110, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.44, ease: "power3.out" },
          Math.max(0, s0 - 0.04)
        );
      } else if (trans === "match-scale-in") {
        if (prev) masterTl.to(prev.instance.el, { scale: 1.07, autoAlpha: 0, duration: 0.32, ease: "power2.in" }, Math.max(0, s0 - 0.1));
        masterTl.fromTo(
          instance.el,
          { scale: 0.93, autoAlpha: 0 },
          { scale: 1, autoAlpha: 1, duration: 0.42, ease: "power3.out" },
          Math.max(0, s0 - 0.02)
        );
      } else if (trans === "curtain-wipe") {
        if (prev) masterTl.to(prev.instance.el, { autoAlpha: 0, duration: 0.16 }, s0 + 0.36);
        masterTl.fromTo(
          instance.el,
          { autoAlpha: 1, clipPath: "inset(0 100% 0 0)" },
          { autoAlpha: 1, clipPath: "inset(0 0% 0 0)", duration: 0.44, ease: "power3.inOut" },
          Math.max(0, s0 - 0.06)
        );
      } else {
        // cross-breathe (calm breathing-beat / closing)
        if (prev) masterTl.to(prev.instance.el, { autoAlpha: 0, duration: 0.45, ease: "power2.inOut" }, Math.max(0, s0 - 0.1));
        masterTl.to(instance.el, { autoAlpha: 1, duration: 0.55, ease: "power2.out" }, s0);
      }
      instance.mountTimeline(masterTl);
    });

    const stageRoot = document.getElementById("stage-root");
    function updateHud() {
      const tSec = masterTl.time();
      const tMs = tSec * 1000.0;

      let activeChapter = timelineData.scenes[0] ? timelineData.scenes[0].chapter : "";
      let activeTone = timelineData.scenes[0] ? (timelineData.scenes[0].tone || "light") : "light";
      for (const sc of timelineData.scenes) {
        if (tMs >= sc.startMs - 50) {
          activeChapter = sc.chapter || activeChapter;
          activeTone = sc.tone || "light";
        }
      }
      if (chapterEl) chapterEl.textContent = activeChapter;
      if (stageRoot) stageRoot.dataset.tone = activeTone === "dark" ? "dark" : "light";

      let activeSub = "";
      for (const cue of timelineData.subtitles || []) {
        if (tMs >= cue.startMs - 30 && tMs <= cue.endMs + 140) {
          activeSub = cue.text;
          break;
        }
      }
      if (subEl) {
        renderSubtitleWithHighlights(subEl, activeSub, timelineData.subtitleHighlights);
        subEl.style.opacity = activeSub ? "1" : "0";
      }

      const calloutTxt = document.getElementById("aroll-callout-text");
      if (calloutTxt && _arollCalloutCues.length) {
        let txt = "";
        for (const c of _arollCalloutCues) {
          if (tSec >= c.timeSec - 0.05) txt = c.text;
        }
        calloutTxt.textContent = txt;
      }
      const speedPill = document.getElementById("aroll-speed-pill");
      if (speedPill && _arollSpeedCues.length) {
        let lbl = "3× FAST FORWARD";
        for (const c of _arollSpeedCues) {
          if (tSec >= c.timeSec - 0.05) lbl = c.text;
        }
        speedPill.textContent = lbl;
      }

      for (const { instance } of built) {
        if (typeof instance.syncAt === "function") instance.syncAt(tSec);
      }
    }

    masterTl.eventCallback("onUpdate", updateHud);
    masterTl.time(0);
    updateHud();

    window.__timelines = window.__timelines || {};
    window.__timelines["root"] = masterTl;
    window.__updateHud = updateHud;
  }

  window.MotionStudio = {
    ARROW_CURSOR_SVG,
    animateDofFocus,
    buildDofMarkup,
    bootStudio,
  };
})();
