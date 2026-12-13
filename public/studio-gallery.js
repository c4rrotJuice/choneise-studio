(() => {
  const grid = document.querySelector(".galleryGrid");
  if (!grid) return;

  const dialog = document.createElement("dialog");
  dialog.className = "galleryLightbox";
  dialog.setAttribute("aria-label", "Full size project image");
  dialog.innerHTML = '<button class="galleryLightboxClose" type="button" aria-label="Close image">×</button><img alt="">';
  document.body.append(dialog);

  const image = dialog.querySelector("img");
  const close = dialog.querySelector("button");
  const layoutTiles = () => {
    const columns = window.matchMedia("(max-width: 48rem)").matches ? 6 : 12;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const row = parseFloat(getComputedStyle(grid).gridAutoRows) || 10;
    const rowGap = parseFloat(getComputedStyle(grid).rowGap) || gap;
    const columnWidth = (grid.clientWidth - gap * (columns - 1)) / columns;
    const tiles = [...grid.querySelectorAll(".galleryItem")];
    const patterns = columns === 12 ? [8, 4, 4, 4, 4, 8, 6, 6] : [6, 6, 3, 3, 3, 3];
    tiles.forEach((tile, index) => {
      const span = patterns[index % patterns.length];
      const trigger = tile.querySelector(".galleryOpen");
      const thumbnail = trigger.querySelector("img");
      const ratio = thumbnail.naturalWidth && thumbnail.naturalHeight ? thumbnail.naturalWidth / thumbnail.naturalHeight : 4 / 3;
      const width = columnWidth * span + gap * (span - 1);
      const desiredHeight = width / ratio + 38;
      const rows = Math.max(8, Math.ceil((desiredHeight + rowGap) / (row + rowGap)));
      tile.style.gridColumn = `span ${span}`;
      tile.style.gridRow = `span ${rows}`;
      trigger.style.height = `calc(${rows} * ${row}px + ${Math.max(0, rows - 1)} * ${rowGap}px - 38px)`;
    });
  };
  grid.querySelectorAll(".galleryOpen").forEach((trigger) => {
    const thumbnail = trigger.querySelector("img");
    const setRatio = () => {
      if (thumbnail.naturalWidth && thumbnail.naturalHeight) {
        layoutTiles();
      }
    };
    if (thumbnail.complete) setRatio();
    else thumbnail.addEventListener("load", setRatio, { once: true });
  });
  layoutTiles();
  window.addEventListener("resize", layoutTiles);
  grid.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-full-image]");
    if (!trigger) return;
    image.src = trigger.dataset.fullImage;
    image.alt = trigger.dataset.imageAlt || "Project image";
    dialog.showModal();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => { image.removeAttribute("src"); });
})();
