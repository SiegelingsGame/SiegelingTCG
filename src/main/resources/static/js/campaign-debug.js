/*
 * Campaign debug mode (playtesting). Hidden unless the page is opened with ?debug=1.
 * The password is checked on the server (/api/campaign/debug/grant); nothing secret lives here.
 */
(function () {
  'use strict';
  if (!/[?&]debug=1\b/.test(location.search)) return;

  function runToken() {
    try { return localStorage.getItem('sieglingsCampaignToken'); } catch (e) { return null; }
  }

  function build() {
    var box = document.createElement('div');
    box.className = 'cm-debug';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Campaign debug mode');
    box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;max-width:min(320px,calc(100vw - 16px));' +
      'background:rgba(11,16,32,.94);color:#f4f1e8;border:1px solid #c9a14a;border-radius:10px;padding:10px;' +
      'font:13px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)';
    box.innerHTML =
      '<button type="button" data-act="toggle" style="all:unset;cursor:pointer;font-weight:600">Debug ▸</button>' +
      '<div data-body hidden style="margin-top:8px">' +
      '<label style="display:block;margin-bottom:6px">Password<br>' +
      '<input type="password" autocomplete="off" data-pw style="width:100%;box-sizing:border-box;padding:6px;border-radius:6px;border:1px solid #555;background:#141a2e;color:inherit"></label>' +
      '<button type="button" data-grant="legendaries" style="display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px">Open all 4 Legendary fights</button>' +
      '<button type="button" data-grant="sigils" style="display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px">Grant all 4 Sigils</button>' +
      '<button type="button" data-grant="act1" style="display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px">Skip to the end of Act 1 (start Act 2)</button>' +
      '<button type="button" data-grant="elders" style="display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px">Skip the Elder Trials (start the Trial of Lords)</button>' +
      '<button type="button" data-grant="lords" style="display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px">Skip the twelve Lords (fight Iternity)</button>' +
      '<button type="button" data-grant="iternity" style="display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px">Skip Iternity (go after Cosmosis)</button>' +
      '<div data-msg aria-live="polite" style="margin-top:6px;min-height:1em"></div>' +
      '</div>';
    document.body.appendChild(box);

    var body = box.querySelector('[data-body]');
    var msg = box.querySelector('[data-msg]');
    box.querySelector('[data-act="toggle"]').addEventListener('click', function () {
      body.hidden = !body.hidden;
      this.textContent = body.hidden ? 'Debug ▸' : 'Debug ▾';
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-grant]'), function (btn) {
      btn.addEventListener('click', function () {
        var token = runToken();
        if (!token) { msg.textContent = 'Start a campaign run first.'; return; }
        var pw = box.querySelector('[data-pw]').value;
        msg.textContent = 'Working…';
        fetch('/api/campaign/debug/grant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Campaign-Token': token },
          body: JSON.stringify({ password: pw, grant: btn.getAttribute('data-grant') })
        }).then(function (r) { return r.json(); }).then(function (data) {
          if (data && data.error) { msg.textContent = data.error; return; }
          msg.textContent = (data && data.lastMessage) || 'Done.';
          setTimeout(function () { location.reload(); }, 900);
        }).catch(function () { msg.textContent = 'Could not reach the server.'; });
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
