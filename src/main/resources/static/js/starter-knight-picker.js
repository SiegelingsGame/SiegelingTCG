/* One registration picker for the hub, landing tray and Arena. Native radios
   make each full-art card selectable by touch, Tab and arrow keys. */
(function () {
  'use strict';
  var knights = [
    ['glacia', 'Glacia', 'Ice', 'glacia-full-card.webp'],
    ['ser-airek', 'Ser Airek', 'Wind', 'ser-airek-full-card.webp'],
    ['pyla', 'Lady Pyla', 'Fire', 'lady-pyla-full-card.webp'],
    ['tweeg', 'Tweeg', 'Earth', 'tweeg-sproutmend-card-v2.webp']
  ];

  function markup(selected, disabled) {
    return '<fieldset class="starter-knight-picker" data-starter-picker' + (disabled ? ' disabled' : '') + '>' +
      '<legend>Choose your starter SiegeKnight <span>Required</span></legend>' +
      '<p>One knight joins your collection. You can unlock the others as you play.</p>' +
      '<div class="starter-knight-options">' + knights.map(function (k) {
        return '<label class="starter-knight-option" data-element="' + k[2].toLowerCase() + '">' +
          '<input type="radio" name="starterKnightId" value="' + k[0] + '" required' + (selected === k[0] ? ' checked' : '') + '>' +
          '<span class="starter-knight-tile">' +
            '<span class="starter-knight-art"><img src="/img/knights/' + k[3] + '" alt="" decoding="async">' +
              '<span class="starter-knight-check" aria-hidden="true">✓</span></span>' +
            '<strong>' + k[1] + '</strong><small>' + k[2] + '</small>' +
          '</span></label>';
      }).join('') + '</div></fieldset>';
  }

  function selected(scope) {
    var value = scope && scope.querySelector('[data-starter-picker] input:checked');
    return value && knights.some(function (k) { return k[0] === value.value; }) ? value.value : '';
  }

  function focus(scope) {
    var option = scope && scope.querySelector('[data-starter-picker] input:checked, [data-starter-picker] input');
    if (option) option.focus();
  }

  window.StarterKnightPicker = { markup: markup, selected: selected, focus: focus };
})();
