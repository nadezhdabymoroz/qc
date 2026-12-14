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
            if (text !== node.nodeValue) node.nodeValue = text;
            var block = host.closest(BLOCK);
            if (block) last.set(block, node);
        }
        last.forEach(function (n, block) {
            if (block.textContent.trim().split(/\s+/).length < 4) return;
            // строки заголовка заданы вручную (.line): только браузер решает, переносить ли их на узком экране
            if (block.querySelector('.line') && !block.hasAttribute('data-split')) return;
            var text = tail(n.nodeValue, /^H[12]$/.test(block.tagName) ? 18 : block.tagName === 'H3' ? 24 : 36);
            if (text !== n.nodeValue) n.nodeValue = text;
        });
        // вторая копия текста в «перекатах» берётся из атрибута: должна совпадать с первой
        $$('[data-text]').forEach(function (el) { el.setAttribute('data-text', glue(el.getAttribute('data-text'))); });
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
       ПАРАЛЛАКС: видео за курсором + лёгкий уход при скролле
       ===================================================== */
    (function parallax() {
        var media = $('#hero-media');
        var title = $('.hero__title');
        var hero = $('#hero');
        if (!media || reduceMotion) return;

        var mx = 0, my = 0, cx = 0, cy = 0, sy = 0, raf = 0, ready = false;

        function loop() {
            raf = 0;
            cx += (mx - cx) * .06;
            cy += (my - cy) * .06;
            var scroll = Math.min(sy / hero.offsetHeight, 1);
            // translate внутреннего контейнера; scale прелоадер-анимации живёт в CSS на том же элементе,
            // поэтому параллакс пишем через переменные и отдельный transform у дочерних слоёв
            media.style.setProperty('--px', (cx * 14).toFixed(2) + 'px');
            media.style.setProperty('--py', (cy * 10 + scroll * 90).toFixed(2) + 'px');
            if (title) title.style.transform = 'translate3d(0,' + (scroll * -60).toFixed(2) + 'px,0)';
            if (Math.abs(mx - cx) > .001 || Math.abs(my - cy) > .001) raf = requestAnimationFrame(loop);
        }
        // когда первый экран прокручен, параллакс не считаем: его всё равно не видно
        function kick() { if (!raf && ready && sy < window.innerHeight + 200) raf = requestAnimationFrame(loop); }

        if (finePointer) {
            window.addEventListener('pointermove', function (e) {
                mx = (e.clientX / window.innerWidth - .5) * -1;
                my = (e.clientY / window.innerHeight - .5) * -1;
                kick();
            }, { passive: true });
        }
        window.addEventListener('scroll', function () { sy = window.scrollY; kick(); }, { passive: true });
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
        function scrollPos() { return Math.max(0, Math.min(window.scrollY, maxY)); }
        function setHidden(v) {
            if (v === hidden) return;
            hidden = v;
            header.classList.toggle('is-hidden', v);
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
        function relayout() { measure(); edge = scrollPos(); onScroll(); }

        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', relayout);
        if ('ResizeObserver' in window) new ResizeObserver(relayout).observe(d.body);
        // переход в спрятанную шапку с клавиатуры
        header.addEventListener('focusin', function () { edge = scrollPos(); setHidden(false); });
        measure(); update();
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
       МОБИЛЬНОЕ МЕНЮ
       ===================================================== */
    (function mobileMenu() {
        var btn = $('.header__burger');
        var menu = $('#mobile-menu');
        if (!btn || !menu) return;
        function set(open) {
            html.classList.toggle('is-menu-open', open);
            btn.setAttribute('aria-expanded', String(open));
            menu.setAttribute('aria-hidden', String(!open));
            d.body.style.overflow = open ? 'hidden' : '';
            $('.header__burger-txt', btn).textContent = html.lang === 'en' ? (open ? 'close' : 'menu') : (open ? 'закрыть' : 'меню');
        }
        btn.addEventListener('click', function () { set(!html.classList.contains('is-menu-open')); });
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
        var all = '.btn-pill, .round-btn, .modal__close, .header__logo';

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
            var r = Math.ceil(Math.sqrt(Math.pow(Math.max(x, bw - x), 2) + Math.pow(Math.max(y, bh - y), 2))) + 3;
            var s = fill.style;
            s.setProperty('--fx', x.toFixed(1) + 'px');
            s.setProperty('--fy', y.toFixed(1) + 'px');
            s.setProperty('--fr', r + 'px');
            s.transition = 'none';
            s.setProperty('--fo', open ? 1 : 0);
            void getComputedStyle(fill).getPropertyValue('--fo'); // фиксируем старт перехода
            s.transition = '';
            s.removeProperty('--fo');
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
