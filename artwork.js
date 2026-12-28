// A tiled display copy deters casual saving. It is public and can be reconstructed.
// One WebP per illustration keeps the game's existing lazy loading boundaries.
const SonataArt = (() => {
  const order = [10, 0, 13, 7, 3, 14, 5, 8, 12, 6, 11, 1, 9, 15, 2, 4];
  const margin = 4; // bleed around each cell keeps WebP seams outside the visible area
  const isTiled = path => /-t4-watermarked(?:[ _-]?\(\d+\))?\.webp$/i.test(
    String(path).split(/[?#]/)[0].replace(/%20|%28|%29/gi, s => decodeURIComponent(s))
  );

  function transform(source, packing) {
    const w = source.naturalWidth || source.width;
    const h = source.naturalHeight || source.height;
    const cellW = w / 4 - (packing ? 0 : 2 * margin);
    const cellH = h / 4 - (packing ? 0 : 2 * margin);
    if (w % 4 || h % 4 || cellW <= 0 || cellH <= 0 || Math.max(cellW, cellH) > 600) {
      throw new Error("分块图尺寸不符，请用图片保护器重新生成。");
    }
    const canvas = document.createElement("canvas");
    const tileW = cellW + 2 * margin, tileH = cellH + 2 * margin;
    canvas.width = (packing ? tileW : cellW) * 4;
    canvas.height = (packing ? tileH : cellH) * 4;
    const ctx = canvas.getContext("2d");
    order.forEach((index, slot) => {
      const x = (index % 4) * cellW, y = Math.floor(index / 4) * cellH;
      const tx = (slot % 4) * tileW, ty = Math.floor(slot / 4) * tileH;
      if (packing) {
        ctx.drawImage(source, x-margin, y-margin, tileW, tileH, tx, ty, tileW, tileH);
      } else {
        ctx.drawImage(source, tx+margin, ty+margin, cellW, cellH, x, y, cellW, cellH);
      }
    });
    return canvas;
  }

  const current = new WeakMap();
  const pending = new Map();
  function assemble(path) {
    if (pending.has(path)) return pending.get(path);
    const job = new Promise((resolve, reject) => {
      const source = new Image();
      source.onload = () => {
        try {
          transform(source, false).toBlob(blob => blob ? resolve(blob) : reject(new Error("分块图无法显示")));
        } catch (error) { reject(error); }
      };
      source.onerror = reject;
      source.src = path;
    }).finally(() => pending.delete(path));
    pending.set(path, job);
    return job;
  }

  // Keep background URLs while their elements exist. A late response must never
  // overwrite a new scene, a changed page, or the opposite dream form.
  const backgrounds = new Map();
  function release(element) {
    const url = backgrounds.get(element);
    if (url) URL.revokeObjectURL(url);
    backgrounds.delete(element);
    if (!backgrounds.size) cleanup.disconnect();
  }
  const cleanup = new MutationObserver(() => {
    for (const element of backgrounds.keys()) if (!element.isConnected) release(element);
  });
  function display(element, path, onFailure, localTile = false) {
    path = String(path || "").trim();
    const img = element.tagName === "IMG";
    if (img) element.draggable = false;
    const previous = current.get(element);
    if (previous && previous.path === path && (previous.loading || backgrounds.has(element))) return;
    previous?.done?.();
    const token = {path};
    current.set(element, token);
    release(element);
    function set(url) {
      if (!img) element.style.backgroundImage = url ? 'url("' + url.replace(/"/g, "%22") + '")' : "";
      else if (url) element.src = url;
      else element.removeAttribute("src");
    }
    if (!localTile && !isTiled(path)) return set(path);
    set("");
    token.loading = true;
    assemble(path).then(blob => {
      token.loading = false;
      if (current.get(element) !== token || !element.isConnected) return;
      const url = URL.createObjectURL(blob);
      if (img) {
        const done = token.done = () => {
          element.removeEventListener("load", done);
          element.removeEventListener("error", done);
          delete token.done;
          URL.revokeObjectURL(url);
        };
        element.addEventListener("load", done);
        element.addEventListener("error", done);
      } else {
        if (!backgrounds.size) cleanup.observe(document, {subtree:true, childList:true});
        backgrounds.set(element, url);
      }
      set(url);
    }).catch(() => {
      token.loading = false;
      if (current.get(element) !== token || !element.isConnected) return;
      if (img) element.dispatchEvent(new Event("error"));
      else onFailure?.();
    });
  }
  return {display, isTiled, pack: canvas => transform(canvas, true), unpack: image => transform(image, false)};
})();
