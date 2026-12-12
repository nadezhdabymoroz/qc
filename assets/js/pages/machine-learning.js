/* =========================================================
   «Машинное обучение»: шарики обходят пунктирный квадрат,
   счётчики результатов, график из вертикальных линий,
   который вырастает волной слева направо, затем поднимаются маркеры.
   ========================================================= */
(function () {
    'use strict';

    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function onReady(fn) {
        if (w.QC_READY || !$('#preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }
    function onceIn(el, fn, margin) {
        if (!('IntersectionObserver' in w)) { fn(); return; }
        var io = new IntersectionObserver(function (e) {
            if (e[0].isIntersecting) { io.disconnect(); fn(); }
        }, { rootMargin: margin || '0px 0px -12% 0px', threshold: .01 });
        onReady(function () { io.observe(el); });
    }

    /* ---------- Счётчики ---------- */
    $$('[data-count]').forEach(function (el) {
        var to = parseFloat(el.getAttribute('data-count')), dec = +(el.getAttribute('data-dec') || 0);
        function fmt(v) { return v.toFixed(dec); }
        if (reduce) return;
        el.textContent = fmt(0);
        onceIn(el, function () {
            var t0 = performance.now(), dur = 1800;
            (function tick(t) {
                var p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(2, -10 * p);
                el.textContent = fmt(p === 1 ? to : to * e);
                if (p < 1) requestAnimationFrame(tick);
            })(t0);
        });
    });

    /* ---------- График ---------- */
    (function chart() {
        var fig = $('#ml-chart');
        if (!fig) return;
        var plot = $('.ml-chart__plot', fig), svg = $('.ml-chart__bars', fig);
        var curve = fig.getAttribute('data-curve').split(',').map(function (v) { return +v / 1000; });
        var NS = 'http://www.w3.org/2000/svg';
        var path, Wd = 0, Ht = 0, xs = [], hs = [], grown = reduce ? 1 : 0, started = false;

        // высота столбика в точке u ∈ [0..1] — линейная интерполяция по точкам с qc.kz
        function at(u) {
            var f = u * (curve.length - 1), i = Math.floor(f), t = f - i;
            return i >= curve.length - 1 ? curve[curve.length - 1] : curve[i] + (curve[i + 1] - curve[i]) * t;
        }
        function build() {
            Wd = plot.clientWidth; Ht = plot.clientHeight;
            if (!Wd || !Ht) return;
            var bars = parseFloat(w.getComputedStyle(plot).getPropertyValue('--bars')) || .91;
            var step = Math.max(2.6, Wd / 183), n = Math.floor(Wd / step) + 1;
            step = (Wd - 1) / (n - 1);
            xs = []; hs = [];
            for (var i = 0; i < n; i++) { xs.push(.5 + i * step); hs.push(Ht * bars * at(i / (n - 1))); }
            svg.setAttribute('viewBox', '0 0 ' + Wd + ' ' + Ht);
            svg.innerHTML = '<defs><linearGradient id="ml-bars-grad" x1="0" y1="0" x2="0" y2="' + Ht + '" gradientUnits="userSpaceOnUse">' +
                '<stop stop-color="#02726e"/><stop offset="1" stop-color="#003c3a"/></linearGradient></defs>';
            path = d.createElementNS(NS, 'path');
            path.setAttribute('stroke', 'url(#ml-bars-grad)');
            path.setAttribute('stroke-width', '1');
            path.setAttribute('stroke-opacity', '.5');
            path.setAttribute('fill', 'none');
            path.setAttribute('shape-rendering', 'crispEdges');
            svg.appendChild(path);
            draw(grown);
        }
        // t — общий прогресс роста; каждая линия стартует чуть позже соседки слева
        function draw(t) {
            if (!path) return;
            var s = '', n = xs.length;
            for (var i = 0; i < n; i++) {
                var local = clamp((t * 1.6 - (i / n) * .6), 0, 1);
                var e = 1 - Math.pow(1 - local, 3);
                var h = hs[i] * e;
                if (h > .5) s += 'M' + xs[i].toFixed(1) + ' ' + Ht + 'V' + (Ht - h).toFixed(1);
            }
            path.setAttribute('d', s);
        }
        function grow() {
            if (started) return;
            started = true;
            fig.classList.add('is-in');
            if (reduce) { grown = 1; draw(1); fig.classList.add('is-marked'); return; }
            var t0 = performance.now(), dur = 2200, marked = false;
            (function tick(now) {
                grown = clamp((now - t0) / dur, 0, 1);
                draw(grown);
                if (!marked && grown > .55) { marked = true; fig.classList.add('is-marked'); }
                if (grown < 1) requestAnimationFrame(tick);
            })(t0);
        }
        if ('ResizeObserver' in w) {
            var last = '';
            new ResizeObserver(function (e) {
                var r = e[0].contentRect, key = Math.round(r.width) + 'x' + Math.round(r.height);
                if (key !== last && r.width > 0) { last = key; build(); }
            }).observe(plot);
        } else { w.addEventListener('resize', build); build(); }
        onceIn(plot, grow, '0px 0px -18% 0px');
    })();
})();
