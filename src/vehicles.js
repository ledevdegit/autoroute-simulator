import * as THREE from 'three';

const geometryCache = new Map();
const materialCache = new Map();

const palettes = {
  citadine: [0xe8edf2, 0x28384a, 0xd74b4b, 0x4b8fd1, 0xf0c44f],
  berline: [0x202c3a, 0xe8edf2, 0x7b8792, 0x244f78, 0x8e2f39],
  suv: [0x26313a, 0x58616a, 0xd7dde2, 0x315c4b, 0x7b4b35],
  break: [0x354b60, 0xd9dee2, 0x6b7780, 0x274c3c],
  sport: [0xd52e3f, 0xf2c94c, 0x1d9bd7, 0xf0f2f4, 0x252a31],
  camionnette: [0xf0f2f4, 0x314c68, 0xd9e1e8, 0x7b8790],
  fourgon: [0xf2f3f4, 0x3b5c7c, 0xe1e5e8, 0x8a969e],
  camion: [0xe8edf0, 0x2f5f91, 0xc94b42, 0x4c5c68],
  semi: [0xe9edf0, 0x285b8d, 0xb63c3c, 0x56616b],
  citerne: [0xd9dee2, 0x5d6d79, 0x2e5e8c],
  bus: [0xf0f2f3, 0x2c6ea6, 0xd5a72c, 0x4b8b68],
  autocars: [0xf0f2f3, 0x2c6ea6, 0xd5a72c],
  moto: [0xd63845, 0x202832, 0x2c8fd0, 0xf0c44f],
  gendarmerie: [0xf1f3f4],
  police: [0x172b49],
  pompiers: [0xd92f36],
  samu: [0xf4f5f2]
};

function cachedGeometry(key, factory) {
  if (!geometryCache.has(key)) geometryCache.set(key, factory());
  return geometryCache.get(key);
}

function standard(color, roughness = 0.48, metalness = 0.18) {
  const key = `standard-${color}-${roughness}-${metalness}`;
  if (!materialCache.has(key)) materialCache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return materialCache.get(key);
}

function boxGeometry(w, h, d) {
  return cachedGeometry(`box-${w}-${h}-${d}`, () => new THREE.BoxGeometry(w, h, d));
}

function roundedGeometry(w, h, d, r = 0.08) {
  const radius = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
  return cachedGeometry(`round-${w}-${h}-${d}-${radius}`, () => {
    const x = -w / 2;
    const y = -h / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x + radius, y);
    shape.lineTo(x + w - radius, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + radius);
    shape.lineTo(x + w, y + h - radius);
    shape.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    shape.lineTo(x + radius, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 2, steps: 1 });
    geometry.translate(0, 0, -d / 2);
    geometry.computeVertexNormals();
    return geometry;
  });
}

function cylinderGeometry(radius, length, segments = 12) {
  return cachedGeometry(`cylinder-${radius}-${length}-${segments}`, () => new THREE.CylinderGeometry(radius, radius, length, segments));
}

function addBox(parent, w, h, d, material, x, y, z, rounded = false, radius = 0.06) {
  const mesh = new THREE.Mesh(rounded ? roundedGeometry(w, h, d, radius) : boxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, radius, length, material, x, y, z, axis = 'x', segments = 12) {
  const mesh = new THREE.Mesh(cylinderGeometry(radius, length, segments), material);
  mesh.position.set(x, y, z);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function lightMaterial(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.25, metalness: 0.1 });
}

function addWheel(parent, x, y, z, radius, width, wheels, rimMaterial) {
  const wheel = new THREE.Group();
  wheel.position.set(x, y, z);
  const tireMaterial = standard(0x11151a, 0.92, 0.02);
  addCylinder(wheel, radius, width, tireMaterial, 0, 0, 0, 'x', 14);
  addCylinder(wheel, radius * 0.57, width + 0.025, rimMaterial, 0, 0, 0, 'x', 10);
  addCylinder(wheel, radius * 0.19, width + 0.04, standard(0x28333d, 0.35, 0.7), 0, 0, 0, 'x', 8);
  parent.add(wheel);
  wheels.push(wheel);
  return wheel;
}

function addCarDetails(group, config, materials, wheels) {
  const { width: w, length: l, bodyY, bodyH, cabinW, cabinH, cabinD, cabinY, wheelRadius } = config;
  const front = l / 2;
  const rear = -l / 2;
  const glass = materials.glass;
  const dark = standard(0x11181f, 0.32, 0.45);
  const chrome = standard(0xaab7c2, 0.22, 0.8);
  const headlights = [];
  const tailLights = [];
  const indicators = [];

  addBox(group, w * 0.92, bodyH * 0.72, l * 0.96, materials.body, 0, bodyY, 0, true, 0.12);
  addBox(group, cabinW, cabinH, cabinD, materials.body, 0, cabinY, config.cabinZ || -0.08, true, 0.1);
  addBox(group, cabinW * 0.88, cabinH * 0.62, 0.035, glass, 0, cabinY + 0.03, (config.cabinZ || -0.08) + cabinD / 2 + 0.02);
  addBox(group, cabinW * 0.88, cabinH * 0.58, 0.035, glass, 0, cabinY + 0.03, (config.cabinZ || -0.08) - cabinD / 2 - 0.02);
  addBox(group, 0.035, cabinH * 0.55, cabinD * 0.72, glass, cabinW / 2 + 0.018, cabinY + 0.04, config.cabinZ || -0.08);
  addBox(group, 0.035, cabinH * 0.55, cabinD * 0.72, glass, -cabinW / 2 - 0.018, cabinY + 0.04, config.cabinZ || -0.08);
  addBox(group, w * 0.98, 0.12, 0.18, dark, 0, bodyY - bodyH * 0.38, front - 0.03);
  addBox(group, w * 0.98, 0.12, 0.18, dark, 0, bodyY - bodyH * 0.38, rear + 0.03);
  addBox(group, w * 0.34, 0.12, 0.035, dark, 0, bodyY + 0.02, front + 0.015);
  addBox(group, w * 0.28, 0.12, 0.025, standard(0xe8e5d5, 0.5, 0.1), 0, bodyY - 0.12, front + 0.04);
  addBox(group, w * 0.28, 0.12, 0.025, standard(0xe8e5d5, 0.5, 0.1), 0, bodyY - 0.12, rear - 0.04);

  for (const side of [-1, 1]) {
    const headlight = addBox(group, w * 0.22, 0.14, 0.045, lightMaterial(0xd9f3ff, 1.4), side * w * 0.31, bodyY + 0.13, front + 0.025, true, 0.035);
    const tailLight = addBox(group, w * 0.22, 0.14, 0.045, lightMaterial(0xa91525, 0.65), side * w * 0.31, bodyY + 0.13, rear - 0.025, true, 0.035);
    const indicator = addBox(group, w * 0.12, 0.09, 0.05, lightMaterial(0xe68a19, 0.25), side * w * 0.43, bodyY + 0.02, front + 0.03, true, 0.025);
    headlights.push(headlight.material);
    tailLights.push(tailLight.material);
    indicators.push(indicator.material);
    addBox(group, 0.18, 0.1, 0.22, materials.body, side * (cabinW / 2 + 0.13), cabinY - 0.03, (config.cabinZ || -0.08) + cabinD * 0.25, true, 0.035);
    addWheel(group, side * (w / 2 + 0.03), wheelRadius, l * 0.31, wheelRadius, 0.22, wheels, chrome);
    addWheel(group, side * (w / 2 + 0.03), wheelRadius, -l * 0.31, wheelRadius, 0.22, wheels, chrome);
  }
  group.userData.headlightMaterials = headlights;
  group.userData.brakeMaterials = tailLights;
  group.userData.indicatorMaterials = indicators;
}

function addTruckDetails(group, config, materials, wheels, kind) {
  const { width: w, length: l, wheelRadius } = config;
  const front = l / 2;
  const rear = -l / 2;
  const cabinLength = kind === 'semi' ? l * 0.19 : l * 0.25;
  const cabinZ = front - cabinLength / 2;
  const cabinY = wheelRadius + 1.25;
  const cargoLength = l - cabinLength - 0.35;
  const cargoZ = rear + cargoLength / 2 + 0.15;
  const headlights = [];
  const tailLights = [];
  const indicators = [];

  addBox(group, w, 1.65, cabinLength, materials.body, 0, cabinY, cabinZ, true, 0.12);
  addBox(group, w * 0.88, 0.72, 0.04, materials.glass, 0, cabinY + 0.35, cabinZ + cabinLength / 2 + 0.025);
  addBox(group, 0.035, 0.62, cabinLength * 0.62, materials.glass, w / 2 + 0.02, cabinY + 0.32, cabinZ);
  addBox(group, 0.035, 0.62, cabinLength * 0.62, materials.glass, -w / 2 - 0.02, cabinY + 0.32, cabinZ);
  addBox(group, w * 0.94, 0.22, 0.22, standard(0x1a232c, 0.5, 0.4), 0, wheelRadius + 0.35, front + 0.02);
  addBox(group, w * 0.96, 0.18, 0.18, standard(0x1a232c, 0.5, 0.4), 0, wheelRadius + 0.35, rear - 0.02);

  if (kind === 'citerne') {
    addCylinder(group, w * 0.43, cargoLength, materials.cargo, 0, wheelRadius + 1.25, cargoZ, 'z', 16);
    addBox(group, w * 0.7, 0.12, cargoLength * 0.8, standard(0xb8c3ca, 0.35, 0.65), 0, wheelRadius + 2.05, cargoZ);
  } else if (kind === 'bus' || kind === 'autocars') {
    addBox(group, w, 2.65, l * 0.94, materials.body, 0, wheelRadius + 1.55, 0, true, 0.16);
    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i += 1) {
        addBox(group, 0.035, 0.72, l * 0.075, materials.glass, side * (w / 2 + 0.02), wheelRadius + 1.95, i * l * 0.105);
      }
    }
    addBox(group, w * 0.86, 0.85, 0.04, materials.glass, 0, wheelRadius + 1.85, front - 0.02);
  } else {
    addBox(group, w * 0.98, kind === 'fourgon' || kind === 'camionnette' ? 2.15 : 2.75, cargoLength, materials.cargo, 0, wheelRadius + (kind === 'camion' || kind === 'semi' ? 1.65 : 1.35), cargoZ, true, 0.1);
    if (kind === 'semi') {
      addBox(group, w * 1.02, 0.18, cargoLength * 0.96, standard(0x303b45, 0.6, 0.35), 0, wheelRadius + 0.42, cargoZ);
    }
  }

  for (const side of [-1, 1]) {
    const headlight = addBox(group, 0.28, 0.2, 0.05, lightMaterial(0xd9f3ff, 1.3), side * w * 0.32, wheelRadius + 0.72, front + 0.04, true, 0.04);
    const tailLight = addBox(group, 0.25, 0.18, 0.05, lightMaterial(0xa91525, 0.6), side * w * 0.34, wheelRadius + 0.65, rear - 0.04, true, 0.04);
    const indicator = addBox(group, 0.16, 0.12, 0.055, lightMaterial(0xe68a19, 0.25), side * w * 0.43, wheelRadius + 0.48, front + 0.045, true, 0.03);
    headlights.push(headlight.material);
    tailLights.push(tailLight.material);
    indicators.push(indicator.material);
    const axlePositions = kind === 'semi' ? [l * 0.31, -l * 0.19, -l * 0.34] : [l * 0.3, -l * 0.28];
    for (const z of axlePositions) addWheel(group, side * (w / 2 + 0.04), wheelRadius, z, wheelRadius, 0.3, wheels, standard(0x9caab5, 0.3, 0.7));
  }
  group.userData.headlightMaterials = headlights;
  group.userData.brakeMaterials = tailLights;
  group.userData.indicatorMaterials = indicators;
}

function addMotorcycleDetails(group, config, materials, wheels) {
  const { width: w, length: l, wheelRadius } = config;
  const chrome = standard(0x9caab5, 0.25, 0.75);
  addBox(group, 0.28, 0.32, l * 0.58, materials.body, 0, wheelRadius + 0.52, 0, true, 0.1);
  addBox(group, 0.42, 0.18, 0.72, standard(0x171d24, 0.8, 0.05), 0, wheelRadius + 0.82, -0.1, true, 0.07);
  addCylinder(group, 0.035, w + 0.35, chrome, 0, wheelRadius + 1.05, l * 0.25, 'x', 8);
  addWheel(group, 0, wheelRadius, l * 0.34, wheelRadius, 0.13, wheels, chrome);
  addWheel(group, 0, wheelRadius, -l * 0.34, wheelRadius, 0.13, wheels, chrome);
  addBox(group, 0.42, 0.65, 0.3, standard(0x26313e, 0.75, 0.05), 0, wheelRadius + 1.25, -0.12, true, 0.08);
  addBox(group, 0.28, 0.28, 0.28, standard(0xd4a37c, 0.8, 0.02), 0, wheelRadius + 1.78, -0.1, true, 0.08);
  addBox(group, 0.31, 0.12, 0.31, materials.body, 0, wheelRadius + 1.96, -0.1, true, 0.06);
  const headlight = addBox(group, 0.18, 0.14, 0.05, lightMaterial(0xd9f3ff, 1.4), 0, wheelRadius + 0.92, l * 0.39, true, 0.04);
  const tailLight = addBox(group, 0.14, 0.1, 0.05, lightMaterial(0xa91525, 0.7), 0, wheelRadius + 0.72, -l * 0.43, true, 0.03);
  group.userData.headlightMaterials = [headlight.material];
  group.userData.brakeMaterials = [tailLight.material];
  group.userData.indicatorMaterials = [];
}

function addEmergencyDetails(group, config, materials, wheels, kind) {
  const isTruck = kind === 'pompiers';
  if (isTruck) addTruckDetails(group, config, materials, wheels, 'camion');
  else addCarDetails(group, config, materials, wheels);
  const beaconMaterials = [];
  const roofY = isTruck ? config.wheelRadius + 2.25 : config.cabinY + config.cabinH / 2 + 0.12;
  const roofZ = isTruck ? config.length / 2 - config.length * 0.125 : (config.cabinZ || -0.08);
  const colors = kind === 'pompiers' ? [0xff3038, 0xff3038] : [0x2788ff, 0x2788ff];
  colors.forEach((color, index) => {
    const material = lightMaterial(color, 0.25);
    const beacon = addBox(group, isTruck ? 0.42 : 0.34, 0.16, 0.22, material, (index - 0.5) * 0.48, roofY, roofZ, true, 0.05);
    beaconMaterials.push(beacon.material);
  });
  if (kind === 'gendarmerie' || kind === 'police') {
    addBox(group, config.width * 0.72, 0.18, 0.025, standard(0x172b49, 0.4, 0.25), 0, config.bodyY + 0.02, config.length / 2 + 0.055);
  }
  if (kind === 'samu') {
    addBox(group, 0.22, 0.65, 0.03, standard(0xd92f36, 0.5, 0.1), 0, config.bodyY + 0.25, -config.length / 2 - 0.06);
    addBox(group, 0.65, 0.22, 0.03, standard(0xd92f36, 0.5, 0.1), 0, config.bodyY + 0.25, -config.length / 2 - 0.06);
  }
  group.userData.beaconMaterials = beaconMaterials;
}

function configFor(type) {
  const configs = {
    citadine: { width: 1.72, length: 3.85, bodyY: 0.66, bodyH: 0.62, cabinW: 1.48, cabinH: 0.62, cabinD: 1.85, cabinY: 1.25, wheelRadius: 0.31 },
    berline: { width: 1.86, length: 4.75, bodyY: 0.7, bodyH: 0.64, cabinW: 1.58, cabinH: 0.62, cabinD: 2.15, cabinY: 1.32, wheelRadius: 0.34 },
    suv: { width: 2.0, length: 4.85, bodyY: 0.85, bodyH: 0.82, cabinW: 1.72, cabinH: 0.78, cabinD: 2.35, cabinY: 1.65, wheelRadius: 0.39 },
    break: { width: 1.88, length: 4.85, bodyY: 0.72, bodyH: 0.68, cabinW: 1.62, cabinH: 0.72, cabinD: 2.85, cabinY: 1.42, wheelRadius: 0.34, cabinZ: -0.35 },
    sport: { width: 1.94, length: 4.45, bodyY: 0.54, bodyH: 0.46, cabinW: 1.45, cabinH: 0.46, cabinD: 1.65, cabinY: 1.02, wheelRadius: 0.32, cabinZ: -0.25 },
    camionnette: { width: 1.98, length: 5.25, wheelRadius: 0.37 },
    fourgon: { width: 2.08, length: 5.65, wheelRadius: 0.39 },
    camion: { width: 2.45, length: 8.8, wheelRadius: 0.52 },
    semi: { width: 2.5, length: 16.2, wheelRadius: 0.52 },
    citerne: { width: 2.5, length: 10.8, wheelRadius: 0.52 },
    bus: { width: 2.5, length: 12.2, wheelRadius: 0.5 },
    autocars: { width: 2.5, length: 13.4, wheelRadius: 0.5 },
    moto: { width: 0.82, length: 2.15, wheelRadius: 0.31 },
    gendarmerie: { width: 1.88, length: 4.75, bodyY: 0.7, bodyH: 0.64, cabinW: 1.58, cabinH: 0.62, cabinD: 2.15, cabinY: 1.32, wheelRadius: 0.34 },
    police: { width: 1.9, length: 4.8, bodyY: 0.7, bodyH: 0.64, cabinW: 1.6, cabinH: 0.62, cabinD: 2.15, cabinY: 1.32, wheelRadius: 0.34 },
    pompiers: { width: 2.5, length: 8.8, wheelRadius: 0.52 },
    samu: { width: 2.05, length: 5.4, bodyY: 0.82, bodyH: 0.82, cabinW: 1.75, cabinH: 0.82, cabinD: 2.2, cabinY: 1.58, wheelRadius: 0.37 }
  };
  return configs[type] || configs.berline;
}

export function createVehicleModel(type = 'berline', options = {}) {
  const group = new THREE.Group();
  const config = configFor(type);
  const wheels = [];
  const color = options.color ?? palettes[type]?.[0] ?? 0x607d95;
  const materials = {
    body: standard(color, type === 'sport' ? 0.25 : 0.48, type === 'sport' ? 0.55 : 0.22),
    cargo: standard(options.cargoColor ?? (type === 'pompiers' ? 0xd92f36 : 0xd9dee2), 0.55, 0.15),
    glass: new THREE.MeshStandardMaterial({ color: 0x18354a, roughness: 0.12, metalness: 0.5, transparent: true, opacity: 0.88 })
  };
  group.userData = { type, ...config, wheels, beaconMaterials: [], headlightMaterials: [], brakeMaterials: [], indicatorMaterials: [] };

  if (type === 'moto') addMotorcycleDetails(group, config, materials, wheels);
  else if (['camionnette', 'fourgon', 'camion', 'semi', 'citerne', 'bus', 'autocars'].includes(type)) addTruckDetails(group, config, materials, wheels, type);
  else addCarDetails(group, config, materials, wheels);

  if (['gendarmerie', 'police', 'pompiers', 'samu'].includes(type)) {
    group.userData.beaconMaterials = [];
    const beaconGroup = new THREE.Group();
    group.add(beaconGroup);
    const roofY = type === 'pompiers' ? config.wheelRadius + 2.25 : config.cabinY + config.cabinH / 2 + 0.12;
    const roofZ = type === 'pompiers' ? config.length / 2 - config.length * 0.125 : (config.cabinZ || -0.08);
    const color = type === 'pompiers' ? 0xff3038 : 0x2788ff;
    for (let index = 0; index < 2; index += 1) {
      const material = lightMaterial(color, 0.25);
      addBox(beaconGroup, type === 'pompiers' ? 0.42 : 0.34, 0.16, 0.22, material, (index - 0.5) * 0.48, roofY, roofZ, true, 0.05);
      group.userData.beaconMaterials.push(material);
    }
    if (type === 'gendarmerie' || type === 'police') addBox(group, config.width * 0.72, 0.18, 0.025, standard(0x172b49, 0.4, 0.25), 0, config.bodyY + 0.02, config.length / 2 + 0.055);
    if (type === 'samu') {
      addBox(group, 0.22, 0.65, 0.03, standard(0xd92f36, 0.5, 0.1), 0, config.bodyY + 0.25, -config.length / 2 - 0.06);
      addBox(group, 0.65, 0.22, 0.03, standard(0xd92f36, 0.5, 0.1), 0, config.bodyY + 0.25, -config.length / 2 - 0.06);
    }
  }

  group.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return group;
}

export function setVehicleLightState(model, { headlights = true, braking = false, indicator = 0, beaconTime = 0 } = {}) {
  const data = model.userData;
  data.headlightMaterials?.forEach((material) => { material.emissiveIntensity = headlights ? 1.5 : 0.04; });
  data.brakeMaterials?.forEach((material) => { material.emissiveIntensity = braking ? 2.8 : 0.55; });
  data.indicatorMaterials?.forEach((material, index) => {
    const active = indicator !== 0 && ((indicator > 0 && index % 2 === 0) || (indicator < 0 && index % 2 === 1));
    material.emissiveIntensity = active ? (Math.sin(beaconTime * 12) > 0 ? 2.2 : 0.15) : 0.15;
  });
  data.beaconMaterials?.forEach((material, index) => {
    material.emissiveIntensity = Math.sin(beaconTime * 15 + index * Math.PI) > 0 ? 3.5 : 0.12;
  });
}

export function disposeVehicleModel(model) {
  const sharedMaterials = new Set(materialCache.values());
  model.traverse((object) => {
    if (object.isMesh && object.material && !sharedMaterials.has(object.material)) object.material.dispose?.();
  });
}

export const vehicleTypes = Object.keys(palettes);
