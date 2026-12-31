'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ResizeCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_FILES = 200;
  const MAX_FILE_BYTES = 60 * 1024 * 1024;
  const MAX_PIXELS = 100 * 1000 * 1000; // canvas safety cap for output
  const FORMATS = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  const EXTS = { jpeg: 'jpg', png: 'png', webp: 'webp' };
  function num(v, lo, hi, dflt) {
    const n = Number(v);
    if (!Number.isFinite(n)) return dflt;
    return Math.min(hi, Math.max(lo, n));
  }
  function clampSettings(s) {
    s = s || {};
    const mode = ['percent', 'maxdim', 'exact', 'width', 'height'].includes(s.mode) ? s.mode : 'maxdim';
    const format = Object.prototype.hasOwnProperty.call(FORMATS, s.format) ? s.format : 'jpeg';
    const pos = ['bottom-right', 'bottom-left', 'top-right', 'top-left', 'center', 'tile']
      .includes(s.watermarkPos) ? s.watermarkPos : 'bottom-right';
    return {
      mode, format,
      percent: Math.round(num(s.percent, 1, 400, 50)),
      maxDim: Math.round(num(s.maxDim, 16, 20000, 1600)),
      width: Math.round(num(s.width, 1, 20000, 1280)),
      height: Math.round(num(s.height, 1, 20000, 960)),
      keepAspect: s.keepAspect !== false,
      noUpscale: s.noUpscale !== false,
      quality: Math.round(num(s.quality, 5, 100, 82)),
      background: /^#[0-9a-fA-F]{6}$/.test(s.background || '') ? s.background : '#14100d',
      suffix: String(s.suffix == null ? '-resized' : s.suffix).replace(/[\\/:*?"<>|]/g, '').slice(0, 40),
      watermark: String(s.watermark || '').slice(0, 120),
      watermarkPos: pos,
      watermarkOpacity: Math.round(num(s.watermarkOpacity, 5, 100, 55)),
      watermarkSize: Math.round(num(s.watermarkSize, 1, 20, 4)),
    };
  }
  function computeTarget(w, h, raw) {
    const s = clampSettings(raw);
    w = Math.max(1, Math.round(Number(w) || 1));
    h = Math.max(1, Math.round(Number(h) || 1));
    let tw = w, th = h;
    if (s.mode === 'percent') { tw = w * s.percent / 100; th = h * s.percent / 100; }
    else if (s.mode === 'maxdim') {
      const k = s.maxDim / Math.max(w, h); tw = w * k; th = h * k;
    } else if (s.mode === 'width') { tw = s.width; th = h * s.width / w; }
    else if (s.mode === 'height') { th = s.height; tw = w * s.height / h; }
    else if (s.mode === 'exact') {
      if (s.keepAspect) {
        const k = Math.min(s.width / w, s.height / h); tw = w * k; th = h * k;
      } else { tw = s.width; th = s.height; }
    }
    if (s.noUpscale && (tw > w || th > h)) {
      if (s.mode === 'exact' && !s.keepAspect) { tw = Math.min(tw, w); th = Math.min(th, h); }
      else { const k = Math.min(w / tw, h / th, 1); tw *= k; th *= k; }
    }
    // Cap total output pixels so a huge upscale cannot exhaust memory /
    // crash the canvas encoder; scale proportionally instead.
    if (tw * th > MAX_PIXELS) { const k = Math.sqrt(MAX_PIXELS / (tw * th)); tw *= k; th *= k; }
    return { width: Math.max(1, Math.round(tw)), height: Math.max(1, Math.round(th)) };
  }
  function outputName(name, settings, dims, index) {
    const s = clampSettings(settings);
    let base = String(name || 'image').replace(/\.[^.]+$/, '');
    base = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'image';
    let out = base + s.suffix;
    if (dims) out += '-' + dims.width + 'x' + dims.height;
    if (index != null) out += '-' + (index + 1);
    return out.slice(0, 170) + '.' + EXTS[s.format];
  }
  function dedupeNames(names) {
    // Track every emitted name, not just per-base counts: ['a.png',
    // 'a (2).png', 'a.png'] must not emit 'a (2).png' twice.
    const used = new Set();
    return names.map((n) => {
      if (!used.has(n.toLowerCase())) { used.add(n.toLowerCase()); return n; }
      const dot = n.lastIndexOf('.');
      for (let i = 2; ; i++) {
        const cand = dot > 0 ? n.slice(0, dot) + ' (' + i + ')' + n.slice(dot)
                             : n + ' (' + i + ')';
        if (!used.has(cand.toLowerCase())) { used.add(cand.toLowerCase()); return cand; }
      }
    });
  }
  function formatBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }
  function watermarkLayout(imgW, imgH, textW, settings) {
    const s = clampSettings(settings);
    const fontPx = Math.max(10, Math.round(Math.min(imgW, imgH) * s.watermarkSize / 100));
    const pad = Math.round(fontPx * 0.7);
    const positions = [];
    if (s.watermarkPos === 'tile') {
      const stepX = Math.max(textW + pad * 3, imgW / 3);
      const stepY = Math.max(fontPx * 4, imgH / 3);
      for (let y = stepY / 2; y < imgH; y += stepY)
        for (let x = stepX / 2; x < imgW; x += stepX) positions.push({ x, y });
      if (!positions.length) positions.push({ x: imgW / 2, y: imgH / 2 });
    } else if (s.watermarkPos === 'center') positions.push({ x: imgW / 2, y: imgH / 2 });
    else {
      const right = s.watermarkPos.endsWith('right');
      const bottom = s.watermarkPos.startsWith('bottom');
      positions.push({
        x: right ? imgW - pad - textW / 2 : pad + textW / 2,
        y: bottom ? imgH - pad - fontPx / 2 : pad + fontPx / 2,
      });
    }
    return { fontPx, pad, positions, alpha: s.watermarkOpacity / 100 };
  }
  function planBatch(items, settings) {
    const s = clampSettings(settings);
    const planned = (items || []).slice(0, MAX_FILES).map((it, i) => {
      const dims = computeTarget(it.width, it.height, s);
      return { index: i, name: it.name, width: it.width, height: it.height,
               target: dims, output: outputName(it.name, s, dims) };
    });
    const names = dedupeNames(planned.map((p) => p.output));
    planned.forEach((p, i) => { p.output = names[i]; });
    return planned;
  }
  function savings(before, after) {
    before = Number(before) || 0; after = Number(after) || 0;
    if (!before) return { bytes: 0, percent: 0 };
    return { bytes: before - after, percent: Math.round((before - after) / before * 100) };
  }
  function validateFile(name, size, type) {
    if (!/^image\//.test(type || '') && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name || ''))
      return 'Not an image file.';
    if (!size) return 'File is empty.';
    if (size > MAX_FILE_BYTES) return 'Larger than 60 MB.';
    return null;
  }
  return { MAX_FILES, MAX_FILE_BYTES, MAX_PIXELS, FORMATS, clampSettings, computeTarget, outputName,
           dedupeNames, formatBytes, watermarkLayout, planBatch, savings, validateFile };
});
