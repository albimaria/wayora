import {
  averageSpeedMps,
  checkpointReached,
  DEFAULT_TRAVELLER_SPEED_MPS,
  estimateTravelSeconds,
  leavePlan,
} from './eta.js';

const pondyBusStand = { lat: 11.9331, lng: 79.8159 };
const cuddalore = { lat: 11.748, lng: 79.7714 };
const villupuram = { lat: 11.9401, lng: 79.4861 }; // west of Pondy, not on the Cuddalore road

describe('estimateTravelSeconds', () => {
  it('uses road distance ~1.3x the straight line', () => {
    // 10 km straight at 40 km/h -> 13 km road -> 19.5 min
    expect(estimateTravelSeconds(10_000, DEFAULT_TRAVELLER_SPEED_MPS)).toBe(1170);
  });

  it('does not explode when the speed is ~0 (stopped at a signal)', () => {
    expect(estimateTravelSeconds(10_000, 0)).toBeLessThan(2 * 3600);
  });
});

describe('averageSpeedMps', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 0, 1, 10, 0, s));

  it('averages over the path, smoothing out a stop', () => {
    // ~1.1 km north in 120 s, including a stop
    const points = [
      { lat: 11.0, lng: 79.0, at: at(0) },
      { lat: 11.005, lng: 79.0, at: at(40) },
      { lat: 11.005, lng: 79.0, at: at(80) }, // stopped
      { lat: 11.01, lng: 79.0, at: at(120) },
    ];
    const speed = averageSpeedMps(points)!;
    expect(speed * 3.6).toBeGreaterThan(30);
    expect(speed * 3.6).toBeLessThan(36);
  });

  it('returns null without enough time or movement', () => {
    expect(averageSpeedMps([{ lat: 11, lng: 79, at: at(0) }])).toBeNull();
    expect(averageSpeedMps([{ lat: 11, lng: 79, at: at(0) }, { lat: 11.0001, lng: 79, at: at(30) }])).toBeNull();
  });
});

describe('leavePlan', () => {
  const now = new Date('2026-11-30T12:00:00Z');

  it('works out arrival and leave times', () => {
    const plan = leavePlan({ etaSeconds: 3600, etaUpdatedAt: now, ownerTravelSeconds: 1500, leaveBufferMin: 10 });
    expect(plan.expectedArrivalAt?.toISOString()).toBe('2026-11-30T13:00:00.000Z');
    // 13:00 - 25 min travel - 10 min buffer = 12:25
    expect(plan.leaveAt?.toISOString()).toBe('2026-11-30T12:25:00.000Z');
  });

  it('has no leave time without the owner travel time, and nothing without an ETA', () => {
    expect(leavePlan({ etaSeconds: 600, etaUpdatedAt: now, ownerTravelSeconds: null, leaveBufferMin: 10 }).leaveAt).toBeNull();
    expect(leavePlan({ etaSeconds: null, etaUpdatedAt: null, ownerTravelSeconds: 600, leaveBufferMin: 10 })).toEqual({
      expectedArrivalAt: null,
      leaveAt: null,
    });
  });
});

describe('checkpointReached', () => {
  const checkpoint = { ...cuddalore, radiusM: 1500 };

  it('is reached inside the radius', () => {
    expect(
      checkpointReached({ checkpoint, position: { lat: 11.75, lng: 79.772 }, accuracyM: 20, pickup: pondyBusStand }),
    ).toBe(true);
  });

  it('is passed once the traveller is clearly closer to the pickup than the checkpoint', () => {
    const between = { lat: 11.85, lng: 79.79 }; // past Cuddalore, on the way to Pondy
    expect(checkpointReached({ checkpoint, position: between, accuracyM: 20, pickup: pondyBusStand })).toBe(true);
  });

  it('is not reached while the traveller is still before it', () => {
    const before = { lat: 11.4, lng: 79.69 }; // south of Cuddalore (Chidambaram side)
    expect(checkpointReached({ checkpoint, position: before, accuracyM: 20, pickup: pondyBusStand })).toBe(false);
  });

  it('ignores very inaccurate fixes', () => {
    expect(checkpointReached({ checkpoint, position: cuddalore, accuracyM: 5000, pickup: pondyBusStand })).toBe(false);
  });

  it('is not triggered by a traveller on a different road who is farther from the pickup', () => {
    expect(checkpointReached({ checkpoint, position: villupuram, accuracyM: 20, pickup: pondyBusStand })).toBe(false);
  });
});
