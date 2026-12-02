/* Unlocks private booking details encrypted in js/secrets.enc.js */
(function () {
  'use strict';
  var STORE = 'trip-unlock-key-v1';
  var S = window.TRIP_SECRETS;
  var slots = document.querySelectorAll('[data-secret]');
  if (!slots.length) return;

  function b64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function toB64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
  function load() { try { return localStorage.getItem(STORE); } catch (e) { return null; } }
  function save(v) { try { v ? localStorage.setItem(STORE, v) : localStorage.removeItem(STORE); } catch (e) {} }

  async function decryptWith(rawB64) {
    var key = await crypto.subtle.importKey('raw', b64(rawB64), 'AES-GCM', false, ['decrypt']);
    var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(S.iv) }, key, b64(S.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async function deriveRaw(pass) {
    var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(S.salt), iterations: S.iter }, base, 256);
    return toB64(bits);
  }

  function fill(data) {
    slots.forEach(function (el) {
      var v = data[el.getAttribute('data-secret')];
      if (v == null) return;
      if (el.hasAttribute('data-secret-tel')) {
        el.innerHTML = '';
        var a = document.createElement('a');
        a.href = 'tel:' + v.replace(/[^+\d]/g, '');
        a.textContent = v;
        el.appendChild(a);
      } else {
        el.textContent = v;
      }
      el.classList.add('unlocked');
    });
  }
  function relock() {
    slots.forEach(function (el) { el.textContent = '🔒'; el.classList.remove('unlocked'); });
  }

  // UI bar
  var bar = document.createElement('div');
  bar.className = 'unlock-bar';
  var anchor = document.querySelector('#bookings .bookings') || slots[0].closest('section');
  anchor.parentNode.insertBefore(bar, anchor);

  function showLocked(msg) {
    bar.innerHTML =
      '<form class="unlock-form"><span class="unlock-label">🔒 Confirmation numbers &amp; private details are locked</span>' +
      '<input type="password" class="unlock-input" placeholder="6-digit PIN" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="6-digit PIN">' +
      '<button type="submit" class="unlock-btn">Unlock</button>' +
      '<span class="unlock-msg" role="status">' + (msg || '') + '</span></form>';
    bar.querySelector('form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var input = bar.querySelector('input');
      var btn = bar.querySelector('button');
      btn.disabled = true; btn.textContent = 'Unlocking…';
      try {
        var raw = await deriveRaw(input.value);
        fill(await decryptWith(raw));
        save(raw);
        showUnlocked();
      } catch (err) {
        showLocked('Wrong PIN — try again');
      }
    });
  }
  function showUnlocked() {
    bar.innerHTML = '<span class="unlock-label">🔓 Details unlocked on this device</span><button type="button" class="unlock-btn ghost">Lock</button>';
    bar.querySelector('button').addEventListener('click', function () { save(null); relock(); showLocked(); });
  }

  if (!S || !window.crypto || !crypto.subtle) { bar.innerHTML = '<span class="unlock-label">🔒 Private details unavailable in this browser</span>'; return; }
  var cached = load();
  if (cached) {
    decryptWith(cached).then(function (d) { fill(d); showUnlocked(); })
      .catch(function () { save(null); showLocked(); });
  } else {
    showLocked();
  }
})();
