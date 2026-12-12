/* =========================================================
   Quantum Capital: блог и статьи
   — /blog/: фильтр рубрик без перезагрузки; карточки плавно
     уходят, остальные переезжают на новые места (FLIP), новые
     проявляются; рубрика сохраняется в адресе (?cat=…)
   — статья: полоса прогресса чтения, оглавление с подсветкой
     текущего раздела, параллакс обложки, ссылки «поделиться»
   — заголовки с [data-split] режутся на строки по ширине экрана,
     чтобы появляться по строкам (data-reveal="lines" из sections.js)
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
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function plural(n, one, few, many) {
        var a = n % 10, b = n % 100;
        return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
    }

    /* =====================================================
       ЗАГОЛОВКИ ПО СТРОКАМ
       В разметке весь заголовок лежит в одной маске .line (без JS и до
       нарезки он просто виден/скрыт целиком). Здесь он режется на
       настоящие строки; при смене ширины — заново.
       ===================================================== */
    var splitEls = $$('[data-split]');
    splitEls.forEach(function (el) { el.setAttribute('data-text', el.textContent.replace(/[ \t\n\r]+/g, ' ').trim()); });
    function splitLines(el) {
        var words = el.getAttribute('data-text').split(' ');
        el.innerHTML = words.map(function (x) { return '<span class="sw">' + esc(x) + '</span>'; }).join(' ');
        var lines = [], top = null;
        $$('.sw', el).forEach(function (s) {
            var t = s.offsetTop;
            if (top === null || Math.abs(t - top) > 3) { lines.push([]); top = t; }
            lines[lines.length - 1].push(s.textContent);
        });
        el.innerHTML = lines.map(function (l) { return '<span class="line"><span>' + esc(l.join(' ')) + '</span></span>'; }).join('');
    }
    function splitAll() { splitEls.forEach(splitLines); }
    if (splitEls.length) {
        (d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve()).then(splitAll);
        var lastW = w.innerWidth, st = 0;
        w.addEventListener('resize', function () {
            if (w.innerWidth === lastW) return; // на телефонах resize приходит и от панели браузера
            lastW = w.innerWidth;
            clearTimeout(st); st = setTimeout(splitAll, 150);
        });
    }

    /* =====================================================
       /blog/: ФИЛЬТР РУБРИК
       ===================================================== */
    (function blogFilter() {
        var list = $('#bl-list');
        if (!list) return;
        var btns = $$('.bl-cat'), cards = $$('.bl-card', list), status = $('.bl__status');
        var current = 'all', seq = 0, running = [], timer = 0;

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
            if (status) status.textContent = 'Показано ' + n + ' ' + plural(n, 'статья', 'статьи', 'статей');

            if (!animate || reduce || !list.animate) {
                stopAll();
                cards.forEach(function (c) { c.hidden = !match(c, cat); });
                return;
            }

            // недоигранная перестановка: доводим состояние до конечного и начинаем новую
            stopAll();
            var token = ++seq;
            // появление при прокрутке больше не нужно: карточками управляет фильтр
            cards.forEach(function (c) { c.style.transition = 'none'; c.classList.add('is-in', 'is-done'); });

            var visible = cards.filter(function (c) { return !c.hidden; });
            var leaving = visible.filter(function (c) { return !match(c, cat); });
            var staying = visible.filter(function (c) { return match(c, cat); });
            var entering = cards.filter(function (c) { return c.hidden && match(c, cat); });
            var h0 = list.offsetHeight;

            leaving.forEach(function (c, i) {
                running.push(c.animate([
                    { opacity: 1, transform: 'none' },
                    { opacity: 0, transform: 'translate3d(0, 24px, 0) scale(.96)' }
                ], { duration: 360, delay: i * 40, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }));
            });

            timer = setTimeout(function () {
                if (token !== seq) return;
                var first = staying.map(function (c) { return c.getBoundingClientRect(); });
                running.forEach(function (a) { a.cancel(); });
                running = [];
                leaving.forEach(function (c) { c.hidden = true; });
                entering.forEach(function (c) { c.hidden = false; });
                var h1 = list.offsetHeight;

                staying.forEach(function (c, i) {
                    var r = c.getBoundingClientRect(), dx = first[i].left - r.left, dy = first[i].top - r.top;
                    if (Math.abs(dx) + Math.abs(dy) < 1) return;
                    running.push(c.animate([
                        { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0)' },
                        { transform: 'none' }
                    ], { duration: 950, easing: EXPO }));
                });
                entering.forEach(function (c, i) {
                    running.push(c.animate([
                        { opacity: 0, transform: 'translate3d(0, 48px, 0)' },
                        { opacity: 1, transform: 'none' }
                    ], { duration: 1000, delay: 80 + i * 90, easing: EXPO, fill: 'backwards' }));
                });
                // высота списка меняется плавно: подвал не прыгает
                if (Math.abs(h1 - h0) > 1) {
                    running.push(list.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 900, easing: EXPO }));
                }
            }, leaving.length ? 360 + (leaving.length - 1) * 40 : 0);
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
        update();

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
        if (cover && !reduce && 'IntersectionObserver' in w) {
            var on = false, raf = 0;
            var tick = function () {
                raf = 0;
                var r = cover.parentNode.getBoundingClientRect(), vh = w.innerHeight;
                var t = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
                cover.style.transform = 'translate3d(0,' + (t * 4.5).toFixed(3) + '%,0)';
            };
            var kick = function () { if (on && !raf) raf = requestAnimationFrame(tick); };
            new IntersectionObserver(function (e) { on = e[0].isIntersecting; kick(); }).observe(cover.parentNode);
            w.addEventListener('scroll', kick, { passive: true });
            w.addEventListener('resize', kick);
        }
    })();
})();
