import { edges } from "./quads.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mesh, V, tint } from "./geometry.js";
export const $ = (s) => document.querySelector(s),
  stage = $("#stage"),
  view = $("#view");
export function viewport(app) {
  const renderer = new T.WebGLRenderer({
    canvas: stage,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    persp = new T.PerspectiveCamera(38, 1, 0.001, 1e5),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 1e5);
  persp.position.set(0, 0, 4);
  let camera = persp;
  const controls = new OrbitControls(camera, stage);
  controls.mouseButtons = { LEFT: null, MIDDLE: T.MOUSE.ROTATE, RIGHT: null };
  controls.enableDamping = false;
  const gizmo = new TransformControls(camera, stage),
    helper = gizmo.getHelper();
  gizmo.setSize(0.8);
  const grid = new T.GridHelper(24, 48, 0x666666, 0x494949),
    axes = new T.AxesHelper(2);
  const floor = new T.Mesh(
    new T.PlaneGeometry(100, 100),
    new T.MeshStandardMaterial({ color: 0x444444 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.02;
  grid.position.y = -1.01;
  const lights = new T.Group();
  for (let pos of [
    [-4, 6, 4],
    [4, 1, 3],
    [1, 3, -5],
  ]) {
    let l = new T.DirectionalLight();
    l.position.set(...pos);
    lights.add(l);
  }
  const env = new T.PMREMGenerator(renderer).fromScene(
    new RoomEnvironment(),
  ).texture;
  scene.add(
    grid,
    axes,
    floor,
    lights,
    helper,
    new T.HemisphereLight(0xfff8f0, 0x736c69, 1),
  );
  let planes = [0, 1, 2].map((i) => {
    let p = new T.Mesh(
      new T.PlaneGeometry(3, 3),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.12,
        color: [0xf08375, 0xa3cc84, 0x75a6ce][i],
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    p.matrixAutoUpdate = false;
    scene.add(p);
    return p;
  });
  let objects = [],
    ray = new T.Raycaster(),
    outline = new T.Box3Helper(new T.Box3(), 0xe9b889);
  ray.firstHitOnly = true;
  scene.add(outline);
  let w, h;
  function resize(
    width = view.clientWidth,
    height = view.clientHeight,
    pixel = app.pref.pixel,
  ) {
    w = width;
    h = height;
    renderer.setPixelRatio(pixel);
    renderer.setSize(w, h, false);
    persp.aspect = w / h;
    ortho.left = -w / h;
    ortho.right = w / h;
    persp.updateProjectionMatrix();
    ortho.updateProjectionMatrix();
  }
  new ResizeObserver(() => resize()).observe(view);
  resize();
  function orient(pos) {
    let distance = controls.getDistance() || 4;
    camera.position
      .copy(controls.target)
      .add(new V(...pos).normalize().multiplyScalar(distance));
    controls.update();
  }
  function frame(all = false) {
    let box = new T.Box3();
    objects
      .filter((o) => (all ? o.visible : app.sel.includes(o.d.id)))
      .forEach((o) => box.expandByObject(o));
    if (box.isEmpty()) return;
    let size = box.getSize(new V()),
      r = Math.max(size.x, size.y, size.z) * 0.82;
    let dir = camera.position.clone().sub(controls.target).normalize();
    box.getCenter(controls.target);
    camera.position
      .copy(controls.target)
      .addScaledVector(dir, r * 2.35 * Math.max(1, h / w));
    ortho.zoom = Math.min(1, w / h) / (r * 0.8);
    resize();
    controls.update();
  }
  function refresh(id) {
    let o = objects.find((x) => x.d.id === id);
    if (!o) return rebuild();
    let g = o.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.boundsTree.refit();
    tint(o);
  }
  function rebuild() {
    for (let o of objects) {
      scene.remove(o);
      if (o.cage) {
        o.cage.geometry.dispose();
        o.cage.material.dispose();
      }
      o.geometry.dispose();
      o.material.dispose();
    }
    objects = app.doc.objects.map((d) => mesh(d));
    scene.add(...objects);
    sync();
  }
  function sync() {
    let s = app.doc.settings;
    if (camera !== (s.ortho ? ortho : persp)) {
      let old = camera;
      camera = s.ortho ? ortho : persp;
      camera.position.copy(old.position);
      camera.quaternion.copy(old.quaternion);
      let tan = Math.tan((persp.fov * Math.PI) / 360);
      if (s.ortho) ortho.zoom = 1 / (controls.getDistance() * tan);
      else
        camera.position
          .sub(controls.target)
          .setLength(1 / (ortho.zoom * tan))
          .add(controls.target);
      controls.object = camera;
      gizmo.camera = camera;
      controls.update();
      resize();
    }
    persp.fov = s.fov;
    persp.updateProjectionMatrix();
    grid.visible = s.grid;
    axes.visible = s.axes;
    floor.visible = s.floor;
    renderer.setClearColor(s.bg, s.transparent ? 0 : 1);
    stage.style.background = s.bg;
    lights.rotation.y = s.rotation;
    lights.children.forEach((l, i) => {
      l.intensity = s.lights[i];
      l.color.set(s.colors[i]);
    });
    scene.environment = s.shade === "Material" ? env : null;
    scene.environmentIntensity = s.environment;
    for (let o of objects) {
      let d = o.d;
      o.visible = d.visible;
      if ((s.shade === "MatCap") !== !!o.material.isMeshMatcapMaterial) {
        o.material.dispose();
        o.material =
          s.shade === "MatCap"
            ? new T.MeshMatcapMaterial({
                vertexColors: true,
                side: T.DoubleSide,
              })
            : new T.MeshStandardMaterial({
                vertexColors: true,
                side: T.DoubleSide,
              });
      }
      let m = o.material;
      m.color.set(d.color);
      m.wireframe = s.wire && !d.q;
      if (s.wire && d.q && !o.cage) {
        const g = new T.BufferGeometry();
        g.setAttribute("position", o.geometry.attributes.position);
        g.setIndex(new T.BufferAttribute(edges(d.q), 1));
        o.cage = new T.LineSegments(
          g,
          new T.LineBasicMaterial({
            color: 0x25221e,
            transparent: true,
            opacity: 0.72,
          }),
        );
        o.cage.frustumCulled = false;
        o.add(o.cage);
      }
      if (o.cage) o.cage.visible = s.wire;
      m.polygonOffset = !!(s.wire && d.q);
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
      m.transparent = d.opacity < 1;
      m.opacity = d.opacity;
      if (m.isMeshStandardMaterial) {
        m.roughness = d.roughness;
        m.metalness = d.metalness;
        m.emissive.set(d.emissive);
      } else {
        m.matcap = app.matcap || null;
        m.needsUpdate = true;
      }
    }
    let o = active();
    planes.forEach((plane, i) => {
      plane.visible = !!(
        o &&
        app.brush.planes &&
        app.brush["XYZ"[i]] &&
        ["Sculpt", "Paint"].includes(app.space)
      );
      if (plane.visible) {
        o.updateMatrixWorld();
        plane.matrix.identity();
        if (app.brush.local) plane.matrix.copy(o.matrixWorld);
        plane.matrix.multiply(
          i === 0
            ? new T.Matrix4().makeRotationY(Math.PI / 2)
            : new T.Matrix4().makeRotationX(i === 1 ? Math.PI / 2 : 0),
        );
        plane.matrixWorldNeedsUpdate = true;
      }
    });
    if (
      o?.visible &&
      !o.d.locked &&
      app.space === "Build" &&
      ["Translate", "Rotate", "Scale"].includes(app.tool)
    ) {
      gizmo.attach(o);
      gizmo.setMode(app.tool.toLowerCase());
      gizmo.setSpace(app.pref.local ? "local" : "world");
      let snap = app.pref.snap || null;
      gizmo.setTranslationSnap(snap);
      gizmo.setScaleSnap(snap);
      gizmo.setRotationSnap(snap ? Math.PI / 12 : null);
    } else gizmo.detach();
  }
  function active() {
    return objects.find((o) => o.d.id === app.sel.at(-1));
  }
  function hit(x, y, list = objects.filter((o) => o.visible)) {
    let b = stage.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (x - b.left)) / b.width - 1,
        1 - (2 * (y - b.top)) / b.height,
      ),
      camera,
    );
    let a = ray.intersectObjects(list, false)[0];
    if (a)
      a.axis = (a.normal || a.face.normal)
        .clone()
        .applyNormalMatrix(
          new T.Matrix3().getNormalMatrix(a.object.matrixWorld),
        );
    return a;
  }
  function units(point) {
    return camera === ortho
      ? 2 / (ortho.zoom * h)
      : (2 *
          Math.abs(point.clone().applyMatrix4(camera.matrixWorldInverse).z) *
          Math.tan((camera.fov * Math.PI) / 360)) /
          h;
  }
  function project(p) {
    let v = p.clone().project(camera);
    return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2];
  }
  let axis = $("#axis"),
    ctx = axis.getContext("2d"),
    tips = [];
  axis.onclick = (e) => {
    let b = axis.getBoundingClientRect(),
      t = tips
        .slice()
        .reverse()
        .find(
          (t) =>
            Math.hypot(
              t.x - ((e.clientX - b.left) * 200) / b.width,
              t.y - ((e.clientY - b.top) * 200) / b.height,
            ) < 22,
        );
    if (t) orient(t.dir);
  };
  function drawAxis() {
    ctx.clearRect(0, 0, 200, 200);
    tips = Array.from({ length: 6 }, (_, i) => {
      let dir = new V().setComponent(i % 3, i < 3 ? 1 : -1),
        v = dir.clone().applyQuaternion(camera.quaternion.clone().invert());
      return {
        dir: dir.toArray(),
        x: 100 + v.x * 72,
        y: 100 - v.y * 72,
        z: v.z,
        i,
      };
    }).sort((a, b) => a.z - b.z);
    for (let { x, y, i } of tips) {
      ctx.strokeStyle = ctx.fillStyle = ["#ed9386", "#a4cf91", "#87b5e2"][
        i % 3
      ];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(100, 100);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, i < 3 ? 18 : 10, 0, Math.PI * 2);
      if (i < 3) ctx.fill();
      else ctx.stroke();
      if (i < 3) {
        ctx.font = "bold 22px Arial";
        ctx.fillStyle = "#222";
        ctx.fillText("XYZ"[i], x - 7, y + 8);
      }
    }
  }
  let time = performance.now(),
    count = 0;
  renderer.setAnimationLoop((now) => {
    controls.autoRotate = app.spin;
    controls.update();
    outline.visible = app.space === "Build" && !!active()?.visible;
    if (outline.visible) outline.box.setFromObject(active());
    renderer.render(scene, camera);
    drawAxis();
    count++;
    if (now - time > 900) {
      app.status?.(Math.round((count * 1000) / (now - time)));
      time = now;
      count = 0;
    }
  });
  function capture(width, height, format) {
    planes.forEach((x) => (x.visible = false));
    let old = [helper.visible, grid.visible, axes.visible, outline.visible];
    helper.visible = grid.visible = axes.visible = outline.visible = false;
    try {
      resize(width, height, 1);
      renderer.render(scene, camera);
      return stage.toDataURL("image/" + format, 0.96);
    } finally {
      [helper.visible, grid.visible, axes.visible, outline.visible] = old;
      resize();
      sync();
    }
  }
  return {
    refresh,
    rebuild,
    sync,
    frame,
    hit,
    orient,
    active,
    units,
    project,
    controls,
    gizmo,
    resize,
    capture,
    get camera() {
      return camera;
    },
    get objects() {
      return objects;
    },
  };
}
