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
            var t0 = performance.now(), dur = 720, node = el.firstChild, was = '';
            (function tick(t) {
                var p = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(2, -10 * p);
                var s = fmt(p === 1 ? to : to * e);
                if (s !== was) { was = s; node.data = s; }
                if (p < 1) requestAnimationFrame(tick);
            })(t0);
        });
    });

    /* ---------- График ---------- */
    (function chart() {
        var fig = $('#ml-chart');
        if (!fig) return;
        var plot = $('.ml-chart__plot', fig), svg = $('.ml-chart__bars', fig);
        var curve = [1], num = w.QC_CHARTS.num; // доли высоты столбиков, по порядку строк таблицы
        var NS = 'http://www.w3.org/2000/svg';
        var path, Wd = 0, Ht = 0, xs = [], hs = [], grown = reduce ? 1 : 0, started = false;

        // высота столбика в точке u ∈ [0..1] — линейная интерполяция по строкам таблицы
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
        /* Таблица assets/data/machine-learning.csv: высота линий и число маркера в той строке, где он стоит.
           Высота маркера считается по его числу: шкала SCALE подобрана по макету (у телефона она своя),
           число выше шкалы сдвигает её верх, поэтому маркер не выходит за рисунок. */
        var MARKS = [['.ml-mark--qc', 2], ['.ml-mark--sp', 3]], SCALE = { '--h': [64.7, 147.7], '--h-sm': [112.7, 145.9] };
        function fill(data) {
            var rows = data.rows.filter(function (r) { return num(r[1]) != null; });
            curve = rows.map(function (r) { return num(r[1]) / 100; });
            if (curve.length < 2) throw new Error('в таблице меньше двух строк');
            var top = 0, said = [];
            var marks = MARKS.map(function (m) {
                var i = rows.findIndex(function (r) { return num(r[m[1]]) != null; });
                var v = i < 0 ? null : num(rows[i][m[1]]);
                if (v != null) top = Math.max(top, v);
                return { node: $(m[0], fig), i: i, v: v, name: data.head[m[1]] };
            });
            marks.forEach(function (m) {
                m.node.hidden = m.v == null;
                if (m.v == null) return;
                m.node.style.setProperty('--x', (m.i / (rows.length - 1) * 100).toFixed(2) + '%');
                for (var k in SCALE) {
                    var lo = SCALE[k][0], hi = Math.max(SCALE[k][1], lo + (top - lo) / .97);
                    m.node.style.setProperty(k, (clamp((m.v - lo) / (hi - lo), .08, 1) * 100).toFixed(1) + '%');
                }
                $('.ml-mark__tag', m.node).textContent = m.v.toFixed(2);
                said.push(m.name + ' ' + m.v.toFixed(2));
            });
            plot.setAttribute('aria-label', plot.getAttribute('aria-label') + ': ' + said.join(', '));
            var years = $$('.ml-chart__years span', fig), ends = [rows[0][0], rows[rows.length - 1][0]];
            years.forEach(function (s, k) { if (ends[k]) s.textContent = s.textContent.replace(/\d{4}/, ends[k]); });
        }
        function start() {
            if ('ResizeObserver' in w) {
                var last = '';
                new ResizeObserver(function (e) {
                    var r = e[0].contentRect, key = Math.round(r.width) + 'x' + Math.round(r.height);
                    if (key !== last && r.width > 0) { last = key; build(); }
                }).observe(plot);
            } else { w.addEventListener('resize', build); build(); }
            onceIn(plot, grow, '0px 0px -18% 0px');
        }
        w.QC_CHARTS.load(fig.getAttribute('data-src')).then(function (data) { fill(data); start(); }).catch(function (e) {
            fig.hidden = true; // таблицы нет или она испорчена: пустой график не показываем
            if (w.console) console.error('График не построен: ' + e.message);
        });
    })();
})();
