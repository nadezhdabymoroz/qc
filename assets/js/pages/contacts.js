/* =========================================================
   Quantum Capital: страница «Контакты» (/contacts/)
   — фото офиса открывается шторкой, при прокрутке — параллакс,
     на десктопе фото мягко следует за курсором;
   — цикл rAF работает, только пока фото на экране и есть движение.
   Появление строк, линий и заголовков — общий механизм data-reveal (sections.js).
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var fine = w.matchMedia('(hover: hover) and (pointer: fine)').matches;
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function onReady(fn) {
        if (w.QC_READY || !d.getElementById('preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }

    var media = d.getElementById('ct-media');
    if (!media) return;
    var pic = media.querySelector('.ctcta__pic');

    /* ---------- Появление фото ---------- */
    if (reduce || !('IntersectionObserver' in w)) media.classList.add('is-in');
    else {
        var io = new IntersectionObserver(function (e) {
            if (!e[0].isIntersecting) return;
            media.classList.add('is-in');
            io.disconnect();
        }, { rootMargin: '0px 0px -10% 0px' });
        onReady(function () { io.observe(media); });
    }
    if (reduce) return;

    /* ---------- Параллакс: прокрутка + курсор ----------
       Курсор учитывается по всему окну: у фото нет границы, на которой цель меняется скачком.
       Фото движется с инерцией (пружина без отскока): плавно разгоняется и плавно останавливается,
       одинаково на экранах с любой частотой. */
    var SOFT = 3;                         // мягкость: меньше — медленнее и плавнее
    var visible = false, raf = 0, last = 0;
    var px = 0, py = 0, inside = false;   // где курсор и в окне ли он
    var cx = 0, cy = 0, vx = 0, vy = 0;   // смещение (-1…1) и его скорость
    // чем дальше курсор от фото, тем слабее прирост: предела с остановкой нет
    function soft(v) { return v / Math.sqrt(1 + v * v); }

    function frame(now) {
        raf = 0;
        if (!visible) { last = 0; return; }
        var dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
        last = now;
        var r = media.getBoundingClientRect(), vh = w.innerHeight;
        var t = clamp((vh - r.top) / (vh + r.height), 0, 1);
        var mx = inside ? soft((px - (r.left + r.width / 2)) / r.width) : 0;
        var my = inside ? soft((py - (r.top + r.height / 2)) / r.height) : 0;
        vx += ((mx - cx) * SOFT * SOFT - 2 * SOFT * vx) * dt; cx += vx * dt;
        vy += ((my - cy) * SOFT * SOFT - 2 * SOFT * vy) * dt; cy += vy * dt;
        var x = -cx * r.width * .022, y = (t - .5) * 2 * r.height * .05 - cy * r.height * .022;
        pic.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
        if (Math.abs(mx - cx) + Math.abs(my - cy) > .001 || Math.abs(vx) + Math.abs(vy) > .001) raf = requestAnimationFrame(frame);
        else last = 0;
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(frame); }

    if ('IntersectionObserver' in w) {
        new IntersectionObserver(function (e) { visible = e[0].isIntersecting; kick(); }, { rootMargin: '80px 0px' }).observe(media);
    } else visible = true;
    w.addEventListener('scroll', kick, { passive: true });
    w.addEventListener('resize', kick);

    if (fine) {
        w.addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; inside = true; kick(); }, { passive: true });
        d.documentElement.addEventListener('pointerleave', function () { inside = false; kick(); });
    }
    kick();
})();
