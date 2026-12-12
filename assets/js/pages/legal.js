/* =========================================================
   Quantum Capital: политика конфиденциальности и страница 404
   — политика: полоса прогресса чтения, оглавление разделов
     с подсветкой текущего, плавный переход к разделу
   — 404: цифры прокручиваются барабанами, панель слегка
     наклоняется за курсором
   — заголовки с [data-split] режутся на строки по ширине экрана
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    function onReady(fn) {
        if (w.QC_READY || !d.getElementById('preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }

    /* =====================================================
       ЗАГОЛОВКИ ПО СТРОКАМ (как в blog.js)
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
            if (w.innerWidth === lastW) return;
            lastW = w.innerWidth;
            clearTimeout(st); st = setTimeout(splitAll, 150);
        });
    }

    /* =====================================================
       ПОЛИТИКА: ПРОГРЕСС ЧТЕНИЯ И ОГЛАВЛЕНИЕ
       ===================================================== */
    (function policy() {
        var page = $('.lg[data-article]');
        if (!page) return;
        var body = $('.lg__body', page);
        var bar = d.createElement('div');
        bar.className = 'rd-progress';
        bar.setAttribute('aria-hidden', 'true');
        d.body.appendChild(bar);

        var links = $$('.lg-toc__list a', page);
        var secs = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); });
        var active = -2, ticking = false;
        function update() {
            ticking = false;
            var vh = w.innerHeight, r = body.getBoundingClientRect();
            bar.style.transform = 'scaleX(' + clamp(-r.top / Math.max(1, r.height - vh * .75), 0, 1).toFixed(4) + ')';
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
    })();

    /* =====================================================
       404: ЦИФРЫ-БАРАБАНЫ И НАКЛОН ПАНЕЛИ
       ===================================================== */
    (function notFound() {
        var panel = $('#nf-panel');
        if (!panel) return;

        // барабаны: каждая цифра — лента «0 1 2 … 9 0 1 … цифра», которая
        // прокручивается вверх и останавливается на нужной цифре
        var digits = $$('.nf__d', panel);
        if (!reduce && digits.length) {
            var reels = digits.map(function (el, k) {
                var target = +el.getAttribute('data-d'), seq = [];
                var loops = 1 + (k % 2); // соседние барабаны крутятся с разным числом оборотов
                for (var i = 0; i < loops * 10; i++) seq.push(i % 10);
                seq.push(target);
                el.classList.add('is-reel');
                el.innerHTML = '<span class="nf__reel">' + seq.map(function (n) { return '<span>' + n + '</span>'; }).join('') + '</span>';
                return { reel: el.firstChild, steps: seq.length - 1 };
            });
            onReady(function () {
                reels.forEach(function (r, k) {
                    var to = 'translate3d(0,' + (-r.steps * .9) + 'em,0)';
                    if (r.reel.animate) {
                        r.reel.animate([{ transform: 'translate3d(0,0,0)' }, { transform: to }], {
                            duration: 2200 + k * 260, delay: 350 + k * 120,
                            easing: 'cubic-bezier(.65, 0, .1, 1)', fill: 'both'
                        });
                    } else r.reel.style.transform = to;
                });
            });
        }

        // наклон панели за курсором (только мышь, только пока курсор двигается)
        if (reduce || !w.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
        function loop() {
            cx += (tx - cx) * .08;
            cy += (ty - cy) * .08;
            panel.style.setProperty('--rx', (-cy * 4).toFixed(3) + 'deg');
            panel.style.setProperty('--ry', (cx * 5).toFixed(3) + 'deg');
            raf = Math.abs(tx - cx) + Math.abs(ty - cy) > .001 ? requestAnimationFrame(loop) : 0;
        }
        w.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse') return;
            tx = clamp(e.clientX / w.innerWidth * 2 - 1, -1, 1);
            ty = clamp(e.clientY / w.innerHeight * 2 - 1, -1, 1);
            if (!raf) raf = requestAnimationFrame(loop);
        }, { passive: true });
        d.documentElement.addEventListener('pointerleave', function () {
            tx = ty = 0;
            if (!raf) raf = requestAnimationFrame(loop);
        });
    })();
})();
