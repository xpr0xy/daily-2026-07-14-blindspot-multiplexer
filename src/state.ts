export type FeedState = {
  id: number;
  label: string;
  sector: string;
  online: boolean;
  driftMs: number;
  confidence: number;
};

const labels = [
  ['NORTH RAMP', 'N-04'], ['SERVICE LANE', 'W-11'], ['CANAL BRIDGE', 'C-09'],
  ['MARKET EAST', 'E-17'], ['UNDERPASS', 'S-02'], ['DEPOT APRON', 'D-06'],
  ['TRAM CUT', 'T-12'], ['ROOFLINE', 'R-03'], ['YARD GATE', 'Y-08'],
  ['LOADING BAY', 'L-14'], ['STAIRWELL', 'A-05'], ['RIVER ROAD', 'V-10'],
];

export class MultiplexerState {
  readonly feeds: FeedState[] = labels.map(([label, sector], index) => ({
    id: index,
    label,
    sector,
    online: true,
    driftMs: ((index * 73) % 341) - 140,
    confidence: 0.78 + ((index * 19) % 17) / 100,
  }));
  selected = 0;
  sweep = true;
  sweepSeconds = 1.8;
  gain = 0.72;
  elapsed = 0;
  nextSweep = 1.8;

  update(dt: number): boolean {
    this.elapsed += dt;
    for (const feed of this.feeds) {
      feed.driftMs = Math.round(Math.sin(this.elapsed * 0.17 + feed.id * 1.7) * (90 + feed.id * 14));
    }
    if (this.sweep && this.elapsed >= this.nextSweep) {
      this.selected = (this.selected + 1) % this.feeds.length;
      this.nextSweep = this.elapsed + this.sweepSeconds;
      return true;
    }
    return false;
  }

  select(index: number): void {
    this.selected = Math.max(0, Math.min(this.feeds.length - 1, index));
    this.nextSweep = this.elapsed + this.sweepSeconds;
  }

  injectLoss(): number {
    const candidates = this.feeds.filter((feed) => feed.online && feed.id !== this.selected);
    const target = candidates[(this.selected * 5 + Math.floor(this.elapsed)) % candidates.length];
    if (!target) return -1;
    target.online = false;
    return target.id;
  }

  restore(): void {
    this.feeds.forEach((feed) => { feed.online = true; });
  }

  cycleGain(): void {
    this.gain = this.gain >= 0.88 ? 0.56 : this.gain + 0.08;
  }

  metrics(): { coverage: number; blind: number; maxDrift: number } {
    const online = this.feeds.filter((feed) => feed.online);
    const outagePenalty = (this.feeds.length - online.length) * 5.8;
    const driftPenalty = online.reduce((sum, feed) => sum + Math.abs(feed.driftMs), 0) / 1500;
    const coverage = Math.max(42, Math.min(97, 94.8 - outagePenalty - driftPenalty));
    return {
      coverage,
      blind: 100 - coverage,
      maxDrift: Math.max(...online.map((feed) => Math.abs(feed.driftMs)), 0),
    };
  }
}
