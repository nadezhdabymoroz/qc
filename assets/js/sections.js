/* =========================================================
   Quantum Capital: секции главной страницы
   Плавная прокрутка, появление элементов, закреплённые секции,
   частицы на canvas, слайдеры, форма.
   Все циклы на requestAnimationFrame и стоят, когда секция вне экрана.
   ========================================================= */
(function () {
    'use strict';
    // Инициализация секций — в свободное время браузера, пока виден прелоадер:
    // расчёт раскладки длинной страницы не мешает первым кадрам анимации точек.
    var start = function () { init(); };
    if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 700 }); else setTimeout(start, 300);

    function init() {

    var d = document, w = window, html = d.documentElement;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function byLang(ru, en) { return html.lang === 'en' ? en : ru; } // тексты из скрипта на языке страницы
    var finePointer = w.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var DPR = Math.min(w.devicePixelRatio || 1, 2);

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
    function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function onReady(fn) {
        if (w.QC_READY || !$('#preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }
    // запуск цикла только пока элемент на экране
    function whenVisible(el, onIn, onOut, margin) {
        if (!('IntersectionObserver' in w)) { onIn(); return; }
        new IntersectionObserver(function (e) { e[0].isIntersecting ? onIn() : onOut(); },
            { rootMargin: margin || '0px' }).observe(el);
    }
    // подготовка заранее: за экран до появления блока, в свободное время браузера (один раз)
    function whenNear(el, fn) {
        if (!('IntersectionObserver' in w)) { fn(); return; }
        var io = new IntersectionObserver(function (e) {
            if (!e[0].isIntersecting) return;
            io.disconnect();
            if (w.requestIdleCallback) requestIdleCallback(fn, { timeout: 300 }); else setTimeout(fn, 0);
        }, { rootMargin: '100% 0px' });
        io.observe(el);
    }
    // canvas пересобирается, когда меняется его реальный размер (в т.ч. когда догрузился CSS)
    function watchSize(el, fn) {
        if ('ResizeObserver' in w) {
            var last = '';
            new ResizeObserver(function (e) {
                var r = e[0].contentRect, key = Math.round(r.width) + 'x' + Math.round(r.height);
                if (key !== last && r.width > 0) { last = key; fn(); }
            }).observe(el);
        } else { onResize(fn); fn(); }
    }
    /* Секции запускаются по очереди короткими порциями: между порциями браузер успевает рисовать
       (прелоадер, первые кадры) и отвечать на ввод. Порядок запуска прежний. */
    var queue = [];
    function later(fn) { queue.push(fn); }
    function flush() {
        var t = performance.now();
        while (queue.length) {
            queue.shift()();
            if (queue.length && performance.now() - t > 8) { setTimeout(flush, 0); return; }
        }
    }
    // единый обработчик прокрутки и ресайза для всех секций
    var scrollFns = [], resizeFns = [], ticking = false;
    function onScroll(fn) { scrollFns.push(fn); }
    function onResize(fn) { resizeFns.push(fn); }
    function runScroll() { ticking = false; for (var i = 0; i < scrollFns.length; i++) scrollFns[i](); }
    w.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(runScroll); } }, { passive: true });
    var rt = 0;
    w.addEventListener('resize', function () {
        clearTimeout(rt);
        rt = setTimeout(function () { resizeFns.forEach(function (f) { f(); }); runScroll(); }, 120);
    });

    /* =====================================================
       ПЛАВНАЯ ПРОКРУТКА (Lenis, локальная копия)
       ===================================================== */
    var lenis = null;
    if (w.Lenis && !reduce && finePointer) {
        // длительность вместо lerp: с lerp последние пиксели страница доползала рывками по 1px
        lenis = new w.Lenis({ duration: .95, easing: function (t) { return 1 - Math.pow(1 - t, 3); }, smoothWheel: true, virtualScroll: yieldNative });
        /* Иногда браузер присылает колесо неотменяемым и крутит страницу сам. Если в это время вести и свою прокрутку,
           страница на кадр прыгает на весь шаг колеса и возвращается: фото моргают. Тогда уступаем браузеру */
        function yieldNative(v) {
            if (v.event.type !== 'wheel' || v.event.cancelable || v.event.ctrlKey || lenis.isStopped) return true;
            if (lenis.isScrolling === 'smooth') lenis.reset();
            return false;
        }
        lenis.stop(); // пока идёт прелоадер, страница стоит
        (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
        onReady(function () { lenis.start(); });
    }
    w.QC_LENIS = lenis;

    /* =====================================================
       ПОЯВЛЕНИЕ ЭЛЕМЕНТОВ ПРИ ПРОКРУТКЕ
       ===================================================== */
    /* Заголовки: каждая видимая строка — в своей маске, и на всех страницах они выезжают одинаково.
       Строка макета, которая на узком экране переносится, делится по факту вёрстки; .ac-flow до 1366px
       переносится свободно. Заголовки с data-split — на любой ширине. */
    later(function headLines() {
        var els = $$('h1[data-reveal="lines"], h2[data-reveal="lines"], h3[data-reveal="lines"]').filter(function (el) {
            return !el.closest('.hero') && $('.line', el) && !$('.line > span > *', el);
        });
        if (!els.length) return;
        var src = els.map(function (el) { return $$('.line', el).map(function (l) { return l.textContent.replace(/[ \t\r\n]+/g, ' ').trim(); }); });
        function put(el, rows) {
            el.textContent = '';
            rows.forEach(function (t, i) {
                var o = d.createElement('span'), s = d.createElement('span');
                o.className = 'line'; o.style.setProperty('--l', i); s.textContent = t; o.appendChild(s);
                if (i) el.appendChild(d.createTextNode(' '));
                el.appendChild(o);
            });
        }
        function split(el, k) {
            var rows = el.hasAttribute('data-split') || (el.classList.contains('ac-flow') && w.innerWidth <= 1366) ? [src[k].join(' ')] : src[k], out = [];
            put(el, rows);
            $$('.line > span', el).forEach(function (s) {
                var words = s.textContent.split(' '), top = null;
                s.textContent = '';
                words.map(function (wd, i) {
                    if (i) s.appendChild(d.createTextNode(' '));
                    var m = d.createElement('i');
                    m.textContent = wd; m.style.cssText = 'all:unset;display:inline';
                    return s.appendChild(m);
                }).forEach(function (m) {
                    var t = m.offsetTop;
                    if (top === null || Math.abs(t - top) > 3) { out.push([]); top = t; }
                    out[out.length - 1].push(m.textContent);
                });
            });
            put(el, out.map(function (l) { return l.join(' '); }));
        }
        function all() { els.forEach(split); }
        all();
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(all);
        $$('link[data-preload]').forEach(function (l) { if (!l.hasAttribute('data-loaded')) l.addEventListener('load', function () { setTimeout(all, 0); }); });
        var lastW = w.innerWidth;
        onResize(function () { if (w.innerWidth !== lastW) { lastW = w.innerWidth; all(); } });
    });

    later(function reveal() {
        var els = $$('[data-reveal]').filter(function (el) { return !el.closest('.hero'); });
        // порядковый номер среди соседей того же типа: для ступенчатой задержки
        els.forEach(function (el) {
            var type = el.getAttribute('data-reveal'), i = 0, sib = el.previousElementSibling;
            while (sib) { if (sib.getAttribute && sib.getAttribute('data-reveal') === type) i++; sib = sib.previousElementSibling; }
            el.style.setProperty('--i', i);
        });
        if (!('IntersectionObserver' in w) || reduce) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
        /* Лесенка по порядку на экране. Всё, что попало на экран одновременно (первый экран, быстрая прокрутка),
           идёт сверху вниз и слева направо: соседи одного типа — со своим шагом из CSS (--i: fade и row 60 мс,
           card 90 мс), остальные — через 80 мс после предыдущего, заголовок по строкам — после своей последней строки.
           Элемент, который появился один, стартует сразу: в длинном списке задержка не копится.
           slot — блок со своей анимацией в скрипте страницы (цифры фондов): занимает место в очереди,
           шаг и длительность — data-reveal-step и data-reveal-len, старт сообщается событием qc:reveal. */
        var STEP = { fade: 60, row: 60, card: 90 }, GAP = 80, MAX = 900;
        function step(el, type) { return STEP[type] || +el.getAttribute('data-reveal-step') || 0; }
        function lines(el) { 
            var type = el.getAttribute('data-reveal');
            if (el.qcList) return el.qcList * 60;
            if (type !== 'slot' && $('.is-split', el)) return 140; // текст карточки проявляется вслед за заголовком (qc-after)
            if (type === 'lines') return Math.max(0, $$('.line', el).filter(function (l) { return !l.closest('.btn-fill'); }).length - 1) * 80; // копия строк в заливке не в счёт
            return +(el.getAttribute('data-reveal-len') || (type === 'clip' ? 250 : 0)); // шторка фото открывается не сразу: подпись под ним ждёт
        }
        // короткие списки внутри одного блока (условия, свойства) — строка за строкой, а не все разом
        els.forEach(function (el) {
            var ul = el.matches('.pr-memo__list, .sv-points, .pr-profile__list') ? el : $('.sv-dots, .pr-profile__list', el);
            if (!ul) return;
            ul.classList.add('is-stair');
            Array.prototype.forEach.call(ul.children, function (li, k) { li.style.setProperty('--k', k); });
            el.qcList = ul.children.length;
        });
        function show(el) {
            // шторка фото открывается, когда картинка загружена и раскодирована: иначе открывалась пустая рамка
            // и фото выскакивало следом. Дольше 1,5 с не ждём
            if (el.getAttribute('data-reveal') === 'clip' && !el.qcShown) {
                el.qcShown = true;
                var wait = $$('img', el).filter(function (im) {
                    var r = im.getBoundingClientRect();
                    return r.width && r.right > 0 && r.left < w.innerWidth && !(im.complete && im.naturalWidth);
                });
                if (wait.length) {
                    var open = function () { if (open) { open = null; el.classList.add('is-in'); } };
                    Promise.all(wait.map(function (im) { im.loading = 'eager'; return im.decode ? im.decode().catch(function () {}) : null; })).then(function () { if (open) open(); });
                    setTimeout(function () { if (open) open(); }, 1500);
                    return;
                }
            }
            el.classList.add('is-in');
            $$('.is-split', el).forEach(function (t) { t.classList.add('is-shown'); }); // зелёный заголовок — вместе со своим блоком
            if (el.getAttribute('data-reveal') === 'card') setTimeout(function () { el.classList.add('is-done'); }, 1600);
        }
        /* При прокрутке партии идут одна за другой, и короткая нижняя обгоняла верхнюю, у которой ещё идёт
           лесенка. Новая партия ниже предыдущей стартует не раньше её последнего элемента. На телефоне и планшете
           очередь укладывается в WAIT, чтобы текст не отставал от пальца, но шаг между элементами остаётся. */
        var touch = w.matchMedia('(max-width: 1024px)'), WAIT = 360, STAIR = 160, lastT = 0, lastY = 0;
        // data-reveal-hold на фото первого экрана: оно открывается само, а то, что стоит под ним, ждёт столько мс
        var hold = $('[data-reveal-hold]');
        function enter(entries, obs) {
            var batch = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) {
                if (obs) obs.unobserve(e.target);
                return { el: e.target, top: e.boundingClientRect.top, left: e.boundingClientRect.left, type: e.target.getAttribute('data-reveal') };
            });
            // data-reveal-group: блок появляется целиком, как только на экран вошёл любой его элемент,
            // и все элементы идут друг за другом с одинаковым шагом (а не по одному, как получится при прокрутке)
            batch.slice().forEach(function (x) {
                var g = x.el.closest('[data-reveal-group]');
                if (!g) return;
                x.group = g;
                $$('[data-reveal]', g).forEach(function (el) {
                    if (el.classList.contains('is-in') || batch.some(function (b) { return b.el === el; })) return;
                    io.unobserve(el); foot = foot.filter(function (f) { return f !== el; });
                    var r = el.getBoundingClientRect();
                    batch.push({ el: el, top: r.top, left: r.left, type: el.getAttribute('data-reveal'), group: g });
                });
            });
            batch.sort(function (a, b) {
                if (Math.abs(a.top - b.top) > 8) return a.top - b.top;
                if (a.left !== b.left) return a.left - b.left;
                return a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1;
            });
            var prev = null, start = 0, end = 0;
            batch.forEach(function (x) {
                var same = !x.group && prev && prev.type === x.type && step(x.el, x.type) && prev.el.parentNode === x.el.parentNode;
                // карточки столбиком: следующая ждёт текст предыдущей; карточки в ряд — обычный шаг
                var under = same && x.top - prev.top > 8 && lines(prev.el);
                x.at = !prev ? 0 : same ? start + step(x.el, x.type) + (under || 0) : end + GAP;
                start = x.at; end = x.at + lines(x.el); prev = x;
            });
            var room = MAX, base = 0;
            if (batch.length) {
                var now = performance.now(), y = w.pageYOffset;
                if (!lastT && hold) { // первый экран
                    var hb = hold.getBoundingClientRect().bottom - 8, push = 0;
                    batch.forEach(function (x) {
                        if (x.top >= hb && !push) push = Math.max(0, +hold.getAttribute('data-reveal-hold') - x.at);
                        x.at += push;
                    });
                    end += push;
                }
                if (lastT) {
                    if (batch[0].top + y >= lastY - 8) base = clamp(lastT - now, 0, MAX);
                    // у group, slot, panel и шторок фото своя лесенка: её не сжимаем
                    var own = batch.some(function (x) { return x.group || x.el.closest('.footer') || /^(slot|panel|clip)$/.test(x.type) || x.type === 'card' && lines(x.el); });
                    if (touch.matches && !own) room = Math.max(STAIR, WAIT - base);
                }
                lastT = now + base + Math.min(end, room) + 40;
                lastY = batch[batch.length - 1].top + y;
            }
            var k = end > room ? room / end : 1; // большая партия: та же лесенка, но короче
            batch.forEach(function (x) {
                var at = Math.round(base + x.at * k);
                // у fade, row и card шаг задаёт --i (на него же опираются заголовки внутри карточек), у остальных — --d.
                // Задержка — в CSS, а не таймером: пока страница загружается, таймеры опаздывают
                if (STEP[x.type]) x.el.style.setProperty('--i', (at / STEP[x.type]).toFixed(3));
                else if (at) {
                    x.el.style.setProperty('--d', at + 'ms');
                    // потом убираем: у вкладок «Платформы» те же строки выезжают и при смене вкладки
                    setTimeout(function () { x.el.style.removeProperty('--d'); }, at + 2500);
                }
                // --at — та же задержка для зелёного заголовка внутри блока; потом убираем: в слайдерах он выезжает снова
                x.el.style.setProperty('--at', at + 'ms');
                setTimeout(function () { x.el.style.removeProperty('--at'); }, at + 2500);
                if (x.el.qcList && k < 1) x.el.style.setProperty('--ks', Math.round(60 * k) + 'ms'); // партия сжата — сжат и шаг списка
                x.el.qcAt = performance.now() + at;
                show(x.el);
                x.el.dispatchEvent(new CustomEvent('qc:reveal', { detail: { at: at } }));
            });
        }
        var io = new IntersectionObserver(enter, { rootMargin: '0px 0px -6% 0px', threshold: .01 });
        /* Подвал — без IntersectionObserver. На компьютере он прилип к низу окна под страницей (sticky),
           и наблюдатель считал его видимым с первого кадра: подвал проигрывал появление невидимым
           и занимал места в очереди первого экрана. Элемент подвала появляется, когда открылась
           его часть ниже края основной части; нижняя строка — у самого края окна, поэтому без линии -6%.
           Прилипший подвал открывается снизу вверх, поэтому там он появляется целиком сверху вниз,
           как только открылась пятая часть его высоты. */
        var foot = els.filter(function (el) { return el.closest('.footer'); }), main = $('main'), footer = $('.footer');
        function footCheck() {
            if (!foot.length) return;
            var vh = w.innerHeight, mb = main ? main.getBoundingClientRect().bottom : 0;
            if (mb >= vh - 4) return;
            var all = footer && getComputedStyle(footer).position === 'sticky';
            if (vh - mb < Math.min(footer.offsetHeight, vh) * (all ? .2 : .3)) return;
            // весь подвал — одной партией: по частям нижние строки успевали проявиться раньше верхних
            var ready = foot.map(function (el) { return { isIntersecting: true, target: el, boundingClientRect: el.getBoundingClientRect() }; });
            foot = [];
            if (ready.length) enter(ready, null);
        }
        onReady(function () {
            els.forEach(function (el) { if (!el.closest('.footer')) io.observe(el); });
            onScroll(footCheck); onResize(footCheck); footCheck();
        });
    });

    /* =====================================================
       ЗЕЛЁНЫЕ ЗАГОЛОВКИ (имена, названия карточек): появляются построчно
       Текст режется на строки по факту вёрстки, каждая выезжает из-под своей маски.
       Стили — .is-split и .hl в style.css. В слайдерах строки идут заново при каждой смене.
       ===================================================== */
    later(function splitHeads() {
        var els = $$('.team__name, .tm-card__name, .ac-exp__name, .sv-card__title, .ac-card__title, .ac-step__title, .point__title, .pr-h4');
        if (!els.length) return;
        var src = els.map(function (el) {
            $$('br', el).forEach(function (br) { br.parentNode.replaceChild(d.createTextNode('\n'), br); });
            // разрыв строки из разметки сохраняем, обычные пробелы — места переноса
            return el.textContent.trim().split(/[ \t]*\n[ \t]*/).map(function (s) { return s.split(/[ \t\r]+/); });
        });
        function span(cls, text) { var s = d.createElement('span'); if (cls) s.className = cls; if (text) s.textContent = text; return s; }
        function split(el, k) {
            var lines = [];
            el.classList.remove('is-split');
            src[k].forEach(function (words) {
                el.textContent = '';
                var marks = words.map(function (wd, i) {
                    if (i) el.appendChild(d.createTextNode(' '));
                    var m = span('', wd);
                    m.style.cssText = 'display:inline;margin:0;padding:0'; // стили страницы не мешают замеру
                    return el.appendChild(m);
                });
                var top = null;
                marks.forEach(function (m) {
                    var t = m.offsetTop;
                    if (top === null || Math.abs(t - top) > 3) { lines.push([]); top = t; }
                    lines[lines.length - 1].push(m.textContent);
                });
            });
            el.textContent = '';
            lines.forEach(function (l, i) {
                var o = span('hl'); o.style.setProperty('--l', i);
                o.appendChild(span('', l.join(' ')));
                if (i) el.appendChild(d.createTextNode(' '));
                el.appendChild(o);
            });
            el.classList.add('is-split');
        }
        function all() { els.forEach(split); }
        all();
        // ширина строк меняется вместе со шрифтом, стилями страницы и размером окна
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(all);
        $$('link[data-preload]').forEach(function (l) { if (!l.hasAttribute('data-loaded')) l.addEventListener('load', function () { setTimeout(all, 0); }); });
        var lastW = w.innerWidth;
        onResize(function () { if (w.innerWidth !== lastW) { lastW = w.innerWidth; all(); } });

        if (!('IntersectionObserver' in w) || reduce) { els.forEach(function (el) { el.classList.add('is-shown'); }); return; }
        var io = new IntersectionObserver(function (es) {
            es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-shown'); io.unobserve(e.target); } });
        }, { rootMargin: '0px 0px -6% 0px', threshold: .01 });
        onReady(function () { els.forEach(function (el) { if (!el.closest('[data-reveal]')) io.observe(el); }); }); // остальные открывает reveal()
    });

    /* =====================================================
       НАЗВАНИЕ В ПОДВАЛЕ: где «Quantum Capital» не помещается в строку (телефон),
       каждое слово — своя строка .line, и они выезжают по очереди
       ===================================================== */
    later(function footerBrand() {
        var el = $('.footer__brand');
        if (!el) return;
        var words = $('.line', el).textContent.trim().split(/\s+/);
        function lines(list) {
            var fill = $('.btn-fill', el); // слой заливки при наведении (main.js): строки в нём те же
            el.textContent = '';
            list.forEach(function (text, i) {
                var o = d.createElement('span'), s = d.createElement('span');
                o.className = 'line';
                s.textContent = text;
                o.appendChild(s);
                if (i) el.appendChild(d.createTextNode(' '));
                el.appendChild(o);
            });
            if (!fill) return;
            fill.textContent = '';
            Array.prototype.slice.call(el.childNodes).forEach(function (n) { fill.appendChild(n.cloneNode(true)); });
            el.appendChild(fill);
        }
        function split() {
            lines([words.join(' ')]);
            var r = d.createRange();
            r.selectNodeContents($('.line > span', el));
            var tops = Array.prototype.map.call(r.getClientRects(), function (b) { return b.top; });
            if (Math.max.apply(null, tops) - Math.min.apply(null, tops) > 3) lines(words);
        }
        split();
        // перенос меняется вместе со шрифтом, стилями и шириной окна — всё это видно по размеру самого названия
        if ('ResizeObserver' in w) new ResizeObserver(split).observe(el);
        else onResize(split);
    });

    /* =====================================================
       СЧЁТЧИКИ ЦИФР
       ===================================================== */
    function formatNum(n, group) {
        var s = String(Math.round(n));
        return group ? s.replace(/\B(?=(\d{3})+(?!\d))/g, group) : s;
    }
    // кривая скорости как cubic-bezier() в CSS: по времени x (0–1) отдаёт значение и мгновенную скорость
    function bezier(x1, y1, x2, y2) {
        function at(a, b, t) { var u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t; }
        function slope(a, b, t) { var u = 1 - t; return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b); }
        return function (x) {
            var lo = 0, hi = 1, t = x;
            for (var i = 0; i < 24; i++) { if (at(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
            return { value: at(y1, y2, t), speed: slope(y1, y2, t) / Math.max(slope(x1, x2, t), 1e-4) };
        };
    }
    var countCurve = bezier(.55, -.01, .09, 1);

    // ход счёта цифр: мягкий старт, быстрый разгон и долгое торможение — последние числа сменяются всё реже.
    // По времени p (0–1) отдаёт значение и мгновенную скорость
    var TAIL = 10.5, SOFT = 1.3; // TAIL — сила торможения в конце, SOFT — мягкость старта
    function statCurve(p) {
        var k = 1 - Math.pow(2, -TAIL), e = Math.pow(2, -TAIL * Math.pow(p, SOFT));
        return { value: (1 - e) / k, speed: e * TAIL * Math.LN2 * SOFT * Math.pow(p, SOFT - 1) / k };
    }

    // размытие в движении: SVG-фильтр, который мажет только по вертикали
    function motionBlur(el) {
        var NS = 'http://www.w3.org/2000/svg', id = 'qc-mblur-' + (motionBlur.n = (motionBlur.n || 0) + 1);
        var svg = d.createElementNS(NS, 'svg'), f = d.createElementNS(NS, 'filter'), g = d.createElementNS(NS, 'feGaussianBlur');
        var on = false, was = '';
        svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.setAttribute('aria-hidden', 'true');
        svg.style.position = 'absolute';
        f.id = id;
        f.setAttribute('x', '-5%'); f.setAttribute('width', '110%'); f.setAttribute('y', '-25%'); f.setAttribute('height', '150%');
        f.setAttribute('color-interpolation-filters', 'sRGB');
        g.setAttribute('stdDeviation', '0 0');
        f.appendChild(g); svg.appendChild(f); d.body.appendChild(svg);
        return {
            set: function (px) {
                var need = px > .15; // почти нет размытия — фильтр снимаем, цифра остаётся чёткой
                var v = need ? px.toFixed(1) : ''; // шаг 0,1 px на глаз не виден, а фильтр пересчитывается реже
                if (need && v !== was) { was = v; g.setAttribute('stdDeviation', '0 ' + v); }
                if (need !== on) { on = need; el.style.filter = on ? 'url(#' + id + ')' : ''; }
            },
            remove: function () { el.style.filter = ''; svg.remove(); }
        };
    }

    // Каждая цифра счётчика — отдельный элемент со своим размытием: оно зависит от того, сколько раз
    // в секунду меняется именно этот разряд. Знаки «$», «+», точки и остановившиеся цифры чёткие.
    function countUp(el) {
        var to = +el.getAttribute('data-count'), pre = el.getAttribute('data-prefix') || '',
            suf = el.getAttribute('data-suffix') || '', grp = el.getAttribute('data-group') || '';
        if (reduce) { el.textContent = pre + formatNum(to, grp) + suf; return; }
        // последняя смена числа приходится на ~0,75 с, дальше цифры уже стоят
        var t0 = performance.now(), dur = 850;
        // нули в конце круглого числа (250.000) встают на место ещё на ходу, справа налево, и дальше счёт идёт
        // ровными шагами: иначе они мелькают до последнего кадра и обрываются. Шагов на всё число — не меньше 200
        var still = 0, shown = 0;
        while (to % Math.pow(10, still + 1) === 0 && to / Math.pow(10, still + 1) >= 200) still++;
        function stopAt(k) { return .42 + k * .04; } // когда замирает разряд k
        var max = parseFloat(getComputedStyle(el).fontSize) * .03;
        var SLOW = 8, FAST = 28;      // смен цифры в секунду: до SLOW размытия нет, от FAST — полное
        var places = [], len = 0;     // places[0] — единицы, places[1] — десятки и т. д.

        function ch(text) {
            var s = d.createElement('span'); s.className = 'stat__ch'; s.textContent = text;
            return s;
        }
        // собираем строку заново, только когда в числе прибавилась цифра
        function build(str) {
            el.textContent = '';
            if (pre) el.appendChild(ch(pre));
            var digits = str.replace(/\D/g, '').length, k = digits;
            str.split('').forEach(function (c) {
                if (c < '0' || c > '9') { el.appendChild(ch(c)); return; }
                k--;
                if (!places[k]) { var s = ch(c); places[k] = { el: s, text: c, blur: motionBlur(s) }; }
                el.appendChild(places[k].el);
            });
            if (suf) el.appendChild(ch(suf));
        }

        el.classList.add('is-counting');
        (function tick(t) {
            var p = clamp((t - t0) / dur, 0, 1), c = statCurve(p);
            if (p === 1) {
                places.forEach(function (x) { x.blur.remove(); });
                el.classList.remove('is-counting');
                el.textContent = pre + formatNum(to, grp) + suf;
                return;
            }
            var step = 1;
            for (var z = 0; z < still && p >= stopAt(z); z++) step *= 10;
            shown = Math.max(shown, Math.min(to, Math.round(to * c.value / step) * step)); // назад счёт не идёт
            var str = formatNum(shown, grp), digits = str.replace(/\D/g, '');
            if (str.length !== len) { len = str.length; build(str); }
            var rate = to * Math.max(0, c.speed) / (dur / 1000);
            var soft = max * (1 - smooth(.8, .99, p)); // к концу счёта размытие плавно сходит на нет
            for (var k = 0; k < digits.length; k++) {
                var x = places[k], v = digits.charAt(digits.length - 1 - k);
                if (x.text !== v) { x.text = v; x.el.firstChild.data = v; }
                x.blur.set(soft * smooth(SLOW, FAST, rate / Math.pow(10, k)) * (k < still ? 1 - smooth(stopAt(k) - .06, stopAt(k) + .06, p) : 1));
            }
            requestAnimationFrame(tick);
        })(t0);
    }

    /* =====================================================
       ВОЗМОЖНОСТИ: цифры считаются, когда появляются на экране.
       Левая колонка закреплена через position: sticky, правая едет вместе со страницей —
       скрипт в прокрутку не вмешивается.
       ===================================================== */
    later(function opps() {
        var sec = $('#opps');
        if (!sec) return;
        var nums = $$('.stat__num', sec);
        nums.forEach(function (n) {
            n.textContent = (n.getAttribute('data-prefix') || '') + '0' + (n.getAttribute('data-suffix') || '');
        });
        if ('IntersectionObserver' in w) {
            var io = new IntersectionObserver(function (es) {
                es.forEach(function (e) { if (e.isIntersecting) { countUp(e.target); io.unobserve(e.target); } });
            }, { rootMargin: '0px 0px -15% 0px' });
            onReady(function () { nums.forEach(function (n) { io.observe(n); }); });
        } else nums.forEach(countUp);
    });

    /* =====================================================
       ЧАСТИЦЫ: логотип QC собирается из облака точек по мере прокрутки
       (замена видео strategies.mp4 на 8,7 МБ)
       ===================================================== */
    var QC_LOGO_PATHS = [
        "M8.17959 0.0852705C7.13055 0.137373 6.11745 0.40736 5.21225 0.817865C4.57281 1.10838 3.96933 1.45415 3.3893 1.89307C2.78114 2.3541 2.20893 2.9667 1.76023 3.57141C0.862834 4.78081 0.304698 6.12127 0.0826933 7.61173C-0.0173649 8.28906 0.00139532 9.01218 0.00139532 9.72898C0.00139532 10.7016 0.00139532 11.6726 0.00139532 12.6451C0.00139532 15.3324 0.00139532 18.0212 0.00139532 20.7084C0.00139532 22.0773 0.00139532 23.4446 0.00139532 24.8135C0.00139532 25.8871 -0.0189287 26.9686 0.131159 27.9743C0.190568 28.3706 0.309388 28.7764 0.437588 29.1475C0.720566 29.9653 1.06295 30.7342 1.56636 31.4605C2.97031 33.4862 5.12469 34.7666 7.39007 35.1093C8.14363 35.2229 8.94567 35.2071 9.74458 35.2071C10.7718 35.2071 11.7989 35.2071 12.826 35.2071C17.1332 35.2071 21.4405 35.2071 25.746 35.2071C26.9608 35.2071 28.1772 35.2071 29.392 35.2071C30.3503 35.2071 31.3509 35.2639 32.2639 35.125C33.0034 35.0129 33.7038 34.8109 34.3776 34.5393C35.5377 35.3603 36.6618 36.2681 37.7968 37.1286C37.9923 37.277 38.1861 37.4239 38.3769 37.5691C38.6254 37.757 38.863 37.9827 39.2164 37.9117C39.4462 37.8659 39.6026 37.6623 39.6839 37.4554C39.7339 37.3275 39.7401 37.2139 39.748 37.0639C39.7667 36.7291 39.7637 36.3676 39.7637 36.0218C39.7637 34.023 39.7637 32.0257 39.7637 30.0269C39.7637 24.5814 39.748 19.1264 39.748 13.6714C39.748 12.4494 39.748 11.2273 39.748 10.0069C39.748 9.18585 39.7823 8.33958 39.6667 7.56278C39.4978 6.42916 39.1039 5.39973 38.5691 4.41926C37.7187 2.85776 36.1506 1.54887 34.6168 0.85102C34.2651 0.691554 33.8977 0.522617 33.5193 0.427886C32.9659 0.288945 32.3858 0.132637 31.7934 0.102638C30.8928 0.056851 29.9626 0.0868497 29.0511 0.0868497C27.3251 0.0868497 25.5991 0.0868497 23.8731 0.0868497C20.3789 0.0868497 16.8831 0.0868497 13.3888 0.0868497C12.2273 0.0868497 11.0657 0.0868497 9.90406 0.0868497C9.33183 0.0868497 8.75024 0.0584301 8.17803 0.0868497L8.17959 0.0852705ZM12.5008 7.20595C12.9386 7.18385 13.3842 7.20595 13.8235 7.20595C14.7162 7.20595 15.6089 7.20595 16.5017 7.20595C19.1798 7.20595 21.8563 7.20595 24.5344 7.20595C25.1426 7.20595 25.7492 7.20595 26.3574 7.20595C26.8639 7.20595 27.3658 7.19964 27.8411 7.27069C28.1584 7.31805 28.4648 7.42699 28.7604 7.5312C29.5123 7.79644 30.2222 8.25748 30.8084 8.91587C31.0054 9.1369 31.1852 9.37532 31.34 9.61688C31.7636 10.2768 31.9965 11.0268 32.1138 11.8162C32.1639 12.1525 32.1466 12.5093 32.1466 12.8583C32.1466 13.3904 32.1466 13.9225 32.1466 14.4546C32.1466 17.0502 32.1466 19.6458 32.1466 22.2415C30.1408 22.2415 28.135 22.2415 26.1307 22.2415C25.7539 22.2415 25.3786 22.2415 25.0019 22.2415C24.8127 22.2415 24.5891 22.2146 24.4219 22.2747C24.2905 22.322 24.156 22.4625 24.0826 22.5841C23.7965 23.0657 24.4094 23.4825 24.7283 23.7572C25.4131 24.3445 26.1353 24.8924 26.8248 25.4844C27.1579 25.7702 27.5346 26.0229 27.8567 26.3323C28.3101 26.765 28.3914 27.5575 27.8411 27.9286C27.7535 27.9869 27.6675 28.0327 27.5674 28.0596C27.4455 28.0912 27.3095 28.0691 27.1798 28.0754C26.778 28.0975 26.3496 28.0912 25.9384 28.0912C24.8361 28.0912 23.734 28.0912 22.6318 28.0912C20.2116 28.0912 17.793 28.0912 15.3728 28.0912C14.7162 28.0912 14.0611 28.0912 13.4045 28.0912C12.9464 28.0912 12.4837 28.1085 12.0491 28.0422C10.8233 27.8559 9.68675 27.2591 8.82216 26.2345C8.57201 25.9361 8.34375 25.595 8.17647 25.2571C7.92789 24.755 7.74497 24.1977 7.66054 23.6278C7.57143 23.0294 7.61207 22.3663 7.61207 21.7378C7.61207 20.9011 7.61207 20.0658 7.61207 19.229C7.61207 17.6865 7.61207 16.1455 7.61207 14.603C7.61207 14.0377 7.61207 13.4741 7.61207 12.9088C7.61207 12.4888 7.60113 12.0688 7.66054 11.671C7.84972 10.3968 8.48915 9.20006 9.56321 8.33169C9.8978 8.0617 10.2683 7.85171 10.6435 7.67961C11.2158 7.41911 11.8349 7.24069 12.4993 7.20753L12.5008 7.20595Z",
        "M40.7608 0.0757842C42.12 1.32003 43.0667 2.60184 43.6118 4.18257C43.7045 4.45176 43.8141 4.72722 43.8821 5.0058C43.9917 5.45029 44.1169 5.90729 44.1849 6.36273C44.225 6.63975 44.2589 6.91521 44.3129 7.18597C44.8258 7.13432 57.4959 7.1531 58.2403 7.1531C58.733 7.1531 59.2395 7.13119 59.706 7.20162C60.4272 7.31117 61.1268 7.5788 61.7292 7.97634C62.3422 8.38013 62.8828 8.9639 63.2751 9.57432C63.4372 9.82626 63.6024 10.0924 63.6735 10.3819C63.7569 10.7231 63.831 11.1033 63.848 11.4633C63.8573 11.6496 63.8372 11.8295 63.8634 12.0127C63.9145 12.3617 64.1229 12.7107 64.4365 12.9173C64.8797 13.2085 65.5175 13.127 66.0781 13.127C67.2519 13.127 68.4257 13.127 69.5993 13.127C70.2588 13.127 70.8673 13.1787 71.3044 12.6262C71.5886 12.2662 71.5746 11.8296 71.5746 11.3506C71.5746 10.77 71.5746 10.1878 71.5746 9.60719C71.5746 8.84965 71.5685 8.10624 71.4634 7.39412C71.3939 6.92616 71.2642 6.4582 71.1129 6.02154C70.6264 4.6114 69.8294 3.27482 68.5955 2.21056C68.2496 1.91163 67.882 1.64713 67.5113 1.40297C66.4689 0.715905 65.2704 0.349674 64.021 0.160299C63.6009 0.0961303 63.17 0.133693 62.7299 0.111782C62.228 0.0867403 61.6983 0.0961313 61.184 0.0961313C60.2218 0.0961313 59.2797 0.0804792 58.3161 0.0804792L40.7578 0.0742188L40.7608 0.0757842ZM65.0573 21.7819C64.5569 21.8321 64.1168 22.156 63.9253 22.6381C63.831 22.8776 63.8588 23.1733 63.845 23.4457C63.8233 23.8854 63.7261 24.3471 63.6056 24.7541C63.2905 25.8168 62.2527 26.8122 61.2797 27.3051C61.1021 27.3959 60.926 27.4977 60.7376 27.5634C60.3546 27.6996 59.9546 27.7919 59.5422 27.8545C59.4094 27.8748 59.2812 27.8623 59.1439 27.8702C58.7206 27.8936 58.2712 27.8858 57.8373 27.8858C56.8489 27.8858 55.862 27.8858 54.8736 27.8858C52.6218 27.8858 50.3701 27.8858 48.1169 27.8858C47.3832 27.8858 46.6512 27.8858 45.9176 27.8858C45.428 27.8858 44.9214 27.9014 44.452 27.8529C44.452 30.2005 44.4195 32.5654 44.4195 34.9099C48.7639 34.9099 53.1083 34.9099 57.4542 34.9099C58.2295 34.9099 59.0048 34.9099 59.7801 34.9099C60.1662 34.9099 60.5584 34.8912 60.943 34.9099C61.6627 34.9459 62.438 34.9459 63.1577 34.9099C63.5052 34.8927 63.831 34.8958 64.1615 34.8457C65.7275 34.6079 67.1191 34.0021 68.3685 32.9879C68.8812 32.5732 69.3925 32.0661 69.7862 31.534C70.0704 31.1505 70.3283 30.7499 70.5507 30.3398C71.2797 28.997 71.57 27.5023 71.57 25.8511C71.57 25.1359 71.57 24.4191 71.57 23.7039C71.57 23.0935 71.5994 22.5708 71.1716 22.1372C70.7299 21.6896 70.0426 21.7819 69.4187 21.7819C68.441 21.7819 67.4634 21.7819 66.4874 21.7819C66.0179 21.7819 65.5207 21.735 65.0527 21.7819H65.0573Z"
    ];

    // Все частицы сайта одинаковые: круги двух оттенков, разного размера, с градиентом сверху вниз,
    // как у точек (--grad в style.css: низ темнее верха в .53 раза).
    // Много мелких, мало крупных (такие же — на страницах услуг, pages/services.js)
    var DOT_COLORS = ['#077a74', '#0f958e'];
    function pickSize(k) { var r = Math.random(); return k * (1 + r * r * r * 2.5); }

    // Вывод тысяч точек за один вызов: WebGL, а если его нет — обычный 2D-canvas.
    // Точка в буфере — 5 чисел: x, y, диаметр (в CSS-пикселях), прозрачность, номер цвета (0 или 1).
    function dotRenderer(cv, colors) {
        var rgb = colors.map(function (c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16) / 255; }); });
        var gl = cv.getContext('webgl', { antialias: false, depth: false, stencil: false });
        if (!gl) {
            var ctx = cv.getContext('2d');
            return ctx && { draw: function (buf, n, W, H) {
                ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
                ctx.clearRect(0, 0, W, H);
                for (var i = 0; i < n * 5; i += 5) {
                    ctx.globalAlpha = buf[i + 3];
                    ctx.fillStyle = colors[buf[i + 4]];
                    ctx.beginPath(); ctx.arc(buf[i], buf[i + 1], buf[i + 2] / 2, 0, 6.2832); ctx.fill();
                }
                ctx.globalAlpha = 1;
            } };
        }
        var uSize;
        function setup() {
            var prog = gl.createProgram();
            [[gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec2 q;uniform vec3 u;varying vec2 v;varying float s;' +
                'void main(){gl_Position=vec4(p.x/u.x*2.-1.,1.-p.y/u.y*2.,0.,1.);s=p.z*u.z;gl_PointSize=s+2.;v=q;}'],
             [gl.FRAGMENT_SHADER, 'precision mediump float;uniform vec3 a;uniform vec3 b;varying vec2 v;varying float s;' +
                'void main(){float r=length(gl_PointCoord-.5)*(s+2.);float k=clamp(s*.5-r+.5,0.,1.)*v.x;gl_FragColor=vec4(mix(a,b,v.y)*mix(1.,.53,gl_PointCoord.y)*k,k);}']
            ].forEach(function (x) {
                var sh = gl.createShader(x[0]); gl.shaderSource(sh, x[1]); gl.compileShader(sh); gl.attachShader(prog, sh);
            });
            gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'q');
            gl.linkProgram(prog); gl.useProgram(prog);
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
            gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
            gl.uniform3fv(gl.getUniformLocation(prog, 'a'), rgb[0]);
            gl.uniform3fv(gl.getUniformLocation(prog, 'b'), rgb[1]);
            uSize = gl.getUniformLocation(prog, 'u');
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }
        setup();
        cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
        cv.addEventListener('webglcontextrestored', setup);
        return { draw: function (buf, n, W, H) {
            gl.viewport(0, 0, cv.width, cv.height);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform3f(uSize, W, H, DPR);
            gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
            gl.drawArrays(gl.POINTS, 0, n);
        } };
    }

    w.QC_dotRenderer = dotRenderer; // им же рисуется облако на страницах услуг (pages/services.js)
    d.dispatchEvent(new CustomEvent('qc:dots'));

    // Телефон и планшет: секция закреплена, карточки едут вбок. Те же условия — в style.css
    var stratTouch = w.matchMedia('(max-width: 1024px)');
    var stratPin = w.matchMedia('(max-width: 1024px) and (min-height: 521px) and (prefers-reduced-motion: no-preference)');
    later(function stratRail() {
        var sec = $('#strat'), inner = $('.strat__inner', sec), list = $('.strat__list', sec);
        if (!sec || !inner || !list) return;
        // карточки появляются все вместе, иначе те, что справа, проявлялись бы уже на ходу
        if (stratTouch.matches) list.setAttribute('data-reveal-group', '');
        var HOLD = .1, RAMP = .2;         // доля пути, где карточки стоят, и доля плавного разгона и торможения
        var travel = 1, dist = 0, to = 0, cur = 0, raf = 0, last = 0;
        // 0…1 → 0…1: плавно трогается, едет ровно, плавно останавливается
        function curve(u) {
            var v = 1 / (1 - RAMP);
            return u < RAMP ? v * u * u / (2 * RAMP) : u > 1 - RAMP ? 1 - v * (1 - u) * (1 - u) / (2 * RAMP) : v * (u - RAMP / 2);
        }
        function draw() { list.style.transform = 'translate3d(' + (-cur).toFixed(2) + 'px,0,0)'; }
        function tick(now) {
            var dt = Math.min(64, now - (last || now - 16)); last = now;
            cur += (to - cur) * (1 - Math.exp(-dt / 90)); // мягко догоняет палец
            if (Math.abs(to - cur) < .2) cur = to;
            draw();
            raf = cur === to ? 0 : requestAnimationFrame(tick);
            if (!raf) last = 0;
        }
        function upd() {
            if (!stratPin.matches) return;
            var p = clamp(-sec.getBoundingClientRect().top / travel, 0, 1);
            to = dist * curve(clamp((p - HOLD) / (1 - 2 * HOLD), 0, 1));
            if (cur !== to && !raf) raf = requestAnimationFrame(tick);
        }
        function measure() {
            if (!stratPin.matches) { if (raf) cancelAnimationFrame(raf); raf = 0; cur = to = 0; list.style.transform = ''; return; }
            var cs = getComputedStyle(inner);
            travel = Math.max(1, sec.offsetHeight - inner.offsetHeight);
            dist = Math.max(0, list.offsetWidth - inner.clientWidth + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight));
            upd();
        }
        onScroll(upd); onResize(measure); watchSize(list, measure);

        /* Палец ведёт карточки и вбок: движение переводится в прокрутку страницы, поэтому оба способа согласованы.
           Отпустили — доезжает до ближайшей карточки. */
        var g = null, moved = false;
        function pageTo(y, smoothly) {
            if (lenis) lenis.scrollTo(y, smoothly ? { duration: .6 } : { immediate: true });
            else w.scrollTo({ top: y, behavior: smoothly ? 'smooth' : 'instant' });
        }
        function yFor(x) { // при какой прокрутке карточки сдвинуты на x
            var lo = 0, hi = 1, k = clamp(x / Math.max(1, dist), 0, 1);
            for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (curve(m) < k) lo = m; else hi = m; }
            return sec.getBoundingClientRect().top + w.scrollY + travel * (HOLD + (1 - 2 * HOLD) * (lo + hi) / 2);
        }
        list.addEventListener('pointerdown', function (e) {
            moved = false;
            if (!stratPin.matches || e.pointerType === 'mouse') return;
            g = { x: e.clientX, y: e.clientY, from: to, on: false, px: e.clientX, t: e.timeStamp, v: 0 };
        });
        list.addEventListener('pointermove', function (e) {
            if (!g) return;
            var dx = e.clientX - g.x;
            if (!g.on) {
                if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return;
                var r = inner.getBoundingClientRect();
                if (Math.abs(r.top) > 2) { g = null; return; } // секция ещё не встала на место
                g.on = moved = true; g.x = e.clientX; g.from = to; dx = 0;
                list.setPointerCapture(e.pointerId);
            }
            var dt = Math.max(1, e.timeStamp - g.t);
            g.v = g.v * .6 + (e.clientX - g.px) / dt * .4; g.px = e.clientX; g.t = e.timeStamp;
            pageTo(yFor(g.from - dx));
        });
        function release() {
            if (!g) return;
            if (g.on) {
                var step = list.children[1].offsetLeft - list.children[0].offsetLeft;
                var from = Math.round(g.from / step), k = Math.round((to - g.v * 220) / step);
                k = clamp(k, from - 1, from + 1);
                pageTo(yFor(clamp(k * step, 0, dist)), true);
            }
            g = null;
        }
        list.addEventListener('pointerup', release);
        list.addEventListener('pointercancel', release);
        list.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    });

    later(function particleLogo() {
        // Облако точек на весь экран; по мере прокрутки секции оно собирается в логотип QC
        // (как на исходном сайте, где прокрутка перематывает видео). Часть точек в текст не входит
        // и остаётся облаком вокруг: гуще у логотипа, реже к краям.
        // Глубина: дальние точки мельче и бледнее, ближние крупнее; два оттенка бирюзы.
        var sec = $('#strat'), cv = $('#strat-canvas');
        if (!sec || !cv || !cv.getContext) return;
        // WebGL и облако точек готовятся за экран до секции, а не при открытии страницы:
        // создание контекста и шейдеров — самая тяжёлая часть, к первому кадру всё уже готово
        var dots = null, noGL = false;
        function renderer() { if (!dots && !noGL) { dots = dotRenderer(cv, DOT_COLORS); noGL = !dots; } return dots; }
        var W = 0, H = 0, parts = [], dust = [], buf = null, fill = 0;
        var running = false, tried = false, raf = 0, t0 = performance.now();
        var aim = 0, cur = 0;
        var mouse = { x: -1e4, y: -1e4 }, mouseActive = false;

        function rand(a, b) { return a + Math.random() * (b - a); }
        function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

        function build() {
            tried = true;
            var r = cv.getBoundingClientRect();
            W = r.width; H = r.height;
            if (!W || !H) return;
            cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);

            var mobile = W < 768;
            var k = Math.max(.7, W / 1920);
            var lw = mobile ? W * .72 : Math.min(W * .32, 760), sc = lw / 71.6, lh = 38 * sc;
            var zone = 0, ox, oy = (H - lh) / 2 + (mobile ? H * .06 : H * .02);
            if (stratTouch.matches) { // телефон и планшет: логотип целиком между кнопкой и карточками
                var inner = $('.strat__inner', sec), left = $('.strat__left', sec);
                var top = (stratPin.matches ? 0 : inner.offsetTop) + left.offsetTop + left.offsetHeight;
                zone = $('.strat__list', sec).offsetTop - left.offsetTop - left.offsetHeight;
                lh = Math.max(40, Math.min(W * .72 / 71.6 * 38, 300, zone * .68));
                sc = lh / 38; lw = sc * 71.6;
                oy = top + (zone - lh) / 2;
            }
            ox = (W - lw) / 2;
            var off = d.createElement('canvas'); off.width = Math.ceil(W); off.height = Math.ceil(H);
            var o = off.getContext('2d');
            o.setTransform(sc, 0, 0, sc, ox, oy);
            QC_LOGO_PATHS.forEach(function (p) { o.fill(new Path2D(p), 'evenodd'); });
            var data = o.getImageData(0, 0, off.width, off.height).data;
            function inside(x, y) {
                var ix = x | 0, iy = y | 0;
                return ix >= 0 && iy >= 0 && ix < off.width && iy < off.height && data[(iy * off.width + ix) * 4 + 3] > 128;
            }

            var want = mobile ? 1800 : 4200, tries = 0, targets = [];
            while (targets.length < want && tries < want * 40) {
                tries++;
                var x = ox + Math.random() * lw, y = oy + Math.random() * lh;
                if (!inside(x, y)) continue;
                targets.push([x, y]);
                if (Math.random() < .35) {
                    var n = 1 + (Math.random() * 3 | 0);
                    for (var j = 0; j < n; j++) {
                        var cx = x + rand(-5, 5) * k, cy = y + rand(-5, 5) * k;
                        if (inside(cx, cy)) targets.push([cx, cy]);
                    }
                }
            }

            // стили ещё не применились и холст крошечный: логотип не нарисовался, соберём при смене размера
            if (!targets.length) return;

            function mk(isDust) {
                var z = Math.random(); // 0 — далеко, 1 — близко
                return {
                    // стартовое облако: равномерно на весь экран, от края до края
                    sx: rand(-.04, 1.04) * W, sy: rand(-.04, 1.04) * H,
                    z: z,
                    zf: .55 + z * z * 1.6,                  // размер в облаке зависит от глубины
                    s: pickSize((isDust ? 2.1 : 1.95) * k),
                    a0: .28 + z * .6,                        // дальние бледнее
                    a1: isDust ? rand(.6, .95) : rand(.82, 1),
                    c: Math.random() < .35 ? 1 : 0,          // оттенок
                    ph: rand(0, 6.28), sp: rand(.4, 1), delay: Math.random() * .35,
                    ox: 0, oy: 0
                };
            }
            parts = targets.map(function (tg) { var p = mk(false); p.tx = tg[0]; p.ty = tg[1]; return p; });

            dust = [];
            var lcx = ox + lw / 2, lcy = oy + lh / 2, clear = stratTouch.matches ? oy - (zone - lh) / 2 : -1e4;
            for (var i = 0, nd = mobile ? 490 : 1260; i < nd; i++) {
                var hx, hy, roll = Math.random();
                if (roll < .36) {
                    var tg = targets[(Math.random() * targets.length) | 0];
                    hx = tg[0] + gauss() * lw * .24; hy = tg[1] + gauss() * lh * .7;
                } else if (roll < .68) {
                    hx = lcx + gauss() * W * .48; hy = lcy + gauss() * H * .6;
                } else { hx = rand(0, W); hy = rand(0, H); }
                if (hy < clear + 24) hy = clear + 24 + Math.random() * (H - clear - 24); // над текстом точек не остаётся
                var dp = mk(true); dp.hx = hx; dp.hy = hy; dp.tx = null;
                dust.push(dp);
            }
            buf = new Float32Array((parts.length + dust.length) * 5);
        }

        // прогресс сборки по прокрутке: 0 — секция только появилась, 1 — логотип собран
        function scrollProgress() {
            var r = sec.getBoundingClientRect(), vh = w.innerHeight;
            if (stratPin.matches) return smooth(.3, 1, (vh - r.top) / vh); // к началу закрепления логотип собран
            var p = clamp((vh - r.top) / Math.max(1, r.height), 0, 1);
            return smooth(.2, .7, p);
        }

        var tmp = { x: 0, y: 0, s: 0, a: 1 };
        function pos(p, t, g) {
            // медленный дрейф: ближние точки плывут заметнее (параллакс глубины)
            var amp = 10 + p.z * 22;
            var dx = Math.sin(t * .45 * p.sp + p.ph) * amp, dy = Math.cos(t * .38 * p.sp + p.ph * 1.3) * amp * .8;
            var e = easeInOut(clamp((g - p.delay) / .65, 0, 1));
            var x = p.sx + dx, y = p.sy + dy;
            if (p.tx === null) { x += (p.hx + dx * .7 - x) * e; y += (p.hy + dy * .7 - y) * e; }
            else { x += (p.tx - x) * e; y += (p.ty - y) * e; }
            tmp.x = x; tmp.y = y;
            tmp.s = p.s * (p.zf + (1 - p.zf) * e);
            tmp.a = p.a0 + (p.a1 - p.a0) * e;
        }

        function addSet(set, t, g) {
            var R = 120, R2 = R * R;
            for (var i = 0; i < set.length; i++) {
                var p = set[i]; pos(p, t, g);
                var x = tmp.x, y = tmp.y;
                if (mouseActive || p.ox || p.oy) {
                    var fx = 0, fy = 0;
                    if (mouseActive) {
                        var mx = x - mouse.x, my = y - mouse.y, d2 = mx * mx + my * my;
                        if (d2 < R2) { var dd = Math.sqrt(d2) || 1, f = (1 - dd / R) * 28; fx = mx / dd * f; fy = my / dd * f; }
                    }
                    p.ox += (fx - p.ox) * .12; p.oy += (fy - p.oy) * .12;
                    if (Math.abs(p.ox) < .02 && Math.abs(p.oy) < .02) p.ox = p.oy = 0;
                    x += p.ox; y += p.oy;
                }
                buf[fill++] = x; buf[fill++] = y; buf[fill++] = tmp.s; buf[fill++] = tmp.a; buf[fill++] = p.c;
            }
        }

        function frame(now) {
            raf = 0;
            if (!running) return;
            if (!W || !parts.length) { raf = requestAnimationFrame(frame); return; }
            var t = (now - t0) / 1000;
            aim = reduce ? 1 : scrollProgress();
            cur += (aim - cur) * .07;                 // мягкая инерция за скроллом
            if (Math.abs(aim - cur) < .0008) cur = aim;
            fill = 0;
            addSet(dust, t, cur);
            addSet(parts, t, cur);
            dots.draw(buf, fill / 5, W, H);
            raf = requestAnimationFrame(frame);
        }

        function start() {
            if (running || !renderer()) return;
            if (!parts.length) build();
            cur = aim = reduce ? 1 : scrollProgress();
            running = true; raf = requestAnimationFrame(frame);
        }
        function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

        if (finePointer) {
            sec.addEventListener('pointermove', function (e) {
                var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
                mouseActive = true;
            }, { passive: true });
            sec.addEventListener('pointerleave', function () { mouseActive = false; mouse.x = mouse.y = -1e4; });
        }
        watchSize(cv, function () { if (tried) build(); });
        onReady(function () {
            whenVisible(sec, start, stop);
            whenNear(sec, function () { if (renderer() && !parts.length) build(); });
        });
    });

    /* =====================================================
       КОМАНДА: бесконечная лента, активное фото увеличивается, текст сменяется
       pos — непрерывное положение ленты (3.4 — между 4-м и 5-м фото), растёт без предела,
       а каждое фото занимает ближайшее к нему место по кругу. Фото в ленте повторены дважды:
       на экране их пять, и ещё нужны те, что въезжают и уезжают.
       ===================================================== */
    later(function team() {
        var root = $('#team-slider');
        if (!root) return;
        var track = $('.team__track', root), texts = $$('.team__text', root);
        var box = $('.team__texts', root), view = $('.team__viewport', root);
        var nav = $('.team__nav', root), btn = $('.team__btn', root);
        var over = w.matchMedia('(min-width: 1025px)'); // текст стоит над лентой
        var m = texts.length; // сотрудников
        // копия делается в пустом документе: иначе браузер сразу качает её фото, хотя блок далеко внизу
        var inert = d.implementation.createHTMLDocument('');
        $$('.team__photo', root).forEach(function (p) {
            var c = inert.importNode(p, true);
            $('button', c).tabIndex = -1; // с клавиатуры каждый сотрудник — один раз
            track.appendChild(c);
        });
        var photos = $$('.team__photo', root), n = photos.length, idx = 0;
        var L = 1; // малых фото слева от активного
        var pos = Math.min(1, m - 1), target = pos, aim = pos, vel = 0, raf = 0, last = 0;
        function wrap(v, from) { return ((v - from) % n + n) % n + from; } // в пределах [from, from + n)

        /* ---------- размеры ---------- */
        var S = 0, Sh = 0, B = 0, H = 0, E = 0, G = 0, R = 0, one = false;
        var probe = d.createElement('li');
        probe.className = 'team__probe'; probe.setAttribute('aria-hidden', 'true');
        track.appendChild(probe);
        var imgs = photos.map(function (p) { return $('img', p); }), py = [];
        function measure() {
            var r = probe.getBoundingClientRect();
            S = r.width; Sh = r.height; G = parseFloat(getComputedStyle(probe).marginRight) || 0;
            B = photos[0].offsetWidth; H = track.clientHeight; R = parseFloat(getComputedStyle(photos[0]).borderTopLeftRadius) || 0;
            if (!B || !H) return;
            one = S < 1;
            L = over.matches ? 2 : 1;
            // малое фото — уменьшенное большое; если оно вытянуто сильнее, исходный кадр делаем выше
            E = one ? H : Math.max(H, Sh * B / S);
            photos.forEach(function (p, k) {
                p.style.height = E + 'px';
                py[k] = (parseFloat(getComputedStyle(imgs[k]).objectPosition.split(' ')[1]) || 0) / 100;
            });
            draw();
        }
        // левый край места с номером v: слева L малых фото, затем активное, дальше малые
        function slot(v) {
            if (one) return v * (B + G);
            if (v <= 0) return (v + L) * (S + G);
            if (v <= 1) return L * (S + G) + v * (B + G);
            return L * (S + G) + B + G + (v - 1) * (S + G);
        }
        function draw() {
            if (!B) return;
            for (var k = 0; k < n; k++) {
                var v = wrap(k - pos, -(L + 2)), a = one ? 1 : Math.max(0, 1 - Math.abs(v)); // a: 1 — активное, 0 — малое
                var sc = one ? 1 : (S + (B - S) * a) / B, vis = one ? H : (Sh + (H - Sh) * a) / sc, cut = E - vis;
                var st = photos[k].style;
                st.transform = 'translate3d(' + slot(v).toFixed(2) + 'px,0,0) scale(' + sc.toFixed(5) + ')';
                st.clipPath = 'inset(' + cut.toFixed(2) + 'px 0 0 0 round ' + (R / sc).toFixed(2) + 'px)';
                // кадр держится за верх видимой части: лицо не срезается, пока фото меняет размер
                imgs[k].style.transform = 'translate3d(0,' + (cut * (1 - py[k])).toFixed(2) + 'px,0) scale(' + (1.1 - .1 * a).toFixed(4) + ')';
            }
        }

        /* ---------- движение ----------
           Лента идёт за плавающей целью aim, как на мягкой пружине без отскока: плавный разгон
           и торможение, а новый щелчок посреди движения продолжает его без рывка. */
        function tick(t) {
            var dt = clamp((t - last) / 1000, .001, .1), steps = Math.ceil(dt / .005); last = t;
            for (var i = 0, h = dt / steps; i < steps; i++) {
                if (!drag) aim += (target - aim) * (1 - Math.exp(-9 * h));
                var w0 = drag ? 26 : 8.5;
                vel += (w0 * w0 * (aim - pos) - 2 * w0 * vel) * h;
                pos += vel * h;
            }
            if (!drag && Math.abs(target - pos) < .0004 && Math.abs(vel) < .002) {
                // остановились: возвращаем счёт к 0…n-1, на экране ничего не меняется
                pos = target = aim = wrap(target, 0); vel = 0; raf = 0; draw(); return;
            }
            draw();
            raf = requestAnimationFrame(tick);
        }
        function run() {
            if (reduce && !drag) { pos = aim = target; vel = 0; draw(); return; }
            if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
        }
        function go(t) {
            target = t;
            var at = wrap(Math.round(t), 0);
            idx = at % m;
            photos.forEach(function (p, k) { p.classList.toggle('is-active', k === at); });
            texts.forEach(function (x, k) { x.classList.toggle('is-active', k === idx); });
            lift();
            run();
        }

        // Место под текст — по самому длинному, чтобы при листании ничего не прыгало.
        // Если текст с кнопкой не помещаются над малыми фото, лента становится выше.
        var mx = 0;
        function px(el, prop) { return parseFloat(getComputedStyle(el)[prop]) || 0; }
        function fit() {
            mx = 0;
            texts.forEach(function (t) {
                t.style.position = 'relative';
                mx = Math.max(mx, t.offsetHeight);
                t.style.position = '';
            });
            box.style.minHeight = mx + 'px';
            track.style.height = '';
            if (over.matches) {
                var need = nav.offsetHeight + px(nav, 'marginBottom') + mx + btn.offsetHeight + px(btn, 'marginTop') +
                    px(root, 'columnGap') + probe.getBoundingClientRect().height;
                if (need > track.clientHeight) track.style.height = Math.ceil(need) + 'px';
            }
            lift();
            measure();
        }
        // кнопка стоит сразу под текущим текстом
        function lift() {
            btn.style.setProperty('--lift', (over.matches && mx ? Math.max(0, mx - texts[idx].offsetHeight) : 0) + 'px');
        }
        $$('[data-dir]', root).forEach(function (b) {
            b.addEventListener('click', function () { go(target + (+b.getAttribute('data-dir'))); });
        });

        /* ---------- перетаскивание и свайп ---------- */
        var drag = null, moved = false;
        view.addEventListener('pointerdown', function (e) {
            if (e.button !== 0) return;
            moved = false;
            drag = { id: e.pointerId, x: e.clientX, from: pos, step: one ? B + G : (S + B) / 2 + G, lx: e.clientX, lt: e.timeStamp, v: 0 };
            aim = pos;
        });
        w.addEventListener('pointermove', function (e) {
            if (!drag || e.pointerId !== drag.id) return;
            var dx = e.clientX - drag.x;
            if (!moved) {
                if (Math.abs(dx) < 6) return;
                moved = true; drag.x = e.clientX; dx = 0; view.classList.add('is-dragging');
            }
            var dt = e.timeStamp - drag.lt;
            if (dt > 0) { drag.v += ((drag.lx - e.clientX) / dt - drag.v) * .4; drag.lx = e.clientX; drag.lt = e.timeStamp; } // px/мс
            aim = drag.from - dx / drag.step;
            run();
        }, { passive: true });
        function drop(e) {
            if (!drag || e.pointerId !== drag.id) return;
            var g = drag, v = e.timeStamp - g.lt > 80 ? 0 : g.v;
            drag = null; view.classList.remove('is-dragging');
            if (!moved) { go(target); return; } // обычное нажатие: лента доезжает, куда ехала
            // куда долетит по инерции; короткий свайп (от 14% шага) или резкий мах тоже листает, но не больше чем на два фото
            var base = Math.round(g.from), to = Math.round(aim + clamp(v * 260 / g.step, -1, 1));
            var by = Math.abs(v) > .35 ? v : Math.abs(aim - base) > .14 ? aim - base : 0;
            if (to === base && by) to += by > 0 ? 1 : -1;
            go(clamp(to, base - 2, base + 2));
        }
        w.addEventListener('pointerup', drop);
        w.addEventListener('pointercancel', drop);
        photos.forEach(function (p, k) {
            $('button', p).addEventListener('click', function (e) {
                if (moved && e.detail) { e.preventDefault(); return; }
                go(target + wrap(k - target, -n / 2)); // к нажатому фото — кратчайшим путём
            });
        });
        root.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') go(target + 1);
            if (e.key === 'ArrowLeft') go(target - 1);
        });

        go(target); fit();
        watchSize(view, measure);
        onResize(fit);
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(fit);
        // стили страницы могли прийти позже запуска: высоту ленты пересчитываем по ним
        $$('link[data-preload]').forEach(function (l) { if (!l.hasAttribute('data-loaded')) l.addEventListener('load', function () { setTimeout(fit, 0); }); });
        // все фото грузим заранее: с круга они могут выехать с любой стороны
        whenVisible(root, function () { imgs.forEach(function (im) { im.loading = 'eager'; }); }, function () {}, '800px');
    });

    /* =====================================================
       ПАРТНЕРЫ: логотип меняется при наведении и по таймеру
       ===================================================== */
    later(function partners() {
        var sec = $('#partners'), items = $$('.partners__item'), imgs = $$('.partners__preview img');
        if (!sec || !items.length) return;
        var idx = 0;
        function set(i) {
            if (i === idx) return;
            idx = i;
            items.forEach(function (it, k) { it.classList.toggle('is-active', k === idx); });
            imgs.forEach(function (im, k) { im.classList.toggle('is-active', k === idx); });
        }
        items.forEach(function (it, k) {
            it.addEventListener('pointerenter', function () { set(k); sec.classList.add('is-paused'); });
            it.addEventListener('pointerleave', function () { sec.classList.remove('is-paused'); });
            it.addEventListener('click', function () { set(k); });
            $('.partners__bar', it).addEventListener('animationend', function () {
                if (k === idx && sec.classList.contains('is-auto')) set((idx + 1) % items.length);
            });
        });
        whenVisible(sec, function () { sec.classList.add('is-auto'); }, function () { sec.classList.remove('is-auto'); });
    });

    /* =====================================================
       ПЛАТФОРМЫ: вкладки + вращающаяся сфера из точек
       (замена видео platforms.mp4 на 5,2 МБ)
       ===================================================== */
    var sphere = null;
    later(function platforms() {
        var root = $('#platforms-switch');
        if (!root) return;
        var tabs = $$('.platforms__tab', root), panels = $$('.platforms__panel', root);
        tabs.forEach(function (tab, k) {
            tab.addEventListener('click', function () {
                tabs.forEach(function (t, j) { t.classList.toggle('is-active', j === k); t.setAttribute('aria-selected', String(j === k)); });
                panels.forEach(function (p, j) { p.classList.toggle('is-active', j === k); });
                slideTo(k);
                if (sphere) sphere.pulse();
            });
        });
        if (reduce) return;

        // Точка слева одна на все вкладки: скользит от названия к названию и отодвигает те, мимо которых едет.
        // Только когда вкладки стоят столбиком; на телефоне они в ряд, там точка остаётся у своей вкладки
        var list = $('.platforms__tabs', root), slide = false, rows = [], dotY = 0, dotRaf = 0;
        function paint() {
            tabs[0].style.setProperty('--y', dotY.toFixed(2) + 'px');
            tabs.forEach(function (t, j) {
                // вплотную к точке название отодвинуто полностью, на расстоянии соседней строки — стоит на месте
                t.style.setProperty('--push', (1 - smooth(.34, .94, Math.abs(dotY - rows[j]) / rows.step)).toFixed(4));
            });
        }
        function slideTo(k) {
            if (!slide) return;
            cancelAnimationFrame(dotRaf);
            var from = dotY, way = rows[k] - from, t0 = performance.now();
            if (!way) return;
            var time = 800 + 150 * Math.max(0, Math.abs(way) / rows.step - 1);
            (function step(now) {
                var p = clamp((now - t0) / time, 0, 1);
                dotY = p < 1 ? from + way * countCurve(p).value : rows[k];
                paint();
                if (p < 1) dotRaf = requestAnimationFrame(step);
            })(t0);
        }
        function layTabs() {
            cancelAnimationFrame(dotRaf);
            var top = tabs.map(function (t) { return t.getBoundingClientRect().top; });
            rows = top.map(function (y) { return y - top[0]; });
            rows.step = rows[1];
            slide = rows.step > 4;
            list.classList.toggle('is-slide', slide);
            if (!slide) return;
            dotY = rows[tabs.findIndex(function (t) { return t.classList.contains('is-active'); })] || 0;
            paint();
        }
        layTabs();
        watchSize(list, layTabs);

        // Текст справа режем на строки по факту вёрстки: при смене вкладки они выезжают по очереди (.platforms__line)
        var box = $('.platforms__panels', root);
        function span(cls, text) { var s = d.createElement('span'); if (cls) s.className = cls; if (text) s.textContent = text; return s; }
        var parts = panels.map(function (p) {
            return $$('.platforms__title, .platforms__points li, .link-arrow', p).map(function (el) {
                if (el.classList.contains('link-arrow')) {
                    var mask = span('platforms__line platforms__line--link');
                    el.parentNode.insertBefore(mask, el);
                    mask.appendChild(el);
                    return { mask: mask };
                }
                var words = el.textContent.trim().split(/[ \t\r\n]+/), txt = span();
                el.textContent = '';
                el.appendChild(txt);
                return { el: el, txt: txt, words: words };
            });
        });
        function split() {
            parts.forEach(function (list) {
                var n = 0;
                list.forEach(function (o) {
                    if (o.mask) { o.mask.style.setProperty('--l', n++); return; }
                    o.txt.textContent = '';
                    var lines = [], top = null;
                    o.words.map(function (wd, i) {
                        if (i) o.txt.appendChild(d.createTextNode(' '));
                        return o.txt.appendChild(span('', wd));
                    }).forEach(function (m) {
                        var t = m.offsetTop;
                        if (top === null || Math.abs(t - top) > 3) { lines.push([]); top = t; }
                        lines[lines.length - 1].push(m.textContent);
                    });
                    o.el.style.setProperty('--l', n); // точка пункта — вместе с его первой строкой
                    o.txt.textContent = '';
                    lines.forEach(function (l, i) {
                        var m = span('platforms__line');
                        m.style.setProperty('--l', n++);
                        m.appendChild(span('', l.join(' ')));
                        if (i) o.txt.appendChild(d.createTextNode(' '));
                        o.txt.appendChild(m);
                    });
                });
            });
            box.classList.add('is-lines');
            // телефон и планшет: блок под панелью ждёт, пока выедет её последняя строка (.12s + 65 мс на строку в CSS, ссылка едет дольше)
            if (w.innerWidth <= 1024) box.setAttribute('data-reveal-len', 230 + 65 * $$('.platforms__panel.is-active .platforms__line', box).length);
            else box.removeAttribute('data-reveal-len');
        }
        split();
        // ширина строк меняется вместе со шрифтом и размером окна
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(split);
        var lastW = w.innerWidth;
        onResize(function () { if (w.innerWidth !== lastW) { lastW = w.innerWidth; split(); } });
    });

    later(function sphereCanvas() {
        var sec = $('#platforms'), cv = $('#sphere-canvas');
        if (!sec || !cv || !cv.getContext) return;
        var dots = null, noGL = false; // WebGL — за экран до секции, как у логотипа
        function renderer() { if (!dots && !noGL) { dots = dotRenderer(cv, DOT_COLORS); noGL = !dots; } return dots; }
        var W = 0, H = 0, N = 0, pts = [], buf = null, zoneTop = 0, zoneBottom = 0;
        var rotY = 0, rotX = .35, mx = 0, my = 0, cmx = 0, cmy = 0, running = false, raf = 0;
        var born = -1, kick = 0, kickTo = 0, last = 0;

        function build() {
            var r = cv.getBoundingClientRect();
            W = r.width; H = r.height;
            if (!W || !H) return;
            cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
            // свободная зона для шара: от низа заголовка до низа секции, с воздухом
            var title = $('.sec-title', sec);
            zoneTop = title ? title.getBoundingClientRect().bottom - r.top + W * .025 : H * .2;
            zoneBottom = H - W * .025;
            var count = W < 768 ? 900 : 1900;
            if (count !== N) {
                N = count; pts = []; buf = new Float32Array(N * 5);
                // случайные точки на сфере: неравномерные «сгущения», как в исходном видео
                for (var i = 0; i < N; i++) {
                    var u = Math.random() * 2 - 1, th = Math.random() * 6.2832, rad = Math.sqrt(1 - u * u);
                    pts.push({ x: Math.cos(th) * rad, y: u, z: Math.sin(th) * rad, ph: Math.random() * 6.28, j: .95 + Math.random() * .1, sz: pickSize(2.5), c: Math.random() < .35 ? 1 : 0 });
                }
            }
        }

        function frame(now) {
            raf = 0;
            if (!running) return;
            if (!W || !N) { raf = requestAnimationFrame(frame); return; }
            var dt = Math.min((now - (last || now)) / 16.67, 3); last = now;
            if (born < 0) born = now;
            var t = now / 1000;
            var grow = reduce ? 1 : easeInOut(clamp((now - born) / 1800, 0, 1));
            // толчок при смене вкладки: плавно нарастает и затухает
            kickTo *= Math.pow(.95, dt);
            kick += (kickTo - kick) * (1 - Math.pow(.92, dt));
            rotY += (.0022 + kick * .03) * dt;
            cmx += (mx - cmx) * .05; cmy += (my - cmy) * .05;
            var ay = rotY + cmx * .5, ax = rotX + cmy * .35;
            var cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
            var mobile = W < 768;
            var R, ox = W * .5, oy;
            if (mobile) { R = Math.min(W, H) * .36; oy = H * .5; }
            else {
                // крайняя точка шара с учётом перспективы и «дыхания» ≈ 1.4R — вписываем в зону
                var half = Math.max(80, (zoneBottom - zoneTop) / 2);
                R = Math.min(W * .16, half / 1.4);
                oy = (zoneTop + zoneBottom) / 2;
            }
            R *= 1 + kick * .06;
            var base = Math.max(.8, Math.min(W, 2560) / 1920);

            for (var i = 0, b = 0; i < N; i++) {
                var p = pts[i];
                var breath = reduce ? 1 : p.j + Math.sin(t * .9 + p.ph) * .05;
                var x = p.x * breath, y = p.y * breath, z = p.z * breath;
                var x1 = x * cy - z * sy, z1 = x * sy + z * cy;          // вращение вокруг Y
                var y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;        // наклон вокруг X
                var depth = (z2 + 1) / 2;                                // 0 — дальняя сторона, 1 — ближняя
                var persp = 1 / (1.9 - z2 * .45);
                var px = ox + x1 * R * persp * 1.9 * grow, py = oy + y2 * R * persp * 1.9 * grow;
                // дальние точки мельче и бледнее, ближние крупнее
                buf[b++] = px; buf[b++] = py;
                buf[b++] = base * (.65 + depth * .55) * p.sz * (.6 + grow * .4);
                buf[b++] = (.4 + depth * .6) * grow;
                buf[b++] = p.c;
            }
            dots.draw(buf, N, W, H);
            raf = requestAnimationFrame(frame);
        }
        function start() { if (running || !renderer()) return; running = true; last = 0; raf = requestAnimationFrame(frame); }
        function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

        if (finePointer) {
            sec.addEventListener('pointermove', function (e) {
                mx = e.clientX / w.innerWidth - .5; my = e.clientY / w.innerHeight - .5;
            }, { passive: true });
        }
        sphere = { pulse: function () { kickTo = 1; } };
        watchSize(cv, build);
        whenVisible(sec, start, stop, '100px 0px');
        whenNear(sec, renderer);
    });

    /* =====================================================
       ПОДВАЛ: проявляется из-под контента с лёгким параллаксом
       ===================================================== */
    later(function footerReveal() {
        var main = $('main'), inner = $('.footer__inner'), footer = $('.footer');
        if (!main || !inner || reduce) return;
        var desk = w.matchMedia('(min-width: 1025px)');
        var near = true; // пока подвал далеко за экраном, ничего не считаем
        function upd() {
            if (!near) return;
            if (!desk.matches) { inner.style.transform = inner.style.opacity = ''; return; } // после поворота iPad прозрачность не остаётся
            var shown = w.innerHeight - main.getBoundingClientRect().bottom;
            var p = clamp(shown / footer.offsetHeight, 0, 1);
            inner.style.transform = 'translate3d(0,' + ((1 - p) * 22).toFixed(2) + '%,0)';
            inner.style.opacity = p > .97 ? '' : (.3 + p * .7).toFixed(3);
        }
        onScroll(upd); onResize(upd); upd();
        if ('IntersectionObserver' in w) {
            // низ основной части ближе экрана от нижнего края окна — пора считать
            var mark = d.createElement('div');
            mark.setAttribute('aria-hidden', 'true');
            mark.style.cssText = 'position:absolute;left:0;bottom:0;width:1px;height:1px;pointer-events:none;visibility:hidden';
            if (getComputedStyle(main).position !== 'static') {
                main.appendChild(mark);
                new IntersectionObserver(function (e) {
                    var r = e[e.length - 1];
                    near = true; upd();
                    near = r.isIntersecting || r.boundingClientRect.top < 0;
                }, { rootMargin: '50% 0px 50% 0px' }).observe(mark);
            }
        }
    });

    /* =====================================================
       ФОРМА «СВЯЗАТЬСЯ С НАМИ»
       ===================================================== */
    later(function contactModal() {
        var modal = $('#contact-modal'), form = $('#contact-form');
        if (!modal || !form) return;
        w.QC_openContact = function (formType) {
            var t = $('input[name=form]', form); if (t) t.value = formType || 'contact';
            open();
        };
        var lastFocus = null, panel = $('.modal__panel', modal);
        // окно во весь экран без прокрутки: если форма выше экрана (планшет, телефон, низкое окно),
        // содержимое уменьшается целиком, пропорционально
        function fit() {
            panel.style.zoom = '';
            var k = panel.clientHeight / panel.scrollHeight;
            if (k < 1) panel.style.zoom = Math.max(.5, k).toFixed(3);
        }
        onResize(function () { if (modal.classList.contains('is-open')) fit(); });
        form.addEventListener('input', function (e) { if (e.target.tagName === 'TEXTAREA' && modal.classList.contains('is-open')) fit(); });
        function open() {
            lastFocus = d.activeElement;
            fit();
            modal.classList.add('is-open');
            modal.setAttribute('aria-hidden', 'false');
            html.classList.add('is-modal');
            d.body.style.overflow = 'hidden';
            if (lenis) lenis.stop();
            if (form.QC_reset) form.QC_reset(); // после «Спасибо» окно снова открывается с чистой формой
            $('.modal__panel', modal).focus({ preventScroll: true });
        }
        function close() {
            modal.classList.remove('is-open');
            modal.setAttribute('aria-hidden', 'true');
            html.classList.remove('is-modal');
            d.body.style.overflow = '';
            if (lenis) lenis.start();
            if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
        }
        $$('[data-open-contact]').forEach(function (b) {
            b.addEventListener('click', function () {
                if (html.classList.contains('is-menu-open')) { var bb = $('.header__burger'); if (bb) bb.click(); }
                w.QC_openContact(b.getAttribute('data-open-contact'));
            });
        });
        $$('[data-close]', modal).forEach(function (b) { b.addEventListener('click', close); });
        d.addEventListener('keydown', function (e) {
            if (!modal.classList.contains('is-open')) return;
            if (e.key === 'Escape') close();
            if (e.key === 'Tab') { // фокус не уходит из окна
                var f = $$('button, input, textarea, a[href]', modal).filter(function (x) { return x.offsetParent !== null; });
                if (!f.length) return;
                if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
                else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
            }
        });

    });

    /* =====================================================
       ФИГУРЫ: пунктирные рисунки с точками (.fig), одни на весь сайт.
       Движутся шагами: move — ход, pause — пауза (мс), по кругу; стоят, пока рисунка нет на экране.
       График скорости один у всех; тот же — --fig-ease в style.css. Образец — lab/figures/index.html.
       Координаты — единицы viewBox.
       ===================================================== */
    later(function figures() {
        var svgs = $$('.fig');
        if (!svgs.length) return;
        var EASE = bezier(.55, -.01, .19, 1);
        var DELAY = 1800; // пока прорисовывается круг и появляются точки
        var C = 173;
        function lerp(a, b, f) { return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
        function perim(pts, s) {
            var n = pts.length; s = ((s % n) + n) % n;
            var i = Math.floor(s), f = s - i;
            return lerp(pts[i], pts[(i + 1) % n], f);
        }
        function along(pts, f) {
            var L = [], tot = 0, i;
            for (i = 1; i < pts.length; i++) { var l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
            var dist = f * tot;
            for (i = 0; i < L.length; i++) { if (dist <= L[i] || i === L.length - 1) return lerp(pts[i], pts[i + 1], L[i] ? clamp(dist / L[i], 0, 1) : 1); dist -= L[i]; }
            return pts[pts.length - 1];
        }
        function put(g, p) { g.setAttribute('transform', 'translate(' + p[0].toFixed(2) + ' ' + p[1].toFixed(2) + ')'); }
        function rot(g, a) { g.setAttribute('transform', 'rotate(' + a.toFixed(2) + ' ' + C + ' ' + C + ')'); }

        var SQ2 = [[118, 118], [228, 118], [228, 228], [118, 228]];
        var TAX = [[125, 125], [221, 125], [221, 221], [125, 221]];
        // две клетки: из каждой точки свой путь; TL → BR → C → TL
        var SQ3 = {
            TL: { to: 'BR', path: [[77, 77], [173, 77], [173, 173], [269, 173], [269, 269]] },
            BR: { to: 'C', path: [[269, 269], [173, 269], [173, 173]] },
            C: { to: 'TL', path: [[173, 173], [77, 173], [77, 77]] }
        };
        var OVL = [[0, 0, 0, 0], [0, 24, 0, -24], [24, 24, -24, -24], [24, 0, -24, 0]]; // сдвиги кратны шагу пунктира: наложенные линии совпадают точка в точку

        var EIGHT = [[196, 196], [196, 2], [2, 2], [2, 196], [196, 196], [390, 196], [390, 390], [196, 390]];
        var BIG = [[13, 16], [307, 16], [307, 310], [13, 310]];

        var TYPES = {
            // 8: точка обходит два квадрата «восьмёркой»
            eight: { delay: 3000, move: 1250, pause: 0, apply: function (o, k, e) { put(o.balls[0], perim(EIGHT, k + e)); } },
            // 9: две точки обходят большой квадрат по часовой
            big: { delay: 3000, move: 1530, pause: 720, apply: function (o, k, e) {
                o.balls.forEach(function (b, i) { put(b, perim(BIG, (i ? 3 : 1) + k + e)); });
            } },
            // шестиугольник поворачивается на 60° (визуально — та же фигура, движение бесконечное)
            hex: { move: 1500, pause: 1700, apply: function (o, k, e) { rot(o.rot, 60 * (k + e)); } },
            // квадрат: два шарика обходят углы по часовой
            sq2: { move: 1200, pause: 1300, apply: function (o, k, e) {
                o.balls.forEach(function (b, i) { put(b, perim(SQ2, (i ? 3 : 1) + k + e)); });
            } },
            // две клетки: шарики перебегают по рёбрам, расстановка повторяется
            sq3: { move: 1700, pause: 1200, apply: function (o, k, e) {
                o.balls.forEach(function (b, i) {
                    var node = ['TL', 'C', 'BR'][i];
                    for (var j = 0; j < k % 3; j++) node = SQ3[node].to;
                    put(b, along(SQ3[node].path, e));
                });
            } },
            // квадрат и шарик на ребре: шарик обходит квадрат по четверти
            tax: { move: 1200, pause: 1300, apply: function (o, k, e) { put(o.balls[0], perim(TAX, 1.5 + k + e)); } },
            // два шарика на большом круге поворачиваются вокруг центра
            orbit: { move: 1700, pause: 1300, apply: function (o, k, e) { rot(o.rot, 90 * (k + e)); } },
            // две клетки расходятся по вертикали, совмещаются и снова расходятся
            ovl: { move: 1000, pause: 700, apply: function (o, k, e) {
                var a = OVL[k % 4], b = OVL[(k + 1) % 4];
                o.sq.forEach(function (s, i) {
                    put(s, [a[i * 2] + (b[i * 2] - a[i * 2]) * e, a[i * 2 + 1] + (b[i * 2 + 1] - a[i * 2 + 1]) * e]);
                });
            } },
            // внутренний пунктирный круг с шариками вращается
            inner: { move: 1600, pause: 1200, apply: function (o, k, e) { rot(o.rot, 90 * (k + e)); } }
        };

        var items = svgs.map(function (svg) {
            var o = { svg: svg, step: TYPES[svg.getAttribute('data-fig')], rot: $('[data-rot]', svg),
                balls: $$('[data-ball]', svg), sq: $$('[data-sq]', svg), visible: false, time: 0 };
            o.step.apply(o, 0, 0);
            return o;
        });
        if (reduce || !('IntersectionObserver' in w)) {
            svgs.forEach(function (s) { s.classList.add('is-on'); });
            return;
        }
        var raf = 0, last = 0;
        function tick(now) {
            raf = 0;
            var dt = last ? Math.min(64, now - last) : 16, any = false; last = now;
            items.forEach(function (o) {
                if (!o.visible) return;
                any = true;
                if (!o.on) return;
                o.time += dt;
                var t = o.time - (o.step.delay || DELAY);
                if (t <= 0) return;
                var cyc = o.step.move + o.step.pause, k = Math.floor(t / cyc), tc = t - k * cyc;
                o.step.apply(o, k, tc < o.step.move ? EASE(tc / o.step.move).value : 1);
            });
            if (any) raf = requestAnimationFrame(tick);
        }
        // фигура — украшение: прорисовывается следом за заголовком своего блока, а не раньше него
        function turnOn(o) {
            if (o.wait) return;
            o.wait = true;
            var box = o.svg.closest('.sv-card, section'), head = box && $(box.matches('.sv-card') ? '.sv-card__head' : 'h1[data-reveal]', box);
            function go() { setTimeout(function () { o.on = true; o.svg.classList.add('is-on'); }, Math.max(0, head ? head.qcAt - performance.now() + 150 : 0)); }
            if (head && !head.qcAt) head.addEventListener('qc:reveal', go, { once: true }); else go();
        }
        var io = new IntersectionObserver(function (es) {
            es.forEach(function (e) {
                var o = items[svgs.indexOf(e.target)];
                o.visible = e.isIntersecting;
                if (o.visible) turnOn(o);
            });
            if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
        }, { rootMargin: '0px 0px -12% 0px', threshold: .15 });
        onReady(function () { svgs.forEach(function (s) { io.observe(s); }); });
    });

    /* =====================================================
       «О КОМПАНИИ»: ПРЕИМУЩЕСТВА — закреплённая сцена
       1) видео раскрывается с половины экрана на весь экран
       2) по нему проезжает надпись «Управляем активами инвесторов»
       3) снизу поднимаются три карточки преимуществ
       ===================================================== */
    later(function advantages() {
        var sec = $('#gains');
        if (!sec) return;
        var media = $('.gains__media', sec), intro = $('.gains__intro', sec), marquee = $('.gains__marquee', sec),
            points = $('.gains__points', sec);
        var desk = w.matchMedia('(min-width: 1025px)');
        var cur = 0, target = 0, raf = 0, pointsBottom = 0;
        // 3D-логотип в media рисует и крутит отдельный модуль logo-3d.js

        // низ последней карточки внутри сцены (карточки расставлены по vw, как в макете 16:9)
        function measurePoints() {
            var last = points.lastElementChild;
            pointsBottom = last ? last.offsetTop + Math.max(last.offsetHeight, last.scrollHeight) : 0;
        }

        function apply(p) {
            if (!desk.matches) {
                media.style.setProperty('--open', 1);
                intro.style.transform = intro.style.opacity = marquee.style.transform = marquee.style.opacity = points.style.transform = '';
                return;
            }
            var open = easeInOut(clamp((p - .06) / .24, 0, 1));
            media.style.setProperty('--open', open.toFixed(4));
            intro.style.opacity = (1 - smooth(.04, .2, p)).toFixed(3);
            intro.style.transform = 'translate3d(' + (-4 * smooth(.04, .24, p)).toFixed(3) + 'vw,0,0)';

            var vw = w.innerWidth, mw = marquee.offsetWidth;
            var mt = clamp((p - .24) / (.7 - .24), 0, 1);
            marquee.style.transform = 'translate3d(' + (vw - mt * (vw + mw * .82)).toFixed(1) + 'px,0,0)';
            marquee.style.opacity = (1 - smooth(.62, .74, p)).toFixed(3);

            var pt = easeInOut(clamp((p - .56) / .42, 0, 1));
            // на экранах ниже 16:9 карточки поднимаются выше, чтобы последняя влезла целиком
            var endY = Math.min(-9.6 * vw / 100, w.innerHeight - pointsBottom - 2.08 * vw / 100);
            points.style.transform = 'translate3d(0,' + ((1 - pt) * w.innerHeight + pt * endY).toFixed(1) + 'px,0)';
        }
        function measure() {
            var r = sec.getBoundingClientRect();
            target = clamp(-r.top / Math.max(1, sec.offsetHeight - w.innerHeight), 0, 1);
            if (reduce) { cur = target; apply(cur); return; }
            if (!raf) raf = requestAnimationFrame(step);
        }
        // сцена догоняет скролл с мягкой инерцией
        function step() {
            raf = 0;
            cur += (target - cur) * .12;
            if (Math.abs(target - cur) < .0005) cur = target;
            apply(cur);
            if (cur !== target) raf = requestAnimationFrame(step);
        }
        onScroll(measure); onResize(function () { measurePoints(); measure(); });
        measurePoints(); measure(); apply(cur);
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { measurePoints(); apply(cur); });
    });

    /* =====================================================
       АККОРДЕОН ВАКАНСИЙ
       ===================================================== */
    later(function accordion() {
        $$('.acc__head').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var item = btn.closest('.acc__item'), open = !item.classList.contains('is-open');
                item.classList.toggle('is-open', open);
                btn.setAttribute('aria-expanded', String(open));
            });
        });
    });

    /* =====================================================
       КУРСОР «ЛИСТАТЬ» над лентой команды (как в макете)
       ===================================================== */
    later(function dragCursor() {
        var view = $('.team__viewport');
        if (!view || !finePointer || reduce) return;
        var c = d.createElement('div');
        c.className = 'drag-cursor'; c.setAttribute('aria-hidden', 'true');
        c.innerHTML = '<span>' + byLang('листать', 'drag') + '</span>';
        d.body.appendChild(c);
        var x = -200, y = -200, tx = -200, ty = -200, s = 0, ts = 0, raf = 0;
        function loop() {
            raf = 0;
            x += (tx - x) * .2; y += (ty - y) * .2; s += (ts - s) * .16;
            c.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')';
            if (Math.abs(tx - x) > .1 || Math.abs(ty - y) > .1 || Math.abs(ts - s) > .001) raf = requestAnimationFrame(loop);
        }
        function kick() { if (!raf) raf = requestAnimationFrame(loop); }
        view.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse') return; x = tx = e.clientX; y = ty = e.clientY; ts = 1; view.classList.add('has-cursor'); kick(); });
        view.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; kick(); });
        view.addEventListener('pointerdown', function () { ts = .8; kick(); });
        view.addEventListener('pointerup', function () { ts = 1; kick(); });
        view.addEventListener('pointerleave', function () { ts = 0; view.classList.remove('has-cursor'); kick(); });
    });

    /* =====================================================
       ФОРМЫ (всплывающая, «Обратная связь», вакансии, подбор курса):
       проверка полей, отправка, экран «Спасибо»
       Обработчик: /api/contact.php, ответ JSON { ok, message, errors }
       ===================================================== */
    later(function forms() {
        var ERR = {
            name: { empty: byLang('Укажите имя', 'Enter your name') },
            phone: { empty: byLang('Укажите телефон', 'Enter your phone'), bad: byLang('Не хватает цифр', 'Some digits are missing') },
            mail: { empty: byLang('Укажите email', 'Enter your email'), bad: byLang('Проверьте email', 'Check your email') },
            accept: { empty: byLang('Нужно согласие на обработку данных', 'Please consent to data processing') },
            file: { bad: byLang('Файл больше 10 МБ', 'The file is larger than 10 MB') }
        };
        var THANKS = '<span class="thanks__mark" aria-hidden="true"><i></i><svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="47.5" pathLength="1"/><path d="M32 49.5L43.5 61L65 37" pathLength="1"/></svg></span>' +
            '<div class="thanks__body"><p class="thanks__title line"><span>' + byLang('Спасибо', 'Thank you') + '</span></p>' +
            '<p class="thanks__text">' + byLang('Мы получили вашу заявку и' + (stratTouch.matches ? '&nbsp;' : ' ') + 'свяжемся с вами в&nbsp;ближайшее время', 'We have received your request and will contact you shortly') + '</p>' +
            '<button class="link-arrow thanks__again" type="button"><span>' + byLang('Заполнить ещё одну форму', 'Fill out another form') + '</span><svg aria-hidden="true"><use href="#i-chevron"/></svg></button></div>';

        $$('form[data-endpoint]').forEach(function (form) {
            var file = $('input[type=file]', form), fileTxt = $('.file__txt', form);
            var status = $('.form__status', form), btn = $('button[type=submit]', form);
            var fields = $$('input, textarea', form).filter(function (el) { return el.type !== 'hidden' && el.name !== 'website'; });
            var area = $('textarea', form);

            /* ---------- проверка ---------- */
            function problem(el) {
                var v = (el.value || '').trim(), t = ERR[el.name] || {};
                if (el.type === 'checkbox') return el.required && !el.checked ? t.empty : '';
                if (el.type === 'file') return el.files[0] && el.files[0].size > 10 * 1024 * 1024 ? t.bad : '';
                if (!v) return el.required ? t.empty || byLang('Заполните поле', 'Fill in this field') : '';
                if (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return t.bad;
                if (el.type === 'tel' && v.replace(/\D/g, '').length < 10) return t.bad;
                return '';
            }
            function mark(el, text) {
                var f = el.closest('.field, .check, .file');
                if (!f) return;
                f.classList.toggle('is-invalid', !!text);
                if (text) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
                if (text && f.classList.contains('field')) {
                    var m = $('.field__err', f);
                    if (!m) { m = d.createElement('em'); m.className = 'field__err'; f.appendChild(m); void m.offsetWidth; }
                    m.textContent = text;
                }
                // всё исправлено — общая строка с ошибкой больше не нужна
                if (!text && status.classList.contains('is-error') && !$('.is-invalid', form)) status.classList.remove('is-shown');
            }
            function check(el) { var t = problem(el); mark(el, t); return !t; }

            fields.forEach(function (el) {
                el.addEventListener('input', function () {
                    el.QC_touched = true;
                    // исправление видно сразу; стёртое обязательное поле сразу показывает ошибку
                    if (el.closest('.is-invalid') || (el.required && !el.value)) check(el);
                });
                el.addEventListener('blur', function () { if (el.value || el.QC_touched) check(el); });
                el.addEventListener('change', function () {
                    if ((el.type === 'checkbox' || el.type === 'file') && !check(el)) say(problem(el), true);
                });
            });
            if (file) file.addEventListener('change', function () {
                fileTxt.textContent = file.files[0] ? file.files[0].name : byLang('Прикрепить файл', 'Attach a file');
            });

            /* ---------- «Сообщение» растёт вместе с текстом ---------- */
            function grow() {
                if (!area) return;
                var st = area.style, was = area.offsetHeight, top = area.scrollTop;
                st.transition = 'none'; st.height = '';
                var base = area.offsetHeight, line = area.offsetHeight - area.clientHeight;
                var max = parseFloat(getComputedStyle(area).maxHeight) || 1e4;
                var full = area.value ? area.scrollHeight + line : base;
                var over = full > max + 1;
                st.height = was + 'px'; void area.offsetHeight;
                st.transition = '';
                st.height = full > base + 1 ? Math.min(full, max) + 'px' : '';
                st.overflowY = over ? 'auto' : '';
                area.toggleAttribute('data-lenis-prevent', over);
                area.scrollTop = top;
            }
            if (area) { area.addEventListener('input', grow); onResize(function () { if (area.value) grow(); }); }

            function say(text, isError) {
                status.classList.toggle('is-error', !!isError);
                status.classList.remove('is-shown'); void status.offsetWidth;
                status.textContent = text; status.classList.add('is-shown');
            }
            function clear() {
                form.reset();
                fields.forEach(function (el) { el.QC_touched = false; mark(el, ''); });
                if (fileTxt) fileTxt.textContent = byLang('Прикрепить файл', 'Attach a file');
                status.classList.remove('is-shown', 'is-error'); status.textContent = '';
                grow();
            }

            /* ---------- форма → «Спасибо» → форма ---------- */
            var box = form.parentElement, inModal = !!form.closest('.modal');
            var thanks = null, parts = [], timer = 0;
            function place() {
                if (thanks && !inModal) thanks.style.top = parts[0].offsetTop + 'px';
            }
            onResize(place);
            function showThanks() {
                box.classList.add('has-thanks');
                // то, что уходит: вводный текст и строки формы
                parts = $$('.modal__title, .modal__lead, .feedback__lead, .ac-study__lead', box).concat(
                    Array.prototype.filter.call(form.children, function (x) { return x.type !== 'hidden' && !x.classList.contains('form__trap'); }));
                form.inert = true;
                parts.forEach(function (x, i) { x.style.setProperty('--k', i); x.classList.remove('is-back'); x.classList.add('is-away'); });
                thanks = d.createElement('div');
                thanks.className = 'thanks'; thanks.tabIndex = -1; thanks.setAttribute('role', 'status');
                thanks.innerHTML = THANKS;
                box.appendChild(thanks);
                place();
                $('.thanks__again', thanks).addEventListener('click', function () { hideThanks(); });
                clearTimeout(timer);
                timer = setTimeout(function () {
                    timer = setTimeout(clear, 400); // поля очищаются, когда их уже не видно
                    thanks.classList.add('is-on');
                    thanks.focus({ preventScroll: true });
                    var r = $('.thanks__mark', thanks).getBoundingClientRect();
                    if (!inModal && (r.top < 90 || r.bottom > w.innerHeight - 40)) {
                        var y = w.scrollY + r.top - w.innerHeight * .35;
                        if (lenis) lenis.scrollTo(y, { duration: 1.2 }); else w.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
                    }
                }, reduce ? 0 : 400);
            }
            function hideThanks(now) {
                if (!thanks) return;
                var old = thanks; thanks = null;
                clearTimeout(timer); clear();
                form.inert = false;
                if (now) { old.remove(); parts.forEach(function (x) { x.classList.remove('is-away', 'is-back'); }); return; }
                old.classList.add('is-off');
                timer = setTimeout(function () {
                    old.remove();
                    parts.forEach(function (x) { x.classList.add('is-back'); x.classList.remove('is-away'); });
                    if (finePointer) fields[0].focus({ preventScroll: true });
                    timer = setTimeout(function () { parts.forEach(function (x) { x.classList.remove('is-back'); }); }, 1500);
                }, reduce ? 0 : 380);
            }
            form.QC_reset = function () { hideThanks(true); };

            /* ---------- отправка ---------- */
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                if (btn.disabled) return;
                if (!fields.map(check).every(Boolean)) {
                    var bad = fields.filter(problem)[0];
                    say(bad.closest('.field') ? byLang('Проверьте выделенные поля', 'Check the highlighted fields') : problem(bad), true);
                    bad.focus();
                    return;
                }
                btn.disabled = true; form.classList.add('is-sending');
                var wait = setTimeout(function () { say(byLang('Отправляем…', 'Sending…')); }, 300); // при быстром ответе надпись не мелькает
                fetch(form.getAttribute('data-endpoint'), { method: 'POST', body: new FormData(form), credentials: 'same-origin' })
                    .then(function (r) { return r.json().catch(function () { return { ok: false, message: byLang('Сервер ответил ошибкой (' + r.status + '). Попробуйте позже или позвоните нам.', 'The server returned an error (' + r.status + '). Please try again later or call us.') }; }); },
                        function () { return { ok: false, message: byLang('Нет связи с сервером. Попробуйте ещё раз или позвоните нам.', 'No connection to the server. Please try again or call us.') }; })
                    .then(function (res) {
                        clearTimeout(wait);
                        btn.disabled = false; form.classList.remove('is-sending');
                        if (res.ok) { showThanks(); return; }
                        Object.keys(res.errors || {}).forEach(function (k) {
                            var el = form.elements[k]; if (el && el.closest) mark(el, res.errors[k]);
                        });
                        say(res.message || byLang('Не удалось отправить', 'Could not send the form'), true);
                    });
            });
        });

    });

    later(runScroll);
    flush();
    }
})();
