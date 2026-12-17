import { Fragment, useCallback, useEffect, useMemo, useRef } from "react";
import Lenis from "lenis";
import ScrollVideo from "./ScrollVideo.jsx";
import HeroRings3D from "./HeroRings3D.jsx";
import SplitText from "./SplitText.jsx";
import { AboutBand, CategoryBand, ProductsBand } from "./Interlude.jsx";
import Ring3DBand from "./Ring3DBand.jsx";
import DiamondShapesBand from "./DiamondShapesBand.jsx";
import { SECTIONS } from "../content.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const AboutAndDiamonds = ({ lenisRef }) => (
  <>
    <AboutBand />
    <DiamondShapesBand lenisRef={lenisRef} />
  </>
);

const ProductsAnd3D = () => (
  <>
    <ProductsBand />
    <Ring3DBand />
  </>
);

const INTERLUDES = [AboutAndDiamonds, CategoryBand, ProductsAnd3D];

/**
 * The scroll-scrubbing engine.
 *
 *   • 4 fixed "stages" (one <video> each) sit behind the page.
 *   • A tall transparent spacer per section creates the scroll distance,
 *     with full-bleed editorial pages interleaved between video sections.
 *   • ONE requestAnimationFrame loop drives Lenis, every video's
 *     currentTime (with delta-time easing), the chapter text states,
 *     and the vignette — all via refs, never React state.
 */
export default function Experience({
  sources,
  ready,
  lenisRef,
  onHeroProgress,
  onHeroReady,
}) {
  const stageRefs = useRef([]);
  const videoRefs = useRef([]);
  const spacerRefs = useRef([]);
  const copyRefs = useRef([]);
  const vignette = useRef(null);
  const topBtnRef = useRef(null);
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const heroProgressRef = useRef(0);
  const heroVisibleRef = useRef(true);

  // measured layout + per-section animation state (mutated every frame)
  const engine = useRef(null);

  const setStageRef = useCallback(
    (i) => (el) => (stageRefs.current[i] = el),
    [],
  );
  const setVideoRef = useCallback(
    (i) => (el) => (videoRefs.current[i] = el),
    [],
  );
  const setSpacerRef = useCallback(
    (i) => (el) => (spacerRefs.current[i] = el),
    [],
  );
  const setCopyRef = useCallback((i) => (el) => (copyRefs.current[i] = el), []);

  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const lenis = new Lenis({
      duration: 1.25,
      easing: (t) => 1 - Math.pow(1 - t, 4),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.35,
      anchors: true,
      autoRaf: false,
    });
    lenisRef.current = lenis;
    lenis.stop(); // locked until the loader finishes

    // ── per-section state ─────────────────────────────────────
    const S = SECTIONS.map((sec, i) => {
      const copy = copyRefs.current[i];
      return {
        n: sec.chapters.length,
        start: 0,
        pin: 0,
        a: i === 0 ? 1 : 0,
        current: 0,
        target: 0,
        lastSet: -1,
        shown: null,
        chapters: copy ? Array.from(copy.querySelectorAll(".chap")) : [],
        lastOpacity: -1,
      };
    });

    let vh = window.innerHeight;
    let docEnd = 1;

    const measure = () => {
      vh = window.innerHeight;
      const mobile = window.innerWidth <= 768;
      const perChapter = vh * (mobile ? 0.85 : 0.95);
      S.forEach((s, i) => {
        s.pin = s.n * perChapter;
        const h = s.pin + vh * 0.85;
        spacerRefs.current[i].style.height = `${h}px`;
        s.h = h;
      });
      S.forEach((s, i) => {
        s.start =
          spacerRefs.current[i].getBoundingClientRect().top + window.scrollY;
        s.end = s.start + s.h;
      });
      const last = S[S.length - 1];
      docEnd = last.start + last.pin;
    };
    measure();
    document.fonts?.ready?.then(measure);

    const setChapters = (s, mode) => {
      // mode: -2 before, -3 after, >=0 active index
      const key = mode;
      if (s.shown === key) return;
      s.shown = key;
      s.chapters.forEach((el, j) => {
        let st;
        if (mode === -2) st = "future";
        else if (mode === -3) st = "past";
        else st = j < mode ? "past" : j === mode ? "active" : "future";
        if (el.dataset.state !== st) {
          el.dataset.state = st;
          el.setAttribute("aria-hidden", st === "active" ? "false" : "true");
        }
      });
    };
    S.forEach((s) => setChapters(s, -2));

    // ── the one rAF loop ──────────────────────────────────────
    let raf = 0;
    let last = performance.now();
    let lastY = -1;
    let lastVig = -1;
    let autoPaused = false;
    let resumeTimer = 0;
    let topVisible = false;
    let prevScrollDir = 0; // -1 up, 1 down
    let footerEl = null;

    const pauseAutoScroll = () => {
      autoPaused = true;
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        autoPaused = false;
      }, 3000);
    };

    window.addEventListener("pointerdown", pauseAutoScroll, { passive: true });
    window.addEventListener("wheel", pauseAutoScroll, { passive: true });
    window.addEventListener("touchstart", pauseAutoScroll, { passive: true });
    window.addEventListener("keydown", pauseAutoScroll, { passive: true });

    const frame = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000) || 0.016;
      last = t;

      if (readyRef.current && !autoPaused && !reduced) {
        const curY = lenis.isScrolling ? lenis.scroll : window.scrollY;
        const activeVideoSec = S.find(
          (s, i) => i > 0 && curY >= s.start - vh * 0.5 && curY < s.end - 2,
        );
        if (activeVideoSec) {
          lenis.scrollTo(Math.min(activeVideoSec.end, curY + dt * 240), {
            immediate: true,
          });
        }
      }

      lenis.raf(t);

      const y = lenis.isScrolling ? lenis.scroll : window.scrollY;
      if (y > lastY + 1.5) prevScrollDir = 1;
      else if (y < lastY - 1.5) prevScrollDir = -1;

      if (!footerEl) footerEl = document.querySelector(".footer");
      const atFooter = footerEl
        ? footerEl.getBoundingClientRect().top <= window.innerHeight - 20
        : false;
      const showTop =
        readyRef.current && y > 160 && (atFooter || prevScrollDir === -1);
      if (showTop !== topVisible && topBtnRef.current) {
        topVisible = showTop;
        topBtnRef.current.classList.toggle("is-visible", showTop);
      }
      const scrolled = Math.abs(y - lastY) > 0.2;
      lastY = y;
      // frame-rate independent smooth catch-up
      const k = reduced ? 1 : 1 - Math.pow(1 - 0.18, dt * 60);

      // 1) strict per-section visibility (each video ends when its section ends)
      if (scrolled) {
        S.forEach((s, i) => {
          const inRange =
            (i === 0 ? true : y >= s.start - vh) &&
            (i === S.length - 1 ? true : y < s.end);
          s.a = inRange ? 1 : 0;
        });
      }

      S.forEach((s, i) => {
        const visible = s.a > 0.001;
        const stage = stageRefs.current[i];
        const op = visible ? s.a : 0;
        if (
          Math.abs(op - s.lastOpacity) > 0.002 ||
          (op === 0) !== (s.lastOpacity === 0)
        ) {
          stage.style.opacity = op;
          stage.style.visibility = visible ? "visible" : "hidden";
          s.lastOpacity = op;
        }

        // 2) stage progress for this section (3D hero for i === 0, video for i > 0)
        if (i === 0) {
          heroVisibleRef.current = visible;
          if (visible) {
            const to = s.start + s.pin + vh * 0.85;
            heroProgressRef.current = clamp(y / Math.max(1, to));
          }
        } else if (visible && (scrolled || Math.abs(s.target - s.current) > 0.0005)) {
          const v = videoRefs.current[i];
          const dur = v && v.duration;
          if (dur && isFinite(dur)) {
            const from = s.start - vh;
            const to = s.start + s.pin + (i === S.length - 1 ? 0 : vh * 0.85);
            const p = clamp((y - from) / (to - from));
            s.target = p * (dur - 0.05);
            s.current += (s.target - s.current) * k;
            if (Math.abs(s.target - s.current) < 0.0005) s.current = s.target;
            if (
              !v.seeking &&
              v.readyState >= 2 &&
              Math.abs(s.current - s.lastSet) >= 1 / 60
            ) {
              v.currentTime = s.current;
              s.lastSet = s.current;
            }
          }
        }

        // 3) chapter text state
        if (scrolled || !readyRef.current) {
          const sp = (y - s.start) / s.pin;
          if (!readyRef.current) {
            setChapters(s, -2);
          } else if (sp < -0.07) {
            setChapters(s, -2);
          } else if (sp >= 1) {
            setChapters(s, -3);
          } else {
            const idx = clamp(Math.floor(sp * s.n), 0, s.n - 1);
            setChapters(s, idx);
          }
        }
      });

      // 4) vignette breathing (only update when scroll changes meaningfully)
      if (scrolled && vignette.current) {
        const g = clamp(y / Math.max(1, docEnd));
        const vig = 0.62 + 0.22 * Math.sin(g * Math.PI * 3);
        if (Math.abs(vig - lastVig) > 0.008) {
          vignette.current.style.opacity = vig;
          lastVig = vig;
        }
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    // iOS/Safari: a muted video must be "touched" by a user gesture once before
    // currentTime scrubbing is reliable.
    const unlock = () => {
      videoRefs.current.forEach((v) => {
        if (!v) return;
        const p = v.play();
        if (p && p.then) p.then(() => v.pause()).catch(() => {});
      });
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });

    let rto;
    const onResize = () => {
      clearTimeout(rto);
      rto = setTimeout(measure, 120);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("load", measure);

    engine.current = { measure };
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resumeTimer);
      window.removeEventListener("pointerdown", pauseAutoScroll);
      window.removeEventListener("wheel", pauseAutoScroll);
      window.removeEventListener("touchstart", pauseAutoScroll);
      window.removeEventListener("keydown", pauseAutoScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("load", measure);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [lenisRef]);

  // when the loader leaves, unlock scrolling
  useEffect(() => {
    if (ready && lenisRef.current) {
      window.scrollTo(0, 0);
      lenisRef.current.start();
    }
  }, [ready, lenisRef]);

  const sectionsJsx = useMemo(() => SECTIONS, []);

  return (
    <>
      {/* fixed video backdrop */}
      <div className="backdrop" aria-hidden="true">
        {sectionsJsx.map((sec, i) => (
          <div
            className="stage"
            key={sec.id}
            ref={setStageRef(i)}
            style={{
              zIndex: i + 1,
              "--dim": sec.dim,
              opacity: i === 0 ? 1 : 0,
              visibility: i === 0 ? "visible" : "hidden",
            }}
          >
            {i === 0 ? (
              <HeroRings3D
                progressRef={heroProgressRef}
                visibleRef={heroVisibleRef}
                ready={ready}
                onProgress={onHeroProgress}
                onReady={onHeroReady}
              />
            ) : (
              <ScrollVideo ref={setVideoRef(i)} url={sources[i]} />
            )}
            <div className="stage__dim" />
          </div>
        ))}
        <div className="grade" />
        <div className="vignette" ref={vignette} />
        <div className="grain" />
      </div>

      {/* fixed chapter copy (one layer per section) */}
      <div className="copy-layer">
        {sectionsJsx.map((sec, i) => (
          <div
            className="copy"
            key={sec.id}
            ref={setCopyRef(i)}
            data-font={sec.font}
            data-anim={sec.anim}
          >
            {sec.chapters.map((c, j) => (
              <article
                className={`chap pos-${c.pos}${c.hero ? " chap--hero" : ""}`}
                data-state="future"
                key={j}
              >
                <p className="eyebrow">
                  <span className="eyebrow__line" />
                  <span className="eyebrow__text">{c.eyebrow}</span>
                </p>
                <h2 className="chap__title">
                  <SplitText lines={c.title} chars={sec.anim === "blur"} />
                </h2>
                {c.sub && <p className="chap__sub">{c.sub}</p>}
                <div className="chap__panel">
                  <p className="chap__body">{c.body}</p>
                </div>
              </article>
            ))}
          </div>
        ))}
      </div>

      {/* scroll distance: transparent spacers + in-between editorial pages */}
      <div className="timeline">
        {sectionsJsx.map((sec, i) => {
          const Interlude = INTERLUDES[i];
          return (
            <Fragment key={sec.id}>
              <section
                id={sec.id}
                ref={setSpacerRef(i)}
                className="spacer"
                aria-label={sec.label}
              />
              {Interlude && <Interlude lenisRef={lenisRef} />}
            </Fragment>
          );
        })}
      </div>

      <button
        type="button"
        ref={topBtnRef}
        className="to-top"
        aria-label="Back to top"
        onClick={() => lenisRef.current?.scrollTo(0, { duration: 1.6 })}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 19V5m-6 6 6-6 6 6" />
        </svg>
      </button>
    </>
  );
}
