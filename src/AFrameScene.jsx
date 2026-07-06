// src/AFrameScene.jsx
import "aframe";
import { useMemo, useEffect } from "react";

/* ---------------------- TWEAKS ---------------------- */
const CFG = {
  ground: { size: 100, color: "#7ac77b" },

  models: {
    pine: {
      src: "/models/pine.glb",
      scale: 300,
      variation: 0.16,
      footprint: 1.2,
    },
    tree: {
      src: "/models/tree.glb",
      scale: 2,
      variation: 0.12,
      footprint: 1.3,
    },
  },

  forest: {
    center: [-2, -4],
    clearingRadius: 10,
    ringMin: 10,
    ringMax: 30,
    spacing: 3.0,
    count: 200,
    pineRatio: 0.35,
    maxAttemptsPerTree: 80,
  },

  grass: {
    count: 2000000, // ⚠️ très lourd; baisse à 40000–100000 si besoin
    areaWidth: 100,
    areaHeight: 100,
    color: "#3caf6c",
    minHeight: 0.5,
    maxHeight: 1.6,
    minWidth: 0.04,
    maxWidth: 0.09,
    centerX: -2,
    centerZ: -4,
    avoidRadius: 0,
    jitterTilt: 14,
    seed: 73,
  },

  interactDistance: 5,
  rim: { color: "#ffd54f", power: 1.25, strength: 1.3 },

  hold: {
    // apparence de la hache affichée "dans la main"
    pos: { x: 0.52, y: -0.45, z: -1.35 },
    rot: { x: -22, y: -15, z: -28 },
    scale: 0.14,
    dropForward: 1.6,
  },
};

/* ---------------------- Utils ---------------------- */
const toScale = (s) => `${s} ${s} ${s}`;
const sampleAnnulus = (r0, r1) => {
  const u = Math.random();
  const r = Math.sqrt(r0 * r0 + u * (r1 * r1 - r0 * r0));
  const a = Math.random() * Math.PI * 2;
  return [r * Math.cos(a), r * Math.sin(a)];
};

/* ---------------------- Charge troika-text si absent (accents) ---------------------- */
(function ensureTroika() {
  if (typeof window === "undefined" || !window.AFRAME) return;
  if (window.AFRAME.components && window.AFRAME.components["troika-text"])
    return;
  const s = document.createElement("script");
  s.src = "https://unpkg.com/aframe-troika-text/dist/aframe-troika-text.min.js";
  s.async = true;
  document.head.appendChild(s);
})();

/* ---------------------- triangle-grass ---------------------- */
if (typeof AFRAME !== "undefined" && !AFRAME.components["triangle-grass"]) {
  AFRAME.registerComponent("triangle-grass", {
    schema: {
      count: { type: "int", default: CFG.grass.count },
      areaWidth: { type: "number", default: CFG.grass.areaWidth },
      areaHeight: { type: "number", default: CFG.grass.areaHeight },
      color: { type: "color", default: CFG.grass.color },
      minHeight: { type: "number", default: CFG.grass.minHeight },
      maxHeight: { type: "number", default: CFG.grass.maxHeight },
      minWidth: { type: "number", default: CFG.grass.minWidth },
      maxWidth: { type: "number", default: CFG.grass.maxWidth },
      centerX: { type: "number", default: CFG.grass.centerX },
      centerZ: { type: "number", default: CFG.grass.centerZ },
      avoidRadius: { type: "number", default: CFG.grass.avoidRadius },
      jitterTilt: { type: "number", default: CFG.grass.jitterTilt },
      seed: { type: "int", default: CFG.grass.seed },
    },
    init() {
      const THREE = AFRAME.THREE,
        d = this.data;
      let t = d.seed >>> 0;
      const rng = d.seed
        ? () => {
            t += 0x6d2b79f5;
            let r = Math.imul(t ^ (t >>> 15), 1 | t);
            r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
            return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
          }
        : Math.random;

      const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geom.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(d.color),
        roughness: 1,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.InstancedMesh(geom, mat, d.count);
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      const dummy = new THREE.Object3D();
      const halfW = d.areaWidth / 2,
        halfH = d.areaHeight / 2;

      let i = 0,
        attempts = 0,
        maxAttempts = d.count * 6;
      while (i < d.count && attempts < maxAttempts) {
        attempts++;
        const x = rng() * d.areaWidth - halfW;
        const z = rng() * d.areaHeight - halfH;
        const dx = x - d.centerX,
          dz = z - d.centerZ;
        if (dx * dx + dz * dz < d.avoidRadius * d.avoidRadius) continue;

        const h = d.minHeight + rng() * (d.maxHeight - d.minHeight);
        const w = d.minWidth + rng() * (d.maxWidth - d.minWidth);
        const yaw = rng() * Math.PI * 2;
        const tiltX = ((rng() - 0.5) * d.jitterTilt * Math.PI) / 180;
        const tiltZ = ((rng() - 0.5) * d.jitterTilt * Math.PI) / 180;

        dummy.position.set(x, 0, z);
        dummy.rotation.set(tiltX, yaw, tiltZ);
        dummy.scale.set(w, h, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        if (mesh.setColorAt) {
          const base = new THREE.Color(d.color);
          const f = 0.9 + rng() * 0.2;
          mesh.setColorAt(i, base.clone().multiplyScalar(f));
        }
        i++;
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.mesh = mesh;
      this.el.setObject3D("mesh", mesh);
    },
    remove() {
      if (!this.mesh) return;
      this.el.removeObject3D("mesh");
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.mesh = null;
    },
  });
}

/* ---------------------- rim-outline (fresnel) ---------------------- */
if (typeof AFRAME !== "undefined" && !AFRAME.components["rim-outline"]) {
  AFRAME.registerComponent("rim-outline", {
    schema: {
      color: { type: "color", default: CFG.rim.color },
      power: { type: "number", default: CFG.rim.power },
      strength: { type: "number", default: CFG.rim.strength },
      enabled: { type: "boolean", default: false },
    },
    init() {
      this.clone = null;
      this._on = () => {
        this.data.enabled = true;
        if (this.clone) this.clone.visible = true;
      };
      this._off = () => {
        this.data.enabled = false;
        if (this.clone) this.clone.visible = false;
      };
      this._make = this._make.bind(this);
      this.el.addEventListener("model-loaded", this._make);
      this.el.addEventListener("rim-on", this._on);
      this.el.addEventListener("rim-off", this._off);
    },
    remove() {
      this.el.removeEventListener("model-loaded", this._make);
      this.el.removeEventListener("rim-on", this._on);
      this.el.removeEventListener("rim-off", this._off);
      if (this.clone) {
        this.el.removeObject3D("rim");
        this.clone.traverse(
          (n) => n.isMesh && n.material && n.material.dispose()
        );
        this.clone = null;
      }
    },
    _make() {
      const THREE = AFRAME.THREE;
      const src = this.el.getObject3D("mesh");
      if (!src) return;

      const uniforms = {
        uColor: { value: new THREE.Color(this.data.color) },
        uPower: { value: this.data.power },
        uStrength: { value: this.data.strength },
      };
      const vtx = `
        varying vec3 vNormal; varying vec3 vView;
        void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0);
          vNormal = normalize(normalMatrix*normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix*mv; }
      `;
      const frag = `
        varying vec3 vNormal; varying vec3 vView;
        uniform vec3 uColor; uniform float uPower; uniform float uStrength;
        void main(){
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), uPower);
          gl_FragColor = vec4(uColor, rim * uStrength);
        }
      `;
      const makeMat = () =>
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: vtx,
          fragmentShader: frag,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthTest: true,
          depthWrite: false,
        });

      const clone = src.clone(true);
      clone.traverse((n) => {
        if (n.isMesh) n.material = makeMat();
      });
      clone.visible = !!this.data.enabled;
      clone.renderOrder = 999;
      this.clone = clone;
      this.el.setObject3D("rim", clone);
    },
  });
}

/* ---------------------- aim-highlight ---------------------- */
if (typeof AFRAME !== "undefined" && !AFRAME.components["aim-highlight"]) {
  AFRAME.registerComponent("aim-highlight", {
    schema: { threshold: { type: "number", default: CFG.interactDistance } },
    init() {
      this.aiming = false;
      this.v1 = new AFRAME.THREE.Vector3();
      this.v2 = new AFRAME.THREE.Vector3();
      this.onAim = () => {
        this.aiming = true;
      };
      this.onAimCleared = () => {
        this.aiming = false;
        this.el.emit("rim-off");
        this.el.emit("can-pick", { ok: false });
      };
      this.el.addEventListener("raycaster-intersected", this.onAim);
      this.el.addEventListener(
        "raycaster-intersected-cleared",
        this.onAimCleared
      );
    },
    tick() {
      if (!this.aiming) return;
      const camEl = this.el.sceneEl.camera && this.el.sceneEl.camera.el;
      if (!camEl) return;
      this.el.object3D.getWorldPosition(this.v1);
      camEl.object3D.getWorldPosition(this.v2);
      const d = this.v1.distanceTo(this.v2);
      const ok = d <= this.data.threshold;
      this.el.emit(ok ? "rim-on" : "rim-off");
      this.el.emit("can-pick", { ok });
    },
  });
}

/* ---------------------- pickup-able (simple & fiable) ---------------------- */
if (typeof AFRAME !== "undefined" && !AFRAME.components["pickup-able"]) {
  AFRAME.registerComponent("pickup-able", {
    schema: {
      heldId: { type: "string", default: "heldAxe" }, // id du doublon dans la caméra
      dropForward: { type: "number", default: CFG.hold.dropForward },
    },
    init() {
      this.heldState = false;
      this.canPick = false;

      this.orig = {
        pos: this.el.getAttribute("position"),
        rot: this.el.getAttribute("rotation"),
        scale: this.el.getAttribute("scale"),
        classes: this.el.getAttribute("class") || "",
      };
      this.prompt = null;

      this.onCanPick = (e) => {
        this.canPick = !!(e && e.detail && e.detail.ok);
        this.updatePrompt();
      };
      this.el.addEventListener("can-pick", this.onCanPick);

      this.onKeyDown = (e) => {
        if ((e.key === "e" || e.key === "E") && !this.heldState && this.canPick)
          this.pick();
        else if ((e.key === "a" || e.key === "A") && this.heldState)
          this.drop();
      };
      window.addEventListener("keydown", this.onKeyDown);

      const scene = this.el.sceneEl;
      const fetchPrompt = () => {
        this.prompt = scene.querySelector("#usePrompt");
        this.updatePrompt();
      };
      if (scene.hasLoaded) fetchPrompt();
      else scene.addEventListener("loaded", fetchPrompt);
    },
    remove() {
      this.el.removeEventListener("can-pick", this.onCanPick);
      window.removeEventListener("keydown", this.onKeyDown);
    },
    updatePrompt() {
      if (!this.prompt) return;
      if (this.heldState) {
        this.prompt.setAttribute("visible", true);
        this.prompt.setAttribute(
          "troika-text",
          "value: A — Lâcher; fontSize: 0.12; color: #ffffff; maxWidth: 2.2; textAlign: center; anchor: center; font: https://fonts.gstatic.com/s/nunito/v25/XRXV3I6Li01BKofINeaE.ttf"
        );
      } else {
        const show = this.canPick;
        this.prompt.setAttribute("visible", show);
        if (show) {
          this.prompt.setAttribute(
            "troika-text",
            "value: E — Prendre; fontSize: 0.12; color: #ffffff; maxWidth: 2.2; textAlign: center; anchor: center; font: https://fonts.gstatic.com/s/nunito/v25/XRXV3I6Li01BKofINeaE.ttf"
          );
        } else {
          this.prompt.removeAttribute("troika-text");
        }
      }
      this.prompt.setAttribute("hud-text", "");
    },
    pick() {
      const scene = this.el.sceneEl;
      const held = scene && scene.querySelector("#" + this.data.heldId);
      if (held) held.setAttribute("visible", true);
      this.el.setAttribute("visible", false);

      const cls = (this.orig.classes || "")
        .replace(/\binteract\b/g, "")
        .replace(/\bclickable\b/g, "")
        .trim();
      this.el.setAttribute("class", cls);

      this.el.emit("rim-off");
      this.heldState = true;
      this.updatePrompt();
    },
    drop() {
      const THREE = AFRAME.THREE;
      const scene = this.el.sceneEl;
      const camEl = scene.camera && scene.camera.el;
      if (!camEl) return;

      // 1) Cacher la version “en main”
      const held = scene.querySelector("#" + this.data.heldId);
      if (held) held.setAttribute("visible", false);

      // 2) Reparenter sous la scène (coordonnées monde)
      if (this.el.parentElement !== scene) scene.appendChild(this.el);

      // 3) Attendre une frame pour que le reparent soit effectif
      requestAnimationFrame(() => {
        const camObj = camEl.object3D;

        // --- Monde: position + orientation ---
        const eye = new THREE.Vector3();
        camObj.getWorldPosition(eye);

        const worldQ = new THREE.Quaternion();
        camObj.getWorldQuaternion(worldQ);

        const forward = new THREE.Vector3(0, 0, -1)
          .applyQuaternion(worldQ)
          .normalize();
        const ahead = eye
          .clone()
          .add(forward.multiplyScalar(this.data.dropForward));

        // 4) Appliquer via object3D (monde)
        const obj = this.el.object3D;
        obj.position.set(ahead.x, 0.02, ahead.z);

        // Yaw monde depuis la quaternion
        const euler = new THREE.Euler().setFromQuaternion(worldQ, "YXZ");
        const yawRad = euler.y - THREE.MathUtils.degToRad(20);
        obj.rotation.set(0, yawRad, 0);

        // Échelle d’origine
        const s = this.orig.scale || { x: 1, y: 1, z: 1 };
        obj.scale.set(s.x ?? s, s.y ?? s, s.z ?? s);

        // Visible + re-ciblable
        this.el.setAttribute("visible", true);
        this.el.setAttribute(
          "class",
          `${this.orig.classes || ""} interact clickable`.trim()
        );

        this.heldState = false;
        this.updatePrompt();
      });
    },
  });
}

/* ---------------------- HUD-TEXT (overlay) ---------------------- */
if (typeof AFRAME !== "undefined" && !AFRAME.components["hud-text"]) {
  AFRAME.registerComponent("hud-text", {
    apply() {
      const root = this.el.object3D;
      root.traverse?.((n) => {
        if (n.material) {
          n.material.depthTest = false;
          n.material.transparent = true;
          n.renderOrder = 10000;
          n.material.needsUpdate = true;
        }
      });
    },
    init() {
      this.apply = this.apply.bind(this);
      this.el.addEventListener("object3dset", this.apply);
      this.el.addEventListener("loaded", this.apply);
    },
    remove() {
      this.el.removeEventListener("object3dset", this.apply);
      this.el.removeEventListener("loaded", this.apply);
    },
  });
}

/* ---------------------- Forêt ---------------------- */
const Forest = ({
  center = CFG.forest.center,
  clearingRadius = CFG.forest.clearingRadius,
  ringMin = CFG.forest.ringMin,
  ringMax = CFG.forest.ringMax,
  spacing = CFG.forest.spacing,
  count = CFG.forest.count,
  pineRatio = CFG.forest.pineRatio,
  pine = CFG.models.pine,
  tree = CFG.models.tree,
  maxAttemptsPerTree = CFG.forest.maxAttemptsPerTree,
}) => {
  const [cx, cz] = center;

  const items = useMemo(() => {
    const placed = [];
    let placedCount = 0,
      attempts = 0,
      maxAttempts = count * maxAttemptsPerTree;

    while (placedCount < count && attempts < maxAttempts) {
      attempts++;
      const isPine = Math.random() < pineRatio;
      const specie = isPine ? "pine" : "tree";
      const m = isPine ? pine : tree;

      const v = 1 + (Math.random() * 2 - 1) * (m.variation ?? 0.0);
      const worldScale = m.scale * v;
      const radius = m.footprint * v;

      const r0 = Math.max(ringMin, clearingRadius + radius);
      const [dx, dz] = sampleAnnulus(r0, ringMax);
      const x = cx + dx,
        z = cz + dz;

      let ok = true;
      for (let j = 0; j < placed.length; j++) {
        const p = placed[j];
        const minDist = p.r + radius + spacing;
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < minDist * minDist) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      placed.push({
        x,
        z,
        r: radius,
        rotY: Math.floor(Math.random() * 360),
        modelKey: specie,
        scale: worldScale,
      });
      placedCount++;
    }

    return placed.map((p, idx) => ({
      key: idx,
      pos: `${p.x.toFixed(2)} 0 ${p.z.toFixed(2)}`,
      rot: `0 ${p.rotY} 0`,
      model: p.modelKey,
      scale: p.scale,
      radius: p.r,
    }));
  }, [cx, cz, clearingRadius, ringMin, ringMax, spacing, count, pineRatio]);

  return (
    <>
      {items.map(({ key, pos, rot, model, scale, radius }) => (
        <a-entity
          key={key}
          gltf-model={`url(${CFG.models[model].src})`}
          position={pos}
          rotation={rot}
          scale={toScale(scale)}
          shadow="cast: true; receive: false"
          class="obstacle"
          data-radius={radius.toFixed(3)}
        ></a-entity>
      ))}
    </>
  );
};

/* ---------------------- Scene ---------------------- */
const AFrameScene = () => {
  const TENT_SCALE = 1;
  const AXE_SCALE = 0.18;

  // Si troika-text est injecté après le parse initial, “ré-applique” les attributs.
  useEffect(() => {
    const tryReapply = () => {
      const has = window.AFRAME?.components?.["troika-text"];
      if (!has) return false;
      document.querySelectorAll("[troika-text]").forEach((el) => {
        const v = el.getAttribute("troika-text");
        el.setAttribute("troika-text", v);
        el.setAttribute("hud-text", "");
      });
      return true;
    };
    if (!tryReapply()) {
      const id = setInterval(() => {
        if (tryReapply()) clearInterval(id);
      }, 200);
      return () => clearInterval(id);
    }
  }, []);

  return (
    <div style={{ width: "100vw", height: "100vh" }}>
      <a-scene
        embedded
        vr-mode-ui="enabled: false"
        renderer="antialias: true; colorManagement: true; physicallyCorrectLights: true"
      >
        {/* Raycaster souris (optionnel) */}
        <a-entity
          cursor="rayOrigin: mouse"
          raycaster="objects: .clickable"
        ></a-entity>

        {/* Lumières */}
        <a-entity light="type: ambient; intensity: 0.45"></a-entity>
        <a-entity
          light="type: directional; intensity: 1; castShadow: true;
                         shadowMapWidth: 2048; shadowMapHeight: 2048;
                         shadowCameraLeft: -20; shadowCameraRight: 20;
                         shadowCameraBottom: -20; shadowCameraTop: 20;
                         shadowBias: -0.0001"
          position="2 6 4"
        ></a-entity>

        {/* Sol + ciel */}
        <a-plane
          rotation="-90 0 0"
          width={CFG.ground.size}
          height={CFG.ground.size}
          color={CFG.ground.color}
          material="roughness: 1; metalness: 0; side: double"
          shadow="receive: true"
        ></a-plane>
        <a-sky color="#87CEEB"></a-sky>

        {/* Herbe */}
        <a-entity
          triangle-grass={`
          count: ${CFG.grass.count};
          areaWidth: ${CFG.grass.areaWidth}; areaHeight: ${CFG.grass.areaHeight};
          color: ${CFG.grass.color};
          minHeight: ${CFG.grass.minHeight}; maxHeight: ${CFG.grass.maxHeight};
          minWidth: ${CFG.grass.minWidth}; maxWidth: ${CFG.grass.maxWidth};
          centerX: ${CFG.grass.centerX}; centerZ: ${CFG.grass.centerZ}; avoidRadius: ${CFG.grass.avoidRadius};
          jitterTilt: ${CFG.grass.jitterTilt};
          seed: ${CFG.grass.seed}
        `}
        ></a-entity>

        {/* Tente */}
        <a-entity
          gltf-model="url(/models/tent.glb)"
          position="-2 0 -4"
          rotation="0 20 0"
          scale={toScale(TENT_SCALE)}
          shadow="cast: true; receive: false"
          class="obstacle"
          data-radius="1.4"
        ></a-entity>

        {/* Arbre principal + HACHE (dans le monde) */}
        <a-entity
          id="treeMain"
          position="6 0 -5"
          class="obstacle"
          data-radius="1.3"
          shadow="cast: true; receive: false"
        >
          <a-entity
            gltf-model={`url(${CFG.models.tree.src})`}
            scale={toScale(CFG.models.tree.scale)}
          ></a-entity>

          <a-entity
            id="axe"
            class="interact clickable"
            gltf-model="url(/models/axe.glb)"
            position="-0.2 2 0.95"
            rotation="0 -90 -160"
            scale={toScale(AXE_SCALE)}
            shadow="cast: true; receive: false"
            rim-outline={`color: ${CFG.rim.color}; power: ${CFG.rim.power}; strength: ${CFG.rim.strength}`}
            aim-highlight={`threshold: ${CFG.interactDistance}`}
            pickup-able
          ></a-entity>
        </a-entity>

        {/* Forêt */}
        <Forest />

        {/* Caméra + crosshair + raycaster centré + HUD + doublon de hache en main */}
        <a-entity position="0 1.6 0">
          <a-camera
            wasd-controls="acceleration:40"
            look-controls="pointerLockEnabled:true"
          >
            <a-entity
              id="gaze"
              cursor="rayOrigin: entity"
              raycaster="objects: .interact; far: 10; interval: 0"
            ></a-entity>

            {/* Crosshair */}
            <a-entity
              position="0 0 -0.8"
              geometry="primitive: ring; radiusInner: 0.004; radiusOuter: 0.006; segmentsTheta: 32"
              material="color: #ffffff; shader: flat; opacity: 0.9"
            ></a-entity>

            {/* HACHE tenue (doublon, cachée au départ) */}
            <a-entity
              id="heldAxe"
              gltf-model="url(/models/axe.glb)"
              position={`${CFG.hold.pos.x} ${CFG.hold.pos.y} ${CFG.hold.pos.z}`}
              rotation={`${CFG.hold.rot.x} ${CFG.hold.rot.y} ${CFG.hold.rot.z}`}
              scale={toScale(CFG.hold.scale)}
              visible="false"
              shadow="cast: false; receive: false"
            ></a-entity>

            {/* Prompt dynamique */}
            <a-entity
              id="usePrompt"
              visible="false"
              position="0 -0.1 -0.8"
              hud-text
              troika-text="value: ; fontSize: 0.12; color: #ffffff; maxWidth: 2.2; textAlign: center; anchor: center; font: https://fonts.gstatic.com/s/nunito/v25/XRXV3I6Li01BKofINeaE.ttf"
            ></a-entity>
          </a-camera>
        </a-entity>
      </a-scene>
    </div>
  );
};

export default AFrameScene;
