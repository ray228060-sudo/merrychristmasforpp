(() => {
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const status = document.querySelector('#offline-state');
  const retry = document.querySelector('#offline-retry');
  if (!(standalone || ios) || !status) return;
  status.hidden = false;
  if (!standalone) {
    status.textContent = '用 Safari 添加到主屏幕，再从桌面打开保存离线版。';
    return;
  }
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    status.textContent = '当前环境无法保存离线版。';
    return;
  }
  const simd = typeof WebAssembly !== 'undefined' && WebAssembly.validate(
    new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])
  );

  function send(worker, type, timeout) {
    return new Promise(resolve => {
      const channel = new MessageChannel();
      function complete(ok) {
        clearTimeout(timer);
        channel.port1.close();
        resolve(ok);
      }
      const timer = setTimeout(() => complete(false), timeout);
      channel.port1.onmessage = event => complete(event.data?.ok === true);
      worker.postMessage({type, simd}, [channel.port2]);
    });
  }

  function waitForActive(registration) {
    const worker = registration.installing || registration.waiting || registration.active;
    if (!worker) return navigator.serviceWorker.ready.then(ready => ready.active);
    if (worker.state === 'activated') return Promise.resolve(worker);
    return new Promise((resolve, reject) => {
      function stateChanged() {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return;
        worker.removeEventListener('statechange', stateChanged);
        if (worker.state === 'activated') resolve(worker);
        else if (registration.active?.state === 'activated') resolve(registration.active);
        else reject(new Error('Offline installation failed'));
      }
      worker.addEventListener('statechange', stateChanged);
      stateChanged();
    });
  }

  async function save() {
    let storyReady = false;
    retry.hidden = true;
    status.textContent = '正在保存信件、音乐和圣诞树…';
    try {
      const registration = await navigator.serviceWorker.register('./offline-sw.js', {updateViaCache: 'none'});
      const worker = await waitForActive(registration);
      storyReady = await send(worker, 'story-status', 4500);
      if (!storyReady) storyReady = await send(worker, 'save-story', 60000);
      if (!storyReady) throw new Error('Offline package unavailable');
      status.textContent = '已可离线打开。正在准备手势识别…';
      const gesturesReady = await send(worker, 'save-gesture', 90000);
      status.textContent = gesturesReady
        ? '已可离线打开，手势识别也已保存。'
        : '已可离线播放和触屏操作，手势资料尚未保存。';
      retry.hidden = gesturesReady;
      retry.textContent = '重试保存手势';
    } catch {
      status.textContent = storyReady ? '已可离线播放，手势资料尚未保存。' : '离线版还没保存，请联网重试。';
      retry.textContent = '重试保存';
      retry.hidden = false;
    }
  }
  retry.addEventListener('click', save);
  void save();
})();
