/* =========================================================
   Академия и страницы курсов: параллакс картинок, фильтр курсов,
   слайдер экспертов, закреплённая сцена «Чему вы научитесь»,
   аккордеоны программы и FAQ, вращающийся глобус «Как строится курс».
   Без библиотек; циклы rAF работают, только пока блок на экране.
   ========================================================= */
(function () {
    'use strict';

    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = w.matchMedia('(hover: hover) and (pointer: fine)').matches;

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function onReady(fn) {
        if (w.QC_READY || !$('#preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }
    // один раз: элемент появился на экране
    function onceIn(el, fn, margin) {
        if (!('IntersectionObserver' in w)) { fn(); return; }
        var io = new IntersectionObserver(function (e) {
            if (e[0].isIntersecting) { io.disconnect(); fn(); }
        }, { rootMargin: margin || '0px 0px -10% 0px', threshold: .01 });
        onReady(function () { io.observe(el); });
    }
    // пересчёт, когда меняется реальный размер (стили страницы подгружаются асинхронно)
    function watchSize(el, fn) {
        if (!('ResizeObserver' in w)) { onResize(fn); return; }
        var last = '';
        new ResizeObserver(function (e) {
            var r = e[0].contentRect, key = Math.round(r.width) + 'x' + Math.round(r.height);
            if (key !== last) { last = key; fn(); }
        }).observe(el);
    }
    function whenVisible(el, onIn, onOut, margin) {
        if (!('IntersectionObserver' in w)) { onIn(); return; }
        new IntersectionObserver(function (e) { e[0].isIntersecting ? onIn() : onOut(); },
            { rootMargin: margin || '0px' }).observe(el);
    }

    // общий обработчик прокрутки и ресайза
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
       ПАРАЛЛАКС картинок (первый экран, фото автора)
       Картинка выше рамки на 12%: сдвиг ±6% высоты рамки.
       ===================================================== */
    $$('[data-ac-parallax]').forEach(function (img) {
        if (reduce || d.documentElement.classList.contains('is-touch')) return; // на телефоне и планшете фото стоит
        var box = img.closest('[data-ac-parallax-box]') || img.parentNode;
        var visible = false;
        var hero = img.classList.contains('ac-hero__img');
        function upd() {
            if (!visible) return;
            var r = box.getBoundingClientRect(), vh = w.innerHeight, y;
            if (hero) {
                // первый экран: картинка выше рамки на --par (0.3 высоты окна) и опускается на 0.3 от прокрутки,
                // пока низ рамки идёт от края окна до верха; на телефоне --par = 0 и картинка стоит
                var par = img.offsetHeight - box.offsetHeight;
                y = clamp((vh - r.bottom) * .3, 0, par);
            } else {
                var p = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
                y = p * r.height * .055;
            }
            img.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
        }
        whenVisible(box, function () { visible = true; upd(); }, function () { visible = false; }, '80px 0px');
        if (w.QC_LENIS) w.QC_LENIS.on('scroll', upd); else onScroll(upd); // в том же кадре, что и плавная прокрутка
        onResize(upd);
    });

    /* =====================================================
       КУРСЫ: фильтр «Все курсы / Начинающим»
       ===================================================== */
    (function filter() {
        var list = $('#courses-list');
        if (!list) return;
        var btns = $$('.ac-filter__btn'), cards = $$('.ac-course', list), busy = 0;
        btns.forEach(function (b) {
            b.addEventListener('click', function () {
                if (b.classList.contains('is-active')) return;
                btns.forEach(function (x) { var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-selected', String(on)); });
                var f = b.getAttribute('data-filter');
                clearTimeout(busy);
                list.classList.remove('is-back');
                list.classList.add('is-switching');
                busy = setTimeout(function () {
                    var n = 0;
                    cards.forEach(function (c) {
                        var tags = (c.getAttribute('data-tags') || '').split(' ');
                        var off = f !== 'all' && tags.indexOf(f) < 0;
                        c.classList.toggle('is-hidden', off);
                        if (!off) c.style.setProperty('--n', n++); // карточки возвращаются по очереди, как в блоге
                    });
                    // сначала карточки, вернувшиеся из скрытых, получают исходное (прозрачное) состояние,
                    // потом возврат идёт по правилу is-back — с лесенкой --n, а не с задержкой первого появления
                    void list.offsetWidth;
                    list.classList.add('is-back');
                    list.classList.remove('is-switching');
                    busy = setTimeout(function () { list.classList.remove('is-back'); }, 950);
                }, reduce ? 0 : 260);
            });
        });
    })();

    /* =====================================================
       ЭКСПЕРТЫ: активное фото большое, остальные уходят вправо.
       Лента бесконечная: фото повторяются по кругу, ушедшее за край
       незаметно переставляется на другой конец.
       ===================================================== */
    (function experts() {
        var root = $('#experts-slider');
        if (!root) return;
        var track = $('.ac-exp__track', root), view = $('.ac-exp__viewport', root),
            photos = $$('.ac-exp__photo', root), texts = $$('.ac-exp__text', root), box = $('.ac-exp__texts', root);
        var n = photos.length, idx = 0;
        // копий столько, чтобы ряд закрывал экран и оставался запас с обеих сторон
        // копии делаются в пустом документе: иначе браузер сразу качает их фото, хотя блок далеко внизу
        var inert = d.implementation.createHTMLDocument('');
        for (var c = n; c < Math.max(9, n * 2); c++) {
            photos.push(track.appendChild(inert.importNode(photos[c % n], true)));
            photos[c].classList.remove('is-active');
        }
        var total = photos.length, back = Math.floor((total - 1) / 3); // сколько фото держим слева от активного
        var place = photos.map(function () { return null; });          // место фото относительно активного: 0 — активное
        track.classList.add('is-loop');
        function go(i) {
            idx = i; // номер растёт без ограничений, эксперт — остаток от деления
            var cur = ((idx % n) + n) % n, focused = d.activeElement, jumped = [];
            photos.forEach(function (p, k) {
                var r = (((k - idx + back) % total) + total) % total - back;
                if (place[k] !== null && Math.abs(r - place[k]) > total / 2) { p.classList.add('is-jump'); jumped.push(p); }
                place[k] = r;
                p.style.setProperty('--r', r);
                p.style.setProperty('--after', r > 0 ? 1 : 0);
                p.classList.toggle('is-active', r === 0);
                p.classList.toggle('is-past', r < 0);
                // с клавиатуры и для скринридера — каждый эксперт один раз
                var extra = r < 0 || r >= n;
                $('button', p).tabIndex = extra ? -1 : 0;
                if (extra) p.setAttribute('aria-hidden', 'true'); else p.removeAttribute('aria-hidden');
            });
            if (jumped.length) {
                void track.offsetWidth;
                jumped.forEach(function (p) { p.classList.remove('is-jump'); });
            }
            if (track.contains(focused)) $('button', photos[place.indexOf(0)]).focus({ preventScroll: true });
            texts.forEach(function (t, k) { t.classList.toggle('is-active', k === cur); });
        }
        // высота блока текста — по самому длинному, чтобы кнопка под ним не прыгала
        function fit() {
            var mx = 0;
            texts.forEach(function (t) {
                var was = t.classList.contains('is-active');
                t.style.position = 'relative'; t.style.visibility = 'hidden';
                mx = Math.max(mx, t.offsetHeight);
                t.style.position = ''; t.style.visibility = '';
                if (was) t.classList.add('is-active');
            });
            box.style.minHeight = mx + 'px';
        }
        $$('[data-dir]', root).forEach(function (b) {
            b.addEventListener('click', function () { go(idx + (+b.getAttribute('data-dir'))); });
        });
        // перетаскивание и свайп
        var startX = 0, dx = 0, dragging = false, moved = false;
        view.addEventListener('pointerdown', function (e) {
            if (e.button !== 0) return;
            dragging = true; moved = false; startX = e.clientX; dx = 0;
        });
        w.addEventListener('pointermove', function (e) {
            if (!dragging) return;
            dx = e.clientX - startX;
            if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('is-dragging'); view.classList.add('is-dragging'); }
            if (moved) track.style.setProperty('--drag', (dx * .6).toFixed(1) + 'px');
        }, { passive: true });
        w.addEventListener('pointerup', function () {
            if (!dragging) return;
            dragging = false;
            track.classList.remove('is-dragging'); view.classList.remove('is-dragging');
            track.style.setProperty('--drag', '0px');
            if (moved && Math.abs(dx) > 50) go(idx + (dx < 0 ? 1 : -1));
        });
        photos.forEach(function (p, k) {
            $('button', p).addEventListener('click', function (e) { if (moved) { e.preventDefault(); return; } if (place[k] > 0) go(idx + place[k]); });
        });
        root.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight') go(idx + 1);
            if (e.key === 'ArrowLeft') go(idx - 1);
        });
        go(0); fit();
        watchSize(root, fit);
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(fit);
        // повторы грузим заранее, чтобы при листании не мелькала пустая рамка
        onceIn(view, function () { $$('img', track).forEach(function (im) { im.loading = 'eager'; }); }, '0px 0px 800px 0px');
    })();

    /* =====================================================
       ЧЕМУ ВЫ НАУЧИТЕСЬ: сцена закреплена, шаги меняются прокруткой.
       Большая цифра уменьшается и встаёт в столбик, следующая
       поднимается снизу; точка едет из стопки вверх по линии.
       ===================================================== */
    (function skills() {
        var sec = $('.ac-skills');
        if (!sec) return;
        var dots = $$('.ac-skills__dot', sec), nums = $$('.ac-skills__num', sec), items = $$('.ac-skills__item', sec);
        var body = $('.ac-skills__body', sec), n = items.length, step = -1;
        items.forEach(function (el, k) { el.style.setProperty('--k', k); }); // место текста под своей цифрой (телефон)

        // шаг между точками и размер цифры — по макету, но не выше доступной высоты
        function layout() {
            var W = w.innerWidth, maxSlot, maxBig;
            if (W > 1366) { maxSlot = W * .0292; maxBig = W * .0938; }       // 56px и 180px на 1920
            else if (W > 1024) { maxSlot = W * .041; maxBig = W * .0878; }   // 56px и 120px на 1366
            else if (W > 600) { maxSlot = 56; maxBig = 100; }
            else { maxSlot = 56; maxBig = 80; }
            var slot = Math.min(maxSlot, body.clientHeight / 11.84);
            var ratio = Math.min(maxBig, slot * 3.21) / slot;
            sec.style.setProperty('--slot', slot.toFixed(2) + 'px');
            var big = slot * ratio, small = parseFloat(w.getComputedStyle(sec).fontSize) || 20;
            sec.style.setProperty('--big', big.toFixed(1) + 'px');
            sec.style.setProperty('--sm', (small / big).toFixed(4)); // прошлые цифры — размером основного текста
        }
        function set(s) {
            if (s === step) return;
            step = s;
            sec.style.setProperty('--step', s);
            dots.forEach(function (el, k) { el.classList.toggle('is-on', k <= s); });
            [nums, items].forEach(function (arr) {
                arr.forEach(function (el, k) {
                    el.classList.toggle('is-current', k === s);
                    el.classList.toggle('is-past', k < s);
                });
            });
        }
        function measure() {
            var r = sec.getBoundingClientRect();
            var total = Math.max(1, sec.offsetHeight - w.innerHeight);
            var p = clamp(-r.top / total, 0, 1);
            set(Math.min(n - 1, Math.floor(p * n)));
        }
        layout(); measure();
        onScroll(measure);
        watchSize(body, function () { layout(); measure(); });
        onceIn(sec, function () { sec.classList.add('is-in'); }, '0px 0px -25% 0px');
    })();

    /* =====================================================
       АККОРДЕОНЫ (программа, FAQ)
       ===================================================== */
    $$('.ac-acc__head').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var item = btn.closest('.ac-acc__item'), open = !item.classList.contains('is-open');
            item.classList.toggle('is-open', open);
            btn.setAttribute('aria-expanded', String(open));
        });
    });

    /* =====================================================
       ГЛОБУС: меридианы — эллипсы, ширина = R·|cos(φ + t)|.
       При появлении раскрывается из вертикальной линии.
       ===================================================== */
    (function globe() {
        var el = $('.ac-globe');
        if (!el) return;
        var ells = $$('ellipse', el), N = ells.length, R = 261;
        var raf = 0, running = false, t0 = 0, openAt = 0, shown = false;
        function ease(t) { return 1 - Math.pow(1 - t, 4); }
        function draw(now) {
            var t = (now - t0) / 1000;
            var open = shown ? ease(clamp((now - openAt) / 1900, 0, 1)) : 0;
            var a = .15 + t * .12;
            for (var i = 0; i < N; i++) {
                var rx = R * Math.abs(Math.cos(a + i * Math.PI / N));
                ells[i].setAttribute('rx', (rx * open).toFixed(2));
            }
        }
        function frame(now) {
            raf = 0;
            if (el.classList.contains('is-3d')) { running = false; return; } // рисует 3D-модель (ac-globe-3d.js)
            draw(now);
            if (running) raf = requestAnimationFrame(frame);
        }
        function start() { if (running || reduce) return; running = true; if (!raf) raf = requestAnimationFrame(frame); }
        function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
        t0 = performance.now();
        if (reduce) { shown = true; openAt = -1e6; draw(t0); }
        onceIn(el, function () { el.classList.add('is-in'); shown = true; openAt = performance.now(); if (reduce) draw(openAt + 1e6); });
        whenVisible(el, start, stop, '100px 0px');
    })();

    runScroll();
})();
