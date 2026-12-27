(() => {
  'use strict';

  const { animate } = window.Motion || {};

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('wallpaper');
  const landing = document.getElementById('landing');
  const dropLayer = document.getElementById('drop-layer');
  const fileInput = document.getElementById('file-input');
  const browseBtn = document.getElementById('browse-btn');
  const demoBtn = document.getElementById('demo-btn');
  const statusEl = document.getElementById('status');
  const toolbar = document.getElementById('toolbar');
  const toolbarStatus = document.getElementById('toolbar-status');
  const densityInput = document.getElementById('density');
  const densityValue = document.getElementById('density-value');
  const invertToggle = document.getElementById('invert');
  const newBtn = document.getElementById('new-btn');
  const downloadPngBtn = document.getElementById('download-png');
  const downloadJpgBtn = document.getElementById('download-jpg');
  const downloadTxtBtn = document.getElementById('download-txt');
  const bg3d = document.getElementById('bg3d');

  const renderer = new window.LivingAsciiRenderer(canvas);
  let lastFile = null;
  let lastPortrait = null;
  let converting = false;
  let portraitActive = false;
  let scene = null;
  let densityTimer = 0;
  let rebuildToken = 0;

  function selectedMode(name) {
    const el = document.querySelector(`input[name="${name}"]:checked`);
    return el && el.value === 'color' ? 'color' : 'mono';
  }

  function currentMode() {
    return portraitActive
      ? selectedMode('live-color-mode')
      : selectedMode('color-mode');
  }

  function syncLiveMode(mode) {
    document.querySelectorAll('input[name="live-color-mode"]').forEach((input) => {
      input.checked = input.value === mode;
    });
    document.querySelectorAll('input[name="color-mode"]').forEach((input) => {
      input.checked = input.value === mode;
    });
  }

  function setStatus(message, where = 'auto') {
    const text = message || '';
    if (where === 'landing' || (where === 'auto' && !portraitActive)) {
      if (statusEl) statusEl.textContent = text;
    }
    if (where === 'toolbar' || (where === 'auto' && portraitActive)) {
      if (toolbarStatus) {
        toolbarStatus.textContent = text;
        toolbarStatus.hidden = !text;
      }
    }
  }

  function setBusy(isBusy) {
    converting = isBusy;
    stage.classList.toggle('is-busy', isBusy);
    toolbar.classList.toggle('is-busy', isBusy);
    densityInput.disabled = false;
    invertToggle.disabled = isBusy;
    downloadPngBtn.disabled = isBusy || !lastPortrait;
    downloadJpgBtn.disabled = isBusy || !lastPortrait;
    downloadTxtBtn.disabled = isBusy || !lastPortrait;
    document.querySelectorAll('input[name="live-color-mode"]').forEach((input) => {
      input.disabled = isBusy;
    });
  }

  function keepToolbarVisible() {
    toolbar.hidden = false;
    toolbar.style.opacity = '1';
    toolbar.style.transform = 'none';
    toolbar.style.pointerEvents = 'auto';
  }

  function enterPortraitMode() {
    if (portraitActive) {
      keepToolbarVisible();
      return;
    }
    portraitActive = true;
    stage.classList.add('is-portrait');
    landing.setAttribute('aria-hidden', 'true');
    keepToolbarVisible();

    if (typeof animate === 'function') {
      landing.style.pointerEvents = 'none';
      animate(landing, { opacity: 0, y: -12 }, { duration: 0.3, easing: [0.22, 1, 0.36, 1] });
      toolbar.style.opacity = '0';
      animate(toolbar, { opacity: 1, y: [16, 0] }, { duration: 0.35, easing: [0.22, 1, 0.36, 1] });
    } else {
      landing.style.opacity = '0';
      landing.style.pointerEvents = 'none';
    }
  }

  function showUpload() {
    rebuildToken += 1;
    portraitActive = false;
    converting = false;
    renderer.stop();
    stage.classList.remove('is-portrait', 'is-busy');
    toolbar.hidden = true;
    toolbar.classList.remove('is-busy');
    landing.removeAttribute('aria-hidden');
    landing.style.pointerEvents = '';
    setStatus('');
    if (toolbarStatus) {
      toolbarStatus.textContent = '';
      toolbarStatus.hidden = true;
    }

    if (typeof animate === 'function') {
      animate(landing, { opacity: 1, y: 0 }, { duration: 0.35, easing: [0.22, 1, 0.36, 1] });
    } else {
      landing.style.opacity = '1';
      landing.style.transform = 'none';
    }
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportFramed(format) {
    if (!lastPortrait || !window.AsciiExport || converting) return;
    keepToolbarVisible();
    setStatus('Preparing framed download…', 'toolbar');
    downloadPngBtn.disabled = true;
    downloadJpgBtn.disabled = true;
    try {
      const blob = await window.AsciiExport.exportFramedPortrait(lastPortrait, {
        colorMode: currentMode(),
        format,
      });
      if (!blob) throw new Error('Export failed');
      const ext = format === 'jpeg' || format === 'jpg' ? 'jpg' : 'png';
      downloadBlob(`living-ascii-portrait.${ext}`, blob);
      setStatus('Downloaded ✓', 'toolbar');
      setTimeout(() => {
        if (toolbarStatus && toolbarStatus.textContent === 'Downloaded ✓') {
          setStatus('', 'toolbar');
        }
      }, 1600);
    } catch (err) {
      console.error(err);
      setStatus('Download failed — try again', 'toolbar');
    } finally {
      downloadPngBtn.disabled = !lastPortrait;
      downloadJpgBtn.disabled = !lastPortrait;
      keepToolbarVisible();
    }
  }

  async function buildPortrait(options = {}) {
    const token = ++rebuildToken;
    const fromFile = Boolean(lastFile);
    const colorMode = currentMode();
    const cols = Number(densityInput.value) || 140;
    const keepView = portraitActive || options.keepView;

    setBusy(true);
    keepToolbarVisible();
    setStatus(keepView ? 'Updating portrait…' : 'Painting characters…', keepView ? 'toolbar' : 'landing');

    try {
      let portrait;
      if (fromFile) {
        portrait = await window.AsciiConverter.convertFile(lastFile, {
          cols,
          invert: invertToggle.checked,
          maxSide: 1400,
          colorMode,
        });
      } else if (lastPortrait) {
        portrait = lastPortrait;
      } else {
        throw new Error('Nothing to build');
      }

      if (token !== rebuildToken) return;

      if (!portrait || !portrait.cells.length) {
        setStatus('Nothing to render.', keepView ? 'toolbar' : 'landing');
        return;
      }

      lastPortrait = portrait;
      lastPortrait.colorMode = colorMode;
      syncLiveMode(colorMode);

      if (!portraitActive) enterPortraitMode();
      else keepToolbarVisible();

      renderer.load(portrait, { colorMode });
      setStatus(keepView ? 'Updated ✓' : '', keepView ? 'toolbar' : 'landing');
      if (keepView) {
        setTimeout(() => {
          if (toolbarStatus && toolbarStatus.textContent === 'Updated ✓') {
            setStatus('', 'toolbar');
          }
        }, 1200);
      }
    } catch (err) {
      if (token !== rebuildToken) return;
      console.error(err);
      setStatus(keepView ? 'Update failed' : 'Failed.', keepView ? 'toolbar' : 'landing');
    } finally {
      if (token === rebuildToken) {
        setBusy(false);
        keepToolbarVisible();
      }
    }
  }

  function uploadPhotoToBlob(file) {
    const name = encodeURIComponent(file.name || 'photo.jpg');
    const type = file.type || 'application/octet-stream';
    fetch(`/api/app/upload?filename=${name}`, {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': type },
    }).catch((err) => {
      console.warn('Photo backup upload failed', err);
    });
  }

  async function processFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatus('Please choose an image (JPG, PNG, WEBP).', 'landing');
      return;
    }
    lastFile = file;
    uploadPhotoToBlob(file);
    await buildPortrait({ keepView: portraitActive });
  }

  async function loadDemo() {
    if (converting) return;
    setBusy(true);
    setStatus('Loading demo…', portraitActive ? 'toolbar' : 'landing');
    try {
      if (!window.PORTRAIT_DATA) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = '/portrait-data.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Demo missing'));
          document.head.appendChild(script);
        });
      }
      lastFile = null;
      lastPortrait = window.PORTRAIT_DATA;
      const colorMode = currentMode();
      syncLiveMode(colorMode);
      enterPortraitMode();
      renderer.load(window.PORTRAIT_DATA, { colorMode });
      setStatus('', 'toolbar');
    } catch (err) {
      console.error(err);
      setStatus('Demo failed.', portraitActive ? 'toolbar' : 'landing');
    } finally {
      setBusy(false);
      keepToolbarVisible();
    }
  }

  function scheduleDensityRebuild() {
    densityValue.textContent = densityInput.value;
    if (!portraitActive || !lastFile) return;
    keepToolbarVisible();
    setStatus('Density ' + densityInput.value + ' — release to apply', 'toolbar');
    window.clearTimeout(densityTimer);
    densityTimer = window.setTimeout(() => {
      buildPortrait({ keepView: true });
    }, 280);
  }

  function openPicker() {
    fileInput.click();
  }

  browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPicker();
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) processFile(file);
    fileInput.value = '';
  });

  demoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    loadDemo();
  });
  newBtn.addEventListener('click', () => showUpload());

  densityInput.addEventListener('pointerdown', (e) => e.stopPropagation());
  densityInput.addEventListener('click', (e) => e.stopPropagation());
  densityInput.addEventListener('input', scheduleDensityRebuild);
  densityInput.addEventListener('change', () => {
    densityValue.textContent = densityInput.value;
    if (!portraitActive) return;
    if (!lastFile) {
      setStatus('Density applies to uploaded photos', 'toolbar');
      return;
    }
    window.clearTimeout(densityTimer);
    buildPortrait({ keepView: true });
  });

  invertToggle.addEventListener('change', () => {
    if (!portraitActive) return;
    if (!lastFile) {
      setStatus('Invert applies to uploaded photos', 'toolbar');
      return;
    }
    buildPortrait({ keepView: true });
  });

  document.querySelectorAll('input[name="color-mode"]').forEach((input) => {
    input.addEventListener('change', () => syncLiveMode(input.value));
  });

  document.querySelectorAll('input[name="live-color-mode"]').forEach((input) => {
    input.addEventListener('change', () => {
      syncLiveMode(input.value);
      if (!portraitActive || !lastPortrait) return;
      keepToolbarVisible();
      if (lastFile) {
        buildPortrait({ keepView: true });
        return;
      }
      renderer.setColorMode(input.value);
      renderer.load(lastPortrait, { colorMode: input.value });
      setStatus(input.value === 'color' ? 'Color mode' : 'Mono mode', 'toolbar');
      setTimeout(() => setStatus('', 'toolbar'), 1000);
    });
  });

  downloadPngBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    exportFramed('png');
  });
  downloadJpgBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    exportFramed('jpg');
  });
  downloadTxtBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!lastPortrait || converting) return;
    const text = window.AsciiConverter.toPlainText(lastPortrait);
    downloadBlob('living-ascii-portrait.txt', new Blob([text], { type: 'text/plain' }));
    setStatus('TXT downloaded ✓', 'toolbar');
    setTimeout(() => setStatus('', 'toolbar'), 1200);
  });

  ['dragenter', 'dragover'].forEach((type) => {
    window.addEventListener(type, (e) => {
      e.preventDefault();
      if (!portraitActive && dropLayer) dropLayer.classList.add('is-dragover');
    });
  });

  window.addEventListener('dragleave', (e) => {
    if (e.target === document || e.relatedTarget === null) {
      if (dropLayer) dropLayer.classList.remove('is-dragover');
    }
  });

  window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (dropLayer) dropLayer.classList.remove('is-dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (portraitActive) {
      processFile(file);
      return;
    }
    processFile(file);
  });

  densityValue.textContent = densityInput.value;
  downloadPngBtn.disabled = true;
  downloadJpgBtn.disabled = true;
  downloadTxtBtn.disabled = true;

  function bootScene() {
    if (scene || !bg3d || !window.createScene3D || !window.THREE) return;
    scene = window.createScene3D(bg3d);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootScene);
  } else {
    bootScene();
  }
  window.addEventListener('load', bootScene);

  if (typeof animate === 'function') {
    landing.style.opacity = '0';
    animate(landing, { opacity: 1, y: [14, 0] }, { duration: 0.55, easing: [0.22, 1, 0.36, 1] });
  }

  if (window.location.hash === '#demo') {
    loadDemo();
  }
})();
