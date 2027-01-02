/*
 * Campaign debug mode (playtesting). Hidden unless the page is opened with ?debug=1.
 * The password is checked on the server (/api/campaign/debug/grant); nothing secret lives here.
 * Each button jumps the current run to the moment that story beat is ready to play.
 */
(function () {
  'use strict';
  if (!/[?&]debug=1\b/.test(location.search)) return;

  var JUMPS = [
    ['Act 1', [
      ['levels', 'Every Siegeling to level 10 (to try evolving)'],
      ['legendaries', 'Open the four Legendary fights'],
      ['sigils', 'Knight sends you off as a squire'],
      ['squire', 'Outer Knight takes you as squire'],
      ['trials', 'Start the Outer trials'],
      ['ceremony', 'Knighting ceremony and Cosmosis attack']
    ]],
    ['Act 2', [
      ['act1', 'Start Act 2'],
      ['elder', 'Start the Elder Trials'],
      ['elders', 'Final battle of the twelve Lords'],
      ['lords', 'Fight Iternity'],
      ['iternity', 'Hunt Cosmosis'],
      ['cosmosis', 'Cosmosis and the rival']
    ]]
  ];

  function runToken() {
    try { return localStorage.getItem('sieglingsCampaignToken'); } catch (e) { return null; }
  }

  function buttonStyle() {
    return 'display:block;width:100%;margin:4px 0;padding:7px;border-radius:6px;text-align:left';
  }

  function build() {
    var box = document.createElement('div');
    box.className = 'cm-debug';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Campaign debug mode');
    // Right edge, mid-screen: the party cards, the map objective, and the walking dock all sit elsewhere.
    box.style.cssText = 'position:fixed;right:8px;top:46%;z-index:9999;' +
      'max-width:min(340px,calc(100vw - 16px));background:rgba(11,16,32,.94);color:#f4f1e8;border:1px solid #c9a14a;' +
      'border-radius:10px;padding:10px;font:13px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)';
    var html = '<button type="button" data-act="toggle" style="all:unset;cursor:pointer;font-weight:600">Debug ▸</button>' +
      '<div data-body hidden style="margin-top:8px">' +
      '<label style="display:block;margin-bottom:6px">Password<br>' +
      '<input type="password" autocomplete="off" data-pw style="width:100%;box-sizing:border-box;padding:6px;border-radius:6px;border:1px solid #555;background:#141a2e;color:inherit"></label>' +
      '<p style="margin:0 0 6px;opacity:.85">Jump to the moment a beat is ready. A later save can jump back.</p>';
    JUMPS.forEach(function (group) {
      html += '<div style="margin:8px 0 2px;font-weight:600;color:#c9a14a">' + group[0] + '</div>';
      group[1].forEach(function (jump) {
        html += '<button type="button" data-grant="' + jump[0] + '" style="' + buttonStyle() + '">' + jump[1] + '</button>';
      });
    });
    html += '<div data-msg aria-live="polite" style="margin-top:6px;min-height:1em"></div></div>';
    box.innerHTML = html;
    document.body.appendChild(box);

    var body = box.querySelector('[data-body]');
    var msg = box.querySelector('[data-msg]');
    var pw = box.querySelector('[data-pw]');
    try { pw.value = sessionStorage.getItem('sieglingsCampaignDebugPw') || ''; } catch (e) {}
    var toggle = box.querySelector('[data-act="toggle"]');
    function place(open) {
      if (open) {
        box.style.top = 'calc(58px + env(safe-area-inset-top,0px))';
        box.style.bottom = 'calc(84px + env(safe-area-inset-bottom,0px))';
        box.style.left = '8px';
        box.style.right = '8px';
        box.style.maxHeight = 'none';
        box.style.overflow = 'auto';
      } else {
        box.style.top = '46%';
        box.style.bottom = 'auto';
        box.style.left = 'auto';
        box.style.right = '8px';
        box.style.overflow = 'visible';
      }
    }
    place(false);
    toggle.addEventListener('click', function () {
      body.hidden = !body.hidden;
      this.textContent = body.hidden ? 'Debug ▸' : 'Debug ▾';
      place(!body.hidden);
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-grant]'), function (btn) {
      btn.addEventListener('click', function () {
        var token = runToken();
        if (!token) { msg.textContent = 'Start a campaign run first.'; return; }
        var password = pw.value;
        msg.textContent = 'Working…';
        fetch('/api/campaign/debug/grant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Campaign-Token': token },
          body: JSON.stringify({ password: password, grant: btn.getAttribute('data-grant') })
        }).then(function (r) { return r.json(); }).then(function (data) {
          if (data && data.error) { msg.textContent = data.error; return; }
          try { sessionStorage.setItem('sieglingsCampaignDebugPw', password); } catch (e) {}
          msg.textContent = (data && data.lastMessage) || 'Done.';
          setTimeout(function () { location.reload(); }, 900);
        }).catch(function () { msg.textContent = 'Could not reach the server.'; });
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
