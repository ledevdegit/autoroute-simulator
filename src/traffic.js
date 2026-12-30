import * as THREE from 'three';
import { createVehicleModel, setVehicleLightState } from './vehicles.js';
import { DIRECTION_LANES, OPPOSITE_LANES, ROAD_LENGTH } from './world.js';

const TRAFFIC_TYPES = [
  'citadine', 'citadine', 'berline', 'berline', 'berline', 'suv', 'break', 'sport',
  'camionnette', 'fourgon', 'camion', 'semi', 'citerne', 'bus', 'autocars', 'moto'
];

const TYPE_LABELS = {
  citadine: 'citadine', berline: 'berline', suv: 'SUV', break: 'break', sport: 'sportive',
  camionnette: 'camionnette', fourgon: 'fourgon', camion: 'camion', semi: 'semi-remorque',
  citerne: 'camion-citerne', bus: 'bus', autocars: 'autocar', moto: 'moto'
};

function seededRandom(seed = 1234) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class TrafficManager {
  constructor(scene, quality = 'medium', callbacks = {}) {
    this.scene = scene;
    this.quality = quality;
    this.callbacks = callbacks;
    this.random = seededRandom(2025);
    this.vehicles = [];
    this.accidents = [];
    this.emergencies = [];
    this.nextId = 1;
    this.accidentTimer = 14 + this.random() * 12;
    this.elapsed = 0;
    this.targetCount = this.countForQuality(quality);
    this.spawnInitial();
  }

  countForQuality(quality) {
    if (quality === 'low') return 12;
    if (quality === 'high') return 26;
    return 18;
  }

  randomType() {
    return TRAFFIC_TYPES[Math.floor(this.random() * TRAFFIC_TYPES.length)];
  }

  laneFor(direction, laneIndex) {
    return direction === 1 ? DIRECTION_LANES[laneIndex] : OPPOSITE_LANES[laneIndex];
  }

  spawnInitial() {
    for (let index = 0; index < this.targetCount; index += 1) {
      const direction = index % 3 === 0 ? -1 : 1;
      const laneIndex = Math.floor(this.random() * 3);
      let z = (this.random() - 0.5) * 1050;
      if (Math.abs(z) < 60) z += (z < 0 ? -1 : 1) * 90;
      this.spawnVehicle(this.randomType(), direction, laneIndex, z, true);
    }
  }

  spawnVehicle(type, direction, laneIndex, z, initial = false, playerPosition = null) {
    const model = createVehicleModel(type);
    const config = model.userData;
    const laneX = this.laneFor(direction, laneIndex);
    model.position.set(laneX, 0.025, z);
    model.rotation.y = direction === 1 ? 0 : Math.PI;
    this.scene.add(model);
    const isTruck = ['camion', 'semi', 'citerne', 'bus', 'autocars', 'fourgon'].includes(type);
    const desiredSpeed = type === 'moto' ? 27 + this.random() * 7 : isTruck ? 18 + this.random() * 5 : 23 + this.random() * 9;
    const vehicle = {
      id: this.nextId++, type, model, direction, laneIndex, laneX,
      speed: desiredSpeed * (0.72 + this.random() * 0.2), desiredSpeed,
      length: config.length, width: config.width, wheelRadius: config.wheelRadius,
      crashed: false, active: true, braking: false, indicator: 0,
      laneChangeTimer: 4 + this.random() * 12, crashTimer: 0, emergency: false,
      initial
    };
    this.vehicles.push(vehicle);
    if (!initial && playerPosition) this.placeAwayFromPlayer(vehicle, playerPosition);
    return vehicle;
  }

  placeAwayFromPlayer(vehicle, playerPosition) {
    const direction = vehicle.direction;
    const ahead = this.random() > 0.35;
    const distance = 330 + this.random() * 330;
    vehicle.model.position.z = playerPosition.z + (ahead ? direction * distance : -direction * distance);
    vehicle.model.position.x = this.laneFor(direction, vehicle.laneIndex);
    vehicle.speed = vehicle.desiredSpeed * 0.8;
    vehicle.crashed = false;
    vehicle.active = true;
    vehicle.model.visible = true;
    vehicle.model.rotation.set(0, direction === 1 ? 0 : Math.PI, 0);
  }

  respawnVehicle(vehicle, playerPosition) {
    vehicle.laneIndex = Math.floor(this.random() * 3);
    vehicle.type = this.randomType();
    this.scene.remove(vehicle.model);
    const replacement = this.spawnVehicle(vehicle.type, vehicle.direction, vehicle.laneIndex, playerPosition.z + (this.random() - 0.5) * 500, false, playerPosition);
    replacement.id = vehicle.id;
    const index = this.vehicles.indexOf(vehicle);
    if (index >= 0) this.vehicles.splice(index, 1);
    return replacement;
  }

  update(dt, playerPosition, elapsed) {
    this.elapsed = elapsed;
    this.accidentTimer -= dt;
    const visibleDistance = this.quality === 'low' ? 280 : this.quality === 'high' ? 720 : 480;
    for (let index = this.vehicles.length - 1; index >= 0; index -= 1) {
      const vehicle = this.vehicles[index];
      if (!vehicle.active) continue;
      const distanceToPlayer = Math.abs(vehicle.model.position.z - playerPosition.z);
      vehicle.model.visible = distanceToPlayer < visibleDistance || vehicle.crashed || vehicle.emergency;
      if (vehicle.crashed) {
        vehicle.speed = Math.max(0, vehicle.speed - dt * 8);
        vehicle.model.position.z += vehicle.direction * vehicle.speed * dt;
        this.updateWheels(vehicle, dt);
        continue;
      }
      if (Math.abs(vehicle.model.position.z - playerPosition.z) > 780) {
        this.respawnVehicle(vehicle, playerPosition);
        continue;
      }
      this.updateVehicle(vehicle, dt, playerPosition, elapsed);
    }
    this.updateAccidents(dt);
    this.updateEmergencies(dt, elapsed);
    if (this.accidentTimer <= 0) {
      this.triggerRandomAccident(playerPosition);
      this.accidentTimer = 18 + this.random() * 22;
    }
  }

  updateVehicle(vehicle, dt, playerPosition, elapsed) {
    const position = vehicle.model.position;
    let targetSpeed = vehicle.desiredSpeed;
    let leaderGap = Infinity;
    let leader = null;
    for (const other of this.vehicles) {
      if (other === vehicle || !other.active || other.direction !== vehicle.direction || other.crashed) continue;
      if (Math.abs(other.model.position.x - position.x) > 2.1) continue;
      const gap = (other.model.position.z - position.z) * vehicle.direction;
      if (gap > 0 && gap < leaderGap) {
        leaderGap = gap;
        leader = other;
      }
    }
    if (vehicle.direction === 1) {
      const playerGap = (playerPosition.z - position.z) * vehicle.direction;
      if (playerGap > 0 && playerGap < leaderGap && Math.abs(playerPosition.x - position.x) < 2.2) {
        leaderGap = playerGap;
        leader = { speed: 0, model: { position: playerPosition } };
      }
    }
    if (leader && leaderGap < 75) {
      const safeGap = 7 + vehicle.length * 0.55 + (leader.length || 4) * 0.45;
      if (leaderGap < safeGap + 18) targetSpeed = Math.min(targetSpeed, Math.max(0, (leader.speed || 0) + (leaderGap - safeGap) * 0.55));
      vehicle.braking = leaderGap < safeGap + 7;
    } else vehicle.braking = false;

    vehicle.laneChangeTimer -= dt;
    if (vehicle.laneChangeTimer <= 0 && !vehicle.braking) {
      vehicle.laneChangeTimer = 7 + this.random() * 16;
      if (this.random() > 0.58 && targetSpeed < vehicle.desiredSpeed * 0.88) this.tryChangeLane(vehicle);
    }
    const targetLaneX = this.laneFor(vehicle.direction, vehicle.laneIndex);
    const laneDelta = targetLaneX - position.x;
    vehicle.indicator = Math.abs(laneDelta) > 0.15 ? Math.sign(laneDelta) : 0;
    position.x += clamp(laneDelta, -1, 1) * dt * 1.7;
    if (Math.abs(laneDelta) < 0.08) position.x = targetLaneX;

    const acceleration = clamp((targetSpeed - vehicle.speed) * 0.65, -5.5, 2.4);
    vehicle.speed = clamp(vehicle.speed + acceleration * dt, 0, vehicle.desiredSpeed + 4);
    position.z += vehicle.direction * vehicle.speed * dt;
    this.updateWheels(vehicle, dt);
    setVehicleLightState(vehicle.model, { headlights: true, braking: vehicle.braking, indicator: vehicle.indicator, beaconTime: elapsed });

    if (leader && leaderGap < (vehicle.length + (leader.length || 4)) * 0.42 && vehicle.speed > 4) {
      this.createAccident(vehicle, leader.model?.userData?.type ? this.vehicles.find((item) => item.model === leader.model) : null, 'collision');
    }
  }

  updateWheels(vehicle, dt) {
    const rotation = vehicle.direction * vehicle.speed * dt / Math.max(vehicle.wheelRadius, 0.2);
    vehicle.model.userData.wheels?.forEach((wheel) => { wheel.rotation.x += rotation; });
  }

  tryChangeLane(vehicle) {
    const direction = vehicle.direction;
    const nextLane = vehicle.laneIndex + (this.random() > 0.5 ? 1 : -1);
    if (nextLane < 0 || nextLane > 2) return;
    const nextX = this.laneFor(direction, nextLane);
    const blocked = this.vehicles.some((other) => {
      if (other === vehicle || !other.active || other.direction !== direction || other.crashed) return false;
      const gap = (other.model.position.z - vehicle.model.position.z) * direction;
      return Math.abs(other.model.position.x - nextX) < 2.2 && gap > -12 && gap < 35;
    });
    if (!blocked) vehicle.laneIndex = nextLane;
  }

  triggerRandomAccident(playerPosition) {
    const candidates = this.vehicles.filter((vehicle) => vehicle.active && !vehicle.crashed && Math.abs(vehicle.model.position.z - playerPosition.z) < 420);
    if (candidates.length < 2) return;
    const first = candidates[Math.floor(this.random() * candidates.length)];
    const sameDirection = candidates.filter((vehicle) => vehicle !== first && vehicle.direction === first.direction && Math.abs(vehicle.model.position.z - first.model.position.z) < 45);
    if (sameDirection.length && this.random() > 0.25) {
      const second = sameDirection[Math.floor(this.random() * sameDirection.length)];
      this.createAccident(first, second, this.random() > 0.7 ? 'carambolage' : 'collision');
    } else if (this.random() > 0.55) {
      this.createAccident(first, null, this.random() > 0.5 ? 'sortie-de-route' : 'panne');
    }
  }

  createAccident(first, second = null, reason = 'collision') {
    if (!first || first.crashed) return null;
    const position = first.model.position.clone();
    first.crashed = true;
    first.speed = 0;
    first.crashTimer = 42 + this.random() * 25;
    first.model.rotation.z = (this.random() - 0.5) * 0.22;
    first.model.position.x += (this.random() - 0.5) * 1.4;
    if (reason === 'sortie-de-route' || reason === 'panne') {
      first.model.position.x = first.direction === 1 ? -16.5 : 16.5;
      first.model.rotation.y += (this.random() - 0.5) * 0.8;
    }
    let secondVehicle = second && second.active && !second.crashed ? second : null;
    if (secondVehicle) {
      secondVehicle.crashed = true;
      secondVehicle.speed = 0;
      secondVehicle.crashTimer = first.crashTimer;
      secondVehicle.model.rotation.z = (this.random() - 0.5) * 0.3;
      secondVehicle.model.position.z += first.direction * (2 + this.random() * 3);
      secondVehicle.model.position.x += (this.random() - 0.5) * 2;
    }
    const fire = reason === 'collision' && this.random() > 0.78;
    const effects = this.createAccidentEffects(position, fire);
    const accident = {
      id: this.nextId++, position, vehicles: [first, secondVehicle].filter(Boolean),
      reason, fire, effects, age: 0, resolved: false, dispatched: false,
      emergencyArrived: false
    };
    this.accidents.push(accident);
    this.callbacks.onEvent?.(`Incident : ${reason === 'sortie-de-route' ? 'sortie de route' : reason === 'panne' ? 'véhicule immobilisé' : reason === 'carambolage' ? 'carambolage' : 'collision'} sur la chaussée`, 'accident');
    return accident;
  }

  createAccidentEffects(position, fire) {
    const group = new THREE.Group();
    group.position.copy(position);
    const debrisMaterial = new THREE.MeshStandardMaterial({ color: 0x303a42, roughness: 0.8, metalness: 0.25 });
    for (let index = 0; index < 9; index += 1) {
      const debris = new THREE.Mesh(new THREE.BoxGeometry(0.18 + this.random() * 0.45, 0.08 + this.random() * 0.18, 0.2 + this.random() * 0.5), debrisMaterial);
      debris.position.set((this.random() - 0.5) * 5, 0.12, (this.random() - 0.5) * 6);
      debris.rotation.set(this.random(), this.random() * Math.PI, this.random());
      group.add(debris);
    }
    const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x59636a, transparent: true, opacity: 0.48, depthWrite: false });
    const smoke = [];
    for (let index = 0; index < 7; index += 1) {
      const particle = new THREE.Mesh(new THREE.SphereGeometry(0.35 + this.random() * 0.35, 6, 5), smokeMaterial.clone());
      particle.position.set((this.random() - 0.5) * 1.5, 1 + this.random() * 2, (this.random() - 0.5) * 1.5);
      particle.userData.velocity = new THREE.Vector3((this.random() - 0.5) * 0.3, 0.7 + this.random() * 0.5, (this.random() - 0.5) * 0.3);
      group.add(particle);
      smoke.push(particle);
    }
    let fireLight = null;
    if (fire) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.4, 7), new THREE.MeshBasicMaterial({ color: 0xff7b24, transparent: true, opacity: 0.85 }));
      flame.position.y = 1.25;
      group.add(flame);
      fireLight = new THREE.PointLight(0xff6a22, 2.5, 18);
      fireLight.position.y = 1.8;
      group.add(fireLight);
    }
    this.scene.add(group);
    return { group, smoke, fireLight, fire };
  }

  updateAccidents(dt) {
    for (let index = this.accidents.length - 1; index >= 0; index -= 1) {
      const accident = this.accidents[index];
      accident.age += dt;
      accident.effects.smoke.forEach((particle) => {
        particle.position.addScaledVector(particle.userData.velocity, dt);
        particle.material.opacity = Math.max(0, 0.48 - accident.age * 0.009);
        particle.scale.setScalar(1 + accident.age * 0.025);
      });
      if (accident.effects.fireLight) accident.effects.fireLight.intensity = 2 + Math.sin(accident.age * 17) * 0.8;
      if (!accident.dispatched && accident.age > 2.5) {
        accident.dispatched = true;
        this.dispatchEmergency(accident);
      }
      if (accident.emergencyArrived && accident.age > 38 || accident.age > 85) this.resolveAccident(accident, index);
    }
  }

  dispatchEmergency(accident) {
    const types = accident.fire ? ['pompiers', 'samu'] : this.random() > 0.45 ? ['gendarmerie', 'samu'] : ['police', 'samu'];
    types.forEach((type, index) => {
      const model = createVehicleModel(type);
      const side = index % 2 ? 1 : -1;
      model.position.set(side * 18, 0.025, accident.position.z - 75 - index * 18);
      model.rotation.y = 0;
      this.scene.add(model);
      const emergency = {
        id: this.nextId++, type, model, speed: 24 + this.random() * 5,
        state: 'enRoute', accident, offsetIndex: index, active: true
      };
      this.emergencies.push(emergency);
    });
    this.callbacks.onEvent?.('Les services de secours sont en route.', 'emergency');
  }

  updateEmergencies(dt, elapsed) {
    for (let index = this.emergencies.length - 1; index >= 0; index -= 1) {
      const emergency = this.emergencies[index];
      if (!emergency.active) continue;
      const model = emergency.model;
      const target = emergency.accident.position;
      if (emergency.state === 'enRoute') {
        const direction = new THREE.Vector3(target.x + (emergency.offsetIndex ? 4 : -4) - model.position.x, 0, target.z - 8 - model.position.z);
        const distance = direction.length();
        if (distance < 7) {
          emergency.state = 'onScene';
          emergency.accident.emergencyArrived = true;
          this.callbacks.onEvent?.(`${emergencyLabel(emergency.type)} sur les lieux. Zone sécurisée.`, 'emergency');
        } else {
          direction.normalize();
          model.position.addScaledVector(direction, Math.min(emergency.speed * dt, distance));
          model.rotation.y = Math.atan2(direction.x, direction.z);
        }
      } else {
        const side = emergency.offsetIndex ? 1 : -1;
        model.position.x += (side * 5.5 - model.position.x) * dt * 0.7;
        model.position.z += (target.z - 5 - model.position.z) * dt * 0.7;
        model.rotation.y += (0 - model.rotation.y) * dt * 0.7;
      }
      model.userData.wheels?.forEach((wheel) => { wheel.rotation.x += emergency.speed * dt * 0.6; });
      setVehicleLightState(model, { headlights: true, braking: emergency.state === 'onScene', beaconTime: elapsed });
      if (emergency.accident.resolved && emergency.state === 'onScene') {
        emergency.active = false;
        this.scene.remove(model);
      }
    }
  }

  resolveAccident(accident, index) {
    accident.resolved = true;
    accident.vehicles.forEach((vehicle) => {
      vehicle.crashed = false;
      vehicle.model.rotation.z = 0;
      this.respawnVehicle(vehicle, accident.position);
    });
    this.scene.remove(accident.effects.group);
    this.accidents.splice(index, 1);
    this.callbacks.onEvent?.('Trafic rétabli sur la zone.', 'info');
  }

  notifyPlayerCollision(vehicle) {
    if (!vehicle || vehicle.crashed || this.elapsed - (vehicle.lastPlayerHit || -10) < 8) return;
    vehicle.lastPlayerHit = this.elapsed;
    this.createAccident(vehicle, null, 'collision');
  }

  getNearestEmergency(position) {
    let nearest = null;
    let distance = Infinity;
    this.emergencies.forEach((emergency) => {
      if (!emergency.active) return;
      const current = emergency.model.position.distanceTo(position);
      if (current < distance) {
        nearest = emergency;
        distance = current;
      }
    });
    return nearest ? { emergency: nearest, distance } : null;
  }

  getTrafficStatus() {
    const active = this.vehicles.filter((vehicle) => vehicle.active && !vehicle.crashed);
    const average = active.length ? active.reduce((sum, vehicle) => sum + vehicle.speed, 0) / active.length : 0;
    if (this.accidents.length > 2 || average < 12) return 'TRÈS DENSE';
    if (this.accidents.length || average < 20) return 'RALENTISSEMENT';
    if (average < 25) return 'DENSE';
    return 'FLUIDE';
  }

  getMinimapData() {
    return {
      vehicles: this.vehicles.filter((vehicle) => vehicle.active).map((vehicle) => ({ x: vehicle.model.position.x, z: vehicle.model.position.z, crashed: vehicle.crashed })),
      accidents: this.accidents.map((accident) => ({ x: accident.position.x, z: accident.position.z })),
      emergencies: this.emergencies.filter((emergency) => emergency.active).map((emergency) => ({ x: emergency.model.position.x, z: emergency.model.position.z }))
    };
  }
}

function emergencyLabel(type) {
  return type === 'pompiers' ? 'Pompiers' : type === 'samu' ? 'SAMU' : type === 'gendarmerie' ? 'Gendarmerie' : 'Police';
}

export { TYPE_LABELS, ROAD_LENGTH };
