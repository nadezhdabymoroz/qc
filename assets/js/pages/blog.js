/* =========================================================
   Quantum Capital: блог и статьи
   — /blog/: фильтр рубрик без перезагрузки; карточки не переезжают:
     все видимые гаснут, подходящие под рубрику появляются заново,
     с нуля; рубрика сохраняется в адресе (?cat=…)
   — статья: полоса прогресса чтения, оглавление с подсветкой
     текущего раздела, параллакс обложки, ссылки «поделиться»
   Анимации — только transform/opacity; циклы rAF — пока блок виден.
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var EXPO = 'cubic-bezier(.16, 1, .3, 1)';

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function plural(n, one, few, many) {
        var a = n % 10, b = n % 100;
        return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
    }

    /* =====================================================
       /blog/: ФИЛЬТР РУБРИК
       ===================================================== */
    (function blogFilter() {
        var list = $('#bl-list');
        if (!list) return;
        var btns = $$('.bl-cat'), cards = $$('.bl-card', list), status = $('.bl__status');
        var current = 'all', seq = 0, running = [], timer = 0, OUT = 280;

        function match(card, cat) { return cat === 'all' || card.getAttribute('data-cat') === cat; }
        function stopAll() { running.forEach(function (a) { a.cancel(); }); running = []; clearTimeout(timer); }

        function apply(cat, animate) {
            if (cat === current) return;
            current = cat;
            btns.forEach(function (b) {
                var on = b.getAttribute('data-cat') === cat;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            try { history.replaceState(null, '', cat === 'all' ? location.pathname : location.pathname + '?cat=' + cat); } catch (e) {}
            var n = cards.filter(function (c) { return match(c, cat); }).length;
            if (status) status.textContent = d.documentElement.lang === 'en' ? n + (n === 1 ? ' article' : ' articles') + ' shown'
                : 'Показано ' + n + ' ' + plural(n, 'статья', 'статьи', 'статей');

            if (!animate || reduce || !list.animate) {
                stopAll();
                cards.forEach(function (c) { c.hidden = !match(c, cat); });
                return;
            }

            // недоигранная смена рубрики: доводим состояние до конечного и начинаем новую
            stopAll();
            var token = ++seq;
            // появление при прокрутке больше не нужно: карточками управляет фильтр
            cards.forEach(function (c) { c.style.transition = 'none'; c.classList.add('is-in', 'is-done'); });

            // карточки не переезжают: всё видимое гаснет, затем подходящие
            // под рубрику появляются заново, с нуля, одна за другой
            var visible = cards.filter(function (c) { return !c.hidden; });
            var next = cards.filter(function (c) { return match(c, cat); });
            var h0 = list.offsetHeight;

            visible.forEach(function (c) {
                running.push(c.animate([
                    { opacity: 1 },
                    { opacity: 0 }
                ], { duration: OUT, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }));
            });

            timer = setTimeout(function () {
                if (token !== seq) return;
                running.forEach(function (a) { a.cancel(); });
                running = [];
                cards.forEach(function (c) { c.hidden = !match(c, cat); });
                var h1 = list.offsetHeight;

                next.forEach(function (c, i) {
                    running.push(c.animate([
                        { opacity: 0, transform: 'translate3d(0, 48px, 0)' },
                        { opacity: 1, transform: 'none' }
                    ], { duration: 1000, delay: Math.min(i, 8) * 90, easing: EXPO, fill: 'backwards' }));
                });
                // высота списка меняется плавно: подвал не прыгает
                if (Math.abs(h1 - h0) > 1) {
                    running.push(list.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 900, easing: EXPO }));
                }
            }, visible.length ? OUT : 0);
        }

        btns.forEach(function (b) {
            b.addEventListener('click', function () { apply(b.getAttribute('data-cat'), true); });
        });

        // рубрика из адреса: /blog/?cat=poleznoe или /blog/#poleznoe (бывшие /article-category/…/)
        var q = '';
        try { q = new URLSearchParams(location.search).get('cat') || ''; } catch (e) {}
        q = q || location.hash.replace('#', '');
        if (q && btns.some(function (b) { return b.getAttribute('data-cat') === q; })) apply(q, false);
    })();

    /* =====================================================
       СТАТЬЯ
       ===================================================== */
    (function article() {
        var art = $('.ar[data-article]');
        if (!art) return;
        var body = $('.ar__body', art);

        // ---------- ссылки «поделиться» — на текущий адрес страницы ----------
        var url = encodeURIComponent(location.origin + location.pathname);
        var title = encodeURIComponent(d.title.replace(/\s+—\s+Quantum Capital\s*$/, ''));
        if (/^https?:/.test(location.protocol)) {
            $$('[data-share]', art).forEach(function (a) {
                var k = a.getAttribute('data-share');
                a.href = k === 'tg' ? 'https://t.me/share/url?url=' + url + '&text=' + title
                    : k === 'in' ? 'https://www.linkedin.com/sharing/share-offsite/?url=' + url
                    : 'https://www.facebook.com/sharer/sharer.php?u=' + url;
            });
        }

        // ---------- полоса прогресса и оглавление ----------
        var bar = d.createElement('div');
        bar.className = 'rd-progress';
        bar.setAttribute('aria-hidden', 'true');
        d.body.appendChild(bar);

        var links = $$('.ar-toc__list a', art);
        var secs = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); });
        var active = -2, ticking = false;

        function update() {
            ticking = false;
            var vh = w.innerHeight, r = body.getBoundingClientRect();
            var p = clamp(-r.top / Math.max(1, r.height - vh * .75), 0, 1);
            bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
            if (!secs.length) return;
            var a = -1;
            for (var i = 0; i < secs.length; i++) if (secs[i] && secs[i].getBoundingClientRect().top < vh * .4) a = i;
            if (a !== active) {
                active = a;
                links.forEach(function (l, j) { l.classList.toggle('is-active', j === a); });
            }
        }
        w.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
        w.addEventListener('resize', update);
        requestAnimationFrame(update); // не при запуске скрипта: замер заставил бы браузер лишний раз считать раскладку

        links.forEach(function (a) {
            a.addEventListener('click', function (e) {
                var t = d.getElementById(a.getAttribute('href').slice(1));
                if (!t) return;
                e.preventDefault();
                var header = d.getElementById('header'), off = -((header ? header.offsetHeight : 0) + 24);
                if (w.QC_LENIS) w.QC_LENIS.scrollTo(t, { offset: off, duration: 1.4 });
                else w.scrollTo({ top: t.getBoundingClientRect().top + w.pageYOffset + off, behavior: reduce ? 'auto' : 'smooth' });
                try { history.replaceState(null, '', '#' + t.id); } catch (err) {}
            });
        });

        // ---------- параллакс обложки (только пока она на экране) ----------
        var cover = $('.ar-cover__in', art);
        if (cover && !reduce && !d.documentElement.classList.contains('is-touch') && 'IntersectionObserver' in w) {
            var on = false, raf = 0;
            var tick = function () {
                raf = 0;
                var r = cover.parentNode.getBoundingClientRect(), vh = w.innerHeight;
                var t = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
                cover.style.transform = 'translate3d(0,' + (t * 4.5).toFixed(3) + '%,0)';
            };
            var kick = function () { if (on && !raf) raf = requestAnimationFrame(tick); };
            new IntersectionObserver(function (e) { on = e[0].isIntersecting; kick(); }).observe(cover.parentNode);
            // в том же кадре, что и плавная прокрутка: иначе фото отстаёт на кадр и дрожит
            if (w.QC_LENIS) w.QC_LENIS.on('scroll', function () { if (on) tick(); });
            else w.addEventListener('scroll', kick, { passive: true });
            w.addEventListener('resize', kick);
        }

        // ---------- фото статьи открываются, только когда картинка готова ----------
        // Отложенная загрузка не успевала к началу появления: обрезка проходила по пустому месту,
        // а фото потом выскакивало целиком. Теперь появление ждёт загрузки (is-loaded, blog.css),
        // а сами картинки начинают грузиться в фоне сразу после загрузки страницы.
        var figs = $$('.ar-cover[data-reveal="clip"], .ar-fig[data-reveal="clip"]', art);
        figs.forEach(function (f) {
            var img = $('img', f);
            if (!img) return;
            var ok = function () { img.decoding = 'sync'; f.classList.add('is-loaded'); }; // sync: при перерисовке фото не пропадает на время повторного чтения
            var ready = function () { (img.decode ? img.decode() : Promise.resolve()).then(ok, ok); };
            if (img.complete && img.naturalWidth) ready();
            else { img.addEventListener('load', ready, { once: true }); img.addEventListener('error', ok, { once: true }); }
        });
        var eager = function () { figs.forEach(function (f) { var img = $('img', f); if (img && img.loading === 'lazy') img.loading = 'eager'; }); };
        if (d.readyState === 'complete') eager(); else w.addEventListener('load', eager, { once: true });
    })();
})();
