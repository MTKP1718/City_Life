/**
 * Modular catalog of fictional Stage 8 weapons and tactical equipment.
 * Ready for Stage 9 shop pricing and expanded inventory integration.
 */
export const WEAPON_CATALOG = {
  unarmed: {
    id: 'unarmed',
    slot: 0,
    name: 'Unarmed',
    shortName: 'FISTS',
    category: 'unarmed',
    isRanged: false,
    damage: 14,
    heavyDamage: 26,
    kickDamage: 22,
    range: 2.15,
    arcCos: 0.25,
    cooldown: 0.34,
    heavyCooldown: 0.56,
    staminaCost: 6,
    knockback: 3.4,
    aimFov: 56,
    colorAccent: '#94a3b8'
  },
  shock_baton: {
    id: 'shock_baton',
    slot: 1,
    name: 'Shock Baton',
    shortName: 'BATON',
    category: 'melee',
    isRanged: false,
    damage: 24,
    heavyDamage: 40,
    kickDamage: 24,
    range: 2.45,
    arcCos: 0.15,
    cooldown: 0.38,
    heavyCooldown: 0.58,
    staminaCost: 8,
    knockback: 5.0,
    aimFov: 56,
    colorAccent: '#38bdf8'
  },
  pulse_pistol: {
    id: 'pulse_pistol',
    slot: 2,
    name: 'Pulse Pistol',
    shortName: 'PISTOL',
    category: 'ranged',
    isRanged: true,
    damage: 24,
    heavyDamage: 24,
    range: 54,
    projectileSpeed: 54,
    clipSize: 12,
    startReserve: 48,
    maxReserve: 84,
    cooldown: 0.24,
    reloadTime: 1.25,
    spread: 0.008,
    knockback: 2.8,
    aimFov: 48,
    colorAccent: '#38bdf8'
  },
  stun_carbine: {
    id: 'stun_carbine',
    slot: 3,
    name: 'Stun Carbine',
    shortName: 'CARBINE',
    category: 'ranged',
    isRanged: true,
    damage: 19,
    heavyDamage: 19,
    range: 64,
    projectileSpeed: 64,
    clipSize: 24,
    startReserve: 72,
    maxReserve: 144,
    cooldown: 0.15,
    reloadTime: 1.55,
    spread: 0.014,
    knockback: 2.2,
    aimFov: 44,
    colorAccent: '#22d3ee'
  },
  arc_emitter: {
    id: 'arc_emitter',
    slot: 4,
    name: 'Arc Pulse Emitter',
    shortName: 'EMITTER',
    category: 'gadget',
    isRanged: true,
    isAreaPulse: true,
    damage: 34,
    heavyDamage: 34,
    range: 9.5,
    aoeRadius: 6.0,
    projectileSpeed: 28,
    clipSize: 4,
    startReserve: 12,
    maxReserve: 20,
    cooldown: 0.9,
    reloadTime: 1.4,
    spread: 0.02,
    knockback: 7.2,
    aimFov: 52,
    colorAccent: '#a855f7'
  }
};

export const WEAPON_SLOT_ORDER = ['shock_baton', 'pulse_pistol', 'stun_carbine', 'arc_emitter'];

export function getWeaponDef(id) {
  return WEAPON_CATALOG[id] || WEAPON_CATALOG.unarmed;
}
