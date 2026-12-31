'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
let toastTimer = null;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3600);
}
function confirmDialog(title, message, confirmLabel) {
  return new Promise((resolve) => {
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h3></h3><p></p>' +
      '<div class="row"><button class="btn btn-ghost" data-a="cancel">Cancel</button>' +
      '<button class="btn" data-a="ok"></button></div></div>';
    back.querySelector('h3').textContent = title;
    back.querySelector('p').textContent = message;
    back.querySelector('[data-a="ok"]').textContent = confirmLabel || 'Confirm';
    const done = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', (e) => {
      if (e.target === back) done(false);
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'ok') done(true); if (a === 'cancel') done(false);
    });
    document.body.appendChild(back);
    back.querySelector('[data-a="cancel"]').focus();
  });
}

function promptDialog(title, label, initial) {
  return new Promise((resolve) => {
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><h3></h3>' +
      '<label><span></span><input></label>' +
      '<div class="row"><button class="btn btn-ghost" data-a="cancel">Cancel</button>' +
      '<button class="btn" data-a="ok">OK</button></div></div>';
    back.querySelector('h3').textContent = title;
    back.querySelector('label span').textContent = label;
    const input = back.querySelector('input');
    input.value = initial || '';
    const done = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(null); if (e.key === 'Enter') done(input.value); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', (e) => {
      if (e.target === back) done(null);
      const a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'ok') done(input.value); if (a === 'cancel') done(null);
    });
    document.body.appendChild(back);
    input.focus(); input.select();
  });
}
function showView(name) {
  $$('.view').forEach((v) => v.classList.toggle('is-active', v.id === 'view-' + name));
  $$('.nav-item').forEach((n) => n.classList.toggle('is-active', n.dataset.view === name));
  closeDrawer();
  $('#main').scrollTop = 0;
}
function closeDrawer() {
  $('#drawer').classList.remove('is-open'); $('#backdrop').hidden = true;
  $('#menuBtn').setAttribute('aria-expanded', 'false');
}
document.addEventListener('DOMContentLoaded', () => {
  $('#menuBtn').addEventListener('click', () => {
    const open = $('#drawer').classList.toggle('is-open');
    $('#backdrop').hidden = !open;
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#backdrop').addEventListener('click', closeDrawer);
  $$('.nav-item').forEach((n) => n.addEventListener('click', () => showView(n.dataset.view)));
  $$('.arj-links a').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault(); window.appApi.openExternal(a.href);
  }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  if (typeof initApp === 'function') initApp();
});


const Core = window.ResizeCore;
let items = [];
let busy = false;
function settings() {
  return Core.clampSettings({
    mode: $('#mode').value, maxDim: $('#maxDim').value, percent: $('#percent').value,
    width: $('#width').value, height: $('#height').value, format: $('#format').value,
    quality: $('#quality').value, keepAspect: $('#keepAspect').checked,
    noUpscale: $('#noUpscale').checked, background: $('#background').value,
    suffix: $('#suffix').value, watermark: $('#watermark').value,
    watermarkPos: $('#watermarkPos').value, watermarkOpacity: $('#watermarkOpacity').value,
    watermarkSize: $('#watermarkSize').value,
  });
}
function render() {
  const s = settings();
  const plan = Core.planBatch(items.filter((i) => !i.error), s);
  let pi = 0;
  const total = items.reduce((a, i) => a + (i.size || 0), 0);
  $('#fileList').innerHTML = items.map((it, idx) => {
    if (it.error) return '<div class="card"><div class="row"><span class="grow">' + esc(it.name) +
      '</span><span class="badge err">' + esc(it.error) + '</span>' +
      '<button class="btn btn-ghost" data-remove="' + idx + '">Remove</button></div></div>';
    const p = plan[pi++];
    const done = it.outSize != null
      ? '<span class="badge okb">saved ' + Core.formatBytes(it.outSize) + '</span>' : '';
    return '<div class="card"><div class="row"><span class="grow"><strong>' + esc(it.name) +
      '</strong><br><span class="muted small">' + it.width + '×' + it.height + ' · ' +
      Core.formatBytes(it.size) + ' → ' + p.target.width + '×' + p.target.height +
      ' · ' + esc(p.output) + '</span></span>' + done +
      '<button class="btn btn-ghost" data-remove="' + idx + '">Remove</button></div></div>';
  }).join('');
  $$('#fileList [data-remove]').forEach((b) => b.addEventListener('click', () => {
    const [gone] = items.splice(Number(b.dataset.remove), 1);
    if (gone && gone.url) URL.revokeObjectURL(gone.url);
    render(); updatePreview();
  }));
  const ready = items.filter((i) => !i.error).length;
  $('#summary').textContent = items.length
    ? items.length + ' file(s), ' + ready + ' ready, ' + Core.formatBytes(total) + ' total'
    : 'No images yet.';
  $('#processBtn').disabled = busy || !ready;
  $('#clearBtn').disabled = busy || !items.length;
}
async function addFiles(fileList) {
  if (busy) { toast('Wait for the current batch to finish.'); return; }
  const files = Array.from(fileList || []);
  let skipped = 0;
  for (const file of files) {
    if (items.length >= Core.MAX_FILES) { skipped++; continue; }
    const err = Core.validateFile(file.name, file.size, file.type);
    if (err) { items.push({ name: file.name, size: file.size, error: err }); continue; }
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (bmp.width > 30000 || bmp.height > 30000 || bmp.width * bmp.height > 200 * 1000 * 1000) {
        items.push({ name: file.name, size: file.size, error: 'Image dimensions are too large.' });
      } else {
        items.push({ file, name: file.name, size: file.size, width: bmp.width, height: bmp.height,
                     url: URL.createObjectURL(file) });
      }
      bmp.close();
    } catch (_) {
      items.push({ name: file.name, size: file.size, error: 'Could not decode image.' });
    }
  }
  if (skipped) toast(skipped + ' file(s) skipped: batch limit is ' + Core.MAX_FILES + '.');
  render(); updatePreview();
}
async function renderOne(it, s) {
  const bmp = await createImageBitmap(it.file, { imageOrientation: 'from-image' });
  try {
    const dims = Core.computeTarget(bmp.width, bmp.height, s);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width; canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (s.format === 'jpeg') { ctx.fillStyle = s.background; ctx.fillRect(0, 0, dims.width, dims.height); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, dims.width, dims.height);
    if (s.watermark.trim()) {
      const probe = Core.watermarkLayout(dims.width, dims.height, 0, s);
      ctx.font = '700 ' + probe.fontPx + 'px system-ui, sans-serif';
      const textW = ctx.measureText(s.watermark).width;
      const layout = Core.watermarkLayout(dims.width, dims.height, textW, s);
      ctx.font = '700 ' + layout.fontPx + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const pos of layout.positions) {
        ctx.save();
        if (s.watermarkPos === 'tile') { ctx.translate(pos.x, pos.y); ctx.rotate(-0.42); ctx.translate(-pos.x, -pos.y); }
        ctx.globalAlpha = layout.alpha;
        ctx.lineWidth = Math.max(2, layout.fontPx / 8);
        ctx.strokeStyle = 'rgba(10,6,4,0.85)';
        ctx.strokeText(s.watermark, pos.x, pos.y);
        ctx.fillStyle = '#f0bc3a';
        ctx.fillText(s.watermark, pos.x, pos.y);
        ctx.restore();
      }
    }
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, Core.FORMATS[s.format], s.quality / 100));
    if (!blob) throw new Error('Encoding failed in this browser engine.');
    return { blob, dims };
  } finally { bmp.close(); }
}
let previewToken = 0;
async function updatePreview() {
  const first = items.find((i) => !i.error);
  const token = ++previewToken;
  if (!first) { $('#previewPanel').hidden = true; return; }
  try {
    const { blob, dims } = await renderOne(first, settings());
    if (token !== previewToken) return;
    const url = URL.createObjectURL(blob);
    const img = $('#preview');
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    img.dataset.url = url; img.src = url;
    $('#previewPanel').hidden = false;
    const sv = Core.savings(first.size, blob.size);
    $('#previewInfo').textContent = dims.width + '×' + dims.height + ' · ' +
      Core.formatBytes(blob.size) + ' (' + (sv.percent >= 0 ? sv.percent + '% smaller' : (-sv.percent) + '% larger') + ')';
  } catch (err) {
    if (token === previewToken) { $('#previewPanel').hidden = true; }
  }
}
function blobToBase64(blob) {
  return blob.arrayBuffer().then((buf) => {
    const bytes = new Uint8Array(buf); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  });
}
async function processAll() {
  if (busy) return;
  const s = settings();
  const ready = items.filter((i) => !i.error);
  if (!ready.length) return;
  busy = true; render();
  const outputs = []; let failed = 0;
  try {
    for (let i = 0; i < ready.length; i++) {
      $('#progress').style.width = Math.round(i / ready.length * 100) + '%';
      try {
        const { blob, dims } = await renderOne(ready[i], s);
        outputs.push({ item: ready[i], name: Core.outputName(ready[i].name, s, dims),
                       base64: await blobToBase64(blob), size: blob.size });
      } catch (err) { failed++; ready[i].error = 'Processing failed: ' + err.message; }
    }
    const names = Core.dedupeNames(outputs.map((o) => o.name));
    outputs.forEach((o, i) => { o.name = names[i]; });
    if (!outputs.length) { toast('Nothing could be processed.'); return; }
    const res = await window.appApi.saveBatch(outputs.map((o) => ({ name: o.name, base64: o.base64 })));
    if (res.canceled) { toast('Save canceled — nothing was written.'); return; }
    if (!res.ok) { toast(res.error || 'Save failed.'); return; }
    res.results.forEach((r, i) => { if (r.ok) outputs[i].item.outSize = outputs[i].size; });
    const saved = res.results.filter((r) => r.ok).length;
    const savedOutputs = outputs.filter((o, i) => res.results[i] && res.results[i].ok);
    const before = savedOutputs.reduce((a, o) => a + o.item.size, 0);
    const after = savedOutputs.reduce((a, o) => a + o.size, 0);
    const sv = Core.savings(before, after);
    toast('Saved ' + saved + ' of ' + outputs.length + ' file(s) to ' + res.folder +
      ' · ' + Core.formatBytes(before) + ' → ' + Core.formatBytes(after) +
      ' (' + sv.percent + '% saved)' + (failed ? ' · ' + failed + ' failed' : '') +
      (saved < outputs.length ? ' · ' + (outputs.length - saved) + ' could not be written' : ''));
  } finally {
    busy = false; $('#progress').style.width = '0'; render();
  }
}
function initApp() {
  const drop = $('#drop'), input = $('#fileInput');
  $('#pickBtn').addEventListener('click', () => input.click());
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => {
    e.preventDefault(); drop.classList.add('over');
  }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => {
    e.preventDefault(); drop.classList.remove('over');
  }));
  drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  document.addEventListener('paste', (e) => {
    const files = Array.from(e.clipboardData ? e.clipboardData.files : []);
    if (files.length) addFiles(files);
  });
  ['mode', 'maxDim', 'percent', 'width', 'height', 'format', 'quality', 'keepAspect',
   'noUpscale', 'background', 'suffix', 'watermark', 'watermarkPos', 'watermarkOpacity',
   'watermarkSize'].forEach((id) => {
    $('#' + id).addEventListener('input', () => {
      $('#qualityVal').textContent = $('#quality').value;
      render(); updatePreview();
    });
  });
  $('#processBtn').addEventListener('click', processAll);
  $('#clearBtn').addEventListener('click', async () => {
    if (!await confirmDialog('Clear list?', 'Remove all ' + items.length + ' image(s) from the list? Original files are not touched.', 'Clear')) return;
    items.forEach((i) => { if (i.url) URL.revokeObjectURL(i.url); });
    items = []; render(); updatePreview();
  });
  render();
}
