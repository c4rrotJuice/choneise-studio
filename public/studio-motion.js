(() => {
  const targets = document.querySelectorAll("[data-scroll-reveal]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (reduceMotion.matches || !targets.length || !("IntersectionObserver" in window)) {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.remove("motion-pending");
        entry.target.classList.add("motion-entered");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
  );

  targets.forEach((target, index) => {
    target.classList.add("motion-pending");
    target.style.setProperty("--runtime-motion-delay", `${(index % 4) * 140}ms`);
    observer.observe(target);
  });
})();
