/* 抖音创作者作战室 · 3D 舞台 v6（工业设计 × 建筑微缩沙盘 × 精密 SaaS）
   本轮重点：真实软阴影 + PMREM 柔光箱环境 + ACES 色调映射 + 实体精工底座；
   视图 A 改为圆角棱柱体块（中性建筑色打底、翡翠绿高亮、珊瑚警示帽）；
   视图 B 改为磨砂玻璃棱台；视图 C 改为立体微光球 + 垂直垂线。 */
(function () {
  const T = window.T;

  const PAL = {
    emerald: 0x07C160,
    emeraldLite: 0x10B981,
    slateDark: 0x64748B,
    slate: 0x94A3B8,
    stone: 0xCBD5E1,
    stoneLite: 0xE2E8F0,
    coral: 0xE11D48,
    ink: 0x0F172A,
    plateTop: 0xFBFCFE,
    plateEdge: 0x8B9FB6,
    frame: 0x94A3B8,
    blue: 0x2563EB,
    chart: 0x3B82F6
  };

  const Stage = {
    el: null, canvas: null, renderer: null, scene: null, camera: null,
    raycaster: null, pointer: new THREE.Vector2(), hoverMesh: null, hoverId: null,
    viewRoot: null, view: 'A', list: [], selId: null, pickCb: null, hoverCb: null,
    sph: { r: 24, theta: Math.PI * 0.19, phi: Math.PI * 0.35 },
    target: new THREE.Vector3(0, 2.6, 0),
    tween: null, auto: true, lastInteract: 0, dragging: false, clock: null,
    cols: [], points: [], sprites: [], funnel: null, labels: [], w: 1, h: 1,
    planets: [], litMats: [], beacons: [], waterMats: [], dome: null,
    pure: false, curPos: new THREE.Vector3(), curTgt: new THREE.Vector3(), lastInteract0: 0,
    hoverRing: null, selRing: null, pickables: [], mats: {}, plinth: null
  };

  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ---------------- 几何小工具 ---------------- */
  function addVerticalShade(geo, height, low, high) {
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.min(1, Math.max(0, y / (height || 1)));
      const k = low + (high - low) * Math.pow(t, 0.7);
      col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  }

  function roundedPrism(width, height, radius) {
    const w = width, r = Math.min(radius, w / 2 - 0.001), x = -w / 2, y = -w / 2;
    const s = new THREE.Shape();
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + w - r);
    s.quadraticCurveTo(x + w, y + w, x + w - r, y + w);
    s.lineTo(x + r, y + w);
    s.quadraticCurveTo(x, y + w, x, y + w - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: height, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008,
      bevelSegments: 2, curveSegments: 6, steps: 1
    });
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }

  /* ---------------- 柔光箱摄影棚环境贴图（PMREM） ---------------- */
  function buildStudioEnvironment(renderer) {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x77879C);
    const softbox = (w, h, color, intensity, pos, rot) => {
      const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      mat.color = new THREE.Color(color).multiplyScalar(intensity);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      env.add(m);
      return m;
    };
    // 顶部大面积柔光灯板
    softbox(34, 34, 0xFFFFFF, 0.95, [0, 16, 0], [-Math.PI / 2, 0, 0]);
    // 左侧冷白补光板
    softbox(20, 16, 0xEAF2FF, 0.55, [-14, 6, 2], [0, Math.PI / 2, 0]);
    // 右侧极淡薄荷绿轮廓光板
    softbox(16, 12, 0xE6FFF2, 0.45, [14, 5, -1], [0, -Math.PI / 2, 0]);
    // 背侧灰蓝渐变背板，压低机位暗部
    softbox(24, 14, 0xD3DDEA, 0.30, [0, 7, -16], [0, 0, 0]);
    // 正面极弱补光，避免正面死黑
    softbox(18, 10, 0xFFFFFF, 0.22, [0, 3, 16], [0, Math.PI, 0]);

    const pmrem = new THREE.PMREMGenerator(renderer);
    if (pmrem.compileEquirectangularShader) pmrem.compileEquirectangularShader();
    const rt = pmrem.fromScene(env, 0.035, 0.1, 120);
    const tex = rt.texture;
    pmrem.dispose();
    env.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return tex;
  }

  /* ---------------- 精工底座（Plinth） ---------------- */
  function buildPlinth(scene) {
    const R = 9.4;
    const group = new THREE.Group();

    // 台面外溢的柔影承接板（只接阴影，不显示自身）
    const catcher = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.ShadowMaterial({ color: 0x1B2A3D, opacity: 0.17, transparent: true })
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = -0.968;
    catcher.receiveShadow = true;
    scene.add(catcher);

    // 影棚地台：让底座真正“落在地上”，接受投影并被雾效吞掉边缘
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(220, 128),
      new THREE.MeshStandardMaterial({ color: 0xC5D3E3, roughness: 0.99, metalness: 0.0, envMapIntensity: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.992;
    floor.receiveShadow = true;
    scene.add(floor);

    // 拉丝金属侧壁
    const sideMat = new THREE.MeshPhysicalMaterial({
      color: PAL.plateEdge, metalness: 0.72, roughness: 0.26, envMapIntensity: 0.85, clearcoat: 0.12, envMapIntensity: 1.0
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.15, R - 0.62, 0.94, 128, 1, true), sideMat);
    body.position.y = -0.44;
    body.castShadow = true;
    body.receiveShadow = false;
    group.add(body);

    // 底座底缘（薄一圈，收住轮廓）
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.62, R - 0.71, 0.10, 128), sideMat);
    skirt.position.y = -0.90;
    skirt.receiveShadow = true;
    group.add(skirt);

    // 哑光冷白陶瓷台面
    const topMat = new THREE.MeshPhysicalMaterial({
      color: PAL.plateTop, metalness: 0.03, roughness: 0.86, clearcoat: 0.22, clearcoatRoughness: 0.32, envMapIntensity: 0.22
    });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.15, R - 0.15, 0.10, 128), topMat);
    top.position.y = 0.01;
    top.receiveShadow = true;
    top.castShadow = true;
    group.add(top);

    // 倒角高光边（极细一圈金属）
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(R - 0.15, 0.035, 8, 220),
      new THREE.MeshPhysicalMaterial({ color: 0xDEE6F0, metalness: 0.7, roughness: 0.32, envMapIntensity: 1.1 })
    );
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.06;
    lip.castShadow = false;
    group.add(lip);

    // 金属带上沿的机加工定义线
    const edgeLine = new THREE.Mesh(
      new THREE.RingGeometry(R - 0.17, R - 0.145, 160),
      new THREE.MeshBasicMaterial({ color: 0x64748B, transparent: true, opacity: 0.30, depthWrite: false })
    );
    edgeLine.rotation.x = -Math.PI / 2;
    edgeLine.position.y = 0.055;
    group.add(edgeLine);

    // 精密坐标网格（裁到台面圆内）
    const gridMat = new THREE.LineBasicMaterial({ color: 0xAFBED0, transparent: true, opacity: 0.62 });
    const lim = R - 0.9;
    for (let c = -10; c <= 10; c += 2) {
      const half = Math.sqrt(Math.max(0, lim * lim - c * c));
      if (!half) continue;
      const ptsA = [new THREE.Vector3(-half, 0.071, c), new THREE.Vector3(half, 0.071, c)];
      const ptsB = [new THREE.Vector3(c, 0.071, -half), new THREE.Vector3(c, 0.071, half)];
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ptsA), gridMat));
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ptsB), gridMat));
    }

    // 同心主刻度环（翡翠绿）+ 副环（冷岩）
    const ring = (rad, color, op, w) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(rad, rad + w, 220),
        new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: op, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.075;
      group.add(m);
      return m;
    };
    ring(R * 0.32, 0xCBD5E1, 0.24, 0.010);
    ring(R * 0.62, 0xCBD5E1, 0.24, 0.012);
    ring(R - 0.75, 0x07C160, 0.40, 0.018);
    ring(R - 0.45, 0x94A3B8, 0.20, 0.008);

    // 外圈精密刻度
    for (let i = 0; i < 144; i++) {
      const a = (i / 144) * Math.PI * 2;
      const major = i % 12 === 0;
      const len = major ? 0.30 : 0.14;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(major ? 0.028 : 0.018, 0.003, len),
        new THREE.MeshBasicMaterial({ color: major ? 0x07C160 : 0x94A3B8, transparent: true, opacity: major ? 0.5 : 0.24 })
      );
      tick.position.set(Math.cos(a) * (R - 0.32 + len / 2), 0.075, Math.sin(a) * (R - 0.32 + len / 2));
      tick.rotation.y = -a;
      group.add(tick);
    }

    // 台面内嵌的四枚定位角标（工业铭牌感）
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const mark = new THREE.Mesh(
        new THREE.RingGeometry(0.22, 0.26, 32),
        new THREE.MeshBasicMaterial({ color: 0x94A3B8, transparent: true, opacity: 0.22, depthWrite: false })
      );
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(sx * (R - 1.6), 0.075, sz * (R - 1.6));
      group.add(mark);
    });

    /* 底座外铺装：城市广场的同心环 + 放射分缝，把“展台”接到真实地面 */
    const paveMat = new THREE.LineBasicMaterial({ color: 0x93A6BC, transparent: true, opacity: 0.26 });
    [R + 1.4, R + 3.2, R + 5.6, R + 8.6, R + 12.4].forEach((rad) => {
      const seg = 168, pts = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, -0.982, Math.sin(a) * rad));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), paveMat));
    });
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a) * (R + 0.9), -0.982, Math.sin(a) * (R + 0.9)),
        new THREE.Vector3(Math.cos(a) * (R + 13.2), -0.982, Math.sin(a) * (R + 13.2))
      ]), paveMat));
    }

    scene.add(group);
    return group;
  }

  /* ---------------- 初始化 ---------------- */
  Stage.init = function (canvas, hooks) {
    Stage.initCount = (Stage.initCount || 0) + 1;
    if (Stage.renderer && Stage.canvas) {
      /* 已初始化过：只更新回调，不再新建 renderer / 不再重置相机 */
      Stage.pickCb = (hooks && hooks.pick) || Stage.pickCb;
      Stage.hoverCb = (hooks && hooks.hover) || Stage.hoverCb;
      Stage.resize();
      return;
    }
    Stage.canvas = canvas;
    Stage.dbg = /dbg=1/.test(location.search);
    Stage.compass = document.getElementById('stageCompass');
    Stage.compassB = Stage.compass && Stage.compass.querySelector('b');
    Stage.compassI = Stage.compass && Stage.compass.querySelector('i');
    Stage.el = canvas.parentElement;
    Stage.pickCb = (hooks && hooks.pick) || function () {};
    Stage.hoverCb = (hooks && hooks.hover) || function () {};

    const r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(canvas.clientWidth || 800, canvas.clientHeight || 500, false);
    if ('outputColorSpace' in r && THREE.SRGBColorSpace) r.outputColorSpace = THREE.SRGBColorSpace;
    else if ('outputEncoding' in r) r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.74;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    Stage.renderer = r;

    const scene = new THREE.Scene();
    scene.background = skyTexture();
    scene.fog = new THREE.Fog(0xF1F5FA, 58, 165);
    Stage.scene = scene;

    const cam = new THREE.PerspectiveCamera(42, 1.6, 0.1, 260);
    Stage.camera = cam;

    // 环境贴图：柔光箱摄影棚
    try {
      scene.environment = buildStudioEnvironment(r);
    } catch (e) { console.warn('环境贴图构建失败：', e); }

    // 主光：纯白微暖，投真实软阴影
    const key = new THREE.DirectionalLight(0xFFFDF9, 1.22);
    key.position.set(-10, 26, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 70;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.05;
    key.shadow.radius = 1.6;
    key.target.position.set(0, 0.6, 0);
    scene.add(key);
    scene.add(key.target);
    Stage.key = key;

    // 天光漫反射
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xDCE3EC, 0.12));

    // 背侧轮廓
    const rim = new THREE.DirectionalLight(0xE2E8F0, 0.18);
    rim.position.set(10, 9, -14);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0xEAF1FA, 0.16);
    fill.position.set(9, 7, 16);
    scene.add(fill);

    // 极弱薄荷/冰蓝侧补，只为棱边出彩
    const rimL = new THREE.PointLight(0xA7F3D0, 0.08, 60, 2);
    rimL.position.set(-15, 5, -9);
    scene.add(rimL);
    const rimR = new THREE.PointLight(0xBFDBFE, 0.08, 56, 2);
    rimR.position.set(15, 4, -10);
    scene.add(rimR);

    Stage.plinth = buildPlinth(scene);

    Stage.viewRoot = new THREE.Group();
    scene.add(Stage.viewRoot);

    // 悬停 / 选中提示环
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x07C160, transparent: true, opacity: 0.9, depthWrite: false });
    const mkRing = () => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.014, 8, 48), ringMat.clone());
      m.rotation.x = Math.PI / 2;
      m.visible = false;
      scene.add(m);
      return m;
    };
    Stage.hoverRing = mkRing();
    Stage.selRing = mkRing();

    Stage.raycaster = new THREE.Raycaster();
    Stage.clock = new THREE.Clock();
    Stage.lastInteract = performance.now();
    Stage.bindEvents();
    Stage.resize();
    try {
      Stage.loop();
    } catch (e) {
      console.error('3D 渲染循环启动失败：', e);
    }
  };

  /* 交互绑定改挂 window：任何遮挡层、DOM 重排、canvas 重父化都不会切断拖拽。
     命中判定只看“指针是否落在画布矩形内”，UI 控件显式排除。 */
  Stage.bindEvents = function () {
    const canvas = Stage.canvas;
    let px = 0, py = 0, moved = 0;
    const inRect = (e) => {
      const r = canvas.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    };
    const inUI = (e) => {
      const t = e.target;
      if (!t || !t.closest) return true;
      return !!t.closest('.view-tabs, .stage-top, .stage-metric, .stage-hint, .stage-cue, .funnel-labels, .stage-tag, button, a, input, select, textarea');
    };
    const setPointer = (e) => {
      const r = canvas.getBoundingClientRect();
      Stage.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      Stage.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      Stage.hoverPoint = { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    window.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (!inRect(e) || inUI(e)) return;
      Stage.dragging = true; px = e.clientX; py = e.clientY; moved = 0;
      /* 用户一动手就废掉入场缓动，相机立刻归用户控制 */
      if (Stage.tween) { Stage.tween = null; Stage.camWhy = 'tweenCanceledByDrag'; Stage.syncCameraToSpherical(); }
      setPointer(e);
      Stage.lastInteract = performance.now();
      document.body.classList.add('stage-dragging');
      if (e.cancelable) e.preventDefault();
    }, true);

    window.addEventListener('pointermove', (e) => {
      if (!inRect(e)) return;
      setPointer(e);
      Stage.hoverDirty = true;
      if (!Stage.dragging) return;
      const dx = e.clientX - px, dy = e.clientY - py;
      px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      Stage.sph.theta -= dx * 0.006;
      Stage.sph.phi = Math.min(Math.PI * 0.92, Math.max(Math.PI * 0.08, Stage.sph.phi - dy * 0.006));
      Stage.lastInteract = performance.now();
      Stage.auto = true;
      Stage.applySphericalNow();
      if (e.cancelable) e.preventDefault();
    }, true);

    window.addEventListener('pointerup', (e) => {
      if (!Stage.dragging) return;
      if (moved < 6 && inRect(e) && !inUI(e)) Stage.pick();
      Stage.dragging = false;
      document.body.classList.remove('stage-dragging');
      Stage.lastInteract = performance.now();
    }, true);

    window.addEventListener('pointercancel', () => {
      Stage.dragging = false;
      document.body.classList.remove('stage-dragging');
    }, true);

    canvas.addEventListener('pointerleave', () => {
      Stage.hoverCb(null); Stage.hoverId = null; Stage.hoverRing.visible = false;
    });

    window.addEventListener('wheel', (e) => {
      if (!inRect(e) || inUI(e)) return;
      e.preventDefault();
      if (Stage.tween) { Stage.tween = null; Stage.syncCameraToSpherical(); }
      Stage.sph.r = Math.min(46, Math.max(8, Stage.sph.r + (e.deltaY > 0 ? 0.9 : -0.9) * (Stage.sph.r * 0.05)));
      Stage.lastInteract = performance.now();
      Stage.auto = true;
      Stage.applySphericalNow();
    }, { passive: false, capture: true });

    /* 键盘同样可转：方向键，便于确认交互链路是通的 */
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.matches && e.target.matches('input, textarea')) return;
      const step = e.shiftKey ? 0.18 : 0.06;
      if (e.key === 'ArrowLeft') Stage.sph.theta += step;
      else if (e.key === 'ArrowRight') Stage.sph.theta -= step;
      else if (e.key === 'ArrowUp') Stage.sph.phi = Math.max(Math.PI * 0.08, Stage.sph.phi - step);
      else if (e.key === 'ArrowDown') Stage.sph.phi = Math.min(Math.PI * 0.92, Stage.sph.phi + step);
      else return;
      Stage.lastInteract = performance.now();
      Stage.applySphericalNow();
      e.preventDefault();
    });

    window.addEventListener('resize', Stage.resize);
  };

  Stage.resize = function () {
    if (!Stage.renderer) return;
    const w = Stage.el.clientWidth || 800, h = Stage.el.clientHeight || 500;
    Stage.w = w; Stage.h = h;
    Stage.renderer.setSize(w, h, false);
    Stage.camera.aspect = w / h;
    Stage.camera.updateProjectionMatrix();
    Stage.renderOnce();
  };

  /* 拖拽当下立即落位并出图：不依赖 requestAnimationFrame 是否被浏览器节流 */
  Stage.applySphericalNow = function () {
    if (!Stage.camera) return;
    const off = new THREE.Vector3(
      Math.sin(Stage.sph.phi) * Math.sin(Stage.sph.theta),
      Math.cos(Stage.sph.phi),
      Math.sin(Stage.sph.phi) * Math.cos(Stage.sph.theta)
    ).multiplyScalar(Stage.sph.r);
    Stage.camera.position.copy(Stage.target).add(off);
    Stage.renderOnce();
  };

  Stage.tweenTo = function (pos, tgt, dur) {
    Stage.tween = {
      p0: Stage.camera.position.clone(), p1: pos.clone(),
      t0: Stage.target.clone(), t1: tgt.clone(),
      start: performance.now(), dur: dur || 1200
    };
  };

  Stage.renderOnce = function () {
    if (Stage.renderer && Stage.scene && Stage.camera) {
      Stage.camera.lookAt(Stage.target);
      Stage.renderer.render(Stage.scene, Stage.camera);
      Stage.painted = (Stage.painted || 0) + 1;
    }
  };

  Stage.setView = function (v, list) {
    Stage.view = v;
    Stage.lastInteract = performance.now();
    if (list) Stage.list = list;
    Stage.build();
    const preset = Stage.preset(v);
    const sameView = Stage.prevView === v;
    Stage.prevView = v;
    if (!sameView && !Stage.dragging) {
      Stage.camWhy = 'setView:' + v + '/' + (Stage.viewCount = (Stage.viewCount || 0) + 1);
      Stage.sph.r = preset.r;
      Stage.sph.theta = preset.theta;
      Stage.sph.phi = preset.phi;
    }
    if (!Stage.booted) {
      Stage.booted = true;
      Stage.camera.position.copy(preset.pos);
      Stage.target.copy(preset.tgt);
      Stage.camera.lookAt(Stage.target);
      Stage.syncCameraToSpherical();
      Stage.renderOnce();
    } else {
      Stage.tween = null;
      Stage.camera.position.copy(preset.pos);
      Stage.target.copy(preset.tgt);
      Stage.camera.lookAt(Stage.target);
      Stage.syncCameraToSpherical();
      Stage.renderOnce();
    }
    Stage.selRing.visible = false;
  };

  Stage.preset = function (v) {
    if (v === 'B') return { pos: new THREE.Vector3(3.86, 5.05, 10.9), tgt: new THREE.Vector3(0, 2.85, 0), r: 11.8, theta: 0.34, phi: Math.PI * 0.44 };
    if (v === 'C') return { pos: new THREE.Vector3(10.6, 8.2, 11.8), tgt: new THREE.Vector3(0, 3.0, 0), r: 18.2, theta: Math.PI * 0.235, phi: Math.PI * 0.38 };
    const n = Stage.list.length;
    const span = Math.max(9.5, Math.min(21, Math.sqrt(n) * 2.25));
    return { pos: new THREE.Vector3(span * 0.46, 10.2, span * 0.92), tgt: new THREE.Vector3(0, 2.2, 0), r: span * 1.02, theta: Math.PI * 0.19, phi: Math.PI * 0.34 };
  };

  Stage.setData = function (list) {
    Stage.list = list;
    Stage.build();
    Stage.renderOnce();
  };

  Stage.syncCameraToSpherical = function () {
    if (Stage.dragging) return;
    const p = Stage.camera.position, t = Stage.target;
    const off = p.clone().sub(t);
    Stage.sph.r = off.length();
    Stage.sph.theta = Math.atan2(off.x, off.z);
    Stage.sph.phi = Math.acos(Math.min(1, Math.max(-1, off.y / (Stage.sph.r || 1))));
  };

  Stage.clearRoot = function () {
    if (!Stage.viewRoot) return;
    while (Stage.viewRoot.children.length) {
      const c = Stage.viewRoot.children.pop();
      Stage.viewRoot.remove(c);
      c.traverse && c.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    Stage.cols = []; Stage.points = []; Stage.sprites = []; Stage.labels = []; Stage.funnel = null;
    Stage.litMats = []; Stage.beacons = []; Stage.planets = []; Stage.waterMats = []; Stage.dome = null;
    Stage.hoverId = null; Stage.pickables = [];
    Stage.hoverRing.visible = false; Stage.selRing.visible = false;
  };


  /* ---------------- 背景城市：微缩建筑群（艺术场景层） ---------------- */
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a += 0x6D2B79F5;
      a = Math.imul(a ^ (a >>> 15), 1 | a);
      a ^= a + Math.imul(a ^ (a >>> 7), 61 | a);
      return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    };
  }


  /* ---------------- 真实感城市：玻璃幕墙 / 石材立面 / 退台体型 ---------------- */
  function facadeTexture(kind) {
    const key = 'facade_' + kind;
    if (Stage.mats[key]) return Stage.mats[key];
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    const rnd = mulberry(kind === 'glassDark' ? 91 : kind === 'glassBlue' ? 137 : 211);

    if (kind === 'stone') {
      g.fillStyle = '#B9C6D6'; g.fillRect(0, 0, 128, 256);
      for (let y = 0; y < 256; y += 16) {
        g.fillStyle = 'rgba(120,138,160,0.30)'; g.fillRect(0, y, 128, 3);      /* 层间石材横缝 */
        for (let x = 0; x < 128; x += 16) {
          g.fillStyle = 'rgba(88,104,126,0.55)'; g.fillRect(x + 3, y + 5, 10, 8); /* 窗洞 */
          g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 3, y + 5, 10, 2);
        }
      }
    } else {
      const base = kind === 'glassDark' ? '#243346' : '#31475C';
      const mull = kind === 'glassDark' ? 'rgba(168,188,210,0.62)' : 'rgba(198,216,234,0.60)';
      g.fillStyle = base; g.fillRect(0, 0, 128, 256);
      for (let y = 0; y < 256; y += 8) {
        /* 每 8 行做一条横向天空反光带，模拟幕墙上的长条反射 */
        const band = (y % 64 < 16) ? 0.55 : 0;
        for (let x = 0; x < 128; x += 8) {
          const l = 0.10 + rnd() * 0.42 + band;
          const r0 = Math.round(96 + l * 130), g0 = Math.round(126 + l * 118), b0 = Math.round(158 + l * 94);
          g.fillStyle = 'rgba(' + r0 + ',' + g0 + ',' + b0 + ',' + (0.20 + l * 0.60) + ')';
          g.fillRect(x + 1, y + 1, 6, 6);
        }
        g.fillStyle = mull; g.fillRect(0, y, 128, 1.6);
      }
      g.fillStyle = mull;
      for (let x = 0; x < 128; x += 8) g.fillRect(x, 0, 1.4, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    Stage.mats[key] = tex;
    return tex;
  }

  function cityMaterial(kind, tint) {
    const key = 'citymat_' + kind + '_' + (tint || 1);
    if (Stage.mats[key]) return Stage.mats[key];
    const glass = kind !== 'stone';
    const c = new THREE.Color(0xFFFFFF).multiplyScalar(tint || 1);
    Stage.mats[key] = new THREE.MeshPhysicalMaterial({
      map: facadeTexture(kind),
      color: c,
      metalness: glass ? 0.45 : 0.10,
      roughness: glass ? 0.26 : 0.58,
      clearcoat: glass ? 0.55 : 0.12,
      clearcoatRoughness: glass ? 0.14 : 0.5,
      envMapIntensity: glass ? 0.62 : 0.28,
      vertexColors: true
    });
    return Stage.mats[key];
  }

  /* 按真实开窗尺度缩放 UV，避免大楼配大窗、小楼配碎窗 */
  function facadeBox(w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const SX = 1 / 2.6, SY = 1 / 3.0;
    const scaleRange = (a, b, u, v) => {
      for (let i = a; i < b; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    };
    scaleRange(0, 8, d * SX, h * SY);
    scaleRange(8, 16, w * SX, d * SX);
    scaleRange(16, 24, w * SX, h * SY);
    uv.needsUpdate = true;
    return g;
  }

  /* 柔和径向影（烘焙 AO，替代硬阴影贴图） */
  function radialShadow() {
    if (Stage.mats.soft) return Stage.mats.soft;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 6, 128, 128, 126);
    grad.addColorStop(0, 'rgba(38,54,74,0.62)');
    grad.addColorStop(0.30, 'rgba(38,54,74,0.30)');
    grad.addColorStop(1, 'rgba(38,54,74,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    Stage.mats.soft = t;
    return t;
  }

  /* 天空渐变背景：顶部冷调天光，地平线泛白雾 */
  function skyTexture() {
    if (Stage.mats.sky) return Stage.mats.sky;
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#DFE9F5');
    grad.addColorStop(0.55, '#EFF5FB');
    grad.addColorStop(1, '#FAFCFF');
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    Stage.mats.sky = tex;
    return tex;
  }

  function steelMaterial() {
    if (!Stage.mats.steel) {
      Stage.mats.steel = new THREE.MeshPhysicalMaterial({
        color: 0xAFC0D3, metalness: 0.7, roughness: 0.32, envMapIntensity: 0.9
      });
    }
    return Stage.mats.steel;
  }

  Stage.buildCity = function (cfg) {
    cfg = cfg || {};
    const rnd = mulberry(cfg.seed || 2026);
    const count = cfg.count || 60;
    const r0 = cfg.r0 || 30, r1 = cfg.r1 || 46;
    const h0 = cfg.h0 || 3.0, h1 = cfg.h1 || 9.0;
    const a0 = cfg.a0 != null ? cfg.a0 : 0;
    const a1 = cfg.a1 != null ? cfg.a1 : Math.PI * 2;
    const base = cfg.base || 0;
    const group = new THREE.Group();
    const kinds = ['glassDark', 'glassBlue', 'stone'];

    /* 单栋：裙房 + 主体 + （可选）退台上段 + 冠部 + 机房 + 天线 */
    function tower(px, pz, w, d, h, kind) {
      const tints = [0.74, 0.86, 0.95, 1.0, 1.0];
      const sty = cityMaterial(kind, tints[Math.floor(rnd() * tints.length)]);
      const grp = new THREE.Group();
      grp.position.set(px, base, pz);
      grp.rotation.y = cfg.grid ? 0 : rnd() * Math.PI * 0.5;

      const podH = Math.min(1.1, h * 0.16);
      const bodyGeo = facadeBox(w, h - podH, d);
      bodyGeo.translate(0, (h - podH) / 2, 0);
      addVerticalShade(bodyGeo, h - podH, 0.52, 1.16);
      const body = new THREE.Mesh(bodyGeo, sty);
      body.position.y = podH;
      grp.add(body);

      const podGeo = facadeBox(w * 1.18, podH, d * 1.18);
      podGeo.translate(0, podH / 2, 0);
      addVerticalShade(podGeo, podH, 0.78, 1.02);
      const podium = new THREE.Mesh(podGeo, cityMaterial('stone'));
      podium.position.y = 0;
      grp.add(podium);

      /* 退台：一栋楼两种体量，是最像真实高层的轮廓手法 */
      if (h > 5.5 && rnd() < 0.75) {
        const upH = (h - podH) * (0.26 + rnd() * 0.18);
        const upW = w * (0.62 + rnd() * 0.16);
        const upGeo = facadeBox(upW, upH, d * (0.62 + rnd() * 0.16));
        upGeo.translate(0, upH / 2, 0);
        addVerticalShade(upGeo, upH, 0.86, 1.18);
        const up = new THREE.Mesh(upGeo, sty);
        up.position.y = h;
        grp.add(up);
        const crown = new THREE.Mesh(new THREE.BoxGeometry(upW * 1.06, 0.06, upW * 1.06), steelMaterial());
        crown.position.y = h + upH + 0.03;
        grp.add(crown);
      } else {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.05, d * 1.05), steelMaterial());
        crown.position.y = h + 0.025;
        grp.add(crown);
      }

      /* 屋顶机电房 */
      if (rnd() < 0.6) {
        const mech = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 0.34 + rnd() * 0.3, d * 0.36), steelMaterial());
        mech.position.y = h + 0.24;
        grp.add(mech);
      }
      /* 天线：细长针，给天际线真实的高度层级 */
      if (h > 7 && rnd() < 0.65) {
        const len = 0.9 + rnd() * 1.4;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.028, len, 6), steelMaterial());
        mast.position.y = h + 0.3 + len / 2;
        grp.add(mast);
      }

      /* 接触影：把楼压在地面上 */
      const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 1.7, d * 1.7),
        new THREE.MeshBasicMaterial({ color: 0x44546B, transparent: true, opacity: 0.16, depthWrite: false })
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.02;
      grp.add(contact);

      group.add(grp);
      return grp;
    }

    for (let i = 0; i < count; i++) {
      const a = a0 + (a1 - a0) * ((i + rnd() * 0.5) / count);
      const r = r0 + (r1 - r0) * (0.06 + 0.94 * Math.pow(rnd(), 0.7));
      const w = (cfg.wMin || 1.5) + rnd() * (cfg.wMax || 1.9);
      const d = (cfg.dMin || 1.5) + rnd() * (cfg.dMax || 1.9);
      const h = h0 + (h1 - h0) * Math.pow(rnd(), cfg.pow || 1.6);
      tower(Math.sin(a) * r, Math.cos(a) * r, w, d, h, kinds[Math.floor(rnd() * kinds.length)]);
    }

    /* 地标：四段退台 + 尖顶，成为天际线的视觉焦点 */
    const marks = cfg.marks || 0;
    for (let k = 0; k < marks; k++) {
      const a = a0 + (a1 - a0) * (0.25 + 0.5 * ((k + 0.5) / marks)) + (rnd() - 0.5) * 0.3;
      const r = r0 + (r1 - r0) * (0.45 + 0.3 * rnd());
      const h = (cfg.markH || 8) * (0.85 + 0.35 * rnd());
      const w = 2.0 + rnd() * 0.8;
      const grp = new THREE.Group();
      grp.position.set(Math.sin(a) * r, base, Math.cos(a) * r);
      const sty = cityMaterial('glassDark');
      let y = 0;
      const tiers = [
        { w: w * 1.26, h: h * 0.30 },
        { w: w * 1.0, h: h * 0.26 },
        { w: w * 0.82, h: h * 0.24 },
        { w: w * 0.62, h: h * 0.20 }
      ];
      tiers.forEach((t, ti) => {
        const tg = facadeBox(t.w, t.h, t.w);
        tg.translate(0, t.h / 2, 0);
        addVerticalShade(tg, t.h, 0.5 + ti * 0.12, 1.05 + ti * 0.05);
        const m = new THREE.Mesh(tg, sty);
        m.position.y = y;
        grp.add(m);
        const c = new THREE.Mesh(new THREE.BoxGeometry(t.w * 1.06, 0.05, t.w * 1.06), steelMaterial());
        c.position.y = y + t.h + 0.025;
        grp.add(c);
        y += t.h;
      });
      /* 尖顶 */
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, h * 0.22, 8), steelMaterial());
      spire.position.y = y + h * 0.11;
      grp.add(spire);
      /* 信号灯 */
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x07C160 }));
      beacon.position.y = y + h * 0.22 + 0.08;
      grp.add(beacon);
      const contact = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 2.4, w * 2.4),
        new THREE.MeshBasicMaterial({ color: 0x44546B, transparent: true, opacity: 0.16, depthWrite: false })
      );
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.02;
      grp.add(contact);
      group.add(grp);
    }

    /* 街道网格 */
    if (cfg.street) {
      const pts = [];
      const R = cfg.r1 + 14, step = cfg.street;
      for (let i = -Math.floor(R / step); i <= Math.floor(R / step); i++) {
        pts.push(-R, 0, i * step, R, 0, i * step);
        pts.push(i * step, 0, -R, i * step, 0, R);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
        color: 0xB9C6D6, transparent: true, opacity: 0.34
      }));
      lines.position.y = base + 0.014;
      group.add(lines);
    }

    Stage.viewRoot.add(group);
    return group;
  };

  Stage.build = function () {
    Stage.clearRoot();
    if (Stage.scene && Stage.scene.fog) {
      Stage.scene.fog.color.setHex(Stage.view === 'C' ? 0x0A1626 : 0xF1F5FA);
      Stage.scene.fog.near = Stage.view === 'C' ? 26 : 58;
      Stage.scene.fog.far = Stage.view === 'C' ? 140 : 165;
      if (Stage.renderer) Stage.renderer.setClearColor(Stage.view === 'C' ? 0x0A1626 : 0xF1F5FA, 1);
    }
    if (Stage.view === 'A') Stage.buildA(Stage.list);
    else if (Stage.view === 'B') Stage.buildB(Stage.list);
    else Stage.buildC(Stage.list);
  };

  /* ---------------- 材质缓存 ---------------- */
  function bodyMat(color) {
    const k = 'body' + color;
    if (!Stage.mats[k]) {
      Stage.mats[k] = new THREE.MeshPhysicalMaterial({
        vertexColors: true, color: color, metalness: 0.02, roughness: 0.46,
        clearcoat: 0.30, clearcoatRoughness: 0.30, envMapIntensity: 0.26,
        specularIntensity: 0.20, specularColor: new THREE.Color(0xDFE8F2)
      });
    }
    return Stage.mats[k];
  }
  function capMat(color) {
    const k = 'cap' + color;
    if (!Stage.mats[k]) {
      Stage.mats[k] = new THREE.MeshPhysicalMaterial({
        color: color, metalness: 0.10, roughness: 0.40, clearcoat: 0.22, clearcoatRoughness: 0.28, envMapIntensity: 0.16
      });
    }
    return Stage.mats[k];
  }
  function beaconMat() {
    if (!Stage.mats.beacon) {
      Stage.mats.beacon = new THREE.MeshBasicMaterial({
        color: 0xFF3B30, transparent: true, opacity: 0.8, depthWrite: false
      });
    }
    return Stage.mats.beacon;
  }
  function glowMat() {
    if (!Stage.mats.glow) {
      Stage.mats.glow = new THREE.MeshBasicMaterial({
        map: radialShadow(), color: 0xCFE6FF, transparent: true, opacity: 0.16,
        depthWrite: false, blending: THREE.AdditiveBlending
      });
    }
    return Stage.mats.glow;
  }
  function plinthMat() {
    if (!Stage.mats.plinth) {
      Stage.mats.plinth = new THREE.MeshPhysicalMaterial({
        color: 0xEDF3F9, metalness: 0.10, roughness: 0.60, envMapIntensity: 0.22
      });
    }
    return Stage.mats.plinth;
  }
  function padMat() {
    if (!Stage.mats.pad) {
      Stage.mats.pad = new THREE.MeshPhysicalMaterial({
        color: 0x9AA9BC, metalness: 0.55, roughness: 0.4, envMapIntensity: 1.0
      });
    }
    return Stage.mats.pad;
  }



  /* ---------------- 灯光与宇宙贴图 ---------------- */
  /* 亮窗贴图：黑底 + 稀疏暖白窗格，作为 emissiveMap，只有零星窗户发光 */
  function litWindows() {
    if (Stage.mats.twlit) return Stage.mats.twlit;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const rnd = mulberry(4242);
    g.fillStyle = '#000000'; g.fillRect(0, 0, 64, 128);
    for (let r = 0; r < 2; r++) {
      for (let b = 0; b < 2; b++) {
        if (rnd() > 0.55) continue;
        const a = 0.35 + rnd() * 0.6;
        g.fillStyle = 'rgba(255,226,176,' + a.toFixed(2) + ')';
        g.fillRect(b * 32 + 7, r * 64 + 22, 22, 34);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    Stage.mats.twlit = t;
    return t;
  }

  /* 行星：等距柱状投影贴图，按种类程序化生成 */
  function planetTexture(kind) {
    const key = 'pl_' + kind;
    if (Stage.mats[key]) return Stage.mats[key];
    const W = 512, H = 256;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const rnd = mulberry(kind === 'earth' ? 131 : kind === 'mars' ? 271 : kind === 'moon' ? 313 : 977);
    const blob = (x, y, rx, ry, col) => {
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = col; g.fill();
    };

    if (kind === 'earth') {
      const oc = g.createLinearGradient(0, 0, 0, H);
      oc.addColorStop(0, '#1B4D77'); oc.addColorStop(0.5, '#1E6EA0'); oc.addColorStop(1, '#12405F');
      g.fillStyle = oc; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 16; i++) {
        const x = rnd() * W, y = 40 + rnd() * (H - 80);
        const rx = 26 + rnd() * 74, ry = 18 + rnd() * 46;
        g.fillStyle = rnd() > 0.55 ? '#2C6B3E' : rnd() > 0.4 ? '#3E7A45' : '#7A6B45';
        g.globalAlpha = 0.85;
        g.beginPath();
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2;
          g.ellipse(x + Math.cos(a) * rx * 0.7, y + Math.sin(a) * ry * 0.7, rx * 0.55, ry * 0.55, a, 0, Math.PI * 2);
        }
        g.fill();
        g.globalAlpha = 1;
      }
      g.globalAlpha = 0.9;
      blob(120, 120, 60, 30, '#8FA98A');
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12);
      g.fillStyle = 'rgba(255,255,255,0.28)';
      for (let i = 0; i < 10; i++) blob(rnd() * W, 40 + rnd() * 170, 20 + rnd() * 40, 6 + rnd() * 10, 'rgba(255,255,255,0.22)');
    } else if (kind === 'mars') {
      g.fillStyle = '#A5482B'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) {
        const a = 0.10 + rnd() * 0.16;
        blob(rnd() * W, 20 + rnd() * (H - 40), 14 + rnd() * 60, 10 + rnd() * 34, 'rgba(92,40,26,' + a.toFixed(2) + ')');
      }
      g.fillStyle = 'rgba(255,238,228,0.72)';
      g.fillRect(0, 0, W, 10); g.fillRect(0, H - 8, W, 8);
      blob(380, 150, 46, 22, 'rgba(60,26,16,0.5)');
    } else if (kind === 'moon') {
      g.fillStyle = '#98A2B0'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 130; i++) {
        const x = rnd() * W, y = rnd() * H, r = 2 + rnd() * 16;
        blob(x, y, r, r * 0.86, 'rgba(78,86,98,' + (0.18 + rnd() * 0.34).toFixed(2) + ')');
        blob(x - r * 0.25, y - r * 0.25, r * 0.72, r * 0.6, 'rgba(226,232,240,0.20)');
      }
      for (let i = 0; i < 7; i++) {
        const x = rnd() * W, y = 30 + rnd() * (H - 60), r = 24 + rnd() * 22;
        blob(x, y, r, r * 0.9, 'rgba(108,116,128,0.34)');
        blob(x - r * 0.2, y - r * 0.2, r * 0.8, r * 0.7, 'rgba(236,240,246,0.18)');
      }
    } else {
      /* 土星：暖金条纹 + 微弱的涡流 */
      const oc = g.createLinearGradient(0, 0, 0, H);
      oc.addColorStop(0, '#EADFC0'); oc.addColorStop(0.35, '#F2E7C6');
      oc.addColorStop(0.6, '#DCC999'); oc.addColorStop(1, '#C9B183');
      g.fillStyle = oc; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) {
        const y = rnd() * H, h = 3 + rnd() * 9;
        g.fillStyle = 'rgba(150,120,74,' + (0.10 + rnd() * 0.18).toFixed(2) + ')';
        g.beginPath();
        g.ellipse(W / 2, y, W * 0.7, h, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8);
      blob(300, 120, 50, 16, 'rgba(190,158,104,0.35)');
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    Stage.mats[key] = t;
    return t;
  }

  /* 星点圆斑 */
  function starDot() {
    if (Stage.mats.stardot) return Stage.mats.stardot;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(220,236,255,0.75)');
    gr.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(c);
    Stage.mats.stardot = t;
    return t;
  }

  /* 深空穹幕：向上渐黑、地平线一圈薄雾，星点烘进贴图以免多一次 draw */
  function spaceDome() {
    if (Stage.mats.dome) return Stage.mats.dome;
    const W = 1024, H = 512;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0E2C46');
    gr.addColorStop(0.16, '#0A2038');
    gr.addColorStop(0.42, '#061428');
    gr.addColorStop(0.72, '#040C18');
    gr.addColorStop(1, '#02060E');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const rnd = mulberry(6161);
    for (let i = 0; i < 240; i++) {
      const x = rnd() * W, y = Math.pow(rnd(), 0.7) * H * 0.86;
      const r = 0.6 + Math.pow(rnd(), 3) * 2.6;
      const a = 0.25 + rnd() * 0.7;
      g.fillStyle = 'rgba(' + (210 + Math.floor(rnd() * 45)) + ',' + (226 + Math.floor(rnd() * 29)) + ',255,' + a.toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    /* 一条淡银河带 */
    g.save();
    g.translate(W / 2, H * 0.34);
    g.rotate(-0.22);
    for (let i = 0; i < 200; i++) {
      const x = (rnd() - 0.5) * W * 1.2, y = (rnd() - 0.5) * 46 + (rnd() - 0.5) * 12;
      g.fillStyle = 'rgba(190,210,255,' + (0.05 + rnd() * 0.16).toFixed(2) + ')';
      g.beginPath(); g.ellipse(x, y, 8 + rnd() * 26, 2 + rnd() * 6, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    Stage.mats.dome = t;
    return t;
  }

  /* 水膜条纹：透明底 + 竖向水痕，用于沿锥面滚动的流水薄壳 */

  /* 流动水痕：竖向亮条 + 细碎水花，加法混合后就是“水在往下走” */
  function flowSheet() {
    if (Stage.mats.flow) return Stage.mats.flow;
    const W = 128, H = 256;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const rnd = mulberry(4477);
    g.fillStyle = 'rgba(120,200,235,0.06)';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) {
      const x = rnd() * W, w = 1.5 + rnd() * 5;
      g.fillStyle = 'rgba(' + (150 + Math.round(rnd() * 60)) + ',230,255,' + (0.35 + rnd() * 0.5).toFixed(2) + ')';
      g.fillRect(x, 0, w, H);
      g.fillStyle = 'rgba(255,255,255,' + (0.20 + rnd() * 0.4).toFixed(2) + ')';
      g.fillRect(x, 0, Math.max(1, w * 0.35), H);
    }
    for (let i = 0; i < 90; i++) {
      g.fillStyle = 'rgba(235,252,255,' + (0.15 + rnd() * 0.55).toFixed(2) + ')';
      g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.5, 3 + rnd() * 14);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    Stage.mats.flow = t;
    return t;
  }

  /* 水面：同心环 + 放射涟漪，贴在漏斗喉咙里缓慢旋流 */
  function waterSwirl() {
    if (Stage.mats.swirl) return Stage.mats.swirl;
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const rnd = mulberry(6606);
    const rg = g.createRadialGradient(S / 2, S / 2, 6, S / 2, S / 2, S / 2);
    rg.addColorStop(0, 'rgba(52,168,214,0.96)');
    rg.addColorStop(0.55, 'rgba(26,120,170,0.94)');
    rg.addColorStop(1, 'rgba(12,72,108,0.92)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 26; i++) {
      const r = 8 + (i / 26) * (S / 2 - 10) + rnd() * 4;
      g.beginPath();
      g.arc(S / 2, S / 2, r, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(' + (190 + Math.round(rnd() * 60)) + ',245,255,' + (0.14 + rnd() * 0.46).toFixed(2) + ')';
      g.lineWidth = 1 + rnd() * 4;
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2, r0 = 12 + rnd() * (S / 2 - 20);
      g.beginPath();
      g.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0);
      g.lineTo(S / 2 + Math.cos(a + 0.5) * (r0 + 12), S / 2 + Math.sin(a + 0.5) * (r0 + 12));
      g.strokeStyle = 'rgba(230,250,255,' + (0.10 + rnd() * 0.4).toFixed(2) + ')';
      g.lineWidth = 1 + rnd() * 2.4;
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    Stage.mats.swirl = t;
    return t;
  }

  function waterStreak() {
    if (Stage.mats.water) return Stage.mats.water;
    const W = 128, H = 256;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const rnd = mulberry(8181);
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) {
      const x = rnd() * W, w = 1 + rnd() * 4, a = 0.10 + rnd() * 0.5;
      const len = 60 + rnd() * 190, y = rnd() * H;
      const lg = g.createLinearGradient(0, y, 0, y + len);
      lg.addColorStop(0, 'rgba(220,246,255,0)');
      lg.addColorStop(0.4, 'rgba(228,250,255,' + a.toFixed(2) + ')');
      lg.addColorStop(1, 'rgba(190,236,255,0)');
      g.fillStyle = lg;
      g.fillRect(x, y, w, len);
    }
    for (let i = 0; i < 24; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.12 + rnd() * 0.3).toFixed(2) + ')';
      g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 4, 1 + rnd() * 1.6);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    Stage.mats.water = t;
    return t;
  }

  /* ---------------- A 视图：真楼贴图（近白底，靠 color 上色，保住柱色语义） ---------------- */
  function towerTexture(style) {
    const key = 'tw_' + style;
    if (Stage.mats[key]) return Stage.mats[key];
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 64, 128);
    if (style === 'stone') {
      g.fillStyle = 'rgba(72,90,112,0.20)'; g.fillRect(0, 0, 64, 2);
      g.fillStyle = 'rgba(72,90,112,0.34)'; g.fillRect(0, 118, 64, 9);      /* 层间石材横缝 */
      g.fillStyle = 'rgba(72,90,112,0.30)'; g.fillRect(11, 24, 42, 82);      /* 实窗洞 */
      g.fillStyle = 'rgba(255,255,255,0.62)'; g.fillRect(11, 24, 42, 5);     /* 窗台受光 */
      g.fillStyle = 'rgba(255,255,255,0.30)'; g.fillRect(11, 24, 2, 82);
    } else {
      const grd = g.createLinearGradient(0, 0, 0, 114);
      grd.addColorStop(0, 'rgba(152,176,206,0.22)');
      grd.addColorStop(0.5, 'rgba(118,142,174,0.06)');
      grd.addColorStop(1, 'rgba(152,176,206,0.18)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 114);                          /* 玻璃窗面 */
      g.fillStyle = 'rgba(58,76,98,0.34)'; g.fillRect(0, 113, 64, 15);      /* 层间板带 */
      g.fillStyle = 'rgba(58,76,98,0.26)'; g.fillRect(0, 0, 4, 128);        /* 竖梃 */
      g.fillStyle = 'rgba(255,255,255,0.34)'; g.fillRect(4, 0, 2, 112);      /* 梃侧高光 */
      g.fillStyle = 'rgba(64,82,104,0.10)'; g.fillRect(31, 0, 1, 114);       /* 窗中细分 */
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    Stage.mats[key] = tex;
    return tex;
  }

  function towerMat(color, style) {
    const key = 'twm_' + color + '_' + style;
    if (Stage.mats[key]) return Stage.mats[key];
    const glass = style !== 'stone';
    const mat = new THREE.MeshPhysicalMaterial({
      map: towerTexture(style),
      color: color,
      metalness: glass ? 0.34 : 0.10,
      roughness: glass ? 0.30 : 0.56,
      clearcoat: glass ? 0.42 : 0.10,
      clearcoatRoughness: glass ? 0.22 : 0.50,
      envMapIntensity: glass ? 0.55 : 0.26,
      vertexColors: true,
      emissive: new THREE.Color(0xFFD9A6),
      emissiveMap: litWindows(),
      emissiveIntensity: 0.40
    });
    Stage.mats[key] = mat;
    (Stage.litMats = Stage.litMats || []).push(mat);
    return mat;
  }

  /* 小体量塔楼：一层 ≈ 0.30 单位、一跨 ≈ 0.105 单位，按真实开窗尺度铺 UV */
  function miniFacadeBox(w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const UX = 1 / 0.105, UY = 1 / 0.30;
    const s = (a, b, u, v) => { for (let i = a; i < b; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); };
    s(0, 8, d * UX, h * UY);
    s(8, 16, w * UX, d * UX);
    s(16, 24, w * UX, h * UY);
    uv.needsUpdate = true;
    return g;
  }

  function mixWhite(hex, k) {
    const r = (hex >> 16) & 255, g0 = (hex >> 8) & 255, b = hex & 255;
    const f = (c) => Math.round(c + (255 - c) * k);
    return (f(r) << 16) | (f(g0) << 8) | f(b);
  }

  /* ---------------- 视图 A：精工体块矩阵 ---------------- */
  Stage.buildA = function (list) {
    const n = list.length;
    if (!n) return;
    const views = list.map((v) => v.view);
    const maxV = Math.max.apply(null, views);
    const p90 = T.pctile(views, 0.9);
    const comps = list.map((v) => v.comp).filter((x) => x != null && isFinite(x));
    const c25 = T.pctile(comps, 0.25), c50 = T.pctile(comps, 0.5), c75 = T.pctile(comps, 0.75);
    const cols = Math.max(4, Math.min(16, Math.ceil(Math.sqrt(n * 1.5))));
    const rows = Math.ceil(n / cols);
    const sp = 1.16;
    const totalW = (cols - 1) * sp, totalD = (rows - 1) * sp;

    
    /* 500 条以上：性能模式，用共享几何的简化塔体，保证视图切换不卡顿 */
    if (n > 360) {
      const unit = new THREE.BoxGeometry(1, 1, 1);
      list.forEach((v, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x = col * sp - totalW / 2;
        const z = row * sp - totalD / 2;
        const h = 0.3 + Math.pow(v.view / maxV, 0.55) * (hMax - 0.3);
        const hasComp = v.comp != null && isFinite(v.comp);
        const isLow = hasComp && v.comp < c25;
        const isHigh = hasComp && v.comp >= c75;
        const tint = v.stageTint || null;
        const bodyColor = tint ? tint.body : (isLow ? 0xE4EAF1 : isHigh ? 0x018B45 : 0xC2CEDD);
        const capColor = tint ? tint.cap : (isLow ? 0xBE1B3E : isHigh ? 0x06A150 : 0xE7EDF4);
        const W = 0.44, D = 0.40, BASE = 0.115;
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.userData = { id: v.id, h: h, base: new THREE.Vector3(x, 0, z), lift: 0 };
        const body = new THREE.Mesh(unit, towerMat(bodyColor, 'glass'));
        body.scale.set(W, Math.max(0.14, h - 0.06), D);
        body.position.y = BASE + (h - 0.06) / 2;
        body.castShadow = true;
        body.userData.id = v.id;
        g.add(body); Stage.pickables.push(body);
        const cap = new THREE.Mesh(unit, capMat(capColor));
        cap.scale.set(W * 1.02, 0.026, D * 1.02);
        cap.position.y = BASE + h - 0.013;
        g.add(cap);
        Stage.viewRoot.add(g);
        Stage.cols.push({ id: v.id, g: g, h: h, x: x, z: z, body: body });
      });
      return;
    }

    const needleGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.46, 6);
    const badgeGeo = new THREE.TorusGeometry(0.155, 0.009, 6, 40);

    const hMax = 6.4;
    const p75v = T.pctile(views, 0.75);
    const glowGeo = new THREE.PlaneGeometry(1, 1);
    const beaconGeo = new THREE.SphereGeometry(0.026, 8, 6);

    list.forEach((v, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = col * sp - totalW / 2;
      const z = row * sp - totalD / 2;
      const h = 0.3 + Math.pow(v.view / maxV, 0.55) * (hMax - 0.3);
      const hasComp = v.comp != null && isFinite(v.comp);
      const isHigh = hasComp && v.comp >= c75;
      const isMid = hasComp && v.comp >= c50 && v.comp < c75;
      const isLow = hasComp && v.comp < c25;
      const baseColor = isLow ? 0xE4EAF1 : isHigh ? 0x018B45 : isMid ? 0x8C9DB2 : 0xC2CEDD;
      const capColor = isLow ? 0xBE1B3E : isHigh ? 0x06A150 : 0xE7EDF4;
      const tint = v.stageTint || null;
      const bodyColor = tint ? tint.body : baseColor;
      const topColor = tint ? tint.cap : capColor;
      const boom = v.view >= p90;

      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.userData = { id: v.id, h: h, base: new THREE.Vector3(x, 0, z), lift: 0 };

      /* 一栋楼 = 承台 + 裙房 + 塔身 + 退台上段 + 钢冠 + 屋面 + 数据顶帽 */
      const rndA = mulberry(9001 + i * 37);
      const W = 0.40 + rndA() * 0.07;          /* 平面尺寸带抖动，楼与楼不再一个模子 */
      const D = 0.36 + rndA() * 0.08;
      const BASE = 0.115;
      const podH = h < 1.6 ? Math.max(0.06, h * 0.10) : Math.min(0.26, h * 0.11);
      const hSet = h > 2.05 ? h * 0.16 : 0;
      const crownH = 0.035, capH = 0.026;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(W * 1.55, 0.024, D * 1.55), plinthMat());
      plinth.position.y = 0.10;
      plinth.receiveShadow = true;
      g.add(plinth);

      const podH2 = Math.max(podH, 0.05);
      const podGeo = miniFacadeBox(W * 1.18, podH2, D * 1.18);
      podGeo.translate(0, podH2 / 2, 0);
      addVerticalShade(podGeo, podH2, 0.86, 1.03);
      const pod = new THREE.Mesh(podGeo, towerMat(mixWhite(bodyColor, 0.42), 'stone'));
      pod.position.y = BASE;
      pod.castShadow = true; pod.receiveShadow = true;
      pod.userData.id = v.id;
      g.add(pod); Stage.pickables.push(pod);

      const shaftH = Math.max(0.14, h - podH2 - hSet - crownH - capH);
      const shaftGeo = miniFacadeBox(W, shaftH, D);
      shaftGeo.translate(0, shaftH / 2, 0);
      addVerticalShade(shaftGeo, shaftH, 0.82, 1.12);
      const body = new THREE.Mesh(shaftGeo, towerMat(bodyColor, 'glass'));
      body.position.y = BASE + podH2;
      body.castShadow = true;
      body.userData.id = v.id;
      g.add(body); Stage.pickables.push(body);

      if (hSet > 0) {
        const upGeo = miniFacadeBox(W * 0.72, hSet, D * 0.72);
        upGeo.translate(0, hSet / 2, 0);
        addVerticalShade(upGeo, hSet, 0.90, 1.18);
        const up = new THREE.Mesh(upGeo, towerMat(bodyColor, 'glass'));
        up.position.y = BASE + podH2 + shaftH;
        up.castShadow = true;
        up.userData.id = v.id;
        g.add(up); Stage.pickables.push(up);
      }

      /* 钢冠：收住塔顶，给轮廓一条金属线 */
      const crownW = hSet > 0 ? W * 0.77 : W * 1.05;
      const crownD = hSet > 0 ? D * 0.77 : D * 1.05;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(crownW, crownH, crownD), steelMaterial());
      crown.position.y = BASE + h - capH - crownH / 2;
      g.add(crown);

      /* 屋面 + 数据顶帽（保留原色彩语义） */
      const capW = hSet > 0 ? W * 0.70 : W * 0.99;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, capH, hSet > 0 ? D * 0.70 : D * 0.99), capMat(topColor));
      cap.position.y = BASE + h - capH / 2;
      cap.castShadow = true;
      g.add(cap);

      /* 低留存：上段改红色幕墙带，不再是素色方块 */
      if (isLow) {
        const bandH = Math.max(0.16, Math.min(0.52, shaftH * 0.24));
        const bandGeo = miniFacadeBox(W * 1.018, bandH, D * 1.018);
        bandGeo.translate(0, bandH / 2, 0);
        addVerticalShade(bandGeo, bandH, 0.92, 1.06);
        const band = new THREE.Mesh(bandGeo, towerMat(0xA81236, 'glass'));
        band.position.y = BASE + podH2 + shaftH - bandH;
        g.add(band);
      }

      /* 爆款：屋顶光针 + 徽章环 */
      if (boom) {
        const needle = new THREE.Mesh(needleGeo, new THREE.MeshBasicMaterial({
          color: 0x07C160, transparent: true, opacity: 0.55
        }));
        needle.position.y = BASE + h + 0.06 + 0.23;
        g.add(needle);
        const badge = new THREE.Mesh(badgeGeo, new THREE.MeshBasicMaterial({
          color: 0x059669, transparent: true, opacity: 0.5
        }));
        badge.rotation.x = Math.PI / 2;
        badge.position.y = BASE + h + 0.055;
        g.add(badge);
      }

      /* 高楼顶端的航空障碍灯：一排红色呼吸点，让天际线“活着” */
      if (h > 4.9) {
        const beacon = new THREE.Mesh(beaconGeo, beaconMat());
        beacon.position.y = BASE + h + 0.03;
        g.add(beacon);
        Stage.beacons.push({ mesh: beacon, phase: (i % 7) * 0.45 });
      }

      Stage.viewRoot.add(g);
      Stage.cols.push({ id: v.id, g: g, h: h, x: x, z: z, body: body });
    });

    /* 艺术场景层：后排城市天际线（低矮裙楼 + 三座地标塔），只铺在相机对侧，绝不遮挡数据柱 */
    Stage.buildCity({
      seed: 771, count: 64, r0: 35, r1: 49, h0: 2.6, h1: 7.2,
      a0: Math.PI * 0.58, a1: Math.PI * 1.42, pow: 1.5,
      base: -0.98, wMin: 1.8, wMax: 2.4, dMin: 1.8, dMax: 2.4, marks: 3, markH: 8.2, street: 8
    });
    Stage.buildCity({
      seed: 772, count: 46, r0: 52, r1: 72, h0: 2.6, h1: 8.0,
      a0: Math.PI * 0.6, a1: Math.PI * 1.4, pow: 1.6,
      base: -0.98, wMin: 1.6, wMax: 2.6, dMin: 1.6, dMax: 2.6, marks: 4, markH: 8.6
    });
  };

  /* ---------------- 视图 B：磨砂玻璃棱台（自上而下收束） ---------------- */
  Stage.buildB = function (list) {
    const a = T.agg(list);
    const layers = [
      { name: '曝光播放', v: 1, unit: '次' },
      { name: '2 秒留存', v: a.stay },
      { name: '5 秒留存', v: a.c5 },
      { name: '完整完播', v: a.comp },
      { name: '深度互动', v: a.inter },
      { name: '精准涨粉', v: a.views ? a.subs / a.views : 0 }
    ];
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    /* 半径映射：自上而下线性收窄，形成连续“锥台塔身” */
    const rad = (x) => 0.46 + 1.74 * clamp01(x);
    let worst = -1, drop = -1;
    for (let i = 0; i < layers.length - 1; i++) {
      const d = 1 - (layers[i + 1].v / (layers[i].v || 1e-9));
      if (d > drop) { drop = d; worst = i + 1; }
    }
    const H = 0.84;                        // 每层高度（层间无缝隙，构成连续锥面）
    const baseY = 0.16;
    const topY = baseY + layers.length * H;
    const palette = [0x6B8AB8, 0x5F7FB0, 0x5474A6, 0x48679A, 0x3E5D8F];

    layers.forEach((L, i) => {
      const next = layers[i + 1];
      const rTop = rad(L.v);
      const rBot = rad(next ? next.v : L.v * 0.52);
      const isLast = i === layers.length - 1;
      const isWorst = i === worst && !isLast;
      let color = palette[Math.min(i, palette.length - 1)];
      if (isLast) color = 0x03703A;
      if (isWorst) color = 0xB81B3C;

      const yTop = topY - i * H;

      const geo = new THREE.CylinderGeometry(rTop, rBot, H, 6, 1, false);
      geo.translate(0, H / 2, 0);
      addVerticalShade(geo, H, 0.86, 1.10);
      const mat = new THREE.MeshPhysicalMaterial({
        color: color, metalness: 0.05, roughness: 0.245,
        clearcoat: 0.66, clearcoatRoughness: 0.22,
        flatShading: true, envMapIntensity: 0.60, vertexColors: true
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = Math.PI / 6;
      mesh.position.y = yTop - H;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      Stage.viewRoot.add(mesh);

      /* 层间台阶：极细冷白发丝环，勾出每一级锥台 */
      const ringCol = isLast ? 0x1FBF74 : isWorst ? 0xFB7185 : 0xE8F0F9;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rTop, isLast || isWorst ? 0.034 : 0.017, 6, 96),
        new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: isLast || isWorst ? 0.55 : 0.75, depthWrite: false })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = yTop + 0.006;
      Stage.viewRoot.add(ring);

      /* 竖向棱线，强化“精密棱台”的机械感 */
      const legMat = new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.30 });
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const pts = [
          new THREE.Vector3(Math.cos(ang) * rTop, yTop, Math.sin(ang) * rTop),
          new THREE.Vector3(Math.cos(ang) * rBot, yTop - H, Math.sin(ang) * rBot)
        ];
        Stage.viewRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), legMat));
      }
    });

    /* 最大断层：断口处一圈半透珊瑚警示环 */
    if (worst > 0) {
      const y = topY - worst * H + 0.004;
      const warn = new THREE.Mesh(
        new THREE.TorusGeometry(rad(layers[worst].v) + 0.05, 0.026, 8, 96),
        new THREE.MeshBasicMaterial({ color: 0xE11D48, transparent: true, opacity: 0.62, depthWrite: false })
      );
      warn.rotation.x = Math.PI / 2;
      warn.position.y = y;
      Stage.viewRoot.add(warn);
    }

    /* 方向性细部：塔身正前方一条翡翠光缝（沿锥面收分），让旋转有明确参照 */
    const seamMat = new THREE.LineBasicMaterial({ color: 0x0BD672, transparent: true, opacity: 0.55 });
    for (let i = 0; i < layers.length; i++) {
      const yTop = topY - i * H;
      const rT = rad(layers[i].v) * 1.004;
      const rB = rad(layers[i + 1] ? layers[i + 1].v : layers[i].v * 0.52) * 1.004;
      Stage.viewRoot.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, yTop, rT), new THREE.Vector3(0, yTop - H, rB)
        ]), seamMat));
    }

    /* 侧面观景塔：一条金属细杆 + 环形刻度 + 顶端信标，打破锥体的旋转对称 */
    const steel = new THREE.MeshPhysicalMaterial({ color: 0xBFCEE1, metalness: 0.55, roughness: 0.28, envMapIntensity: 0.7 });
    const mastX = rad(1) + 0.58;
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, topY - baseY + 0.55, 12),
      steel
    );
    mast.position.set(mastX, (baseY + topY + 0.55) / 2 - 0.1, -0.55);
    mast.castShadow = false;
    Stage.viewRoot.add(mast);
    for (let i = 0; i < 5; i++) {
      const y = baseY + 0.5 + i * ((topY - baseY) / 5);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 24),
        new THREE.MeshBasicMaterial({ color: 0xE8F0F9, transparent: true, opacity: 0.6, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(mastX, y, -0.55);
      Stage.viewRoot.add(ring);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x07C160 }));
    lamp.position.set(mastX, topY + 0.16, -0.55);
    Stage.viewRoot.add(lamp);

    /* 塔基柔和接触影 */
    const soft = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({ map: radialShadow(), transparent: true, opacity: 0.62, depthWrite: false })
    );
    soft.rotation.x = -Math.PI / 2;
    soft.position.y = 0.088;
    Stage.viewRoot.add(soft);

    /* 广场：一圈台阶 + 8 条放射刻度，收住塔基与城市地面的过渡 */
    for (let k = 1; k <= 2; k++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(3.9 + k * 0.42, 3.9 + k * 0.42, 0.04, 64),
        new THREE.MeshPhysicalMaterial({ color: 0xE9EFF7, roughness: 0.70, metalness: 0.05, envMapIntensity: 0.12 }));
      p.receiveShadow = true;
      /* 抬到台面之上，避免与陶瓷台面共面产生 z-fighting 细缝 */
      p.position.y = 0.093 + k * 0.003;
      Stage.viewRoot.add(p);
    }
    const tickMat = new THREE.LineBasicMaterial({ color: 0x9FB0C4, transparent: true, opacity: 0.35 });
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + Math.PI / 8;
      const pts = [new THREE.Vector3(Math.cos(a) * 4.2, 0.06, Math.sin(a) * 4.2),
                   new THREE.Vector3(Math.cos(a) * 7.6, 0.06, Math.sin(a) * 7.6)];
      Stage.viewRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), tickMat));
    }

    /* 塔基落座：一圈极淡接触影 + 金属裙边，收住底部 */
    const footR = rad(layers[layers.length - 1].v) + 0.20;
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(footR, footR + 0.04, 0.05, 6),
      new THREE.MeshPhysicalMaterial({ color: 0xB9C7D8, metalness: 0.55, roughness: 0.32, envMapIntensity: 0.8 })
    );
    foot.rotation.y = Math.PI / 6;
    foot.position.y = baseY - 0.02;
    foot.castShadow = true;
    Stage.viewRoot.add(foot);

    const seat = new THREE.Mesh(
      new THREE.RingGeometry(footR, footR + 0.62, 64),
      new THREE.MeshBasicMaterial({ color: 0x0F172A, transparent: true, opacity: 0.055, depthWrite: false })
    );
    seat.rotation.x = -Math.PI / 2;
    seat.position.y = baseY - 0.045;
    Stage.viewRoot.add(seat);


    /* ---------- 方位锚定结构：转动视角时必须有明确的参照物 ---------- */
    const anchorMat = new THREE.MeshPhysicalMaterial({
      color: 0xDEE7F3, metalness: 0.22, roughness: 0.52, envMapIntensity: 0.42
    });
    const anchorLine = new THREE.LineBasicMaterial({ color: 0x93A7BE, transparent: true, opacity: 0.42 });
    const aW = Math.PI * 0.74;                 // 剖面观测墙所在方位（约 133°）
    const wallR = rad(1) + 1.46;               // 墙面距塔轴
    const wallH = topY - baseY + 0.86;
    const wallG = new THREE.Group();
    wallG.position.set(Math.sin(aW) * wallR, 0, Math.cos(aW) * wallR);
    wallG.rotation.y = aW;                     // 局部 -z 指向塔心
    Stage.viewRoot.add(wallG);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.58, wallH, 0.05), anchorMat);
    wall.position.y = wallH / 2 + 0.012;          // 墙脚直接落在广场上，不悬空
    wallG.add(wall);

    /* 墙头翡翠标识条 + 墙脚金属鞋 + 中心细线，读作一块“剖面标尺板” */
    const wallCap = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.055, 0.075),
      new THREE.MeshBasicMaterial({ color: 0x07C160, transparent: true, opacity: 0.34 }));
    wallCap.position.set(0, wallH + 0.02, -0.01);
    wallG.add(wallCap);
    const wallShoe = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.10, 0.17), anchorMat);
    wallShoe.position.set(0, 0.05, 0);
    wallG.add(wallShoe);
    const wallSpine = new THREE.Mesh(new THREE.BoxGeometry(0.012, wallH - 0.18, 0.012),
      new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.34, depthWrite: false }));
    wallSpine.position.set(0, wallH / 2 + 0.02, -0.031);
    wallG.add(wallSpine);

    /* 墙面逐层刻度：横档 + 端头翡翠标点 + 层序短标 */
    for (let i = 0; i < layers.length; i++) {
      const y = topY - i * H;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.022, 0.012), anchorMat);
      bar.position.set(0, y, -0.032);
      wallG.add(bar);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8),
        new THREE.MeshBasicMaterial({ color: i === worst ? 0xE11D48 : i === layers.length - 1 ? 0x07C160 : 0x93A7BE }));
      dot.position.set(-0.66, y, -0.05);
      wallG.add(dot);
      const stub = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.02), anchorMat);
      stub.position.set(0.70, y, -0.035);
      wallG.add(stub);
    }

    /* 三根细撑：把墙与塔身连成一体，转动时能看出前后关系 */
    for (let k = 0; k < 3; k++) {
      const y = baseY + 0.62 + k * ((topY - baseY - 1.1) / 2);
      const t = (y - baseY) / (topY - baseY);
      const rw = rad(1) - t * (rad(1) - rad(layers[layers.length - 1].v));
      const len = wallR - rw - 0.06;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), anchorMat);
      strut.position.set(0, y, -(wallR - rw) / 2 - 0.02);
      wallG.add(strut);
    }

    /* 顶部进流槽：从对侧斜插进塔口，给出“上游”的方向感 */
    const aC = aW + Math.PI;
    const chuteR = rad(1) + 1.02;
    const chute = new THREE.Group();
    chute.position.set(Math.sin(aC) * chuteR, 0, Math.cos(aC) * chuteR);
    chute.rotation.y = aC;
    Stage.viewRoot.add(chute);

    const trough = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.05, 1.62), anchorMat);
    trough.position.set(0, topY + 0.28, -0.28);
    trough.rotation.x = 0.11;
    chute.add(trough);
    [-0.205, 0.205].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.10, 1.62), anchorMat);
      rail.position.set(x, topY + 0.33, -0.28);
      rail.rotation.x = 0.11;
      chute.add(rail);
    });
    const hopper = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.40, 0.50), anchorMat);
    hopper.position.set(0, topY + 0.50, 0.55);
    chute.add(hopper);
    const hopperLip = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.02, 0.42),
      new THREE.MeshBasicMaterial({ color: 0x07C160, transparent: true, opacity: 0.22 }));
    hopperLip.position.set(0, topY + 0.71, 0.55);
    chute.add(hopperLip);

    /* 底部泄流池：同方位落座，锥底一滴一滴汇走 */
    const basinR = footR + 0.66;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.38, 0.13, 6),
      new THREE.MeshPhysicalMaterial({ color: 0xC6D5E6, metalness: 0.5, roughness: 0.36, envMapIntensity: 0.55 }));
    basin.position.set(Math.sin(aC) * basinR, baseY - 0.03, Math.cos(aC) * basinR);
    basin.rotation.y = Math.PI / 6;
    Stage.viewRoot.add(basin);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24),
      new THREE.MeshBasicMaterial({ color: 0x0BAE62, transparent: true, opacity: 0.16, depthWrite: false }));
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(Math.sin(aC) * basinR, baseY + 0.04, Math.cos(aC) * basinR);
    Stage.viewRoot.add(puddle);
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.5), anchorMat);
    spout.position.set(Math.sin(aC) * (footR + 0.24), baseY + 0.01, Math.cos(aC) * (footR + 0.24));
    spout.rotation.y = aC;
    Stage.viewRoot.add(spout);

    /* 正前刻度：地面一条加长翡翠分缝，作为 000° 方位基准 */
    Stage.viewRoot.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.062, 4.4), new THREE.Vector3(0, 0.062, 10.6)
      ]), new THREE.LineBasicMaterial({ color: 0x0BAE62, transparent: true, opacity: 0.35 })));

    Stage.funnel = {
      layers: layers, H: H, gap: 0, worst: worst, drop: drop, rad: rad, topY: topY, baseY: baseY
    };


    /* ---------------- 流水：锥面细水流 + 顶盘蓄水 + 底部水花 ---------------- */
    const fRec = Stage.funnel;
    const rTop0 = rad(1);

    /* 细水流：贴在锥面上的窄条水幕，一条几何体搞定（不洗掉数据色） */
    const ribPos = [], ribUv = [];
    const rndR = mulberry(2647);
    for (let i = 0; i < layers.length; i++) {
      const yT = topY - i * H, yB = yT - H;
      const rT = rad(layers[i].v) * 1.016;
      const rB = rad(layers[i + 1] ? layers[i + 1].v : layers[i].v * 0.52) * 1.016;
      const n = 18;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + rndR() * 0.22;
        const wid = (0.010 + rndR() * 0.055) / Math.max(rT, 0.4);
        const v0 = rndR();
        [[a - wid, yT, rT, 1, v0], [a + wid, yT, rT, 1, v0 + 0.9],
         [a - wid, yB, rB, 0, v0], [a + wid, yB, rB, 0, v0 + 0.9]].forEach((p, j) => {
          const idx = [0, 1, 2, 0, 3, 2][j];
        });
        const quad = [
          [a - wid, yT, rT, 0, v0], [a + wid, yT, rT, 1, v0 + 0.9],
          [a + wid, yB, rB, 1, v0], [a - wid, yB, rB, 0, v0 + 0.9]
        ];
        const tris = [0, 3, 2, 0, 2, 1];
        tris.forEach((t) => {
          const q = quad[t];
          ribPos.push(Math.sin(q[0]) * q[2], q[1], Math.cos(q[0]) * q[2]);
          ribUv.push(q[3], q[4]);
        });
      }
    }
    const ribGeo = new THREE.BufferGeometry();
    ribGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribPos, 3));
    ribGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribUv, 2));
    const ribMat = new THREE.MeshBasicMaterial({
      map: flowSheet(), color: 0xE9FAFF, transparent: true, opacity: 0.55,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    ribMat.map.repeat.set(1, 1);
    Stage.waterMats.push(ribMat);
    const ribs = new THREE.Mesh(ribGeo, ribMat);
    Stage.viewRoot.add(ribs);
    fRec.ribs = ribs;

    /* 顶盘蓄水：水落在塔顶的浅池里，再沿锥面溢下；池沿一圈亮水线 */
    const poolR = rTop0 * 0.82;
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(poolR, 48),
      new THREE.MeshBasicMaterial({ color: 0x175E7C, side: THREE.DoubleSide })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = topY + 0.010;
    Stage.viewRoot.add(pool);
    fRec.pool = pool;

    /* 水纹：一层加法涟漪浮在池面上，缓慢旋流 */
    const swirl = new THREE.Mesh(
      new THREE.CircleGeometry(poolR * 0.98, 48),
      new THREE.MeshBasicMaterial({
        map: waterSwirl(), color: 0x9BE6FF, transparent: true, opacity: 0.55,
        depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      })
    );
    swirl.rotation.x = -Math.PI / 2;
    swirl.position.y = topY + 0.020;
    Stage.viewRoot.add(swirl);
    fRec.swirl = swirl;

    const poolRim = new THREE.Mesh(
      new THREE.TorusGeometry(poolR, 0.018, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xBFEFFF, transparent: true, opacity: 0.9, depthWrite: false })
    );
    poolRim.rotation.x = Math.PI / 2;
    poolRim.position.y = topY + 0.016;
    Stage.viewRoot.add(poolRim);

    const poolLight = new THREE.PointLight(0x6FE0FF, 0.5, 3.0, 2);
    poolLight.position.set(0, topY + 0.12, 0);
    Stage.viewRoot.add(poolLight);

    /* 水柱粒子：沿锥面螺旋下坠的亮点 */
    const NP = 300;
    const seeds = [];
    const rndW = mulberry(3737);
    for (let i = 0; i < NP; i++) {
      seeds.push({
        t: rndW(), sp: 0.05 + rndW() * 0.085,
        a: rndW() * Math.PI * 2, r: 0.82 + rndW() * 0.17
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.040, map: starDot(), color: 0xEAFBFF, transparent: true, opacity: 0.9,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    const flowPts = new THREE.Points(pGeo, pMat);
    flowPts.frustumCulled = false;
    Stage.viewRoot.add(flowPts);
    fRec.pts = flowPts;
    fRec.seeds = seeds;

    /* 底部水花：一圈脉动的水环 + 一片水汽 */
    const baseR = rad(layers[layers.length - 1].v);
    const splash = new THREE.Mesh(
      new THREE.RingGeometry(baseR * 0.55, baseR * 1.24, 40),
      new THREE.MeshBasicMaterial({
        color: 0x9FE8FF, transparent: true, opacity: 0.5,
        depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      })
    );
    splash.rotation.x = -Math.PI / 2;
    splash.position.y = baseY + 0.012;
    Stage.viewRoot.add(splash);
    fRec.splash = splash;

    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({
        map: radialShadow(), color: 0xBFE9FF, transparent: true, opacity: 0.20,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    mist.rotation.x = -Math.PI / 2;
    mist.position.y = baseY + 0.02;
    Stage.viewRoot.add(mist);
    fRec.mist = mist;

    const waterLight = new THREE.PointLight(0x63D8FF, 0.5, 7.5, 2);
    waterLight.position.set(0, baseY + 0.6, 0);
    Stage.viewRoot.add(waterLight);

    /* 艺术场景层：远景城市天际线，让塔身立在“城市背景”之前 */
    Stage.buildCity({
      seed: 1213, count: 56, r0: 48, r1: 64, h0: 2.2, h1: 6.2,
      a0: Math.PI * 0.58, a1: Math.PI * 1.42, pow: 1.5,
      base: -0.98, wMin: 1.8, wMax: 2.5, dMin: 1.8, dMax: 2.5, marks: 3, markH: 9.0, street: 9
    });
  };

  /* ---------------- 视图 C：宇宙象限（行星图谱 + 深空穹幕） ---------------- */
  Stage.buildC = function (list) {
    const rows = list.filter((v) => v.c5 != null && isFinite(v.c5));
    if (!rows.length) return;
    const maxView = Math.max.apply(null, list.map((v) => v.view));
    const maxInter = Math.max.apply(null, list.map((v) => v.inter).concat([1e-6]));
    const medC5 = T.median(list.map((v) => v.c5));
    const medInter = T.median(list.map((v) => v.inter));
    const W = 10.4, Hh = 7.0, D = 8.4;
    const p90i = T.pctile(list.map((x) => x.inter), 0.9) || maxInter || 1;
    const p90v = T.pctile(list.map((x) => x.view), 0.9);

    /* ① 深空穹幕：C 视图专属，把象限做成“舷窗里的宇宙” */
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(42, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshBasicMaterial({ map: spaceDome(), side: THREE.BackSide, fog: false })
    );
    Stage.viewRoot.add(dome);
    Stage.dome = dome;

    /* 深空观测台面：把浅色台面压成夜里的暗场，穹幕才不会像一堵蓝墙 */
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(96, 64),
      new THREE.MeshBasicMaterial({ color: 0x0A1626 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.105;
    Stage.viewRoot.add(floor);

    /* 台面网格：同心环 + 放射线，一整个 BufferGeometry，只吃一个 draw call */
    const gridPos = [];
    const ringPts = (r) => {
      const n = 72;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        gridPos.push(Math.cos(a0) * r, 0.108, Math.sin(a0) * r, Math.cos(a1) * r, 0.108, Math.sin(a1) * r);
      }
    };
    [4, 8, 12, 17, 23, 30, 40, 52, 66].forEach(ringPts);
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      gridPos.push(Math.cos(a) * 4, 0.108, Math.sin(a) * 4, Math.cos(a) * 66, 0.108, Math.sin(a) * 66);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPos, 3));
    Stage.viewRoot.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({
      color: 0x2E6B8C, transparent: true, opacity: 0.26
    })));

    /* ② 近处星尘：转视角才有视差的第二层星 */
    const NS = 460;
    const sp = new Float32Array(NS * 3);
    const rndS = mulberry(5150);
    for (let i = 0; i < NS; i++) {
      const u = rndS() * Math.PI * 2, v = Math.pow(rndS(), 0.6) * Math.PI * 0.5;
      const r = 24 + rndS() * 14;
      sp[i * 3] = Math.cos(u) * Math.sin(v + 0.18) * r;
      sp[i * 3 + 1] = Math.cos(Math.min(Math.PI * 0.52, v + 0.16)) * r * 0.9 + 1.2;
      sp[i * 3 + 2] = Math.sin(u) * Math.sin(v + 0.18) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({
      size: 0.16, map: starDot(), color: 0xDCEBFF, transparent: true, opacity: 0.85,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false
    }));
    stars.frustumCulled = false;
    Stage.viewRoot.add(stars);

    /* 星云：象限后方一片极淡的辉光，把星群从背景里托起来 */
    const neb = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 18),
      new THREE.MeshBasicMaterial({
        map: radialShadow(), color: 0x2E7FAF, transparent: true, opacity: 0.30,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false
      })
    );
    neb.position.set(0, Hh * 0.55, -D * 0.95);
    Stage.viewRoot.add(neb);

    /* ③ 象限骨架：冷青刻度框 + 两侧极淡玻璃象限面 */
    const gridMat = new THREE.LineBasicMaterial({ color: 0x7FD8FF, transparent: true, opacity: 0.22, fog: false });
    const box = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(W, Hh, D)),
      new THREE.LineBasicMaterial({ color: 0x9BE2FF, transparent: true, opacity: 0.30, fog: false })
    );
    box.position.y = Hh / 2 + 0.12;
    Stage.viewRoot.add(box);
    for (let i = 1; i <= 5; i++) {
      const y = Hh * i / 5 + 0.12;
      Stage.viewRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-W / 2, y, -D / 2), new THREE.Vector3(W / 2, y, -D / 2),
        new THREE.Vector3(W / 2, y, -D / 2), new THREE.Vector3(W / 2, y, D / 2),
        new THREE.Vector3(W / 2, y, D / 2), new THREE.Vector3(-W / 2, y, D / 2),
        new THREE.Vector3(-W / 2, y, D / 2), new THREE.Vector3(-W / 2, y, -D / 2)
      ]), gridMat));
    }
    /* 象限只留一圈细描边：语义还在，但不再是两块彩色卡片 */
    const quadPlane = (cx, cy, color) => {
      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(W / 2, Hh / 2)),
        new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.42, fog: false })
      );
      edge.position.set(cx, cy, 0);
      Stage.viewRoot.add(edge);
    };
    quadPlane(W / 4, Hh * 0.75 + 0.12, 0x2BD98B);
    quadPlane(-W / 4, Hh * 0.25 + 0.12, 0xE11D48);

    /* ④ 星体：地球=高完播高互动；火星=低留存预警；土星（带环）=爆款；月球=其余 */
    const PLAN = { earth: '地球', mars: '火星', moon: '月球', saturn: '土星' };
    const planetSheet = {};
    const planetMat = (kind) => {
      if (planetSheet[kind]) return planetSheet[kind];
      const tint = kind === 'saturn' ? 0xC8BCA4 : kind === 'earth' ? 0xA6BAC8
        : kind === 'mars' ? 0xB49A8C : 0x76818F;
      planetSheet[kind] = new THREE.MeshLambertMaterial({
        map: planetTexture(kind), color: tint
      });
      return planetSheet[kind];
    };
    const sphereGeo = new THREE.SphereGeometry(1, 26, 18);
    const dropPos = [];
    const ringPos = [];
    const rndC = mulberry(8899);

    rows.forEach((v) => {
      const x = Math.max(-W / 2 + 0.35, Math.min(W / 2 - 0.35, (v.c5 - medC5) * W * 3.2));
      const yy = (v.inter - medInter) / (Math.max(1e-6, p90i - medInter)) * Hh * 0.86 + Hh * 0.5;
      const y = Math.max(0.35, Math.min(Hh * 0.94, yy)) + 0.12;
      const z = (Math.log10(Math.max(1, v.view)) - 2) / (Math.log10(Math.max(10, maxView)) - 2) * (D - 1.4) - (D - 1.4) / 2;

      const hot = v.c5 >= medC5 && v.inter >= medInter;
      const cold = v.c5 < medC5 && v.inter < medInter;
      const boom = v.view >= p90v;
      const kind = boom ? 'saturn' : hot ? 'earth' : cold ? 'mars' : 'moon';
      const radius = (0.105 + Math.pow(v.view / maxView, 0.5) * 0.24) * (kind === 'saturn' ? 1.08 : 1);

      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.z = (rndC() - 0.5) * 0.55;          /* 轴倾角，一眼就不是贴纸 */
      grp.rotation.y = rndC() * Math.PI * 2;
      grp.userData.id = v.id;

      const ball = new THREE.Mesh(sphereGeo, planetMat(kind));
      ball.scale.setScalar(radius);
      ball.userData.id = v.id;
      grp.add(ball);

      /* 土星环：三段不同透明度，内外有缝，像真的环 */
      if (kind === 'saturn') {
        const ringMat = (o) => new THREE.MeshBasicMaterial({
          color: 0xF0DCAE, transparent: true, opacity: o,
          side: THREE.DoubleSide, depthWrite: false, fog: false
        });
        [[1.30, 1.60, 0.72], [1.68, 1.92, 0.46], [2.00, 2.14, 0.26]].forEach((rr) => {
          const r = new THREE.Mesh(new THREE.RingGeometry(radius * rr[0], radius * rr[1], 56), ringMat(rr[2]));
          r.rotation.x = Math.PI / 2;
          grp.add(r);
        });
      }

      /* 大气辉光：一层极淡的外壳，让星体“发光”而不是贴在背景上 */
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(1.10, 20, 14),
        new THREE.MeshBasicMaterial({
          color: kind === 'mars' ? 0xFF7A55 : kind === 'earth' ? 0x66C8FF : kind === 'saturn' ? 0xFFE2A8 : 0xCFE0F5,
          transparent: true, opacity: 0.05, depthWrite: false,
          blending: THREE.AdditiveBlending, fog: false
        })
      );
      halo.scale.setScalar(radius);
      grp.add(halo);

      Stage.viewRoot.add(grp);
      Stage.pickables.push(ball);
      Stage.sprites.push(grp);
      Stage.planets.push({ grp: grp, ball: ball, spin: 0.10 + rndC() * 0.22 });

      dropPos.push(x, y - radius, z, x, 0.09, z);
      ringPos.push({ x: x, z: z, color: hot ? 0x2BD98B : cold ? 0xE11D48 : 0x93C7F0, r: radius });
    });

    /* 落地垂线 + 地面环：把天体钉在象限里，不是飘着的装饰 */
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.Float32BufferAttribute(dropPos, 3));
    Stage.viewRoot.add(new THREE.LineSegments(dropGeo, new THREE.LineBasicMaterial({
      color: 0x6FC8F5, transparent: true, opacity: 0.20, fog: false
    })));
    ringPos.forEach((p) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.r * 0.95, p.r * 1.12, 26),
        new THREE.MeshBasicMaterial({
          color: p.color, transparent: true, opacity: 0.55, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.085, p.z);
      Stage.viewRoot.add(ring);
    });

    Stage.PLAN = PLAN;
  };

  /* ---------------- 拾取与聚焦 ---------------- */
  Stage.pick = function () {
    if (!Stage.raycaster) return;
    Stage.raycaster.setFromCamera(Stage.pointer, Stage.camera);
    const hits = Stage.raycaster.intersectObjects(Stage.pickables, false);
    if (hits.length) {
      const id = hits[0].object.userData.id;
      if (id) {
        Stage.focus(id);
        Stage.pickCb(id);
      }
    }
  };

  Stage.focus = function (id) {
    Stage.selId = id;
    const c = Stage.cols.filter((x) => x.id === id)[0];
    if (c) {
      const tgt = new THREE.Vector3(c.x, c.h * 0.55, c.z);
      const dir = Stage.camera.position.clone().sub(Stage.target).normalize();
      const pos = tgt.clone().add(dir.multiplyScalar(Math.max(7.4, 9.2 - c.h * 0.12)));
      pos.y = Math.max(pos.y, 3.0);
      Stage.tweenTo(pos, tgt, 1100);
      Stage.showRing(Stage.selRing, c, true);
      return;
    }
    const sph = Stage.sprites.filter((x) => x.userData.id === id)[0];
    if (sph) {
      const tgt = sph.position.clone();
      const pos = tgt.clone().add(new THREE.Vector3(3.6, 3.4, 7.4));
      Stage.tweenTo(pos, tgt, 1100);
    }
  };

  Stage.showRing = function (ring, c, on) {
    ring.visible = !!on;
    if (!on) return;
    ring.position.set(c.x, 0.10 + c.h + 0.055, c.z);
  };

  Stage.highlight = function (id) {
    Stage.selId = id;
    const c = Stage.cols.filter((x) => x.id === id)[0];
    if (c) Stage.showRing(Stage.selRing, c, true);
    else Stage.selRing.visible = false;
  };

  Stage.hoverHighlight = function (id) {
    const c = Stage.cols.filter((x) => x.id === id)[0];
    Stage.hoverRing.visible = !!c;
    if (c) Stage.showRing(Stage.hoverRing, c, true);
  };

  Stage.setPure = function (pure) {
    Stage.pure = pure;
    setTimeout(Stage.resize, 60);
  };

  /* ---------------- 渲染循环 ---------------- */
  Stage.loop = function () {
    const render = () => {
      requestAnimationFrame(render);
      if (!Stage.renderer) return;
      const dt = Math.min(0.06, Stage.clock.getDelta());
      const now = performance.now();

      if (Stage.tween) {
        const k = Math.min(1, (now - Stage.tween.start) / Stage.tween.dur);
        const e = easeInOut(k);
        Stage.camera.position.lerpVectors(Stage.tween.p0, Stage.tween.p1, e);
        Stage.target.lerpVectors(Stage.tween.t0, Stage.tween.t1, e);
        if (k >= 1) { Stage.tween = null; Stage.camWhy = 'tweenEnd'; Stage.syncCameraToSpherical(); }
      } else {
        if (Stage.dragging) Stage.lastInteract = now;
        const idle = now - Stage.lastInteract;
        if (idle > 8000) Stage.sph.theta += dt * 0.14;
        const off = new THREE.Vector3(
          Math.sin(Stage.sph.phi) * Math.sin(Stage.sph.theta),
          Math.cos(Stage.sph.phi),
          Math.sin(Stage.sph.phi) * Math.cos(Stage.sph.theta)
        ).multiplyScalar(Stage.sph.r);
        Stage.camera.position.lerp(Stage.target.clone().add(off), 0.075);
      }
      Stage.camera.lookAt(Stage.target);

      if (Stage.compassB && (Stage.frameN = (Stage.frameN || 0) + 1) % 4 === 0) {
        const deg = (((-Stage.sph.theta * 180 / Math.PI) % 360) + 360) % 360;
        Stage.compassB.textContent = ('00' + Math.round(deg)).slice(-3) + '°';
        if (Stage.compassI) Stage.compassI.style.transform = 'rotate(' + (Math.round(deg) - 90) + 'deg)';
      }

      if (Stage.dbg) {
        window.__dbg = {
          theta: +Stage.sph.theta.toFixed(3), phi: +Stage.sph.phi.toFixed(3),
          r: +Stage.sph.r.toFixed(2), drag: !!Stage.dragging, tween: !!Stage.tween,
          inits: Stage.initCount || 0, camWhy: Stage.camWhy || '', view: Stage.view,
          cx: +Stage.camera.position.x.toFixed(2), cy: +Stage.camera.position.y.toFixed(2),
          cz: +Stage.camera.position.z.toFixed(2)
        };
      }

      // 悬停检测
      if (Stage.hoverDirty && !Stage.dragging) {
        Stage.hoverDirty = false;
        Stage.raycaster.setFromCamera(Stage.pointer, Stage.camera);
        const hits = Stage.raycaster.intersectObjects(Stage.pickables, false);
        const id = hits.length ? hits[0].object.userData.id : null;
        if (id !== Stage.hoverId) {
          Stage.hoverId = id;
          Stage.hoverHighlight(id);
          Stage.hoverCb(id, Stage.hoverPoint);
        } else if (id) Stage.hoverCb(id, Stage.hoverPoint, true);
      }

      // 柱体微抬（悬停 / 选中）
      Stage.cols.forEach((c) => {
        const want = (c.id === Stage.hoverId || c.id === Stage.selId) ? 0.09 : 0;
        c.g.position.y += (want - c.g.position.y) * 0.14;
      });
      if (Stage.hoverRing.visible && Stage.hoverId) {
        const c = Stage.cols.filter((x) => x.id === Stage.hoverId)[0];
        if (c) Stage.hoverRing.position.y = 0.10 + c.h + 0.055 + c.g.position.y;
      }
      if (Stage.selRing.visible && Stage.selId) {
        const c = Stage.cols.filter((x) => x.id === Stage.selId)[0];
        if (c) Stage.selRing.position.y = 0.10 + c.h + 0.055 + c.g.position.y;
      }

      /* 灯光与动态：星体自转 / 航空灯呼吸 / 楼体亮窗缓脉 */
      if (Stage.planets.length && Stage.view === 'C') {
        for (let i = 0; i < Stage.planets.length; i++) Stage.planets[i].ball.rotation.y += dt * Stage.planets[i].spin;
        if (Stage.dome) Stage.dome.rotation.y += dt * 0.008;
      }
      if (Stage.beacons.length && Stage.view === 'A' && Stage.mats.beacon) {
        const bk = Math.sin(now / 640) * 0.5 + 0.5;
        Stage.mats.beacon.opacity = 0.2 + bk * 0.8;
      }
      if (Stage.litMats.length) {
        const sh = 0.16 + (Math.sin(now / 2600) * 0.5 + 0.5) * 0.10;
        for (let i = 0; i < Stage.litMats.length; i++) Stage.litMats[i].emissiveIntensity = sh;
      }

      /* 流水：粒子沿锥面螺旋下坠 + 水膜沿 V 方向滚动 + 水环脉动 */
      if (Stage.funnel && Stage.funnel.pts) {
        const f = Stage.funnel, arr = f.pts.geometry.attributes.position.array;
        const yTop = f.topY, yBot = f.baseY;
        const L = f.layers.length;
        for (let i = 0; i < f.seeds.length; i++) {
          const sd = f.seeds[i];
          sd.t += dt * sd.sp;
          if (sd.t > 1) sd.t -= 1;
          const y = yTop - sd.t * (yTop - yBot);
          const li = Math.min(L - 1, Math.floor(sd.t * L));
          const lr = Math.min(1, sd.t * L - li);
          const r0 = f.rad(f.layers[li].v);
          const r1 = f.rad(f.layers[Math.min(li + 1, L - 1)].v);
          const r = (r0 * (1 - lr) + r1 * lr) * sd.r * 0.985;
          const ang = sd.a + sd.t * 3.6;
          arr[i * 3] = Math.sin(ang) * r;
          arr[i * 3 + 1] = y;
          arr[i * 3 + 2] = Math.cos(ang) * r;
        }
        f.pts.geometry.attributes.position.needsUpdate = true;
        if (Stage.mats.flow) {
          Stage.mats.flow.offset.y -= dt * 0.62;
          if (Stage.mats.flow.offset.y < -1) Stage.mats.flow.offset.y += 1;
        }
        if (Stage.mats.swirl && f.swirl) {
          Stage.mats.swirl.rotation -= dt * 0.22;
          f.swirl.material.opacity = 0.78 + Math.sin(now / 900) * 0.10;
        }
        if (f.splash) {
          const k = 0.72 + (Math.sin(now / 950) * 0.5 + 0.5) * 0.34;
          f.splash.scale.setScalar(k);
          f.splash.material.opacity = 0.52 - (k - 0.72) * 0.55;
        }
        if (f.mist) f.mist.material.opacity = 0.16 + (Math.sin(now / 1500) * 0.5 + 0.5) * 0.12;
      }

      // C 视图球体轻微呼吸
      Stage.sprites.forEach((s, i) => {
        if (s.isMesh) {
          const base = s.userData.baseScale || (s.userData.baseScale = s.scale.x);
          const k = 1 + Math.sin(now / 1400 + i) * 0.012;
          s.scale.setScalar(base * k);
        }
      });

      // 投影标签
      if (Stage.labelEls && Stage.labelEls.length) {
        Stage.labelEls.forEach((L) => {
          const v = L.pos.clone().project(Stage.camera);
          const x = (v.x * 0.5 + 0.5) * Stage.w;
          const y = (-v.y * 0.5 + 0.5) * Stage.h;
          L.el.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0) translate(' + (L.align === 'right' ? '-100%' : '0') + ',-50%)';
        });
      }

      Stage.renderer.render(Stage.scene, Stage.camera);
    };
    render();
  };

  Stage.clearLabels = function () { Stage.labelEls = []; };

  Stage.bindLabels = function (els, view) {
    Stage.labelEls = [];
    if (!els || !els.length) return;
    if (view === 'B' && Stage.funnel) {
      const f = Stage.funnel;
      els.forEach((el, i) => {
        if (!f.layers[i]) return;
        const topY = (typeof f.topY === 'number' ? f.topY : 0.16 + f.layers.length * (f.H + f.gap) - f.gap);
        const y = topY - i * (f.H + f.gap) - f.H / 2;
        Stage.labelEls.push({ el: el, pos: new THREE.Vector3(3.15, y, 0), align: 'left' });
      });
    } else if (view === 'C') {
      const W = 10.4, Hh = 7.0, D = 8.4;
      const anchors = [
        new THREE.Vector3(W / 2 + 0.9, Hh + 0.3, -D / 2),
        new THREE.Vector3(-W / 2 - 0.9, 0.3, -D / 2)
      ];
      els.forEach((el, i) => {
        if (!anchors[i]) return;
        Stage.labelEls.push({ el: el, pos: anchors[i], align: i === 0 ? 'left' : 'right' });
      });
    }
  };

  Stage.projectPoint = function (x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(Stage.camera);
    return { x: (v.x * 0.5 + 0.5) * Stage.w, y: (-v.y * 0.5 + 0.5) * Stage.h, z: v.z };
  };

  window.Stage = Stage;
})();
