/**
 * Simulated 24-hour neighborhood clock driving NPC daily family routines
 * (Morning, Daytime, Evening, Night) with configurable time progression.
 */
export class GameClock {
  constructor(startHour = 8.5, hoursPerRealSec = 1 / 32) {
    this.timeOfDay = ((startHour % 24) + 24) % 24;
    this.hoursPerRealSec = hoursPerRealSec;
    this.day = 1;
  }

  update(dt) {
    this.timeOfDay += dt * this.hoursPerRealSec;
    if (this.timeOfDay >= 24) {
      this.timeOfDay -= 24;
      this.day += 1;
    }
  }

  setHour(hour) {
    this.timeOfDay = ((hour % 24) + 24) % 24;
  }

  getPhase() {
    const h = this.timeOfDay;
    if (h >= 6.0 && h < 11.0) return 'morning';
    if (h >= 11.0 && h < 17.5) return 'daytime';
    if (h >= 17.5 && h < 21.0) return 'evening';
    return 'night';
  }

  formatTime() {
    const totalMins = Math.floor(this.timeOfDay * 60);
    const h24 = Math.floor(totalMins / 60) % 24;
    const mins = totalMins % 60;
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const phase = this.getPhase().toUpperCase();
    return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${suffix} · ${phase}`;
  }
}
