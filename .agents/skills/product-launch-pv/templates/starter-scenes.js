/* ==========================================================================
   Starter Product Launch PV v4 Scenes — 100% Deterministic & Zero-Bleed
   Demonstrates:
   - Story-Arc Opening -> Brand Mascot Morph (phaseSwap zero overlap)
   - Inside-the-UI Camera Travel (2.0x macro -> 1.0x pull-back)
   - Mini-Turn Narrative Hook
   - Full-Bleed 3D Macro Mechanical Keyboard
   - Exact Five-Step Two-Beat Silence Twist + Cursor Keyword Flip (via syncAt!)
   - Two Contrasting Climax Worlds (Dark Precision Cockpit + Bright Ops App)
   - Visual Callback Wall -> Warm Closing Brand Lockup
   ========================================================================== */

(function () {
  "use strict";

  window.PV_SCENES = {
    s01_intro(el, sc, { productTruth, P }) {
      const brand = (productTruth.brand && productTruth.brand.name) || "产品名";
      const tagline = (productTruth.brand && productTruth.brand.tagline) || "AI 原生业务空间";
      const mark = (productTruth.brand && productTruth.brand.logoMarkText) || "P";
      const me = (productTruth.personas && productTruth.personas[0]) || { name: "我", color: "#3F76FF" };

      el.classList.add("bg-ivory");
      el.innerHTML = `
        <div class="s01-phase-type" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;">
          <div class="pv-hero-type" style="position:relative;">
            <span class="s01-typed"></span><span class="pv-prompt-caret" style="height:82px;vertical-align:-12px;margin-left:8px;"></span>
          </div>
        </div>
        <div class="s01-phase-brand" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:56px;opacity:0;">
          <div class="s01-mascot-slot"></div>
          <div>
            <div style="font-size:112px;font-weight:900;letter-spacing:-0.035em;">${brand}</div>
            <div class="pv-sub-type" style="margin-top:12px;">${tagline}</div>
          </div>
        </div>
      `;

      const cursor = P.createMultiplayerCursor(el, me);
      const typed = el.querySelector(".s01-typed");
      const phaseType = el.querySelector(".s01-phase-type");
      const phaseBrand = el.querySelector(".s01-phase-brand");
      const mascot = P.createBrandBadgeMascot(el.querySelector(".s01-mascot-slot"), { size: 220, shape: "rounded-square", letter: mark });
      const text = "今天，和谁一起开工？";

      return {
        syncAt(tSec, s0) {
          const p = Math.max(0, Math.min(1, (tSec - (s0 + 0.3)) / 1.0));
          typed.textContent = text.slice(0, Math.round(p * text.length));
        },
        mount(tl, s0) {
          cursor.place(tl, 640, 560, s0);
          cursor.moveTo(tl, 1210, 560, s0 + 0.3, 1.0);
          cursor.hide(tl, s0 + 1.75);
          P.phaseSwap(tl, phaseType, phaseBrand, s0 + 1.82, { outDur: 0.24, gap: 0.08, inDur: 0.38 });
          mascot.blink(tl, s0 + 2.75);
          mascot.hop(tl, s0 + 3.25);
        },
      };
    },

    s02_workspace(el, sc, { productTruth, P }) {
      el.classList.add("bg-mint");
      const bodyHtml = `
        <div style="display:grid;grid-template-columns:1.1fr 1fr;gap:42px;height:100%;align-items:center;">
          <div style="display:flex;flex-direction:column;gap:26px;">
            <div class="pv-bubble user s02-q" style="align-self:flex-start;opacity:0;">这个月签了多少？</div>
            <div class="s02-ans" style="background:#F8FAFC;border:1px solid rgba(15,23,42,0.07);border-radius:28px;padding:34px 38px;opacity:0;">
              <div style="font-size:22px;font-weight:700;color:#64748B;margin-bottom:14px;">本月签约额</div>
              <div class="s02-odo" style="font-size:86px;color:#065F46;"></div>
              <div style="display:inline-flex;align-items:center;gap:8px;margin-top:18px;padding:8px 18px;border-radius:999px;background:#D1FAE5;color:#047857;font-size:22px;font-weight:800;">↗ 比上月多 26%</div>
            </div>
          </div>
          <div style="height:560px;display:flex;align-items:flex-end;justify-content:center;gap:22px;padding:30px 28px;border-radius:28px;background:linear-gradient(180deg,#F0FDF4 0%,#DCFCE7 100%);">
            ${[34, 48, 40, 56, 72, 86, 100]
              .map(
                (h, idx) =>
                  `<div class="s02-bar" data-h="${h}" style="width:62px;height:0%;border-radius:16px 16px 8px 8px;background:${
                    idx === 6 ? "#065F46" : idx >= 4 ? "#10B981" : "#6EE7B7"
                  };"></div>`
              )
              .join("")}
          </div>
        </div>
      `;
      el.innerHTML = P.buildTiltedWindowHtml(productTruth, { activeTab: "apps", crumbCurrent: "销售看板", bodyHtml });

      const win = el.querySelector(".pv-window-3d");
      const q = el.querySelector(".s02-q");
      const ans = el.querySelector(".s02-ans");
      const bars = el.querySelectorAll(".s02-bar");
      const odo = P.createOdometer(el.querySelector(".s02-odo"), { prefix: "¥", initial: 120000 });

      return {
        mount(tl, s0) {
          tl.set(win, { scale: 1.55, x: 320, y: 120, rotateX: 4, rotateY: -6 }, s0);
          tl.fromTo(q, { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: "back.out(1.4)", immediateRender: false }, s0 + 0.2);
          tl.fromTo(ans, { y: 34, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.42, ease: "power3.out", immediateRender: false }, s0 + 0.65);
          odo.animate(tl, 120000, 286000, s0 + 0.85, 1.35);
          // Pull camera back from 1.55x macro to 1.0x full workspace!
          tl.to(win, { scale: 1.0, x: 0, y: 0, rotateX: 2, rotateY: -2, duration: 1.15, ease: "power3.inOut" }, s0 + 1.65);
          bars.forEach((b, i) => {
            tl.to(b, { height: b.dataset.h + "%", duration: 0.65, ease: "back.out(1.2)" }, s0 + 1.85 + i * 0.08);
          });
        },
      };
    },

    s03_mini_turn(el, sc, { productTruth, P }) {
      el.classList.add("bg-indigo-pop");
      el.innerHTML = `
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:64px;">
          <div class="s03-text" style="font-size:96px;font-weight:900;letter-spacing:-0.03em;color:#FFFFFF;">
            办大事，<span style="color:#F2FF6B;">就你一个？</span>
          </div>
          <div class="s03-mascot"></div>
        </div>
      `;
      const txt = el.querySelector(".s03-text");
      const mascot = P.createBrandBadgeMascot(el.querySelector(".s03-mascot"), { size: 210, shape: "rounded-square", letter: (productTruth.brand && productTruth.brand.logoMarkText) || "P" });
      return {
        mount(tl, s0) {
          P.animateKineticText(tl, txt, s0 + 0.12, { mode: "pop", stagger: 0.028 });
          mascot.squint(tl, s0 + 0.75, 0.75);
          mascot.hop(tl, s0 + 1.65);
        },
      };
    },

    s04_keyboard_launch(el, sc, { P }) {
      el.classList.add("bg-studio-light");
      el.innerHTML = `
        <div class="s04-score-phase" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;">
          <div style="font-size:38px;font-weight:800;color:#64748B;">上岗把握</div>
          <div class="s04-score" style="font-size:210px;color:#14161A;"></div>
          <div class="pv-stamp s04-ready" style="opacity:0;">准备好了</div>
        </div>
        <div class="s04-kbd-phase" style="position:absolute;inset:0;opacity:0;">
          ${P.buildFullBleedMacroKeyboardHtml({ heroLabel: "上岗 ↵" })}
        </div>
      `;
      const p1 = el.querySelector(".s04-score-phase");
      const p2 = el.querySelector(".s04-kbd-phase");
      const ready = el.querySelector(".s04-ready");
      const odo = P.createOdometer(el.querySelector(".s04-score"), { suffix: " 分", initial: 41 });

      return {
        mount(tl, s0) {
          odo.animate(tl, 41, 87, s0 + 0.25, 1.15);
          tl.fromTo(ready, { scale: 1.8, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.25, ease: "power4.out", immediateRender: false }, s0 + 1.45);
          P.phaseSwap(tl, p1, p2, s0 + 2.0, { outDur: 0.22, gap: 0.05, inDur: 0.34 });
          P.animateMacroKeyPress(tl, p2, s0 + 2.9, { hold: 0.16 });
        },
      };
    },

    s05_dark_twist(el, sc, { productTruth, P }) {
      const brand = (productTruth.brand && productTruth.brand.name) || "产品";
      const mark = (productTruth.brand && productTruth.brand.logoMarkText) || "P";
      return P.setupFiveStepTwist(el, {
        baseText: `这就是 ${brand}`,
        oldLead: "除了一起",
        oldTag: "做事",
        newLead: "还能一起",
        newTag: "创造",
        subLine: "一句话打造团队专属智能应用",
        mascot: { size: 136, shape: "rounded-square", letter: mark },
      });
    },

    s06_world_cockpit(el, sc, { P }) {
      el.classList.add("bg-cyber-cockpit");
      el.innerHTML = `
        <div class="s06-prompt" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;"></div>
        <div class="s06-cockpit" style="position:absolute;inset:0;padding:56px 72px;display:flex;flex-direction:column;justify-content:space-between;opacity:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-size:36px;font-weight:900;">F/03 · 设备驾驶舱</div>
            <span style="padding:10px 24px;border-radius:999px;background:#D9F99D;color:#0F172A;font-size:20px;font-weight:900;">● 实时在线</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center;">
            <div style="background:rgba(15,23,42,0.72);border:1px solid rgba(56,189,248,0.24);border-radius:30px;padding:42px;">
              <div style="font-size:24px;color:#94A3B8;font-weight:700;">实时稼动率</div>
              <div class="s06-odo" style="font-size:132px;color:#38BDF8;margin-top:12px;"></div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:center;gap:24px;">
              <div class="pv-stamp s06-stamp" style="opacity:0;">✓ 检测通过</div>
            </div>
          </div>
          <div style="height:10px;border-radius:999px;background:rgba(148,163,184,0.2);overflow:hidden;">
            <div class="s06-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#38BDF8,#34D399);"></div>
          </div>
        </div>
      `;
      const pWrap = el.querySelector(".s06-prompt");
      const cockpit = el.querySelector(".s06-cockpit");
      const stamp = el.querySelector(".s06-stamp");
      const bar = el.querySelector(".s06-bar");
      const pill = P.mountPromptPill(pWrap, { prefix: "帮我搭个", subject: "设备", kind: "驾驶舱" });
      const odo = P.createOdometer(el.querySelector(".s06-odo"), { suffix: "%", initial: 62 });

      return {
        mount(tl, s0) {
          const sent = pill.play(tl, s0 + 0.12, 0.85);
          P.phaseSwap(tl, pWrap, cockpit, sent + 0.08, { outDur: 0.22, gap: 0.04, inDur: 0.34 });
          odo.animate(tl, 62, 97, sent + 0.42, 1.15);
          tl.to(bar, { width: "97%", duration: 1.15, ease: "power3.out" }, sent + 0.42);
          tl.fromTo(stamp, { scale: 2.0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.26, ease: "power4.out", immediateRender: false }, sent + 1.55);
        },
      };
    },

    s07_world_ops(el, sc, { P }) {
      el.classList.add("bg-blush");
      el.innerHTML = `
        <div class="s07-prompt" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;"></div>
        <div class="s07-app" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:0;">
          <div class="pv-tactile-card" style="width:980px;padding:48px 56px;display:flex;flex-direction:column;gap:30px;">
            <div style="font-size:48px;font-weight:900;">报修工单 · 实时派发</div>
            <div class="pv-toggle-row" style="background:#F8FAFC;box-shadow:none;">
              <span class="s07-st" style="font-size:34px;font-weight:800;color:#475569;">待分派</span>
              <div class="pv-toggle-track s07-track"><div class="pv-toggle-knob s07-knob">•</div></div>
            </div>
          </div>
        </div>
      `;
      const pWrap = el.querySelector(".s07-prompt");
      const app = el.querySelector(".s07-app");
      const track = el.querySelector(".s07-track");
      const knob = el.querySelector(".s07-knob");
      const st = el.querySelector(".s07-st");
      const pill = P.mountPromptPill(pWrap, { prefix: "帮我做个", subject: "报修工单", kind: "应用" });

      return {
        syncAt(tSec, s0) {
          const on = tSec >= s0 + 3.15;
          knob.textContent = on ? "✓" : "•";
          st.textContent = on ? "已自动派发给 IT 支持" : "待分派";
          st.style.color = on ? "#059669" : "#475569";
        },
        mount(tl, s0) {
          const sent = pill.play(tl, s0 + 0.12, 0.85);
          P.phaseSwap(tl, pWrap, app, sent + 0.08, { outDur: 0.22, gap: 0.04, inDur: 0.34 });
          tl.to(track, { backgroundColor: "#10B981", duration: 0.24 }, s0 + 3.1);
          tl.to(knob, { x: 52, color: "#059669", duration: 0.28, ease: "back.out(2)" }, s0 + 3.1);
        },
      };
    },

    s08_callback_wall(el, sc, { productTruth, P }) {
      const brand = (productTruth.brand && productTruth.brand.name) || "产品";
      el.classList.add("bg-ivory");
      const tiles = [
        { type: "mini-ui", bg: "linear-gradient(155deg,#EFFBF5,#DCFCE7)", html: `<div style="font-size:20px;font-weight:800;color:#047857;">销售看板</div><div style="font-size:56px;font-weight:900;color:#065F46;">¥286,000</div><div style="font-size:20px;font-weight:700;color:#059669;">↗ 比上月多 26%</div>` },
        { type: "mini-ui", bg: "linear-gradient(155deg,#2737C9,#4338CA)", color: "#FFF", html: `<div style="font-size:20px;font-weight:800;opacity:0.8;">团队协同</div><div style="font-size:44px;font-weight:900;">全队 AI 搭档</div><div style="font-size:20px;color:#F2FF6B;font-weight:800;">实时接力</div>` },
        { type: "mini-ui", bg: "linear-gradient(155deg,#071120,#0F2342)", color: "#FFF", html: `<div style="font-size:20px;color:#38BDF8;font-weight:800;">F/03 设备驾驶舱</div><div style="font-size:60px;font-weight:900;color:#38BDF8;">97%</div><div style="font-size:20px;color:#4ADE80;font-weight:800;">✓ 检测通过</div>` },
        { type: "mini-ui", bg: "linear-gradient(155deg,#EFF6FF,#DBEAFE)", html: `<div style="font-size:20px;font-weight:800;color:#2563EB;">一键上岗</div><div style="font-size:54px;font-weight:900;color:#1D4ED8;">上岗 ↵</div><div style="font-size:20px;color:#3B82F6;font-weight:800;">87 分达标</div>` },
        { type: "hero-center", tag: "团队共同创造", title: brand, sub: "AI 原生业务空间" },
        { type: "mini-ui", bg: "linear-gradient(155deg,#FDF2F8,#F5F3FF)", html: `<div style="font-size:20px;font-weight:800;color:#7C3AED;">报修工单</div><div style="font-size:44px;font-weight:900;color:#14161A;">自动派发</div><div style="font-size:20px;color:#059669;font-weight:800;">✓ IT 已接单</div>` },
      ];
      el.innerHTML = P.buildVisualCallbackWallHtml(tiles);
      const grid = el.querySelector(".pv-callback-grid");
      return {
        mount(tl, s0) {
          tl.set(grid, { scale: 2.2, rotationX: 4, rotationY: -3 }, s0);
          tl.to(grid, { scale: 0.88, rotationX: 14, rotationY: -8, rotationZ: 3, duration: 3.4, ease: "power3.inOut" }, s0 + 0.15);
        },
      };
    },

    s09_closing(el, sc, { productTruth, P }) {
      const brand = (productTruth.brand && productTruth.brand.name) || "产品名";
      const tagline = (productTruth.brand && productTruth.brand.tagline) || "AI 原生业务空间";
      const mark = (productTruth.brand && productTruth.brand.logoMarkText) || "P";
      el.classList.add("bg-ivory");
      el.innerHTML = `
        <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:48px;">
          <div class="s09-slogan" style="font-size:88px;font-weight:900;letter-spacing:-0.03em;">人和 AI，<span class="pv-marker-hl s09-hl">探索业务新世界</span></div>
          <div class="s09-brand" style="display:flex;align-items:center;gap:28px;opacity:0;">
            <div class="s09-mascot"></div>
            <div>
              <div style="font-size:82px;font-weight:900;letter-spacing:-0.03em;">${brand}</div>
              <div class="pv-sub-type" style="font-size:28px;">${tagline}</div>
            </div>
          </div>
        </div>
      `;
      const slogan = el.querySelector(".s09-slogan");
      const hl = el.querySelector(".s09-hl");
      const brandRow = el.querySelector(".s09-brand");
      const mascot = P.createBrandBadgeMascot(el.querySelector(".s09-mascot"), { size: 124, shape: "rounded-square", letter: mark });
      return {
        mount(tl, s0) {
          P.animateKineticText(tl, slogan, s0 + 0.12, { mode: "rise", stagger: 0.025 });
          tl.to(hl, { "--hl-p": "100%", duration: 0.56, ease: "power2.inOut" }, s0 + 0.55);
          tl.fromTo(brandRow, { y: 36, scale: 0.92, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.55, ease: "back.out(1.45)", immediateRender: false }, s0 + 1.35);
          mascot.hop(tl, s0 + 1.75);
          mascot.blink(tl, s0 + 2.55);
        },
      };
    },
  };
})();
