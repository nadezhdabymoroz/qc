/* =========================================================
   Quantum Capital: страница «Команда и карьера» (/team/)
   — карточки команды появляются шторкой (по колонкам, со ступенькой);
   — параллакс: фото первого экрана, фото на весь экран, фото в карточках;
     на десктопе колонки «шахматки» едут с разной скоростью;
   — на телефоне карточки — лента со стрелками (нативная прокрутка + snap).
   Все расчёты в одном rAF и только пока блок на экране.
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function onReady(fn) {
        if (w.QC_READY || !d.getElementById('preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }

    var grid = $('#tm-grid'), slider = $('#tm-slider');
    var cards = grid ? $$('.tm-card', grid) : [];
    var heroMedia = $('#tm-hero-media'), heroPic = heroMedia && $('.tmhero__pic', heroMedia);
    var wide = $('#tm-wide'), widePic = wide && $('.tmwide__pic', wide);

    /* ---------- Появление карточек ---------- */
    (function reveal() {
        if (!cards.length) return;
        if (reduce || !('IntersectionObserver' in w)) { cards.forEach(function (c) { c.classList.add('is-in', 'is-done'); }); return; }
        var io = new IntersectionObserver(function (entries) {
            // карточки, вошедшие в кадр вместе, открываются слева направо со ступенькой
            var batch = entries.filter(function (e) { return e.isIntersecting; })
                .sort(function (a, b) { return a.boundingClientRect.left - b.boundingClientRect.left; });
            batch.forEach(function (e, i) {
                var c = e.target;
                c.style.setProperty('--d', (i * .14).toFixed(2) + 's');
                c.classList.add('is-in');
                io.unobserve(c);
                setTimeout(function () { c.classList.add('is-done'); }, 2200 + i * 140);
            });
        }, { rootMargin: '0px 0px -12% 0px', threshold: .01 });
        onReady(function () { cards.forEach(function (c) { io.observe(c); }); });
    })();

    /* ---------- Параллакс ---------- */
    var desk = w.matchMedia('(min-width: 1025px)');
    var cols = [];           // номер колонки каждой карточки
    var colCount = 0;
    var vis = { hero: true, team: false, wide: false };

    function measureCols() {
        var lefts = [];
        cards.forEach(function (c) { var l = Math.round(c.offsetLeft); if (lefts.indexOf(l) < 0) lefts.push(l); });
        lefts.sort(function (a, b) { return a - b; });
        colCount = lefts.length;
        cols = cards.map(function (c) { return lefts.indexOf(Math.round(c.offsetLeft)); });
    }
    // сдвиг колонки: в «шахматке» на 4 колонки — вторая и четвёртая, в сетке на 3 — средняя
    function colFactor(k) {
        if (colCount >= 4) return k % 2 === 1 ? 1 : 0;
        if (colCount === 3) return k === 1 ? .7 : 0;
        return 0;
    }
    // доля прохождения блока через экран: 0 — верх блока у низа экрана, 1 — низ блока у верха
    function travel(top, h, vh) { return clamp((vh - top) / (vh + h), 0, 1); }

    var raf = 0;
    function frame() {
        raf = 0;
        var vh = w.innerHeight, vw = w.innerWidth;

        if (heroPic && vis.hero) {
            var hr = heroMedia.getBoundingClientRect(), sy = w.pageYOffset || 0;
            // фото уезжает медленнее страницы: сдвиг с нуля на старте до запаса 12%, когда фото уходит с экрана
            var hy = clamp(sy / (hr.top + sy + hr.height), 0, 1) * hr.height * .12;
            heroPic.style.transform = 'translate3d(0,' + hy.toFixed(1) + 'px,0)';
        }

        if (widePic && vis.wide) {
            var wr = wide.getBoundingClientRect();
            var wt = travel(wr.top, wr.height, vh);
            widePic.style.transform = 'translate3d(0,' + ((wt - .5) * 2 * wr.height * .085).toFixed(1) + 'px,0) scale(' + (1.08 - .08 * wt).toFixed(4) + ')';
        }

        if (cards.length && vis.team) {
            var base = slider.getBoundingClientRect().top;
            var amp = desk.matches ? vw * .03 : 0;      // амплитуда сдвига колонки
            cards.forEach(function (c, i) {
                var top = base + c.offsetTop, h = c.offsetHeight;
                var t = travel(top, h, vh), m = (t - .5) * 2;
                var off = amp ? -m * amp * colFactor(cols[i]) : 0;
                c.style.transform = off ? 'translate3d(0,' + off.toFixed(1) + 'px,0)' : '';
                var pic = c.firstElementChild.firstElementChild;
                pic.style.transform = 'translate3d(0,' + (m * c.firstElementChild.offsetHeight * .045).toFixed(1) + 'px,0)';
            });
        }
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }

    if (!reduce) {
        if ('IntersectionObserver' in w) {
            var watch = function (el, key) {
                if (!el) return;
                new IntersectionObserver(function (e) { vis[key] = e[0].isIntersecting; if (vis[key]) kick(); }, { rootMargin: '120px 0px' }).observe(el);
            };
            watch(heroMedia, 'hero'); watch(slider, 'team'); watch(wide, 'wide');
        } else { vis.team = vis.wide = true; }
        w.addEventListener('scroll', kick, { passive: true });
        var rt = 0;
        w.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { measureCols(); kick(); }, 120); });
        measureCols(); kick();
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { measureCols(); kick(); });
        w.addEventListener('load', function () { measureCols(); kick(); });
    }

    /* ---------- Лента на телефоне: стрелки ---------- */
    (function strip() {
        if (!grid || !slider) return;
        var prev = $('[data-dir="-1"]', slider), next = $('[data-dir="1"]', slider);
        if (!prev || !next) return;
        function step() { return cards[0] ? cards[0].offsetWidth + (parseFloat(getComputedStyle(grid).columnGap) || 8) : grid.clientWidth; }
        var mob = w.matchMedia('(max-width: 600px)');
        function upd() {
            var max = grid.scrollWidth - grid.clientWidth;
            prev.disabled = grid.scrollLeft <= 4;
            next.disabled = grid.scrollLeft >= max - 4;
            // текущая карточка: её текст виден, у соседних — скрыт
            slider.classList.toggle('is-strip', mob.matches);
            var cur = next.disabled ? cards.length - 1 : Math.round(grid.scrollLeft / step());
            cards.forEach(function (c, k) { c.classList.toggle('is-current', k === cur); });
            // высота ленты — по текущей карточке: под коротким описанием не остаётся пустоты
            grid.style.height = mob.matches && cards[cur] ? cards[cur].offsetHeight + 'px' : '';
        }
        [prev, next].forEach(function (b) {
            b.addEventListener('click', function () {
                var dir = +b.getAttribute('data-dir');
                // к ближайшей карточке, а не на фиксированный шаг: лента всегда встаёт ровно
                var i = Math.round(grid.scrollLeft / step()) + dir;
                grid.scrollTo({ left: clamp(i, 0, cards.length - 1) * step(), behavior: reduce ? 'auto' : 'smooth' });
            });
        });
        grid.addEventListener('scroll', function () { w.requestAnimationFrame(upd); }, { passive: true });
        w.addEventListener('resize', upd);
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(upd);
        upd();
    })();
})();
