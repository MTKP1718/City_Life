import * as THREE from 'three';
import { createNPCAppearance } from '../entities/NPCMeshBuilder.js';

const FAMILY_SURNAMES = [
  'Miller', 'Carter', 'Rivera', 'Bennett', 'Hayes', 'Patel', 'Brooks', 'Foster',
  'Ward', 'Kim', 'Cooper', 'Reed', 'Morales', 'Price', 'Turner', 'Morgan'
];

const SKIN_POOL = ['#f2cbb0', '#e3b291', '#d69d78', '#b87d56', '#8d583a', '#633c27'];

const HOUSEHOLD_TYPES = [
  'parents-children',
  'couple',
  'multi-gen',
  'single',
  'large-family'
];

/**
 * Persistent Household & Family Manager for all Oakwood Suburbs residential homes.
 * Tracks unique households, home coordinates, family relationships, distinct members
 * (single, couple, parents+children, large family, multi-generational), daily schedules,
 * and despawn/respawn identity persistence (ready for Stage 7 storylines).
 */
export class HouseholdSystem {
  constructor() {
    this.households = [];
    this.householdMap = new Map();
    this.residents = [];
    this.residentMap = new Map();
  }

  /**
   * Registers all residential houses with unique households and diverse family members.
   * Each resident keeps a persistent identity and never belongs to multiple households.
   */
  registerResidentialBuildings(buildingEntries) {
    let npcCounter = 0;

    for (let i = 0; i < buildingEntries.length; i++) {
      const entry = buildingEntries[i];
      if (entry.isCommercial) continue;

      const houseId = entry.buildingId || `house_${i + 1}`;
      const householdId = `hh_${i + 1}`;
      const surname = FAMILY_SURNAMES[i % FAMILY_SURNAMES.length];
      const familyType = HOUSEHOLD_TYPES[i % HOUSEHOLD_TYPES.length];
      const familySkin = SKIN_POOL[i % SKIN_POOL.length];

      const memberSpecs = this._buildMemberSpecs(familyType);
      const members = [];

      for (let m = 0; m < memberSpecs.length; m++) {
        const spec = memberSpecs[m];
        const npcId = `npc_${npcCounter + 1}`;
        const seed = i * 17 + m * 5 + 3;
        const appearance = createNPCAppearance(seed, {
          ageGroup: spec.ageGroup,
          gender: spec.gender,
          skinColor: familySkin
        });

        const resident = {
          npcId,
          seed,
          householdId,
          homeBuildingId: houseId,
          addressLabel: entry.addressLabel,
          surname,
          fullName: `${appearance.name} ${surname}`,
          ageGroup: spec.ageGroup,
          role: spec.role,
          appearance,
          relationshipIds: [],
          companionParentId: null,
          homeDoorPos: entry.doorPos.clone(),
          homeGardenPos: entry.gardenPos.clone(),
          homeSidewalkPos: entry.sidewalkPos.clone(),
          homeNodeId: entry.homeNodeId,
          scheduleOffset: ((i * 3 + m) % 5) * 0.25, // Stagger departure/return times
          preferredActivity: spec.ageGroup === 'elder' ? 'garden' : 'stroll',
          currentActivity: 'home',
          lastLocation: entry.sidewalkPos.clone(),
          destinationNodeId: entry.homeNodeId,
          atHome: false,
          spawnedNpc: null
        };

        members.push(resident);
        this.residents.push(resident);
        this.residentMap.set(npcId, resident);
        npcCounter += 1;
      }

      // Link family relationships and bind children to an adult parent for family walks
      const firstParent = members.find((r) => r.role === 'Parent') || members[0];
      for (const r of members) {
        r.relationshipIds = members.filter((o) => o.npcId !== r.npcId).map((o) => o.npcId);
        if (r.ageGroup === 'child' && firstParent) {
          r.companionParentId = firstParent.npcId;
        }
      }

      const household = {
        householdId,
        homeBuildingId: houseId,
        addressLabel: entry.addressLabel,
        surname,
        familyType,
        homeDoorPos: entry.doorPos.clone(),
        homeGardenPos: entry.gardenPos.clone(),
        homeSidewalkPos: entry.sidewalkPos.clone(),
        homeNodeId: entry.homeNodeId,
        members
      };
      this.households.push(household);
      this.householdMap.set(householdId, household);
    }
  }

  _buildMemberSpecs(familyType) {
    if (familyType === 'single') {
      return [{ ageGroup: 'adult', gender: 'male', role: 'Resident' }];
    }
    if (familyType === 'couple') {
      return [
        { ageGroup: 'adult', gender: 'male', role: 'Partner' },
        { ageGroup: 'adult', gender: 'female', role: 'Partner' }
      ];
    }
    if (familyType === 'parents-children') {
      return [
        { ageGroup: 'adult', gender: 'female', role: 'Parent' },
        { ageGroup: 'adult', gender: 'male', role: 'Parent' },
        { ageGroup: 'child', gender: 'male', role: 'Child' }
      ];
    }
    if (familyType === 'large-family') {
      return [
        { ageGroup: 'adult', gender: 'male', role: 'Parent' },
        { ageGroup: 'adult', gender: 'female', role: 'Parent' },
        { ageGroup: 'child', gender: 'female', role: 'Child' },
        { ageGroup: 'child', gender: 'male', role: 'Child' }
      ];
    }
    // multi-gen
    return [
      { ageGroup: 'elder', gender: 'female', role: 'Elder' },
      { ageGroup: 'adult', gender: 'male', role: 'Parent' },
      { ageGroup: 'child', gender: 'female', role: 'Child' }
    ];
  }

  /**
   * Computes what each resident should do right now based on GameClock phase & individual schedule.
   * Returns 'garden' | 'walk-neighborhood' | 'follow-parent' | 'return-home' | 'stay-inside'.
   */
  getScheduledIntent(resident, gameClock) {
    const phase = gameClock.getPhase();
    const h = gameClock.timeOfDay + resident.scheduleOffset * 0.4;

    if (phase === 'night' || h >= 21.2 || h < 6.0) {
      return 'stay-inside';
    }
    if (phase === 'evening') {
      if (resident.ageGroup === 'child' && resident.companionParentId) {
        return 'follow-parent';
      }
      return resident.seed % 3 === 0 ? 'garden' : 'return-home';
    }
    if (phase === 'morning') {
      if (resident.ageGroup === 'child') return 'follow-parent';
      if (resident.ageGroup === 'elder' && resident.seed % 2 === 0) return 'garden';
      return 'walk-neighborhood';
    }
    // Daytime
    if (resident.ageGroup === 'child') {
      return resident.companionParentId ? 'follow-parent' : 'garden';
    }
    if (resident.preferredActivity === 'garden' && Math.floor(h) % 2 === 0) {
      return 'garden';
    }
    return 'walk-neighborhood';
  }

  /**
   * Selects a persistent resident eligible to be outdoors within spawn radius
   * without duplicating an already active resident.
   */
  pickSpawnableResident(playerPos, maxDist, gameClock) {
    const phase = gameClock.getPhase();
    const wantLowDensity = phase === 'night';

    const candidates = [];
    for (let i = 0; i < this.residents.length; i++) {
      const r = this.residents[i];
      if (r.spawnedNpc) continue; // Already active in world — never duplicate
      const intent = this.getScheduledIntent(r, gameClock);
      if (intent === 'stay-inside' && wantLowDensity && r.seed % 4 !== 0) continue;

      const refPos = r.lastLocation || r.homeSidewalkPos;
      const d = Math.hypot(refPos.x - playerPos.x, refPos.z - playerPos.z);
      if (d <= maxDist) {
        candidates.push({ resident: r, intent });
      }
    }

    if (candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  getStats() {
    const activeResidents = this.residents.filter((r) => Boolean(r.spawnedNpc)).length;
    return {
      totalHouseholds: this.households.length,
      totalResidents: this.residents.length,
      activeResidents
    };
  }
}
