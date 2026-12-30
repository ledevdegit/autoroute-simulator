import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorld, ROAD_LENGTH, DIRECTION_LANES } from './world.js';
import { createVehicleModel, setVehicleLightState } from './vehicles.js';
import { TrafficManager } from './traffic.js';
import { AudioSystem } from './audio.js';

const container = document.querySelector('#scene-container');
const startScreen = document.querySelector('#start-screen');
const pauseScreen = document.querySelector('#pause-screen');
const startButton = document.querySelector('#start-button');
const resumeButton = document.querySelector('#resume-button');
const restartButton = document.querySelector('#restart-button');
const pauseButton = document.querySelector('#pause-button');
const cameraButton = document.querySelector('#camera-button');
const qualitySelect = document.querySelector('#quality-select');
const eventFeed = document.querySelector('#event-feed');
const minimap = document.querySelector('#minimap');
const mapContext = minimap.getContext('2d');
const speedLines = document.querySelector('#speed-lines');

const ui = {
  speed: document.querySelector('#speed-value'),
  gear: document.querySelector('#gear-value'),
  fuelFill: document.querySelector('#fuel-fill'),
  fuel: document.querySelector('#fuel-value'),
  distance: document.querySelector('#distance-value'),
  time: document.querySelector('#time-value'),
  weather: document.querySelector('#weather-value'),
  traffic: document.querySelector('#traffic-value'),
  vehicles: document.querySelector('#vehicle-count'),
  roadName: document.querySelector('#road-name'),
  status: document.querySelector('#connection-status')
};

const keys = new Set();
const audio = new AudioSystem();
let renderer;
let scene;
let camera;
let world;
let traffic;
let playerModel;
let headlight;
let cockpit;
let running = false;
let paused = false;
let cameraMode = 'exterior';
let quality = qualitySelect.value;
let dayTime = 8;
let weatherTimer = 75;
let raining = false;
let elapsed = 0;
let lastFrame = performance.now();
let hudTimer = 0;
let collisionCooldown = 0;
let refuelMessageCooldown = 0;

const player = {
  model: null,
  heading: 0,
  speed: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  fuel: 100,
  distance: 0,
  rpm: 900,
  gear: 'P',
  damage: 0,
  headlights: true
};

function addEvent(message, type = 'info') {
  const paragraph = document.createElement('p');
  const time = document.createElement('time');
  time.textContent = formatTime(dayTime);
  paragraph.append(time, document.createTextNode(message));
  if (type === 'accident') paragraph.style.color = '#ff9a9e';
  if (type === 'emergency') paragraph.style.color = '#9bdcff';
  eventFeed.prepend(paragraph);
  while (eventFeed.children.length > 5) eventFeed.lastElementChild.remove();
}

function formatTime(value) {
  const hours = Math.floor(value) % 24;
  const minutes = Math.floor((value % 1) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function formatDistance(value) {
  return `${value.toFixed(1).replace('.', ',')} km`;
}

function createRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
}

function createCockpit() {
  cockpit = new THREE.Group();
  const dashboardMaterial = new THREE.MeshStandardMaterial({ color: 0x17232d, roughness: 0.82, metalness: 0.08 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x34434e, roughness: 0.55, metalness: 0.25 });
  const displayMaterial = new THREE.MeshStandardMaterial({ color: 0x153c4c, emissive: 0x1b8aa5, emissiveIntensity: 0.7, roughness: 0.3 });
  const dashboard = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.28, 0.42), dashboardMaterial);
  dashboard.position.set(0, -0.36, -0.78);
  cockpit.add(dashboard);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), displayMaterial);
  display.position.set(0, -0.19, -0.57);
  cockpit.add(display);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 24), trimMaterial);
  wheel.position.set(0, -0.19, -0.52);
  cockpit.add(wheel);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.35, 8), trimMaterial);
  column.rotation.x = Math.PI / 2;
  column.position.set(0, -0.29, -0.66);
  cockpit.add(column);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.75, 0.055), dashboardMaterial);
    pillar.position.set(side * 0.72, 0.12, -0.82);
    pillar.rotation.z = side * -0.18;
    cockpit.add(pillar);
  }
  cockpit.visible = false;
  camera.add(cockpit);
}

function createPlayer() {
  playerModel = createVehicleModel('berline', { color: 0x247fc1 });
  playerModel.position.set(DIRECTION_LANES[1], 0.025, 0);
  scene.add(playerModel);
  player.model = playerModel;
  headlight = new THREE.SpotLight(0xd9f3ff, 2.4, 85, Math.PI / 5.5, 0.45, 1.2);
  headlight.position.set(0, 0.85, 2.25);
  headlight.target.position.set(0, 0.1, 28);
  playerModel.add(headlight);
  playerModel.add(headlight.target);
}

function init() {
  try {
    createRenderer();
    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    scene.environment = pmrem.fromScene(environment, 0.04).texture;
    environment.dispose?.();
    pmrem.dispose();
    camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.08, 1400);
    scene.add(camera);
    world = createWorld(scene, quality);
    createPlayer();
    createCockpit();
    traffic = new TrafficManager(scene, quality, { onEvent: addEvent });
    updateCamera(1, true);
    renderer.render(scene, camera);
    animate();
  } catch (error) {
    document.querySelector('#loading-error').classList.remove('hidden');
    document.querySelector('#error-message').textContent = error.message || 'Impossible d’initialiser la scène 3D.';
    console.error(error);
  }
}

function updatePlayer(dt) {
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  refuelMessageCooldown = Math.max(0, refuelMessageCooldown - dt);
  const forwardInput = keys.has('KeyW') || keys.has('ArrowUp');
  const brakeInput = keys.has('KeyS') || keys.has('ArrowDown');
  const steeringInput = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  player.throttle = forwardInput && player.fuel > 0 ? 1 : 0;
  player.brake = brakeInput ? 1 : 0;
  player.steer += (steeringInput - player.steer) * Math.min(1, dt * 5);

  const speedAbs = Math.abs(player.speed);
  const drag = 0.25 + speedAbs * speedAbs * 0.006;
  let acceleration = -drag - 0.35;
  if (player.throttle) acceleration += 6.2 * Math.max(0.15, 1 - speedAbs / 52);
  if (player.brake) {
    if (player.speed > 0.4) acceleration -= 9.5;
    else acceleration -= 3.2;
  }
  if (keys.has('Space')) acceleration -= 12;
  player.speed += acceleration * dt;
  player.speed = THREE.MathUtils.clamp(player.speed, -8, 46);
  if (!player.throttle && !player.brake && Math.abs(player.speed) < 0.15) player.speed = 0;

  const steeringAngle = THREE.MathUtils.lerp(0.42, 0.055, THREE.MathUtils.clamp(speedAbs / 42, 0, 1));
  if (speedAbs > 0.2) player.heading += player.steer * steeringAngle * player.speed / 2.8 * dt;
  const forward = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
  player.model.position.addScaledVector(forward, player.speed * dt);
  player.distance += Math.abs(player.speed) * dt;
  player.model.rotation.y = player.heading;

  const position = player.model.position;
  const onMedian = position.x > -2.65;
  const offRoad = position.x < -14.3 || onMedian;
  const targetRoll = -player.steer * Math.min(speedAbs / 32, 1) * 0.055 + (offRoad ? Math.sin(elapsed * 18) * 0.012 : 0);
  const targetPitch = THREE.MathUtils.clamp(-acceleration * 0.003, -0.035, 0.035);
  player.model.rotation.z += (targetRoll - player.model.rotation.z) * Math.min(1, dt * 5);
  player.model.rotation.x += (targetPitch - player.model.rotation.x) * Math.min(1, dt * 5);
  if (onMedian) {
    position.x = -2.7;
    player.speed *= 0.72;
    if (collisionCooldown <= 0) {
      addEvent('Collision avec la barrière centrale.', 'accident');
      audio.collision(1.2);
      collisionCooldown = 2;
    }
  }
  if (offRoad) player.speed = Math.max(0, player.speed - dt * 5.5);
  if (position.x < -24 || position.x > 24) {
    position.x = DIRECTION_LANES[1];
    player.heading = 0;
    player.speed = 0;
    addEvent('Véhicule replacé sur la chaussée.', 'info');
  }

  if (position.z > ROAD_LENGTH / 2 - 100) {
    position.z = -ROAD_LENGTH / 2 + 100;
    addEvent('Vous poursuivez votre trajet sur la section suivante.', 'info');
  } else if (position.z < -ROAD_LENGTH / 2 + 100) {
    position.z = ROAD_LENGTH / 2 - 100;
    addEvent('Vous poursuivez votre trajet sur la section suivante.', 'info');
  }

  const consumption = (0.0015 + player.throttle * 0.006 + speedAbs * 0.00012) * dt;
  player.fuel = Math.max(0, player.fuel - consumption);
  updateGear(speedAbs);
  updateWheels(dt);
  checkTrafficCollisions();
  checkRefuel();
  setVehicleLightState(playerModel, { headlights: player.headlights, braking: player.brake > 0 || keys.has('Space'), indicator: player.steer > 0.25 ? 1 : player.steer < -0.25 ? -1 : 0, beaconTime: elapsed });
  headlight.intensity = player.headlights ? 2.4 : 0;
}

function updateGear(speedAbs) {
  if (player.speed < -0.5) player.gear = 'R';
  else if (speedAbs < 0.4) player.gear = 'N';
  else {
    const thresholds = [0, 7, 14, 22, 30, 38];
    let gear = 1;
    for (let index = 1; index < thresholds.length; index += 1) if (speedAbs >= thresholds[index]) gear = index + 1;
    player.gear = String(gear);
  }
  const gearMin = player.gear === 'R' ? 0 : player.gear === 'N' ? 0 : (Number(player.gear) - 1) * 7;
  const gearMax = player.gear === 'R' || player.gear === 'N' ? 8 : (Number(player.gear)) * 7;
  const ratio = THREE.MathUtils.clamp((speedAbs - gearMin) / Math.max(1, gearMax - gearMin), 0, 1);
  player.rpm = 850 + ratio * 4300 + player.throttle * 450;
}

function updateWheels(dt) {
  const rotation = player.speed * dt / 0.34;
  playerModel.userData.wheels?.forEach((wheel) => { wheel.rotation.x += rotation; });
}

function checkTrafficCollisions() {
  if (collisionCooldown > 0) return;
  const position = player.model.position;
  for (const vehicle of traffic.vehicles) {
    if (!vehicle.active) continue;
    const other = vehicle.model.position;
    const longitudinal = Math.abs(other.z - position.z);
    const lateral = Math.abs(other.x - position.x);
    if (longitudinal < (vehicle.length + 4.75) * 0.43 && lateral < (vehicle.width + 1.86) * 0.48) {
      const relativeSpeed = Math.abs(player.speed - vehicle.direction * vehicle.speed);
      const impactDirection = Math.sign(player.speed || 1);
      player.speed *= -0.18;
      player.damage = Math.min(100, player.damage + relativeSpeed * 2);
      position.z -= impactDirection * 1.5;
      collisionCooldown = 2.5;
      audio.collision(Math.max(1, relativeSpeed / 8));
      addEvent(`Collision avec un ${vehicle.type === 'moto' ? 'moto' : 'véhicule'}.`, 'accident');
      traffic.notifyPlayerCollision(vehicle);
      break;
    }
  }
}

function checkRefuel() {
  if (!world || player.speed > 2 || player.fuel > 98) return;
  const nearStation = world.restAreas.some((area) => area.withFuel && area.position.distanceTo(player.model.position) < 18);
  if (nearStation && keys.has('KeyE')) {
    player.fuel = 100;
    if (refuelMessageCooldown <= 0) {
      addEvent('Reservoir plein. Bonne route !', 'info');
      refuelMessageCooldown = 5;
    }
  }
}

function updateCamera(dt, immediate = false) {
  if (!playerModel || !camera) return;
  const forward = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
  const position = player.model.position;
  let desiredPosition;
  let lookAt;
  if (cameraMode === 'cockpit') {
    const left = new THREE.Vector3(forward.z, 0, -forward.x);
    desiredPosition = position.clone().addScaledVector(forward, 0.15).addScaledVector(left, 0.35);
    desiredPosition.y = 1.28;
    lookAt = position.clone().addScaledVector(forward, 35);
    lookAt.y = 1.18;
  } else {
    desiredPosition = position.clone().addScaledVector(forward, -8.5);
    desiredPosition.y = 4.1;
    lookAt = position.clone().addScaledVector(forward, 8);
    lookAt.y = 1.1;
  }
  if (immediate) camera.position.copy(desiredPosition);
  else camera.position.lerp(desiredPosition, 1 - Math.pow(0.001, dt));
  camera.lookAt(lookAt);
  cockpit.visible = cameraMode === 'cockpit';
  playerModel.visible = cameraMode !== 'cockpit';
}

function updateHud(dt) {
  hudTimer -= dt;
  if (hudTimer > 0) return;
  hudTimer = 0.08;
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  ui.speed.textContent = String(kmh);
  ui.gear.textContent = player.gear;
  ui.fuelFill.style.width = `${player.fuel}%`;
  ui.fuelFill.style.background = player.fuel < 20 ? '#ff6b6b' : '';
  ui.fuel.textContent = `${Math.round(player.fuel)} %`;
  ui.distance.textContent = formatDistance(player.distance / 1000);
  ui.time.textContent = formatTime(dayTime);
  ui.weather.textContent = raining ? 'Pluie' : 'Clair';
  ui.traffic.textContent = traffic.getTrafficStatus();
  ui.traffic.style.color = ui.traffic.textContent === 'FLUIDE' ? '#7ce7b0' : '#ffd38a';
  ui.vehicles.textContent = `${traffic.vehicles.filter((vehicle) => vehicle.active).length} véhicules`;
  ui.roadName.textContent = `A${Math.abs(Math.floor((player.model.position.z + 6000) / 1200)) % 9 + 1} · SENS NORD`;
  speedLines.style.opacity = String(THREE.MathUtils.clamp((Math.abs(player.speed) - 24) / 30, 0, 0.75));
  drawMinimap();
}

function drawMinimap() {
  const width = minimap.width;
  const height = minimap.height;
  const centerX = width / 2;
  const centerY = height / 2;
  mapContext.clearRect(0, 0, width, height);
  mapContext.fillStyle = '#0a1822';
  mapContext.fillRect(0, 0, width, height);
  mapContext.strokeStyle = '#344b5a';
  mapContext.lineWidth = 1;
  for (let y = 15; y < height; y += 24) {
    mapContext.beginPath();
    mapContext.moveTo(0, y);
    mapContext.lineTo(width, y);
    mapContext.stroke();
  }
  mapContext.fillStyle = '#293b47';
  mapContext.fillRect(centerX - 24, 0, 48, height);
  mapContext.strokeStyle = '#71909f';
  mapContext.setLineDash([5, 5]);
  for (const offset of [-12, 0, 12]) {
    mapContext.beginPath();
    mapContext.moveTo(centerX + offset, 0);
    mapContext.lineTo(centerX + offset, height);
    mapContext.stroke();
  }
  mapContext.setLineDash([]);
  const data = traffic.getMinimapData();
  const drawDot = (item, color, radius = 2.5) => {
    const x = centerX + THREE.MathUtils.clamp((item.x - player.model.position.x) * 3.2, -21, 21);
    const y = centerY - THREE.MathUtils.clamp((item.z - player.model.position.z) * 0.22, -86, 86);
    mapContext.fillStyle = color;
    mapContext.beginPath();
    mapContext.arc(x, y, radius, 0, Math.PI * 2);
    mapContext.fill();
  };
  data.vehicles.forEach((vehicle) => drawDot(vehicle, vehicle.crashed ? '#ff5c62' : '#8ca8b8', 2));
  data.accidents.forEach((accident) => drawDot(accident, '#ff5c62', 4));
  data.emergencies.forEach((emergency) => drawDot(emergency, '#4cb8ff', 3));
  mapContext.save();
  mapContext.translate(centerX, centerY);
  mapContext.rotate(-player.heading);
  mapContext.fillStyle = '#7ce7ff';
  mapContext.beginPath();
  mapContext.moveTo(0, -7);
  mapContext.lineTo(5, 6);
  mapContext.lineTo(0, 3);
  mapContext.lineTo(-5, 6);
  mapContext.closePath();
  mapContext.fill();
  mapContext.restore();
}

function updateWeather(dt) {
  weatherTimer -= dt;
  if (weatherTimer <= 0) {
    raining = !raining;
    world.setRain(raining);
    weatherTimer = raining ? 25 + Math.random() * 20 : 75 + Math.random() * 55;
    addEvent(raining ? "Pluie sur l'autoroute. Adaptez votre vitesse." : "Les conditions météo s'améliorent.", 'info');
  }
  dayTime = (dayTime + dt * 0.025) % 24;
  world.update(player.model.position, elapsed, dayTime);
}

function togglePause(force) {
  if (!running) return;
  paused = typeof force === 'boolean' ? force : !paused;
  pauseScreen.classList.toggle('hidden', !paused);
  pauseButton.textContent = paused ? 'REPRENDRE' : 'PAUSE';
  ui.status.textContent = paused ? 'SIMULATION EN PAUSE' : 'SIMULATION EN COURS';
  keys.clear();
}

function toggleCamera() {
  cameraMode = cameraMode === 'exterior' ? 'cockpit' : 'exterior';
  cameraButton.textContent = cameraMode === 'cockpit' ? 'EXTÉRIEURE' : 'COCKPIT';
  updateCamera(1, true);
}

function applyQuality(nextQuality) {
  quality = nextQuality;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1));
  renderer.shadowMap.enabled = quality !== 'low';
  world.setQuality(quality);
  traffic.quality = quality;
  addEvent(`Qualité graphique : ${quality === 'low' ? 'faible' : quality === 'medium' ? 'moyenne' : 'élevée'}.`, 'info');
}

async function startGame() {
  await audio.init();
  applyQuality(qualitySelect.value);
  running = true;
  paused = false;
  startScreen.classList.add('hidden');
  ui.status.textContent = 'SIMULATION EN COURS';
  addEvent('Bon voyage sur l’A6. Respectez la limitation à 130 km/h.', 'info');
}

startButton.addEventListener('click', startGame);
resumeButton.addEventListener('click', () => togglePause(false));
restartButton.addEventListener('click', () => window.location.reload());
pauseButton.addEventListener('click', () => togglePause());
cameraButton.addEventListener('click', toggleCamera);
qualitySelect.addEventListener('change', () => {
  if (running) applyQuality(qualitySelect.value);
  else quality = qualitySelect.value;
});

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  if (event.target.tagName === 'SELECT') return;
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'KeyC') toggleCamera();
  if (event.code === 'KeyP' || event.code === 'Escape') togglePause();
  if (event.code === 'KeyH') audio.horn();
  if (event.code === 'KeyL') {
    player.headlights = !player.headlights;
    addEvent(player.headlights ? 'Phares allumés.' : 'Phares éteints.', 'info');
  }
  if (event.code === 'KeyM') audio.setMuted(!audio.muted);
  if (event.code === 'KeyR' && running) {
    player.model.position.set(DIRECTION_LANES[1], 0.025, player.model.position.z);
    player.heading = 0;
    player.speed = 0;
    player.model.rotation.x = 0;
    player.model.rotation.z = 0;
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('resize', () => {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.25);
  lastFrame = now;
  elapsed += dt;
  if (running && !paused && playerModel) {
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, 0.05);
      updatePlayer(step);
      traffic.update(step, player.model.position, elapsed);
      remaining -= step;
    }
    updateWeather(dt);
    updateCamera(dt);
    const emergency = traffic.getNearestEmergency(player.model.position);
    audio.update({ speed: Math.abs(player.speed), rpm: player.rpm, throttle: player.throttle, emergency, raining });
    updateHud(dt);
  } else if (world && playerModel) {
    world.update(player.model.position, elapsed, dayTime);
    updateCamera(dt, true);
  }
  if (renderer && scene && camera) renderer.render(scene, camera);
}

init();
