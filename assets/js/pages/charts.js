/* =========================================================
   Quantum Capital: графики по таблицам из assets/data/*.csv

   Чтобы изменить график, откройте его таблицу в Excel, поправьте числа,
   сохраните и обновите страницу: и русская, и английская версии берут одну таблицу.
   Пересобирать страницы не нужно. Строк можно добавить или убрать сколько угодно.

   Таблица: разделитель «;», первая строка — заголовки, дробная часть через запятую
   или точку, пустая ячейка — нет данных, дата — ДД.ММ.ГГГГ.

   QC_CHARTS.load(адрес) отдаёт таблицу другим скриптам (product.js, machine-learning.js).
   Здесь же рисуются графики статей — <figure class="qc-chart" data-src="…">:
     data-chart="bars"  — столбики по месяцам: столбец 1 — номер месяца, 2 — значение
     data-chart="lines" — линии по датам; на каждой .qc-chart__panel свои ряды:
       <li data-col="2" data-kind="line|soft|area|band" data-dec="0">Подпись</li>
       line — основная линия, soft — тонкая серая, area — заливка от нуля (зелёная снизу,
       красная сверху), band — пунктир ± от нуля; data-col — номер столбца таблицы
     data-min, data-max — край шкалы (если данные выходят за него, шкала расширится сама),
     data-log — логарифмическая шкала
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window, NS = 'http://www.w3.org/2000/svg';
    var LANG = d.documentElement.lang === 'en' ? 'en' : 'ru';
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }

    /* =====================================================
       ТАБЛИЦА
       ===================================================== */
    function num(s) {
        s = String(s == null ? '' : s).replace(/[\s  %]/g, '').replace(/[−–]/, '-').replace(',', '.');
        return s === '' || isNaN(s) ? null : +s;
    }
    function time(s) {
        s = String(s || '').trim();
        var m = /^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})/.exec(s);
        if (m) return Date.UTC(+m[3], m[2] - 1, +m[1]);
        m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(s);
        return m ? Date.UTC(+m[1], (m[2] || 1) - 1, +(m[3] || 1)) : null;
    }
    function parse(buf) {
        var text;
        // Excel может сохранить файл и в UTF-8, и в кодировке Windows
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('windows-1251').decode(buf); }
        var lines = text.replace(/^﻿/, '').split(/\r\n|\n|\r/).filter(function (l) { return /[^;,\t\s]/.test(l); });
        if (!lines.length) throw new Error('пустая таблица');
        var sep = lines[0].indexOf(';') >= 0 ? ';' : lines[0].indexOf('\t') >= 0 ? '\t' : ',';
        var rows = lines.map(function (l) {
            return l.split(sep).map(function (c) { return c.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"'); });
        });
        return { head: rows[0], rows: rows.slice(1) };
    }
    var cache = {};
    function load(src) {
        // no-cache: браузер каждый раз спрашивает сервер, не изменилась ли таблица
        return cache[src] || (cache[src] = fetch(src, { cache: 'no-cache' }).then(function (r) {
            if (!r.ok) throw new Error(src + ': ' + r.status);
            return r.arrayBuffer();
        }).then(parse));
    }
    w.QC_CHARTS = { load: load, num: num, time: time };

    /* =====================================================
       ОБЩЕЕ ДЛЯ ГРАФИКОВ СТАТЕЙ
       ===================================================== */
    function fmt(v, dec) { return v.toFixed(dec || 0).replace('-', '−').replace(/^−(0(\.0+)?)$/, '$1'); }
    function month(i, style) {
        var s = new Intl.DateTimeFormat(LANG, { month: style, timeZone: 'UTC' }).format(Date.UTC(2023, i, 15)).replace('.', '');
        return style === 'short' ? s.slice(0, 3) : s.charAt(0).toUpperCase() + s.slice(1);
    }
    function el(cls, parent, text) {
        var n = d.createElement('span');
        n.className = cls;
        if (text != null) n.textContent = text;
        parent.appendChild(n);
        return n;
    }
    function svg(tag, attrs, parent) {
        var n = d.createElementNS(NS, tag);
        for (var a in attrs) n.setAttribute(a, attrs[a]);
        parent.appendChild(n);
        return n;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    // круглые деления шкалы
    function steps(min, max, want) {
        var raw = (max - min) / want, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), k = raw / p;
        var s = (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10) * p, out = [];
        for (var v = Math.ceil(min / s - 1e-9) * s; v <= max + s * 1e-9; v += s) out.push(Math.abs(v) < s * 1e-6 ? 0 : v);
        return out;
    }
    function attr(n, name) { return n.hasAttribute(name) ? +n.getAttribute(name) : null; }
    // крайние значения: по данным, но не уже, чем data-min / data-max
    function range(node, vals, pad) {
        var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), gap = (hi - lo || 1) * pad, a = attr(node, 'data-min'), b = attr(node, 'data-max');
        return [a != null && a <= lo ? a : lo - gap, b != null && b >= hi ? b : hi + gap];
    }
    function watch(node, fn) {
        var last = '';
        function run() {
            var key = node.clientWidth + 'x' + node.clientHeight;
            if (key !== last && node.clientWidth) { last = key; fn(); }
        }
        if ('ResizeObserver' in w) new ResizeObserver(run).observe(node); else w.addEventListener('resize', run);
        run();
    }
    function reveal(fig) {
        if (reduce || !('IntersectionObserver' in w)) { fig.classList.add('is-in'); return; }
        var io = new IntersectionObserver(function (e) {
            if (e[0].isIntersecting) { io.disconnect(); fig.classList.add('is-in'); }
        }, { rootMargin: '0px 0px -20% 0px' });
        io.observe(fig);
    }

    /* =====================================================
       СТОЛБИКИ ПО МЕСЯЦАМ
       ===================================================== */
    function bars(fig, data) {
        var plot = $('.qc-chart__plot', fig), dec = attr(fig, 'data-dec') || 0;
        var rows = data.rows.map(function (r) { return [num(r[0]), num(r[1])]; }).filter(function (r) { return r[0] >= 1 && r[0] <= 12 && r[1] != null; });
        var box = range(fig, rows.map(function (r) { return r[1]; }).concat(0), 0), span = box[1] - box[0] || 1;
        clear(plot);
        plot.style.setProperty('--zero', (box[1] / span * 100) + '%');
        el('qc-chart__zero', plot);
        rows.forEach(function (r, i) {
            var col = el('qc-bar' + (r[1] < 0 ? ' qc-bar--down' : ''), plot);
            col.style.setProperty('--i', i);
            col.style.setProperty('--h', (Math.abs(r[1]) / span * 100) + '%');
            col.style.left = (i / rows.length * 100) + '%';
            col.style.width = (100 / rows.length) + '%';
            el('qc-bar__mark', col);
            el('qc-bar__val', col, fmt(r[1], dec));
            el('qc-bar__name', col, month(r[0] - 1, 'short'));
        });
        plot.setAttribute('aria-label', plot.getAttribute('aria-label') + ': ' + rows.map(function (r) { return month(r[0] - 1, 'long') + ' ' + fmt(r[1], dec); }).join(', '));
        reveal(fig);
    }

    /* =====================================================
       ЛИНИИ ПО ДАТАМ: панели одна под другой с общей осью времени
       ===================================================== */
    var uid = 0;
    function lines(fig, data) {
        var pts = data.rows.map(function (r) { return { t: time(r[0]), v: r.map(num) }; })
            .filter(function (p) { return p.t != null; }).sort(function (a, b) { return a.t - b.t; });
        var t0 = pts[0].t, t1 = pts[pts.length - 1].t;
        var panels = $$('.qc-chart__panel', fig).map(function (node) {
            return {
                node: node, plot: $('.qc-chart__plot', node), log: node.hasAttribute('data-log'), id: 'qc-ch' + (++uid),
                rows: $$('[data-col]', node).map(function (li) {
                    return { col: +li.getAttribute('data-col') - 1, kind: li.getAttribute('data-kind') || 'line', dec: attr(li, 'data-dec') || 0, name: li.textContent.trim() };
                })
            };
        });
        panels.forEach(function (p) {
            var vals = [];
            pts.forEach(function (q) { p.rows.forEach(function (s) { var v = q.v[s.col]; if (v != null) { vals.push(v); if (s.kind === 'band') vals.push(-v); } }); });
            p.dom = range(p.node, vals, p.log ? 0 : .06);
            if (p.log) p.dom = [p.dom[0] / 1.12, p.dom[1] * 1.12];
            p.y = function (v) {
                var k = p.log ? Math.log(v / p.dom[0]) / Math.log(p.dom[1] / p.dom[0]) : (v - p.dom[0]) / (p.dom[1] - p.dom[0]);
                return p.H * (1 - k);
            };
            clear(p.plot);
            p.axis = el('qc-chart__axis', p.plot);
            p.svg = svg('svg', { class: 'qc-chart__svg', 'aria-hidden': 'true' }, p.plot);
            p.cross = el('qc-chart__cross', p.plot);
            p.dots = p.rows.map(function (s) { return s.kind === 'line' ? el('qc-chart__dot', p.plot) : null; });
        });
        var main = panels[0].plot, W = 0;
        function x(t) { return (t - t0) / (t1 - t0) * W; }
        // линия с разрывами на пустых ячейках
        function path(p, col, sign) {
            var s = '', on = false;
            pts.forEach(function (q) {
                var v = q.v[col];
                if (v == null) { on = false; return; }
                s += (on ? 'L' : 'M') + x(q.t).toFixed(1) + ' ' + p.y(v * sign).toFixed(1);
                on = true;
            });
            return s;
        }
        function area(p, col) {
            var s = '', run = [], z = p.y(0).toFixed(1);
            function flush() {
                if (run.length > 1) s += 'M' + x(run[0].t).toFixed(1) + ' ' + z + run.map(function (q) { return 'L' + x(q.t).toFixed(1) + ' ' + p.y(q.v[col]).toFixed(1); }).join('') + 'L' + x(run[run.length - 1].t).toFixed(1) + ' ' + z + 'Z';
                run = [];
            }
            pts.forEach(function (q) { if (q.v[col] == null) flush(); else run.push(q); });
            flush();
            return s;
        }
        function ticks(p) {
            if (!p.log) return steps(p.dom[0], p.dom[1], Math.max(2, Math.min(5, Math.round(p.H / 44))));
            var out = [], last = null;
            for (var e = Math.floor(Math.log(p.dom[0]) / Math.LN10); e <= 12 && Math.pow(10, e) <= p.dom[1]; e++)
                [1, 2, 3, 4, 5, 7].forEach(function (m) { var v = m * Math.pow(10, e); if (v >= p.dom[0] && v <= p.dom[1] && (last == null || p.y(last) - p.y(v) >= 18)) { out.push(v); last = v; } });
            return out;
        }
        function build() {
            W = main.clientWidth;
            var y0 = new Date(t0).getUTCFullYear(), y1 = new Date(t1).getUTCFullYear(), each = 1;
            [1, 2, 4, 5, 10, 20].some(function (k) { each = k; return W / ((t1 - t0) / 31557600000) * k >= 64; });
            panels.forEach(function (p, n) {
                p.H = p.plot.clientHeight;
                clear(p.axis); clear(p.svg);
                p.svg.setAttribute('viewBox', '0 0 ' + W + ' ' + p.H);
                ticks(p).forEach(function (v) {
                    var g = el('qc-chart__grid' + (v === 0 && p.dom[0] < 0 ? ' qc-chart__grid--zero' : ''), p.axis);
                    g.style.top = p.y(v).toFixed(1) + 'px';
                    el('qc-chart__tick', g, fmt(v, v % 1 ? 1 : 0));
                });
                for (var yr = Math.ceil(y0 / each) * each; yr <= y1; yr += each) {
                    var X = x(Date.UTC(yr, 0, 1));
                    if (X < 0) continue;
                    var c = el('qc-chart__year', p.axis);
                    c.style.left = X.toFixed(1) + 'px';
                    if (n === panels.length - 1) el('', c, yr);
                }
                var z = Math.max(0, Math.min(p.H, p.y(0)));
                p.rows.forEach(function (s) {
                    if (s.kind === 'area') {
                        var defs = svg('defs', {}, p.svg), shape = area(p, s.col);
                        [['up', 0, z], ['down', z, p.H - z]].forEach(function (h) {
                            svg('rect', { x: 0, y: h[1], width: W, height: Math.max(0, h[2]) }, svg('clipPath', { id: p.id + h[0] }, defs));
                            svg('path', { d: shape, class: 'qc-area qc-area--' + h[0], 'clip-path': 'url(#' + p.id + h[0] + ')' }, p.svg);
                        });
                    } else if (s.kind === 'band') {
                        svg('path', { d: path(p, s.col, 1) + path(p, s.col, -1), class: 'qc-line qc-line--band' }, p.svg);
                    } else svg('path', { d: path(p, s.col, 1), class: 'qc-line qc-line--' + s.kind }, p.svg);
                });
            });
            hide();
        }

        /* ---------- подсказка: вертикальная линия через все панели и значения на эту дату ---------- */
        var tip = el('qc-chart__tip', fig), cur = -1;
        tip.setAttribute('aria-live', 'polite');
        function hide() { cur = -1; fig.classList.remove('is-hover'); }
        function near(t) {
            var a = 0, b = pts.length - 1;
            while (b - a > 1) { var m = (a + b) >> 1; if (pts[m].t < t) a = m; else b = m; }
            return t - pts[a].t < pts[b].t - t ? a : b;
        }
        function show(i) {
            if (i === cur) return;
            cur = i;
            var q = pts[i], X = x(q.t), dt = new Date(q.t);
            clear(tip);
            el('qc-chart__tip-date', tip, month(dt.getUTCMonth(), 'long') + ' ' + dt.getUTCFullYear());
            panels.forEach(function (p) {
                p.cross.style.transform = 'translateX(' + X.toFixed(1) + 'px)';
                p.rows.forEach(function (s, k) {
                    var v = q.v[s.col], dot = p.dots[k];
                    if (dot) {
                        dot.style.opacity = v == null ? 0 : '';
                        if (v != null) dot.style.transform = 'translate(' + X.toFixed(1) + 'px,' + p.y(v).toFixed(1) + 'px)';
                    }
                    if (v == null) return;
                    var row = el('qc-chart__tip-row', tip);
                    el('qc-key qc-key--' + (s.kind === 'area' ? (v < 0 ? 'down' : 'up') : s.kind), row);
                    el('qc-chart__tip-val', row, (s.kind === 'band' ? '±' : '') + fmt(v, s.dec));
                    el('qc-chart__tip-name', row, s.tip || s.name);
                });
            });
            fig.classList.add('is-hover');
            var f = fig.getBoundingClientRect(), m = main.getBoundingClientRect(), left = m.left - f.left + X, tw = tip.offsetWidth;
            left = left + 16 + tw > f.width ? left - 16 - tw : left + 16;
            tip.style.transform = 'translate(' + Math.max(4, left).toFixed(0) + 'px,' + (m.top - f.top).toFixed(0) + 'px)';
        }
        // короткое имя ряда для подсказки, если подпись в легенде длинная
        panels.forEach(function (p) { $$('[data-col]', p.node).forEach(function (li, k) { p.rows[k].tip = li.getAttribute('data-tip'); }); });
        function at(e) {
            var r = main.getBoundingClientRect(), px = e.clientX - r.left;
            show(near(t0 + Math.max(0, Math.min(1, px / r.width)) * (t1 - t0)));
        }
        panels.forEach(function (p) {
            p.plot.addEventListener('pointermove', at);
            p.plot.addEventListener('pointerdown', at);
            p.plot.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
            p.plot.addEventListener('blur', hide);
            p.plot.addEventListener('keydown', function (e) {
                var by = { ArrowLeft: -1, ArrowRight: 1, PageUp: -50, PageDown: 50 }[e.key];
                if (e.key === 'Escape') { hide(); return; }
                if (!by) return;
                e.preventDefault();
                show(Math.max(0, Math.min(pts.length - 1, (cur < 0 ? pts.length - 1 : cur + by))));
            });
        });
        d.addEventListener('pointerdown', function (e) { if (!fig.contains(e.target)) hide(); });
        watch(main, build);
        reveal(fig);
    }

    $$('.qc-chart[data-src]').forEach(function (fig) {
        load(fig.getAttribute('data-src')).then(function (data) {
            (fig.getAttribute('data-chart') === 'bars' ? bars : lines)(fig, data);
        }).catch(function (e) {
            fig.hidden = true; // таблицы нет или она испорчена: пустую рамку не показываем
            if (w.console) console.error('График не построен: ' + e.message);
        });
    });
})();
