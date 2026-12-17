/* All signup surfaces render the live, server-validated lineup. */
(function () {
  'use strict';

  var endpoint = '/api/auth/signup-choices';
  var pending;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function safeArt(value) {
    value = String(value || '');
    return /^\/(?!\/)[^\s\\]+$/.test(value) || /^https:\/\/[^\s\\]+$/i.test(value) ? value : '';
  }

  function markup(selected, disabled) {
    // Markup is generated before its caller inserts it. A microtask paints
    // each newly mounted registration picker without touching login screens.
    Promise.resolve().then(function () {
      document.querySelectorAll('[data-starter-picker][data-load="pending"]').forEach(load);
    });
    return '<fieldset class="starter-knight-picker" data-starter-picker data-load="pending" data-selected="' +
      escapeHtml(selected) + '"' + (disabled ? ' disabled' : '') + '>' +
      '<legend>Choose your starter SiegeKnight <span>Required</span></legend>' +
      '<p>One knight joins your collection. You can unlock the others as you play.</p>' +
      '<div class="starter-knight-options"><p class="starter-knight-status" role="status">Loading signup choices…</p></div></fieldset>';
  }

  function fetchChoices() {
    if (!pending) {
      pending = fetch(endpoint, { cache: 'no-store', headers: { Accept: 'application/json' } }).then(function (response) {
        return response.json().then(function (body) {
          if (!response.ok || !Array.isArray(body.choices) || !body.choices.length || body.choices.length > 4) {
            throw new Error('Signup choices are unavailable.');
          }
          return body.choices;
        });
      }).finally(function () { pending = null; });
    }
    return pending;
  }

  function load(fieldset) {
    var options = fieldset.querySelector('.starter-knight-options');
    var priorChoice = selected(fieldset.parentElement) || fieldset.dataset.selected;
    fieldset.dataset.load = 'loading';
    options.innerHTML = '<p class="starter-knight-status" role="status">Loading signup choices…</p>';
    fetchChoices().then(function (choices) {
      if (!fieldset.isConnected) return;
      options.innerHTML = choices.map(function (knight) {
        var element = String(knight.element || 'NEUTRAL').toLowerCase();
        var name = escapeHtml(knight.name || knight.id);
        var art = safeArt(knight.artUrl);
        return '<label class="starter-knight-option" data-element="' + escapeHtml(element) + '">' +
          '<input type="radio" name="starterKnightId" value="' + escapeHtml(knight.id) + '" required' +
          (knight.id === priorChoice ? ' checked' : '') + '>' +
          '<span class="starter-knight-tile"><span class="starter-knight-art">' +
            (art ? '<img src="' + escapeHtml(art) + '" alt="" decoding="async">' : '') +
            '<span class="starter-knight-check" aria-hidden="true">✓</span></span>' +
          '<strong>' + name + '</strong><small>' + escapeHtml(element.charAt(0).toUpperCase() + element.slice(1)) + '</small>' +
          '</span></label>';
      }).join('');
      fieldset.dataset.load = 'ready';
    }).catch(function () {
      if (!fieldset.isConnected) return;
      fieldset.dataset.load = 'failed';
      options.innerHTML = '<p class="starter-knight-status" role="status">Signup choices could not load. ' +
        '<button type="button">Try again</button></p>';
      options.querySelector('button').addEventListener('click', function () { load(fieldset); });
    });
  }

  function selected(scope) {
    var value = scope && scope.querySelector('[data-starter-picker] input:checked');
    return value ? value.value : '';
  }

  function focus(scope) {
    var option = scope && scope.querySelector('[data-starter-picker] input:checked, [data-starter-picker] input, [data-starter-picker] button');
    if (option) option.focus();
  }

  function refreshAfterError(scope, message) {
    if (/current signup lineup/i.test(message || '')) {
      var picker = scope && scope.querySelector('[data-starter-picker]');
      if (picker) load(picker);
    }
  }

  window.StarterKnightPicker = { markup: markup, selected: selected, focus: focus, refreshAfterError: refreshAfterError };
})();
