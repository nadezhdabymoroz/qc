/* =========================================================
   Quantum Capital: страницы услуг (стратегии, фонды, прочие услуги)
   - первый экран: облако точек собирается в логотип QC (canvas, как в видео дизайнера);
   - лента фото «Инновации»: перетаскивание с инерцией и курсором «листать»;
   - FAQ: аккордеон, открыт один вопрос, остальные приглушены.
   Все циклы на requestAnimationFrame и стоят, пока блок вне экрана.
   ========================================================= */
(function () {
    'use strict';
    var d = document, w = window;
    var reduce = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = w.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var DPR = Math.min(w.devicePixelRatio || 1, 2);

    function $(s, c) { return (c || d).querySelector(s); }
    function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function onReady(fn) {
        if (w.QC_READY || !d.getElementById('preloader')) fn();
        else d.addEventListener('qc:ready', fn, { once: true });
    }
    function whenVisible(el, onIn, onOut, margin) {
        if (!('IntersectionObserver' in w)) { onIn(); return; }
        new IntersectionObserver(function (e) { e[e.length - 1].isIntersecting ? onIn() : onOut(); },
            { rootMargin: margin || '0px' }).observe(el);
    }

    /* =====================================================
       ДЛИННЫЕ ЗАГОЛОВКИ: разбивка на строки по факту вёрстки
       (data-split), чтобы каждая строка выезжала из-под своей маски
       ===================================================== */
    (function splitLines() {
        var els = $$('[data-split]');
        if (!els.length) return;
        function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
        function split(el) {
            var text = el.getAttribute('data-text');
            if (!text) { text = el.textContent.replace(/[ \t\r\n]+/g, ' ').trim(); el.setAttribute('data-text', text); }
            el.innerHTML = '<span class="line"><span>' + text.split(' ').map(function (wd) { return '<span class="sv-w">' + esc(wd) + '</span>'; }).join(' ') + '</span></span>';
            var lines = [], cur = [], top = null;
            $$('.sv-w', el).forEach(function (s) {
                var t = s.offsetTop;
                if (top !== null && Math.abs(t - top) > 3) { lines.push(cur); cur = []; }
                if (!cur.length) top = t;
                cur.push(s.textContent);
            });
            if (cur.length) lines.push(cur);
            el.innerHTML = lines.map(function (l) { return '<span class="line"><span>' + esc(l.join(' ')) + '</span></span>'; }).join('');
        }
        function all() { els.forEach(split); }
        all();
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(all);
        // после загрузки стилей страницы ширина колонки меняется
        $$('link[data-preload]').forEach(function (l) { if (!l.hasAttribute('data-loaded')) l.addEventListener('load', function () { setTimeout(all, 0); }); });
        var lastW = w.innerWidth, rt = 0;
        w.addEventListener('resize', function () {
            if (w.innerWidth === lastW) return; lastW = w.innerWidth;
            clearTimeout(rt); rt = setTimeout(all, 150);
        });
    })();

    /* =====================================================
       ПЕРВЫЙ ЭКРАН: облако точек → логотип QC
       После прелоадера точки за ~2.6 с слетаются в логотип над заголовком,
       часть остаётся редким облаком вокруг. Курсор мягко расталкивает точки.
       ===================================================== */
    var QC_LOGO_PATHS = [
        "M8.17959 0.0852705C7.13055 0.137373 6.11745 0.40736 5.21225 0.817865C4.57281 1.10838 3.96933 1.45415 3.3893 1.89307C2.78114 2.3541 2.20893 2.9667 1.76023 3.57141C0.862834 4.78081 0.304698 6.12127 0.0826933 7.61173C-0.0173649 8.28906 0.00139532 9.01218 0.00139532 9.72898C0.00139532 10.7016 0.00139532 11.6726 0.00139532 12.6451C0.00139532 15.3324 0.00139532 18.0212 0.00139532 20.7084C0.00139532 22.0773 0.00139532 23.4446 0.00139532 24.8135C0.00139532 25.8871 -0.0189287 26.9686 0.131159 27.9743C0.190568 28.3706 0.309388 28.7764 0.437588 29.1475C0.720566 29.9653 1.06295 30.7342 1.56636 31.4605C2.97031 33.4862 5.12469 34.7666 7.39007 35.1093C8.14363 35.2229 8.94567 35.2071 9.74458 35.2071C10.7718 35.2071 11.7989 35.2071 12.826 35.2071C17.1332 35.2071 21.4405 35.2071 25.746 35.2071C26.9608 35.2071 28.1772 35.2071 29.392 35.2071C30.3503 35.2071 31.3509 35.2639 32.2639 35.125C33.0034 35.0129 33.7038 34.8109 34.3776 34.5393C35.5377 35.3603 36.6618 36.2681 37.7968 37.1286C37.9923 37.277 38.1861 37.4239 38.3769 37.5691C38.6254 37.757 38.863 37.9827 39.2164 37.9117C39.4462 37.8659 39.6026 37.6623 39.6839 37.4554C39.7339 37.3275 39.7401 37.2139 39.748 37.0639C39.7667 36.7291 39.7637 36.3676 39.7637 36.0218C39.7637 34.023 39.7637 32.0257 39.7637 30.0269C39.7637 24.5814 39.748 19.1264 39.748 13.6714C39.748 12.4494 39.748 11.2273 39.748 10.0069C39.748 9.18585 39.7823 8.33958 39.6667 7.56278C39.4978 6.42916 39.1039 5.39973 38.5691 4.41926C37.7187 2.85776 36.1506 1.54887 34.6168 0.85102C34.2651 0.691554 33.8977 0.522617 33.5193 0.427886C32.9659 0.288945 32.3858 0.132637 31.7934 0.102638C30.8928 0.056851 29.9626 0.0868497 29.0511 0.0868497C27.3251 0.0868497 25.5991 0.0868497 23.8731 0.0868497C20.3789 0.0868497 16.8831 0.0868497 13.3888 0.0868497C12.2273 0.0868497 11.0657 0.0868497 9.90406 0.0868497C9.33183 0.0868497 8.75024 0.0584301 8.17803 0.0868497L8.17959 0.0852705ZM12.5008 7.20595C12.9386 7.18385 13.3842 7.20595 13.8235 7.20595C14.7162 7.20595 15.6089 7.20595 16.5017 7.20595C19.1798 7.20595 21.8563 7.20595 24.5344 7.20595C25.1426 7.20595 25.7492 7.20595 26.3574 7.20595C26.8639 7.20595 27.3658 7.19964 27.8411 7.27069C28.1584 7.31805 28.4648 7.42699 28.7604 7.5312C29.5123 7.79644 30.2222 8.25748 30.8084 8.91587C31.0054 9.1369 31.1852 9.37532 31.34 9.61688C31.7636 10.2768 31.9965 11.0268 32.1138 11.8162C32.1639 12.1525 32.1466 12.5093 32.1466 12.8583C32.1466 13.3904 32.1466 13.9225 32.1466 14.4546C32.1466 17.0502 32.1466 19.6458 32.1466 22.2415C30.1408 22.2415 28.135 22.2415 26.1307 22.2415C25.7539 22.2415 25.3786 22.2415 25.0019 22.2415C24.8127 22.2415 24.5891 22.2146 24.4219 22.2747C24.2905 22.322 24.156 22.4625 24.0826 22.5841C23.7965 23.0657 24.4094 23.4825 24.7283 23.7572C25.4131 24.3445 26.1353 24.8924 26.8248 25.4844C27.1579 25.7702 27.5346 26.0229 27.8567 26.3323C28.3101 26.765 28.3914 27.5575 27.8411 27.9286C27.7535 27.9869 27.6675 28.0327 27.5674 28.0596C27.4455 28.0912 27.3095 28.0691 27.1798 28.0754C26.778 28.0975 26.3496 28.0912 25.9384 28.0912C24.8361 28.0912 23.734 28.0912 22.6318 28.0912C20.2116 28.0912 17.793 28.0912 15.3728 28.0912C14.7162 28.0912 14.0611 28.0912 13.4045 28.0912C12.9464 28.0912 12.4837 28.1085 12.0491 28.0422C10.8233 27.8559 9.68675 27.2591 8.82216 26.2345C8.57201 25.9361 8.34375 25.595 8.17647 25.2571C7.92789 24.755 7.74497 24.1977 7.66054 23.6278C7.57143 23.0294 7.61207 22.3663 7.61207 21.7378C7.61207 20.9011 7.61207 20.0658 7.61207 19.229C7.61207 17.6865 7.61207 16.1455 7.61207 14.603C7.61207 14.0377 7.61207 13.4741 7.61207 12.9088C7.61207 12.4888 7.60113 12.0688 7.66054 11.671C7.84972 10.3968 8.48915 9.20006 9.56321 8.33169C9.8978 8.0617 10.2683 7.85171 10.6435 7.67961C11.2158 7.41911 11.8349 7.24069 12.4993 7.20753L12.5008 7.20595Z",
        "M40.7608 0.0757842C42.12 1.32003 43.0667 2.60184 43.6118 4.18257C43.7045 4.45176 43.8141 4.72722 43.8821 5.0058C43.9917 5.45029 44.1169 5.90729 44.1849 6.36273C44.225 6.63975 44.2589 6.91521 44.3129 7.18597C44.8258 7.13432 57.4959 7.1531 58.2403 7.1531C58.733 7.1531 59.2395 7.13119 59.706 7.20162C60.4272 7.31117 61.1268 7.5788 61.7292 7.97634C62.3422 8.38013 62.8828 8.9639 63.2751 9.57432C63.4372 9.82626 63.6024 10.0924 63.6735 10.3819C63.7569 10.7231 63.831 11.1033 63.848 11.4633C63.8573 11.6496 63.8372 11.8295 63.8634 12.0127C63.9145 12.3617 64.1229 12.7107 64.4365 12.9173C64.8797 13.2085 65.5175 13.127 66.0781 13.127C67.2519 13.127 68.4257 13.127 69.5993 13.127C70.2588 13.127 70.8673 13.1787 71.3044 12.6262C71.5886 12.2662 71.5746 11.8296 71.5746 11.3506C71.5746 10.77 71.5746 10.1878 71.5746 9.60719C71.5746 8.84965 71.5685 8.10624 71.4634 7.39412C71.3939 6.92616 71.2642 6.4582 71.1129 6.02154C70.6264 4.6114 69.8294 3.27482 68.5955 2.21056C68.2496 1.91163 67.882 1.64713 67.5113 1.40297C66.4689 0.715905 65.2704 0.349674 64.021 0.160299C63.6009 0.0961303 63.17 0.133693 62.7299 0.111782C62.228 0.0867403 61.6983 0.0961313 61.184 0.0961313C60.2218 0.0961313 59.2797 0.0804792 58.3161 0.0804792L40.7578 0.0742188L40.7608 0.0757842ZM65.0573 21.7819C64.5569 21.8321 64.1168 22.156 63.9253 22.6381C63.831 22.8776 63.8588 23.1733 63.845 23.4457C63.8233 23.8854 63.7261 24.3471 63.6056 24.7541C63.2905 25.8168 62.2527 26.8122 61.2797 27.3051C61.1021 27.3959 60.926 27.4977 60.7376 27.5634C60.3546 27.6996 59.9546 27.7919 59.5422 27.8545C59.4094 27.8748 59.2812 27.8623 59.1439 27.8702C58.7206 27.8936 58.2712 27.8858 57.8373 27.8858C56.8489 27.8858 55.862 27.8858 54.8736 27.8858C52.6218 27.8858 50.3701 27.8858 48.1169 27.8858C47.3832 27.8858 46.6512 27.8858 45.9176 27.8858C45.428 27.8858 44.9214 27.9014 44.452 27.8529C44.452 30.2005 44.4195 32.5654 44.4195 34.9099C48.7639 34.9099 53.1083 34.9099 57.4542 34.9099C58.2295 34.9099 59.0048 34.9099 59.7801 34.9099C60.1662 34.9099 60.5584 34.8912 60.943 34.9099C61.6627 34.9459 62.438 34.9459 63.1577 34.9099C63.5052 34.8927 63.831 34.8958 64.1615 34.8457C65.7275 34.6079 67.1191 34.0021 68.3685 32.9879C68.8812 32.5732 69.3925 32.0661 69.7862 31.534C70.0704 31.1505 70.3283 30.7499 70.5507 30.3398C71.2797 28.997 71.57 27.5023 71.57 25.8511C71.57 25.1359 71.57 24.4191 71.57 23.7039C71.57 23.0935 71.5994 22.5708 71.1716 22.1372C70.7299 21.6896 70.0426 21.7819 69.4187 21.7819C68.441 21.7819 67.4634 21.7819 66.4874 21.7819C66.0179 21.7819 65.5207 21.735 65.0527 21.7819H65.0573Z"
    ];

    (function heroParticles() {
        var hero = $('#sv-hero'), cv = $('#sv-particles');
        if (!hero || !cv || !cv.getContext) return;
        var ctx = cv.getContext('2d');
        var W = 0, H = 0, parts = [], dust = [], logoCache = null;
        var running = false, raf = 0, t0 = performance.now(), born = 0, built = false;
        var mouse = { x: -1e4, y: -1e4 }, mouseActive = false;
        var DUR = 2600; // сборка логотипа, мс

        // плоская точка; цвета те же, что у частиц на главной (DOT_COLORS в sections.js)
        function sprite(color) {
            var c = d.createElement('canvas'), sz = Math.ceil(8 * DPR); c.width = c.height = sz;
            var x = c.getContext('2d'), r = sz / 2;
            x.fillStyle = color; x.beginPath(); x.arc(r, r, r, 0, 6.2832); x.fill();
            return c;
        }
        var dots = [sprite('#077a74'), sprite('#0f958e')];

        function rand(a, b) { return a + Math.random() * (b - a); }
        function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
        function pickSize(k) { var r = Math.random(); return k * (1 + r * r * r * 2.6); }

        // где стоит логотип: по центру, над крошками/заголовком, ниже шапки
        function logoBox() {
            var hr = hero.getBoundingClientRect();
            var title = $('.sv-hero__title', hero), crumbs = $('.sv-hero__crumbs', hero);
            var top = Math.min(title.getBoundingClientRect().top, crumbs ? crumbs.getBoundingClientRect().top : 1e9) - hr.top;
            var head = $('#header'), hh = head ? head.offsetHeight : 0;
            var mobile = W < 768;
            var lw = mobile ? W * .72 : W * .354;
            var avail = top - hh - (mobile ? 16 : 0);
            var lh = lw * 38 / 71.6;
            if (lh > avail * .8) { lh = Math.max(40, avail * .8); lw = lh * 71.6 / 38; }
            // чуть ниже середины между шапкой и заголовком (в видео: 220…580 из 1080)
            var oy = hh + Math.max(0, (avail - lh) * .6);
            var ox = W * (mobile ? .5 : .49) - lw / 2;
            return { x: ox, y: oy, w: lw, h: lh };
        }

        function build() {
            var r = cv.getBoundingClientRect();
            W = r.width; H = r.height;
            if (!W || !H) return;
            cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
            logoCache = null;
            var mobile = W < 768;
            var k = Math.max(.75, Math.min(W, 2560) / 1920);
            var L = logoBox(), sc = L.w / 71.6;

            var off = d.createElement('canvas'); off.width = Math.ceil(W); off.height = Math.ceil(H);
            var o = off.getContext('2d');
            o.setTransform(sc, 0, 0, sc, L.x, L.y);
            QC_LOGO_PATHS.forEach(function (p) { o.fill(new Path2D(p), 'evenodd'); });
            var data = o.getImageData(0, 0, off.width, off.height).data;
            function inside(x, y) {
                var ix = x | 0, iy = y | 0;
                return ix >= 0 && iy >= 0 && ix < off.width && iy < off.height && data[(iy * off.width + ix) * 4 + 3] > 128;
            }
            // плотность точек в логотипе — от площади, чтобы на любом экране он читался одинаково
            var want = Math.round(clamp(L.w * L.h / (mobile ? 22 : 34), 1400, mobile ? 2000 : 4600)), tries = 0, targets = [];
            while (targets.length < want && tries < want * 40) {
                tries++;
                var x = L.x + Math.random() * L.w, y = L.y + Math.random() * L.h;
                if (inside(x, y)) targets.push([x, y]);
            }
            var cx = L.x + L.w / 2, cy = L.y + L.h / 2;
            function mk(isDust) {
                var z = Math.random();
                var sx, sy;
                // стартовое облако: гуще вокруг будущего логотипа, реже по всему экрану (как в видео)
                if (Math.random() < .62) { sx = cx + gauss() * L.w * .62; sy = cy + gauss() * L.h * 1.15; }
                else { sx = rand(-.03, 1.03) * W; sy = rand(-.03, 1.03) * H; }
                return {
                    sx: sx, sy: sy, z: z,
                    zf: .7 + z * z * 1.5,
                    s: pickSize((isDust ? 2.2 : 1.9) * k),
                    a0: .35 + z * .6,
                    a1: isDust ? rand(.55, .95) : rand(.82, 1),
                    c: Math.random() < .35 ? 1 : 0,
                    ph: rand(0, 6.28), sp: rand(.4, 1), delay: Math.random() * .3,
                    ox: 0, oy: 0
                };
            }
            parts = targets.map(function (tg) { var p = mk(false); p.tx = tg[0]; p.ty = tg[1]; return p; });
            dust = [];
            for (var i = 0, nd = mobile ? 110 : 260; i < nd; i++) {
                var dp = mk(true), roll = Math.random();
                if (roll < .45) { dp.hx = cx + gauss() * L.w * .9; dp.hy = cy + gauss() * L.h * 1.6; }
                else { dp.hx = rand(0, W); dp.hy = rand(0, H); }
                dp.tx = null;
                dust.push(dp);
            }
            built = true;
        }

        var tmp = { x: 0, y: 0, s: 0, a: 1 };
        function pos(p, t, g) {
            var amp = 8 + p.z * 20;
            var dx = Math.sin(t * .45 * p.sp + p.ph) * amp, dy = Math.cos(t * .38 * p.sp + p.ph * 1.3) * amp * .8;
            var e = easeInOut(clamp((g - p.delay) / .7, 0, 1));
            var x = p.sx + dx, y = p.sy + dy;
            if (p.tx === null) { x += (p.hx + dx * .7 - x) * e; y += (p.hy + dy * .7 - y) * e; }
            else { x += (p.tx - x) * e; y += (p.ty - y) * e; }
            tmp.x = x; tmp.y = y;
            tmp.s = p.s * (p.zf + (1 - p.zf) * e);
            tmp.a = p.a0 + (p.a1 - p.a0) * e;
        }
        function drawSet(set, t, g, live) {
            var R = 120, R2 = R * R;
            for (var i = 0; i < set.length; i++) {
                var p = set[i]; pos(p, t, g);
                var x = tmp.x, y = tmp.y;
                if (live && (mouseActive || p.ox || p.oy)) {
                    var fx = 0, fy = 0;
                    if (mouseActive) {
                        var mx = x - mouse.x, my = y - mouse.y, d2 = mx * mx + my * my;
                        if (d2 < R2) { var dd = Math.sqrt(d2) || 1, f = (1 - dd / R) * 26; fx = mx / dd * f; fy = my / dd * f; }
                    }
                    p.ox += (fx - p.ox) * .12; p.oy += (fy - p.oy) * .12;
                    if (Math.abs(p.ox) < .02 && Math.abs(p.oy) < .02) p.ox = p.oy = 0;
                    x += p.ox; y += p.oy;
                }
                ctx.globalAlpha = tmp.a;
                ctx.drawImage(dots[p.c], x - tmp.s / 2, y - tmp.s / 2, tmp.s, tmp.s);
            }
        }
        function anyOffset() { for (var i = 0; i < parts.length; i++) if (parts[i].ox || parts[i].oy) return true; return false; }

        function progress(now) {
            if (reduce) return 1;
            if (!born) return 0;
            return clamp((now - born) / DUR, 0, 1);
        }
        function frame(now) {
            raf = 0;
            if (!running) return;
            if (!built) { raf = requestAnimationFrame(frame); return; }
            var t = (now - t0) / 1000, g = progress(now);
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
            ctx.clearRect(0, 0, W, H);
            drawSet(dust, t, g, true);
            if (g >= 1 && !mouseActive && !anyOffset()) {
                // логотип собран: рисуем его один раз в кэш, дальше копия + плавающее облако
                if (!logoCache) {
                    logoCache = d.createElement('canvas');
                    logoCache.width = cv.width; logoCache.height = cv.height;
                    var main = ctx; ctx = logoCache.getContext('2d');
                    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
                    drawSet(parts, t, 1, false);
                    ctx = main;
                }
                ctx.globalAlpha = 1;
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.drawImage(logoCache, 0, 0);
            } else {
                if (g < 1) logoCache = null;
                drawSet(parts, t, g, true);
            }
            ctx.globalAlpha = 1;
            if (reduce && g >= 1) { running = false; return; } // без движения: один кадр
            raf = requestAnimationFrame(frame);
        }
        function start() {
            if (running) return;
            if (!built) build();
            running = true; raf = requestAnimationFrame(frame);
        }
        function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

        if (finePointer) {
            hero.addEventListener('pointermove', function (e) {
                var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
                mouseActive = true;
            }, { passive: true });
            hero.addEventListener('pointerleave', function () { mouseActive = false; mouse.x = mouse.y = -1e4; });
        }
        // пересборка при изменении размера (в т.ч. когда догрузился CSS страницы)
        if ('ResizeObserver' in w) {
            var last = '';
            new ResizeObserver(function (e) {
                var r = e[0].contentRect, key = Math.round(r.width) + 'x' + Math.round(r.height);
                if (key !== last && r.width > 0) { last = key; if (built) build(); }
            }).observe(cv);
        }
        // лёгкий параллакс: при прокрутке облако отстаёт от текста
        if (!reduce) {
            var ticking = false;
            w.addEventListener('scroll', function () {
                if (ticking) return; ticking = true;
                requestAnimationFrame(function () {
                    ticking = false;
                    var y = w.scrollY || w.pageYOffset;
                    if (y < H * 1.2) cv.style.transform = 'translate3d(0,' + (y * .28).toFixed(1) + 'px,0)';
                });
            }, { passive: true });
        }
        build();
        whenVisible(hero, start, stop);
        onReady(function () { born = performance.now() + 150; logoCache = null; });
        // шрифты меняют высоту заголовка → логотип пересчитывается под его новое место
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { if (built) build(); });
    })();

    /* =====================================================
       ЛЕНТА ФОТО «ИННОВАЦИИ»: тянется мышью/пальцем, с инерцией;
       картинки внутри рамок слегка смещаются (параллакс), курсор «листать».
       Лента бесконечная: ряд фото повторён, счёт прокрутки идёт без границ, а на экран
       попадает остаток от деления на длину ряда.
       ===================================================== */
    (function slider() {
        var view = $('#sv-slider');
        if (!view) return;
        var track = $('.sv-ml__track', view), slides = $$('.sv-ml__slide', view), imgs = slides.map(function (s) { return $('img', s); });
        var own = slides.length, loopW = 0; // сколько фото своих и длина одного ряда вместе с зазором
        var x = 0, target = 0, vel = 0, raf = 0;
        var dragging = false, moved = false, sx = 0, sy = 0, startX = 0, lastX = 0, lastT = 0, locked = '';

        function addRow() {
            slides.slice(0, own).forEach(function (s) {
                var c = s.cloneNode(true);
                c.setAttribute('aria-hidden', 'true');
                $('img', c).alt = '';
                if (slides[0].classList.contains('is-in')) c.classList.add('is-in', 'is-done');
                slides.push(track.appendChild(c)); imgs.push($('img', c));
            });
        }
        // один ряд — запас слева, остальные закрывают экран при любом сдвиге
        function bounds() {
            if (slides.length === own) addRow();
            var was = loopW;
            loopW = slides[own].offsetLeft - slides[0].offsetLeft;
            if (loopW < 1) return;
            while (slides.length / own < 2 + Math.ceil(view.clientWidth / loopW)) addRow();
            if (was && was !== loopW) { x *= loopW / was; target *= loopW / was; } // размер окна: остаёмся на том же фото
        }
        function paint() {
            if (loopW < 1) return;
            var tx = -loopW - ((-x % loopW) + loopW) % loopW;
            track.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,0,0)';
            if (reduce) return;
            var vw = view.clientWidth, c = vw / 2;
            slides.forEach(function (s, i) {
                var r = s.offsetLeft + tx + s.offsetWidth / 2 - c;
                imgs[i].style.transform = 'translate3d(' + clamp(-r / vw * 4, -2.6, 2.6).toFixed(2) + '%,0,0)';
            });
        }
        function loop() {
            raf = 0;
            if (!dragging) {
                // инерция после броска
                if (Math.abs(vel) > .05) { target += vel; vel *= .92; }
                else vel = 0;
            }
            x += (target - x) * (dragging ? .5 : .16);
            if (Math.abs(target - x) < .05 && !vel && !dragging) x = target;
            paint();
            if (x !== target || vel || dragging) raf = requestAnimationFrame(loop);
        }
        function kick() { if (!raf) raf = requestAnimationFrame(loop); }

        view.addEventListener('pointerdown', function (e) {
            if (e.button !== 0) return;
            dragging = true; moved = false; locked = '';
            sx = e.clientX; sy = e.clientY; startX = target; lastX = e.clientX; lastT = performance.now(); vel = 0;
            view.classList.add('is-dragging');
            kick();
        });
        w.addEventListener('pointermove', function (e) {
            if (!dragging) return;
            var dx = e.clientX - sx, dy = e.clientY - sy;
            if (!locked && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            if (locked !== 'x') return;
            moved = true;
            target = startX + dx;
            var now = performance.now(), dtt = Math.max(1, now - lastT);
            vel = (e.clientX - lastX) / dtt * 16; lastX = e.clientX; lastT = now;
            kick();
        }, { passive: true });
        function up() {
            if (!dragging) return;
            dragging = false; view.classList.remove('is-dragging');
            if (performance.now() - lastT > 90) vel = 0;
            kick();
        }
        w.addEventListener('pointerup', up);
        w.addEventListener('pointercancel', up);
        view.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
        // горизонтальная прокрутка тачпадом
        view.addEventListener('wheel', function (e) {
            if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            e.preventDefault();
            target -= e.deltaX; kick();
        }, { passive: false });
        // клавиатура: стрелки листают по кадру
        view.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            target += slides[0].offsetWidth * (e.key === 'ArrowRight' ? -1 : 1); kick();
        });
        w.addEventListener('resize', function () { bounds(); paint(); });
        if ('ResizeObserver' in w) new ResizeObserver(function () { bounds(); paint(); }).observe(track); // догрузились стили
        bounds(); paint();
        // кадры за правым краем ленты появляются вместе с видимыми (иначе всплывали бы при перетаскивании)
        if ('IntersectionObserver' in w) {
            var sio = new IntersectionObserver(function (es) {
                if (!es[es.length - 1].isIntersecting) return;
                slides.forEach(function (s) { s.classList.add('is-in'); });
                setTimeout(function () { slides.forEach(function (s) { s.classList.add('is-done'); }); }, 2000);
                sio.disconnect();
            }, { rootMargin: '0px 0px -6% 0px' });
            onReady(function () { sio.observe(view); });
            // повторы грузим заранее: при быстром броске не мелькают пустые рамки
            var lio = new IntersectionObserver(function (es) {
                if (!es[es.length - 1].isIntersecting) return;
                imgs.forEach(function (im) { im.loading = 'eager'; });
                lio.disconnect();
            }, { rootMargin: '0px 0px 800px 0px' });
            lio.observe(view);
        }
        imgs.forEach(function (im) { if (!im.complete) im.addEventListener('load', function () { bounds(); paint(); }, { once: true }); });

        // курсор «листать» (как в макете: белый круг, при перетаскивании крупнее)
        if (finePointer && !reduce) {
            var c = d.createElement('div');
            c.className = 'drag-cursor'; c.setAttribute('aria-hidden', 'true');
            c.innerHTML = '<span>' + (d.documentElement.lang === 'en' ? 'drag' : 'листать') + '</span>';
            d.body.appendChild(c);
            var cx = -200, cy = -200, tx = -200, ty = -200, s = 0, ts = 0, craf = 0;
            var cloop = function () {
                craf = 0;
                cx += (tx - cx) * .2; cy += (ty - cy) * .2; s += (ts - s) * .16;
                c.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')';
                if (Math.abs(tx - cx) > .1 || Math.abs(ty - cy) > .1 || Math.abs(ts - s) > .001) craf = requestAnimationFrame(cloop);
            };
            var ck = function () { if (!craf) craf = requestAnimationFrame(cloop); };
            view.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse') return; cx = tx = e.clientX; cy = ty = e.clientY; ts = 1; view.classList.add('has-cursor'); ck(); });
            view.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; ck(); });
            view.addEventListener('pointerdown', function () { ts = 1.6; ck(); });
            w.addEventListener('pointerup', function () { if (ts > 1) { ts = view.matches(':hover') ? 1 : 0; ck(); } });
            view.addEventListener('pointerleave', function () { ts = 0; view.classList.remove('has-cursor'); ck(); });
        } else {
            view.classList.add('is-grab');
        }
    })();

    /* =====================================================
       FAQ: открыт один вопрос, остальные приглушены
       ===================================================== */
    (function faq() {
        var root = $('.sv-faq');
        if (!root) return;
        var items = $$('.sv-faq__item', root);
        items.forEach(function (item) {
            var btn = $('.sv-faq__q', item);
            btn.addEventListener('click', function () {
                var open = !item.classList.contains('is-open');
                items.forEach(function (x) {
                    var on = x === item && open;
                    x.classList.toggle('is-open', on);
                    $('.sv-faq__q', x).setAttribute('aria-expanded', String(on));
                });
                root.classList.toggle('has-open', open);
            });
        });
    })();
})();
