/**
 * Finite State Machine siklus lampu lalu lintas perempatan 4 arah:
 * ew_green -> ew_yellow -> ns_green -> ns_yellow -> ew_green
 */
export class TrafficCycle {
  constructor() {
    this.phase = 'ew_green';
    this.timer = 0;
    this.durations = {
      ew_green: 7.5,
      ew_yellow: 2.0,
      ns_green: 7.5,
      ns_yellow: 2.0,
    };
  }

  update(dt) {
    this.timer += dt;
    if (this.timer >= this.durations[this.phase]) {
      this.timer = 0;
      if (this.phase === 'ew_green') this.phase = 'ew_yellow';
      else if (this.phase === 'ew_yellow') this.phase = 'ns_green';
      else if (this.phase === 'ns_green') this.phase = 'ns_yellow';
      else this.phase = 'ew_green';
    }
  }

  canEastWestGo() {
    return this.phase === 'ew_green';
  }

  canNorthSouthGo() {
    return this.phase === 'ns_green';
  }

  getLightColors() {
    return {
      ewRed: this.phase === 'ns_green' || this.phase === 'ns_yellow' ? 0xff4b3e : 0x3f1b19,
      ewYellow: this.phase === 'ew_yellow' ? 0xffd147 : 0x423819,
      ewGreen: this.phase === 'ew_green' ? 0x3be07a : 0x183f28,
      nsRed: this.phase === 'ew_green' || this.phase === 'ew_yellow' ? 0xff4b3e : 0x3f1b19,
      nsYellow: this.phase === 'ns_yellow' ? 0xffd147 : 0x423819,
      nsGreen: this.phase === 'ns_green' ? 0x3be07a : 0x183f28,
    };
  }
}
