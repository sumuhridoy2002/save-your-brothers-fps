// Save Your Brothers — Environment, Terrain, Forest & Military Outpost Builder
import * as THREE from 'three';
import { getTerrainHeight, EXTRACTION_ZONE, QUALITY_PRESETS } from './config.js';

function createSeededRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Environment {
  constructor(scene, textures, qualityKey = 'medium') {
    this.scene = scene;
    this.textures = textures;
    this.qualityKey = qualityKey;

    this.colliders = [];   // { type: 'box'|'cyl', minX, maxX, minZ, maxZ, maxY } or { x, z, r, maxY }
    this.occluders = [];   // THREE.Object3D[] for bullet & LOS raycasts
    this.smokeParticles = [];
    this.beaconLight = null;
    this.watchSpot = null;
    this.extractRing = null;
    this.instancedMeshes = [];
    this.disposables = [];

    this._buildSky();
    this._buildTerrain();
    this._buildRoadAndExtraction();
    this._buildOutpost();
    this._buildForest(QUALITY_PRESETS[qualityKey] || QUALITY_PRESETS.medium);
    this._buildExtractionSmoke();
  }

  _track(obj) {
    this.disposables.push(obj);
    return obj;
  }

  _addBoxCollider(x, z, w, d, h = 2.5, yBase = 0) {
    this.colliders.push({
      type: 'box',
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      maxY: yBase + h,
    });
  }

  _addCylCollider(x, z, r, h = 4.0) {
    this.colliders.push({ type: 'cyl', x, z, r, maxY: getTerrainHeight(x, z) + h });
  }

  _buildSky() {
    // Atmospheric late-afternoon gradient sky dome
    const skyGeo = this._track(new THREE.SphereGeometry(210, 24, 16));
    const skyMat = this._track(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x4b6b88) },
          midColor: { value: new THREE.Color(0x8fa6a8) },
          horizonColor: { value: new THREE.Color(0xd2c8af) },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.22, h));
            col = mix(col, topColor, smoothstep(0.18, 0.72, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);
  }

  _buildTerrain() {
    const size = 220;
    const segs = 110;
    const geo = this._track(new THREE.PlaneGeometry(size, size, segs, segs));
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      // Blend subtle vertex tint: warm packed earth in outpost & road, rich mossy green in forest
      const inOutpost = Math.max(0, 1 - Math.max(Math.abs(x) - 18, Math.abs(z) - 15) / 6);
      const onRoad = z > 12 && z < 45 ? Math.max(0, 1 - Math.abs(x) / 4.2) : 0;
      const dirtFactor = Math.max(inOutpost * 0.62, onRoad * 0.85);
      c.setRGB(
        THREE.MathUtils.lerp(0.86, 1.15, dirtFactor),
        THREE.MathUtils.lerp(0.95, 0.98, dirtFactor),
        THREE.MathUtils.lerp(0.76, 0.72, dirtFactor)
      );
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.groundMap,
        bumpMap: this.textures.groundBump,
        bumpScale: 0.18,
        roughnessMap: this.textures.groundRough,
        roughness: 0.96,
        metalness: 0.0,
        vertexColors: true,
      })
    );
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
    this.occluders.push(terrain);
  }

  _buildRoadAndExtraction() {
    // Dirt tactical approach road from Spawn (z=44) through Extraction (z=30) into Outpost (z=-13)
    const roadMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.dirtMap,
        bumpMap: this.textures.dirtBump,
        bumpScale: 0.12,
        roughness: 0.98,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    const roadGeo = this._track(new THREE.PlaneGeometry(5.6, 58, 1, 1));
    roadGeo.rotateX(-Math.PI / 2);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0.015, 16);
    road.receiveShadow = true;
    this.scene.add(road);

    // Extraction Zone Helipad at (0, 0, 30)
    const padGeo = this._track(new THREE.CircleGeometry(EXTRACTION_ZONE.radius, 48));
    padGeo.rotateX(-Math.PI / 2);
    const padMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.helipadMap,
        roughness: 0.85,
        metalness: 0.1,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(EXTRACTION_ZONE.x, 0.03, EXTRACTION_ZONE.z);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Glowing animated extraction perimeter ring
    const ringGeo = this._track(new THREE.RingGeometry(EXTRACTION_ZONE.radius - 0.18, EXTRACTION_ZONE.radius + 0.12, 64));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0xb7df82, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    this.extractRing = new THREE.Mesh(ringGeo, ringMat);
    this.extractRing.position.set(EXTRACTION_ZONE.x, 0.055, EXTRACTION_ZONE.z);
    this.scene.add(this.extractRing);

    // 4 Corner marker lights around helipad
    const lightBaseMat = this._track(new THREE.MeshStandardMaterial({ color: 0x252d27, roughness: 0.6, metalness: 0.6 }));
    const bulbMat = this._track(new THREE.MeshBasicMaterial({ color: 0x9ef06c }));
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI / 4 + (i * Math.PI) / 2;
      const lx = EXTRACTION_ZONE.x + Math.cos(ang) * (EXTRACTION_ZONE.radius + 0.45);
      const lz = EXTRACTION_ZONE.z + Math.sin(ang) * (EXTRACTION_ZONE.radius + 0.45);
      const base = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.14, 0.18, 0.28, 8)), lightBaseMat);
      base.position.set(lx, 0.14, lz);
      this.scene.add(base);
      const bulb = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.08, 8, 8)), bulbMat);
      bulb.position.set(lx, 0.32, lz);
      this.scene.add(bulb);
    }

    // Green smoke flare canister on the south-west edge of pad
    const flare = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 8)),
      this._track(new THREE.MeshStandardMaterial({ color: 0x456b34, roughness: 0.5, metalness: 0.4 }))
    );
    flare.position.set(EXTRACTION_ZONE.x - 4.1, 0.13, EXTRACTION_ZONE.z + 2.8);
    flare.rotation.z = 0.25;
    this.scene.add(flare);

    this.beaconLight = new THREE.PointLight(0x88f062, 1.8, 12);
    this.beaconLight.position.set(EXTRACTION_ZONE.x - 4.1, 0.6, EXTRACTION_ZONE.z + 2.8);
    this.scene.add(this.beaconLight);
  }

  _buildExtractionSmoke() {
    const smokeGeo = this._track(new THREE.PlaneGeometry(1.4, 1.4));
    for (let i = 0; i < 18; i++) {
      const m = new THREE.MeshBasicMaterial({
        map: this.textures.smokeMap,
        color: 0x8ad96b,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const s = new THREE.Mesh(smokeGeo, m);
      this.scene.add(s);
      this.smokeParticles.push({
        mesh: s,
        life: Math.random(),
        speed: 0.24 + Math.random() * 0.14,
        driftX: 0.6 + Math.random() * 0.6,
        driftZ: -0.3 + Math.random() * 0.5,
      });
    }
  }

  _buildOutpost() {
    const concreteMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.concreteMap,
        bumpMap: this.textures.concreteBump,
        bumpScale: 0.12,
        roughness: 0.92,
        metalness: 0.05,
      })
    );
    const woodMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.woodMap,
        bumpMap: this.textures.woodBump,
        bumpScale: 0.1,
        roughness: 0.88,
      })
    );
    const sandbagMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.sandbagMap,
        bumpMap: this.textures.sandbagBump,
        bumpScale: 0.14,
        roughness: 0.96,
      })
    );
    const canvasMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.canvasMap,
        bumpMap: this.textures.canvasBump,
        bumpScale: 0.08,
        roughness: 0.92,
        side: THREE.DoubleSide,
      })
    );
    const metalMat = this._track(new THREE.MeshStandardMaterial({ color: 0x313834, roughness: 0.45, metalness: 0.72 }));
    const rustMat = this._track(new THREE.MeshStandardMaterial({ color: 0x5c3e2c, roughness: 0.75, metalness: 0.42 }));
    const barrelRedMat = this._track(new THREE.MeshStandardMaterial({ color: 0x7d3228, roughness: 0.55, metalness: 0.45 }));
    const barrelOliveMat = this._track(new THREE.MeshStandardMaterial({ color: 0x3f4e36, roughness: 0.58, metalness: 0.4 }));
    const darkInteriorMat = this._track(new THREE.MeshStandardMaterial({ color: 0x1b1f1c, roughness: 1.0 }));

    const addBox = (w, h, d, mat, x, y, z, collide = true, occlude = true, rotY = 0) => {
      const m = new THREE.Mesh(this._track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      if (collide) this._addBoxCollider(x, z, w, d, h, y - h / 2);
      if (occlude) this.occluders.push(m);
      return m;
    };

    // 1. Perimeter Fence (South Gate at z=16 x∈[-3.6,3.6], North Gate at z=-16 x∈[-3.6,3.6])
    const postMat = woodMat;
    const wireMat = this._track(new THREE.MeshStandardMaterial({ color: 0x262925, roughness: 0.5, metalness: 0.8 }));

    const fenceRun = (x1, z1, x2, z2) => {
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      const steps = Math.max(1, Math.round(len / 3.2));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        const post = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.09, 0.11, 2.3, 6)), postMat);
        post.position.set(px, 1.15, pz);
        post.castShadow = true;
        this.scene.add(post);
      }
      // Horizontal wood rails + top wire strands
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      for (const ry of [0.55, 1.25]) {
        const rail = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.08, 0.1, len)), woodMat);
        rail.position.set(cx, ry, cz);
        rail.rotation.y = ang;
        rail.castShadow = true;
        rail.receiveShadow = true;
        this.scene.add(rail);
      }
      for (const wy of [1.7, 1.98, 2.2]) {
        const wire = new THREE.Mesh(this._track(new THREE.BoxGeometry(0.025, 0.025, len)), wireMat);
        wire.position.set(cx, wy, cz);
        wire.rotation.y = ang;
        this.scene.add(wire);
      }
      // Solid collider along fence segment
      if (Math.abs(dx) > Math.abs(dz)) {
        this._addBoxCollider(cx, cz, len, 0.35, 2.3);
      } else {
        this._addBoxCollider(cx, cz, 0.35, len, 2.3);
      }
    };

    // South wall with wide gate opening
    fenceRun(-19, 16, -3.6, 16);
    fenceRun(3.6, 16, 19, 16);
    // North wall with gate
    fenceRun(-19, -16, -3.6, -16);
    fenceRun(3.6, -16, 19, -16);
    // West & East walls
    fenceRun(-19, -16, -19, 16);
    fenceRun(19, -16, 19, 16);

    // South Gate Archway & Guard Posts
    addBox(0.55, 3.2, 0.55, woodMat, -3.6, 1.6, 16);
    addBox(0.55, 3.2, 0.55, woodMat, 3.6, 1.6, 16);
    addBox(8.2, 0.36, 0.45, metalMat, 0, 3.25, 16, false, false);
    addBox(2.2, 1.0, 0.9, sandbagMat, -5.2, 0.5, 14.5, true, true);
    addBox(2.2, 1.0, 0.9, sandbagMat, 5.2, 0.5, 14.5, true, true);

    // 2. Helper: Detailed Stacked Sandbag Wall
    const sandbagWall = (x, z, length = 3.2, rotY = 0) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      group.rotation.y = rotY;
      const bagGeo = this._track(new THREE.BoxGeometry(0.66, 0.24, 0.38));
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const count = Math.max(2, Math.floor(length / 0.64));
        const offset = (r % 2) * 0.16;
        for (let i = 0; i < count; i++) {
          const bag = new THREE.Mesh(bagGeo, sandbagMat);
          const lx = -length / 2 + 0.34 + i * 0.64 + (i === count - 1 ? -offset * 0.5 : offset * 0.3);
          bag.position.set(lx, 0.12 + r * 0.22, (r % 2 === 0 ? 0.02 : -0.02));
          bag.rotation.y = ((i * 7 + r * 3) % 5 - 2) * 0.04;
          bag.castShadow = true;
          bag.receiveShadow = true;
          group.add(bag);
        }
      }
      this.scene.add(group);
      // Simplified AABB matching rotated box footprint
      const isZAligned = Math.abs(Math.sin(rotY)) > 0.7;
      const cw = isZAligned ? 0.55 : length;
      const cd = isZAligned ? length : 0.55;
      this._addBoxCollider(x, z, cw, cd, 0.98);
      // Invisible raycast occluder aligned cleanly
      const occ = new THREE.Mesh(this._track(new THREE.BoxGeometry(cw, 0.95, cd)), darkInteriorMat);
      occ.position.set(x, 0.48, z);
      occ.visible = false;
      this.scene.add(occ);
      this.occluders.push(occ);
    };

    // Tactical courtyard cover positions matching COVER_POINTS
    sandbagWall(0, 4.2, 3.4, 0);
    sandbagWall(-5.2, 0.0, 2.8, Math.PI / 2);
    sandbagWall(5.8, -1.6, 2.8, 0.25);
    sandbagWall(0, -7.8, 3.8, 0);

    // 3. Northwest Concrete Bunker (Back & side walls, open south-east front facing Hostage 1)
    addBox(7.2, 2.9, 0.55, concreteMat, -12.0, 1.45, -12.2); // back (North) wall
    addBox(0.55, 2.9, 5.2, concreteMat, -15.3, 1.45, -9.8); // west wall
    addBox(0.55, 2.9, 2.6, concreteMat, -8.7, 1.45, -10.9); // short east wall
    addBox(7.6, 0.42, 6.2, concreteMat, -12.0, 3.05, -9.4, false, true); // roof slab
    addBox(2.4, 0.95, 0.55, sandbagMat, -13.8, 0.48, -7.1, true, true); // front left parapet
    const bunkerLamp = new THREE.PointLight(0xffcf87, 1.4, 9);
    bunkerLamp.position.set(-12.0, 2.65, -9.5);
    this.scene.add(bunkerLamp);

    // 4. Open-Front Military Tents (SW Supply & NE Command)
    const buildTent = (x, z, facingSouth = true) => {
      const w = 6.4, d = 4.6, h = 2.4;
      const wallThick = 0.14;
      const backZ = facingSouth ? z - d / 2 : z + d / 2;
      addBox(w, h, wallThick, canvasMat, x, h / 2, backZ, true, true);
      addBox(wallThick, h, d, canvasMat, x - w / 2, h / 2, z, true, true);
      addBox(wallThick, h, d, canvasMat, x + w / 2, h / 2, z, true, true);
      // Pitched roof (2 angled planes)
      const slopeLen = Math.hypot(w / 2 + 0.35, 1.15);
      const slopeAng = Math.atan2(1.15, w / 2 + 0.35);
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(this._track(new THREE.BoxGeometry(slopeLen, 0.08, d + 0.5)), canvasMat);
        panel.position.set(x + side * (w / 4 + 0.05), h + 0.55, z);
        panel.rotation.z = -side * slopeAng;
        panel.castShadow = true;
        panel.receiveShadow = true;
        this.scene.add(panel);
        this.occluders.push(panel);
      }
      // Corner timber poles
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pole = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.06, 0.06, h, 6)), woodMat);
          pole.position.set(x + sx * (w / 2 - 0.12), h / 2, z + sz * (d / 2 - 0.12));
          this.scene.add(pole);
        }
      }
    };
    buildTent(-11.5, 7.2, true);
    buildTent(11.5, -7.2, false);

    // 5. SE Holding Area (Hostage 2 sits visibly at (11.2, 0, 4.2))
    sandbagWall(11.2, 7.2, 3.6, 0);
    addBox(1.1, 0.9, 1.1, woodMat, 14.0, 0.45, 5.2, true, true);
    addBox(0.95, 0.85, 0.95, woodMat, 14.0, 0.425, 3.9, true, true);
    const holdingLamp = new THREE.PointLight(0x88c8ff, 1.0, 7);
    holdingLamp.position.set(11.2, 2.3, 4.2);
    this.scene.add(holdingLamp);

    // 6. West Watchtower at (-16.8, 0, 0)
    const tx = -16.8, tz = 0;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(0.24, 5.2, 0.24, woodMat, tx + sx * 1.25, 2.6, tz + sz * 1.25, false, false);
      }
    }
    addBox(3.1, 0.22, 3.1, woodMat, tx, 4.4, tz, false, true);
    addBox(3.0, 0.95, 0.16, woodMat, tx, 4.95, tz + 1.45, false, true);
    addBox(3.0, 0.95, 0.16, woodMat, tx, 4.95, tz - 1.45, false, true);
    addBox(0.16, 0.95, 3.0, woodMat, tx + 1.45, 4.95, tz, false, true);
    addBox(0.16, 0.95, 3.0, woodMat, tx - 1.45, 4.95, tz, false, true);
    addBox(3.5, 0.22, 3.5, rustMat, tx, 6.2, tz, false, false);
    this._addBoxCollider(tx, tz, 2.8, 2.8, 5.0);

    // Subtle warm watchtower spotlight sweeping courtyard
    this.watchSpot = new THREE.SpotLight(0xffe1ad, 1.6, 36, Math.PI / 5.5, 0.65, 1.4);
    this.watchSpot.position.set(tx + 1.1, 5.8, tz);
    this.watchSpot.target.position.set(0, 0, 2);
    this.scene.add(this.watchSpot);
    this.scene.add(this.watchSpot.target);

    // 7. Props: Ammo Crates, Fuel Barrels, Concrete Barriers, Radio Mast
    const addCrate = (x, z, s = 0.95, stack = false) => {
      addBox(s, s * 0.82, s, woodMat, x, s * 0.41, z, true, true);
      if (stack) addBox(s * 0.82, s * 0.68, s * 0.82, woodMat, x + 0.08, s * 0.82 + s * 0.34, z - 0.05, false, true, 0.25);
    };
    addCrate(-9.5, 6.5, 1.0, true);
    addCrate(9.5, -6.5, 1.0, true);
    addCrate(3.4, 2.2, 0.95, false);
    addCrate(-3.6, -4.6, 0.9, true);
    addCrate(-13.8, 2.5, 0.9, false);

    const barrelGeo = this._track(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 12));
    const addBarrel = (x, z, red = false) => {
      const b = new THREE.Mesh(barrelGeo, red ? barrelRedMat : barrelOliveMat);
      b.position.set(x, 0.46, z);
      b.castShadow = true;
      b.receiveShadow = true;
      this.scene.add(b);
      this._addCylCollider(x, z, 0.36, 1.0);
      this.occluders.push(b);
    };
    addBarrel(-13.5, 6.8, true);
    addBarrel(-12.7, 7.2, false);
    addBarrel(13.2, -5.8, true);
    addBarrel(14.0, -5.4, true);
    addBarrel(4.8, 12.2, false);
    addBarrel(-5.4, -10.8, false);

    // Concrete Jersey barriers flanking outer approach
    addBox(2.6, 0.95, 0.62, concreteMat, -5.4, 0.475, 21.5, true, true, 0.22);
    addBox(2.6, 0.95, 0.62, concreteMat, 5.4, 0.475, 21.5, true, true, -0.22);

    // Radio mast near NE command tent
    const mast = new THREE.Mesh(this._track(new THREE.CylinderGeometry(0.05, 0.1, 10.5, 6)), metalMat);
    mast.position.set(16.2, 5.25, -12.5);
    mast.castShadow = true;
    this.scene.add(mast);
    const beaconTip = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.11, 8, 8)),
      this._track(new THREE.MeshBasicMaterial({ color: 0xff4538 }))
    );
    beaconTip.position.set(16.2, 10.6, -12.5);
    this.scene.add(beaconTip);
  }

  _buildForest(preset) {
    const rand = createSeededRandom(9001);

    // Shared geometries & materials for InstancedMesh (huge FPS win!)
    const trunkGeo = this._track(new THREE.CylinderGeometry(0.14, 0.26, 3.6, 7));
    const trunkMat = this._track(new THREE.MeshStandardMaterial({ color: 0x3b3124, roughness: 0.95 }));
    const tierGeo1 = this._track(new THREE.ConeGeometry(1.85, 2.9, 8));
    const tierGeo2 = this._track(new THREE.ConeGeometry(1.45, 2.6, 8));
    const tierGeo3 = this._track(new THREE.ConeGeometry(1.0, 2.3, 8));
    const leafMat1 = this._track(new THREE.MeshStandardMaterial({ color: 0x223826, roughness: 0.92 }));
    const leafMat2 = this._track(new THREE.MeshStandardMaterial({ color: 0x2c472d, roughness: 0.9 }));
    const leafMat3 = this._track(new THREE.MeshStandardMaterial({ color: 0x385535, roughness: 0.88 }));

    const treePositions = [];
    let attempts = 0;
    while (treePositions.length < preset.treeCount && attempts < 1500) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const dist = 24 + rand() * 52;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      // Keep outpost, road & extraction zone completely clear
      if (Math.abs(x) < 22.5 && Math.abs(z) < 19.5) continue;
      if (Math.abs(x) < 7.5 && z >= 14 && z <= 48) continue;
      if (Math.hypot(x - EXTRACTION_ZONE.x, z - EXTRACTION_ZONE.z) < 9.5) continue;
      treePositions.push({ x, z, s: 0.82 + rand() * 0.78, rot: rand() * Math.PI * 2 });
    }

    const tc = treePositions.length;
    const imTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, tc);
    const imL1 = new THREE.InstancedMesh(tierGeo1, leafMat1, tc);
    const imL2 = new THREE.InstancedMesh(tierGeo2, leafMat2, tc);
    const imL3 = new THREE.InstancedMesh(tierGeo3, leafMat3, tc);
    for (const im of [imTrunk, imL1, imL2, imL3]) {
      im.castShadow = true;
      im.receiveShadow = true;
      this.scene.add(im);
      this.instancedMeshes.push(im);
    }

    const dummy = new THREE.Object3D();
    treePositions.forEach((p, i) => {
      const y = getTerrainHeight(p.x, p.z);
      dummy.position.set(p.x, y + 1.8 * p.s, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      imTrunk.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, y + 3.0 * p.s, p.z);
      dummy.updateMatrix();
      imL1.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, y + 4.4 * p.s, p.z);
      dummy.updateMatrix();
      imL2.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, y + 5.7 * p.s, p.z);
      dummy.updateMatrix();
      imL3.setMatrixAt(i, dummy.matrix);

      this._addCylCollider(p.x, p.z, 0.34 * p.s, 4.5);
    });

    // Instanced Bushes
    const bushGeo = this._track(new THREE.DodecahedronGeometry(0.75, 1));
    const bushMat = this._track(new THREE.MeshStandardMaterial({ color: 0x354d2e, roughness: 0.96 }));
    const imBush = new THREE.InstancedMesh(bushGeo, bushMat, preset.bushCount);
    imBush.castShadow = true;
    imBush.receiveShadow = true;
    let placed = 0;
    for (let i = 0; i < preset.bushCount * 5 && placed < preset.bushCount; i++) {
      const x = (rand() - 0.5) * 110;
      const z = (rand() - 0.5) * 110;
      if (Math.abs(x) < 20 && Math.abs(z) < 17) continue;
      if (Math.abs(x) < 5.5 && z >= 15 && z <= 46) continue;
      const y = getTerrainHeight(x, z);
      const s = 0.65 + rand() * 0.85;
      dummy.position.set(x, y + 0.35 * s, z);
      dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
      dummy.scale.set(s * 1.15, s * 0.72, s);
      dummy.updateMatrix();
      imBush.setMatrixAt(placed++, dummy.matrix);
    }
    imBush.count = placed;
    this.scene.add(imBush);
    this.instancedMeshes.push(imBush);

    // Instanced Rocks
    const rockGeo = this._track(new THREE.DodecahedronGeometry(0.7, 0));
    const rockMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this.textures.concreteMap,
        color: 0x76786c,
        roughness: 0.92,
      })
    );
    const rockCount = 42;
    const imRock = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    imRock.castShadow = true;
    imRock.receiveShadow = true;
    let rPlaced = 0;
    for (let i = 0; i < 300 && rPlaced < rockCount; i++) {
      const x = (rand() - 0.5) * 98;
      const z = (rand() - 0.5) * 98;
      if (Math.abs(x) < 21 && Math.abs(z) < 18) continue;
      if (Math.abs(x) < 5.5 && z >= 15 && z <= 46) continue;
      const y = getTerrainHeight(x, z);
      const s = 0.45 + rand() * 0.95;
      dummy.position.set(x, y + 0.25 * s, z);
      dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
      dummy.scale.set(s * 1.25, s * 0.68, s * 0.95);
      dummy.updateMatrix();
      imRock.setMatrixAt(rPlaced++, dummy.matrix);
      if (s > 0.75) this._addCylCollider(x, z, s * 0.62, s);
    }
    imRock.count = rPlaced;
    this.scene.add(imRock);
    this.instancedMeshes.push(imRock);

    // Instanced Grass Blades for lush foreground ground detail
    const bladeGeo = this._track(new THREE.PlaneGeometry(0.16, 0.48));
    bladeGeo.translate(0, 0.24, 0);
    const bladeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x4b6338,
        roughness: 0.9,
        side: THREE.DoubleSide,
      })
    );
    const imGrass = new THREE.InstancedMesh(bladeGeo, bladeMat, preset.grassCount);
    imGrass.receiveShadow = true;
    let gPlaced = 0;
    for (let i = 0; i < preset.grassCount * 2 && gPlaced < preset.grassCount; i++) {
      const x = (rand() - 0.5) * 95;
      const z = (rand() - 0.5) * 95;
      // Less grass directly on dirt road
      if (Math.abs(x) < 3.1 && z > 10 && z < 46) continue;
      if (Math.hypot(x - EXTRACTION_ZONE.x, z - EXTRACTION_ZONE.z) < 5.6) continue;
      const y = getTerrainHeight(x, z);
      const s = 0.6 + rand() * 0.95;
      dummy.position.set(x, y, z);
      dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI, (rand() - 0.5) * 0.2);
      dummy.scale.set(s, s * (0.7 + rand() * 0.8), s);
      dummy.updateMatrix();
      imGrass.setMatrixAt(gPlaced++, dummy.matrix);
    }
    imGrass.count = gPlaced;
    this.scene.add(imGrass);
    this.instancedMeshes.push(imGrass);
  }

  update(dt, time, allHostagesRescued) {
    // Gentle sweeping watchtower spotlight
    if (this.watchSpot) {
      this.watchSpot.target.position.set(Math.sin(time * 0.42) * 10, 0, Math.cos(time * 0.35) * 8);
    }

    // Pulse extraction ring & green beacon brighter once both brothers are rescued
    if (this.extractRing) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (allHostagesRescued ? 6.0 : 2.2));
      this.extractRing.material.color.setHex(allHostagesRescued ? 0xa6f25c : 0xe3b155);
      this.extractRing.material.opacity = allHostagesRescued ? 0.55 + pulse * 0.4 : 0.25 + pulse * 0.18;
    }
    if (this.beaconLight) {
      this.beaconLight.color.setHex(allHostagesRescued ? 0x8eff5c : 0xe8b454);
      this.beaconLight.intensity = allHostagesRescued ? 2.6 : 1.3;
    }

    // Animate rising green smoke flare particles
    const baseX = EXTRACTION_ZONE.x - 4.1;
    const baseZ = EXTRACTION_ZONE.z + 2.8;
    for (const p of this.smokeParticles) {
      p.life += dt * p.speed;
      if (p.life >= 1) p.life -= 1;
      const t = p.life;
      p.mesh.position.set(baseX + t * p.driftX * 3.0, 0.25 + t * 5.2, baseZ + t * p.driftZ * 2.5);
      const s = 0.45 + t * 2.8;
      p.mesh.scale.setScalar(s);
      p.mesh.material.color.setHex(allHostagesRescued ? 0x8be868 : 0xdcb464);
      p.mesh.material.opacity = Math.sin(t * Math.PI) * 0.38;
      // Face camera approximately by copying camera quaternion or billboarding in main
    }
  }

  billboardSmoke(camera) {
    for (const p of this.smokeParticles) {
      p.mesh.quaternion.copy(camera.quaternion);
    }
  }

  dispose() {
    for (const d of this.disposables) d?.dispose?.();
    this.disposables.length = 0;
  }
}
