import * as THREE from 'three';
import { Vehicle } from '../entities/Vehicle.js';
import { createNPCAppearance } from '../entities/NPCMeshBuilder.js';

const TRAFFIC_MODELS = [
  { variant: 'sedan', color: 0x475569, modelName: 'Slate Suburban Sedan' },
  { variant: 'suv', color: 0x1e3a5f, modelName: 'Navy Touring SUV' },
  { variant: 'pickup', color: 0x7c2d12, modelName: 'Rust Utility Pickup' },
  { variant: 'sport', color: 0xeab308, modelName: 'Sunburst Sport Coupe' },
  { variant: 'sedan', color: 0x334155, modelName: 'Charcoal Commuter Sedan' },
  { variant: 'suv', color: 0x3f6212, modelName: 'Olive Country SUV' },
  { variant: 'sedan', color: 0x0e7490, modelName: 'Coastal Teal Sedan' },
  { variant: 'sport', color: 0x9f1239, modelName: 'Burgundy Metro Coupe' }
];

const DRIVING_STYLES = [
  { name: 'cautious', cruiseSpeed: 7.4, followDist: 9.0, turnRate: 2.3 },
  { name: 'normal', cruiseSpeed: 8.8, followDist: 7.6, turnRate: 2.55 },
  { name: 'brisk', cruiseSpeed: 10.2, followDist: 6.8, turnRate: 2.8 }
];

/**
 * Manages lane-following AI traffic vehicles with visible NPC drivers,
 * traffic-light/stop-line compliance, safe following distance, pedestrian yielding,
 * and graphics-preset population scaling.
 */
export class TrafficSystem {
  constructor(scene, collisionSystem, trafficSignals, callbacks = {}, isMobile = false) {
    this.scene = scene;
    this.collisionSystem = collisionSystem;
    this.trafficSignals = trafficSignals;
    this.callbacks = callbacks;
    this.isMobile = isMobile;

    this.maxActiveTraffic = isMobile ? 4 : 8;
    this.poolSize = 8;
    this.nodes = [];
    this.nodeMap = new Map();
    this.agents = []; // { vehicle, style, currentNodeId, targetNodeId, nextQueue, hornCooldown, aiTimer }

    this._buildRoadLaneGraph();
    this._initTrafficPool();
  }

  _buildRoadLaneGraph() {
    const addNode = (id, x, z, stopRule = null) => {
      const node = {
        id,
        pos: new THREE.Vector3(x, 0, z),
        next: [],
        stopRule
      };
      this.nodes.push(node);
      this.nodeMap.set(id, node);
      return node;
    };

    const link = (aId, bId) => {
      const a = this.nodeMap.get(aId);
      const b = this.nodeMap.get(bId);
      if (a && b && !a.next.includes(bId)) {
        a.next.push(bId);
      }
    };

    // Right-hand driving lanes on the connected Oakwood Suburbs road network
    // Stop rules sit just ahead of zebra crossings & junction stop bars
    // --- Maple Ave Eastbound (z = +2.15) ---
    addNode('me-start', -64, 2.15);
    addNode('me-elm-stop', -46.8, 2.15, { axis: 'ew', type: 'junction', jx: -38, jz: 0 });
    addNode('me-elm-in', -38, 2.15);
    addNode('me-elm-out', -28, 2.15);
    addNode('me-mid-stop', 13.6, 2.15, { axis: 'ew', type: 'mid-maple' });
    addNode('me-birch-stop', 29.2, 2.15, { axis: 'ew', type: 'junction', jx: 38, jz: 0 });
    addNode('me-birch-in', 38, 2.15);
    addNode('me-birch-out', 48, 2.15);
    addNode('me-end', 64, 2.15);

    link('me-start', 'me-elm-stop');
    link('me-elm-stop', 'me-elm-in');
    link('me-elm-in', 'me-elm-out');
    link('me-elm-out', 'me-mid-stop');
    link('me-mid-stop', 'me-birch-stop');
    link('me-birch-stop', 'me-birch-in');
    link('me-birch-in', 'me-birch-out');
    link('me-birch-out', 'me-end');

    // --- Maple Ave Westbound (z = -2.15) ---
    addNode('mw-start', 64, -2.15);
    addNode('mw-birch-stop', 46.8, -2.15, { axis: 'ew', type: 'junction', jx: 38, jz: 0 });
    addNode('mw-birch-in', 38, -2.15);
    addNode('mw-birch-out', 28.5, -2.15);
    addNode('mw-mid-stop', 19.4, -2.15, { axis: 'ew', type: 'mid-maple' });
    addNode('mw-elm-stop', -29.2, -2.15, { axis: 'ew', type: 'junction', jx: -38, jz: 0 });
    addNode('mw-elm-in', -38, -2.15);
    addNode('mw-elm-out', -48, -2.15);
    addNode('mw-end', -64, -2.15);

    link('mw-start', 'mw-birch-stop');
    link('mw-birch-stop', 'mw-birch-in');
    link('mw-birch-in', 'mw-birch-out');
    link('mw-birch-out', 'mw-mid-stop');
    link('mw-mid-stop', 'mw-elm-stop');
    link('mw-elm-stop', 'mw-elm-in');
    link('mw-elm-in', 'mw-elm-out');
    link('mw-elm-out', 'mw-end');

    // Outer West Maple Ave U-loop turnaround at x = -66 (east side flows onto Harbor Bridge)
    addNode('loop-w-turn', -66, 0);
    link('mw-end', 'loop-w-turn');
    link('loop-w-turn', 'me-start');

    // --- Oakwood Harbor Bridge (x = 64..128, Eastbound z = +2.15, Westbound z = -2.15) ---
    addNode('br-e-1', 80, 2.15);
    addNode('br-e-mid', 96, 2.15);
    addNode('br-e-2', 112, 2.15);
    addNode('ge-bridge-end', 128, 2.15);
    link('me-end', 'br-e-1');
    link('br-e-1', 'br-e-mid');
    link('br-e-mid', 'br-e-2');
    link('br-e-2', 'ge-bridge-end');

    addNode('gw-bridge-start', 128, -2.15);
    addNode('br-w-2', 112, -2.15);
    addNode('br-w-mid', 96, -2.15);
    addNode('br-w-1', 80, -2.15);
    link('gw-bridge-start', 'br-w-2');
    link('br-w-2', 'br-w-mid');
    link('br-w-mid', 'br-w-1');
    link('br-w-1', 'mw-start');

    // --- Town Grand Ave (z = 0, Eastbound z = +2.15, Westbound z = -2.15) ---
    addNode('ge-market-stop', 139.5, 2.15);
    addNode('ge-market-in', 148, 2.15);
    addNode('ge-market-out', 157.5, 2.15);
    addNode('ge-mid', 184, 2.15);
    addNode('ge-ocean-stop', 211.5, 2.15);
    addNode('ge-ocean-in', 220, 2.15);
    link('ge-bridge-end', 'ge-market-stop');
    link('ge-market-stop', 'ge-market-in');
    link('ge-market-in', 'ge-market-out');
    link('ge-market-out', 'ge-mid');
    link('ge-mid', 'ge-ocean-stop');
    link('ge-ocean-stop', 'ge-ocean-in');

    addNode('gw-ocean-out', 210.5, -2.15);
    addNode('gw-mid', 184, -2.15);
    addNode('gw-market-stop', 156.5, -2.15);
    addNode('gw-market-in', 148, -2.15);
    addNode('gw-market-out', 138.5, -2.15);
    link('gw-ocean-out', 'gw-mid');
    link('gw-mid', 'gw-market-stop');
    link('gw-market-stop', 'gw-market-in');
    link('gw-market-in', 'gw-market-out');
    link('gw-market-out', 'gw-bridge-start');

    // --- Town Civic Blvd (z = -58, Eastbound z = -55.85, Westbound z = -60.15) ---
    addNode('ce2-market-out', 157.5, -55.85);
    addNode('ce2-mid', 184, -55.85);
    addNode('ce2-ocean-stop', 211.5, -55.85);
    addNode('ce2-ocean-in', 220, -55.85);
    link('ce2-market-out', 'ce2-mid');
    link('ce2-mid', 'ce2-ocean-stop');
    link('ce2-ocean-stop', 'ce2-ocean-in');

    addNode('cw2-ocean-out', 210.5, -60.15);
    addNode('cw2-mid', 184, -60.15);
    addNode('cw2-market-stop', 156.5, -60.15);
    addNode('cw2-market-in', 148, -60.15);
    link('cw2-ocean-out', 'cw2-mid');
    link('cw2-mid', 'cw2-market-stop');
    link('cw2-market-stop', 'cw2-market-in');

    // --- Town Harbor Blvd (z = +58, Eastbound z = +60.15, Westbound z = +55.85) ---
    addNode('he-market-out', 157.5, 60.15);
    addNode('he-mid', 184, 60.15);
    addNode('he-ocean-stop', 211.5, 60.15);
    addNode('he-ocean-in', 220, 60.15);
    link('he-market-out', 'he-mid');
    link('he-mid', 'he-ocean-stop');
    link('he-ocean-stop', 'he-ocean-in');

    addNode('hw-ocean-out', 210.5, 55.85);
    addNode('hw-mid', 184, 55.85);
    addNode('hw-market-stop', 156.5, 55.85);
    addNode('hw-market-in', 148, 55.85);
    link('hw-ocean-out', 'hw-mid');
    link('hw-mid', 'hw-market-stop');
    link('hw-market-stop', 'hw-market-in');

    // --- Town Market St (x = 148, Northbound x = 150.15, Southbound x = 145.85) ---
    addNode('mn-harbor-out', 150.15, 47.5);
    addNode('mn-grand-stop', 150.15, 9.0);
    addNode('mn-grand-in', 150.15, 0);
    addNode('mn-grand-out', 150.15, -10.5);
    addNode('mn-civic-stop', 150.15, -49.0);
    addNode('mn-civic-in', 150.15, -58);
    link('mn-harbor-out', 'mn-grand-stop');
    link('mn-grand-stop', 'mn-grand-in');
    link('mn-grand-in', 'mn-grand-out');
    link('mn-grand-out', 'mn-civic-stop');
    link('mn-civic-stop', 'mn-civic-in');

    addNode('ms-civic-out', 145.85, -47.5);
    addNode('ms-grand-stop', 145.85, -9.0);
    addNode('ms-grand-in', 145.85, 0);
    addNode('ms-grand-out', 145.85, 10.5);
    addNode('ms-harbor-stop', 145.85, 49.0);
    addNode('ms-harbor-in', 145.85, 58);
    link('ms-civic-out', 'ms-grand-stop');
    link('ms-grand-stop', 'ms-grand-in');
    link('ms-grand-in', 'ms-grand-out');
    link('ms-grand-out', 'ms-harbor-stop');
    link('ms-harbor-stop', 'ms-harbor-in');

    // --- Town Oceanfront Pkwy (x = 220, Northbound x = 222.15, Southbound x = 217.85) ---
    addNode('on-harbor-out', 222.15, 47.5);
    addNode('on-grand-stop', 222.15, 9.0);
    addNode('on-grand-in', 222.15, 0);
    addNode('on-grand-out', 222.15, -10.5);
    addNode('on-civic-stop', 222.15, -49.0);
    addNode('on-civic-in', 222.15, -58);
    link('on-harbor-out', 'on-grand-stop');
    link('on-grand-stop', 'on-grand-in');
    link('on-grand-in', 'on-grand-out');
    link('on-grand-out', 'on-civic-stop');
    link('on-civic-stop', 'on-civic-in');

    addNode('os-civic-out', 217.85, -47.5);
    addNode('os-grand-stop', 217.85, -9.0);
    addNode('os-grand-in', 217.85, 0);
    addNode('os-grand-out', 217.85, 10.5);
    addNode('os-harbor-stop', 217.85, 49.0);
    addNode('os-harbor-in', 217.85, 58);
    link('os-civic-out', 'os-grand-stop');
    link('os-grand-stop', 'os-grand-in');
    link('os-grand-in', 'os-grand-out');
    link('os-grand-out', 'os-harbor-stop');
    link('os-harbor-stop', 'os-harbor-in');

    // --- Cedar St (z = -49.85 Eastbound, z = -54.15 Westbound) ---
    addNode('ce-elm-stop', -46.8, -49.85, { axis: 'ew', type: 'junction', jx: -38, jz: -52 });
    addNode('ce-elm-in', -38, -49.85);
    addNode('ce-elm-out', -28.5, -49.85);
    addNode('ce-birch-stop', 29.2, -49.85, { axis: 'ew', type: 'junction', jx: 38, jz: -52 });
    addNode('ce-birch-in', 38, -49.85);
    link('ce-elm-stop', 'ce-elm-in');
    link('ce-elm-in', 'ce-elm-out');
    link('ce-elm-out', 'ce-birch-stop');
    link('ce-birch-stop', 'ce-birch-in');

    addNode('cw-birch-stop', 46.8, -54.15, { axis: 'ew', type: 'junction', jx: 38, jz: -52 });
    addNode('cw-birch-in', 38, -54.15);
    addNode('cw-birch-out', 28.5, -54.15);
    addNode('cw-elm-stop', -29.2, -54.15, { axis: 'ew', type: 'junction', jx: -38, jz: -52 });
    addNode('cw-elm-in', -38, -54.15);
    link('cw-birch-stop', 'cw-birch-in');
    link('cw-birch-in', 'cw-birch-out');
    link('cw-birch-out', 'cw-elm-stop');
    link('cw-elm-stop', 'cw-elm-in');

    // --- Willow Ln (z = +54.15 Eastbound, z = +49.85 Westbound) ---
    addNode('we-elm-stop', -46.8, 54.15, { axis: 'ew', type: 'junction', jx: -38, jz: 52 });
    addNode('we-elm-in', -38, 54.15);
    addNode('we-elm-out', -28.5, 54.15);
    addNode('we-birch-stop', 29.2, 54.15, { axis: 'ew', type: 'junction', jx: 38, jz: 52 });
    addNode('we-birch-in', 38, 54.15);
    link('we-elm-stop', 'we-elm-in');
    link('we-elm-in', 'we-elm-out');
    link('we-elm-out', 'we-birch-stop');
    link('we-birch-stop', 'we-birch-in');

    addNode('ww-birch-stop', 46.8, 49.85, { axis: 'ew', type: 'junction', jx: 38, jz: 52 });
    addNode('ww-birch-in', 38, 49.85);
    addNode('ww-birch-out', 28.5, 49.85);
    addNode('ww-elm-stop', -29.2, 49.85, { axis: 'ew', type: 'junction', jx: -38, jz: 52 });
    addNode('ww-elm-in', -38, 49.85);
    link('ww-birch-stop', 'ww-birch-in');
    link('ww-birch-in', 'ww-birch-out');
    link('ww-birch-out', 'ww-elm-stop');
    link('ww-elm-stop', 'ww-elm-in');

    // --- Elm St (x = -35.85 Northbound, x = -40.15 Southbound) ---
    addNode('en-willow-stop', -35.85, 60.5, { axis: 'ns', type: 'junction', jx: -38, jz: 52 });
    addNode('en-willow-in', -35.85, 52);
    addNode('en-willow-out', -35.85, 42.5);
    addNode('en-maple-stop', -35.85, 9.0, { axis: 'ns', type: 'junction', jx: -38, jz: 0 });
    addNode('en-maple-in', -35.85, 0);
    addNode('en-maple-out', -35.85, -11.0);
    addNode('en-cedar-stop', -35.85, -43.0, { axis: 'ns', type: 'junction', jx: -38, jz: -52 });
    addNode('en-cedar-in', -35.85, -52);
    link('en-willow-stop', 'en-willow-in');
    link('en-willow-in', 'en-willow-out');
    link('en-willow-out', 'en-maple-stop');
    link('en-maple-stop', 'en-maple-in');
    link('en-maple-in', 'en-maple-out');
    link('en-maple-out', 'en-cedar-stop');
    link('en-cedar-stop', 'en-cedar-in');

    addNode('es-cedar-stop', -40.15, -60.5, { axis: 'ns', type: 'junction', jx: -38, jz: -52 });
    addNode('es-cedar-in', -40.15, -52);
    addNode('es-cedar-out', -40.15, -42.5);
    addNode('es-maple-stop', -40.15, -9.0, { axis: 'ns', type: 'junction', jx: -38, jz: 0 });
    addNode('es-maple-in', -40.15, 0);
    addNode('es-maple-out', -40.15, 11.0);
    addNode('es-willow-stop', -40.15, 43.0, { axis: 'ns', type: 'junction', jx: -38, jz: 52 });
    addNode('es-willow-in', -40.15, 52);
    link('es-cedar-stop', 'es-cedar-in');
    link('es-cedar-in', 'es-cedar-out');
    link('es-cedar-out', 'es-maple-stop');
    link('es-maple-stop', 'es-maple-in');
    link('es-maple-in', 'es-maple-out');
    link('es-maple-out', 'es-willow-stop');
    link('es-willow-stop', 'es-willow-in');

    // --- Birch Dr (x = +40.15 Northbound, x = +35.85 Southbound) ---
    addNode('bn-willow-stop', 40.15, 60.5, { axis: 'ns', type: 'junction', jx: 38, jz: 52 });
    addNode('bn-willow-in', 40.15, 52);
    addNode('bn-willow-out', 40.15, 42.5);
    addNode('bn-maple-stop', 40.15, 9.0, { axis: 'ns', type: 'junction', jx: 38, jz: 0 });
    addNode('bn-maple-in', 40.15, 0);
    addNode('bn-maple-out', 40.15, -11.0);
    addNode('bn-cedar-stop', 40.15, -43.0, { axis: 'ns', type: 'junction', jx: 38, jz: -52 });
    addNode('bn-cedar-in', 40.15, -52);
    link('bn-willow-stop', 'bn-willow-in');
    link('bn-willow-in', 'bn-willow-out');
    link('bn-willow-out', 'bn-maple-stop');
    link('bn-maple-stop', 'bn-maple-in');
    link('bn-maple-in', 'bn-maple-out');
    link('bn-maple-out', 'bn-cedar-stop');
    link('bn-cedar-stop', 'bn-cedar-in');

    addNode('bs-cedar-stop', 35.85, -60.5, { axis: 'ns', type: 'junction', jx: 38, jz: -52 });
    addNode('bs-cedar-in', 35.85, -52);
    addNode('bs-cedar-out', 35.85, -42.5);
    addNode('bs-maple-stop', 35.85, -9.0, { axis: 'ns', type: 'junction', jx: 38, jz: 0 });
    addNode('bs-maple-in', 35.85, 0);
    addNode('bs-maple-out', 35.85, 11.0);
    addNode('bs-willow-stop', 35.85, 43.0, { axis: 'ns', type: 'junction', jx: 38, jz: 52 });
    addNode('bs-willow-in', 35.85, 52);
    link('bs-cedar-stop', 'bs-cedar-in');
    link('bs-cedar-in', 'bs-cedar-out');
    link('bs-cedar-out', 'bs-maple-stop');
    link('bs-maple-stop', 'bs-maple-in');
    link('bs-maple-in', 'bs-maple-out');
    link('bs-maple-out', 'bs-willow-stop');
    link('bs-willow-stop', 'bs-willow-in');

    // --- Intersection Turning Connections (turning cleanly through lane exit nodes) ---
    // Elm & Maple (-38, 0)
    link('me-elm-in', 'en-maple-out');
    link('me-elm-in', 'es-maple-out');
    link('mw-elm-in', 'en-maple-out');
    link('mw-elm-in', 'es-maple-out');
    link('en-maple-in', 'me-elm-out');
    link('en-maple-in', 'mw-elm-out');
    link('es-maple-in', 'me-elm-out');
    link('es-maple-in', 'mw-elm-out');

    // Birch & Maple (+38, 0)
    link('me-birch-in', 'bn-maple-out');
    link('me-birch-in', 'bs-maple-out');
    link('mw-birch-in', 'bn-maple-out');
    link('mw-birch-in', 'bs-maple-out');
    link('bn-maple-in', 'me-birch-out');
    link('bn-maple-in', 'mw-birch-out');
    link('bs-maple-in', 'me-birch-out');
    link('bs-maple-in', 'mw-birch-out');

    // Cedar & Elm (-38, -52) & Cedar & Birch (+38, -52)
    link('en-cedar-in', 'ce-elm-out');
    link('ce-elm-in', 'es-cedar-out');
    link('ce-birch-in', 'bs-cedar-out');
    link('bn-cedar-in', 'cw-birch-out');
    link('cw-elm-in', 'es-cedar-out');
    link('cw-birch-in', 'bs-cedar-out');

    // Willow & Elm (-38, 52) & Willow & Birch (+38, 52)
    link('es-willow-in', 'we-elm-out');
    link('we-elm-in', 'en-willow-out');
    link('we-birch-in', 'bn-willow-out');
    link('bs-willow-in', 'ww-birch-out');
    link('ww-elm-in', 'en-willow-out');
    link('ww-birch-in', 'bn-willow-out');

    // Fallback safe loops on boundary in-nodes (also routed through lane exit nodes)
    link('es-cedar-in', 'ce-elm-out');
    link('en-willow-in', 'we-elm-out');
    link('bs-cedar-in', 'cw-birch-out');
    link('bn-willow-in', 'ww-birch-out');

    // --- Town Intersection Turning Connections ---
    // Market St & Grand Ave (148, 0)
    link('ge-market-in', 'ge-market-out');
    link('ge-market-in', 'mn-grand-out');
    link('ge-market-in', 'ms-grand-out');
    link('gw-market-in', 'gw-market-out');
    link('gw-market-in', 'mn-grand-out');
    link('gw-market-in', 'ms-grand-out');
    link('mn-grand-in', 'mn-grand-out');
    link('mn-grand-in', 'ge-market-out');
    link('mn-grand-in', 'gw-market-out');
    link('ms-grand-in', 'ms-grand-out');
    link('ms-grand-in', 'ge-market-out');
    link('ms-grand-in', 'gw-market-out');

    // Oceanfront Pkwy & Grand Ave (220, 0)
    link('ge-ocean-in', 'on-grand-out');
    link('ge-ocean-in', 'os-grand-out');
    link('on-grand-in', 'on-grand-out');
    link('on-grand-in', 'gw-ocean-out');
    link('os-grand-in', 'os-grand-out');
    link('os-grand-in', 'gw-ocean-out');

    // Market St & Civic Blvd (148, -58) & Oceanfront Pkwy & Civic Blvd (220, -58)
    link('mn-civic-in', 'ce2-market-out');
    link('cw2-market-in', 'ms-civic-out');
    link('ce2-ocean-in', 'os-civic-out');
    link('on-civic-in', 'cw2-ocean-out');

    // Market St & Harbor Blvd (148, +58) & Oceanfront Pkwy & Harbor Blvd (220, +58)
    link('ms-harbor-in', 'he-market-out');
    link('hw-market-in', 'mn-harbor-out');
    link('he-ocean-in', 'on-harbor-out');
    link('os-harbor-in', 'hw-ocean-out');
  }

  _initTrafficPool() {
    // Spawn pool vehicles spaced widely across Oakwood, Harbor Bridge & Town without starving either district
    const initialSpawns = [
      { nodeId: 'me-elm-out', offsetFwd: 2.0 },
      { nodeId: 'mw-birch-stop', offsetFwd: -8.0 },
      { nodeId: 'en-maple-stop', offsetFwd: -14.0 },
      { nodeId: 'br-e-1', offsetFwd: 0.0 },
      { nodeId: 'ge-market-out', offsetFwd: 4.0 },
      { nodeId: 'os-civic-out', offsetFwd: 4.0 },
      { nodeId: 'ce-birch-stop', offsetFwd: -12.0 },
      { nodeId: 'hw-ocean-out', offsetFwd: 4.0 }
    ];

    for (let i = 0; i < this.poolSize; i++) {
      const modelSpec = TRAFFIC_MODELS[i % TRAFFIC_MODELS.length];
      const style = DRIVING_STYLES[i % DRIVING_STYLES.length];
      const spawn = initialSpawns[i];
      const startNode = this.nodeMap.get(spawn.nodeId);
      const targetId = startNode?.next[0] || 'me-mid-stop';
      const targetNode = this.nodeMap.get(targetId);

      const dir = new THREE.Vector3().subVectors(targetNode.pos, startNode.pos).normalize();
      const spawnPos = startNode.pos.clone().addScaledVector(dir, spawn.offsetFwd);
      const yaw = Math.atan2(dir.x, dir.z);

      const driverAppearance = createNPCAppearance(100 + i * 3);
      const vehicle = new Vehicle(this.scene, this.collisionSystem, {
        type: 'car',
        variant: modelSpec.variant,
        x: spawnPos.x,
        y: 0,
        z: spawnPos.z,
        rotY: yaw,
        color: modelSpec.color,
        modelName: modelSpec.modelName,
        isTraffic: true,
        driverAppearance,
        onImpact: this.callbacks.onImpact,
        onHorn: this.callbacks.onHorn,
        isMissionActive: this.callbacks.isMissionActive,
        onAbandonedDespawn: this.callbacks.onAbandonedDespawn,
        onPlayerBoard: (veh) => this._handlePlayerBoard(veh)
      });

      const active = i < this.maxActiveTraffic;
      vehicle.mesh.visible = active;
      this.agents.push({
        id: i,
        active,
        vehicle,
        style,
        driverAppearance,
        currentNodeId: startNode.id,
        targetNodeId: targetNode.id,
        hornCooldown: 0,
        blockedTimer: 0,
        standoffTimer: 0,
        unstickReverseTimer: 0,
        junctionWaitTimer: 0,
        jammedTimer: 0
      });
    }
  }

  _handlePlayerBoard(vehicle) {
    const agent = this.agents.find((a) => a.vehicle === vehicle);
    if (!agent) return;
    // Hand ownership over to player cleanly
    agent.active = false;
    vehicle.isTraffic = false;
    this.callbacks.onPlayerBoard?.(vehicle);
  }

  handleAbandonedVehicle(vehicle) {
    const agent = this.agents.find((a) => a.vehicle === vehicle);
    if (!agent) return;
    agent.active = false;
    agent.blockedTimer = 0;
    agent.standoffTimer = 0;
    agent.junctionWaitTimer = 0;
    agent.jammedTimer = 0;
    agent.unstickReverseTimer = 0;
    vehicle.speed = 0;
    vehicle.isBraking = false;
    vehicle.isTraffic = false;
    if (this.collisionSystem?.vehicles) {
      const idx = this.collisionSystem.vehicles.indexOf(vehicle);
      if (idx !== -1) this.collisionSystem.vehicles.splice(idx, 1);
    }
    this.scene?.remove(vehicle.mesh);
  }

  applyGraphicsSettings(settings) {
    const targetLimit =
      settings.lodLevel === 'low' ? 4 : settings.lodLevel === 'medium' ? 6 : 8;
    this.maxActiveTraffic = targetLimit;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.vehicle.isOccupied || !a.vehicle.isTraffic || a.vehicle.isDespawned) continue;
      const shouldBeActive = i < targetLimit;
      a.active = shouldBeActive;
      a.vehicle.mesh.visible = shouldBeActive;
      if (!shouldBeActive) {
        a.vehicle.speed = 0;
        a.vehicle.position.set(500 + i * 15, 0, 500);
        a.vehicle.syncMeshTransform();
      } else if (a.vehicle.position.x > 400) {
        this._respawnAgentSafely(a);
      }
    }
  }

  _respawnAgentSafely(agent, avoidPos = null) {
    const candidates = this.nodes.filter((node) => {
      if (node.next.length === 0) return false;
      return this.collisionSystem.vehicles.every((v) => {
        if (v === agent.vehicle) return true;
        return v.position.distanceToSquared(node.pos) > 13 * 13;
      });
    });
    if (candidates.length === 0) return;

    const chosen =
      (avoidPos &&
        candidates.find(
          (n) => Math.hypot(n.pos.x - avoidPos.x, n.pos.z - avoidPos.z) > 22
        )) ||
      candidates[0];
    const targetNode = this.nodeMap.get(chosen.next[0]);
    if (!targetNode) return;

    const yaw = Math.atan2(targetNode.pos.x - chosen.pos.x, targetNode.pos.z - chosen.pos.z);
    agent.vehicle.position.copy(chosen.pos);
    agent.vehicle.yaw = yaw;
    agent.vehicle.speed = 0;
    agent.vehicle.syncMeshTransform();
    agent.currentNodeId = chosen.id;
    agent.targetNodeId = targetNode.id;
    agent.standoffTimer = 0;
    agent.junctionWaitTimer = 0;
    agent.jammedTimer = 0;
    agent.unstickReverseTimer = 0;
  }

  update(dt, playerPos) {
    for (let i = 0; i < this.agents.length; i++) {
      const agent = this.agents[i];
      if (!agent.active || agent.vehicle.isOccupied || agent.vehicle.isDespawned) continue;

      const v = agent.vehicle;
      agent.hornCooldown = Math.max(0, agent.hornCooldown - dt);

      const targetNode = this.nodeMap.get(agent.targetNodeId);
      if (!targetNode) continue;

      const dx = targetNode.pos.x - v.position.x;
      const dz = targetNode.pos.z - v.position.z;
      const distToNode = Math.hypot(dx, dz);

      // Advance to next connected lane waypoint
      if (distToNode < 2.2) {
        agent.currentNodeId = targetNode.id;
        const nextCandidates = targetNode.next;
        if (nextCandidates.length > 0) {
          agent.targetNodeId =
            nextCandidates[Math.floor(Math.random() * nextCandidates.length)];
        }
      }

      const activeTarget = this.nodeMap.get(agent.targetNodeId) || targetNode;
      const toX = activeTarget.pos.x - v.position.x;
      const toZ = activeTarget.pos.z - v.position.z;
      const targetYaw = Math.atan2(toX, toZ);
      let yawErr = targetYaw - v.yaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;

      const steerInput = THREE.MathUtils.clamp(yawErr * 2.1, -1, 1);

      // Base cornering speed slow-down
      let desiredSpeed = agent.style.cruiseSpeed;
      if (Math.abs(yawErr) > 0.35) {
        desiredSpeed = Math.min(desiredSpeed, 5.2);
      }

      let mustBrake = false;

      // Handle brief reverse unstick maneuver if bumped nose-to-nose in an intersection
      if (agent.unstickReverseTimer > 0) {
        agent.unstickReverseTimer = Math.max(0, agent.unstickReverseTimer - dt);
        v.applyAiControl(dt, {
          targetSpeed: -2.6,
          steerInput: agent.id % 2 === 0 ? 0.5 : -0.5,
          brake: false
        });
        continue;
      }

      // 1. Traffic light, Mid-Maple crosswalk stop-line & intersection-box clearance check
      let waitingAtSignal = false;
      let junctionBlocked = false;
      if (activeTarget.stopRule && this.trafficSignals) {
        const sig = this.trafficSignals.getVehicleSignal(
          activeTarget.stopRule.axis,
          activeTarget.stopRule.type
        );
        const dStop = Math.hypot(
          activeTarget.pos.x - v.position.x,
          activeTarget.pos.z - v.position.z
        );
        const signalRedOrYellow = sig === 'red' || sig === 'yellow';

        // Check only the inner intersection center on green so outer-lane traffic never causes circular gridlock
        if (
          !signalRedOrYellow &&
          activeTarget.stopRule.type === 'junction' &&
          dStop < 8.5 &&
          dStop > 1.2
        ) {
          const jx =
            activeTarget.stopRule.jx ??
            (Math.abs(v.position.x) > 10 ? Math.sign(v.position.x) * 38 : 0);
          const jz =
            activeTarget.stopRule.jz ??
            (Math.abs(v.position.z) < 20 ? 0 : Math.sign(v.position.z) * 52);
          for (let j = 0; j < this.collisionSystem.vehicles.length; j++) {
            const ov = this.collisionSystem.vehicles[j];
            if (ov === v) continue;
            if (Math.abs(ov.position.x - jx) < 4.2 && Math.abs(ov.position.z - jz) < 4.2) {
              junctionBlocked = true;
              break;
            }
          }
        }

        if (junctionBlocked) {
          agent.junctionWaitTimer += dt;
        } else {
          agent.junctionWaitTimer = 0;
        }

        const effectiveJunctionHold = junctionBlocked && agent.junctionWaitTimer < 3.2;

        if ((signalRedOrYellow || effectiveJunctionHold) && dStop < 11.5 && dStop > 1.0) {
          if (signalRedOrYellow) {
            waitingAtSignal = true;
          }
          if (dStop < 3.5) {
            desiredSpeed = 0;
            mustBrake = true;
          } else {
            desiredSpeed = Math.min(desiredSpeed, (dStop - 2.6) * 0.95);
          }
        }
      } else {
        agent.junctionWaitTimer = 0;
      }

      // 2. Direction-aware following & crossing yield check
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      let yieldedToVehicle = false;
      let blockingAgent = null;
      let minForwardGap = Infinity;
      let blockingStopped = false;
      for (let j = 0; j < this.collisionSystem.vehicles.length; j++) {
        const other = this.collisionSystem.vehicles[j];
        if (other === v) continue;
        const odx = other.position.x - v.position.x;
        const odz = other.position.z - v.position.z;
        const forwardDist = odx * fwdX + odz * fwdZ;
        if (forwardDist <= 0.3 || forwardDist > 13.5) continue;

        const lateralDist = Math.abs(odx * fwdZ - odz * fwdX);
        const headingDot = fwdX * Math.sin(other.yaw) + fwdZ * Math.cos(other.yaw);

        // Ignore opposite-lane oncoming traffic unless physically overlapping our corridor
        if (headingDot < -0.5) {
          if (lateralDist >= 1.35 || forwardDist > 5.5) continue;
        } else if (Math.abs(headingDot) <= 0.5) {
          // Crossing vehicle inside/entering intersection
          if (lateralDist >= 1.85 || forwardDist > 7.2) continue;
        } else {
          // Same-direction lane traffic ahead
          if (lateralDist >= 1.95) continue;
        }

        if (forwardDist < agent.style.followDist) {
          desiredSpeed = 0;
          mustBrake = true;
          yieldedToVehicle = true;
          if (forwardDist < minForwardGap) {
            minForwardGap = forwardDist;
            blockingStopped = Math.abs(other.speed) < 0.5;
            blockingAgent = this.agents.find((a) => a.vehicle === other) || null;
          }
        } else if (headingDot > 0.5) {
          desiredSpeed = Math.min(desiredSpeed, Math.max(2.0, Math.abs(other.speed) * 0.9));
        }
      }

      // Asymmetric standoff resolution: lower-ID AI proceeds after 1.6s; higher-ID backs out 0.9s if nose-to-nose
      if (yieldedToVehicle && blockingStopped && !waitingAtSignal) {
        agent.standoffTimer += dt;
        if (agent.standoffTimer > 1.6) {
          const hasPriority = !blockingAgent || agent.id < blockingAgent.id;
          if (hasPriority && minForwardGap >= 4.0) {
            desiredSpeed = 4.6;
            mustBrake = false;
          } else if (!hasPriority && minForwardGap < 4.5) {
            agent.unstickReverseTimer = 0.9;
            agent.standoffTimer = 0;
          } else if (hasPriority && agent.standoffTimer > 2.8) {
            desiredSpeed = 4.2;
            mustBrake = false;
          }
        }
      } else {
        agent.standoffTimer = 0;
      }

      // 3. Yield / stop for pedestrians & player only inside the roadway corridor (not on adjacent sidewalks)
      const npcs = this.collisionSystem.npcs || [];
      let personBlocking = false;
      const checkHuman = (pos) => {
        const hdx = pos.x - v.position.x;
        const hdz = pos.z - v.position.z;
        const fDist = hdx * fwdX + hdz * fwdZ;
        if (fDist > 0.8 && fDist < 9.0) {
          const lDist = Math.abs(hdx * fwdZ - hdz * fwdX);
          if (lDist < 1.65) {
            personBlocking = true;
            if (fDist < 6.0) {
              desiredSpeed = 0;
              mustBrake = true;
            } else {
              desiredSpeed = Math.min(desiredSpeed, 3.0);
            }
          }
        }
      };

      if (playerPos) checkHuman(playerPos);
      for (let n = 0; n < npcs.length; n++) {
        if (npcs[n].active && npcs[n].state !== 'sitting') {
          checkHuman(npcs[n].position);
        }
      }

      if (personBlocking && mustBrake) {
        agent.blockedTimer += dt;
        if (agent.blockedTimer > 1.8 && agent.hornCooldown <= 0) {
          agent.hornCooldown = 4.5;
          this.callbacks.onHorn?.('car', v.position);
        }
      } else {
        agent.blockedTimer = 0;
      }

      // Anti-deadlock safety valve: never stay jammed when NOT holding for a red/yellow signal or courteous short ped yield
      const longPedStall = personBlocking && agent.blockedTimer > 5.0;
      if (!waitingAtSignal && (!personBlocking || longPedStall) && Math.abs(v.speed) < 0.25) {
        agent.jammedTimer += dt;
        if (agent.jammedTimer > 4.0 && minForwardGap < 5.0) {
          const hasPriority = !blockingAgent || agent.id < blockingAgent.id;
          if (!hasPriority) {
            agent.unstickReverseTimer = 0.95;
            agent.jammedTimer = 0;
          } else {
            desiredSpeed = Math.max(desiredSpeed, 4.4);
            mustBrake = false;
          }
        } else if (agent.jammedTimer > 6.8 && !personBlocking) {
          desiredSpeed = Math.max(desiredSpeed, 4.4);
          mustBrake = false;
        }
        if (agent.jammedTimer > 10.0) {
          this._respawnAgentSafely(agent, playerPos);
          continue;
        }
      } else {
        agent.jammedTimer = 0;
      }

      v.applyAiControl(dt, {
        targetSpeed: desiredSpeed,
        steerInput,
        brake: mustBrake
      });
    }
  }

  getStats() {
    const activeDrivers = this.agents.filter(
      (a) => a.active && !a.vehicle.isOccupied && !a.vehicle.isDespawned
    ).length;
    return {
      activeDrivers,
      maxActiveTraffic: this.maxActiveTraffic,
      poolSize: this.poolSize
    };
  }
}
