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
