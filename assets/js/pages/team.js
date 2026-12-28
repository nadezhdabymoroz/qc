/* =========================================================
   Quantum Capital: страница «Команда и карьера» (/team/)
   — галерея команды — та же, что на главной (team() в sections.js);
   — параллакс: фото первого экрана и фото на весь экран.
   Все расчёты в одном rAF и только пока фото на экране.
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var touch = d.documentElement.classList.contains('is-touch'); // телефон, планшет: без параллакса
    if (reduce) return;

    function $(s, c) { return (c || d).querySelector(s); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    var heroMedia = $('#tm-hero-media'), heroPic = heroMedia && $('.tmhero__pic', heroMedia);
    var wide = $('#tm-wide'), widePic = wide && $('.tmwide__pic', wide);
    // фото на всю ширину открывается только загруженным, иначе кадр выезжал бы пустым и фото выскакивало целиком
    [heroMedia, wide].forEach(function (box) {
        var img = box && $('img', box);
        if (!img) return;
        img.loading = 'eager';
        var ok = function () { box.classList.add('is-loaded'); };
        var done = function () { if (img.decode) img.decode().then(ok, ok); else ok(); };
        if (img.complete && img.naturalWidth) done(); else { img.addEventListener('load', done); img.addEventListener('error', ok); }
    });
    if (touch) return;
    var vis = { hero: true, wide: false };
    // доля прохождения блока через экран: 0 — верх блока у низа экрана, 1 — низ блока у верха
    function travel(top, h, vh) { return clamp((vh - top) / (vh + h), 0, 1); }

    var raf = 0;
    function frame() {
        raf = 0;
        var vh = w.innerHeight;
        if (heroPic && vis.hero) {
            var hr = heroMedia.getBoundingClientRect(), sy = w.pageYOffset || 0;
            // фото уезжает медленнее страницы: сдвиг с нуля на старте до запаса 12%, когда фото уходит с экрана
            var hy = clamp(sy / (hr.top + sy + hr.height), 0, 1) * hr.height * .12;
            heroPic.style.transform = 'translate3d(0,' + hy.toFixed(1) + 'px,0)';
        }

        if (widePic && vis.wide) {
            var wr = wide.getBoundingClientRect();
            var wt = travel(wr.top, wr.height, vh);
            widePic.style.transform = 'translate3d(0,' + ((wt - .5) * 2 * wr.height * .085).toFixed(1) + 'px,0) scale(' + (1.08 - .08 * wt).toFixed(4) + ')';
        }
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }

    if ('IntersectionObserver' in w) {
        var watch = function (el, key) {
            if (!el) return;
            new IntersectionObserver(function (e) { vis[key] = e[0].isIntersecting; if (vis[key]) kick(); }, { rootMargin: '120px 0px' }).observe(el);
        };
        watch(heroMedia, 'hero'); watch(wide, 'wide');
    } else { vis.wide = true; }
    if (w.QC_LENIS) w.QC_LENIS.on('scroll', frame); // в том же кадре, что и плавная прокрутка: иначе фото отстаёт на кадр и дрожит
    else w.addEventListener('scroll', kick, { passive: true });
    w.addEventListener('resize', kick);
    kick();
})();
