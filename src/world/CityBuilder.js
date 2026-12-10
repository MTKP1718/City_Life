import * as THREE from 'three';
import { RoadFactory } from './RoadFactory.js';
import { BuildingFactory } from './BuildingFactory.js';
import { PropFactory } from './PropFactory.js';
import { VegetationFactory } from './VegetationFactory.js';
import { PedestrianSystem } from './PedestrianSystem.js';
import { TrafficSignalController } from './TrafficSignalController.js';
import { TrafficSystem } from './TrafficSystem.js';
import { HouseholdSystem } from './HouseholdSystem.js';
import { GameClock } from './GameClock.js';
import { BridgeFactory } from './BridgeFactory.js';
import { TownCoastBuilder } from './TownCoastBuilder.js';
import { ExhaustEffectSystem } from './ExhaustEffectSystem.js';
import { AnimalSystem } from '../entities/AnimalSystem.js';
import { Vehicle } from '../entities/Vehicle.js';
import { Helicopter } from '../entities/Helicopter.js';
import { Ship } from '../entities/Ship.js';
import { Airplane } from '../entities/Airplane.js';
import { createNPCAppearance } from '../entities/NPCMeshBuilder.js';

/**
 * Orchestrates the realistic suburban neighborhood ("Oakwood Suburbs"):
 * sunny sky & natural daytime lighting, connected residential streets,
 * varied 1- & 2-storey detached houses, instanced vegetation, utility poles & wires,
 * yard fences/mailboxes/bins, and drivable vehicles.
 */
export class CityBuilder {
  constructor(scene, collisionSystem, isMobile = false, vehicleCallbacks = {}) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.isMobile = isMobile;
    this.vehicleCallbacks = vehicleCallbacks;

    this.roadFactory = new RoadFactory(scene, collisionSystem);
    this.buildingFactory = new BuildingFactory(scene, collisionSystem);
    this.propFactory = new PropFactory(scene, collisionSystem);
    this.vegetationFactory = new VegetationFactory(scene, collisionSystem, isMobile);
    this.bridgeFactory = new BridgeFactory(scene, collisionSystem);
    this.townCoastBuilder = new TownCoastBuilder(scene, collisionSystem, isMobile);
    this.animalSystem = new AnimalSystem(scene, collisionSystem, isMobile);
    this.exhaustSystem = new ExhaustEffectSystem(scene, 64);
    this.vehicleAudio = vehicleCallbacks.vehicleAudio || null;
    this.gameClock = new GameClock(8.5, 1 / 32);
    this.householdSystem = new HouseholdSystem();
    this.trafficSignals = null;
    this.trafficSystem = null;
    this.pedestrianSystem = null;
    this.residentialLots = [];
    this.marketInfo = null;
    this.parkInfo = null;
    this.marketKeeperResident = null;
    this.missionManager = null;
    this.vehicles = [];
    this.helicopters = [];
    this.ships = [];
    this.airplanes = [];
    this.sunLight = null;
    this._sunOffset = new THREE.Vector3(52, 54, -34);
    this.skyDome = null;
    this.distantGroup = null;
    this._currentShadowRes = null;
    this._disposables = [];
  }

  build(onProgress = () => {}) {
    onProgress(0.15, 'Setting up sunny daytime sky & natural lighting...');
    this._setupAtmosphereAndLighting();

    onProgress(0.35, 'Laying residential streets, curbs & sidewalks...');
    this.roadFactory.buildSuburbanStreets();

    onProgress(0.55, 'Constructing detached suburban homes, yards & fences...');
    this._buildNeighborhoodLots();
    this._buildDistantSuburbs();

    onProgress(0.68, 'Growing mature trees, hedges, gardens & grass...');
    this._buildNaturalVegetation();
    this.vegetationFactory.finalizeInstancedMeshes();

    onProgress(0.78, 'Spanning Oakwood Harbor Bridge, Downtown, Park & Beach...');
    this.bridgeFactory.buildRiverAndBridge();
    const townVehicles = this.townCoastBuilder.build(this._getVehicleCallbacks());
    if (Array.isArray(townVehicles) && townVehicles.length > 0) {
      this.vehicles.push(...townVehicles);
    }

    // Expanded minimap footprints for river channel, sandy beach, ocean, and parks
    this.collisionSystem.addMinimapRect(96, 0, 46, 330, 'water');
    this.collisionSystem.addMinimapRect(340, 0, 165, 360, 'water');
    this.collisionSystem.addMinimapRect(244, 0, 28, 264, 'sand');
    this.collisionSystem.addMinimapRect(0, 66.2, 22, 16, 'park');
    this.collisionSystem.addMinimapRect(180, 30, 46, 42, 'park');

    onProgress(0.88, 'Installing traffic signals, vehicles, wildlife & households...');
    this.trafficSignals = new TrafficSignalController(this.scene, this.collisionSystem);
    this._buildInfrastructureAndVehicles();
    this.propFactory.finalizePowerLines();

    const townZones = this.townCoastBuilder.getAnimalZones();
    const oakwoodPark = this.parkInfo?.centerPos || new THREE.Vector3(0, 0.14, 66.2);
    this.animalSystem.populate({
      ...townZones,
      parkAnchors: [
        { x: oakwoodPark.x, y: oakwoodPark.y, z: oakwoodPark.z, radius: 7.2, label: 'oakwood-park' },
        { x: -18, y: 0.14, z: 7.1, radius: 6.5, label: 'oakwood-maple-west' },
        { x: 20, y: 0.14, z: -7.1, radius: 6.5, label: 'oakwood-maple-east' },
        ...(townZones.parkAnchors || [])
      ],
      townPlazas: [
        { x: -16, y: 0.02, z: 22, radius: 4.5, label: 'oakwood-yard-sw' },
        { x: 18, y: 0.02, z: -23, radius: 4.5, label: 'oakwood-yard-ne' },
        ...(townZones.townPlazas || [])
      ]
    });

    this.pedestrianSystem = new PedestrianSystem(
      this.scene,
      this.collisionSystem,
      this.propFactory.benches,
      this.isMobile,
      this.trafficSignals,
      this.householdSystem,
      this.gameClock
    );
    // Snap each house anchor to its nearest pedestrian sidewalk node, then populate persistent families
    for (const lotEntry of this.residentialLots) {
      lotEntry.homeNodeId = this.pedestrianSystem.findNearestNode(lotEntry.sidewalkPos).id;
    }
    this.householdSystem.registerResidentialBuildings(this.residentialLots);
    this.pedestrianSystem.populateInitial(new THREE.Vector3(0, 0.14, 7.1));

    this.trafficSystem = new TrafficSystem(
      this.scene,
      this.collisionSystem,
      this.trafficSignals,
      {
        ...this._getVehicleCallbacks(),
        onPlayerBoard: (veh) => this._handleTrafficVehicleBoarded(veh)
      },
      this.isMobile
    );

    this.collisionSystem.setWorldBounds(-85, 430, -188, 185);
    this._optimizeScenePerformance();
    onProgress(1.0, 'Oakwood Suburbs, Airport, Port & Bay Coast ready.');
  }

  _optimizeScenePerformance() {
    const dynamicRoots = [];
    if (this.skyDome) dynamicRoots.push(this.skyDome);
    if (this.sunLight) dynamicRoots.push(this.sunLight, this.sunLight.target);
    if (this.exhaustSystem?.group) dynamicRoots.push(this.exhaustSystem.group);
    if (this.trafficSignals?.group) dynamicRoots.push(this.trafficSignals.group);
    if (this.trafficSignals?.lights) {
      for (const l of this.trafficSignals.lights) {
        if (l?.group) dynamicRoots.push(l.group);
      }
    }
    if (this.pedestrianSystem?.pool) {
      for (const npc of this.pedestrianSystem.pool) {
        if (npc?.group) dynamicRoots.push(npc.group);
        if (npc?.root) dynamicRoots.push(npc.root);
      }
    }
    if (this.trafficSystem?.pool) {
      for (const tv of this.trafficSystem.pool) {
        if (tv?.vehicle?.group) dynamicRoots.push(tv.vehicle.group);
        if (tv?.driverGroup) dynamicRoots.push(tv.driverGroup);
      }
    }
    if (this.animalSystem?.animals) {
      for (const a of this.animalSystem.animals) {
        if (a?.group) dynamicRoots.push(a.group);
      }
    }
    for (const v of this.vehicles) {
      if (v?.group) dynamicRoots.push(v.group);
    }
    if (this.buildingFactory?.doors) {
      for (const d of this.buildingFactory.doors) {
        if (d?.pivot) dynamicRoots.push(d.pivot);
        if (d?.rightPivot) dynamicRoots.push(d.rightPivot);
      }
    }
    if (this.townCoastBuilder) {
      for (const d of this.townCoastBuilder.doors || []) {
        if (d?.pivot) dynamicRoots.push(d.pivot);
      }
      for (const s of this.townCoastBuilder.airportStaff || []) {
        if (s?.root) dynamicRoots.push(s.root);
      }
      for (const j of this.townCoastBuilder._fountainJets || []) {
        if (j?.mesh) dynamicRoots.push(j.mesh);
      }
      if (this.townCoastBuilder._oceanMesh) dynamicRoots.push(this.townCoastBuilder._oceanMesh);
      if (this.townCoastBuilder._surfMesh) dynamicRoots.push(this.townCoastBuilder._surfMesh);
    }
    if (this.bridgeFactory?.riverMesh) dynamicRoots.push(this.bridgeFactory.riverMesh);

    for (let i = 0; i < dynamicRoots.length; i++) {
      dynamicRoots[i].traverse?.((n) => {
        n.userData._dynamicEntity = true;
      });
    }

    const sizeVec = new THREE.Vector3();
    this.scene.updateMatrixWorld(true);

    this.scene.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
      if (obj.userData._dynamicEntity) return;

      // Skip matrix recomputation on thousands of static world detail meshes
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;

      if (obj.castShadow) {
        const geom = obj.geometry;
        if (geom) {
          if (!geom.boundingBox) geom.computeBoundingBox();
          geom.boundingBox.getSize(sizeVec);
          const dx = sizeVec.x * Math.abs(obj.scale.x);
          const dy = sizeVec.y * Math.abs(obj.scale.y);
          const dz = sizeVec.z * Math.abs(obj.scale.z);
          const maxDim = Math.max(dx, dy, dz);
          const minDim = Math.min(dx, dy, dz);
          // Only major architectural structures cast shadows; disable stairs, trims, rails & small furniture
          if (
            maxDim < 1.55 ||
            (dy < 0.28 && Math.min(dx, dz) < 1.0) ||
            (dy < 1.35 && minDim < 1.2 && maxDim < 2.8) ||
            (dy < 0.28 && Math.max(dx, dz) > 4)
          ) {
            obj.castShadow = false;
          }
        }
      }
    });
  }

  _getVehicleCallbacks() {
    return {
      onImpact: this.vehicleCallbacks.onImpact,
      onHorn: this.vehicleCallbacks.onHorn,
      exhaustSystem: this.exhaustSystem,
      vehicleAudio: this.vehicleAudio,
      isMissionActive: () => Boolean(this.missionManager?.getActiveMission()),
      onAbandonedDespawn: (veh) => this._handleVehicleDespawn(veh)
    };
  }

  _handleTrafficVehicleBoarded(veh) {
    if (veh && !this.vehicles.includes(veh)) {
      this.vehicles.push(veh);
    }
  }

  _handleVehicleDespawn(veh) {
    const idx = this.vehicles.indexOf(veh);
    if (idx !== -1) {
      this.vehicles.splice(idx, 1);
    }
    const hIdx = this.helicopters.indexOf(veh);
    if (hIdx !== -1) {
      this.helicopters.splice(hIdx, 1);
    }
    const sIdx = this.ships.indexOf(veh);
    if (sIdx !== -1) {
      this.ships.splice(sIdx, 1);
    }
    const aIdx = this.airplanes.indexOf(veh);
    if (aIdx !== -1) {
      this.airplanes.splice(aIdx, 1);
    }
    this.trafficSystem?.handleAbandonedVehicle(veh);
    this.vehicleCallbacks.onVehicleClearToast?.('Vehicle cleared to keep roads open.');
  }

  attachMissionManager(missionManager) {
    this.missionManager = missionManager;
    this.pedestrianSystem?.setMissionManager(missionManager);
    this.pedestrianSystem?.refreshMissionRoles(new THREE.Vector3(0, 0.14, 7.1));
  }

  getMissionAnchors() {
    return {
      houses: this.residentialLots,
      marketFront: this.marketInfo.frontPos,
      keeperPos: this.marketInfo.keeperPos,
      parkCenter: this.parkInfo.centerPos,
      crosswalkMaple: new THREE.Vector3(16.5, 0.14, 7.1),
      elmCedarCorner: new THREE.Vector3(-31.1, 0.14, -44.9),
      marketKeeperId: this.marketKeeperResident?.npcId,
      marketKeeperResident: this.marketKeeperResident
    };
  }

  notifyHorn(sourcePos) {
    this.pedestrianSystem?.notifyHorn(sourcePos);
  }

  getStageStats() {
    return {
      clock: this.gameClock.formatTime(),
      phase: this.gameClock.getPhase(),
      households: this.householdSystem.getStats(),
      traffic: this.trafficSystem?.getStats(),
      pedestrians: this.pedestrianSystem?.getStats(),
      animals: this.animalSystem?.getStats(),
      helicopters: this.helicopters.length,
      ships: this.ships.length,
      airplanes: this.airplanes.length
    };
  }

  update(dt, elapsedSec, input, player = null) {
    this.gameClock.update(dt);
    this.trafficSignals?.update(dt);
    this.buildingFactory?.update?.(dt);
    this.bridgeFactory?.update(elapsedSec);
    this.townCoastBuilder?.update(dt, elapsedSec, player?.position || null);
    this.exhaustSystem?.update(dt);

    if (player) {
      if (this.skyDome) {
        this.skyDome.position.set(player.position.x, 0, player.position.z);
      }
      if (this.sunLight) {
        const tx = Math.round(player.position.x / 4) * 4;
        const tz = Math.round(player.position.z / 4) * 4;
        if (tx !== this._lastSunTx || tz !== this._lastSunTz) {
          this._lastSunTx = tx;
          this._lastSunTz = tz;
          this.sunLight.target.position.set(tx, 0, tz);
          this.sunLight.position.set(
            tx + this._sunOffset.x,
            this._sunOffset.y,
            tz + this._sunOffset.z
          );
          this.sunLight.target.updateMatrixWorld();
        }
      }
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      this.vehicles[i].update(dt, input);
    }
    this.trafficSystem?.update(dt, player?.position);
    this.animalSystem?.update(dt, elapsedSec, player?.position);
    if (this.pedestrianSystem && player) {
      this.pedestrianSystem.update(dt, player.position, player.velocity);
    }
  }

  _setupAtmosphereAndLighting() {
    this.scene.background = new THREE.Color(0xbcd8f0);
    this.scene.fog = new THREE.FogExp2(0xcfe1f0, 0.0014);

    const sunPos = this._sunOffset.clone();
    const sunDir = sunPos.clone().normalize();

    const skyGeo = new THREE.SphereGeometry(560, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x367ad0) },
        horizonColor: { value: new THREE.Color(0xdcebf7) },
        sunColor: { value: new THREE.Color(0xfff7e6) },
        sunDir: { value: sunDir }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = max(dir.y, 0.0);
          vec3 sky = mix(horizonColor, topColor, pow(h, 0.54));

          // Soft sunlit cloud wisps
          float cloudNoise = sin(dir.x * 7.0 + dir.z * 4.0) * cos(dir.z * 6.0 - dir.x * 3.0);
          float cloudBand = smoothstep(0.06, 0.44, h) * (1.0 - smoothstep(0.45, 0.85, h));
          float clouds = smoothstep(0.22, 0.76, cloudNoise) * cloudBand * 0.28;
          sky = mix(sky, vec3(0.98, 0.99, 1.0), clouds);

          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          sky += sunColor * pow(sunDot, 24.0) * 0.32;
          sky += sunColor * smoothstep(0.9965, 0.9994, sunDot) * 1.15;
          gl_FragColor = vec4(sky, 1.0);
        }
      `
    });
    this._disposables.push(skyGeo, skyMat);
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Natural sky-blue + lawn-green ground bounce hemisphere light
    const hemiLight = new THREE.HemisphereLight(0xd4e8ff, 0x576d42, 0.92);
    hemiLight.position.set(0, 70, 0);
    this.scene.add(hemiLight);

    // Warm angled afternoon sunlight casting realistic architectural & tree shadows
    const sunLight = new THREE.DirectionalLight(0xfff3de, 2.2);
    sunLight.position.copy(sunPos);
    sunLight.castShadow = true;
    const shadowRes = this.isMobile ? 1024 : 2048;
    this._currentShadowRes = shadowRes;
    sunLight.shadow.mapSize.width = shadowRes;
    sunLight.shadow.mapSize.height = shadowRes;
    sunLight.shadow.radius = 2.4;
    sunLight.shadow.camera.near = 12;
    sunLight.shadow.camera.far = 240;
    const d = 96;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    this.sunLight = sunLight;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);

    // Soft cool sky fill light from opposite side
    const fillLight = new THREE.DirectionalLight(0xa3c9f5, 0.42);
    fillLight.position.set(-48, 36, 40);
    this.scene.add(fillLight);
  }

  _buildNeighborhoodLots() {
    const lots = [
      // Maple Ave - North side (facing South)
      {
        x: -21, z: -17.5, facing: 'south', stories: 1.5, mainW: 9.6, mainD: 8.2,
        sidingHex: '#8496a6', roofHex: '#52575e', roofStyle: 'gable',
        doorColor: 0x4b5563, shutterColor: 0x2c343d, hasBrickBase: false,
        hasDormer: true, widePorch: true,
        garageSide: 'left', fenceStyle: 'vinyl-privacy', streetZ: -4.5, addressLabel: '102 MAPLE AVE'
      },
      {
        x: 0, z: -17.5, facing: 'south', stories: 2, mainW: 9.4, mainD: 8.6,
        sidingHex: '#ccc6ba', roofHex: '#4f545c', roofStyle: 'gable',
        doorColor: 0x1e40af, shutterColor: 0x252d38, hasBrickBase: false,
        widePorch: true,
        garageSide: 'right', fenceStyle: 'vinyl-privacy', streetZ: -4.5,
        enterable: true, addressLabel: '104 MAPLE AVE'
      },
      {
        x: 21, z: -17.5, facing: 'south', stories: 1.5, mainW: 9.4, mainD: 8.4,
        sidingHex: '#8fae93', roofHex: '#a36234', roofStyle: 'gable',
        doorColor: 0x3b4d3b, shutterColor: 0x2a3038, hasBrickBase: false,
        hasDormer: true, widePorch: true,
        garageSide: 'right', fenceStyle: 'vinyl-privacy', streetZ: -4.5, addressLabel: '106 MAPLE AVE'
      },

      // Maple Ave - South side (facing North)
      {
        x: -21, z: 17.5, facing: 'north', stories: 2, mainW: 9.2, mainD: 8.4,
        sidingHex: '#d9d3c7', roofHex: '#454a52', roofStyle: 'gable',
        doorColor: 0x8b3a2b, shutterColor: 0x293241, hasBrickBase: true,
        widePorch: true,
        garageSide: 'right', fenceStyle: 'vinyl-privacy', streetZ: 4.5,
        enterable: true, addressLabel: '107 MAPLE AVE'
      },
      {
        x: 0, z: 17.5, facing: 'north', stories: 1.5, mainW: 9.8, mainD: 8.4,
        sidingHex: '#93a698', roofHex: '#8c5835', roofStyle: 'gable',
        doorColor: 0x4b5563, shutterColor: 0x2f3834, hasBrickBase: false,
        hasDormer: true, widePorch: true,
        garageSide: 'left', fenceStyle: 'vinyl-privacy', streetZ: 4.5, addressLabel: '105 MAPLE AVE'
      },
      {
        x: 21, z: 17.5, facing: 'north', stories: 1.5, mainW: 9.0, mainD: 8.2,
        sidingHex: '#7d8fa1', roofHex: '#4b5058', roofStyle: 'gable',
        doorColor: 0x2d4a44, shutterColor: 0x252c36, hasBrickBase: false,
        hasDormer: true, widePorch: true,
        garageSide: 'left', fenceStyle: 'wood-picket', streetZ: 4.5, addressLabel: '103 MAPLE AVE'
      },

      // Cedar St - South side (facing North)
      {
        x: -21, z: -34.5, facing: 'north', stories: 2, mainW: 9.2, mainD: 8.2,
        sidingHex: '#e6d8c5', roofHex: '#4f443d', roofStyle: 'gable',
        doorColor: 0x1d4ed8, shutterColor: 0x334155, hasBrickBase: true,
        garageSide: 'left', fenceStyle: 'wood-privacy', streetZ: -47.5, addressLabel: '202 CEDAR ST'
      },
      {
        x: 0, z: -34.5, facing: 'north', stories: 1, mainW: 9.8, mainD: 8.0,
        sidingHex: '#c8d6ca', roofHex: '#3f454d', roofStyle: 'hip',
        doorColor: 0x7c2d12, shutterColor: 0x2f3e34, hasBrickBase: false,
        garageSide: 'right', fenceStyle: 'metal', streetZ: -47.5, addressLabel: '204 CEDAR ST'
      },
      {
        x: 21, z: -34.5, facing: 'north', stories: 2, mainW: 9.0, mainD: 8.4,
        sidingHex: '#ece9e2', roofHex: '#3d4147', roofStyle: 'gable',
        doorColor: 0x374151, shutterColor: 0x1f2937, hasBrickBase: true,
        garageSide: 'right', fenceStyle: 'wood-picket', streetZ: -47.5, addressLabel: '206 CEDAR ST'
      },

      // Willow Ln - North side (facing South)
      {
        x: -21, z: 34.5, facing: 'south', stories: 1, mainW: 9.6, mainD: 8.2,
        sidingHex: '#e2d7c5', roofHex: '#594a42', roofStyle: 'hip',
        doorColor: 0x1e3a8a, shutterColor: 0x3f4e4f, hasBrickBase: true,
        garageSide: 'right', fenceStyle: 'wood-privacy', streetZ: 47.5, addressLabel: '302 WILLOW LN'
      },
      {
        x: 0, z: 34.5, facing: 'south', stories: 2, mainW: 9.2, mainD: 8.4,
        sidingHex: '#d4dce6', roofHex: '#3b424c', roofStyle: 'gable',
        doorColor: 0x991b1b, shutterColor: 0x1e293b, hasBrickBase: false,
        garageSide: 'left', fenceStyle: 'wood-picket', streetZ: 47.5, addressLabel: '304 WILLOW LN'
      },
      {
        x: 21, z: 34.5, facing: 'south', stories: 2, mainW: 9.0, mainD: 8.0,
        sidingHex: '#e9e4da', roofHex: '#46413d', roofStyle: 'gable',
        doorColor: 0x155e75, shutterColor: 0x334155, hasBrickBase: true,
        garageSide: 'left', fenceStyle: 'metal', streetZ: 47.5, addressLabel: '306 WILLOW LN'
      },

      // Elm St - West side (facing East)
      {
        x: -56, z: -16, facing: 'east', stories: 2, mainW: 9.2, mainD: 8.2,
        sidingHex: '#dde3e9', roofHex: '#3f454e', roofStyle: 'gable',
        doorColor: 0x1e40af, shutterColor: 0x334155, hasBrickBase: false,
        garageSide: 'right', fenceStyle: 'wood-picket', streetX: -42.3, addressLabel: '402 ELM ST'
      },
      {
        x: -56, z: 16, facing: 'east', stories: 1, mainW: 9.6, mainD: 8.0,
        sidingHex: '#e5dccb', roofHex: '#544840', roofStyle: 'hip',
        doorColor: 0x7c2d12, shutterColor: 0x3f4e3f, hasBrickBase: true,
        garageSide: 'left', fenceStyle: 'wood-privacy', streetX: -42.3, addressLabel: '408 ELM ST'
      },

      // Birch Dr - East side (facing West)
      {
        x: 56, z: -16, facing: 'west', stories: 1, mainW: 9.5, mainD: 8.2,
        sidingHex: '#cfdacd', roofHex: '#4b4a46', roofStyle: 'hip',
        doorColor: 0x115e59, shutterColor: 0x2f3b32, hasBrickBase: true,
        garageSide: 'left', fenceStyle: 'wood-picket', streetX: 42.3, addressLabel: '502 BIRCH DR'
      },
      {
        x: 56, z: 16, facing: 'west', stories: 2, mainW: 9.2, mainD: 8.4,
        sidingHex: '#ece8e0', roofHex: '#3c424c', roofStyle: 'gable',
        doorColor: 0x991b1b, shutterColor: 0x1e293b, hasBrickBase: false,
        garageSide: 'right', fenceStyle: 'metal', streetX: 42.3, addressLabel: '508 BIRCH DR'
      },

      // Cedar St North - flanking Oakwood Market (indices 16..17)
      {
        x: -21, z: -68.5, facing: 'south', stories: 2, mainW: 9.2, mainD: 8.4,
        sidingHex: '#d7e0e8', roofHex: '#434a54', roofStyle: 'gable',
        doorColor: 0x1e40af, shutterColor: 0x263241, hasBrickBase: true,
        widePorch: true, garageSide: 'left', fenceStyle: 'vinyl-privacy',
        streetZ: -56.5, enterable: true, addressLabel: '207 CEDAR ST'
      },
      {
        x: 21, z: -68.5, facing: 'south', stories: 1.5, mainW: 9.4, mainD: 8.2,
        sidingHex: '#cbd5c8', roofHex: '#6b4f3b', roofStyle: 'gable',
        doorColor: 0x7c2d12, shutterColor: 0x2c3830, hasBrickBase: false,
        hasDormer: true, widePorch: true, garageSide: 'right', fenceStyle: 'wood-picket',
        streetZ: -56.5, enterable: true, addressLabel: '209 CEDAR ST'
      },

      // Willow Ln South - flanking Oakwood Community Park (indices 18..19)
      {
        x: -21, z: 68.5, facing: 'north', stories: 1.5, mainW: 9.4, mainD: 8.2,
        sidingHex: '#e5dac7', roofHex: '#4c525b', roofStyle: 'gable',
        doorColor: 0x155e75, shutterColor: 0x293540, hasBrickBase: false,
        hasDormer: true, widePorch: true, garageSide: 'right', fenceStyle: 'wood-privacy',
        streetZ: 56.5, enterable: true, addressLabel: '307 WILLOW LN'
      },
      {
        x: 21, z: 68.5, facing: 'north', stories: 2, mainW: 9.2, mainD: 8.4,
        sidingHex: '#c8d6de', roofHex: '#3c434d', roofStyle: 'gable',
        doorColor: 0x991b1b, shutterColor: 0x1e293b, hasBrickBase: true,
        widePorch: true, garageSide: 'left', fenceStyle: 'vinyl-privacy',
        streetZ: 56.5, enterable: true, addressLabel: '309 WILLOW LN'
      },

      // Elm St West - outer lots clear of 402/408 Elm St (indices 20..21)
      {
        x: -56.5, z: -36.5, facing: 'east', stories: 2, mainW: 9.2, mainD: 8.2,
        sidingHex: '#e6dfd1', roofHex: '#4d4640', roofStyle: 'gable',
        doorColor: 0x166534, shutterColor: 0x27352c, hasBrickBase: true,
        widePorch: true, garageSide: 'left', fenceStyle: 'wood-picket',
        streetX: -42.3, enterable: true, addressLabel: '405 ELM ST'
      },
      {
        x: -56.5, z: 36.5, facing: 'east', stories: 1.5, mainW: 9.4, mainD: 8.2,
        sidingHex: '#c9d7e0', roofHex: '#7c5338', roofStyle: 'gable',
        doorColor: 0x1e3a8a, shutterColor: 0x263140, hasBrickBase: false,
        hasDormer: true, widePorch: true, garageSide: 'right', fenceStyle: 'vinyl-privacy',
        streetX: -42.3, enterable: true, addressLabel: '407 ELM ST'
      }
    ];

    for (let i = 0; i < lots.length; i++) {
      const lot = lots[i];
      const { garFrontWorld, porchFrontWorld, garageW } = this.buildingFactory.createHouse(lot);

      // Compute garden & sidewalk anchor for persistent household assignment
      const fwd =
        lot.facing === 'south'
          ? new THREE.Vector3(0, 0, 1)
          : lot.facing === 'north'
            ? new THREE.Vector3(0, 0, -1)
            : lot.facing === 'east'
              ? new THREE.Vector3(1, 0, 0)
              : new THREE.Vector3(-1, 0, 0);
      const gardenPos = porchFrontWorld
        .clone()
        .addScaledVector(fwd, 1.35)
        .setY(0.14);
      const sidewalkPos =
        lot.facing === 'south' || lot.facing === 'north'
          ? new THREE.Vector3(porchFrontWorld.x, 0.14, lot.streetZ + (lot.facing === 'south' ? -2.6 : 2.6))
          : new THREE.Vector3(lot.streetX + (lot.facing === 'east' ? -2.6 : 2.6), 0.14, porchFrontWorld.z);

      this.residentialLots.push({
        buildingId: `house_${i + 1}`,
        addressLabel: lot.addressLabel,
        isCommercial: false,
        doorPos: porchFrontWorld.clone().setY(0.14),
        gardenPos,
        sidewalkPos,
        homeNodeId: null
      });

      // Connect concrete driveway cleanly from garage door to street curb
      if (lot.facing === 'south' || lot.facing === 'north') {
        const driveLen = Math.abs(lot.streetZ - garFrontWorld.z);
        const driveCenterZ = (lot.streetZ + garFrontWorld.z) * 0.5;
        this.roadFactory.addDriveway(garFrontWorld.x, driveCenterZ, garageW * 0.86, driveLen, lot.facing);

        // Front walkway apron connecting porch steps to perimeter sidewalk
        const sidewalkInnerZ = lot.streetZ + (lot.facing === 'south' ? -3.4 : 3.4);
        if (
          (lot.facing === 'south' && porchFrontWorld.z < sidewalkInnerZ) ||
          (lot.facing === 'north' && porchFrontWorld.z > sidewalkInnerZ)
        ) {
          this.roadFactory.addPorchWalkway(
            porchFrontWorld.x,
            (sidewalkInnerZ + porchFrontWorld.z) * 0.5,
            1.35,
            Math.abs(sidewalkInnerZ - porchFrontWorld.z) + 0.12,
            lot.facing
          );
        }

        // Mailbox at street verge beside driveway
        const mailOffset = lot.garageSide === 'right' ? 2.6 : -2.6;
        const curbSign = lot.facing === 'south' ? -0.9 : 0.9;
        this.propFactory.createMailbox(
          garFrontWorld.x + mailOffset,
          lot.streetZ + curbSign,
          lot.facing === 'south' ? 0 : Math.PI
        );

        // Garbage & recycling bins tucked beside garage
        const binOffset = lot.garageSide === 'right' ? garageW * 0.5 + 0.65 : -garageW * 0.5 - 0.65;
        this.propFactory.createGarbageBins(
          garFrontWorld.x + binOffset,
          garFrontWorld.z + (lot.facing === 'south' ? -1.4 : 1.4),
          0
        );

        // Front garden flowerbed & bushes flanking porch sides (leaving steps clear)
        const porchFwd = lot.facing === 'south' ? -0.45 : 0.45;
        this.vegetationFactory.addFlowerBed(porchFrontWorld.x - 3.3, porchFrontWorld.z + porchFwd, 1.8, 0.9, 0.12);
        this.vegetationFactory.addBush(porchFrontWorld.x + 3.0, porchFrontWorld.z + porchFwd, 0.85, 0.12);

        // Yard side/back fences
        const lotW = 19.5;
        const backZ = lot.facing === 'south' ? lot.z - 8.2 : lot.z + 8.2;
        const frontFenceZ = lot.facing === 'south' ? lot.z + 4.8 : lot.z - 4.8;
        this.propFactory.addFenceSpan(lot.x - lotW * 0.5, backZ, lot.x + lotW * 0.5, backZ, lot.fenceStyle);
        this.propFactory.addFenceSpan(lot.x - lotW * 0.5, backZ, lot.x - lotW * 0.5, frontFenceZ, lot.fenceStyle);
        this.propFactory.addFenceSpan(lot.x + lotW * 0.5, backZ, lot.x + lotW * 0.5, frontFenceZ, lot.fenceStyle);

        // Decorative front trimmed hedge flanking left of porch stairs (keeping stairs clear)
        if (i % 2 === 0 || i >= 16) {
          const hedgeZ = lot.facing === 'south' ? lot.streetZ - 4.4 : lot.streetZ + 4.4;
          const hx1 = porchFrontWorld.x - 4.4;
          const hx2 = porchFrontWorld.x - 1.3;
          this.vegetationFactory.addHedgeRow(hx1, hedgeZ, hx2, hedgeZ, 0.92, 0.65);
        }
      } else {
        // East or West facing lots along Elm St / Birch Dr
        const driveLen = Math.abs(lot.streetX - garFrontWorld.x);
        const driveCenterX = (lot.streetX + garFrontWorld.x) * 0.5;
        this.roadFactory.addDriveway(driveCenterX, garFrontWorld.z, garageW * 0.86, driveLen, lot.facing);

        const sidewalkInnerX = lot.streetX + (lot.facing === 'east' ? -3.4 : 3.4);
        if (
          (lot.facing === 'east' && porchFrontWorld.x < sidewalkInnerX) ||
          (lot.facing === 'west' && porchFrontWorld.x > sidewalkInnerX)
        ) {
          this.roadFactory.addPorchWalkway(
            (sidewalkInnerX + porchFrontWorld.x) * 0.5,
            porchFrontWorld.z,
            1.35,
            Math.abs(sidewalkInnerX - porchFrontWorld.x) + 0.12,
            lot.facing
          );
        }

        const curbSign = lot.facing === 'east' ? -0.9 : 0.9;
        this.propFactory.createMailbox(
          lot.streetX + curbSign,
          garFrontWorld.z + 2.6,
          lot.facing === 'east' ? Math.PI / 2 : -Math.PI / 2
        );
        this.propFactory.createGarbageBins(
          garFrontWorld.x + (lot.facing === 'east' ? -1.4 : 1.4),
          garFrontWorld.z + 3.2,
          Math.PI / 2
        );

        const porchFwd = lot.facing === 'east' ? -0.45 : 0.45;
        this.vegetationFactory.addFlowerBed(porchFrontWorld.x + porchFwd, porchFrontWorld.z - 3.2, 0.9, 1.8, 0.12);
        this.vegetationFactory.addBush(porchFrontWorld.x + porchFwd, porchFrontWorld.z + 3.0, 0.85, 0.12);

        const backX = lot.facing === 'east' ? lot.x - 8.2 : lot.x + 8.2;
        const frontFenceX = lot.facing === 'east' ? lot.x + 4.8 : lot.x - 4.8;
        this.propFactory.addFenceSpan(backX, lot.z - 9.5, backX, lot.z + 9.5, lot.fenceStyle);
        this.propFactory.addFenceSpan(backX, lot.z - 9.5, frontFenceX, lot.z - 9.5, lot.fenceStyle);
        this.propFactory.addFenceSpan(backX, lot.z + 9.5, frontFenceX, lot.z + 9.5, lot.fenceStyle);

        if (i >= 16) {
          const hedgeX = lot.facing === 'east' ? lot.streetX - 4.4 : lot.streetX + 4.4;
          const hedgeSign = garFrontWorld.z > porchFrontWorld.z ? -1 : 1;
          const hz1 = porchFrontWorld.z + hedgeSign * 1.3;
          const hz2 = porchFrontWorld.z + hedgeSign * 4.2;
          this.vegetationFactory.addHedgeRow(hedgeX, hz1, hedgeX, hz2, 0.92, 0.65);
        }
      }
    }

    // Community Commercial & Gathering Landmarks (non-residential — no family assigned)
    this.marketInfo = this.buildingFactory.createCornerMarket(0, -66.5);
    this.parkInfo = this.buildingFactory.createCommunityPark(0, 66.2);

    const keeperAppearance = createNPCAppearance(201, {
      gender: 'female',
      ageGroup: 'adult',
      name: 'Nora'
    });
    this.marketKeeperResident = {
      npcId: 'shopkeeper_nora',
      seed: 201,
      householdId: null,
      homeBuildingId: 'oakwood_market',
      addressLabel: 'OAKWOOD MARKET',
      fullName: 'Nora Vance',
      ageGroup: 'adult',
      role: 'Shopkeeper',
      appearance: keeperAppearance,
      homeGardenPos: this.marketInfo.keeperPos.clone(),
      homeSidewalkPos: this.marketInfo.keeperPos.clone(),
      homeNodeId: 'cn-mid',
      lastLocation: this.marketInfo.keeperPos.clone(),
      destinationNodeId: 'cn-mid',
      spawnedNpc: null
    };
  }

  _buildDistantSuburbs() {
    // Low-cost distant horizon treeline & subtle neighbor silhouettes outside expanded bounds
    // [-95..300, -145..145], keeping the +X ocean horizon (bx > 240) and river channel open
    const distantGroup = new THREE.Group();
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xb7b1a5, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x4f4e4d, roughness: 0.9 });
    const geoB = new THREE.BoxGeometry(10, 4.5, 8);
    const geoR = new THREE.ConeGeometry(7.2, 2.8, 4);
    this._disposables.push(houseMat, roofMat, geoB, geoR);

    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const rx = 175 + (i % 3) * 12;
      const rz = 205 + (i % 3) * 14;
      const bx = 65 + Math.cos(ang) * rx;
      const bz = Math.sin(ang) * rz;

      // Skip +X ocean horizon side & airport/runway north of Town
      if (bx > 235) continue;
      if (bx > 120 && bz < -118) continue;
      // Keep strictly outside expanded playable bounds [-95..435, -195..195]
      if (bx >= -95 && bx <= 435 && Math.abs(bz) <= 195) continue;
      // Keep Harbor river vista & west road extension open
      if (Math.abs(bx - 96) < 28) continue;
      if (bx < -95 && Math.abs(bz) < 12) continue;

      const box = new THREE.Mesh(geoB, houseMat);
      box.position.set(bx, 2.25, bz);
      box.rotation.y = ang;
      const roof = new THREE.Mesh(geoR, roofMat);
      roof.position.set(bx, 5.8, bz);
      roof.rotation.y = ang + Math.PI / 4;
      distantGroup.add(box, roof);
    }
    this.distantGroup = distantGroup;
    this.scene.add(distantGroup);
  }

  applyGraphicsSettings(settings) {
    if (this.sunLight) {
      const sq = settings.shadowQuality;
      if (sq === 'off') {
        this.sunLight.castShadow = false;
      } else {
        this.sunLight.castShadow = true;
        const targetRes = sq === 'low' ? 512 : sq === 'medium' ? 1024 : 1536;
        const frustum = sq === 'low' ? 40 : sq === 'medium' ? 52 : 68;
        if (this._currentShadowRes !== targetRes) {
          this._currentShadowRes = targetRes;
          this.sunLight.shadow.mapSize.set(targetRes, targetRes);
          this.sunLight.shadow.map?.dispose();
          this.sunLight.shadow.map = null;
        }
        this.sunLight.shadow.camera.left = -frustum;
        this.sunLight.shadow.camera.right = frustum;
        this.sunLight.shadow.camera.top = frustum;
        this.sunLight.shadow.camera.bottom = -frustum;
        this.sunLight.shadow.camera.updateProjectionMatrix();
      }
    }

    if (this.skyDome && settings.viewDistance) {
      const scale = Math.max(0.35, (settings.viewDistance * 1.18) / 560);
      this.skyDome.scale.setScalar(scale);
    }
    if (this.distantGroup && settings.viewDistance) {
      this.distantGroup.visible = settings.viewDistance >= 180;
    }

    this.vegetationFactory.setGraphicsQuality(settings);
    this.buildingFactory.setLodLevel(settings.lodLevel);
    this.townCoastBuilder?.applyGraphicsSettings(settings);
    this.animalSystem?.applyGraphicsSettings(settings);
    this.pedestrianSystem?.applyGraphicsSettings(settings);
    this.trafficSystem?.applyGraphicsSettings(settings);
  }

  _buildNaturalVegetation() {
    const species = ['oak', 'maple', 'birch'];

    // Mature roadside verge trees along Maple Ave, Cedar St, Willow Ln, Elm St, Birch Dr
    const roadsideTrees = [
      [-29, -5.4, 1.05],
      [-10.5, -5.4, 1.15],
      [10.5, -5.4, 1.0],
      [29, -5.4, 1.1],
      [-29, 5.4, 1.0],
      [-10.5, 5.4, 1.1],
      [10.5, 5.4, 1.15],
      [29, 5.4, 1.0],
      [-28, -46.6, 1.05],
      [11, -46.6, 1.1],
      [-11, 46.6, 1.05],
      [28, 46.6, 1.1],
      [-32.8, -26, 1.05],
      [-32.8, 26, 1.0],
      [32.8, -26, 1.1],
      [32.8, 26, 1.05]
    ];

    for (let i = 0; i < roadsideTrees.length; i++) {
      const [tx, tz, sc] = roadsideTrees[i];
      this.vegetationFactory.addMatureTree(tx, tz, sc, species[i % species.length]);
      this.vegetationFactory.scatterGrassPatch(tx, tz, 2.4, 24);
    }

    // Mature backyard & corner garden trees
    const yardTrees = [
      [-29, -26, 1.25],
      [-11, -26, 1.15],
      [11, -26, 1.2],
      [29, -26, 1.1],
      [-29, 26, 1.15],
      [-11, 26, 1.2],
      [11, 26, 1.1],
      [29, 26, 1.25],
      [-69, -30, 1.25],
      [-69, 30, 1.2],
      [64, -30, 1.2],
      [64, 30, 1.25],
      [-60, -64, 1.3],
      [0, -65, 1.25],
      [60, -64, 1.3],
      [-60, 64, 1.3],
      [0, 65, 1.25],
      [60, 64, 1.3],
      [-48, -5.4, 1.15],
      [48, -5.4, 1.15],
      [-48, 5.4, 1.1],
      [48, 5.4, 1.1],
      [-70, -10, 1.3],
      [65.5, 10, 1.3]
    ];

    for (let i = 0; i < yardTrees.length; i++) {
      const [tx, tz, sc] = yardTrees[i];
      this.vegetationFactory.addMatureTree(tx, tz, sc, species[(i + 1) % species.length]);
      this.vegetationFactory.scatterGrassPatch(tx, tz, 3.8, 45);
    }

    // Additional grass tufts scattered naturally across front lawn borders & parks
    const lawnPatches = [
      [-14, -10, 3.2, 55],
      [12, -10, 3.2, 55],
      [-14, 10, 3.2, 55],
      [12, 10, 3.2, 55],
      [-28, -11, 3.0, 45],
      [28, 11, 3.0, 45],
      [-48, -10, 3.5, 50],
      [48, 10, 3.5, 50],
      [-20, -64, 5.0, 70],
      [20, 64, 5.0, 70]
    ];
    for (const [gx, gz, rad, cnt] of lawnPatches) {
      this.vegetationFactory.scatterGrassPatch(gx, gz, rad, cnt);
    }
  }

  _buildInfrastructureAndVehicles() {
    // 1. Wooden Utility Poles & Overhead Electrical Wires along Maple Ave
    const maplePoles = [
      this.propFactory.createUtilityPole(-64, -5.5, 0, false),
      this.propFactory.createUtilityPole(-32.8, -5.5, 0, true),
      this.propFactory.createUtilityPole(-12.5, -5.5, 0, false),
      this.propFactory.createUtilityPole(12.5, -5.5, 0, false),
      this.propFactory.createUtilityPole(32.8, -5.5, 0, true),
      this.propFactory.createUtilityPole(64, -5.5, 0, false)
    ];
    for (let i = 0; i < maplePoles.length - 1; i++) {
      this.propFactory.connectUtilitySpan(maplePoles[i], maplePoles[i + 1]);
    }

    // Cross-street utility pole lines along Elm St & Birch Dr
    const elmNorth = this.propFactory.createUtilityPole(-32.8, -46.5, Math.PI / 2, false);
    const elmMidN = this.propFactory.createUtilityPole(-32.8, -24, Math.PI / 2, false);
    const elmMidS = this.propFactory.createUtilityPole(-32.8, 22, Math.PI / 2, false);
    const elmSouth = this.propFactory.createUtilityPole(-32.8, 46.5, Math.PI / 2, true);
    this.propFactory.connectUtilitySpan(elmNorth, elmMidN);
    this.propFactory.connectUtilitySpan(elmMidN, maplePoles[1]);
    this.propFactory.connectUtilitySpan(maplePoles[1], elmMidS);
    this.propFactory.connectUtilitySpan(elmMidS, elmSouth);

    const birchNorth = this.propFactory.createUtilityPole(32.8, -46.5, Math.PI / 2, false);
    const birchMidN = this.propFactory.createUtilityPole(32.8, -24, Math.PI / 2, false);
    const birchMidS = this.propFactory.createUtilityPole(32.8, 22, Math.PI / 2, false);
    const birchSouth = this.propFactory.createUtilityPole(32.8, 46.5, Math.PI / 2, true);
    this.propFactory.connectUtilitySpan(birchNorth, birchMidN);
    this.propFactory.connectUtilitySpan(birchMidN, maplePoles[4]);
    this.propFactory.connectUtilitySpan(maplePoles[4], birchMidS);
    this.propFactory.connectUtilitySpan(birchMidS, birchSouth);

    // 2. Residential Streetlights (kept clear of player spawn at X=0, Z=7.1)
    const lamps = [
      [-23, 5.4, Math.PI],
      [-8.5, 5.4, Math.PI],
      [23, 5.4, Math.PI],
      [-23, -46.6, 0],
      [23, -46.6, 0],
      [-23, 46.6, Math.PI],
      [23, 46.6, Math.PI]
    ];
    for (const [lx, lz, lrot] of lamps) {
      this.propFactory.createStreetlight(lx, lz, lrot);
    }

    // 3. Street Name & Traffic Signs
    this.propFactory.createStreetSign(-32.8, 5.5, 0, 'MAPLE AVE', 'ELM ST');
    this.propFactory.createStreetSign(32.8, -5.5, 0, 'MAPLE AVE', 'BIRCH DR');
    this.propFactory.createStreetSign(-32.8, -46.6, 0, 'CEDAR ST', 'ELM ST');
    this.propFactory.createStreetSign(32.8, 46.6, 0, 'WILLOW LN', 'BIRCH DR');

    this.propFactory.createTrafficSign(-32.8, -6.4, 0, 'stop');
    this.propFactory.createTrafficSign(32.8, 6.4, Math.PI, 'stop');
    this.propFactory.createTrafficSign(-18, 5.4, -Math.PI / 2, 'warning');
    this.propFactory.createTrafficSign(12, -5.4, Math.PI / 2, 'warning');

    // 3b. Suburban Sidewalk Park Benches (for pedestrian sitting activities)
    this.propFactory.createParkBench(9.2, 8.6, Math.PI);
    this.propFactory.createParkBench(-11.5, -8.6, 0);
    this.propFactory.createParkBench(11.5, -43.4, Math.PI);
    this.propFactory.createParkBench(-9.5, 43.4, 0);

    // 4. Parked & Drivable Suburban Vehicles (safely placed in driveways & marked roadside parking bays, clear of sidewalks/crossings)
    this.roadFactory.addRoadsideParkingBay(-20.0, -5.1, 'north');
    this.roadFactory.addRoadsideParkingBay(-16.8, 5.1, 'south');

    const vehicleSpecs = [
      {
        type: 'car',
        variant: 'sedan',
        x: 5.2,
        y: 0.14,
        z: -10.8,
        rotY: Math.PI,
        color: 0x2563eb,
        modelName: 'Family Blue Sedan'
      },
      {
        type: 'car',
        variant: 'suv',
        x: 5.4,
        y: 0.14,
        z: 10.8,
        rotY: 0,
        color: 0x0f766e,
        modelName: 'Suburban Forest SUV'
      },
      {
        type: 'car',
        variant: 'pickup',
        x: 26.2,
        y: 0.14,
        z: -10.8,
        rotY: Math.PI,
        color: 0xc8cdd4,
        modelName: 'Silver Suburban Pickup'
      },
      {
        type: 'car',
        variant: 'sport',
        x: -20.0,
        y: 0.04,
        z: -5.1,
        rotY: Math.PI / 2,
        color: 0xdc2626,
        modelName: 'Maple Crimson Sports'
      },
      {
        type: 'car',
        variant: 'sedan',
        x: -16.8,
        y: 0.04,
        z: 5.1,
        rotY: -Math.PI / 2,
        color: 0xe2e8f0,
        modelName: 'Pearl Street Sedan'
      },
      {
        type: 'bike',
        variant: 'sportbike',
        x: -26.3,
        y: 0.14,
        z: -10.6,
        rotY: Math.PI,
        color: 0x0ea5e9,
        modelName: 'Suburban Street Moto'
      },
      {
        type: 'bike',
        variant: 'cruiser',
        x: 26.0,
        y: 0.14,
        z: 10.6,
        rotY: 0,
        color: 0xd97706,
        modelName: 'Oakwood Cruiser Bike'
      }
    ];

    const vehicleCallbacks = this._getVehicleCallbacks();
    for (const spec of vehicleSpecs) {
      if (!this._isParkingSpotSafe(spec.x, spec.z, spec.type === 'bike' ? 1.1 : 1.9)) {
        continue;
      }
      this.vehicles.push(
        new Vehicle(this.scene, this.collisionSystem, {
          ...spec,
          ...vehicleCallbacks
        })
      );
    }

    // Spawn rooftop helipad helicopters (2 spaces H1 & H2 per helipad)
    const helipads = this.townCoastBuilder.getHelipadAnchors?.() || [];
    const heliColors = [0x0284c7, 0xdc2626, 0x0f766e, 0xd97706, 0x2563eb, 0x475569];
    const heliNames = [
      'SkyHawk Utility',
      'Harbor Rescue Heli',
      'Metro News Chopper',
      'Sunset Bay Charter',
      'Civic Air Cruiser',
      'Coastal Ranger Heli'
    ];
    let heliIdx = 0;
    for (const pad of helipads) {
      for (const spot of pad.spots || []) {
        const heli = new Helicopter(this.scene, this.collisionSystem, {
          x: spot.x,
          y: spot.y,
          z: spot.z,
          rotY: spot.yaw || 0,
          color: heliColors[heliIdx % heliColors.length],
          modelName: heliNames[heliIdx % heliNames.length],
          isHelipadAircraft: true,
          ...vehicleCallbacks
        });
        this.helicopters.push(heli);
        this.vehicles.push(heli);
        heliIdx += 1;
      }
    }

    // Spawn Sea Ship, Regional Jet Airplane, and Metro Bus from TownCoastBuilder transport anchors
    const transport = this.townCoastBuilder.getTransportAnchors?.();
    if (transport?.portBerth) {
      const ship = new Ship(this.scene, this.collisionSystem, {
        ...transport.portBerth,
        modelName: 'MV Oakwood Harbor',
        color: 0x1e3a5f,
        ...vehicleCallbacks
      });
      this.ships.push(ship);
      this.vehicles.push(ship);
    }

    if (transport?.runwayPlane) {
      const airplane = new Airplane(this.scene, this.collisionSystem, {
        ...transport.runwayPlane,
        modelName: 'Bayjet Regional 100',
        color: 0xf8fafc,
        ...vehicleCallbacks
      });
      this.airplanes.push(airplane);
      this.vehicles.push(airplane);
    }

    if (transport?.busStops?.length > 0) {
      const bs = transport.busStops[0];
      const bus = new Vehicle(this.scene, this.collisionSystem, {
        type: 'car',
        variant: 'bus',
        x: bs.x,
        y: bs.y,
        z: bs.z,
        rotY: bs.rotY,
        color: 0x0284c7,
        modelName: 'Oakwood Metro Bus',
        ...vehicleCallbacks
      });
      this.vehicles.push(bus);
    }
  }

  _isParkingSpotSafe(x, z, radius = 1.8) {
    // Reject any spot overlapping solid buildings/fences/trees/poles or other parked vehicles
    const colliders = this.collisionSystem.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.tag === 'sidewalk' || c.maxY <= 0.25) continue;
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return false;
      }
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const dx = x - v.position.x;
      const dz = z - v.position.z;
      const minSep = radius + v.collisionRadius;
      if (dx * dx + dz * dz < minSep * minSep) return false;
    }
    return true;
  }

  dispose() {
    for (const heli of this.helicopters) {
      heli?.dispose?.();
    }
    this.helicopters.length = 0;
    for (const ship of this.ships) {
      ship?.dispose?.();
    }
    this.ships.length = 0;
    for (const plane of this.airplanes) {
      plane?.dispose?.();
    }
    this.airplanes.length = 0;
    this.exhaustSystem?.dispose?.();
    this.animalSystem?.dispose();
    this.townCoastBuilder?.dispose();
    this.bridgeFactory?.dispose();
    this.pedestrianSystem?.dispose();
    this.trafficSignals?.dispose();
    this.roadFactory.dispose();
    this.buildingFactory.dispose();
    this.propFactory.dispose();
    this.vegetationFactory.dispose();
    for (const item of this._disposables) {
      item?.dispose?.();
    }
    this._disposables.length = 0;
  }
}
