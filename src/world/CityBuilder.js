import * as THREE from 'three';
import { RoadFactory } from './RoadFactory.js';
import { BuildingFactory } from './BuildingFactory.js';
import { PropFactory } from './PropFactory.js';
import { VegetationFactory } from './VegetationFactory.js';
import { Vehicle } from '../entities/Vehicle.js';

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
    this.vehicles = [];
    this.sunLight = null;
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

    onProgress(0.6, 'Constructing detached suburban homes, yards & fences...');
    this._buildNeighborhoodLots();
    this._buildDistantSuburbs();

    onProgress(0.8, 'Growing mature trees, hedges, gardens & grass...');
    this._buildNaturalVegetation();
    this.vegetationFactory.finalizeInstancedMeshes();

    onProgress(0.92, 'Installing utility poles, power lines & vehicles...');
    this._buildInfrastructureAndVehicles();
    this.propFactory.finalizePowerLines();

    this.collisionSystem.setWorldBounds(-76, 76, -76, 76);
    onProgress(1.0, 'Oakwood Suburbs ready.');
  }

  update(dt, _elapsedSec, input) {
    for (let i = 0; i < this.vehicles.length; i++) {
      this.vehicles[i].update(dt, input);
    }
  }

  _setupAtmosphereAndLighting() {
    this.scene.background = new THREE.Color(0xbcd8f0);
    this.scene.fog = new THREE.FogExp2(0xcfe1f0, 0.0032);

    const sunPos = new THREE.Vector3(52, 54, -34);
    const sunDir = sunPos.clone().normalize();

    const skyGeo = new THREE.SphereGeometry(280, 32, 20);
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
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(worldPosition.xyz);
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
    sunLight.shadow.camera.far = 210;
    const d = 78;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    this.sunLight = sunLight;
    this.scene.add(sunLight);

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
      }
    ];

    for (let i = 0; i < lots.length; i++) {
      const lot = lots[i];
      const { garFrontWorld, porchFrontWorld, garageW } = this.buildingFactory.createHouse(lot);

      // Connect concrete driveway cleanly from garage door to street curb
      if (lot.facing === 'south' || lot.facing === 'north') {
        const driveLen = Math.abs(lot.streetZ - garFrontWorld.z);
        const driveCenterZ = (lot.streetZ + garFrontWorld.z) * 0.5;
        this.roadFactory.addDriveway(garFrontWorld.x, driveCenterZ, garageW * 0.86, driveLen, lot.facing);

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
        if (i % 2 === 0) {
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
      }
    }
  }

  _buildDistantSuburbs() {
    // Low-cost distant horizon treeline & subtle neighbor silhouettes outside playable bounds
    const distantGroup = new THREE.Group();
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xb7b1a5, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x4f4e4d, roughness: 0.9 });
    const geoB = new THREE.BoxGeometry(10, 4.5, 8);
    const geoR = new THREE.ConeGeometry(7.2, 2.8, 4);
    this._disposables.push(houseMat, roofMat, geoB, geoR);

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = 98 + (i % 3) * 14;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;

      // Keep road extensions open
      if (Math.abs(bx) < 8 || Math.abs(bz) < 8) continue;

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
        const targetRes = sq === 'low' ? 512 : sq === 'medium' ? 1024 : 2048;
        const frustum = sq === 'low' ? 48 : sq === 'medium' ? 66 : 80;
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
      const scale = Math.max(0.4, (settings.viewDistance * 0.86) / 280);
      this.skyDome.scale.setScalar(scale);
    }
    if (this.distantGroup && settings.viewDistance) {
      this.distantGroup.visible = settings.viewDistance >= 165;
    }

    this.vegetationFactory.setGraphicsQuality(settings);
    this.buildingFactory.setLodLevel(settings.lodLevel);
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
      [-64, -30, 1.25],
      [-64, 30, 1.2],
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
      [70, 10, 1.3]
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

    // 4. Parked & Drivable Suburban Vehicles (Sedan, SUV, Pickup, Sports Car & Motorbikes)
    const vehicleSpecs = [
      {
        type: 'car',
        variant: 'sedan',
        x: 5.5,
        y: 0.14,
        z: -9.8,
        rotY: Math.PI,
        color: 0x2563eb,
        modelName: 'Family Blue Sedan'
      },
      {
        type: 'car',
        variant: 'suv',
        x: -15.5,
        y: 0.14,
        z: 8.8,
        rotY: 0,
        color: 0x0f766e,
        modelName: 'Suburban Forest SUV'
      },
      {
        type: 'car',
        variant: 'pickup',
        x: 26.5,
        y: 0.14,
        z: -9.8,
        rotY: Math.PI,
        color: 0xc8cdd4,
        modelName: 'Silver Suburban Pickup'
      },
      {
        type: 'car',
        variant: 'sport',
        x: -10.5,
        y: 0,
        z: -2.8,
        rotY: Math.PI / 2,
        color: 0xdc2626,
        modelName: 'Maple Crimson Sports'
      },
      {
        type: 'car',
        variant: 'sedan',
        x: 11.5,
        y: 0,
        z: 2.8,
        rotY: -Math.PI / 2,
        color: 0xe2e8f0,
        modelName: 'Pearl Street Sedan'
      },
      {
        type: 'bike',
        variant: 'sportbike',
        x: -3.8,
        y: 0,
        z: 2.8,
        rotY: -Math.PI / 2,
        color: 0x0ea5e9,
        modelName: 'Suburban Street Moto'
      },
      {
        type: 'bike',
        variant: 'cruiser',
        x: 15.6,
        y: 0.14,
        z: 9.5,
        rotY: Math.PI,
        color: 0xd97706,
        modelName: 'Oakwood Cruiser Bike'
      }
    ];

    for (const spec of vehicleSpecs) {
      this.vehicles.push(
        new Vehicle(this.scene, this.collisionSystem, {
          ...spec,
          onImpact: this.vehicleCallbacks.onImpact,
          onHorn: this.vehicleCallbacks.onHorn
        })
      );
    }
  }

  dispose() {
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
