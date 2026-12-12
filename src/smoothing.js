// One Euro Filter: 천천히 움직일 땐 떨림을 많이 거르고, 빠르게 움직일 땐 지연을 줄인다.
// 참고: Casiez et al., "1€ Filter" (CHI 2012)

function alpha(cutoff, dt) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

class OneEuro1D {
  constructor({ minCutoff, beta, dCutoff }) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  reset() {
    this.x = null;
    this.dx = 0;
    this.t = null;
  }

  filter(value, t) {
    if (this.x === null) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = Math.max(t - this.t, 1e-3);
    this.t = t;

    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (rawDx - this.dx);

    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
}

export class PointFilter {
  constructor(params) {
    this.fx = new OneEuro1D(params);
    this.fy = new OneEuro1D(params);
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }

  /** @param p {x, y} 픽셀 좌표, @param t 초 단위 시각 */
  filter(p, t) {
    return { x: this.fx.filter(p.x, t), y: this.fy.filter(p.y, t) };
  }
}
