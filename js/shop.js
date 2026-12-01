(function () {
  var bar = document.getElementById("saleBar");
  var close = document.getElementById("saleBarClose");
  var buySel = "button.add-to-cart-button,button[data-testid='buttonAddToCart']";
  var sticky = null;
  var basePad = 0;

  function barH() {
    return bar && !bar.hidden && getComputedStyle(bar).display !== "none"
      ? Math.ceil(bar.getBoundingClientRect().height)
      : 0;
  }

  function layout() {
    if (!document.body) return;
    document.body.style.paddingBottom = basePad + barH() + "px";
    if (sticky) sticky.style.bottom = barH() + "px";
  }

  function vis(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0;
  }

  function up() {
    if (sticky) {
      var b = document.querySelector(buySel);
      sticky.classList.toggle(
        "sticky-atc--show",
        !!b && (scrollY || pageYOffset) > 150 && !vis(b)
      );
    }
    layout();
  }

  function unlazy() {
    document
      .querySelectorAll(".instagram-section img,.instagram-feed img,.instagram-grid img")
      .forEach(function (i) {
        var s = i.getAttribute("data-src") || i.getAttribute("data-lazy");
        var ss = i.getAttribute("data-srcset");
        if (ss && !i.srcset) i.srcset = ss.replace(/^http:\/\//, "https://");
        if (s && (!i.getAttribute("src") || i.src.indexOf("data:") === 0)) {
          i.src = s.replace(/^http:\/\//, "https://");
        }
      });
  }

  function initSticky() {
    var buy = document.querySelector(buySel);
    if (!buy || !document.querySelector(".product-detail,.p-detail,.p-detail-inner")) return;
    sticky = document.createElement("div");
    sticky.className = "sticky-atc";
    sticky.innerHTML =
      '<div class="sticky-atc__title"></div><button type="button" class="sticky-atc__btn">Přidat do košíku</button>';
    var t = document.querySelector(".product-detail h1,.p-detail__name,.p-detail-inner h1");
    sticky.querySelector(".sticky-atc__title").textContent = t
      ? t.textContent.trim()
      : "Produkt";
    sticky.querySelector("button").onclick = function () {
      var b = document.querySelector(buySel);
      if (b && !b.disabled) b.click();
    };
    document.body.appendChild(sticky);
    up();
  }

  /* recenze HP: 4 posledni, bez pruhu 4,9 */
  function hpRating() {
    if (!/in-index|id-1/.test(document.body.className)) return;
    function e(s) {
      return String(s || "").replace(/[&<>"]/g, function (ch) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch];
      });
    }
    function mask(n) {
      var p = String(n || "").trim().split(/\s+/);
      return p.length < 2 ? p[0] || "" : p[0] + " " + p[p.length - 1].charAt(0).toUpperCase() + ".";
    }
    fetch("/hodnoceni-obchodu/")
      .then(function (r) {
        return r.text();
      })
      .then(function (html) {
        var d = new DOMParser().parseFromString(html, "text/html");
        var a = [];
        var st = "★★★★★";
        d.querySelectorAll(".vote-wrap").forEach(function (v) {
          if (a.length >= 4 || v.closest(".admin-response")) return;
          var n = ((v.querySelector(".vote-name") || {}).innerText || "").trim();
          var t = ((v.querySelector(".vote-time") || {}).innerText || "").trim();
          var x = ((v.querySelector(".vote-content") || {}).innerText || "").trim();
          if (
            v.querySelectorAll(".vote-rating .star-on").length < 5 ||
            x.length < 24 ||
            /podvod|reklamuj|omlouvám/i.test(x) ||
            /administrátor/i.test(n)
          ) {
            return;
          }
          a.push({ n: mask(n), t: t, x: x });
        });
        if (!a.length) return;
        var b = document.createElement("div");
        b.className = "r";
        b.innerHTML =
          '<div class="r-l">' +
          a
            .map(function (i) {
              return (
                '<a class="r-c" href="/hodnoceni-obchodu/"><div class="r-nm">' +
                e(i.n) +
                '</div><div class="r-t">' +
                st +
                " · " +
                e(i.t) +
                '</div><p class="r-x">' +
                e(i.x) +
                "</p></a>"
              );
            })
            .join("") +
          "</div>";
        var after = document.querySelector(".benefitBanner.position--benefitHomepage");
        if (after && after.parentNode) after.parentNode.insertBefore(b, after.nextSibling);
      });
  }

  /* THC, Sativa, Indica z doplnkovych parametru na nahled */
  function geneBadges() {
    var KEY = "sc-genes-v1";
    var TTL = 6 * 60 * 60 * 1000;
    var MAX = 2;
    var mem = {};
    var inflight = {};
    var q = [];
    var running = 0;
    var io = null;

    try {
      mem = JSON.parse(localStorage.getItem(KEY) || "{}");
    } catch (e) {
      mem = {};
    }

    function save() {
      var keys = Object.keys(mem);
      if (keys.length > 400) {
        keys.sort(function (a, b) {
          return (mem[a].t || 0) - (mem[b].t || 0);
        });
        keys.slice(0, keys.length - 400).forEach(function (k) {
          delete mem[k];
        });
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(mem));
      } catch (e2) {}
    }

    function fresh(id) {
      var row = mem[id];
      if (!row || Date.now() - (row.t || 0) > TTL) {
        if (row) delete mem[id];
        return null;
      }
      return row;
    }

    function labelText(th) {
      var lab = th.querySelector(".row-header-label") || th;
      var clone = lab.cloneNode(true);
      clone.querySelectorAll(".show-tooltip, .row-header-label-colon").forEach(function (n) {
        n.remove();
      });
      return clone.textContent.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    }

    function readGenes(html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      var out = { thc: "", sativa: "", indica: "", t: Date.now() };
      var table = doc.querySelector(".extended-description table.detail-parameters");
      if (!table) return out;
      table.querySelectorAll("tr").forEach(function (tr) {
        var th = tr.querySelector("th");
        var td = tr.querySelector("td");
        if (!th || !td) return;
        var name = labelText(th);
        var val = td.textContent.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
        if (name === "thc") out.thc = val;
        else if (name === "sativa") out.sativa = val;
        else if (name === "indica") out.indica = val;
      });
      return out;
    }

    function paint(card, genes) {
      if (!card || card.getAttribute("data-sc-genes") === "1") return;
      var img = card.querySelector("a.image");
      card.setAttribute("data-sc-genes", "1");
      if (!img) return;
      var rows = [];
      if (genes.thc) rows.push("THC " + genes.thc);
      if (genes.sativa) rows.push("Sativa " + genes.sativa);
      if (genes.indica) rows.push("Indica " + genes.indica);
      if (!rows.length || img.querySelector(".sc-genes")) return;
      var box = document.createElement("div");
      box.className = "sc-genes";
      rows.forEach(function (text) {
        var s = document.createElement("span");
        s.textContent = text;
        box.appendChild(s);
      });
      img.appendChild(box);
    }

    function finish(id, genes) {
      document.querySelectorAll('.product [data-micro-product-id="' + id + '"]').forEach(function (card) {
        paint(card, genes);
      });
      delete inflight[id];
    }

    function pump() {
      while (running < MAX && q.length) {
        running++;
        load(q.shift()).then(function () {
          running--;
          pump();
        });
      }
    }

    function load(id) {
      var card = (inflight[id] || [])[0];
      var a = card && card.querySelector("a.image, a.name");
      if (!a || !a.pathname || a.pathname === "/") {
        finish(id, { thc: "", sativa: "", indica: "" });
        return Promise.resolve();
      }
      var ctrl = typeof AbortController === "function" ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctrl) ctrl.abort();
      }, 12000);
      return fetch(a.pathname, {
        credentials: "same-origin",
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) {
          if (!r.ok) throw new Error("status");
          return r.text();
        })
        .then(function (html) {
          var genes = readGenes(html);
          mem[id] = genes;
          save();
          finish(id, genes);
        })
        .catch(function () {
          (inflight[id] || []).forEach(function (c) {
            c.setAttribute("data-sc-genes", "e");
          });
          delete inflight[id];
        })
        .then(function () {
          clearTimeout(timer);
        });
    }

    function enqueue(card) {
      var id = card.getAttribute("data-micro-product-id");
      if (!id || card.getAttribute("data-sc-genes")) return;
      if (inflight[id]) {
        inflight[id].push(card);
        return;
      }
      inflight[id] = [card];
      q.push(id);
      pump();
    }

    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            io.unobserve(en.target);
            enqueue(en.target);
          });
        },
        { rootMargin: "300px" }
      );
    }

    function scan() {
      document.querySelectorAll(".product [data-micro-product-id]").forEach(function (card) {
        if (card.getAttribute("data-sc-genes")) return;
        var id = card.getAttribute("data-micro-product-id");
        var hit = fresh(id);
        if (hit) {
          paint(card, hit);
          return;
        }
        if (io) io.observe(card);
        else enqueue(card);
      });
    }

    scan();
    if (document.body && "MutationObserver" in window) {
      var timer = 0;
      new MutationObserver(function () {
        clearTimeout(timer);
        timer = setTimeout(scan, 200);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  function init() {
    basePad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    bar = document.getElementById("saleBar");
    close = document.getElementById("saleBarClose");
    if (close) {
      close.onclick = function () {
        bar.hidden = true;
        layout();
      };
    }
    initSticky();
    unlazy();
    hpRating();
    geneBadges();
    layout();
    addEventListener("scroll", up, { passive: true });
    addEventListener("resize", up, { passive: true });
    addEventListener("load", function () {
      unlazy();
      layout();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* TAWK.TO – načíst až po první interakci, nejpozději 5 s po načtení stránky (T5, rychlost) */
  window.Tawk_API = window.Tawk_API || {};
  window.Tawk_API.customStyle = {
    visibility: {
      mobile: { position: "br", xOffset: 8, yOffset: 72 },
      desktop: { position: "br", xOffset: 16, yOffset: 16 }
    }
  };
  var tawkLoaded = false;
  var tawkEvents = ["pointerdown", "keydown", "scroll", "touchstart"];
  function loadTawk() {
    if (tawkLoaded) return;
    tawkLoaded = true;
    tawkEvents.forEach(function (ev) {
      window.removeEventListener(ev, loadTawk, { passive: true });
    });
    window.Tawk_LoadStart = new Date();
    var s1 = document.createElement("script");
    var s0 = document.getElementsByTagName("script")[0];
    s1.async = true;
    s1.src = "https://embed.tawk.to/6adb3a17464c67347245fbf1/1k5k5lrb1";
    s1.charset = "UTF-8";
    s1.setAttribute("crossorigin", "*");
    s0.parentNode.insertBefore(s1, s0);
  }
  tawkEvents.forEach(function (ev) {
    window.addEventListener(ev, loadTawk, { passive: true });
  });
  function tawkTimer() { setTimeout(loadTawk, 5000); }
  if (document.readyState === "complete") {
    tawkTimer();
  } else {
    window.addEventListener("load", tawkTimer);
  }
})();

/* Oprava překlepů ve vyhledávání – SEMENACANNABIS.CZ
   Shoptet neumí synonyma ani překlepy. Skript opraví známé překlepy:
   1) při odeslání hledání (formulář s polem "string") ještě před odesláním,
   2) na stránce /vyhledavani/ (odkazy zvenku, historie) přesměruje na opravený dotaz.
   Na stránce výsledků ukáže řádek „Hledal jsi „…“, ukazujeme výsledky pro „…““.
   Slovník doplňovat podle Statistiky › Hledání na webu (dotazy s 0 výsledky).
   Navíc: slovo, které není mezi slovy našich produktů/kategorií (VOCAB), se nahradí
   nejbližším slovem (1 překlep u 5–7 písmen, 2 u 8+), např. vhite widov → white widow. */
(function () {
  "use strict";

  // [překlep (regulární výraz na celé slovo), správný tvar]
  var RULES = [
    [/\bwhitewidow\b/g, "white widow"],
    [/\bwhite (window|vidow|widdow|wido|widov)\b/g, "white widow"],
    [/\bjackherer\b/g, "jack herer"],
    [/\b(herrer|hererr|herrerr)\b/g, "herer"],
    [/\b(amnezia|amnesie|amnezie|amnezia)\b/g, "amnesia"],
    [/\bgorila\b/g, "gorilla"],
    [/\b(nothern|northen|nortern|nothen)\b/g, "northern"],
    [/\bnorthern light\b/g, "northern lights"],
    [/\b(kritikal|kritical|kritikl|critikal)\b/g, "critical"],
    [/\b(bluberry|blueberi|blubery|bluebery|bluberi)\b/g, "blueberry"],
    [/\bgelatto\b/g, "gelato"],
    [/\b(zkitlez|zkittles|skittles|skittlez|zkitles)\b/g, "zkittlez"],
    [/\btropikana\b/g, "tropicana"],
    [/\bsherbert\b/g, "sherbet"],
    [/\b(runts|rantz|rants)\b/g, "runtz"],
    [/\b(chese|chesse)\b/g, "cheese"],
    [/\bauto ?flover\b/g, "autoflower"],
    [/\bauto flower\b/g, "autoflower"],
    [/\brychlo ?kvetouci\b/g, "rychlekvetouci"],
    [/\bfast ?budz\b/g, "fastbuds"],
    [/\b(barnys|barnes)\b/g, "barneys"],
    [/\bdutch pasion\b/g, "dutch passion"]
  ];

  // Slova z adres našich produktů a kategorií (seřazená podle četnosti). Slovo, které tu je, se nikdy nemění.
  var VOCAB = "seeds semena sweet znacka royal barneys queen green house sensi passion dutch genetics kannabia white delicious vyprodej vision seedsman feminizovana konopi super purple cookies skunk blimburn critical paradise ganja samonakvetaci lemon ripper farmer buddha ethos gelato amnesia seedstockers nirvana gorilla exotic widow punch cheese diesel cannabis cream dream anesia version northern label kalashnikov candy advanced original banana research ministry zkittlez black strawberry autoflowering runtz strains tyson humboldt blueberry sativa organisation triko silent sherbet herer orange wedding poison lights doctor cherry spectrum light female rychlekvetouci philosopher mimosa genetiky flowering early berry vysokym silver mango konopny kapky feminizovane choice skywalker semen scout mintz marihuany mandarine feminized caramel bubba bruce baleni pineapple obsahem juice durban russian power peyote outdoor novinky medical indoor indica crystal collection banner ultra toxic sunset sugar somango pokus papirky hybrid hindu genetika devil crack zombie tangie tacek sorbet plant papaya ovocne mazar ksiltovka killer fruit cheesecake zapalovac tangerine shark rolovaci reserva rainbow privada prichuti odrud negra monster mamba jealousy honey express dwarf drticka domina cookie bubblegum bubble brain assorted zvirata zelena velka vaporizer tropicanna trainwreck think swiss speed special samonakvetacich rychle regular organicke oranzova odrudy neville nejvynosnejsi mandarin landrace kvetouci kosher indika guava fruity filtry fenixovy delight blaze blanca blackberry autoflower arjan apricot apple alaskan afghani afghan watermelon valley ultimate triple swami steve semenacannabis school santa ryder roses relief radical quick produkty pomer obleceni objednavce nikki monkey mexican merch melon matic lemonade kovovy konopne konopna jelly jamaican integra ideal happy great grape golosa ghost garlic fritter fotoperiodicke forbidden flowermate flash exodus eleven dosidos deangelo dayzen daddy coast clipper chunk chocolate chemdog chemdawg cerne cannaline californian california breath break boost biscotti badazz americke zweet zvlhcujici zenzation zaloha wreck world wonder wappa vyrobit vynosovou vynosne vyjimecnymi vlastnostmi vlastnosti vlastni vitezove victory velkoobchodni vaporizery unknown tulip tropicana tropical tridilna trichome train therapy surfer sunrise sunday strong strain sticky stastna stash speedy slush siberian short shiva shining sherbert sestav sensible seminka sacek rhino revoluce regulerni raspberry pumpkin pruvodce praha pound poppers plastova permanent pearl ostatni oreoz oldschool odruda night nicole nejrychlejsi nejlepsi nebula mystic muffin mother moscow moderni milky melonade medikit master marta marmalate marijuana magnum machine linie lecive kushman kushberry krush krash kovova kosmetika konec kolekci klasiky kerosene karibbean karamel kalashnikova jamaica ikonicka ikona hyperion hulkberry highcloudz hellfire harlequin gypsy gushers gummy growshop grizzly greenhouse grapefruit golden godfather goatlato gnomo glueberry genetik gelat gardens fuego frosting frosted frisian fotoperiodickych force flower florida fialova fastflower evrope euphoria euforia energy enemy dynamite dynamicky durga drizzle dreams double divine diablo desfran dedoverde darky crescendo crasher cough cotton corkscrew compassion company classics cindy church chemical cheesy charlotte cerna celorocnich celebrity caramelo burger bulldog brothers bride bodhi banger ayahuasca angel amsterdam amnesi alien zushi ztrawberry zreknuti znemanaji zmenily zluty zluta zkittelz zkittalicious zkitt zkatky zillions zensation zakaz zajimavy yummy xtreme wombat woman wizard witch whiteberry western washing warden walker wafflez vznikaji vyvazenym vyuzivani vydrzi vybrat vraci vibez vetruvzdorny vesta vertigo verime venus veneno velvet vanilla utulku usmev underground umele umami ukoncuje udaje ucinky ubijza turing truthband trucker trilogene trees touch tooth tokamak toffee toasted titan tijuana thunderfuck tezla texty terra terpyz terpeny terpenes tequila taurinem tatin tatanka tarte tanie taangie syrup sweety supreme sugarlato subcool studio stress stravy store state starfire stare stardust stardawg stale spoetnik spirit spicy spice space solomatic solfire snurka smoothie smite smashberry slurricane slovnik slevy sleepy skittlez sitkem sideral sianie shooter shogun shock shiskaberry sherblato shawty shaman serious semeny seesdman seedsv seedshttps seedbanky screwdriver satin sapphire sangre samsara sampony sagarmatha rozdily rozdil rozcestnik rostliny rostlinach rolling rodice rider resin relax reklamacni reina regularni reggae regeneraci racer quasar pyramid purps purplematic punchline punchberry pulsar prohlaseni prodigy pridej prenosny prace potraviny positronics popelnik pomaha polaris pojmu podminky pochoutky platinum platba plastovy planet pinot pilot phytogenetics phoenix philo pheno pestovat persian perfect pebbles peanut peach payton patron parametry paradox panty pandora panama pamlsky pamir painkiller osvetlenim orion originals orient opticomplex opium omylu oleje oficialni odrudami odpovednosti obchodni nurse novinek novela north nordle noise noche niagara nektere nejvetsich nejsilnejsich natural nastup narkosis narcos napad naklicit nadoba mutant multipack muffins muerte mountain mosca morpheus money molotov mokums mokum mohan modely misty mikroskop mikromachine mighty meringue mephisto mental mendocino mendo member melounovou mellow megaton medxotic medusa medicinskeho medic mazlicci mazari maximus mataro masterkush marula marker marihuane maria maracuya mangovou mandala mamiko mamacita malibu malawi malasa maker magazin luxusni lovin london lockdown lobster lizatka lithium lineage limoncello limitovana lilac lightbuds liberty level letech lemonchello lemonberry lekarsky legislativa legendary legendarni legend legalne legalizace lecebne layer laughing larry language kvety kushage kubansky kuban kterym krumble kritikal kritic kreamy kraken kontakt konopnych konopnou konopim kompletni kolagen kofeinem kocky kockam klonovat klasik khalifa katyusha katalogu karel kapsovy kapsle kandy kabul kabrales kaboom jungle juicy jorge joint johny joanne jinxproof jejich james jambo jacky italia island inzanity inteligence inspirovane indigo impact ibiza hyperborea hybridni hunters horror honeybells homocaust hollands hlinikova hippie himalayan himalaya highness hermana heavyweight headband hawaiian hawaii hammock hairy guanabana growerschoice grimm grease grandpas grandpa granddady granddaddy grandaddy grand gorila gokunk glowstarz glookies gipsy ginger giant gestapo genetix geneticke geneticka genehtik gelove gelonade gardene garden future furious fumez fullgas frutero frost frizzy friction french freeze franco fraggle fotoperiodickymi fotoperiodicka forum floater first fingers finder fever fernando fenocan fastberry farmers fantasy fanta family fairy extrakty expert exclusive evropskeho epsilon enigma emerald elite elementz ekologicky efektem edice drzet dragon dough dorado doprava doplnky donkey dominator domaci dolato dlouho djeep dinafem different diavolo diamonds devotchka detroit detem detail desert descojack depot delimed delhi delahaze deimos death darkstar dance damnesia daiquiri cultured cucaracha crunch crockett critic criminal creeper creamatic crackers cosmos copacobana cookielato connection congo compound colours colorado colombian colin cobalt cloud cleopatra citradelic cinderella chulo chronic chocolopez chocoloco chocobang choco chimera chile chempie chaos champagne cervena casket cashew carnival caramelow caramello captain cannapot calamity bylinky butter bullet bulldozer budoucnosti budmint bubblelicious bubatz brooklyn broad briska breed brains boruvkovou booberry booba bluematic bliss bitch beyond berries belladonna bella bears bazooka battle barvy barney banshee bananen bananas bananaberry balls balici bakers baikal babushka automaton autoflowery aurora atomical atlas apollo anaconda amnesika americka amajikoym altai alpine alpha aloha allkush alienz alieanz airlines agartha afrodite afrodita africa afgooey afghanica afgani admin acapulco absolute".split(" ");
  var KEEP = "vdova bila bilou levne levna darek darky zdarma hnojivo hnojiva drticka papirky substrat kvetinac semena seminka seminko konopi marihuana marihuany outdoor indoor regular regularni landrace triploid fialova zelena tricko trika mikina".split(" ");
  var INDEX = {};
  for (var vi = 0; vi < VOCAB.length; vi++) INDEX[VOCAB[vi]] = vi;
  for (var ki = 0; ki < KEEP.length; ki++) if (!(KEEP[ki] in INDEX)) INDEX[KEEP[ki]] = -1;

  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      var rowMin = max + 1;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        if (d[i][j] < rowMin) rowMin = d[i][j];
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  }

  function plain(w) {
    return w.normalize ? w.normalize("NFD").replace(/[̀-ͯ]/g, "") : w;
  }

  function fuzzyWord(w) {
    var p = plain(w);
    if (p.length < 5 || !/^[a-z]+$/.test(p) || p in INDEX) return w;
    var max = p.length >= 8 ? 2 : 1, best = null, bestD = max + 1;
    for (var i = 0; i < VOCAB.length; i++) {
      var d = dist(p, VOCAB[i], max);
      if (d < bestD) { bestD = d; best = VOCAB[i]; if (d === 1 && max === 1) break; }
    }
    return best || w;
  }

  function fix(q) {
    if (!q) return q;
    var s = String(q).toLowerCase().replace(/\s+/g, " ").trim();
    var out = s;
    for (var i = 0; i < RULES.length; i++) out = out.replace(RULES[i][0], RULES[i][1]);
    out = out.split(" ").map(fuzzyWord).join(" ");
    return out === s ? q : out;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { fix: fix, RULES: RULES };
  if (typeof document === "undefined") return;

  var KEY = "scSearchFix";
  function remember(from, to) {
    try { sessionStorage.setItem(KEY, JSON.stringify({ from: from, to: to })); } catch (e) {}
  }

  // 1) oprava při odeslání formuláře
  document.addEventListener("submit", function (ev) {
    var form = ev.target;
    if (!form || !form.querySelector) return;
    var input = form.querySelector('input[name="string"]');
    if (!input) return;
    var before = input.value;
    var after = fix(before);
    if (after !== before) {
      input.value = after;
      remember(before, after);
    }
  }, true);

  // 2) stránka výsledků: přesměrování + informační řádek
  function onResults() {
    if (!/^\/vyhledavani\//.test(location.pathname)) return;
    var params = new URLSearchParams(location.search);
    var q = params.get("string");
    var fixed = fix(q);
    if (q && fixed !== q) {
      remember(q, fixed);
      params.set("string", fixed);
      location.replace(location.pathname.replace(/strana-\d+\/$/, "") + "?" + params.toString());
      return;
    }
    var info = null;
    try { info = JSON.parse(sessionStorage.getItem(KEY) || "null"); sessionStorage.removeItem(KEY); } catch (e) {}
    if (!info || !q || fix(info.from) !== q.toLowerCase().replace(/\s+/g, " ").trim()) return;
    var heads = document.querySelectorAll("h1, h2");
    var h1 = null;
    for (var k = 0; k < heads.length; k++) {
      if (/Výsledky vyhledávání/i.test(heads[k].textContent)) { h1 = heads[k]; break; }
    }
    if (!h1 || document.querySelector(".sc-search-fix")) return;
    var p = document.createElement("p");
    p.className = "sc-search-fix";
    p.style.cssText = "margin:8px 0 16px;padding:10px 14px;background:#f3faf5;border:1px solid #d5ecdc;border-radius:10px;font-size:15px;color:#333";
    p.appendChild(document.createTextNode("Hledal jsi „" + info.from + "“, ukazujeme výsledky pro „" + info.to + "“."));
    h1.parentNode.insertBefore(p, h1.nextSibling);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onResults);
  else onResults();
})();

/* === 404 stránka: sklizeno + chytré hledání + linie + hra (18. 11. 2026) === */
(function(){function run(){if(!document.body||!document.body.classList.contains("id-404"))return;var c=document.getElementById("content");if(!c||document.getElementById("sc404"))return;var w=document.createElement("div");w.id="sc404";w.innerHTML="\n<style>.id-404 .discussionContainer,.id-404 #discussion-form,.id-404 .add-comment{display:none!important}\n#sc404{--g:#2a7d46;--g2:#1c5a32;--l:#f3faf5;--b:#d5ecdc;font-family:Ubuntu,Arial,sans-serif;color:#1c2b23}\n#sc404 .hero{background:linear-gradient(135deg,#123d24,#2a7d46);color:#fff;border-radius:16px;padding:28px 22px;position:relative;overflow:hidden}\n#sc404 .hero h1{margin:0 0 8px;font-size:28px;line-height:1.2;color:#fff !important}\n#sc404 .hero p{color:#fff !important;margin:0;font-size:16px;line-height:1.55;max-width:560px;opacity:.95}\n#sc404 .cta{display:inline-block;margin-top:14px;padding:10px 18px;background:#f0a500;color:#1c2b23 !important;border-radius:999px;font-weight:bold;text-decoration:none;font-size:16px;box-shadow:0 3px 0 #b26a00}\n#sc404 .cta:hover{background:#ffb81c}\n#sc404 .leaf{transform-origin:45px 30px;animation:sc404fall 4s ease-in 1s infinite}\n@keyframes sc404fall{0%{transform:translate(0,0) rotate(0);opacity:1}70%{transform:translate(-26px,48px) rotate(-70deg);opacity:1}100%{transform:translate(-30px,56px) rotate(-80deg);opacity:0}}\n#sc404 .card{background:var(--l);border:1px solid var(--b);border-left:5px solid var(--g);border-radius:12px;padding:16px 18px;margin:18px 0}\n#sc404 .card h2{margin:0 0 6px;font-size:18px;color:var(--g2)}\n#sc404 .card p{margin:0 0 12px;font-size:15px;line-height:1.5}\n#sc404 .btn{display:inline-block;padding:10px 18px;background:var(--g);color:#fff;border-radius:999px;text-decoration:none;font-weight:bold;font-size:15px;border:0;cursor:pointer}\n#sc404 .btn:hover{background:var(--g2)}\n#sc404 .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}\n#sc404 .chips a{padding:6px 12px;border:1px solid var(--b);background:#fff;border-radius:999px;color:var(--g2);text-decoration:none;font-size:14px}\n#sc404 .game{text-align:center;margin:22px 0}\n#sc404 .game h2{font-size:20px;margin:0 0 4px;color:var(--g2)}\n#sc404 .game .sub{font-size:14px;color:#555;margin:0 0 10px}\n#sc404 .board{position:relative;display:inline-block;max-width:100%}\n#sc404 canvas{display:block;width:min(420px,100%);height:auto;border-radius:12px;background:#f7fbf4;border:2px solid var(--b);touch-action:none}\n#sc404 .over{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(18,61,36,.82);color:#fff;border-radius:12px;padding:12px}\n#sc404 .over b{font-size:22px;margin-bottom:6px}\n#sc404 .over span{font-size:14px;margin-bottom:12px;opacity:.9}\n#sc404 .score{font-size:14px;margin-top:8px;color:#333}\n#sc404 .goal{font-size:14px;color:#6a7a70;margin:6px 0 0}\n#sc404 .reward{text-align:left;max-width:520px;margin:14px auto 0;padding:16px 18px;border:2px solid #f0a500;border-radius:14px;background:linear-gradient(135deg,#fff8e1,#fff);animation:sc404pop .5s ease-out}\n#sc404 .reward .rw-h{display:block;font-size:18px;color:#8a5200;margin-bottom:6px}\n#sc404 .reward p{margin:6px 0;font-size:15px;line-height:1.5}\n#sc404 .reward .rw-code strong{background:#2a7d46;color:#fff;padding:2px 8px;border-radius:6px;letter-spacing:1px}\n#sc404 .reward .rw-code span{font-size:12px;color:#6a7a70}\n#sc404 .reward .rw-rules{font-size:13px;color:#6a7a70}\n@keyframes sc404pop{0%{transform:scale(.9);opacity:0}100%{transform:scale(1);opacity:1}}\n#sc404 .howto1{max-width:420px;margin:0 auto 12px;font-size:15px;line-height:1.45}\n#sc404 .howto li{margin:4px 0}#sc404 .howto span{display:inline-block;width:24px}\n#sc404 .cd{font-size:64px;line-height:1;font-weight:bold}\n#sc404 .pad{display:grid;margin:10px auto 0;gap:6px;grid-template-columns:repeat(3,52px);justify-content:center}\n#sc404 .pad button{height:44px;border-radius:10px;border:1px solid var(--b);background:var(--l);font-size:18px;color:var(--g2)}\n@media (max-width:600px){#sc404 .hero h1{font-size:23px}#sc404 .pad{display:grid}}\n</style>\n\n<div class=\"hero\">\n  <h1>Jejda… tady už je sklizeno.</h1>\n  <p>Tahle odrůda zmizela ze sbírky dřív, než jsi dorazil. Semínka se rozebrala a v květináči zůstal jen poslední lístek. Ale sbírka jde dál.</p>\n  <a class=\"cta\" href=\"#sc404-game\">🎮 Zahraj si o semínka zdarma ↓</a>\n</div>\n\n<div class=\"card\" id=\"sc404-hledam\" hidden>\n  <h2>Hledáš <span id=\"sc404-nazev\"></span>?</h2>\n  <p>Stejnou genetiku často vede víc seedbank nebo jiná verze balení. Mrkni, co z ní u nás ještě roste.</p>\n  <a class=\"btn\" id=\"sc404-hledat\" href=\"/vyhledavani/\">Ukaž, co máme →</a>\n</div>\n\n<style>#sc404 .map{margin:12px 0 4px;border:1px solid var(--b);border-radius:14px;background:#fff;overflow-x:auto;-webkit-overflow-scrolling:touch}\n#sc404 .map-hint{font-size:13px;color:#6a7a70;margin:6px 0 12px}\n#sc404 .map-b{padding:6px 12px;overflow:visible}\n#sc404 .era-row{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-bottom:1px dashed var(--b)}\n#sc404 .era-row:last-child{border-bottom:0}\n#sc404 .era-l{flex:0 0 92px;font:700 11px Ubuntu,sans-serif;color:#2a7d46;text-transform:uppercase;letter-spacing:.5px;padding-top:8px}\n#sc404 .dots{display:flex;flex-wrap:wrap;gap:8px}\n#sc404 .dots a{display:inline-flex;align-items:center;gap:7px;padding:6px 12px 6px 8px;border:1px solid var(--b);border-radius:999px;background:#fff;color:var(--g2);text-decoration:none;font-size:14px;transition:transform .15s,background .15s}\n#sc404 .dots a:hover{background:#e6f4ea;transform:scale(1.07)}\n#sc404 .dots i{width:10px;height:10px;border-radius:50%;background:#5cb85c;box-shadow:0 0 0 0 rgba(92,184,92,.6);animation:sc404pulse 2.4s infinite;animation-delay:var(--d)}\n@keyframes sc404pulse{0%{box-shadow:0 0 0 0 rgba(92,184,92,.6)}70%{box-shadow:0 0 0 9px rgba(92,184,92,0)}100%{box-shadow:0 0 0 0 rgba(92,184,92,0)}}\n#sc404 .era-row.hot{background:linear-gradient(90deg,#fff8e1,#fff);margin:0 -12px;padding:10px 12px;border-radius:0 0 12px 12px}\n#sc404 .era-row.hot .era-l{color:#b26a00}\n#sc404 .era-row.hot .dots a{border-color:#f3d48a}\n#sc404 .era-row.hot .dots i{background:#f0a500;animation-name:sc404pulse2}\n@keyframes sc404pulse2{0%{box-shadow:0 0 0 0 rgba(240,165,0,.6)}70%{box-shadow:0 0 0 9px rgba(240,165,0,0)}100%{box-shadow:0 0 0 0 rgba(240,165,0,0)}}\n#sc404 .era-row.pick .era-l{color:#6b3fa0}\n#sc404 .era-row.pick .dots a{border-color:#d9c6ef;color:#4b2a75}\n#sc404 .era-row.pick .dots i{background:#8e5cc9;animation-name:sc404pulse3}\n@keyframes sc404pulse3{0%{box-shadow:0 0 0 0 rgba(142,92,201,.6)}70%{box-shadow:0 0 0 9px rgba(142,92,201,0)}100%{box-shadow:0 0 0 0 rgba(142,92,201,0)}}\n#sc404 .era-row.hot{border-radius:0}\n#sc404 .tipbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:10px 0 0}\n#sc404 .btn.tip{background:#fff;color:var(--g2);border:2px solid var(--g)}\n#sc404 #sc404-tipout{font-size:15px}\n#sc404 #sc404-tipout a{color:var(--g2);font-weight:bold}\n#sc404 .mine-out{margin:10px 0 0;padding:10px 14px;background:#e6f4ea;border-radius:10px;font-size:15px}\n#sc404 .mine-out a{color:var(--g2);font-weight:bold}\n#sc404 .dots a.mine{background:#2a7d46;color:#fff;border-color:#2a7d46;transform:scale(1.08)}\n#sc404 .dots a.mine i{background:#fff;animation-duration:1.2s}\n#sc404 .dots a.chosen{background:#e6f4ea;border-color:#2a7d46;box-shadow:0 0 0 3px rgba(42,125,70,.25);font-weight:bold}\n@media (max-width:600px){#sc404 .era-row{flex-direction:column;gap:6px}#sc404 .era-l{flex:none;padding:0}}\n@media (prefers-reduced-motion:reduce){#sc404 .dots i{animation:none}}</style>\n<div class=\"card\">\n  <h2>🧬 37 genetických rodin. V jedné z nich je tvoje odrůda.</h2>\n  <p>Odrůdy se vyprodávají, genetika zůstává. Klikni na rodinu a uvidíš feminizované celoroční, samonakvétací i rychlekvetoucí verze vedle sebe.</p>\n  <p class=\"mine-out\" id=\"sc404-mine\" hidden></p>\n  <div class=\"tipbar\"><button type=\"button\" class=\"btn tip\" id=\"sc404-tip\">🎲 Poraď mi genetiku</button><span id=\"sc404-tipout\"></span></div>\n  <div class=\"map map-b\"><div class=\"era-row\"><div class=\"era-l\">Landrace</div><div class=\"dots\"><a href=\"/landrace-semena/\" class=\"ln\" data-t=\"původní odrůdy z celého světa\" data-s=\"mexiko-a-kolumbie\" style=\"--d:0s\"><i></i>Mexiko a Kolumbie</a><a href=\"/thai/\" class=\"ln\" data-t=\"thajská landrace, ze které vyrostla Haze\" data-s=\"thajsko\" style=\"--d:0.35s\"><i></i>Thajsko</a><a href=\"/afghani/\" class=\"ln\" data-t=\"původní indika z hor Hindúkuše\" data-s=\"afghan\" style=\"--d:0.7s\"><i></i>Afghan</a><a href=\"/durban-poison/\" class=\"ln\" data-t=\"africká sativa, matka GSC\" data-s=\"durban-poison\" style=\"--d:1.0499999999999998s\"><i></i>Durban Poison</a><a href=\"/hindu-kush/\" class=\"ln\" data-t=\"čistá indika z nejvyšších hor\" data-s=\"hindu-kush\" style=\"--d:1.4s\"><i></i>Hindu Kush</a></div></div><div class=\"era-row\"><div class=\"era-l\">70.–80. léta</div><div class=\"dots\"><a href=\"/haze/\" class=\"ln\" data-t=\"kalifornská sativa, která dobyla Amsterdam\" data-s=\"haze\" style=\"--d:2.4499999999999997s\"><i></i>Haze</a><a href=\"/skunk/\" class=\"ln\" data-t=\"hybrid, který vyhrál první Cannabis Cup\" data-s=\"skunk\" style=\"--d:2.8s\"><i></i>Skunk</a><a href=\"/northern-lights/\" class=\"ln\" data-t=\"legendární indika ze severozápadu USA\" data-s=\"northern-lights\" style=\"--d:0s\"><i></i>Northern Lights</a><a href=\"/blueberry/\" class=\"ln\" data-t=\"borůvková legenda DJ Shorta\" data-s=\"blueberry\" style=\"--d:0.35s\"><i></i>Blueberry</a><a href=\"/kush/\" class=\"ln\" data-t=\"rodina indik pojmenovaná po horách\" data-s=\"kush\" style=\"--d:0.7s\"><i></i>Kush</a></div></div><div class=\"era-row\"><div class=\"era-l\">90. léta</div><div class=\"dots\"><a href=\"/amnesia/\" class=\"ln\" data-t=\"amsterdamská sativa s tajemným původem\" data-s=\"amnesia\" style=\"--d:1.75s\"><i></i>Amnesia</a><a href=\"/cheese/\" class=\"ln\" data-t=\"anglická legenda ze Skunku #1\" data-s=\"cheese\" style=\"--d:2.0999999999999996s\"><i></i>Cheese</a><a href=\"/jack-herer/\" class=\"ln\" data-t=\"odrůda pojmenovaná po císaři konopí\" data-s=\"jack-herer\" style=\"--d:2.4499999999999997s\"><i></i>Jack Herer</a><a href=\"/ak-47-ak47/\" class=\"ln\" data-t=\"holandská klasika z roku 1992\" data-s=\"ak-47\" style=\"--d:2.8s\"><i></i>AK-47</a><a href=\"/critical-ikonicka-odruda-s-vyjimecnymi-vlastnostmi/\" class=\"ln\" data-t=\"Critical Mass a její rodina\" data-s=\"critical\" style=\"--d:0s\"><i></i>Critical</a><a href=\"/sour-diesel/\" class=\"ln\" data-t=\"newyorská legenda Sour D\" data-s=\"sour-diesel\" style=\"--d:0.35s\"><i></i>Sour Diesel</a><a href=\"/white-widow/\" class=\"ln\" data-t=\"bílá vdova, vítěz Cupu 1995\" data-s=\"white-widow\" style=\"--d:0.7s\"><i></i>White Widow</a><a href=\"/chemdawg/\" class=\"ln\" data-t=\"13 semínek z koncertu Grateful Dead\" data-s=\"chemdawg\" style=\"--d:1.0499999999999998s\"><i></i>Chemdawg</a><a href=\"/og/\" class=\"ln\" data-t=\"floridská legenda, která dobyla Los Angeles\" data-s=\"og-kush\" style=\"--d:1.4s\"><i></i>OG Kush</a><a href=\"/bubba-kush/\" class=\"ln\" data-t=\"indika z koupelny B-Reala\" data-s=\"bubba-kush\" style=\"--d:1.75s\"><i></i>Bubba Kush</a></div></div><div class=\"era-row\"><div class=\"era-l\">Po roce 2000</div><div class=\"dots\"><a href=\"/lemon-haze/\" class=\"ln\" data-t=\"citrusová větev rodiny Haze\" data-s=\"lemon-haze\" style=\"--d:1.0499999999999998s\"><i></i>Lemon Haze</a><a href=\"/blue-dream/\" class=\"ln\" data-t=\"kalifornská dcera Blueberry\" data-s=\"blue-dream\" style=\"--d:1.4s\"><i></i>Blue Dream</a><a href=\"/diesel/\" class=\"ln\" data-t=\"palivová rodina z New Yorku\" data-s=\"diesel\" style=\"--d:1.75s\"><i></i>Diesel</a><a href=\"/purple/\" class=\"ln\" data-t=\"fialové genetiky od Granddaddy Purple po Purple Kush\" data-s=\"purple\" style=\"--d:2.0999999999999996s\"><i></i>Purple</a></div></div><div class=\"era-row\"><div class=\"era-l\">Po roce 2010</div><div class=\"dots\"><a href=\"/tangie-tropicana/\" class=\"ln\" data-t=\"pomerančová větev americké genetiky\" data-s=\"tangie-a-tropicana\" style=\"--d:0.35s\"><i></i>Tangie a Tropicana</a><a href=\"/sunset-sherbet-ikona-moderni-konopne-genetiky/\" class=\"ln\" data-t=\"Sunset Sherbet, matka Gelata\" data-s=\"sherbet\" style=\"--d:0.7s\"><i></i>Sherbet</a><a href=\"/gorilla/\" class=\"ln\" data-t=\"GG4, odrůda tak lepkavá, že ji žalovali\" data-s=\"gorilla\" style=\"--d:1.0499999999999998s\"><i></i>Gorilla</a><a href=\"/gmo/\" class=\"ln\" data-t=\"Garlic Cookies, česnek mezi sušenkami\" data-s=\"gmo\" style=\"--d:1.4s\"><i></i>GMO</a><a href=\"/bruce-banner/\" class=\"ln\" data-t=\"Hulk z Colorada\" data-s=\"bruce-banner\" style=\"--d:1.75s\"><i></i>Bruce Banner</a><a href=\"/gelato/\" class=\"ln\" data-t=\"kalifornská zmrzlina od Sherbinskiho\" data-s=\"gelato\" style=\"--d:2.0999999999999996s\"><i></i>Gelato</a><a href=\"/girl-scout-cookies--gsc/\" class=\"ln\" data-t=\"sušenka, se kterou začala nová éra\" data-s=\"girl-scout-cookies\" style=\"--d:2.4499999999999997s\"><i></i>Girl Scout Cookies</a><a href=\"/zkittlez/\" class=\"ln\" data-t=\"ovocná odrůda pojmenovaná po bonbónech\" data-s=\"zkittlez\" style=\"--d:2.8s\"><i></i>Zkittlez</a></div></div><div class=\"era-row\"><div class=\"era-l\">Po roce 2015</div><div class=\"dots\"><a href=\"/mimosa/\" class=\"ln\" data-t=\"brunch z Clementine a Purple Punch\" data-s=\"mimosa\" style=\"--d:2.8s\"><i></i>Mimosa</a><a href=\"/cookies/\" class=\"ln\" data-t=\"rodina, která vyrostla z GSC\" data-s=\"cookies\" style=\"--d:0s\"><i></i>Cookies</a><a href=\"/wedding-cake/\" class=\"ln\" data-t=\"dort, kterému Kanada říká Pink Cookies\" data-s=\"wedding-cake\" style=\"--d:0.35s\"><i></i>Wedding Cake</a><a href=\"/runtz/\" class=\"ln\" data-t=\"bonbóny ze Zkittlez a Gelata\" data-s=\"runtz\" style=\"--d:0.7s\"><i></i>Runtz</a><a href=\"/do-si-dos/\" class=\"ln\" data-t=\"sušenka z Portlandu\" data-s=\"do-si-dos\" style=\"--d:1.0499999999999998s\"><i></i>Do-Si-Dos</a><a href=\"/purple-punch/\" class=\"ln\" data-t=\"fialový punč z Larry OG a GDP\" data-s=\"purple-punch\" style=\"--d:1.4s\"><i></i>Purple Punch</a></div></div><div class=\"era-row hot\"><div class=\"era-l\">Rok 2026</div><div class=\"dots\"><a href=\"/ice-cream-cake--barneys-farm/\" style=\"--d:2.0999999999999996s\"><i></i>Ice Cream Cake</a><a href=\"/lemon-cherry-gelato-barneys-farm/\" style=\"--d:2.4499999999999997s\"><i></i>Lemon Cherry Gelato</a><a href=\"/jealousy-barneys-farm/\" style=\"--d:2.8s\"><i></i>Jealousy</a><a href=\"/permanent-marker-xl-auto---samonakvetaci-semena-sweet-seeds/\" style=\"--d:0s\"><i></i>Permanent Marker</a><a href=\"/biscotti--barneys-farm/\" style=\"--d:0.35s\"><i></i>Biscotti</a><a href=\"/blue-zushi-dutch-passion/\" style=\"--d:0.7s\"><i></i>Blue Zushi</a><a href=\"/novinky-feminizovane-semena/\" style=\"--d:1.0499999999999998s\"><i></i>Novinky feminizované</a><a href=\"/novinky-autoflowering/\" style=\"--d:1.4s\"><i></i>Novinky samonakvétací</a><a href=\"/novinky-fast-f1-rychle-kvetouci/\" style=\"--d:1.75s\"><i></i>Novinky rychlekvetoucí</a></div></div><div class=\"era-row pick\"><div class=\"era-l\">Naše výběry</div><div class=\"dots\"><a href=\"/oldschool-klasiky/\" style=\"--d:1.4s\"><i></i>Oldschool klasiky</a><a href=\"/new-school-genetika/\" style=\"--d:1.75s\"><i></i>New school genetika</a><a href=\"/cali-semena-usa-genetika/\" style=\"--d:2.0999999999999996s\"><i></i>Cali genetika z USA</a><a href=\"/vitezove-cannabis-cup/\" style=\"--d:2.4499999999999997s\"><i></i>Vítězové Cannabis Cup</a><a href=\"/celebrity-genetiky/\" style=\"--d:2.8s\"><i></i>Celebrity genetiky</a></div></div></div>\n  <a class=\"btn\" href=\"/geneticke-linie/\">Rodokmen všech linií →</a>\n  <div class=\"chips\">\n    <a href=\"/vyprodej-semen-marihuany/\">Výprodej</a><a href=\"/slevy/\">Akce 1+1 a 2+1</a>\n  </div>\n</div>\n\n<div class=\"game\" id=\"sc404-game\">\n  <h2>Zahraj si o semínka zdarma</h2>\n  <p class=\"howto1\">Šipkami nebo prstem doveď úponek k hnědým semínkům. Za 10 semínek odemkneš sběratelskou odměnu.</p>\n  <div class=\"board\">\n    <canvas id=\"sc404-c\" width=\"420\" height=\"420\" aria-label=\"Hra: sbírej semínka\"></canvas>\n    <div class=\"over\" id=\"sc404-over\"><b id=\"sc404-t\">Připraven na sklizeň?</b><span id=\"sc404-s\">Doveď úponek k hnědému semínku.</span><button class=\"btn\" id=\"sc404-start\">Spustit sklizeň</button></div>\n  </div>\n  <div class=\"pad\" aria-hidden=\"true\"><span></span><button data-d=\"0,-1\">▲</button><span></span><button data-d=\"-1,0\">◀</button><button data-d=\"0,1\">▼</button><button data-d=\"1,0\">▶</button></div>\n  <div class=\"score\">Úroda: <b id=\"sc404-sc\">0</b> semínek · Rekord: <b id=\"sc404-best\">0</b></div>\n  <p class=\"goal\">🏆 Nasbírej <b>10 semínek</b> a odemkni sběratelskou odměnu.</p>\n  <div class=\"reward\" id=\"sc404-reward\" hidden>\n    <b class=\"rw-h\">🏆 Sběratelská sklizeň! Odměna: 1+1 na jeden produkt.</b>\n    <p>Kup si balení semen a my k němu přibalíme <strong>stejný počet promo semen zdarma</strong>. Koupíš 3 semena, dostaneš 3 promo semena navíc. Které to budou, je překvapení.</p>\n    <p class=\"rw-code\">Kód <strong id=\"sc404-code\"></strong> napiš do poznámky k objednávce. <span id=\"sc404-rdate\"></span></p>\n    <p class=\"rw-rules\">Platí 1× na objednávku a na jeden produkt. Nekombinuje se s akcemi 1+1 a 2+1 ani s výprodejem.</p>\n    <a class=\"btn\" href=\"/ideal-outdoor/\">Vybrat semena →</a>\n    <div class=\"chips\"><a href=\"/oldschool-klasiky/\">Oldschool klasiky</a><a href=\"/novinky-feminizovane-semena/\">Novinky</a></div>\n  </div>\n</div>\n\n";c.innerHTML="";c.appendChild(w);
(function(){
  /* --- chytré hledání podle adresy --- */
  var path=(window.SC404_PATH||location.pathname).replace(/^\/|\/$/g,'');
  var slug=path.split('/').pop().split('---')[0].replace(/^vyprodej-|^akce-|^novinka-/,'');
  var words=slug.split('-').filter(function(w){return w && !/^(semena|seminka|feminizovana|samonakvetaci|autoflowering|fast|f1|cbd|konopi|marihuany|auto)$/.test(w)}).slice(0,4);
  if(words.length){
    var name=words.map(function(w){return w.charAt(0).toUpperCase()+w.slice(1)}).join(' ');
    document.getElementById('sc404-nazev').textContent=name;
    document.getElementById('sc404-hledat').href='/vyhledavani/?string='+encodeURIComponent(words.join(' '));
    document.getElementById('sc404-hledam').hidden=false;
  }
  var cta=document.querySelector('#sc404 .cta');if(cta)cta.onclick=function(e){e.preventDefault();document.getElementById('sc404-game').scrollIntoView({behavior:'smooth',block:'start'})};
  /* --- svítící rodina: linie z adresy --- */
  var full='-'+path.split('/').pop()+'-',lines=[].slice.call(document.querySelectorAll('#sc404 .dots a.ln')),fam=null;
  lines.forEach(function(a){var k=a.getAttribute('data-s');if(k&&full.indexOf('-'+k+'-')>-1&&(!fam||k.length>fam.getAttribute('data-s').length))fam=a});
  if(fam){fam.classList.add('mine');var mo=document.getElementById('sc404-mine');
    if(mo){mo.innerHTML='✨ Tvoje odrůda patří do rodiny <a href="'+fam.getAttribute('href')+'">'+fam.textContent+' →</a>'+(fam.getAttribute('data-t')?'<br><small style="color:#4a5a50">'+fam.getAttribute('data-t').charAt(0).toUpperCase()+fam.getAttribute('data-t').slice(1)+'.</small>':'');mo.hidden=false}}
  /* --- poraď mi genetiku --- */
  var tb=document.getElementById('sc404-tip');
  if(tb&&lines.length)tb.onclick=function(){
    lines.forEach(function(a){a.classList.remove('chosen')});
    var a=lines[Math.floor(Math.random()*lines.length)];a.classList.add('chosen');
    document.getElementById('sc404-tipout').innerHTML='Zkus rodinu <a href="'+a.getAttribute('href')+'">'+a.textContent+' →</a>'+(a.getAttribute('data-t')?' <span style="color:#4a5a50">– '+a.getAttribute('data-t')+'.</span>':'');
    tb.textContent='🎲 Jiný tip';
  };
  /* --- hra: úponek sbírá semínka --- */
  var c=document.getElementById('sc404-c'),x=c.getContext('2d'),N=14,S=c.width/N;
  var snake,dir,next,seed,score,timer,run=false,best=0;
  try{best=+localStorage.getItem('sc404best')||0}catch(e){}
  document.getElementById('sc404-best').textContent=best;
  function place(){do{seed={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)}}while(snake.some(function(p){return p.x===seed.x&&p.y===seed.y}))}
  function reset(){snake=[{x:5,y:7},{x:4,y:7},{x:3,y:7}];dir={x:1,y:0};next=dir;score=0;seed={x:9,y:7};upd()}
  function speed(){return Math.max(110,230-score*10)}
  function loop(){clearInterval(timer);timer=setInterval(step,speed())}
  function upd(){document.getElementById('sc404-sc').textContent=score}
  function draw(){
    x.clearRect(0,0,c.width,c.height);
    x.fillStyle='#eef6ea';for(var i=0;i<N;i++)for(var j=0;j<N;j++)if((i+j)%2)x.fillRect(i*S,j*S,S,S);
    /* semínko */
    x.save();x.translate(seed.x*S+S/2,seed.y*S+S/2);x.rotate(.5);x.fillStyle='#7a5230';x.beginPath();x.ellipse(0,0,S*.22,S*.32,0,0,7);x.fill();x.fillStyle='#a77a4c';x.beginPath();x.ellipse(-S*.05,-S*.08,S*.07,S*.12,0,0,7);x.fill();x.restore();
    /* úponek */
    x.strokeStyle='#2a7d46';x.lineWidth=S*.32;x.lineCap='round';x.lineJoin='round';x.beginPath();
    snake.forEach(function(p,i){var px=p.x*S+S/2,py=p.y*S+S/2;i?x.lineTo(px,py):x.moveTo(px,py)});x.stroke();
    snake.forEach(function(p,i){if(i&&i%2===0){x.fillStyle='#5cb85c';x.beginPath();x.ellipse(p.x*S+S*.75,p.y*S+S*.3,S*.18,S*.09,-.6,0,7);x.fill()}});
    var h=snake[0];x.fillStyle='#8fd19e';x.beginPath();x.arc(h.x*S+S/2,h.y*S+S/2,S*.26,0,7);x.fill();
  }
  function step(){
    dir=next;var h={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
    if(h.x<0||h.y<0||h.x>=N||h.y>=N||snake.some(function(p){return p.x===h.x&&p.y===h.y})){return end()}
    snake.unshift(h);
    if(h.x===seed.x&&h.y===seed.y){score++;upd();place();loop()}else snake.pop();
    draw();
  }
  function end(){run=false;clearInterval(timer);
    if(score>best){best=score;try{localStorage.setItem('sc404best',best)}catch(e){}document.getElementById('sc404-best').textContent=best}
    document.getElementById('sc404-t').textContent='Úroda: '+score+(score===1?' semínko':score>=2&&score<=4?' semínka':' semínek');
    document.getElementById('sc404-s').textContent=score>=10?'Sběratelská sklizeň! Odměna je pod hrou.':'Zkus to znovu, sbírka čeká. Za 10 semínek je odměna.';
    if(score>=10){document.getElementById('sc404-code').textContent=atob('Qk9HT0Y0MDQ=');var rw=document.getElementById('sc404-reward'),dt=new Date();document.getElementById('sc404-rdate').textContent='(odemčeno '+dt.getDate()+'. '+(dt.getMonth()+1)+'. '+dt.getFullYear()+')';rw.hidden=false;setTimeout(function(){rw.scrollIntoView({behavior:'smooth',block:'center'})},600)}
    document.getElementById('sc404-start').textContent='Zahrát znovu';
    document.getElementById('sc404-over').style.display='flex';}
  var counting=false;
  function start(){if(counting)return;counting=true;reset();draw();clearInterval(timer);
    var o=document.getElementById('sc404-over'),n=3;
    o.innerHTML='<b class="cd">3</b><span>Připrav se…</span>';o.style.display='flex';
    var cd=setInterval(function(){n--;if(n>0){o.querySelector('.cd').textContent=n;return}
      clearInterval(cd);counting=false;
      o.innerHTML='<b id="sc404-t"></b><span id="sc404-s"></span><button class="btn" id="sc404-start">Zahrát znovu</button>';
      document.getElementById('sc404-start').onclick=start;
      o.style.display='none';run=true;loop()},700)}
  function turn(dx,dy){if(!run&&!counting)return;if(dx===-dir.x&&dy===-dir.y)return;next={x:dx,y:dy}}
  document.getElementById('sc404-start').onclick=start;
  document.addEventListener('keydown',function(e){var k={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(k&&(run||counting)){e.preventDefault();turn(k[0],k[1])}});
  var t0=null;c.addEventListener('touchstart',function(e){t0=e.touches[0]},{passive:true});
  c.addEventListener('touchmove',function(e){if(run)e.preventDefault()},{passive:false});
  c.addEventListener('touchend',function(e){if(!t0)return;var t=e.changedTouches[0],dx=t.clientX-t0.clientX,dy=t.clientY-t0.clientY;if(Math.max(Math.abs(dx),Math.abs(dy))>20){Math.abs(dx)>Math.abs(dy)?turn(dx>0?1:-1,0):turn(0,dy>0?1:-1)}t0=null});
  document.querySelectorAll('#sc404 .pad button').forEach(function(b){b.onclick=function(){var d=b.dataset.d.split(',');turn(+d[0],+d[1])}});
  reset();draw();
})();
}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run);else run();})();

/* ===== SC filtry (náhrada Filtry+) ===== */
/* SC filtry – vlastní vzhled filtrů (náhrada Filtry+). Nepřesouvá inputy mimo #filters, takže filtrování dál dělá Shoptet. */
(function () {
  var GROUPS = [ // jen pro variantu C
    ['Základ', ['Cena', 'Značky', 'Značka', 'Počet semen', 'Na skladě a další']],
    ['Genetika', ['Indica', 'Sativa', 'Ruderalis', 'USA genetika', 'Vítěz Cannabis Cup', 'Vlastnosti']],
    ['Kanabinoidy', ['THC', 'CBD', 'CBG']],
    ['Odrůda', ['Doba květu (indoor)', 'Doba květu (outdoor)', 'Výnos (indoor)', 'Výnos (outdoor)', 'Výška INDOOR', 'Výška (indoor)', 'Výška OUTDOOR', 'Výška (outdoor)', 'Výška', 'Náročnost']],
    ['Vůně a chuť', ['Terpeny', 'Terpenový profil']]
  ];
  var HIDE = ['10', 'Značka', 'Náročnost']; // 10 = skrytý parametr pro vyhledávání, Značka = duplicita k Značky // skrytý parametr pro vyhledávání – ve filtrech nezobrazovat
  function txt(h) { var s = h.querySelector('span'); return (s ? s.textContent : h.textContent).trim(); }
  function init(root) {
    if (root.getAttribute('data-scf')) return; root.setAttribute('data-scf', '1');
    var v = root.getAttribute('data-variant') || 'a';
    root.classList.add('scf', 'scf-' + v); if (v === 'd') root.classList.add('scf-a');
    var secs = [];
    // cena: slider-wrapper + formulář udělat jednou sekcí
    var sw = root.querySelector('.slider-wrapper');
    if (sw) { var ps = document.createElement('div'); ps.className = 'filter-section scf-price'; sw.parentNode.insertBefore(ps, sw); var pf = root.querySelector('form[id$="price-filter-form"]'); ps.appendChild(sw); if (pf) ps.appendChild(pf); var h = sw.querySelector('h4'); if (h) ps.insertBefore(h, sw); secs.push(ps); }
    root.querySelectorAll('.filter-section').forEach(function (s) { if (s.classList.contains('filter-section-count') || s.classList.contains('scf-price')) return; secs.push(s); });
    var row = document.createElement('div'); row.className = 'scf-row';
    var holder = root.querySelector('.filter-sections') || root;
    holder.parentNode.insertBefore(row, holder);
    secs.forEach(function (s) {
      if (s.classList.contains('filter-section-boolean')) { // „Na skladě“ apod.: každé zaškrtnutí jako samostatné tlačítko
        var h4 = document.createElement('h4'); h4.innerHTML = '<span>Na skladě a další</span>'; s.insertBefore(h4, s.firstChild);
      }
      var h = s.querySelector('h4'); if (!h) return;
      var name = txt(h);
      if (HIDE.indexOf(name) > -1) { s.style.display = 'none'; return; }
      s.classList.add('scf-sec'); s.setAttribute('data-name', name);
      var body = document.createElement('div'); body.className = 'scf-body';
      var tip = h.querySelector('.question-tooltip');
      if (tip && tip.title) { var d = document.createElement('p'); d.className = 'scf-desc'; d.textContent = tip.title; body.appendChild(d); }
      Array.prototype.slice.call(s.childNodes).forEach(function (n) { if (n !== h) body.appendChild(n); });
      // číselné hodnoty seřadit podle čísla (0,03 % < 0,3 % < <1 % < 9 % …)
      body.querySelectorAll('fieldset').forEach(function (fs) {
        var items = Array.prototype.slice.call(fs.children).filter(function (x) { return x.tagName === 'DIV' && x.querySelector('label'); });
        var num = function (x) { var t = x.querySelector('label').childNodes[0].textContent.trim().replace(',', '.'); var m = t.match(/(<)?\s*(\d+(?:\.\d+)?)/); return m ? parseFloat(m[2]) - (m[1] ? 0.001 : 0) : NaN; };
        if (items.length > 2 && items.filter(function (x) { return !isNaN(num(x)); }).length === items.length) {
          items.sort(function (a, b) { return num(a) - num(b); }).forEach(function (x) { fs.appendChild(x); });
          fs.querySelectorAll('input[type=hidden]').forEach(function (x) { fs.appendChild(x); });
        }
      });
      var f = document.createElement('div'); f.className = 'scf-foot';
      var secName = s.getAttribute('data-name'), hist = scfHist(), mine = hist.filter(function (x) { return x[0] === secName; });
      var hasSel = s.querySelectorAll('input[type=checkbox]:checked').length;
      f.innerHTML = (mine.length ? '<button type="button" class="scf-back">← Zpět</button>' : '') +
        (hasSel ? '<button type="button" class="scf-clr">Vymazat filtr</button>' : '') +
        '<button type="button" class="scf-done">Hotovo</button>';
      body.appendChild(f);
      var bk = f.querySelector('.scf-back');
      if (bk) bk.addEventListener('click', function () {
        var h2 = scfHist(), idx = -1; for (var k = h2.length - 1; k >= 0; k--) if (h2[k][0] === secName) { idx = k; break; }
        if (idx < 0) return; var id = h2[idx][1]; h2.splice(idx, 1); scfHistSave(h2);
        var inp = document.getElementById(id); if (inp && !inp.disabled) { scfSkip = true; inp.click(); scfSkip = false; }
      });
      var cl = f.querySelector('.scf-clr');
      if (cl) cl.addEventListener('click', function () {
        var codes = {}; s.querySelectorAll('input[type=checkbox]').forEach(function (i) { var c = i.getAttribute('data-filter-code') || i.name; if (c) codes[c.replace('[]', '')] = 1; });
        scfHistSave(scfHist().filter(function (x) { return x[0] !== secName; }));
        location.href = scfUrl(function (k) { return codes[k.replace('[]', '')]; });
      });
      s.appendChild(body);
      var n = s.querySelectorAll('input[type=checkbox]:checked').length;
      if (n) { s.classList.add('scf-has'); h.insertAdjacentHTML('beforeend', '<span class="scf-n">' + n + '</span>'); }
      h.addEventListener('click', function () {
        var open = s.classList.contains('scf-open');
        if (window.innerWidth > 767) root.querySelectorAll('.scf-open').forEach(function (o) { o.classList.remove('scf-open'); });
        s.classList.toggle('scf-open', !open);
      });
      f.querySelector('.scf-done').addEventListener('click', function () { s.classList.remove('scf-open'); });
      row.appendChild(s);
    });
    if (v === 'd') { // vzhled A, pořadí podle témat, mezi skupinami tenký oddělovač
      GROUPS.forEach(function (g, gi) { var any = false; g[1].forEach(function (nm) { var s = row.querySelector('.scf-sec[data-name="' + nm + '"]'); if (s) { if (!any && gi) { var sep = document.createElement('span'); sep.className = 'scf-sep'; row.appendChild(sep); } any = true; row.appendChild(s); } }); });
      row.querySelectorAll('.scf-sec').forEach(function (s) { var nm = s.getAttribute('data-name'); if (!GROUPS.some(function (g) { return g[1].indexOf(nm) > -1; })) row.appendChild(s); });
    }
    if (v === 'c') { // seskupit
      var gw = document.createElement('div'); gw.className = 'scf-groups';
      GROUPS.forEach(function (g) {
        var box = document.createElement('div'); box.className = 'scf-group'; box.innerHTML = '<span class="scf-gname">' + g[0] + '</span>';
        g[1].forEach(function (nm) { var s = row.querySelector('.scf-sec[data-name="' + nm + '"]'); if (s) box.appendChild(s); });
        if (box.children.length > 1) gw.appendChild(box);
      });
      var rest = row.querySelectorAll('.scf-sec');
      if (rest.length) { var box2 = document.createElement('div'); box2.className = 'scf-group'; box2.innerHTML = '<span class="scf-gname">Další</span>'; rest.forEach(function (s) { box2.appendChild(s); }); gw.appendChild(box2); }
      row.appendChild(gw); row.classList.add('scf-row-c');
    }
    // aktivní filtry jako štítky
    var act = document.createElement('div'); act.className = 'scf-active';
    root.querySelectorAll('.scf-body input[type=checkbox]:checked').forEach(function (i) {
      var l = root.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(i.id) : i.id) + '"]'); if (!l) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'scf-chip'; var sn = i.closest('.scf-sec'); b.textContent = (sn ? sn.getAttribute('data-name') + ': ' : '') + l.childNodes[0].textContent.trim();
      b.addEventListener('click', function () { i.click(); }); act.appendChild(b);
    });
    if (act.children.length > 1) {
      var ca = document.createElement('button'); ca.type = 'button'; ca.className = 'scf-chip scf-clrall'; ca.textContent = 'Vymazat vše';
      ca.addEventListener('click', function () { scfHistSave([]); location.href = scfUrl(function (k) { return k !== 'order' && k !== 'utm_source' && k.indexOf('utm_') !== 0; }); });
      act.appendChild(ca);
    }
    row.parentNode.insertBefore(act, row.nextSibling);
    var cnt = root.querySelector('.filter-total-count strong');
    if (cnt) { var t = document.createElement('div'); t.className = 'scf-total'; t.innerHTML = 'Položek k zobrazení: <strong>' + cnt.textContent + '</strong>'; act.parentNode.insertBefore(t, act.nextSibling); }
    // mobil
    var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'scf-mobbtn';
    var all = root.querySelectorAll('.scf-body input[type=checkbox]:checked').length;
    mb.innerHTML = 'Filtrovat' + (all ? ' (' + all + ')' : '');
    mb.addEventListener('click', function () { root.classList.toggle('scf-mob-open'); });
    row.parentNode.insertBefore(mb, row);
    // zavřít panel klikem mimo
    document.addEventListener('click', function (e) { if (window.innerWidth > 767 && !root.contains(e.target)) root.querySelectorAll('.scf-open').forEach(function (o) { o.classList.remove('scf-open'); }); });
  }
  // historie výběrů pro „Zpět“ (per kategorie, v sessionStorage)
  var scfSkip = false;
  function scfKey() { return 'scf-hist:' + location.pathname; }
  function scfHist() { try { return JSON.parse(sessionStorage.getItem(scfKey()) || '[]'); } catch (x) { return []; } }
  function scfHistSave(a) { try { sessionStorage.setItem(scfKey(), JSON.stringify(a.slice(-30))); } catch (x) {} }
  // URL bez zvolených parametrů (drop(k) = true → odstranit), vždy bez stránkování
  function scfUrl(drop) {
    var q = location.search.replace(/^\?/, '').split('&').filter(function (p) {
      if (!p) return false; var k = decodeURIComponent(p.split('=')[0]);
      return !(k === 'page' || drop(k));
    });
    return location.pathname.replace(/\/strana-\d+\/?$/, '/') + (q.length ? '?' + q.join('&') : '');
  }
  document.addEventListener('click', function (e) {
    if (scfSkip || !e.target.closest) return;
    var i = e.target.closest('.scf-body input[type=checkbox]');
    if (!i) { var l = e.target.closest('.scf-body label.filter-label'); if (l) i = document.getElementById(l.getAttribute('for')); }
    if (!i || i.disabled) return; var s = i.closest('.scf-sec'); if (!s) return;
    var h = scfHist(); h.push([s.getAttribute('data-name'), i.id]); scfHistSave(h);
  }, true);
  window.scFiltry = init;
})();

/* SC filtry – spuštění: zapnuto všem (?scf=0 vypne jen pro sebe, ?scf=1 zase zapne), varianta C (PC skupiny, mobil seznam) */
(function () {
  try { var q = location.search.match(/[?&]scf=([01])/); if (q) localStorage.setItem('scf', q[1]); if (localStorage.getItem('scf') === '0') return; } catch (e) { return; }
  function run() { var f = document.getElementById('filters'); if (f && !f.querySelector('.scf-row')) { f.removeAttribute('data-scf'); f.setAttribute('data-variant', 'c'); window.scFiltry(f); if (window.scfReopen) setTimeout(window.scfReopen, 80); } }
  var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(run, 60); }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') run(); else document.addEventListener('DOMContentLoaded', run);
})();
/* SC filtry – přebití stylů šablony vložené z JS (jsDelivr neservíruje nový shop.css kvůli velikosti repa) */
(function () { if (document.getElementById('scf-fix')) return; var s = document.createElement('style'); s.id = 'scf-fix'; s.textContent = '.scf .scf-body .advanced-filters-wrapper:empty{display:none!important}.scf .scf-body fieldset{display:flex!important;flex-wrap:wrap!important;gap:8px!important}.scf .scf-body fieldset>div{float:none!important;width:auto!important;display:block!important;margin:0!important;padding:0!important;flex:0 0 auto!important}.scf .scf-body label.filter-label{padding:8px 12px!important;margin:0!important;line-height:1.2!important}.scf .scf-body label.filter-label:before,.scf .scf-body label.filter-label:after{display:none!important;content:none!important}.scf .scf-foot{display:flex!important;justify-content:flex-end;flex-wrap:wrap;gap:8px}.scf .scf-back,.scf .scf-clr{cursor:pointer;background:#fff;color:var(--g2);border:1.5px solid var(--gb);font-weight:700;padding:9px 16px;border-radius:999px;font-size:14px}.scf .scf-back{margin-right:auto}.scf .scf-back:hover,.scf .scf-clr:hover{border-color:var(--g)}.scf .scf-chip.scf-clrall{background:transparent!important;color:#a33!important;text-decoration:underline}.scf .scf-chip.scf-clrall:after{content:""!important}.scf .scf-body input:checked+label .filter-count{background:transparent!important;color:#d5ecdc!important}'; (document.head || document.documentElement).appendChild(s); })();
/* SC filtry – po výběru hodnoty (stránka se znovu načte) nechat stejný filtr otevřený, aby šlo vybírat dál */
(function () {
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest) return;
    var l = t.closest('.scf-body label.filter-label, .scf-body input[type=checkbox]');
    if (l) { var s = l.closest('.scf-sec'); if (s) try { sessionStorage.setItem('scf-keep', s.getAttribute('data-name')); } catch (x) {} }
    if (t.closest('.scf-done')) try { sessionStorage.removeItem('scf-keep'); } catch (x) {}
  }, true);
  var tries = 0;
  window.scfReopen = function reopen() {
    var n; try { n = sessionStorage.getItem('scf-keep'); } catch (x) {} if (!n) return;
    var s = document.querySelector('.scf-sec[data-name="' + n.replace(/"/g, '') + '"]');
    if (!s) { if (tries++ < 40) setTimeout(reopen, 150); return; }
    var root = s.closest('.scf'); if (window.innerWidth <= 767 && root) root.classList.add('scf-mob-open');
    s.classList.add('scf-open');
    window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 90);
  };
  window.scfReopen();
})();
/* SC filtry – tlačítka Zpět / Vymazat filtr / Vymazat vše */
(function () {
  var css = '.scf .scf-body label.filter-label:hover{background:#e3f3e8!important;border-color:#2a7d46!important;color:#1c5a32!important}.scf .scf-body input:checked+label.filter-label:hover{background:#246b3c!important;color:#fff!important}.scf .scf-foot{gap:8px;flex-wrap:wrap}.scf .scf-btn2{border:1px solid #2a7d46;background:#fff;color:#2a7d46;font-weight:700;padding:9px 16px;border-radius:999px;font-size:14px;cursor:pointer}.scf .scf-btn2:hover{background:#f3faf5}.scf .scf-active .scf-clear{border:0;background:none;color:#c62828;font-weight:700;font-size:13px;cursor:pointer;text-decoration:underline;padding:6px 4px}.scf .scf-body input:checked+label .filter-count{background:transparent!important;color:#d5ecdc!important}';
  var st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).appendChild(st);
  function base() { var p = location.pathname.split(':')[0]; if (p.slice(-1) !== '/') p += '/'; return location.origin + p; }
  function go(u) { try { sessionStorage.setItem('scf-prev', location.href); } catch (x) {} location.href = u; }
  function btn(t, f) { var b = document.createElement('button'); b.type = 'button'; b.className = 'scf-btn2'; b.textContent = t; b.addEventListener('click', f); return b; }
  function clearSec(s) {
    var ch = s.querySelectorAll('input[type=checkbox]:checked'); if (!ch.length) return;
    var u = new URL(location.href), pv = false;
    ch.forEach(function (i) { if (i.getAttribute('data-filter-code') === 'pv') { u.searchParams.delete('pv' + i.getAttribute('data-filter-id')); pv = true; } });
    go(pv ? u.toString() : ch[0].getAttribute('data-url'));
  }
  function add(root) {
    if (!root || root.getAttribute('data-scf-btns') === root.querySelectorAll('.scf-sec').length + '') return;
    root.querySelectorAll('.scf-sec').forEach(function (s) {
      var foot = s.querySelector('.scf-foot'); if (!foot) return; foot.querySelectorAll('.scf-btn2').forEach(function (b) { b.remove(); });
      var prev; try { prev = sessionStorage.getItem('scf-prev'); } catch (x) {}
      if (!foot.querySelector('.scf-back') && prev && prev !== location.href && prev.split('#')[0].indexOf(base().split('?')[0]) === 0) foot.insertBefore(btn('← Zpět', function () { try { sessionStorage.removeItem('scf-prev'); } catch (x) {} location.href = prev; }), foot.firstChild);
      if (!foot.querySelector('.scf-clr') && s.querySelector('input[type=checkbox]:checked')) foot.insertBefore(btn('Vymazat filtr', function () { clearSec(s); }), foot.lastChild);
    });
    var act = root.querySelector('.scf-active');
    document.querySelectorAll('.scf-clear').forEach(function (b) { b.remove(); }); if (act && act.querySelector('.scf-chip') && !act.querySelector('.scf-clrall')) { var c = document.createElement('button'); c.type = 'button'; c.className = 'scf-clear'; c.textContent = 'Vymazat vše'; c.addEventListener('click', function () { go(base()); }); act.appendChild(c); }
    root.setAttribute('data-scf-btns', root.querySelectorAll('.scf-sec').length + '');
  }
  // zapamatovat stav před každým výběrem (pro Zpět)
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.scf-body label.filter-label, .scf-chip')) try { sessionStorage.setItem('scf-prev', location.href); } catch (x) {} }, true);
  var orig = window.scFiltry; if (orig) window.scFiltry = function (r) { orig(r); add(r); };
  add(document.querySelector('.scf'));
})();

/* SC filtry – posuvník rozsahu pro THC a CBD (hodnoty zůstávají i jako dlaždice) */
(function () {
  var NAMES = ['THC', 'CBD'];
  var css = '.scf-range{margin:0 0 14px;padding:12px 14px 14px;border:1px solid #d7eadb;border-radius:12px;background:#f7fdf9}' +
    '.scf-range-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:0 0 10px;font-size:14px;color:#444}' +
    '.scf-range-val{font-weight:700;color:#1c2b23;font-size:16px}' +
    '.scf-range-track{position:relative;height:24px}' +
    '.scf-range-track:before{content:"";position:absolute;left:0;right:0;top:10px;height:4px;border-radius:4px;background:#d7eadb}' +
    '.scf-range-fill{position:absolute;top:10px;height:4px;border-radius:4px;background:#2a7d46}' +
    '.scf-range input[type=range]{position:absolute;left:0;top:0;width:100%;height:24px;margin:0;background:none;pointer-events:none;-webkit-appearance:none;appearance:none}' +
    '.scf-range input[type=range]::-webkit-slider-runnable-track{height:24px;background:none;border:0}' +
    '.scf-range input[type=range]::-moz-range-track{background:none;border:0}' +
    '.scf-range input[type=range]::-webkit-slider-thumb{pointer-events:auto;-webkit-appearance:none;width:24px;height:24px;margin-top:0;border-radius:50%;background:#fff;border:3px solid #2a7d46;box-shadow:0 1px 4px rgba(0,0,0,.2);cursor:pointer}' +
    '.scf-range input[type=range]::-moz-range-thumb{pointer-events:auto;width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid #2a7d46;box-shadow:0 1px 4px rgba(0,0,0,.2);cursor:pointer}' +
    '.scf-range input[type=range]:focus{outline:none}' +
    '.scf-range-ends{display:flex;justify-content:space-between;font-size:12px;color:#777;margin:2px 0 10px}' +
    '.scf-range-go{display:block;width:100%;padding:10px 12px;border:0;border-radius:10px;background:#2a7d46;color:#fff;font-weight:700;font-size:15px;cursor:pointer}' +
    '.scf-range-go:hover{background:#246b3c}.scf-range-go[disabled]{background:#9cc5aa;cursor:default}';
  var st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).appendChild(st);

  function num(t) { t = t.trim().replace(',', '.'); var m = t.match(/(<)?\s*(\d+(?:\.\d+)?)/); return m ? parseFloat(m[2]) - (m[1] ? 0.001 : 0) : NaN; }
  function fmt(it) { return it.label.replace(/\s+/g, ' ').replace(/^<\s*/, 'pod ').replace(/^≤\s*/, 'do '); }

  function build(s) {
    var body = s.querySelector('.scf-body'); if (!body || body.querySelector('.scf-range')) return;
    var items = [];
    body.querySelectorAll('input[type=checkbox][data-filter-code="pv"]').forEach(function (i) {
      var l = body.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(i.id) : i.id) + '"]'); if (!l) return;
      var t = l.childNodes[0] ? l.childNodes[0].textContent : l.textContent, v = num(t); if (isNaN(v)) return;
      var c = l.querySelector('.filter-count'), cnt = c ? parseInt(c.textContent.replace(/\D/g, ''), 10) || 0 : 0;
      items.push({ v: v, label: t.trim(), id: i.id.replace(/\D/g, ''), fid: i.getAttribute('data-filter-id'), on: i.checked, cnt: cnt });
    });
    if (items.length < 4) return;
    items.sort(function (a, b) { return a.v - b.v; });
    var n = items.length, lo = 0, hi = n - 1, onIdx = [];
    items.forEach(function (it, k) { if (it.on) onIdx.push(k); });
    if (onIdx.length) { lo = onIdx[0]; hi = onIdx[onIdx.length - 1]; }
    var start = lo + ',' + hi, fid = items[0].fid;
    var w = document.createElement('div'); w.className = 'scf-range';
    w.innerHTML = '<div class="scf-range-top"><span>Rozsah</span><span class="scf-range-val"></span></div>' +
      '<div class="scf-range-track"><div class="scf-range-fill"></div>' +
      '<input type="range" min="0" max="' + (n - 1) + '" step="1" value="' + lo + '" aria-label="' + s.getAttribute('data-name') + ' od">' +
      '<input type="range" min="0" max="' + (n - 1) + '" step="1" value="' + hi + '" aria-label="' + s.getAttribute('data-name') + ' do"></div>' +
      '<div class="scf-range-ends"><span>' + fmt(items[0]) + '</span><span>' + fmt(items[n - 1]) + '</span></div>' +
      '<button type="button" class="scf-range-go"></button>';
    var r = w.querySelectorAll('input[type=range]'), val = w.querySelector('.scf-range-val'), fill = w.querySelector('.scf-range-fill'), go = w.querySelector('.scf-range-go');
    function upd(e) {
      var a = +r[0].value, b = +r[1].value;
      if (a > b) { if (e && e.target === r[0]) { r[0].value = b; a = b; } else { r[1].value = a; b = a; } }
      val.textContent = a === b ? fmt(items[a]) : fmt(items[a]) + ' – ' + fmt(items[b]);
      fill.style.left = (n > 1 ? a / (n - 1) * 100 : 0) + '%'; fill.style.width = (n > 1 ? (b - a) / (n - 1) * 100 : 100) + '%';
      var sum = 0; for (var k = a; k <= b; k++) sum += items[k].cnt;
      var same = (a + ',' + b) === start;
      go.disabled = same; go.textContent = same ? 'Posuň a vyber rozsah' : 'Zobrazit' + (sum ? ' (' + sum + ')' : '');
      r[0].style.zIndex = a === n - 1 ? 3 : 1; r[1].style.zIndex = 2;
    }
    r[0].addEventListener('input', upd); r[1].addEventListener('input', upd);
    /* Shoptet filtry poslouchají change na všech inputech ve filtru a jinak by přesměrovaly na …/null/ */
    ['change', 'input', 'click'].forEach(function (ev) { w.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    go.addEventListener('click', function () {
      var a = +r[0].value, b = +r[1].value, ids = [];
      for (var k = a; k <= b; k++) ids.push(items[k].id);
      var u = new URL(location.href); u.searchParams.delete('page');
      u.pathname = u.pathname.replace(/\/strana-\d+\/?$/, '/');
      if (a === 0 && b === n - 1) u.searchParams.delete('pv' + fid); else u.searchParams.set('pv' + fid, ids.join(','));
      try { sessionStorage.setItem('scf-prev', location.href); sessionStorage.setItem('scf-keep', s.getAttribute('data-name')); } catch (x) {}
      location.href = u.toString().replace(/%2C/gi, ',');
    });
    var desc = body.querySelector('.scf-desc');
    body.insertBefore(w, desc ? desc.nextSibling : body.firstChild);
    upd();
    s.__scfRange = { items: items, on: onIdx, fid: fid };
  }
  /* souvislý rozsah (3+ hodnot) = jeden štítek „THC: 20 % – 31 %“ místo dvanácti */
  function chip(s) {
    var d = s.__scfRange, nm = s.getAttribute('data-name'), act = document.querySelector('.scf-active');
    if (!d || !act || act.querySelector('.scf-chip-range[data-name="' + nm + '"]')) return;
    var on = d.on; if (on.length < 3 || on[on.length - 1] - on[0] + 1 !== on.length) return;
    var old = [].filter.call(act.querySelectorAll('.scf-chip:not(.scf-clrall)'), function (b) { return b.textContent.indexOf(nm + ': ') === 0; });
    if (!old.length) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'scf-chip scf-chip-range'; b.setAttribute('data-name', nm);
    b.textContent = nm + ': ' + fmt(d.items[on[0]]) + ' – ' + fmt(d.items[on[on.length - 1]]);
    b.addEventListener('click', function () {
      var u = new URL(location.href); u.searchParams.delete('pv' + d.fid); u.searchParams.delete('page');
      try { sessionStorage.setItem('scf-prev', location.href); } catch (x) {}
      location.href = u.toString().replace(/%2C/gi, ',');
    });
    act.insertBefore(b, old[0]); old.forEach(function (o) { o.remove(); });
  }
  function all() { NAMES.forEach(function (nm) { document.querySelectorAll('.scf-sec[data-name="' + nm + '"]').forEach(function (s) { build(s); chip(s); }); }); }
  var orig = window.scFiltry; if (orig) window.scFiltry = function (r) { orig(r); all(); };
  var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(all, 80); }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') all(); else document.addEventListener('DOMContentLoaded', all);
})();


/* === Merch od seedbank – box v košíku (27. 11. 2026, zdroj kosik-merch/merch-kosik.js) === */
/* Merch od seedbank – box v košíku (náhrada doplňku FV Studio Cart Upsell)
   Vzhled: varianta 4 z nahled-kosik-merch-3-varianty.html (27. 11. 2026)
   - jen na /kosik/, vkládá se před blok „Vyberte si dárek“ (.cart-summary)
   - data živě z kategorie /merch/ (hlavní výpis #products), cache 30 min v sessionStorage
   - 9 karet: 3 nejlevnější + 6 náhodných; na mobilu 6 a „Zobrazit další“
   - vynechá: bez fotky (dočasně, než se fotky doplní), vyprodané, už v košíku
   - přidání: shoptet.cartShared.addToCart({priceId}); priceId se dotáhne z detailu až při kliknutí;
     varianty: počet kusů → nejlevnější skladem (papírky = 1 ks); jeden jiný parametr (Barva) → výběr v kartě;
     jinak detail
   - dárky pod boxem ve stejném vzhledu (styl scg-css, 27. 11. 2026)
   - SPUŠTĚNO PRO VŠECHNY 27. 11. 2026 (test přes ?merchtest zrušen) */
(function () {
  'use strict';
  var CACHE = 'scmMerchCache', TTL = 30 * 60 * 1000;
  try { localStorage.removeItem('scmMerchTest'); } catch (e) {}   // úklid po testu
  if (!/^\/kosik\/?$/.test(location.pathname)) return;

  // Dárky („Vyber si dárek“) ve vzhledu karet merche – jen CSS, výběr dál obsluhuje Shoptet (27. 11. 2026, zdroj darky-kosik.css)
  (function () { if (document.getElementById('scg-css')) return; var s = document.createElement('style'); s.id = 'scg-css'; s.textContent = ".cart-summary{font-family:Ubuntu,sans-serif}.cart-summary h2.h4{margin:0 0 4px;font-size:0;line-height:0;font-weight:700;color:#1c2b23;text-transform:none}.cart-summary h2.h4::before{content:\"Dárek k objednávce\";display:block;margin:0 0 4px;font-size:12px;line-height:1.4;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#2a7d46}.cart-summary h2.h4::after{content:\"Vyber si dárek\";display:block;font-size:22px;line-height:1.2;letter-spacing:-.02em;color:#1c2b23}.cart-summary .free-gifts-wrapper::before{content:\"Jeden si vyber, přibalíme ho zdarma.\";display:block;margin:0 0 16px;font-size:14.5px;line-height:1.5;color:#555}.cart-summary .free-gifts{display:grid!important;grid-template-columns:repeat(3,1fr);gap:12px;margin:0;padding:0 0 6px;list-style:none}.cart-summary .free-gifts li{position:relative;width:auto!important;max-width:none!important;margin:0!important;padding:10px 34px 10px 10px;border-radius:14px;background:#f7fdf9;border:1px solid #d7eadb!important;box-sizing:border-box;min-width:0;cursor:pointer;transition:border-color .15s,background .15s}.cart-summary .free-gifts li:hover{border-color:#2a7d46!important}.cart-summary .free-gifts li label{display:flex!important;gap:12px;align-items:center;margin:0;padding:0;cursor:pointer;min-width:0}.cart-summary .free-gifts-img{flex:0 0 64px;width:64px;height:64px;border-radius:10px;background:#fff;overflow:hidden;display:block;position:static}.cart-summary .free-gifts-img>img{width:100%;height:100%;object-fit:contain;display:block}.cart-summary .free-gifts-img-hover{display:none!important}.cart-summary .free-gift-label{display:block;min-width:0}.cart-summary .free-gift-name{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:13.5px;line-height:1.25;font-weight:700;color:#1c2b23;text-transform:none;letter-spacing:0}.cart-summary .free-gift-label::after{content:\"Zdarma\";display:inline-block;margin-top:6px;padding:3px 9px;border-radius:999px;background:#e3f3e8;color:#2a7d46;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}.cart-summary .free-gifts li input[type=radio]{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}.cart-summary .free-gifts li::after{content:\"\";position:absolute;top:50%;right:10px;width:20px;height:20px;margin-top:-10px;border-radius:999px;border:2px solid #b9d9c2;background:#fff;box-sizing:border-box}.cart-summary .free-gifts li.active,.cart-summary .free-gifts li:has(input:checked){border:2px solid #2a7d46!important;background:#eaf6ee;padding:9px 33px 9px 9px}.cart-summary .free-gifts li.active::after,.cart-summary .free-gifts li:has(input:checked)::after{content:\"✓\";border-color:#2a7d46;background:#2a7d46;color:#fff;font:700 12px/16px Ubuntu,sans-serif;text-align:center;right:9px}@media (max-width:991px){.cart-summary .free-gifts{grid-template-columns:1fr 1fr}}@media (max-width:640px){.cart-summary .free-gifts{grid-template-columns:1fr;gap:10px}}"; (document.head || document.documentElement).appendChild(s); })();

  var CSS = '' +
    '.scm{font-family:Ubuntu,sans-serif;color:#333;margin:8px 0 28px;padding:20px 0 8px;border-top:1px solid #d7eadb;border-bottom:1px solid #d7eadb}' +
    '.scm a{color:inherit;text-decoration:none}' +
    '.scm-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}' +
    '.scm-kicker{margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#2a7d46}' +
    '.scm-title{margin:0 0 4px;font-size:22px;line-height:1.2;font-weight:700;color:#1c2b23;letter-spacing:-.02em;text-transform:none}' +
    '.scm-title span{color:#2a7d46}' +
    '.scm-sub{margin:0 0 16px;font-size:14.5px;line-height:1.5;color:#555}' +
    '.scm .scm-all{font-size:13px;font-weight:700;color:#2a7d46;white-space:nowrap;margin-bottom:18px}' +
    '.scm .scm-all:hover{text-decoration:underline}' +
    '.scm-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding-bottom:6px}' +
    '.scm-item{display:flex;gap:12px;align-items:center;padding:10px 12px 10px 10px;border-radius:14px;background:#f7fdf9;border:1px solid #d7eadb;box-sizing:border-box;min-width:0}' +
    '.scm-item:hover{border-color:#2a7d46}' +
    '.scm-img{flex:0 0 64px;height:64px;border-radius:10px;background:#fff;overflow:hidden;display:block}' +
    '.scm-img img{width:100%;height:100%;object-fit:contain;display:block}' +
    '.scm-txt{min-width:0}' +
    '.scm-brand{display:block;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#2a7d46;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.scm .scm-name{display:block;font-size:13.5px;line-height:1.25;font-weight:700;color:#1c2b23;margin:1px 0 6px}' +
    '.scm .scm-name:hover{color:#2a7d46}' +
    '.scm-bot{display:flex;align-items:center;gap:8px}' +
    '.scm-price{font-weight:700;color:#1c2b23;white-space:nowrap}' +
    '.scm-add{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:2px solid #2a7d46;background:#fff;color:#2a7d46;font:700 18px/1 Ubuntu,sans-serif;border-radius:999px;cursor:pointer;transition:background .15s,color .15s}' +
    '.scm-add:hover,.scm-add.is-in{background:#2a7d46;color:#fff}' +
    '.scm-add.is-busy{opacity:.5;cursor:wait}' +
    '.scm-opts{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}' +
    '.scm-opt{font:700 11px/1 Ubuntu,sans-serif;padding:4px 8px;border:1px solid #cfe3d4;border-radius:999px;background:#fff;color:#1c2b23;cursor:pointer}' +
    '.scm-opt:hover{border-color:#2a7d46}' +
    '.scm-opt.is-on{border-color:#2a7d46;background:#2a7d46;color:#fff}' +
    '.scm-more{display:none;margin:4px 0 8px;width:100%;padding:10px;border:2px solid #2a7d46;background:#fff;color:#2a7d46;font:700 14px Ubuntu,sans-serif;border-radius:999px;cursor:pointer}' +
    '@media (max-width:991px){.scm-grid{grid-template-columns:1fr 1fr}}' +
    '@media (max-width:640px){.scm-grid{grid-template-columns:1fr;gap:10px}.scm .scm-all{margin-bottom:16px}' +
    '.scm:not(.is-open) .scm-item:nth-child(n+7){display:none}.scm:not(.is-open) .scm-more{display:block}}';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function splitName(n) {   // „Rolovací tácek plastový | Anesia Seeds“ → název + značka
    var p = n.split('|');
    return { name: p[0].trim(), brand: p.length > 1 ? p.slice(1).join('|').trim() : '' };
  }

  function parse(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var box = doc.getElementById('products');
    if (!box) return [];
    var out = [], seen = {};
    box.querySelectorAll('[data-micro="product"]').forEach(function (p) {
      var id = p.getAttribute('data-micro-product-id');
      var a = p.querySelector('a.name'), img = p.querySelector('a.image img');
      var off = p.querySelector('[data-micro="offer"]');
      if (!id || !a || !img || !off || seen[id]) return;
      seen[id] = 1;
      var src = img.getAttribute('data-src') || img.getAttribute('data-micro-image') || '';
      var priceTxt = (p.querySelector('.price-final strong') || {}).textContent || '';
      out.push({
        id: id,
        url: a.getAttribute('href'),
        title: a.textContent.replace(/\s+/g, ' ').trim(),
        img: src,
        price: parseFloat(off.getAttribute('data-micro-price')) || 0,
        priceTxt: priceTxt.replace(/\s+/g, ' ').trim(),
        // bez údaje = produkt s variantami (sklad až po výběru) → nechat; vyřadit jen výslovně vyprodané
        stock: !/OutOfStock|SoldOut|Discontinued/.test(off.getAttribute('data-micro-availability') || '')
      });
    });
    return out;
  }

  function load() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE) || 'null');
      if (c && Date.now() - c.t < TTL && c.cur === curKey()) return Promise.resolve(c.items);
    } catch (e) {}
    return fetch('/merch/', { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (h) {
      var items = parse(h);
      try { sessionStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), cur: curKey(), items: items })); } catch (e) {}
      return items;
    });
  }

  function curKey() { try { return (shoptet.config.currencySymbol || '') + ''; } catch (e) { return ''; } }

  function inCart() {
    var s = {};
    document.querySelectorAll('.cart-table a[href^="/"]').forEach(function (a) { s[a.getAttribute('href')] = 1; });
    return s;
  }

  function shuffle(a) {
    for (var k = a.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)); var t = a[k]; a[k] = a[j]; a[j] = t; }
    return a;
  }

  // Pořadí (zadání 27. 11. 2026): 3 nejlevnější papírky → 1 náhodný zapalovač → 5 náhodných z ostatního merche.
  // Oblečení nikdy. Bez fotky zatím ne (papírky King Size MIX se ukážou, až dostanou fotku).
  function pick(items) {
    var cart = inCart();
    var ok = items.filter(function (i) {
      return i.stock && i.img && !/missing_images/.test(i.img) && !cart[i.url] &&
        !/oble[cč]en|tri[cč]k|mikin|[cč]epic|k[sš]iltov|ripper/i.test(i.title + ' ' + i.url);
    });
    var isPap = function (i) { return /pap[ií]r/i.test(i.title); };
    var isLight = function (i) { return /zapalova/i.test(i.title); };
    var pap = ok.filter(isPap).sort(function (a, b) { return a.price - b.price; }).slice(0, 3);
    var light = shuffle(ok.filter(function (i) { return isLight(i) && pap.indexOf(i) < 0; })).slice(0, 1);
    var used = pap.concat(light);
    var rest = shuffle(ok.filter(function (i) { return used.indexOf(i) < 0; }));
    return used.concat(rest).slice(0, 9);
  }

  function card(i) {
    var n = splitName(i.title);
    return '<div class="scm-item" data-id="' + esc(i.id) + '" data-url="' + esc(i.url) + '">' +
      '<a class="scm-img" href="' + esc(i.url) + '" target="_blank" rel="noopener"><img src="' + esc(i.img) + '" alt="' + esc(i.title) + '" loading="lazy"></a>' +
      '<div class="scm-txt">' + (n.brand ? '<span class="scm-brand">' + esc(n.brand) + '</span>' : '') +
      '<a class="scm-name" href="' + esc(i.url) + '" target="_blank" rel="noopener">' + esc(n.name) + '</a>' +
      '<div class="scm-bot"><span class="scm-price">' + esc(i.priceTxt) + '</span>' +
      '<button type="button" class="scm-add" title="Přidat do košíku" aria-label="Přidat ' + esc(n.name) + ' do košíku">+</button></div></div></div>';
  }

  var lastPick = null;

  // po změně košíku: nechat dosavadní karty (bez těch, co už jsou v košíku) a doplnit do 9
  function refill(prev, items) {
    var cart = inCart();
    var keep = prev.filter(function (i) { return !cart[i.url]; });
    var urls = {}; keep.forEach(function (i) { urls[i.url] = 1; });
    var more = pick(items).filter(function (i) { return !urls[i.url]; });
    return keep.concat(more).slice(0, 9);
  }

  function render() {
    var summary = document.querySelector('.cart-content .cart-summary');
    if (!summary || document.querySelector('.scm')) return;
    load().then(function (items) {
      if (document.querySelector('.scm')) return;
      var list = lastPick ? refill(lastPick, items) : pick(items);
      lastPick = list;
      if (!list.length) return;
      if (!document.getElementById('scm-css')) {
        var st = document.createElement('style'); st.id = 'scm-css'; st.textContent = CSS; document.head.appendChild(st);
      }
      var el = document.createElement('section');
      el.className = 'scm';
      el.innerHTML = '<div class="scm-head"><div><p class="scm-kicker">Merch od seedbank</p>' +
        '<h3 class="scm-title">Přibal si <span>kus značky</span></h3>' +
        '<p class="scm-sub">Sběratelské kousky s logem výrobců.</p></div>' +
        '<a class="scm-all" href="/merch/">Celý merch →</a></div>' +
        '<div class="scm-grid">' + list.map(card).join('') + '</div>' +
        (list.length > 6 ? '<button type="button" class="scm-more">Zobrazit další</button>' : '');
      var s2 = document.querySelector('.cart-content .cart-summary');
      if (!s2) return;
      s2.parentNode.insertBefore(el, s2);
      watch(el);
    }).catch(function () {});
  }

  // JSON objekt za „necessaryVariantData = “ (varianty: id = priceId, isNotSoldOut, priceUnformatted)
  function variantData(h) {
    var i = h.indexOf('necessaryVariantData = {');
    if (i < 0) return null;
    i = h.indexOf('{', i);
    var d = 0, inStr = false;
    for (var k = i; k < h.length; k++) {
      var c = h[k];
      if (inStr) { if (c === '\\') k++; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') d++;
      else if (c === '}' && --d === 0) { try { return JSON.parse(h.slice(i, k + 1)); } catch (e) { return null; } }
    }
    return null;
  }

  // Co jde přidat (z detailu produktu, cache v sessionStorage):
  //  {pid}               bez variant, nebo varianty jen „Počet Ks“ apod. → nejlevnější skladem (papírky = 1 ks)
  //  {opts:[{label,pid}]} jeden jiný parametr (např. Barva) → v kartě tlačítka na výběr (zadání 27. 11. 2026)
  //  null                nic nejde / složitější varianty → „+“ otevře detail
  var QTY = /po[čc]et|ks\b|kus|balen|box/i, VKEY = 'scmVarCache', vmem = {};
  function readV() { try { var c = JSON.parse(sessionStorage.getItem(VKEY) || 'null'); return c && Date.now() - c.t < TTL ? c.m : {}; } catch (e) { return {}; } }
  function saveV(url, val) { try { var m = readV(); m[url] = val; sessionStorage.setItem(VKEY, JSON.stringify({ t: Date.now(), m: m })); } catch (e) {} }

  function info(url) {
    if (url in vmem) return Promise.resolve(vmem[url]);
    var m = readV();
    if (url in m) { vmem[url] = m[url]; return Promise.resolve(m[url]); }
    return fetch(url, { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (h) {
      var res = null, doc = new DOMParser().parseFromString(h, 'text/html');
      var f = doc.getElementById('product-detail-form');
      if (f) {
        var sels = f.querySelectorAll('select[name^="parameterValueId"]');
        if (!sels.length && !f.querySelector('select[name="priceId"], .variant-list')) {
          var ins = f.querySelectorAll('input[type="hidden"][name="priceId"]');
          if (ins.length === 1 && ins[0].value) res = { pid: ins[0].value };
        } else {
          var vd = variantData(h) || {}, keys = Object.keys(vd).filter(function (k) {
            var v = vd[k]; return v && v.id && v.isNotSoldOut && !v.zeroPrice;
          });
          var other = [].filter.call(sels, function (s) { return !QTY.test(s.getAttribute('data-parameter-name') || ''); });
          if (keys.length && !other.length) {            // jen počet kusů → nejlevnější
            keys.sort(function (a, b) { return (+vd[a].priceUnformatted) - (+vd[b].priceUnformatted); });
            res = { pid: String(vd[keys[0]].id) };
          } else if (keys.length && other.length === 1 && sels.length === 1) {   // jeden parametr (Barva…)
            var lab = {};
            [].forEach.call(other[0].options, function (o) { if (o.value) lab[o.value] = o.textContent.trim(); });
            var opts = keys.map(function (k) { var p = k.split('-'); return { label: lab[p[1]] || p[1], pid: String(vd[k].id) }; })
              .filter(function (o) { return o.label; });
            if (opts.length === 1) res = { pid: opts[0].pid };
            else if (opts.length > 1) res = { opts: opts, name: other[0].getAttribute('data-parameter-name') || '' };
          }
        }
      }
      vmem[url] = res; saveV(url, res);
      return res;
    });
  }

  // tlačítka s výběrem (Barva…) doplnit do karet, až je box vidět
  function decorate(box) {
    box.querySelectorAll('.scm-item').forEach(function (it) {
      if (it.getAttribute('data-dec')) return;
      it.setAttribute('data-dec', '1');
      info(it.getAttribute('data-url')).then(function (r) {
        if (!r || !r.opts) return;
        var w = document.createElement('div');
        w.className = 'scm-opts';
        w.setAttribute('role', 'group');
        w.setAttribute('aria-label', r.name || 'Varianta');
        w.innerHTML = r.opts.map(function (o, n) {
          return '<button type="button" class="scm-opt' + (n ? '' : ' is-on') + '" data-pid="' + esc(o.pid) + '" aria-pressed="' + (n ? 'false' : 'true') + '">' + esc(o.label) + '</button>';
        }).join('');
        var bot = it.querySelector('.scm-bot');
        bot.parentNode.insertBefore(w, bot);
      }).catch(function () {});
    });
  }
  function watch(box) {
    if (!('IntersectionObserver' in window)) { decorate(box); return; }
    var io = new IntersectionObserver(function (en) {
      if (en.some(function (x) { return x.isIntersecting; })) { io.disconnect(); decorate(box); }
    }, { rootMargin: '300px' });
    io.observe(box);
  }

  document.addEventListener('click', function (e) {
    var more = e.target.closest && e.target.closest('.scm-more');
    if (more) { more.closest('.scm').classList.add('is-open'); decorate(more.closest('.scm')); return; }
    var opt = e.target.closest && e.target.closest('.scm-opt');
    if (opt) {
      opt.parentNode.querySelectorAll('.scm-opt').forEach(function (o) { o.classList.remove('is-on'); o.setAttribute('aria-pressed', 'false'); });
      opt.classList.add('is-on'); opt.setAttribute('aria-pressed', 'true');
      return;
    }
    var b = e.target.closest && e.target.closest('.scm-add');
    if (!b || b.classList.contains('is-busy') || b.classList.contains('is-in')) return;
    var it = b.closest('.scm-item'), url = it.getAttribute('data-url');
    var chosen = it.querySelector('.scm-opt.is-on');
    b.classList.add('is-busy');
    (chosen ? Promise.resolve({ pid: chosen.getAttribute('data-pid') }) : info(url)).then(function (r) {
      var pid = r && (r.pid || (r.opts && r.opts[0].pid));
      if (!pid || !window.shoptet || !shoptet.cartShared || !shoptet.cartShared.addToCart) { location.href = url; return; }
      b.classList.remove('is-busy'); b.classList.add('is-in'); b.textContent = '✓';
      shoptet.cartShared.addToCart({ priceId: pid, amount: 1 });
    }).catch(function () { location.href = url; });
  });

  // Shoptet po změně košíku překresluje obsah → box vložit znovu
  ['ShoptetDOMCartContentLoaded', 'ShoptetCartUpdated', 'ShoptetDOMPageContentLoaded'].forEach(function (ev) {
    document.addEventListener(ev, function () { setTimeout(render, 50); });
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();

/* === ZIMA START === */
/* Zima na webu (27. 11. 2026) – zdroj pozadi-pohyb/zima-web.src.js, sestavuje build-zima.js
   - od 27. 11. do 31. 12.: vánoční ozdoby na rostlinách v pozadí + sněžení
   - leden a únor: jen sněžení; od března se nespustí nic (není co vypínat)
   - ozdoby = SVG vrstva nad obrázkem pozadí šablony (stejná velikost a opakování), bez dalšího stahování
   - sníh: jedno plátno přes okno, kliky propouští; pauza na skryté záložce; méně vloček na mobilu;
     „omezit pohyb“ v systému = bez sněhu */
(function () {
  'use strict';
  var now = new Date(), m = now.getMonth(), d = now.getDate();
  var ozdoby = (m === 10 && d >= 27) || m === 11;
  var snih = ozdoby || m === 0 || m === 1;
  if (!snih) return;

  function start() {
    var b = document.body;
    if (!b || b.getAttribute('data-sc-zima')) return;
    b.setAttribute('data-sc-zima', '1');

    // ozdoby: přidat vrstvu před obrázek pozadí šablony
    if (ozdoby) {
      var cs = getComputedStyle(b), bi = cs.backgroundImage;
      if (bi && bi.indexOf('background') > -1 && bi.indexOf('svg+xml') < 0) {
        b.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(SVG) + '"),' + bi;
        b.style.backgroundSize = '100% auto,' + cs.backgroundSize;
        b.style.backgroundPosition = '50% 0,' + cs.backgroundPosition;
        b.style.backgroundRepeat = 'repeat,' + cs.backgroundRepeat;
      }
    }

    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2147483000';
    b.appendChild(c);
    var x = c.getContext('2d'), W, H, D, F = [], on = false, mob = false, last = 0;

    function flake(any) {
      var z = Math.random();
      return { x: Math.random() * W, y: any ? Math.random() * H : -10, r: 1.5 + z * 4.2, v: .6 + z * 1.8,
        s: Math.random() * 6.28, w: .4 + Math.random() * .9, o: .55 + z * .45 };
    }
    function size() {
      D = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
      c.width = Math.round(W * D); c.height = Math.round(H * D); x.setTransform(D, 0, 0, D, 0, 0);
      mob = W < 768;
      var n = mob ? 50 : Math.round(Math.min(260, Math.max(60, W * H / 6500)));
      while (F.length < n) F.push(flake(true));
      F.length = n;
    }
    function step(ts) {
      if (!on) return;
      // mobil: kreslit 30× za sekundu (každý druhý snímek), pohyb ×2, aby vločky padaly stejně rychle
      if (mob && ts - last < 30) { requestAnimationFrame(step); return; }
      last = ts;
      var k = mob ? 2 : 1;
      x.clearRect(0, 0, W, H);
      for (var i = 0; i < F.length; i++) {
        var f = F[i];
        f.y += f.v * k; f.s += .012 * f.w * k; f.x += Math.sin(f.s) * .6 * f.w * k;
        if (f.y > H + 10) { F[i] = flake(false); continue; }
        if (f.x < -10) f.x = W + 10; else if (f.x > W + 10) f.x = -10;
        x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283);
        x.fillStyle = 'rgba(255,255,255,' + f.o + ')'; x.fill();
        x.lineWidth = .8; x.strokeStyle = 'rgba(120,150,175,' + (f.o * .55) + ')'; x.stroke();
      }
      requestAnimationFrame(step);
    }
    function go() { var v = !document.hidden; if (v && !on) { on = true; requestAnimationFrame(step); } else if (!v) on = false; }
    var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(size, 150); });
    document.addEventListener('visibilitychange', go);
    size(); go();
  }

  var SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" viewBox=\"0 0 1900 3228\" width=\"1900\" height=\"3228\"><defs><radialGradient id=\"lesk\" cx=\".35\" cy=\".3\" r=\".75\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\".85\"/><stop offset=\".25\" stop-color=\"#fff\" stop-opacity=\".25\"/><stop offset=\".6\" stop-color=\"#fff\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\".28\"/></radialGradient><g id=\"o\"><path d=\"M0 0 C-3 8 3 14 0 22\" fill=\"none\" stroke=\"#b08d3c\" stroke-width=\"2\"/><rect x=\"-7\" y=\"21\" width=\"14\" height=\"10\" rx=\"2\" fill=\"#d4b25a\" stroke=\"#9c7a2c\" stroke-width=\"1.2\"/><circle cx=\"0\" cy=\"54\" r=\"25\" fill=\"currentColor\"/><circle cx=\"0\" cy=\"54\" r=\"25\" fill=\"url(#lesk)\"/><ellipse cx=\"-9\" cy=\"44\" rx=\"6\" ry=\"4\" fill=\"#fff\" opacity=\".75\" transform=\"rotate(-30 -9 44)\"/></g></defs><g id=\"L\"><use xlink:href=\"#o\" color=\"#c8102e\" transform=\"translate(34 178) scale(.8)\"/><use xlink:href=\"#o\" color=\"#d9a520\" transform=\"translate(64 250) scale(.95)\"/><use xlink:href=\"#o\" color=\"#1f5fbf\" transform=\"translate(58 520) scale(.8)\"/><use xlink:href=\"#o\" color=\"#c8102e\" transform=\"translate(118 662) scale(1)\"/><use xlink:href=\"#o\" color=\"#d9a520\" transform=\"translate(88 880) scale(.85)\"/><use xlink:href=\"#o\" color=\"#8e9aa6\" transform=\"translate(128 1028) scale(.95)\"/><use xlink:href=\"#o\" color=\"#c8102e\" transform=\"translate(108 1262) scale(.9)\"/><use xlink:href=\"#o\" color=\"#1f5fbf\" transform=\"translate(62 1470) scale(.85)\"/></g><use xlink:href=\"#L\" transform=\"translate(0 1614)\"/><use xlink:href=\"#L\" transform=\"translate(1900 0) scale(-1 1)\"/><use xlink:href=\"#L\" transform=\"translate(1900 1614) scale(-1 1)\"/></svg>";
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
/* === ZIMA KONEC === */

/* === BLOG PRODUKTY (dlaždice produktů v článcích, 1. 12. 2026) === */
/* 1) tlačítko a.button na produkt → karta na místě; 2) odkazy na produkty v textu → blok „Genetiky z článku“ na konci (max 6).
   Ne v článcích s „thc“ v adrese ani v TOP 10 nejsilnějších. Fair Seeds nikdy. Načítá se až při přiblížení, data v sessionStorage 30 min. */
(function () {
  var SKIP = /thc|top-10-nejsilnejsich/i, MAXG = 6, TTL = 18e5, CK = 'scbp:';
  function run() {
    if (!/^\/blog\/[^/]+\/?$/.test(location.pathname) || SKIP.test(location.pathname)) return;
    var box = document.querySelector('.news-item-detail .text');
    if (!box) return;
    var prodPath = function (a) {
      var u = new URL(a.getAttribute('href'), location.origin);
      return u.origin === location.origin && /^\/[a-z0-9-]+\/$/.test(u.pathname) && !/^\/(blog|vyhledavani|kosik|znacka)\/$/.test(u.pathname) ? u.pathname : '';
    };
    var btns = [], seen = {}, inl = [];
    [].forEach.call(box.querySelectorAll('a[href]'), function (a) {
      var p = prodPath(a); if (!p) return;
      if (a.classList.contains('button')) { btns.push([a, p]); seen[p] = 1; }
    });
    [].forEach.call(box.querySelectorAll('a[href]'), function (a) {
      var p = prodPath(a); if (!p || a.classList.contains('button') || seen[p]) return;
      seen[p] = 1; inl.push(p);
    });
    if (!btns.length && !inl.length) return;

    css();
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var price = function (t) { t = (t || '').replace(/\s+/g, ' '); var m = t.match(/od [\d ,]+Kč/) || t.match(/[\d ,]+Kč/); return m ? m[0].trim().replace(/,\d\d(?= Kč)/, '') : ''; };

    /* fronta: max 3 souběžné dotazy */
    var q = [], act = 0;
    function pump() { while (act < 3 && q.length) { var j = q.shift(); act++; load(j[0]).then(j[1], function () { j[1](null); }).then(function () { act--; pump(); }); } }
    function get(p) { return new Promise(function (res) { q.push([p, res]); pump(); }); }
    function load(p) {
      try { var c = JSON.parse(sessionStorage.getItem(CK + p) || 'null'); if (c && Date.now() - c.t < TTL) return Promise.resolve(c.d); } catch (e) {}
      return fetch(p, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (h) {
        var d = h && new DOMParser().parseFromString(h, 'text/html'), o = null;
        if (d && d.body && d.body.classList.contains('type-product')) {
          var t = function (s) { var e = d.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
          var h1 = t('h1').split('|'), im = d.querySelector('.p-image img, .p-main-image img'), src = im ? im.getAttribute('src') || '' : '';
          var av = t('.availability-label');
          o = { n: h1[0].split(' – ')[0].trim(), b: (h1[1] || '').trim(),
            i: src.replace(/^https:\/\/cdn\.myshoptet\.com\/usr\/[^/]+\/user\/shop\/big\/([^?]+).*$/, '/user/shop/detail_small/$1'),
            p: price(t('.price-final')), s: price(t('.price-standard')), a: /zvolte/i.test(av) ? '' : av };
          if (/fair\s*seeds/i.test(o.b + ' ' + o.n)) o = null;
        }
        try { sessionStorage.setItem(CK + p, JSON.stringify({ t: Date.now(), d: o })); } catch (e) {}
        return o;
      });
    }
    function card(p, o) {
      var c = document.createElement('a'); c.className = 'sc-bp'; c.href = p;
      c.innerHTML = (o.i ? '<img src="' + esc(o.i) + '" alt="' + esc(o.n) + '" loading="lazy" decoding="async" width="76" height="76">' : '') +
        '<span class="sc-bp-i"><span class="sc-bp-n">' + esc(o.n) + '</span>' + (o.b ? '<span class="sc-bp-b">' + esc(o.b) + '</span>' : '') +
        (o.p ? '<span class="sc-bp-p">' + esc(o.p) + (o.s && o.s !== o.p ? '<s>' + esc(o.s.replace(/^od /, '')) + '</s>' : '') + '</span>' : '') +
        (o.a ? '<span class="sc-bp-a">' + esc(o.a) + '</span>' : '') + '</span><span class="sc-bp-c">Detail →</span>';
      return c;
    }
    function near(el, fn) {
      if (!('IntersectionObserver' in window)) return fn();
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: '800px 0px' });
      io.observe(el);
    }
    btns.forEach(function (x) {
      near(x[0], function () { get(x[1]).then(function (o) { if (o) x[0].replaceWith(card(x[1], o)); }); });
    });
    if (inl.length) {
      var g = document.createElement('div'); g.className = 'sc-bg'; g.hidden = true;
      g.innerHTML = '<h2>Genetiky z článku</h2><p>Odrůdy, o kterých se v textu píše, s aktuální cenou a skladem.</p><div class="sc-bg-l"></div>';
      var sn = document.createElement('div'); sn.style.height = '1px';
      box.appendChild(sn); box.appendChild(g);
      near(sn, function () {
        /* paralelně (fronta po 3), vkládá se v pořadí z článku */
        var l = g.querySelector('.sc-bg-l'), got = 0, list = inl.slice(0, 10), ps = list.map(get), i = 0;
        (function next() {
          if (got >= MAXG || i >= list.length) return;
          var p = list[i];
          ps[i++].then(function (o) { if (o && got < MAXG) { l.appendChild(card(p, o)); got++; g.hidden = false; } next(); });
        })();
      });
    }
  }
  function css() {
    if (document.getElementById('sc-bp-css')) return;
    var st = document.createElement('style'); st.id = 'sc-bp-css';
    st.textContent =
      '.sc-bp{display:flex;align-items:center;gap:14px;margin:14px 0 0;padding:12px;border:1px solid #e1e1e1;border-radius:10px;background:#fff;text-decoration:none!important;color:#333!important;transition:box-shadow .2s,border-color .2s}' +
      '.sc-bp:hover{border-color:#3aa87d;box-shadow:0 4px 14px rgba(20,75,63,.12)}' +
      '.sc-bp img{width:76px;height:76px;object-fit:contain;flex:0 0 76px;border-radius:6px;background:#f6f6f6}' +
      '.sc-bp-i{flex:1;min-width:0;line-height:1.3}' +
      '.sc-bp-n{display:block;font-weight:700;color:#144b3f;font-size:15px}' +
      '.sc-bp-b{display:block;font-size:12px;color:#777;margin-top:2px}' +
      '.sc-bp-p{display:block;margin-top:6px;font-size:15px;font-weight:700;color:#333}' +
      '.sc-bp-p s{font-weight:400;color:#999;font-size:13px;margin-left:6px}' +
      '.sc-bp-a{display:block;font-size:12px;color:#3aa87d;margin-top:2px}' +
      '.sc-bp-c{flex:0 0 auto;background:#144b3f;color:#fff;border-radius:5px;padding:10px 16px;font-weight:700;font-size:14px;white-space:nowrap}' +
      '.sc-bp:hover .sc-bp-c{background:#3aa87d}' +
      '.sc-bg{margin:40px 0 10px;padding:22px;border-radius:12px;background:#f3f8f5;border:1px solid #d6e9df}' +
      '.sc-bg[hidden]{display:none}' +
      '.sc-bg h2{margin:0 0 4px;color:#144b3f;font-size:22px}' +
      '.sc-bg>p{margin:0 0 6px;color:#555;font-size:14px}' +
      '.sc-bg-l{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}' +
      '@media (max-width:760px){.sc-bg-l{grid-template-columns:1fr}.sc-bg{padding:16px}}' +
      '@media (max-width:520px){.sc-bp{flex-wrap:wrap}.sc-bp-c{flex:1 0 100%;text-align:center}}';
    document.head.appendChild(st);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
/* === BLOG PRODUKTY KONEC === */
