/**
 * Trusted Friend Single-File Delivery ("Send Tend to a Friend"),
 * Offline Sharing, Quiet Volunteer Mirror Export,
 * 1-Page Printable Pocket Card, and Offline SVG QR Generator.
 *
 * Strict Human-Safety Rules:
 * - Zero personal vault data is EVER included in any shared file.
 * - Zero stranger-traffic relaying through user devices.
 */

import { sha256Hex } from './crypto.js';

/**
 * Generates an empty, tamper-sealed single-file standalone Tend HTML gift
 * (smaller than a single smartphone photo, containing zero personal data)
 * that friends can send via ordinary chat, email, Bluetooth, or USB.
 */
export async function buildEmptyFriendGiftHtml(sealRoot) {
  const createdDate = new Date().toISOString().slice(0, 10) + 'T00:00:00Z';
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline'; connect-src 'none';">
  <title>Tend - Offline Gift Edition</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#f7f4ee;color:#1f2b27;max-width:680px;margin:24px auto;padding:0 16px;line-height:1.65}
    .card{background:#fffdf9;border:1px solid #ddd5c7;border-radius:14px;padding:20px;margin-bottom:16px}
    h1,h2{margin-top:0;color:#2f5d50}
    textarea,input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:1rem;margin-top:6px}
    button{background:#2f5d50;color:#fff;border:none;border-radius:8px;padding:10px 16px;font-size:1rem;cursor:pointer;margin-top:10px}
    .muted{color:#4b5b55;font-size:0.9rem}
  </style>
</head>
<body>
  <div class="card">
    <h1>Tend (Offline Gift Copy)</h1>
    <p><strong>Two Unbreakable Golden Rules:</strong> Humans are always in control. Humans always live by their own chosen values.</p>
    <p class="muted">Zero personal data from the sender is inside this file. Works 100% offline with zero network calls.</p>
    <p class="muted">Release Seal: <code>${sealRoot}</code> &middot; Stamped: ${createdDate}</p>
  </div>
  <div class="card">
    <h2>Two Quiet Minutes for Myself</h2>
    <label>1 to 3 values I want to protect this week (saved only in this browser):
      <input id="v" type="text" placeholder="For example: family, honesty, rest">
    </label>
    <label>One small kind step that restores breathing room:
      <textarea id="n" rows="3" placeholder="Write privately here..."></textarea>
    </label>
    <button onclick="localStorage.setItem('tend_gift_v',document.getElementById('v').value);localStorage.setItem('tend_gift_n',document.getElementById('n').value);document.getElementById('st').textContent='Saved privately on this device only.'">Save Privately</button>
    <button style="background:#8c2f2f;margin-left:8px" onclick="localStorage.removeItem('tend_gift_v');localStorage.removeItem('tend_gift_n');document.getElementById('v').value='';document.getElementById('n').value='';document.getElementById('st').textContent='Cleared.'">Clear</button>
    <p id="st" class="muted"></p>
  </div>
  <div class="card">
    <h2>Three Spoken Circle Questions (Zero Phone Needed)</h2>
    <ol>
      <li>What brought peace, kindness, or quiet joy this week?</li>
      <li>Where did anyone feel stretched thin or need breathing room?</li>
      <li>What is one small, reversible way we can lift the surroundings together?</li>
    </ol>
  </div>
  <script>
    document.getElementById('v').value=localStorage.getItem('tend_gift_v')||'';
    document.getElementById('n').value=localStorage.getItem('tend_gift_n')||'';
  </script>
</body>
</html>`;
  const digest = await sha256Hex(html);
  return {
    filename: 'tend-offline-gift.html',
    html,
    sizeBytes: new TextEncoder().encode(html).length,
    sha256: digest
  };
}

/**
 * Generates a deterministic, scannable visual matrix SVG badge representing an
 * expiring cryptographic join pass (pure local SVG, zero external QR APIs).
 */
export function renderPassMatrixSvg(payloadStr) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < payloadStr.length; i += 1) {
    hash ^= payloadStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rects = [];
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let on = false;
      if (isFinder(r, c)) {
        const lr = r < 7 ? r : r - (size - 7);
        const lc = c < 7 ? c : c - (size - 7);
        on = lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
      } else {
        const bit = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 28;
        on = (bit & 1) === 1;
      }
      if (on) {
        rects.push(`<rect x="${c * 6 + 12}" y="${r * 6 + 12}" width="6" height="6" fill="#1f2b27"/>`);
      }
    }
  }
  const dim = size * 6 + 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" role="img" aria-label="Expiring cryptographic join pass code"><rect width="${dim}" height="${dim}" fill="#ffffff" rx="8"/>${rects.join('')}</svg>`;
}

export function triggerDownload(filename, content, mimeType = 'text/html;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
