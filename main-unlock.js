(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const payload = JSON.parse($('#payload').textContent);
  const bytes = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
  let busy = false;
  let encryptedPromise = null;

  function download() {
    if (encryptedPromise) return encryptedPromise;
    encryptedPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      try {
        const response = await fetch(new URL(payload.url, location.href), {signal: controller.signal});
        if (!response.ok) throw new Error('download');
        let result;
        if (response.body && response.body.getReader) {
          const reader = response.body.getReader();
          const chunks = [];
          let length = 0;
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            chunks.push(chunk.value);
            length += chunk.value.length;
            $('#submit').textContent = '正在加载手册 ' + Math.min(100, Math.round(length / payload.byteLength * 100)) + '%';
          }
          result = new Uint8Array(length);
          let offset = 0;
          for (const chunk of chunks) {
            result.set(chunk, offset);
            offset += chunk.length;
          }
        } else result = new Uint8Array(await response.arrayBuffer());
        if (result.length !== payload.byteLength) throw new Error('download');
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', result)), value => value.toString(16).padStart(2, '0')).join('');
        if (digest !== payload.sha256) throw new Error('download');
        return result;
      } finally { clearTimeout(timer); }
    })().catch(error => { encryptedPromise = null; throw error; });
    return encryptedPromise;
  }

  async function decompress(clear) {
    if (typeof DecompressionStream === 'function') {
      const stream = new Blob([clear]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (!window.fflate) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timer = setTimeout(() => reject(new Error('decoder')), 30000);
        script.src = new URL('vendor/fflate.min.js?v=0.8.2', location.href).href;
        script.onload = () => { clearTimeout(timer); resolve(); };
        script.onerror = () => { clearTimeout(timer); reject(new Error('decoder')); };
        document.head.append(script);
      });
    }
    return window.fflate.gunzipSync(new Uint8Array(clear));
  }

  $('#show').addEventListener('click', () => {
    const input = $('#password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $('#show').textContent = show ? '隐藏' : '显示';
    $('#show').setAttribute('aria-pressed', String(show));
  });

  $('#unlock').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const code = $('#password').value.normalize('NFKC').trim();
    if (!code) { $('#message').textContent = '请输入访问密码。'; return; }
    busy = true;
    const button = $('#submit');
    const message = $('#message');
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = '正在打开…';
    message.textContent = '';
    let phase = 'browser';
    try {
      if (!crypto.subtle) throw new Error('unsupported');
      phase = 'download';
      const encrypted = await download();
      button.textContent = '正在打开…';
      phase = 'key';
      const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: bytes(payload.salt), iterations: payload.iterations, hash: 'SHA-256'}, material, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
      phase = 'password';
      const compressed = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(payload.nonce)}, key, encrypted);
      phase = 'open';
      const html = new TextDecoder().decode(await decompress(compressed));
      document.open();
      document.write(html);
      document.close();
    } catch (error) {
      message.textContent = phase === 'password' && error.name === 'OperationError'
        ? '密码不正确，请检查后重试。'
        : phase === 'download'
          ? '手册加载失败，请检查网络后重试。'
          : '浏览器未能打开手册，请刷新或使用最新版 Safari / Chrome，通过 HTTPS 地址重试。';
    } finally {
      busy = false;
      button.disabled = false;
      button.setAttribute('aria-busy', 'false');
      button.textContent = '打开手册';
    }
  });
  $('#submit').disabled = false;
  $('#submit').textContent = '打开手册';
  $('#show').disabled = false;
})();
