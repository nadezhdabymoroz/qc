/* =========================================================
   Quantum Capital: 3D-логотип в секции «Преимущества»
   Стеклянный логотип QC на WebGL (three.js) поворачивается от прокрутки:
   вниз — вперёд, вверх — обратно; на устройствах с мышью ещё и тянется к курсору.
   Контур берётся из логотипа в шапке. Холст прозрачный, фон студии — в CSS
   (.gains__media). Кадр рисуется только когда логотип движется.
   Без WebGL — запасное видео, как на исходном сайте.
   ========================================================= */
const sec = document.getElementById('gains');
const media = sec && sec.querySelector('.gains__media');
const video = document.getElementById('gains-video');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const desk = matchMedia('(min-width: 1025px)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

if (media) {
    if (hasWebGL()) {
        // сцену собираем заранее, за полтора экрана до секции
        preload();
        const io = new IntersectionObserver(function (e) {
            if (!e[0].isIntersecting) return;
            io.disconnect();
            onCalm(function () {
                init().catch(function (err) { console.error('[logo-3d]', err); fallback(); });
            });
        }, { rootMargin: '150% 0px' });
        io.observe(sec);
    } else fallback();
}

function onReady(fn) {
    if (window.QC_READY || !document.getElementById('preloader')) fn();
    else document.addEventListener('qc:ready', fn, { once: true });
}

// файлы скачиваются, пока открыт прелоадер: к началу прокрутки остаётся только собрать сцену
function preload() {
    const go = function () {
        ['three.module.min.js', 'SVGLoader.js'].forEach(function (n) {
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

// контекст ради проверки не создаём (до 0,1 с при загрузке): если его нет, three.js выдаст ошибку и включится видео
function hasWebGL() { return !!(window.WebGL2RenderingContext); }

// запасной вариант: зацикленное видео, играет только пока секция на экране
function fallback() {
    if (!video || video.src) return;
    const small = Math.min(innerWidth, screen.width || 1e4) <= 1024;
    video.src = video.getAttribute(small ? 'data-src-sm' : 'data-src-lg');
    video.hidden = false;
    new IntersectionObserver(function (e) {
        if (e[0].isIntersecting) { const p = video.play(); if (p && p.catch) p.catch(function () {}); }
        else video.pause();
    }).observe(sec);
}

// three.js и загрузчик SVG — общие для секции и стенда с вариантами фона
export async function loadThree() {
    const [THREE, { SVGLoader }] = await Promise.all([import('three'), import('./vendor/three/SVGLoader.js')]);
    return { THREE: THREE, SVGLoader: SVGLoader };
}

// стеклянный логотип из контуров SVG (d-атрибуты путей Q и C):
// группа из двух проходов стекла и её ширина — по ней камера выставляет размер в кадре
export function createGlassLogo(THREE, SVGLoader, renderer, pathsD) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg">' + pathsD.map(function (d) {
        return '<path fill-rule="evenodd" d="' + d + '"/>';
    }).join('') + '</svg>';
    const shapes = [];
    new SVGLoader().parse(svg).paths.forEach(function (p) { shapes.push.apply(shapes, SVGLoader.createShapes(p)); });
    const geo = new THREE.ExtrudeGeometry(shapes, {
        depth: 14, curveSegments: 10,
        bevelEnabled: true, bevelThickness: 1.1, bevelSize: 1.1, bevelSegments: 1
    });
    geo.center();
    geo.rotateX(Math.PI); // ось Y в SVG смотрит вниз: поворачиваем, не отражая
    geo.computeBoundingBox();

    // стекло: сквозь грань видна студия (преломление), на скосах — её отражение (Френель);
    // каналы R/G/B преломляются чуть по-разному — на гранях радужная кайма, как в ролике.
    // Два прохода: сначала задние грани (то, что видно сквозь стекло), поверх — передние с отражением
    const envMap = studio(THREE, renderer);
    const group = new THREE.Group();
    const back = new THREE.Mesh(geo, glassMaterial(THREE, envMap, THREE.BackSide));
    const front = new THREE.Mesh(geo, glassMaterial(THREE, envMap, THREE.FrontSide));
    front.renderOrder = 1;
    group.add(back, front);
    return { group: group, width: geo.boundingBox.max.x - geo.boundingBox.min.x };
}

async function init() {
    const { THREE, SVGLoader } = await loadThree();

    const canvas = document.createElement('canvas');
    canvas.className = 'gains__canvas';
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(22, 1, 1, 2000);

    // контур — два первых пути логотипа в шапке (Q и C), без знака ®
    const paths = Array.prototype.slice.call(document.querySelectorAll('.header__logo svg path'), 0, 2);
    const glassLogo = createGlassLogo(THREE, SVGLoader, renderer, paths.map(function (p) { return p.getAttribute('d'); }));
    const logo = glassLogo.group, LOGO_W = glassLogo.width;
    scene.add(logo);

    // кадр как в анимации дизайнера: пока сцена открыта наполовину, логотип крупный
    // и стоит по центру правой половины; при раскрытии уходит в центр и уменьшается.
    // Размер — доля ширины кадра 16:9, вписанного «cover»
    const SIZE_HALF = .41, SIZE_FULL = .33, SIZE_MOBILE = .42;
    const TAN = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let W = 0, H = 0, shownOpen = -1;
    // --open (0…1) выставляет сцена в sections.js: насколько раскрыта медиа
    function openNow() {
        return desk.matches ? parseFloat(media.style.getPropertyValue('--open')) || 0 : 1;
    }
    function render() {
        if (!W || !H) return;
        const open = shownOpen = openNow();
        const size = desk.matches ? SIZE_HALF + (SIZE_FULL - SIZE_HALF) * open : SIZE_MOBILE;
        const z = LOGO_W * H / (size * Math.max(W, H * 16 / 9) * 2 * TAN);
        // камера сдвигается вместе с точкой взгляда: логотип смещается в кадре
        // (в правую половину и чуть ниже центра), но снят «в лоб», как отрендеренный по центру
        const k = desk.matches ? (1 - open) * 2 * z * TAN / H : 0;
        const x = -k * W / 4, y = k * H * .1;
        camera.position.set(x, y, z);
        camera.lookAt(x, y, 0);
        renderer.render(scene, camera);
    }
    function resize() {
        W = media.clientWidth; H = media.clientHeight;
        if (!W || !H) return;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
        render();
    }

    // один оборот на 2 экрана прокрутки (на мобильных сцена не закреплена — на 1,2 экрана);
    // к началу сцены логотип уже чуть повёрнут, как у дизайнера
    const START = -.45;
    let angle = 0, angleTo = 0, raf = 0, near = false;
    // наклон к курсору поверх вращения от скролла (радианы)
    const TILT_Y = .35, TILT_X = .22;
    let tiltX = 0, tiltY = 0, tiltXTo = 0, tiltYTo = 0;
    function target() {
        if (reduce) return START;
        return START - sec.getBoundingClientRect().top / (innerHeight * (desk.matches ? 2 : 1.2)) * Math.PI * 2;
    }
    function ease(v, to, k) { v += (to - v) * k; return Math.abs(to - v) < 1e-4 ? to : v; }
    function tick() {
        raf = 0;
        angle = ease(angle, angleTo, .12);
        tiltX = ease(tiltX, tiltXTo, .07);
        tiltY = ease(tiltY, tiltYTo, .07);
        logo.rotation.set(tiltX, angle + tiltY, 0);
        // крутимся, пока догоняем скролл и курсор или пока сцена ещё раскрывается
        const moving = angle !== angleTo || tiltX !== tiltXTo || tiltY !== tiltYTo || openNow() !== shownOpen;
        render();
        if (moving) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    function onScroll() {
        if (!near) return;
        angleTo = target();
        kick();
    }
    // логотип поворачивается лицом к курсору: смещение мыши от центра логотипа
    // на экране (на полуоткрытой сцене он в правой половине) → -1…1 → наклон
    function onPointer(e) {
        if (!near) return;
        const r = media.getBoundingClientRect(), open = openNow();
        const cx = r.left + r.width * (desk.matches ? .75 - .25 * open : .5);
        const cy = r.top + r.height * (desk.matches ? .6 - .1 * open : .5);
        const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (r.width / 2)));
        const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (r.height / 2)));
        tiltYTo = nx * TILT_Y;
        tiltXTo = ny * TILT_X;
        kick();
    }
    function onPointerOut(e) {
        if (e.relatedTarget) return;
        tiltXTo = tiltYTo = 0;
        kick();
    }

    // шейдеры стекла собираются в фоне: первый кадр не подвешивает страницу
    if (renderer.compileAsync) await renderer.compileAsync(scene, camera).catch(function () {});

    media.insertBefore(canvas, media.firstChild);
    new ResizeObserver(resize).observe(media);
    new IntersectionObserver(function (e) {
        near = e[0].isIntersecting;
        if (near) onScroll();
    }, { rootMargin: '20% 0px' }).observe(sec);
    addEventListener('scroll', onScroll, { passive: true });
    if (finePointer && !reduce) {
        addEventListener('pointermove', onPointer, { passive: true });
        document.addEventListener('pointerout', onPointerOut);
    }

    // первый кадр без инерции, чтобы логотип не докручивался при появлении
    angle = angleTo = target();
    logo.rotation.y = angle;
    resize();
    requestAnimationFrame(function () { media.classList.add('has-3d'); });
}

// side = BackSide: внутренние стенки (луч выходит из стекла, при полном
// внутреннем отражении — отражается) — это и есть то, что видно сквозь стекло;
// FrontSide: внешние грани почти прозрачны и добавляют отражение по Френелю
function glassMaterial(THREE, envMap, side) {
    const isFront = side === THREE.FrontSide;
    return new THREE.ShaderMaterial({
        side: side,
        transparent: isFront,
        // gl_FrontFacing тут не годится: для BackSide three.js сам переворачивает обход граней
        defines: isFront ? {} : { BACK: '' },
        uniforms: {
            envMap: { value: envMap },
            ior: { value: 1.45 },
            spread: { value: .022 },
            opacity: { value: isFront ? .08 : 1 }
        },
        vertexShader: [
            'varying vec3 vPos;',
            'varying vec3 vNormal;',
            'void main() {',
            '    vec4 wp = modelMatrix * vec4(position, 1.0);',
            '    vPos = wp.xyz;',
            '    vNormal = normalize(mat3(modelMatrix) * normal);',
            '    gl_Position = projectionMatrix * viewMatrix * wp;',
            '}'
        ].join('\n'),
        fragmentShader: [
            'uniform samplerCube envMap;',
            'uniform float ior;',
            'uniform float spread;',
            'uniform float opacity;',
            'varying vec3 vPos;',
            'varying vec3 vNormal;',
            'float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }',
            // студия = кубическая карта (светлая комната, задник) + процедурные
            // горизонтальные полосы у горизонта, рваные по азимуту: в основном тёмные,
            // часть — ярче белого. Резкие при любом разрешении, на стенках стекла
            // дают чёрно-белые штрихи, как на рендере
            'vec3 env(vec3 d) {',
            '    vec3 c = texture(envMap, d).rgb;',
            '    float el = d.y * 150.0;',
            '    float h = hash(floor(el));',
            '    float f = fract(el), aa = fwidth(el) + 1e-3;',
            '    float w = .05 + .55 * h * h;',
            '    float line = smoothstep(0.0, aa, f) - smoothstep(w, w + aa, f);',
            '    float az = atan(d.x, d.z) / 6.2831853 + .5;',
            '    line *= step(.15, fract(az + h * 13.0));',
            '    float mask = (1.0 - smoothstep(.18, .35, abs(d.y))) * (1.0 - smoothstep(.85, .97, -d.z));',
            '    line *= mask;',
            '    return h > .55 ? c + line * 2.5 : c * (1.0 - .94 * line);',
            '}',
            'vec3 bend(vec3 v, vec3 n, float eta) {',
            '    vec3 r = refract(v, n, eta);',
            '    return dot(r, r) < 1e-4 ? reflect(v, n) : r;',
            '}',
            'void main() {',
            '#ifdef BACK',
            '    vec3 n = -normalize(vNormal);',
            '    float k = 1.0;', // из стекла наружу: ior
            '    float alpha = 1.0;',
            '#else',
            '    vec3 n = normalize(vNormal);',
            '    float k = -1.0;', // снаружи в стекло: 1/ior
            '    float alpha = opacity;',
            '#endif',
            '    vec3 v = normalize(vPos - cameraPosition);',
            '    vec3 refr = vec3(',
            '        env(bend(v, n, pow(ior - spread, k))).r,',
            '        env(bend(v, n, pow(ior, k))).g,',
            '        env(bend(v, n, pow(ior + spread, k))).b);',
            '    vec3 refl = env(reflect(v, n));',
            '    float f = .04 + .96 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0);',
            '    gl_FragColor = vec4(mix(refr, refl, f), mix(alpha, 1.0, f));',
            '    #include <tonemapping_fragment>',
            '    #include <colorspace_fragment>',
            '}'
        ].join('\n')
    });
}

// панорама студии (equirect): светлый верх и тёмно-серый низ с резким горизонтом;
// чёрные и белые полосы рисует шейдер стекла
function studioTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(.46, '#d8d8da');
    grad.addColorStop(.5, '#6a6a6e');
    grad.addColorStop(.62, '#48484c');
    grad.addColorStop(1, '#2a2a2d');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// задник за логотипом: светлый центр (сквозь грани анфас виден он), к краям темнеет
function backdropTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 181);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(.4, '#d6d6d9');
    grad.addColorStop(.75, '#5a5a5e');
    grad.addColorStop(1, '#1a1a1c');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// студия, которую видно в стекле: светлая комната и задник позади логотипа
function studio(THREE, renderer) {
    const env = new THREE.Scene();
    // power > 1 — ярче белого, блики не гаснут после тонмаппинга
    function glow(power, map) {
        return new THREE.MeshBasicMaterial({ map: map || null, color: new THREE.Color(1, 1, 1).multiplyScalar(power), side: THREE.DoubleSide });
    }
    env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), glow(1.1, studioTexture(THREE))));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(58, 38), glow(1.15, backdropTexture(THREE)));
    back.position.set(0, 0, -29.5);
    env.add(back);
    const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
    new THREE.CubeCamera(.1, 200, rt).update(renderer, env);
    return rt.texture;
}
