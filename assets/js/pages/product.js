/* =========================================================
   Детальные страницы стратегий и фондов
   Иконка продукта на первом экране, счётчики цифр, рамка с цифрами,
   дуги результативности, полосы долей инструментов,
   закреплённая сцена «Подход к инвестированию», окна с отчетами.
   Только transform/opacity (и clip-path у коротких полос), циклы — пока видно.
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window, html = d.documentElement;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var desk = w.matchMedia('(min-width: 1025px)');
    var SVGNS = 'http://www.w3.org/2000/svg';

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function onReady(fn) {
        if (w.QC_READY || !d.getElementById('preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }
    // однократно: элемент появился на экране
    function once(els, fn, opts) {
        els = els.filter(Boolean);
        if (!els.length) return;
        if (!('IntersectionObserver' in w) || reduce) { els.forEach(fn); return; }
        var io = new IntersectionObserver(function (es) {
            es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fn(e.target); } });
        }, opts || { rootMargin: '0px 0px -12% 0px' });
        onReady(function () { els.forEach(function (el) { io.observe(el); }); });
    }

    /* =====================================================
       СЧЁТЧИКИ: data-to, data-dec, data-pre, data-suf, data-grp, data-sep
       ===================================================== */
    function fmt(el, v) {
        var dec = +(el.getAttribute('data-dec') || 0), grp = el.getAttribute('data-grp'), sep = el.getAttribute('data-sep') || '.';
        var s = Math.abs(v).toFixed(dec), neg = v < 0 && +s !== 0;
        var p = s.split('.');
        if (grp) p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, grp);
        return (neg ? '-' : '') + (el.getAttribute('data-pre') || '') + p.join(sep) + (el.getAttribute('data-suf') || '');
    }
    var counters = $$('[data-to]');
    if (!reduce) counters.forEach(function (el) { el.textContent = fmt(el, 0); });
    function count(el, dur, delay) {
        if (!el || !el.hasAttribute('data-to')) return;
        var to = +el.getAttribute('data-to');
        if (reduce) { el.textContent = fmt(el, to); return; }
        setTimeout(function () {
            var t0 = performance.now(), was = null, node = el.childNodes.length === 1 && el.firstChild.nodeType === 3 ? el.firstChild : null;
            (function tick(t) {
                var p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
                var s = fmt(el, p === 1 ? to : to * e);
                if (s !== was) { was = s; if (node) node.data = s; else el.textContent = s; }
                if (p < 1) requestAnimationFrame(tick);
            })(t0);
        }, delay || 0);
    }

    /* =====================================================
       ЦИФРЫ В РАМКЕ
       ===================================================== */
    once([$('.pr-stats')], function (el) { el.classList.add('is-on'); }, { rootMargin: '0px' });
    // несколько блоков на экране сразу (ряд карточек, цифры) — по очереди, сверху вниз
    function inTurn(step, fn) {
        var n = 0, reset = 0;
        return function (el) {
            var k = n++;
            if (!reset) reset = setTimeout(function () { n = 0; reset = 0; }, 0);
            if (k) setTimeout(fn, k * step, el); else fn(el);
        };
    }
    function statOn(el, at) {
        if (el.classList.contains('is-on')) return;
        if (at) el.style.setProperty('--d', at + 'ms');
        el.classList.add('is-on');
        count($('[data-to]', el), 720, 100 + (at || 0));
    }
    // цифры стоят в общей лесенке появления (data-reveal="slot", см. sections.js):
    // после заголовка и текста над ними, раньше меморандума под ними
    $$('.pr-stat').forEach(function (el) {
        if (reduce || !('IntersectionObserver' in w)) { statOn(el, 0); return; }
        el.addEventListener('qc:reveal', function (e) { statOn(el, e.detail.at); }, { once: true });
    });

    /* =====================================================
       РЕЗУЛЬТАТИВНОСТЬ: дуги строятся по реальному размеру графика
       и прорисовываются по очереди (маска с пунктиром)
       ===================================================== */
    (function chart() {
        var box = $('#pr-chart');
        if (!box) return;
        var plot = $('.pr-chart__plot', box), svg = $('.pr-chart__svg', box);
        var dots = $$('.pr-chart__dot', box), items = $$('.pr-chart__item', box);
        // высоты дуг — доли высоты графика (макет: 339, 557, 243, 166 из 566); из таблицы приходят свои
        var FR = [.599, .984, .429, .293];
        // форма дуги из макета (нормирована 0..1): почти вертикальный взлёт, мягкая вершина
        var A = [[0, 1], [-.002, .679], [.092, 0], [.5, 0], [.927, 0], [1.002, .646], [1, 1]];
        var built = '';
        dots.forEach(function (dt, k) { dt.style.transitionDelay = (k ? k * .8 + .45 : .05) + 's'; });
        items.forEach(function (it, k) { it.style.setProperty('--i', k); });

        function el(tag, attrs, parent) {
            var n = d.createElementNS(SVGNS, tag);
            for (var a in attrs) n.setAttribute(a, attrs[a]);
            if (parent) parent.appendChild(n);
            return n;
        }
        function build() {
            var W = plot.clientWidth, H = plot.clientHeight;
            if (!W || !H) return;
            var key = W + 'x' + H;
            if (key === built) return;
            built = key;
            var r = dots[0].offsetWidth / 2, base = H - r;
            var xs = dots.map(function (dt) { return W * parseFloat(dt.style.getPropertyValue('--x')) / 100; });
            svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
            while (svg.firstChild) svg.removeChild(svg.firstChild);
            var defs = el('defs', {}, svg);
            var g = el('linearGradient', { id: 'pr-chart-grad', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: H }, defs);
            el('stop', { 'stop-color': '#02726e' }, g); el('stop', { offset: 1, 'stop-color': '#003c3a' }, g);
            for (var i = 0; i < xs.length - 1; i++) {
                var x0 = xs[i], x1 = xs[i + 1], ww = x1 - x0, h = FR[i] * H, top = base - h;
                var P = A.map(function (p) { return [(x0 + p[0] * ww).toFixed(1), (top + p[1] * h).toFixed(1)]; });
                var dd = 'M' + P[0] + 'C' + P[1] + ' ' + P[2] + ' ' + P[3] + 'C' + P[4] + ' ' + P[5] + ' ' + P[6];
                // наконечник: две короткие линии назад от конца, по касательной
                var ex = +P[6][0], ey = +P[6][1], dx = ex - P[5][0], dy = ey - P[5][1], L = Math.hypot(dx, dy) || 1, s = Math.max(4, r * .55);
                dx /= L; dy /= L;
                function rot(a) { var c = Math.cos(a), sn = Math.sin(a); return [(ex - (dx * c - dy * sn) * s).toFixed(1), (ey - (dx * sn + dy * c) * s).toFixed(1)]; }
                var head = 'M' + rot(.6) + 'L' + ex + ' ' + ey + 'L' + rot(-.6);
                var m = el('mask', { id: 'pr-arc-m' + i, maskUnits: 'userSpaceOnUse', x: -20, y: -20, width: W + 40, height: H + 40, class: 'pr-chart__mask' }, defs);
                var mp = el('path', { d: dd, pathLength: 1 }, m);
                mp.style.setProperty('--i', i);
                var grp = el('g', { mask: 'url(#pr-arc-m' + i + ')' }, svg);
                el('path', { d: dd, class: 'pr-chart__arc' }, grp);
                el('path', { d: head, class: 'pr-chart__head' }, grp);
            }
        }
        if ('ResizeObserver' in w) new ResizeObserver(function () { build(); }).observe(plot);
        else w.addEventListener('resize', build);
        build();
        // таблица assets/data/<имя>.csv: значение и высота дуги для каждого показателя по порядку
        function fill(data) {
            items.forEach(function (it, k) {
                var r = data.rows[k] || [], v = w.QC_CHARTS.num(r[1]), h = w.QC_CHARTS.num(r[2]);
                if (v != null) $('[data-to]', it).setAttribute('data-to', v);
                if (h != null) FR[k] = clamp(h, 0, 100) / 100;
            });
            built = '';
            build();
        }
        // таблица не загрузилась: остаются числа, записанные в странице при сборке
        w.QC_CHARTS.load(box.getAttribute('data-src')).then(fill, function () {}).then(function () { once([box], function () {
            build();
            box.classList.add('is-on');
            items.forEach(function (it, k) { count($('[data-to]', it), 540, desk.matches ? k * 800 + 350 : k * 120); });
        }, { rootMargin: '0px 0px -25% 0px' }); });
    })();

    /* =====================================================
       ИНСТРУМЕНТЫ: полоса доли растёт, процент считается
       ===================================================== */
    once($$('.pr-tool'), inTurn(90, function (el) { // шаг как у карточек (card, 90 мс)
        el.classList.add('is-on');
        count($('.pr-tool__pct', el), 660, 150);
    }), { rootMargin: '0px 0px -15% 0px' });

    /* =====================================================
       ПОДХОД К ИНВЕСТИРОВАНИЮ
       Десктоп: сцена закреплена, этап = доля пройденной прокрутки.
       Планшет/телефон: обычный список, точка загорается, когда этап дошёл до середины экрана.
       ===================================================== */
    (function steps() {
        var sec = $('#pr-steps');
        if (!sec) return;
        var list = $('.pr-steps__list', sec), items = $$('.pr-step', sec), n = items.length, cur = -1;
        function set(k) {
            if (k === cur) return;
            cur = k;
            items.forEach(function (it, i) {
                it.classList.toggle('is-active', i === k);
                it.classList.toggle('is-past', i < k);
                it.classList.toggle('is-future', i > k);
            });
        }
        function upd() {
            var vh = innerHeight;
            if (desk.matches) {
                var t = -sec.getBoundingClientRect().top / vh;
                set(clamp(Math.floor((t + .25) / .7), 0, n - 1));
            } else {
                var k = 0;
                items.forEach(function (it, i) { if (it.getBoundingClientRect().top < vh * .62) k = i; });
                set(k);
            }
        }
        var ticking = false;
        function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; upd(); }); } }
        var active = false;
        if ('IntersectionObserver' in w) {
            new IntersectionObserver(function (es) {
                var on = es[0].isIntersecting;
                if (on && !active) { w.addEventListener('scroll', onScroll, { passive: true }); upd(); }
                if (!on && active) w.removeEventListener('scroll', onScroll);
                active = on;
            }, { rootMargin: '20% 0px' }).observe(sec);
        } else w.addEventListener('scroll', onScroll, { passive: true });
        w.addEventListener('resize', function () { cur = -1; upd(); });
        if (desk.addEventListener) desk.addEventListener('change', function () { cur = -1; upd(); });
        upd();
        // клик по метке этапа на десктопе — прокрутка к нему
        items.forEach(function (it, i) {
            var mark = $('.pr-step__mark', it);
            mark.style.cursor = 'pointer';
            mark.addEventListener('click', function () {
                if (!desk.matches) return;
                var y = sec.getBoundingClientRect().top + w.pageYOffset + (i * .7 + .1) * innerHeight;
                if (w.QC_LENIS) w.QC_LENIS.scrollTo(y, { duration: 1.2 }); else w.scrollTo({ top: y, behavior: 'smooth' });
            });
        });
        if (list && !('IntersectionObserver' in w)) list.classList.add('is-in');
    })();

    /* =====================================================
       ОКНА С ОТЧЕТАМИ (выбор года / месяца)
       ===================================================== */
    (function docs() {
        var modals = $$('.pr-docs');
        if (!modals.length) return;
        var openEl = null, lastFocus = null;
        modals.forEach(function (m) { d.body.appendChild(m); }); // из <main> — иначе окно окажется под шапкой
        function open(m) {
            if (openEl) close();
            openEl = m; lastFocus = d.activeElement;
            m.classList.add('is-open'); m.setAttribute('aria-hidden', 'false');
            html.classList.add('is-modal'); d.body.style.overflow = 'hidden';
            if (w.QC_LENIS) w.QC_LENIS.stop();
            setTimeout(function () { var a = $('.pr-docs__item', m); if (a) a.focus({ preventScroll: true }); }, 450);
        }
        function close() {
            if (!openEl) return;
            openEl.classList.remove('is-open'); openEl.setAttribute('aria-hidden', 'true');
            html.classList.remove('is-modal'); d.body.style.overflow = '';
            if (w.QC_LENIS) w.QC_LENIS.start();
            openEl = null;
            if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
        }
        $$('[data-pr-docs]').forEach(function (b) {
            b.addEventListener('click', function () { var m = d.getElementById(b.getAttribute('data-pr-docs')); if (m) open(m); });
        });
        modals.forEach(function (m) { $$('[data-pr-close]', m).forEach(function (b) { b.addEventListener('click', close); }); });
        d.addEventListener('keydown', function (e) {
            if (!openEl) return;
            if (e.key === 'Escape') close();
            if (e.key === 'Tab') {
                var f = $$('button, a[href]', openEl);
                if (!f.length) return;
                if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
                else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
            }
        });
    })();
})();
