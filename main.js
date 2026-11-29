(() => {
  "use strict";

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReduced = motion.matches;
  const menuToggle = document.querySelector(".menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");
  let menuOpen = false;

  /* ---------- mobile menu ---------- */

  function closeMenu() {
    if (!menuOpen || !menuToggle || !mobileMenu) return;
    menuOpen = false;
    menuToggle.setAttribute("aria-expanded", "false");
    mobileMenu.classList.remove("is-open");
    mobileMenu.setAttribute("aria-hidden", "true");
  }

  function openMenu() {
    if (!menuToggle || !mobileMenu) return;
    menuOpen = true;
    menuToggle.setAttribute("aria-expanded", "true");
    mobileMenu.classList.add("is-open");
    mobileMenu.setAttribute("aria-hidden", "false");
  }

  document.querySelectorAll(".masthead details").forEach((details) => {
    document.addEventListener("click", (event) => {
      if (details.open && !details.contains(event.target)) details.open = false;
    });
  });

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener("click", () => {
      if (menuOpen) closeMenu();
      else openMenu();
    });

    mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeMenu);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        document.querySelectorAll(".masthead details[open]").forEach((details) => {
          if (details.contains(document.activeElement)) details.querySelector("summary").focus();
          details.open = false;
        });
        if (menuOpen) {
          closeMenu();
          menuToggle.focus();
        }
      }
    });

    window.matchMedia("(min-width: 1051px)").addEventListener("change", (event) => {
      if (event.matches) closeMenu();
    });
  }

  /* ---------- anchor scrolling with sticky-header offset ---------- */

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;
      const target = document.querySelector(hash);
      if (!target) return;

      event.preventDefault();
      closeMenu();

      const header = document.querySelector(".masthead");
      const offset = (header ? header.offsetHeight : 0) + 24;
      const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset);

      window.scrollTo({
        top,
        behavior: prefersReduced ? "auto" : "smooth"
      });

      if (link.classList.contains("skip-link")) {
        target.focus({ preventScroll: true });
      }

      if (history.replaceState) history.replaceState(null, "", hash);
    });
  });

  const marqueeToggle = document.querySelector(".ticker__toggle");
  if (marqueeToggle) {
    marqueeToggle.hidden = false;
    marqueeToggle.addEventListener("click", () => {
      const paused = marqueeToggle.getAttribute("aria-pressed") === "true";
      marqueeToggle.setAttribute("aria-pressed", String(!paused));
      document.documentElement.classList.toggle("motion-paused", !paused);
    });
  }

  const viewport = document.querySelector("#latest-viewport");
  const controls = document.querySelector(".latest__controls");

  if (viewport && controls) {
    const buttons = [...controls.querySelectorAll("[data-rail-step]")];
    const toggle = controls.querySelector(".rail-toggle");
    const [first, second] = viewport.querySelectorAll(".ruling-card");
    const section = controls.closest("section");
    let timer;
    let visible = false;
    let paused = false;
    let hovered = false;

    const maxScroll = () => viewport.scrollWidth - viewport.clientWidth;
    const move = (direction) => {
      if (!second) return;
      viewport.scrollBy({
        left: direction * (second.offsetLeft - first.offsetLeft),
        behavior: motion.matches ? "instant" : "smooth"
      });
    };

    function schedule() {
      clearTimeout(timer);
      const focused = section.contains(document.activeElement) && document.activeElement !== toggle;
      if (!visible || document.hidden || paused || hovered || focused || motion.matches || maxScroll() <= 1) return;
      timer = setTimeout(() => {
        if (viewport.scrollLeft >= maxScroll() - 1) viewport.scrollTo({ left: 0, behavior: "instant" });
        else move(1);
        schedule();
      }, 5000);
    }

    function updateRail() {
      const max = maxScroll();
      buttons[0].disabled = viewport.scrollLeft <= 1;
      buttons[1].disabled = viewport.scrollLeft >= max - 1;
      toggle.hidden = motion.matches || max <= 1;
      schedule();
    }

    for (const button of buttons) {
      button.addEventListener("click", () => move(Number(button.dataset.railStep)));
    }
    toggle.addEventListener("click", () => {
      paused = !paused;
      toggle.textContent = paused ? "Play carousel" : "Pause carousel";
      schedule();
    });
    viewport.addEventListener("pointerenter", (event) => {
      hovered = event.pointerType !== "touch";
      schedule();
    });
    viewport.addEventListener("pointerleave", () => {
      hovered = false;
      schedule();
    });
    section.addEventListener("focusin", schedule);
    section.addEventListener("focusout", () => queueMicrotask(schedule));
    viewport.addEventListener("scroll", updateRail, { passive: true });
    document.addEventListener("visibilitychange", schedule);
    motion.addEventListener("change", updateRail);
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .25;
      schedule();
    }, { threshold: .25 }).observe(viewport);
    new ResizeObserver(updateRail).observe(viewport);
    controls.hidden = false;
    updateRail();
  }
})();
