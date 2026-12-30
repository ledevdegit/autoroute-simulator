import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ROAD_LENGTH = 12000;
export const ROAD_HALF_WIDTH = 14.5;
export const DIRECTION_LANES = [-11.5, -8, -4.5];
export const OPPOSITE_LANES = [4.5, 8, 11.5];
export const LANE_WIDTH = 3.5;

function seededRandom(seed = 42) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function makeTextTexture(title, subtitle = '', options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const background = options.background || '#125b9e';
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = options.border || '#f4f8fb';
  context.lineWidth = 10;
  context.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
  context.fillStyle = options.color || '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `bold ${subtitle ? 104 : 126}px Arial`;
  context.fillText(title, canvas.width / 2, subtitle ? 100 : 132);
  if (subtitle) {
    context.font = 'bold 40px Arial';
    context.fillText(subtitle, canvas.width / 2, 190);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeSpeedTexture(speed = 130) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, 256, 256);
  context.beginPath();
  context.arc(128, 128, 112, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();
  context.lineWidth = 28;
  context.strokeStyle = '#d92f3f';
  context.stroke();
  context.fillStyle = '#111820';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 100px Arial';
  context.fillText(String(speed), 128, 136);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBox(parent, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addInstancedBoxes(parent, geometry, material, transforms, shadows = false) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((transform, index) => {
    dummy.position.set(transform.x, transform.y, transform.z);
    dummy.rotation.set(transform.rx || 0, transform.ry || 0, transform.rz || 0);
    dummy.scale.set(transform.sx || 1, transform.sy || 1, transform.sz || 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSign(text, subtitle, width = 3.4, height = 1.7, options = {}) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ map: makeTextTexture(text, subtitle, options), side: THREE.DoubleSide });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  sign.rotation.y = Math.PI;
  group.add(sign);
  return group;
}

function createSpeedSign(speed = 130) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ map: makeSpeedTexture(speed), transparent: true, side: THREE.DoubleSide });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), material);
  sign.rotation.y = Math.PI;
  group.add(sign);
  return group;
}

function createGantry(z, title, subtitle) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x71808a, roughness: 0.5, metalness: 0.65 });
  addBox(group, 0.28, 7.2, 0.28, metal, -15.2, 3.6, z);
  addBox(group, 0.28, 7.2, 0.28, metal, 15.2, 3.6, z);
  addBox(group, 31, 0.32, 0.35, metal, 0, 7.1, z);
  const sign = createSign(title, subtitle, 4.4, 2.1);
  sign.position.set(-8, 5.5, z - 0.25);
  group.add(sign);
  const speed = createSpeedSign(130);
  speed.position.set(8.5, 5.45, z - 0.25);
  group.add(speed);
  return group;
}

function createBridge(z) {
  const group = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0x9aa3a5, roughness: 0.88, metalness: 0.02 });
  addBox(group, 38, 0.75, 5.5, concrete, 0, 7.8, z);
  addBox(group, 2.2, 8, 5.5, concrete, -17.5, 3.8, z);
  addBox(group, 2.2, 8, 5.5, concrete, 17.5, 3.8, z);
  addBox(group, 38, 0.18, 0.18, standardMetal(), 0, 7.25, z - 2.9);
  return group;
}

function standardMetal() {
  return new THREE.MeshStandardMaterial({ color: 0x53616b, roughness: 0.45, metalness: 0.7 });
}

function createTunnel(z, length = 120) {
  const group = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: 0x59636a, roughness: 0.92, metalness: 0.02 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x202a31, roughness: 0.95, metalness: 0.02 });
  addBox(group, 1.2, 8, length, concrete, -15.5, 4, z);
  addBox(group, 1.2, 8, length, concrete, 15.5, 4, z);
  addBox(group, 32, 1.1, length, dark, 0, 8.1, z);
  for (const end of [-length / 2, length / 2]) {
    addBox(group, 2.2, 8, 1.2, concrete, -14.4, 4, z + end);
    addBox(group, 2.2, 8, 1.2, concrete, 14.4, 4, z + end);
    addBox(group, 32, 1.2, 1.2, concrete, 0, 7.4, z + end);
  }
  const lightMaterial = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc56b, emissiveIntensity: 1.5 });
  for (let offset = -length / 2 + 10; offset < length / 2; offset += 15) {
    addBox(group, 0.5, 0.12, 2.2, lightMaterial, -12.8, 6.7, z + offset);
    addBox(group, 0.5, 0.12, 2.2, lightMaterial, 12.8, 6.7, z + offset);
  }
  return group;
}

function createInterchange(z, side = -1) {
  const group = new THREE.Group();
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x303a42, roughness: 0.95, metalness: 0.02 });
  const line = new THREE.MeshStandardMaterial({ color: 0xd7dee2, roughness: 0.8 });
  const startX = side * 15;
  const endX = side * 48;
  for (let index = 0; index < 9; index += 1) {
    const t = index / 8;
    const x = THREE.MathUtils.lerp(startX, endX, t);
    const rampZ = z + t * 85;
    const segment = addBox(group, 7, 0.08, 13, asphalt, x, 0.02, rampZ);
    segment.rotation.y = side * -0.48;
  }
  const exitSign = createSign('SORTIE 7', 'AIRE DE REPOS', 3.2, 1.55);
  exitSign.position.set(side * 17, 3.8, z + 4);
  group.add(exitSign);
  addBox(group, 0.16, 3.8, 0.16, standardMetal(), side * 17, 1.9, z + 4);
  const bridgeSign = createSign('ÉCHANGEUR', 'A6 · A7', 3.4, 1.5, { background: '#173f68' });
  bridgeSign.position.set(side * 30, 4.8, z + 78);
  group.add(bridgeSign);
  addBox(group, 0.16, 4.8, 0.16, standardMetal(), side * 30, 2.4, z + 78);
  for (let index = 0; index < 8; index += 1) {
    addBox(group, 0.12, 0.025, 4, line, startX + side * index * 4, 0.08, z + index * 10 + 4);
  }
  return group;
}

function createRestArea(z, side = -1, withFuel = true) {
  const group = new THREE.Group();
  const x = side * 37;
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x354048, roughness: 0.96 });
  const wall = new THREE.MeshStandardMaterial({ color: 0xd7d4c8, roughness: 0.85 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x52616b, roughness: 0.7, metalness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x31556b, roughness: 0.2, metalness: 0.45 });
  addBox(group, 30, 0.08, 70, asphalt, x, 0.01, z);
  addBox(group, 12, 4.2, 18, wall, side * 47, 2.1, z - 12);
  addBox(group, 13, 0.35, 19, roof, side * 47, 4.35, z - 12);
  addBox(group, 0.05, 1.5, 12, glass, side * 40.95, 2.3, z - 12);
  const stationSign = createSign(withFuel ? 'STATION' : 'AIRE', withFuel ? 'TOTAL · 24H/24' : 'REPOS · TABLE', 3.5, 1.6, { background: withFuel ? '#b52e37' : '#125b9e' });
  stationSign.position.set(side * 24, 4.2, z + 20);
  group.add(stationSign);
  addBox(group, 0.18, 4.2, 0.18, standardMetal(), side * 24, 2.1, z + 20);
  if (withFuel) {
    addBox(group, 18, 0.35, 10, roof, side * 30, 5.1, z + 2);
    addBox(group, 0.35, 5.1, 0.35, standardMetal(), side * 23, 2.55, z - 2);
    addBox(group, 0.35, 5.1, 0.35, standardMetal(), side * 37, 2.55, z - 2);
    for (let pump = -1; pump <= 1; pump += 1) {
      addBox(group, 0.8, 1.8, 0.65, standard(0xe6e9e9), side * 30 + pump * 4, 0.9, z + 2);
      addBox(group, 0.5, 0.35, 0.68, standard(0x25313a), side * 30 + pump * 4, 1.35, z + 2);
    }
  }
  for (let index = 0; index < 5; index += 1) {
    addBox(group, 0.12, 0.025, 5, standard(0xe2e6e8), side * 25 + index * 5, 0.08, z + 23);
  }
  return { group, position: new THREE.Vector3(side * 30, 0, z + 2), withFuel };
}

function standard(color, roughness = 0.7, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function createLandscape(group, quality) {
  const random = seededRandom(73);
  const treeCount = quality === 'low' ? 170 : quality === 'medium' ? 300 : 460;
  const trunkTransforms = [];
  const leafTransforms = [];
  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.28, 2.8, 6);
  const leafGeometry = new THREE.ConeGeometry(1.65, 4.8, 7);
  const trunkMaterial = standard(0x5b4631, 0.95);
  const leafMaterial = standard(0x285c3c, 0.92);
  for (let index = 0; index < treeCount; index += 1) {
    const side = random() > 0.5 ? 1 : -1;
    const x = side * (24 + random() * 150);
    const z = -ROAD_LENGTH / 2 + random() * ROAD_LENGTH;
    const scale = 0.65 + random() * 1.25;
    trunkTransforms.push({ x, y: 1.4 * scale, z, sy: scale, sx: scale, sz: scale });
    leafTransforms.push({ x, y: (3.5 + random() * 1.2) * scale, z, sy: scale, sx: scale, sz: scale });
  }
  addInstancedBoxes(group, trunkGeometry, trunkMaterial, trunkTransforms, quality === 'high');
  addInstancedBoxes(group, leafGeometry, leafMaterial, leafTransforms, quality === 'high');

  const hillMaterial = standard(0x59734e, 1);
  for (let index = 0; index < 22; index += 1) {
    const side = index % 2 ? 1 : -1;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), hillMaterial);
    hill.position.set(side * (100 + random() * 170), -4 + random() * 5, -ROAD_LENGTH / 2 + random() * ROAD_LENGTH);
    hill.scale.set(35 + random() * 55, 12 + random() * 22, 35 + random() * 60);
    hill.receiveShadow = true;
    group.add(hill);
  }

  const buildingMaterial = standard(0xb7b2a4, 0.9);
  const roofMaterial = standard(0x765449, 0.85);
  for (let index = 0; index < 42; index += 1) {
    const side = index % 2 ? 1 : -1;
    const x = side * (48 + random() * 100);
    const z = -ROAD_LENGTH / 2 + random() * ROAD_LENGTH;
    const w = 7 + random() * 13;
    const h = 4 + random() * 9;
    const d = 8 + random() * 15;
    addBox(group, w, h, d, buildingMaterial, x, h / 2, z);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 3, 4), roofMaterial);
    roofMesh.position.set(x, h + 1.5, z);
    roofMesh.rotation.y = Math.PI / 4;
    group.add(roofMesh);
  }
}

function createClouds(group) {
  const random = seededRandom(99);
  const material = new THREE.MeshStandardMaterial({ color: 0xe8f0f4, transparent: true, opacity: 0.58, roughness: 1, depthWrite: false });
  const clouds = [];
  for (let index = 0; index < 18; index += 1) {
    const cloud = new THREE.Group();
    for (let puff = 0; puff < 4; puff += 1) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(5 + random() * 5, 8, 6), material);
      mesh.position.set(puff * 7 - 10, random() * 3, random() * 5);
      mesh.scale.y = 0.45;
      cloud.add(mesh);
    }
    cloud.position.set((random() - 0.5) * 500, 65 + random() * 35, (random() - 0.5) * ROAD_LENGTH);
    cloud.userData.dynamic = true;
    group.add(cloud);
    clouds.push(cloud);
  }
  return clouds;
}

function createRain(scene) {
  const count = 1800;
  const positions = new Float32Array(count * 3);
  const random = seededRandom(121);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = (random() - 0.5) * 90;
    positions[index * 3 + 1] = random() * 35;
    positions[index * 3 + 2] = (random() - 0.5) * 90;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: 0xa9d9ef, size: 0.09, transparent: true, opacity: 0.65, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.visible = false;
  scene.add(points);
  return points;
}

function optimizeStaticWorld(group) {
  group.updateMatrixWorld(true);
  const inverseGroup = group.matrixWorld.clone().invert();
  const batches = new Map();
  group.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh || Array.isArray(object.material)) return;
    let ancestor = object;
    while (ancestor && ancestor !== group) {
      if (ancestor.userData.dynamic) return;
      ancestor = ancestor.parent;
    }
    const key = object.material.uuid;
    if (!batches.has(key)) batches.set(key, { material: object.material, meshes: [] });
    batches.get(key).meshes.push(object);
  });
  batches.forEach(({ material, meshes }) => {
    if (meshes.length < 2) return;
    const geometries = [];
    for (const mesh of meshes) {
      let geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(geometry.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
      }
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
      geometry.applyMatrix4(inverseGroup.clone().multiply(mesh.matrixWorld));
      geometries.push(geometry);
    }
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = meshes.some((item) => item.castShadow);
    mesh.receiveShadow = meshes.some((item) => item.receiveShadow);
    meshes.forEach((item) => item.parent.remove(item));
    group.add(mesh);
  });
}

export function createWorld(scene, quality = 'medium') {
  const group = new THREE.Group();
  scene.add(group);
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x353d43, roughness: 0.93, metalness: 0.03 });
  const shoulder = new THREE.MeshStandardMaterial({ color: 0x454b4e, roughness: 0.96 });
  const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x526b45, roughness: 1 });
  const lineMaterial = new THREE.MeshStandardMaterial({ color: 0xd9e0e2, roughness: 0.72 });
  const railMaterial = new THREE.MeshStandardMaterial({ color: 0x9aa8b0, roughness: 0.42, metalness: 0.72 });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, ROAD_LENGTH + 1000), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  group.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, ROAD_LENGTH), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  group.add(road);
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.25, ROAD_LENGTH), shoulder);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(side * 13.85, 0.012, 0);
    group.add(strip);
  }

  const dashTransforms = [];
  for (const x of [-9.75, -6.25, 6.25, 9.75]) {
    for (let z = -ROAD_LENGTH / 2; z < ROAD_LENGTH / 2; z += 12) dashTransforms.push({ x, y: 0.035, z });
  }
  addInstancedBoxes(group, new THREE.BoxGeometry(0.13, 0.025, 5.2), lineMaterial, dashTransforms);
  for (const x of [-13.35, -2.65, 2.65, 13.35]) addBox(group, 0.13, 0.025, ROAD_LENGTH, lineMaterial, x, 0.035, 0);

  const railTransforms = [];
  const postTransforms = [];
  for (const x of [-14.25, 14.25, -1.85, 1.85]) {
    for (let z = -ROAD_LENGTH / 2; z < ROAD_LENGTH / 2; z += 20) railTransforms.push({ x, y: 0.72, z });
    for (let z = -ROAD_LENGTH / 2; z < ROAD_LENGTH / 2; z += 8) postTransforms.push({ x, y: 0.38, z });
  }
  addInstancedBoxes(group, new THREE.BoxGeometry(0.18, 0.34, 19.6), railMaterial, railTransforms, quality === 'high');
  addInstancedBoxes(group, new THREE.BoxGeometry(0.13, 0.76, 0.13), railMaterial, postTransforms);

  const restAreas = [];
  for (let z = -5400; z <= 5400; z += 600) {
    const gantry = createGantry(z, z % 1200 === 0 ? 'A6' : 'A7', z % 1200 === 0 ? 'LYON 114' : 'PARIS 274');
    group.add(gantry);
  }
  for (let z = -4800; z <= 4800; z += 960) group.add(createBridge(z));
  for (let z = -3900; z <= 4200; z += 1800) group.add(createTunnel(z));
  for (let z = -4500, index = 0; z <= 4500; z += 1200, index += 1) group.add(createInterchange(z, index % 2 ? 1 : -1));
  for (const [z, side, fuel] of [[-2200, -1, true], [1800, 1, true], [4300, -1, false]]) {
    const area = createRestArea(z, side, fuel);
    group.add(area.group);
    restAreas.push(area);
  }

  createLandscape(group, quality);
  const clouds = createClouds(group);
  optimizeStaticWorld(group);
  const rain = createRain(scene);

  const hemisphere = new THREE.HemisphereLight(0xc5e5ff, 0x3c4b35, 1.25);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xfff1d2, 2.1);
  sun.position.set(-80, 120, -50);
  sun.castShadow = quality !== 'low';
  sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  sun.shadow.camera.left = -65;
  sun.shadow.camera.right = 65;
  sun.shadow.camera.top = 65;
  sun.shadow.camera.bottom = -65;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);

  scene.fog = new THREE.Fog(0xa9c4d2, 170, 650);
  scene.background = new THREE.Color(0x9fc5dc);

  let rainEnabled = false;
  const update = (playerPosition, elapsed, dayTime = 8) => {
    const angle = ((dayTime - 6) / 24) * Math.PI * 2;
    const sunHeight = Math.sin(angle);
    const daylight = THREE.MathUtils.clamp(sunHeight * 1.4 + 0.35, 0.08, 1);
    sun.position.set(playerPosition.x - 80, 40 + daylight * 110, playerPosition.z - 50);
    sun.target.position.set(playerPosition.x, 0, playerPosition.z + 30);
    sun.intensity = 0.15 + daylight * 2.1;
    hemisphere.intensity = 0.25 + daylight * 1.05;
    const sky = new THREE.Color(0x101c35).lerp(new THREE.Color(0x9fc5dc), daylight);
    scene.background.copy(sky);
    scene.fog.color.copy(sky);
    clouds.forEach((cloud, index) => {
      cloud.position.x += 0.006 * (index % 3 + 1);
      if (cloud.position.x > 300) cloud.position.x = -300;
    });
    if (rainEnabled) {
      rain.visible = true;
      rain.position.set(playerPosition.x, 0, playerPosition.z);
      const positions = rain.geometry.attributes.position.array;
      for (let index = 0; index < positions.length; index += 3) {
        positions[index + 1] -= 0.32;
        if (positions[index + 1] < 0) positions[index + 1] = 35;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    } else rain.visible = false;
  };

  const setQuality = (nextQuality) => {
    sun.castShadow = nextQuality !== 'low';
    sun.shadow.mapSize.set(nextQuality === 'high' ? 2048 : 1024, nextQuality === 'high' ? 2048 : 1024);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  };

  return {
    group,
    restAreas,
    rain,
    sun,
    update,
    setQuality,
    setRain: (enabled) => { rainEnabled = enabled; },
    isRaining: () => rainEnabled
  };
}
