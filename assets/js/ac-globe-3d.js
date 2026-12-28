/* =========================================================
   Quantum Capital: 3D-«арбуз» в блоке «Этапы обучения» (страницы курсов)
   Сфера из одних линий: меридианы и контур, цвет — градиент сайта сверху вниз,
   задняя половина бледнее передней. Модель сама медленно вращается, наклоняется
   за курсором; её можно крутить мышью или пальцем (по горизонтали), после броска
   она по инерции возвращается к обычному ходу.
   Рисует three.js (assets/js/vendor/three, подключается через importmap в <head>).
   Без WebGL остаётся прежний SVG-рисунок (его анимация — globe() в pages/academy.js).
   Кадр рисуется, только пока блок на экране.
   ========================================================= */
const box = document.querySelector('.ac-globe');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

if (box && hasWebGL()) {
    // сцену собираем заранее, за экран до блока
    preload();
    const io = new IntersectionObserver(function (e) {
        if (!e[0].isIntersecting) return;
        io.disconnect();
        onCalm(function () { init().catch(function (err) { console.error('[ac-globe-3d]', err); }); });
    }, { rootMargin: '100% 0px' });
    io.observe(box);
}

function onReady(fn) {
    if (window.QC_READY || !document.getElementById('preloader')) fn();
    else document.addEventListener('qc:ready', fn, { once: true });
}

// файлы скачиваются, пока открыт прелоадер: к началу прокрутки остаётся только собрать сцену
function preload() {
    const go = function () {
        ['three.module.min.js'].forEach(function (n) {
            const l = document.createElement('link');
            l.rel = 'modulepreload'; l.href = new URL('./vendor/three/' + n, import.meta.url).href;
            document.head.appendChild(l);
        });
    };
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}

// сборка сцены занимает процессор: ждём конца анимации первого экрана,
// но если посетитель начал листать раньше — собираем сразу
function onCalm(fn) {
    const events = ['wheel', 'touchstart', 'keydown', 'scroll'];
    let done = false;
    const go = function () {
        if (done) return;
        done = true;
        events.forEach(function (n) { removeEventListener(n, go); });
        fn();
    };
    onReady(function () {
        if (scrollY > 0) { go(); return; }
        events.forEach(function (n) { addEventListener(n, go, { passive: true }); });
        setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 500 }); else go(); }, 2200);
    });
}

// контекст ради проверки не создаём (до 0,1 с при загрузке): если его нет, three.js выдаст ошибку и останется SVG
function hasWebGL() { return !!(window.WebGL2RenderingContext); }

async function init() {
    const THREE = await import('three');

    const MERIDIANS = 6;      // столько же, сколько эллипсов в SVG: 12 долек
    const LINE = 1;           // толщина линий в CSS-пикселях, как у SVG
    const TILT = .32;         // наклон к зрителю в покое: виден полюс, где сходятся дольки
    const SPIN = .32;         // обычный ход, рад/с
    const R0 = .01;           // радиус трубки в геометрии; на экране толщину задаёт шейдер (uHalf)

    const canvas = document.createElement('canvas');
    canvas.className = 'ac-globe__canvas';
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
    camera.position.z = 3;

    // Линия — тонкая трубка вдоль окружности. Шейдер ставит её стенки на uHalf от оси,
    // поэтому толщина на экране одна и та же при любом размере блока.
    // Цвет — по высоте на экране (#02726e → #003c3a), прозрачность — по глубине.
    const uniforms = { uHalf: { value: .004 } };
    function material(fade) {
        return new THREE.ShaderMaterial({
            uniforms: uniforms,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            vertexShader:
                'uniform float uHalf; varying float vY; varying float vZ;' +
                'void main(){' +
                '  vec3 c = position - normal * ' + R0.toFixed(3) + ';' +
                '  vec4 mv = modelViewMatrix * vec4(c + normal * uHalf, 1.);' +
                '  vZ = (modelViewMatrix * vec4(c, 1.)).z + 3.;' +   // центр сферы — на 3 от камеры: −1 сзади, +1 спереди
                '  gl_Position = projectionMatrix * mv; vY = gl_Position.y;' +
                '}',
            fragmentShader:
                'varying float vY; varying float vZ;' +
                'void main(){' +
                '  vec3 top = vec3(2., 114., 110.) / 255., bot = vec3(0., 60., 58.) / 255.;' +
                '  float a = ' + (fade ? 'mix(.22, 1., smoothstep(-.9, .6, vZ))' : '1.') + ';' +
                '  gl_FragColor = vec4(mix(bot, top, vY * .5 + .5), a);' +
                '}'
        });
    }
    function ring() {
        const pts = [];
        for (let i = 0; i < 160; i++) { const t = i / 160 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t), Math.sin(t), 0)); }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, R0, 6, true);
    }

    // меридианы: окружности через полюса, повёрнутые вокруг оси на равные углы
    const globe = new THREE.Group();
    const geo = ring(), meridian = material(true);
    for (let i = 0; i < MERIDIANS; i++) {
        const m = new THREE.Mesh(geo, meridian);
        m.rotation.order = 'YXZ';
        m.rotation.y = i * Math.PI / MERIDIANS;
        globe.add(m);
    }
    const tilt = new THREE.Group(); // наклон (курсор) отдельно от вращения вокруг оси
    tilt.add(globe);
    scene.add(tilt);
    // контур шара всегда смотрит на зрителя: это круг, которого касаются все дольки
    scene.add(new THREE.Mesh(ring(), material(false)));

    box.appendChild(canvas);
    box.classList.add('is-3d'); // SVG прячется, его анимация останавливается (academy.js)

    // ---------- размер ----------
    let size = 0;
    function resize() {
        size = box.clientWidth;
        if (!size) return;
        const pad = 1 + (LINE * 2) / size;              // запас под толщину контура
        camera.left = camera.bottom = -pad; camera.right = camera.top = pad;
        camera.updateProjectionMatrix();
        uniforms.uHalf.value = LINE / size;            // половина толщины: радиус шара = size / 2 пикселей
        renderer.setSize(size, size, false);
        draw();
    }
    new ResizeObserver(resize).observe(box);

    // ---------- движение ----------
    let angle = 0, vel = reduce ? 0 : SPIN * 12;        // при появлении — быстрый оборот, который затихает
    let tx = 0, ty = 0, cx = 0, cy = 0;                 // наклон: цель от курсора и текущий
    let dragging = false, lastX = 0, lastT = 0, last = 0, raf = 0, visible = false;

    function draw() {
        tilt.rotation.x = TILT + cy * .35;
        tilt.rotation.z = -cx * .12;
        globe.rotation.y = angle;
        renderer.render(scene, camera);
    }
    function frame(now) {
        raf = 0;
        const dt = Math.min(.05, (now - (last || now)) / 1000);
        last = now;
        if (!dragging) {
            const base = reduce ? 0 : SPIN;
            vel += (base - vel) * (1 - Math.exp(-dt * 1.6)); // инерция броска затихает к обычному ходу
            angle += vel * dt;
        }
        const k = 1 - Math.exp(-dt * 4);
        cx += (tx - cx) * k; cy += (ty - cy) * k;
        draw();
        if (visible) raf = requestAnimationFrame(frame);
    }
    function play() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

    new IntersectionObserver(function (e) {
        visible = e[0].isIntersecting;
        if (visible) play();
    }, { rootMargin: '60px 0px' }).observe(box);

    // наклон к курсору: где он относительно центра шара (−1…1, не дальше)
    if (finePointer && !reduce) {
        addEventListener('pointermove', function (e) {
            if (!visible || e.pointerType !== 'mouse') return;
            const r = box.getBoundingClientRect();
            tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / r.width));
            ty = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / r.height));
        }, { passive: true });
    }

    // вращение рукой: по горизонтали; вертикальный жест на телефоне остаётся прокруткой страницы
    canvas.addEventListener('pointerdown', function (e) {
        dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0;
        canvas.setPointerCapture(e.pointerId);
        box.classList.add('is-drag');
    });
    canvas.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        const now = performance.now(), dx = e.clientX - lastX;
        const da = dx / (size / 2);                     // пройденная дуга по краю шара, в радианах
        angle += da;
        vel = da / Math.max(.008, (now - lastT) / 1000);
        lastX = e.clientX; lastT = now;
        play();
    });
    function release() {
        if (!dragging) return;
        dragging = false;
        if (performance.now() - lastT > 80) vel = 0;  // отпустили без броска
        vel = Math.max(-12, Math.min(12, vel));
        box.classList.remove('is-drag');
        play();
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    resize();
}
