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
    const columns = window.matchMedia("(max-width: 38rem)").matches
      ? 2
      : window.matchMedia("(max-width: 48rem)").matches
        ? 8
        : 12;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const row = parseFloat(getComputedStyle(grid).gridAutoRows) || 10;
    const rowGap = parseFloat(getComputedStyle(grid).rowGap) || gap;
    const columnWidth = (grid.clientWidth - gap * (columns - 1)) / columns;
    const tiles = [...grid.querySelectorAll(".galleryItem")];
    const count = tiles.length;
    const wide = Math.round(columns * 2 / 3);
    const narrow = columns - wide;

    let pattern;
    if (columns === 2) {
      pattern = Array(count).fill(2);
    } else if (count === 1) {
      pattern = [columns];
    } else if (count === 2) {
      const ratios = tiles.map((tile) => {
        const img = tile.querySelector("img");
        return img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
      });
      const first = Math.max(1, Math.min(columns - 1, Math.round(columns * ratios[0] / (ratios[0] + ratios[1]))));
      pattern = [first, columns - first];
    } else if (count === 3) {
      pattern = [wide, narrow, columns];
    } else if (columns === 12) {
      pattern = [8, 4, 4, 4, 4, 8, 6, 6];
    } else {
      pattern = [5, 3, 3, 3, 5, 3, 4, 4];
    }

    tiles.forEach((tile, index) => {
      const thumbnail = tile.querySelector("img");
      const ratio = thumbnail.naturalWidth && thumbnail.naturalHeight
        ? thumbnail.naturalWidth / thumbnail.naturalHeight
        : 4 / 3;
      let span = pattern[index % pattern.length] ?? columns;

      if (columns > 2 && count > 3) {
        if (ratio > 1.8) span = Math.max(span, wide);
        else if (ratio < 0.7) span = Math.min(span, narrow);
      }
      span = Math.max(1, Math.min(columns, span));

      const width = columnWidth * span + gap * (span - 1);
      const desiredHeight = width / ratio + 42;
      const rows = Math.max(6, Math.ceil((desiredHeight + rowGap) / (row + rowGap)));
      tile.style.gridColumn = `span ${span}`;
      tile.style.gridRow = `span ${rows}`;
    });
  };

  grid.querySelectorAll(".galleryImage").forEach((thumbnail) => {
    if (thumbnail.complete) layoutTiles();
    else thumbnail.addEventListener("load", layoutTiles, { once: true });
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
