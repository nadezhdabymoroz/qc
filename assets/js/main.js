/* =========================================================
   Quantum Capital: главный экран
   Без зависимостей. Анимации только через transform/opacity,
   все циклы на requestAnimationFrame и останавливаются, когда не нужны.
   ========================================================= */
(function () {
    'use strict';

    var d = document;
    var html = d.documentElement;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    function $(s, ctx) { return (ctx || d).querySelector(s); }
    function $$(s, ctx) { return Array.prototype.slice.call((ctx || d).querySelectorAll(s)); }

    /* Вызов колбэка, когда прелоадер закончил (или сразу, если уже закончил) */
    function onReady(fn) {
        if (window.QC_READY || !$('#preloader')) { fn(); return; }
        d.addEventListener('qc:ready', fn, { once: true });
    }

    /* Текущая прокрутка. Читается один раз за кадр: каждое обращение к window.scrollY заставляет
       браузер заново считать раскладку, если до этого в кадре что-то поменялось.
       Где работает плавная прокрутка (Lenis), берём её значение — оно уже известно. */
    // Первое чтение — при первом запросе, а не при загрузке скрипта: иначе браузер ради него
    // раньше времени считает раскладку всей страницы (длинная задача на старте).
    var scrollSaved = -1;
    window.addEventListener('scroll', function () { if (!window.QC_LENIS) scrollSaved = window.scrollY; }, { passive: true });
    window.QC_scroll = function () {
        if (window.QC_LENIS) return window.QC_LENIS.animatedScroll;
        if (scrollSaved < 0) scrollSaved = window.scrollY;
        return scrollSaved;
    };

    /* =====================================================
       ТИПОГРАФИКА
       Предлоги, союзы и числа не отрываются от следующего слова, в последней строке не остаётся
       одно слово, слова с дефисом не переносятся. Меняются только пробелы в тексте на
       неразрывные, поэтому в разметке писать &nbsp; не нужно.
       Работает до скриптов страниц и до копирования кнопок: они берут уже готовый текст.
       ===================================================== */
    (function typography() {
        var NB = '\u00a0', WJ = '\u2060'; // неразрывный пробел и запрет переноса (невидимый знак)
        var SHORT = '[а-яё]{1,2}|для|без|при|над|под|про|или|что|как|это|все|из-за|из-под|через|перед|между|около|после|среди|кроме|the|and|for|of|to|in|on|at|by|or|an?';
        var short = new RegExp('(^|[\\s(«"„—–])(' + SHORT + ')[ \\t\\r\\n]+', 'gi');
        var SKIP = 'script,style,noscript,svg,textarea,.preloader,.stat__num,[data-count],[data-to]';
        var BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,dd,dt,td,blockquote,figcaption,label';

        function glue(s) {
            s = s.replace(short, '$1$2' + NB).replace(short, '$1$2' + NB); // дважды: «и в доме»
            s = s.replace(/(^|\s)([а-яё],)[ \t\r\n]+/gi, '$1$2' + NB) // «и, более»
                .replace(/(\d)[ \t\r\n]+(?=[а-яё%₸$€])/gi, '$1' + NB)
                .replace(/[ \t\r\n]+(?=(?:[—–]|\.\.\.|…)(?:\s|$))/g, NB)
                .replace(/[ \t\r\n]+(?=(?:бы|ли|же|б|ж)(?![а-яё]))/gi, NB);
            // адреса почты и сайтов не трогаем: их копируют
            if (!/@|:\/\//.test(s)) s = s.replace(/([0-9a-zа-яё])-(?=[0-9a-zа-яё])/gi, '$1' + WJ + '-' + WJ);
            return s;
        }
        // Телефон и планшет: тире держится и за следующее слово, поэтому не висит ни в конце, ни в начале строки
        var narrow = window.matchMedia('(max-width: 1024px)').matches;
        function dash(s) {
            s = s.replace(/(\d)([–—])(?=\d)/g, '$1' + WJ + '$2' + WJ); // «5–10 лет»
            return s.replace(/(\S+)\u00a0([—–])[ \t\r\n]+(?=(\S+))/g, function (all, a, m, b) {
                return a.split(NB).pop().length + b.split(NB)[0].length <= 26 ? a + NB + m + WJ + NB : all; // WJ: после тире браузер переносит строку даже перед неразрывным пробелом
            });
        }
        // два последних слова держим вместе; длинную пару в крупном заголовке не склеиваем — не влезет на телефон
        function tail(s, limit) {
            return s.replace(/(\S+)[ \t\r\n]+(\S+)(\s*)$/, function (all, a, b, end) {
                return a.length + b.length <= limit ? a + NB + b + end : all;
            });
        }

        var walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT), node, last = new Map();
        while ((node = walker.nextNode())) {
            var host = node.parentElement;
            if (!/\S/.test(node.nodeValue) || !host || host.closest(SKIP)) continue;
            var text = glue(node.nodeValue);
            if (narrow && !host.closest('h1,h2,h3')) text = dash(text);
            if (text !== node.nodeValue) node.nodeValue = text;
            var block = host.closest(BLOCK);
            if (block) last.set(block, node);
        }
        last.forEach(function (n, block) {
            if (block.textContent.trim().split(/\s+/).length < 4) return;
            // строки заголовка заданы вручную (.line): только браузер решает, переносить ли их на узком экране
            if (block.querySelector('.line') && !block.hasAttribute('data-split')) return;
            // data-orphan: переносы как на исходном сайте, последнее слово может стоять в строке одно
            if (block.hasAttribute('data-orphan')) return;
            var text = tail(n.nodeValue, /^H[12]$/.test(block.tagName) ? 18 : block.tagName === 'H3' ? 24 : 36);
            if (text !== n.nodeValue) n.nodeValue = text;
        });
        // вторая копия текста в «перекатах» берётся из атрибута: должна совпадать с первой
        $$('[data-text]').forEach(function (el) { el.setAttribute('data-text', el.classList.contains('link-roll') ? el.textContent : glue(el.getAttribute('data-text'))); });
    })();

    /* ---------- Ширина полосы прокрутки ----------
       Когда открыто окно или меню, полоса исчезает; CSS добавляет отступ --sbw, и страница не прыгает.
       Измеряем заранее, пока полоса на месте. */
    function measureScrollbar() {
        if (html.classList.contains('is-modal') || html.classList.contains('is-menu-open') || html.classList.contains('is-loading')) return;
        html.style.setProperty('--sbw', window.innerWidth - html.clientWidth + 'px');
    }
    onReady(function () { requestAnimationFrame(measureScrollbar); });
    window.addEventListener('resize', measureScrollbar);

    /* =====================================================
       ПЕРЕХОДЫ МЕЖДУ СТРАНИЦАМИ
       Прежняя страница гаснет, новая проявляется (стили is-away и is-repeat — в <head>).
       ===================================================== */
    (function pageFade() {
        var FADE = 350; // как в html.is-away
        var away = false;
        // на window: обработчики самих ссылок уже отработали и могли отменить переход
        window.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var a = e.target.closest && e.target.closest('a[href]');
            if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
            var url = new URL(a.href, location.href);
            if (url.origin !== location.origin) return;                                // другой сайт, почта, телефон
            if (/\.(?!html?$|php$)[a-z0-9]{2,5}$/i.test(url.pathname)) return;          // файл
            if (url.pathname === location.pathname && url.search === location.search) {
                if (url.hash || /#$/.test(a.getAttribute('href'))) return;             // якорь на этой же странице
            }
            e.preventDefault();
            if (away) return;
            away = true;
            html.classList.add('is-away');
            setTimeout(function () { location.href = url.href; }, reduceMotion ? 0 : FADE);
            setTimeout(back, 8000); // переход не состоялся: возвращаем страницу
        });
        function back() { away = false; html.classList.remove('is-away'); }
        // кнопка «Назад»: браузер достаёт страницу из памяти такой, какой она была при уходе
        window.addEventListener('pageshow', function (e) { if (e.persisted) back(); });
    })();

    /* ---------- Задержки для букв заголовка ---------- */
    $$('.hero__title .ch').forEach(function (ch, i) { ch.style.setProperty('--i', i); });

    /* =====================================================
       ВИДЕО ГЛАВНОГО ЭКРАНА
       ===================================================== */
    var video = $('#hero-video');
    if (video) {
        var heroVisible = true;
        var markPlaying = function () { video.classList.add('is-playing'); };
        video.addEventListener('playing', markPlaying, { once: true });

        var tryPlay = function () {
            var p = video.play();
            if (p && p.catch) p.catch(function () { /* автоплей запрещён: остаётся постер */ });
        };
        // Видео стартует, когда фон почти закончил плавное приближение.
        // Пока идёт zoom, на экране неподвижный первый кадр: слой рисуется один раз,
        // и масштабирование ничего не стоит даже на слабых телефонах.
        var started = false;
        onReady(function () {
            setTimeout(function () { started = true; if (heroVisible && !d.hidden) tryPlay(); }, reduceMotion ? 0 : 2300);
        });

        // пауза, когда вкладка скрыта или экран прокручен: экономия CPU и батареи
        d.addEventListener('visibilitychange', function () {
            if (d.hidden) video.pause(); else if (started && heroVisible) tryPlay();
        });
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                heroVisible = entries[0].isIntersecting;
                if (!started) return;
                if (heroVisible) tryPlay(); else video.pause();
            }).observe($('#hero'));
        }
    }

    /* =====================================================
       ГЛАВНЫЙ ЭКРАН: видео чуть двигается за курсором; при прокрутке ничего не сдвигается
       ===================================================== */
    (function parallax() {
        var media = $('#hero-media');
        if (!media || reduceMotion || !finePointer) return;

        var mx = 0, my = 0, cx = 0, cy = 0, raf = 0, ready = false;

        function loop() {
            raf = 0;
            cx += (mx - cx) * .06;
            cy += (my - cy) * .06;
            // translate внутреннего контейнера; scale прелоадер-анимации живёт в CSS на том же элементе,
            // поэтому параллакс пишем через переменные и отдельный transform у дочерних слоёв
            media.style.setProperty('--px', (cx * 14).toFixed(2) + 'px');
            media.style.setProperty('--py', (cy * 10).toFixed(2) + 'px');
            if (Math.abs(mx - cx) > .001 || Math.abs(my - cy) > .001) raf = requestAnimationFrame(loop);
        }
        // когда первый экран прокручен, параллакс не считаем: его всё равно не видно
        function kick() { if (!raf && ready && window.QC_scroll() < window.innerHeight + 200) raf = requestAnimationFrame(loop); }

        window.addEventListener('pointermove', function (e) {
            mx = (e.clientX / window.innerWidth - .5) * -1;
            my = (e.clientY / window.innerHeight - .5) * -1;
            kick();
        }, { passive: true });
        onReady(function () { ready = true; kick(); });
    })();

    /* =====================================================
       ШАПКА: одна логика на все страницы, только здесь меняются is-hidden и is-solid
       Вниз — прячется, вверх — показывается, но только когда страница прошла STEP пикселей
       в одну сторону. Повторы и сдвиги на доли пикселя (плавная прокрутка, палец на экране)
       состояние не меняют. У самого верха шапка видна всегда.
       ===================================================== */
    (function headerState() {
        var header = $('#header'), hero = $('#hero');
        if (!header) return;
        var STEP = 40;
        var hidden = false, ticking = false, started = false;
        var edge = 0;    // крайняя точка хода: от неё считается путь до смены состояния
        var headH = 0, heroEnd = 0, maxY = 0;
        var cloudText = $('.sv-hero .crumbs'), clearTo = -1; // первый экран с облаком точек: до какой прокрутки шапка без подложки

        function measure() {
            headH = header.offsetHeight;
            heroEnd = hero ? hero.offsetTop + hero.offsetHeight : 0;
            clearTo = cloudText ? Math.max(0, cloudText.offsetTop - headH) : -1; // пока под шапку не заехал текст
            maxY = html.scrollHeight - window.innerHeight;
        }
        // без «резинки» на краях страницы (iOS)
        function scrollPos() { return Math.max(0, Math.min(window.QC_scroll(), maxY)); }
        function setHidden(v) {
            if (v === hidden) return;
            hidden = v;
            header.classList.toggle('is-hidden', v);
            html.classList.toggle('is-head-hidden', v); // липкие блоки под шапкой поднимаются вместе с ней (--head-off в style.css)
        }
        // открыто меню — шапка остаётся на месте
        function held() { return html.classList.contains('is-menu-open') || !!$('[data-dropdown].is-open', header); }

        function update() {
            ticking = false;
            var y = scrollPos();
            header.classList.toggle('is-solid', !hero || y >= heroEnd - headH); // светлая подложка над светлыми секциями
            header.classList.toggle('is-clear', y <= clearTo);
            if (!started) return;
            if (y <= headH || held()) { edge = y; setHidden(false); return; }
            if (hidden) {
                edge = Math.max(edge, y);
                if (edge - y >= STEP) { edge = y; setHidden(false); }
            } else {
                edge = Math.min(edge, y);
                if (y - edge >= STEP) { edge = y; setHidden(true); }
            }
        }
        function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
        // высота страницы изменилась (раскрыли вопрос, сменили фильтр): это не прокрутка, путь считаем заново
        // Первый замер делает ResizeObserver: он срабатывает сразу после первой раскладки, до отрисовки кадра,
        // поэтому классы шапки стоят уже на первом кадре. Замер при загрузке скрипта заставил бы браузер
        // считать раскладку всей страницы раньше времени (длинная задача на старте).
        var first = true;
        function relayout() { measure(); edge = scrollPos(); if (first) { first = false; update(); } else onScroll(); }

        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', relayout);
        if ('ResizeObserver' in window) new ResizeObserver(relayout).observe(d.body); else relayout();
        // переход в спрятанную шапку с клавиатуры
        header.addEventListener('focusin', function () { edge = scrollPos(); setHidden(false); });
        onReady(function () { started = true; relayout(); });
    })();

    /* =====================================================
       ВЫПАДАЮЩЕЕ МЕНЮ «УСЛУГИ»
       ===================================================== */
    $$('[data-dropdown]').forEach(function (wrap) {
        var btn = $('button', wrap);
        var closeTimer = 0;
        function set(open) {
            clearTimeout(closeTimer);
            wrap.classList.toggle('is-open', open);
            btn.setAttribute('aria-expanded', String(open));
        }
        btn.addEventListener('click', function () { set(!wrap.classList.contains('is-open')); });
        if (finePointer) {
            wrap.addEventListener('pointerenter', function () { set(true); });
            wrap.addEventListener('pointerleave', function () { closeTimer = setTimeout(function () { set(false); }, 180); });
        }
        d.addEventListener('click', function (e) { if (!wrap.contains(e.target)) set(false); });
        d.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
    });

    /* =====================================================
       ФИГУРЫ В КАРТОЧКАХ МЕНЮ «УСЛУГИ»: стоят, пока на карточку не навели,
       потом двигаются шагами, как на страницах услуг
       ===================================================== */
    (function menuFigures() {
        function bezier(x1, y1, x2, y2) {
            function at(a, b, t) { var u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t; }
            return function (x) {
                if (x <= 0) return 0; if (x >= 1) return 1;
                var lo = 0, hi = 1, t = x;
                for (var i = 0; i < 20; i++) { if (at(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
                return at(y1, y2, t);
            };
        }
        var EASE = bezier(.55, -.01, .19, 1);
        // точка на ломаной: f — доля пути от 0 до 1
        function along(p, f) {
            var L = [], sum = 0, i;
            for (i = 1; i < p.length; i++) { L.push(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); sum += L[i - 1]; }
            var s = f * sum;
            for (i = 0; i < L.length - 1 && s > L[i]; i++) s -= L[i];
            var k = Math.min(1, s / L[i]);
            return [p[i][0] + (p[i + 1][0] - p[i][0]) * k, p[i][1] + (p[i + 1][1] - p[i][1]) * k];
        }
        function put(g, p) { g.setAttribute('transform', 'translate(' + p[0].toFixed(2) + ' ' + p[1].toFixed(2) + ')'); }
        function rot(g, a) { g.setAttribute('transform', 'rotate(' + a.toFixed(2) + ' 173 173)'); }
        var SQ = [[118, 118], [228, 118], [228, 228], [118, 228]];
        var CELLS = [ // левая верхняя → правая нижняя → центр → левая верхняя
            [[77, 77], [173, 77], [173, 173], [269, 173], [269, 269]],
            [[269, 269], [173, 269], [173, 173]],
            [[173, 173], [77, 173], [77, 77]]
        ];
        var MOVE = {
            hex: { time: 1300, go: function (o, k, e) { rot(o.rot, 60 * (k + e)); } },
            orbit: { time: 1500, go: function (o, k, e) { rot(o.rot, 90 * (k + e)); } },
            sq2: { time: 1100, go: function (o, k, e) { o.balls.forEach(function (b, i) { var s = (i ? 3 : 1) + k; put(b, along([SQ[s % 4], SQ[(s + 1) % 4]], e)); }); } },
            sq3: { time: 1500, go: function (o, k, e) { o.balls.forEach(function (b, i) { put(b, along(CELLS[([0, 2, 1][i] + k) % 3], e)); }); } }
        };
        var PAUSE = 350, calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!calm) Array.prototype.forEach.call(d.querySelectorAll('.dropdown__card'), function (card) {
            var m = MOVE[card.getAttribute('data-ico')], k = 0, over = false, busy = false, t0 = 0;
            var o = { rot: card.querySelector('[data-rot]'), balls: Array.prototype.slice.call(card.querySelectorAll('[data-ball]')) };
            function frame(now) {
                var t = now - t0;
                m.go(o, k, EASE(t / m.time));
                if (t < m.time) { requestAnimationFrame(frame); return; }
                k++; // шаг всегда доводится до конца, даже если курсор уже ушёл
                setTimeout(function () { busy = false; start(); }, PAUSE);
            }
            function start() { if (!over || busy) return; busy = true; requestAnimationFrame(function (now) { t0 = now; frame(now); }); }
            card.addEventListener('pointerenter', function () { over = true; start(); });
            card.addEventListener('pointerleave', function () { over = false; });
        });
    })();

    /* =====================================================
       МОБИЛЬНОЕ МЕНЮ
       ===================================================== */
    (function mobileMenu() {
        var btn = $('.header__burger');
        var menu = $('#mobile-menu');
        if (!btn || !menu) return;
        // оба слова лежат друг под другом, прокручивает их CSS (см. .header__burger-txt)
        var words = html.lang === 'en' ? ['menu', 'close'] : ['меню', 'закрыть'];
        var txt = $('.header__burger-txt', btn);
        txt.setAttribute('aria-hidden', 'true');
        txt.innerHTML = '<span>' + words[0] + '</span><span>' + words[1] + '</span>';
        btn.setAttribute('aria-label', words[0]);
        function measure() {
            var a = Math.ceil(txt.children[0].getBoundingClientRect().width), b = Math.ceil(txt.children[1].getBoundingClientRect().width), max = Math.max(a, b);
            if (!max) return; // большой экран: кнопки нет
            btn.style.setProperty('--bw', max + 'px');
            btn.style.setProperty('--m', (max - a) + 'px'); // короткое слово стоит у правого края
            btn.style.setProperty('--c', (max - b) + 'px');
        }
        // первый замер делает ResizeObserver (сразу после первой раскладки, до отрисовки кадра);
        // замер при загрузке скрипта заставил бы браузер раньше времени считать раскладку всей страницы
        if (!window.ResizeObserver) measure();
        // ширина слов меняется, когда догружается шрифт (fonts.ready может сработать раньше него)
        // или кнопка появляется на узком экране: перемеряем, иначе слово срезается
        if (window.ResizeObserver) {
            var ro = new ResizeObserver(measure);
            ro.observe(txt.children[0]); ro.observe(txt.children[1]);
        } else {
            if (d.fonts && d.fonts.ready) d.fonts.ready.then(measure);
            window.addEventListener('resize', measure);
        }
        // «Услуги»: раскрывающийся список; стрелки и фигуры карточек те же, что в выпадающем меню шапки
        var group = $('.mobile-menu__group', menu), more = $('.mobile-menu__more', menu);
        function unfold(open) {
            group.classList.toggle('is-open', open);
            more.setAttribute('aria-expanded', String(open));
        }
        $$('.mobile-menu__card', menu).forEach(function (card) {
            var src = $('.dropdown__card[href="' + card.getAttribute('href') + '"]');
            if (src) $$('svg', src).forEach(function (s) { card.appendChild(s.cloneNode(true)); });
        });
        more.addEventListener('click', function (e) {
            unfold(!group.classList.contains('is-open'));
            if (e.detail) more.blur(); // рамка нужна только при выборе с клавиатуры, как у кнопки меню
        });
        var closing = 0;
        function set(open) {
            if (open) unfold(false); // меню всегда открывается со свёрнутыми услугами
            if (!open && html.classList.contains('is-menu-open')) {
                html.classList.add('is-menu-closing'); clearTimeout(closing);
                closing = setTimeout(function () { html.classList.remove('is-menu-closing'); }, 900);
            }
            if (open) html.classList.remove('is-menu-closing');
            html.classList.toggle('is-menu-open', open);
            btn.setAttribute('aria-expanded', String(open));
            menu.setAttribute('aria-hidden', String(!open));
            d.body.style.overflow = open ? 'hidden' : '';
            btn.setAttribute('aria-label', words[open ? 1 : 0]);
        }
        btn.addEventListener('click', function (e) {
            set(!html.classList.contains('is-menu-open'));
            if (e.detail) btn.blur(); // нажали пальцем или мышью: рамка нужна только при выборе с клавиатуры
        });
        d.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
        $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { set(false); }); });
        window.addEventListener('resize', function () { if (window.innerWidth > 1024) set(false); });
    })();

    /* =====================================================
       КНОПКИ: заливка из точки входа курсора и покачивание галочки
       Круг раскрывает CSS-переход clip-path (см. .btn-fill в style.css), скрипт работает
       только в момент входа и выхода курсора: ставит центр и радиус круга.
       ===================================================== */
    (function buttons() {
        if (!finePointer) return;
        var all = '.btn-pill, .round-btn, .modal__close, .header__logo, .footer__brand';

        function addFill(btn) {
            var fill = d.createElement('span');
            fill.className = 'btn-fill';
            fill.setAttribute('aria-hidden', 'true');
            Array.prototype.slice.call(btn.childNodes).forEach(function (n) { fill.appendChild(n.cloneNode(true)); });
            btn.appendChild(fill);
            return fill;
        }
        // насколько круг открыт сейчас (0…1), в том числе посреди движения
        function opened(fill) {
            return parseFloat(getComputedStyle(fill).getPropertyValue('--fo')) || 0;
        }
        // переставляет центр круга без анимации: открытого целиком или полностью закрытого
        function place(btn, fill, e, open) {
            var b = btn.getBoundingClientRect(), bw = btn.clientWidth, bh = btn.clientHeight;
            var x = e ? Math.min(Math.max(e.clientX - b.left - btn.clientLeft, 0), bw) : bw / 2;
            var y = e ? Math.min(Math.max(e.clientY - b.top - btn.clientTop, 0), bh) : bh / 2;
            var r = Math.ceil(Math.sqrt(Math.pow(Math.max(x, bw - x), 2) + Math.pow(Math.max(y, bh - y), 2))) + 5; // запас на подложку за краем кнопки (--bleed)
            var s = (btn.matches('.footer__brand') ? btn : fill).style; // у названия в подвале круг общий для двух слоёв, см. style.css
            s.setProperty('--fx', x.toFixed(1) + 'px');
            s.setProperty('--fy', y.toFixed(1) + 'px');
            s.setProperty('--fr', r + 'px');
            s.transition = 'none';
            s.setProperty('--fo', open ? 1 : 0);
            s.visibility = 'visible'; // иначе без перехода слой сразу спрячется и сжатия не будет видно
            void getComputedStyle(fill).getPropertyValue('--fo'); // фиксируем старт перехода
            s.transition = '';
            s.removeProperty('--fo');
            s.removeProperty('visibility');
        }
        function bindFill(btn) {
            var fill = addFill(btn);
            var card = btn.closest('.post--all > a'); // наводят на карточку: круг идёт из центра кнопки
            (card || btn).addEventListener('pointerenter', function (e) {
                if (opened(fill) < .02) place(btn, fill, card ? null : e, false);
            });
            if (!card) btn.addEventListener('pointerleave', function (e) {
                if (opened(fill) > .98) place(btn, fill, e, true);
            });
        }
        function bindSway(el) {
            el.addEventListener('pointerenter', function () { el.classList.add('is-sway'); });
            // одно движение за наведение; если курсор ушёл раньше, оно доигрывается без рывка
            el.addEventListener('animationend', function (e) {
                if (e.animationName === 'btn-sway') el.classList.remove('is-sway');
            });
        }

        onReady(function () {
            $$(all).forEach(bindFill);
            if (reduceMotion) return;
            $$('.btn-pill, .round-btn, .post--all > a, .ac-course__link, .bl-card > a, .ct-link').forEach(function (el) {
                if (!el.matches('.post--all .round-btn')) bindSway(el);
            });
        });
    })();

    /* =====================================================
       СЛАЙДЕР НОВОСТЕЙ
       Один таймер на весь слайдер: анимация полосы прогресса (Web Animations, transform).
       Дошла до конца — следующая новость, и так по кругу. Пауза не сбрасывает таймер,
       он продолжает с того же места. Мышь таймер не останавливает.
       ===================================================== */
    (function newsSlider() {
        var root = $('#news');
        if (!root) return;
        var SHOW = 6500;   // сколько новость на экране, мс
        var CHANGE = 900;  // длительность смены, мс (как в .news__* в style.css)
        var slides = $$('.news__slide', root);
        var dots = $$('.news__dot', root);
        var bars = dots.map(function (dot) { return $('i', dot); });
        var imgs = slides.map(function (s) { return $('.news__img img', s); });
        var index = 0, timer = null, busy = false, queued = -1;
        // Пауза только когда слайдер не видно (вне экрана, вкладка скрыта) или по нему ходят клавишей Tab.
        // На мышь паузу не вешаем: забытый над плашкой курсор выглядел как зависание.
        var hold = { focus: false, offscreen: false, hidden: d.hidden };

        function sync() {
            if (!timer) return;
            var held = hold.focus || hold.offscreen || hold.hidden;
            if (held && timer.playState === 'running') timer.pause();
            else if (!held && timer.playState === 'paused') timer.play();
        }
        function runTimer(delay) {
            var bar = bars[index];
            if (!bar || !bar.animate) return;
            timer = bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
                { duration: SHOW, delay: delay, fill: 'forwards' });
            timer.onfinish = function () { go(index + 1); };
            sync();
        }
        // снимает таймер так, чтобы полоса ушла в новое состояние плавно, с текущего места
        function dropTimer() {
            if (!timer) return;
            var bar = bars[index];
            timer.onfinish = null;
            bar.style.transition = 'none';
            try { timer.commitStyles(); } catch (e) { /* полоса не отрисована */ }
            timer.cancel();
            timer = null;
            void bar.offsetWidth;
            bar.style.transition = bar.style.transform = '';
        }
        // картинка должна быть загружена и раскодирована до показа, иначе мелькнёт подложка
        function whenDecoded(img, fn) {
            var done = false;
            function run() { if (!done) { done = true; fn(); } }
            if (!img || !img.decode) { run(); return; }
            img.loading = 'eager';
            img.decode().then(run, run);
            setTimeout(run, 1500);
        }

        function go(next) {
            next = (next + slides.length) % slides.length;
            if (busy) { queued = next; return; } // смена доигрывается до конца, потом следующая
            if (next === index) return;
            busy = true;
            whenDecoded(imgs[next], function () { change(next); });
        }
        function change(next) {
            var prev = slides[index], started = !!timer;
            dropTimer();
            index = next;
            prev.classList.remove('is-active');
            prev.classList.add('is-leaving');
            slides[next].classList.add('is-active');
            dots.forEach(function (dot, i) {
                dot.classList.toggle('is-active', i === next);
                dot.classList.toggle('is-done', i < next);
                dot.setAttribute('aria-selected', String(i === next));
            });
            if (started) runTimer(CHANGE / 2);
            // старый слайд убираем, когда новый доехал на самом деле: на медленном устройстве
            // переход начинается позже, и по таймеру старый исчезал бы раньше времени
            var pic = $('.news__img', slides[next]), done = false;
            function finish() {
                if (done) return;
                done = true;
                pic.removeEventListener('transitionend', onEnd);
                prev.classList.remove('is-leaving');
                busy = false;
                var q = queued;
                queued = -1;
                if (q >= 0) go(q);
            }
            function onEnd(e) { if (e.target === pic && e.propertyName === 'clip-path') finish(); }
            pic.addEventListener('transitionend', onEnd);
            setTimeout(finish, CHANGE * 3); // запас, если браузер не прислал событие
        }

        dots.forEach(function (dot, i) { dot.addEventListener('click', function () { go(i); }); });

        // фокус остаётся и после клика мышью или возврата на вкладку, поэтому считаем только пришедший по Tab
        var tabbed = false;
        d.addEventListener('keydown', function (e) { tabbed = e.key === 'Tab'; }, true);
        d.addEventListener('pointerdown', function () { tabbed = false; hold.focus = false; sync(); }, true);
        root.addEventListener('focusin', function () { hold.focus = tabbed; sync(); });
        root.addEventListener('focusout', function () { hold.focus = false; sync(); });
        d.addEventListener('visibilitychange', function () { hold.hidden = d.hidden; sync(); });

        // свайп
        var sx = 0, sy0 = 0;
        root.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy0 = e.touches[0].clientY; }, { passive: true });
        root.addEventListener('touchend', function (e) {
            var dx = e.changedTouches[0].clientX - sx;
            var dy = e.changedTouches[0].clientY - sy0;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
        }, { passive: true });

        // вне экрана слайдер стоит
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                hold.offscreen = !entries[entries.length - 1].isIntersecting;
                sync();
            }).observe(root);
        }

        // старт после того, как карточка проявилась; остальные картинки загружаем заранее
        onReady(function () {
            setTimeout(function () {
                imgs.forEach(function (img) { if (img) img.loading = 'eager'; });
                if (!timer) runTimer(0);
            }, reduceMotion ? 0 : 2000);
        });
    })();
})();
