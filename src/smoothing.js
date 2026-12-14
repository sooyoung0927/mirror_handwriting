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

/**
 * 줄 달린 펜(레이지 브러시): 펜이 손끝에 짧은 줄로 묶여 있다고 생각한다.
 * 손끝이 펜에서 radius보다 멀어질 때만 펜이 끌려가므로 떨림은 사라지고 꺾이는 곳은 둥글어진다.
 */
export class LazyPen {
  constructor(radius) {
    this.radius = radius;
    this.p = null;
  }

  /** 펜을 손끝 위치로 바로 옮긴다 (그리지 않을 때) */
  set(p) {
    this.p = { x: p.x, y: p.y };
    return this.p;
  }

  /** 손끝을 따라 펜을 끌고 간다 */
  follow(p) {
    if (!this.p) return this.set(p);
    const dx = p.x - this.p.x;
    const dy = p.y - this.p.y;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) {
      const k = (d - this.radius) / d;
      this.p = { x: this.p.x + dx * k, y: this.p.y + dy * k };
    }
    return this.p;
  }
}
