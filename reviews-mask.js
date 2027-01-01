(function () {
  function anonymizeName(raw) {
    if (!raw) return raw;
    var parts = raw.trim().split(/\s+/);
    if (parts.length < 2) return raw; // když je jen jedno slovo, neměníme
    var first = parts[0];
    var last = parts[parts.length - 1];
    var initial = last.charAt(0).toUpperCase();
    return first + ' ' + initial + '.';
  }

  function maskAll() {
    var nodes = document.querySelectorAll('.vote-name');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.dataset && el.dataset.maskedName === '1') continue;
      var original = (el.innerText || el.textContent || '').trim();
      if (!original) continue;
      var masked = anonymizeName(original);
      if (masked && masked !== original) {
        el.innerText = masked;
        if (el.dataset) el.dataset.maskedName = '1';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maskAll);
  } else {
    maskAll();
  }

  // Sledujeme změny na stránce (kdyby recenze naskakovaly dynamicky)
  var observer = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.addedNodes && m.addedNodes.length) {
        maskAll();
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();

// Úvodní text nad hodnocením obchodu (jen první strana /hodnoceni-obchodu/)
(function () {
  function addIntro() {
    if (!/^\/hodnoceni-obchodu\/?$/.test(location.pathname)) return;
    if (document.getElementById('sc-reviews-intro')) return;
    var wrap = document.getElementById('ratingWrapper');
    if (!wrap) return;
    var box = document.createElement('div');
    box.id = 'sc-reviews-intro';
    box.style.cssText = 'margin:0 0 24px;padding:18px 20px;background:#f3faf5;border:1px solid #d5ecdc;border-left:5px solid #2a7d46;border-radius:10px;color:#1c2b23;font-size:16px;line-height:1.6;text-align:left;';
    box.innerHTML =
      '<h2 style="margin:0 0 8px;padding:0;color:#2a7d46;font-size:22px;line-height:1.3;font-weight:bold;text-align:left;">Hvězdičky si nedáváme. Dáváte je vy.</h2>' +
      '<p style="margin:0 0 8px;">Po objednávce se tě zeptáme, jak jsi byl spokojený, a hodnocení můžeš přidat i přímo tady. S objednávkami ho neporovnáváme. Ze jména ukazujeme jen křestní a první písmeno příjmení, ať máš soukromí.</p>' +
      '<p style="margin:0;">Čteme všechno, pochvaly i výtky. Díky, že jsi s námi.</p>';
    wrap.parentNode.insertBefore(box, wrap);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addIntro);
  } else {
    addIntro();
  }
})();
