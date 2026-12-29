import * as THREE from 'three';
import { $ } from './ui.js';

async function fetchAsset(url, onProgress) {
  if (location.protocol === 'file:') throw new Error('Open the game from a web address (GitHub Pages or a local server), not as a file');
  /* keep car files on the phone, so changing cars does not download them again */
  let store = null, res = null;
  try { store = await caches.open('frostline-cars'); res = await store.match(url); } catch (_) { }
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`Missing file ${url} (error ${res.status})`);
    store?.put(url, res.clone()).catch(() => { });
  }
  const total = +res.headers.get('content-length') || 0, reader = res.body.getReader(), chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length; onProgress(got, total);
  }
  const data = new Blob(chunks), head = new Uint8Array(await data.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) return new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return data.arrayBuffer();
}
function createLoadingScreen() {
  const el = document.createElement('div'), text = document.createElement('p'), bar = document.createElement('progress');
  el.style.cssText = 'position:fixed;inset:0;z-index:99;background:#0d1520;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center';
  bar.max = 1; el.append(text, bar); document.body.append(el);
  return {
    progress(got, total) {
      if (total) bar.value = Math.min(1, got / total);
      text.textContent = `Loading car: ${(got / 1048576).toFixed(1)} MB`;
    },
    fail(message) {
      text.textContent = message; bar.remove();
      const b = document.createElement('button'); b.textContent = 'Continue without the car model'; b.onclick = () => el.remove(); el.append(b);
    },
    done() { el.remove(); }
  };
}

export { fetchAsset, createLoadingScreen };
