import { WEAPON_CATALOG, WEAPON_SLOT_ORDER, getWeaponDef } from './WeaponCatalog.js';

/**
 * Manages unlocked weapons, equipped slot, ammunition clips/reserves,
 * reload timers, and fire cooldowns cleanly decoupled from rendering.
 */
export class WeaponManager {
  constructor() {
    this.unlocked = new Set(['unarmed']);
    this.equippedId = 'unarmed';
    this.lastWeaponId = 'shock_baton';

    // Per-weapon mutable ammo state
    this.ammoState = {};
    for (const id of WEAPON_SLOT_ORDER) {
      const def = WEAPON_CATALOG[id];
      if (def.isRanged) {
        this.ammoState[id] = {
          clip: def.clipSize,
          reserve: def.startReserve
        };
      }
    }

    this.cooldownTimer = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.reloadDuration = 1.25;
  }

  getEquippedDef() {
    return getWeaponDef(this.equippedId);
  }

  hasWeapon(id) {
    return this.unlocked.has(id);
  }

  /**
   * Unlocks a weapon or adds ammunition if already owned. Returns UI status message.
   */
  pickupWeapon(id, ammoBonus = null) {
    const def = WEAPON_CATALOG[id];
    if (!def || id === 'unarmed') return null;

    const alreadyOwned = this.unlocked.has(id);
    this.unlocked.add(id);

    if (def.isRanged) {
      const st = this.ammoState[id];
      const added = ammoBonus ?? def.clipSize * 2;
      if (!alreadyOwned) {
        st.clip = def.clipSize;
        st.reserve = Math.max(st.reserve, def.startReserve);
      } else {
        st.reserve = Math.min(def.maxReserve, st.reserve + added);
      }
    }

    this.equip(id);
    return alreadyOwned
      ? `Picked up ${def.name} Energy Cells (+${ammoBonus ?? def.clipSize * 2})`
      : `Picked up & equipped ${def.name}!`;
  }

  equip(id) {
    const def = WEAPON_CATALOG[id];
    if (!def) return false;
    if (id !== 'unarmed' && !this.unlocked.has(id)) {
      return false;
    }
    if (this.equippedId === id) return true;

    this.cancelReload();
    if (id !== 'unarmed') {
      this.lastWeaponId = id;
    }
    this.equippedId = id;
    this.cooldownTimer = 0.14;
    return true;
  }

  unequip() {
    return this.equip('unarmed');
  }

  selectSlot(slotNumber) {
    if (slotNumber === 0) {
      return { changed: this.unequip(), weaponId: 'unarmed' };
    }
    const targetId = WEAPON_SLOT_ORDER[slotNumber - 1];
    if (!targetId) return { changed: false, missing: false };
    if (!this.unlocked.has(targetId)) {
      return { changed: false, missing: true, weaponDef: WEAPON_CATALOG[targetId] };
    }
    // Re-pressing active slot toggles back to Unarmed cleanly
    if (this.equippedId === targetId) {
      this.unequip();
      return { changed: true, weaponId: 'unarmed' };
    }
    this.equip(targetId);
    return { changed: true, weaponId: targetId };
  }

  cycleWeapon(dir = 1) {
    const available = ['unarmed', ...WEAPON_SLOT_ORDER.filter((id) => this.unlocked.has(id))];
    if (available.length <= 1) return this.equippedId;
    const idx = available.indexOf(this.equippedId);
    const nextIdx = (idx + dir + available.length) % available.length;
    this.equip(available[nextIdx]);
    return this.equippedId;
  }

  getAmmoInfo(id = this.equippedId) {
    const def = getWeaponDef(id);
    if (!def.isRanged) return { isRanged: false, clip: 0, maxClip: 0, reserve: 0 };
    const st = this.ammoState[id];
    return {
      isRanged: true,
      clip: st.clip,
      maxClip: def.clipSize,
      reserve: st.reserve
    };
  }

  canAttack() {
    if (this.cooldownTimer > 0 || this.isReloading) return false;
    const def = this.getEquippedDef();
    if (!def.isRanged) return true;
    const st = this.ammoState[def.id];
    return st.clip > 0;
  }

  needsAutoReload() {
    const def = this.getEquippedDef();
    if (!def.isRanged || this.isReloading) return false;
    const st = this.ammoState[def.id];
    return st.clip === 0 && st.reserve > 0;
  }

  consumePrimaryAction(isHeavy = false) {
    const def = this.getEquippedDef();
    if (def.isRanged) {
      const st = this.ammoState[def.id];
      if (st.clip <= 0) return false;
      st.clip -= 1;
      this.cooldownTimer = def.cooldown;
      return true;
    }
    this.cooldownTimer = isHeavy ? def.heavyCooldown : def.cooldown;
    return true;
  }

  startReload() {
    const def = this.getEquippedDef();
    if (!def.isRanged || this.isReloading) return false;
    const st = this.ammoState[def.id];
    if (st.clip >= def.clipSize || st.reserve <= 0) return false;

    this.isReloading = true;
    this.reloadDuration = def.reloadTime;
    this.reloadTimer = def.reloadTime;
    return true;
  }

  cancelReload() {
    this.isReloading = false;
    this.reloadTimer = 0;
  }

  update(dt) {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this._finishReload();
      }
    }
  }

  _finishReload() {
    this.isReloading = false;
    this.reloadTimer = 0;
    const def = this.getEquippedDef();
    if (!def.isRanged) return;
    const st = this.ammoState[def.id];
    const needed = def.clipSize - st.clip;
    const transfer = Math.min(needed, st.reserve);
    st.clip += transfer;
    st.reserve -= transfer;
  }

  getHudState() {
    const def = this.getEquippedDef();
    const ammo = this.getAmmoInfo(def.id);
    return {
      equippedId: def.id,
      equippedSlot: def.slot,
      name: def.name,
      category: def.category,
      isRanged: def.isRanged,
      clip: ammo.clip,
      maxClip: ammo.maxClip,
      reserve: ammo.reserve,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? 1 - Math.max(0, this.reloadTimer) / Math.max(0.1, this.reloadDuration)
        : 0,
      unlockedSlots: WEAPON_SLOT_ORDER.map((id) => ({
        id,
        slot: WEAPON_CATALOG[id].slot,
        shortName: WEAPON_CATALOG[id].shortName,
        unlocked: this.unlocked.has(id),
        active: this.equippedId === id
      }))
    };
  }
}
