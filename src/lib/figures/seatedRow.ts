/**
 * Seated cable rows on a row station, wide, mid and close grip: sitting
 * upright on the seat with the feet on the foot plate, both hands on one
 * attachment, the cable from a pulley in front between the feet.
 *
 * The torso holds still through the rep, so only the arms and shoulder blades
 * move. At the stretch the arms reach toward the pulley with the elbows almost
 * straight and the blades drawn forward around the ribs. At the finish the
 * blades are back and the elbows behind the torso. The three grips differ in
 * where the elbows travel, which is what shifts the work along the back: out
 * to the sides for the wide grip, close to the sides for the close grip, and
 * between for the mid grip.
 *
 * The handle moves along the line from the pulley through its finish point,
 * the way a cable draws it, and the arms are solved to it with the elbows sent
 * toward each grip's direction.
 *
 * Where the elbows finish, measured against the upper torso: how far the
 * upper arm swings out from the side, how far back from straight down, and
 * the elbow's depth (the box's back is at -13 to -15):
 *
 *   wide:  out 87, back 10, depth -2.3, 1.6 below the shoulder joint
 *   mid:   out 37, back -3, depth -0.6
 *   close: out -2, back 17, depth -11.8
 *
 * The mid grip's elbows first went out 16. Weighting the elbow's pull out
 * from 0.6 to 1.2, 1.6 and 2 took it to 32, 37 and 41, and 1.6 is the middle
 * of the 30 to 45 degree band this row is meant to hold. The mid and close
 * hands first stopped 8 to 9 in front of the belly, where the forearm's 32
 * leaves the elbow short of the back. Stopping them 5 in front, the hands'
 * own thickness, takes the close grip's elbows back to the line of the back.
 *
 * Proxy lengths, stretch to finish: wide, middle trap 9.4 to 4.6 and the
 * wrapped rear delt 16.5 to 11.7; mid, middle trap 9.4 to 5.5 and lat 53.9
 * to 44.5; close, lat 52.8 to 40.0. The check's moment arm at the shoulder,
 * cm, t = 0 / 0.5 / 1: wide 10.6 / 14.9 / 18.1, mid 10.1 / 15.8 / 15.9, close
 * 39.1 / 38.0 / 36.8. The wide grip's hands are 70 apart, so at full reach
 * its arms point nearly at the pulley and the cable pulls along them; the
 * close grip's are 16 apart, so its arms angle in and the cable turns them
 * from the start. The cues make no claim about where the rep is hard.
 */
import type { Body, BodySpec } from '../figure3d/body';
import { solveBody } from '../figure3d/body';
import type { FigureDef, MuscleName } from '../figure3d/figure';
import type { V3 } from '../figure3d/math';
import { add, angleBetween, dist, dot, mul, norm, sub } from '../figure3d/math';
import { bar, box, cable, floor, pulley } from '../figure3d/equipment';
import type { Prim } from '../figure3d/scene';
import { perpTo } from '../figure3d/scene';
import type { Group } from './kit';
import { DIM, VIEW, dirHE, key, mx } from './kit';

/* Seat top under the pelvis block, and a seat 42 high. */
const SEAT_TOP = DIM.pelvis.y1;
const FLOOR = SEAT_TOP + 42;

/*
 * Feet on the foot plate, the ankles level with the hip joints and 82 in
 * front of them, so the knees bend about 35 degrees. The plate leans 20
 * degrees away from the person at the top.
 */
const ANKLE_Y = 8;
const ANKLE_Z = 84.6;
const PLATE_TILT = (20 * Math.PI) / 180;
const FOOT_DIR: V3 = [0, -Math.cos(PLATE_TILT), Math.sin(PLATE_TILT)];
/** From the sole into the ankle: back toward the person and a little up. */
const FOOT_UP: V3 = [0, -Math.sin(PLATE_TILT), -Math.cos(PLATE_TILT)];
const ankle = (x: number): V3 => [x, ANKLE_Y, ANKLE_Z];
const heelAt = (x: number): V3 => sub(sub(ankle(x), mul(FOOT_UP, DIM.ankle)), mul(FOOT_DIR, DIM.heel));
/** A point on the plate's face, where the soles rest. */
const PLATE_FACE: V3 = sub(ankle(0), mul(FOOT_UP, DIM.ankle));

/* The pulley, between the feet, below the plate's top. */
const PULLEY: V3 = [0, -20, 100];

/** Shoulder to grip at the stretch, 0.2 short of straight. */
const REACH = 65.8;

interface Grip {
  /** Hand from the middle of the attachment. */
  half: number;
  /** The handle's center at the finish, in the upper torso's body coordinates. */
  finish: V3;
  /** Elbow direction at the finish, in the upper torso frame. */
  pole: V3;
  /** Shoulder blade, right side, at the stretch and at the finish. */
  scap: [Record<string, number>, Record<string, number>];
  muscles: MuscleName[];
  attach: 'lat' | 'twoD' | 'vHandle';
  allow?: string[];
}

const HANG: [V3, V3] = [
  [0, 1, 0],
  [0, 1, 0],
];

const legs: Pick<BodySpec, 'legR' | 'legL'> = {
  legR: { foot: { heel: heelAt(DIM.hipHalf), dir: FOOT_DIR, up: FOOT_UP }, pole: [0, -1, 0] },
  legL: { foot: { heel: heelAt(-DIM.hipHalf), dir: FOOT_DIR, up: FOOT_UP }, pole: [0, -1, 0] },
};

/** Upper arm direction, in the upper torso frame, at which the rear delt is shortest. The same as the face pull's and the rear delt fly's. */
const REAR_SHORT = dirHE(45, -20);

/*
 * Rear delt length, wrapped round the back of the humeral head, as in the face
 * pull and the rear delt fly: 8 of free fiber plus a 4.5 radius wrap times the
 * upper arm's angle from where the muscle is shortest.
 */
const rearDeltWrapped = (s: 'R' | 'L') => (b: Body) => {
  const u = sub(b.j[`elbow${s}`], b.j[`shoulder${s}`]);
  return 8 + (4.5 * Math.PI * angleBetween(u, b.dirOf('upper', s === 'R' ? REAR_SHORT : mx(REAR_SHORT)))) / 180;
};

function seatedRow(g: Grip): FigureDef {
  const torso = (t: number): Omit<BodySpec, 'armR' | 'armL'> => ({
    pos: [0, 0, 0],
    scapR: key(t, [
      [0, g.scap[0]],
      [1, g.scap[1]],
    ]),
    ...legs,
  });
  const bodyOf = (t: number) => solveBody({ ...torso(t), armR: { dirs: HANG }, armL: { dirs: HANG } });

  // The finish, and the stretch on the line from the pulley through it, as far
  // out as the arms reach.
  const finish = bodyOf(1).at('upper', g.finish);
  const line = norm(sub(PULLEY, finish));
  const sh0 = bodyOf(0).j.shoulderR;
  const reachAt = (k: number) => dist(add(add(finish, mul(line, k)), [g.half, 0, 0]), sh0);
  let lo = 0;
  let hi = dist(PULLEY, finish);
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (reachAt(m) < REACH) lo = m;
    else hi = m;
  }
  const start = add(finish, mul(line, lo));
  const centerAt = (t: number): V3 => add(start, mul(sub(finish, start), t));

  const attachOf = (hR: V3, hL: V3, b: Body): { prims: Prim[]; at: V3 } => {
    const m = mul(add(hR, hL), 0.5);
    const c = norm(sub(PULLEY, m));
    if (g.attach === 'lat') {
      const br = bar('lat', hR, hL, { toward: PULLEY });
      return { prims: br.prims, at: br.attach };
    }
    // Neutral grips, thumbs up: each grip runs square to the cable, upright
    // in the upper torso's frame.
    const up = perpTo(c, b.dirOf('upper', [0, -1, 0]));
    if (g.attach === 'twoD') {
      // Two D handles on one carabiner, 14 toward the pulley from between the hands.
      const clip = add(m, mul(c, 14));
      const d = (h: V3, part: string): Prim => ({
        k: 'line',
        part,
        pts: [sub(h, mul(up, 6)), add(h, mul(up, 6)), clip],
        closed: true,
        w: 2,
        tone: 'equip',
      });
      return { prims: [d(hR, 'eq.handleR'), d(hL, 'eq.handleL')], at: clip };
    }
    // V handle: two short neutral grips joined in a V that clips 20 out.
    const apex = add(m, mul(c, 20));
    const grip = (h: V3, part: string): Prim => ({ k: 'line', part, pts: [sub(h, mul(up, 6)), add(h, mul(up, 6))], w: 2.5, tone: 'equip' });
    return {
      prims: [grip(hR, 'eq.gripR'), grip(hL, 'eq.gripL'), { k: 'line', part: 'eq.vhandle', pts: [hR, apex, hL], w: 2, tone: 'equip' }],
      at: apex,
    };
  };

  return {
    views: [VIEW.back, { ...VIEW.side, hide: ['scap'] }, { ...VIEW.top, hide: ['scap'] }],
    pose: (t) => {
      const spec = torso(t);
      const b = solveBody({ ...spec, armR: { dirs: HANG }, armL: { dirs: HANG } });
      const c = centerAt(t);
      const arm = (side: 1 | -1) => {
        const hand = add(c, [side * g.half, 0, 0]);
        const pole = b.dirOf('upper', side === 1 ? g.pole : mx(g.pole));
        return { ik: hand, pole };
      };
      return { ...spec, armR: arm(1), armL: arm(-1) };
    },
    equipment: (b) => {
      const a = attachOf(b.j.handR, b.j.handL, b);
      return [
        floor(FLOOR),
        box([0, SEAT_TOP + 4, -4], [34, 8, 36], { part: 'eq.seat' }),
        box(add(PLATE_FACE, mul(FOOT_UP, -2)), [40, 32, 4], { part: 'eq.plate', rot: plateRot }),
        pulley(PULLEY),
        cable(PULLEY, a.at),
        ...a.prims,
      ];
    },
    check: {
      muscles: g.muscles.flatMap((m) => [
        { m, side: 'R' as const },
        { m, side: 'L' as const },
      ]),
      custom:
        g.attach === 'lat'
          ? [
              { name: 'rearDeltWrapR', len: rearDeltWrapped('R') },
              { name: 'rearDeltWrapL', len: rearDeltWrapped('L') },
            ]
          : undefined,
      // Each hand carries half the cable, along the cable.
      load: (b) => {
        const d = sub(PULLEY, mul(add(b.j.handR, b.j.handL), 0.5));
        return [
          { at: b.j.handR, dir: d },
          { at: b.j.handL, dir: d },
        ];
      },
      lever: [
        { joint: 'shoulderR', end: 'elbowR' },
        { joint: 'shoulderL', end: 'elbowL' },
      ],
      contacts: (b) => {
        const low = Math.max(...b.torso.pelvis.slice(0, 4).map((p) => p[1]));
        // How far a sole point sits off the plate's face.
        const off = (p: V3) => Math.abs(dot(sub(p, PLATE_FACE), FOOT_UP));
        return [
          { name: 'pelvis on seat', gap: SEAT_TOP - low },
          { name: 'heelR on plate', gap: off(b.j.heelR) },
          { name: 'toeR on plate', gap: off(b.j.toeR) },
          { name: 'heelL on plate', gap: off(b.j.heelL) },
          { name: 'toeL on plate', gap: off(b.j.toeL) },
        ];
      },
      allow: g.allow,
    },
  };
}

/* The plate's box turned so its face lies along the foot. */
const plateRot = ((): [number, number, number, number] => {
  const a = -PLATE_TILT / 2;
  return [Math.cos(a), Math.sin(a), 0, 0];
})();

export const group: Group = {
  figures: {
    seatedRowWide: seatedRow({
      half: 35,
      finish: [0, -38, DIM.top.f + 7],
      pole: [1, -0.3, -0.6],
      scap: [
        { x: 4, y: -1, z: 4, rot: 12 },
        { x: -3, y: 0, z: -2, rot: 8 },
      ],
      muscles: ['midTrap'],
      attach: 'lat',
    }),
    seatedRowMid: seatedRow({
      half: 12,
      finish: [0, -24, DIM.mid.f + 5],
      pole: [1.6, 1, -0.6],
      scap: [
        { x: 4, y: -1, z: 4, rot: 12 },
        { x: -3, y: 1, z: -2, rot: 0 },
      ],
      muscles: ['midTrap', 'lat'],
      attach: 'twoD',
    }),
    seatedRowClose: seatedRow({
      half: 8,
      finish: [0, -16, DIM.mid.f + 5],
      pole: [0.15, 1, -1],
      scap: [
        { x: 4, y: -1, z: 4, rot: 12 },
        { x: -3, y: 1, z: -2, rot: -5 },
      ],
      muscles: ['lat'],
      attach: 'vHandle',
      /*
       * Measured as the depth of each arm capsule inside the box torso, past
       * the arm's own radius. At the stretch the upper arms angle in to grips
       * 16 apart and cross the chest's front corner, 2.9 in at (20.2, -44.3,
       * 16.0) in the upper torso's coordinates. At the finish the upper arm
       * lies against the side under the armpit, 6.3 in at (16.8, -44.9, -4.1),
       * where the box's side runs straight down at full shoulder width, as in
       * the single-arm rows. The forearm runs from the elbow beside the ribs
       * to the hand in front of the belly and crosses the waist's front
       * corner, 8.4 in at (10.8, -17.2, 8.2). Against an oval waist of the
       * box's width and depth at that height the same forearm is about 4.7
       * in, so the forearms rest against the sides of the waist at the
       * finish, which is where they are in a real close-grip row. Flaring the
       * elbows 3 degrees or widening the grip to 16 changed these by under
       * 0.5.
       */
      allow: ['armR.upper~torso', 'armL.upper~torso', 'armR.lower~torso', 'armL.lower~torso'],
    }),
  },
  cues: {
    seatedRowWide: {
      reach: 'Arms reaching toward the pulley with the elbows almost straight, hands wide on the bar, and the shoulder blades drawn forward around your ribs.',
      points: [
        ['Setup', 'Sit on the row station facing the pulley, with your feet on the foot plate and your knees bent about 20 degrees. Take the lat bar overhand with your hands just inside the bends, wider than your shoulders. Sit upright and hold that position for the whole set.'],
        ['Stretch', 'Reach toward the pulley with your elbows almost straight, and let the cable draw your shoulder blades forward around your ribs. The middle traps and rear delts are longest here.'],
        ['Pull', 'Draw your shoulder blades back first, then pull the bar to your lower chest with your elbows traveling out to the sides. Your elbows finish at about shoulder height, slightly behind your shoulders, with your shoulder blades squeezed together.'],
        ['Avoid', 'Leaning back as you pull, which lets your hips do part of the work. Holding your shoulder blades back at full reach, which shortens the stretch. Letting your elbows drop toward your sides, which moves the work toward the lats.'],
      ],
    },
    seatedRowMid: {
      reach: 'Arms reaching toward the pulley with the elbows almost straight, palms facing each other, and the shoulder blades drawn forward around your ribs.',
      points: [
        ['Setup', 'Sit on the row station facing the pulley, with your feet on the foot plate and your knees bent about 20 degrees. Clip two D handles to the carabiner and hold one in each hand, palms facing each other. Your hands sit narrower than your shoulders. Sit upright and hold that position for the whole set.'],
        ['Stretch', 'Reach toward the pulley with your elbows almost straight, and let the cable draw your shoulder blades forward around your ribs. The lats and middle traps are longest here.'],
        ['Pull', 'Draw your shoulder blades back first, then pull the handles to the middle of your stomach with your elbows about 35 degrees out from your sides. Your elbows finish beside your ribs, with your shoulder blades squeezed together.'],
        ['Avoid', 'Leaning back as you pull, which lets your hips do part of the work. Holding your shoulder blades back at full reach, which shortens the stretch. Flaring your elbows up toward shoulder height, which turns it into the wide grip row.'],
      ],
    },
    seatedRowClose: {
      reach: 'Arms reaching toward the pulley with the elbows almost straight, both hands on the V handle, and the shoulder blades drawn forward around your ribs.',
      points: [
        ['Setup', 'Sit on the row station facing the pulley, with your feet on the foot plate and your knees bent about 20 degrees. Clip a V handle to the cable and hold it with your palms facing each other. Sit upright and hold that position for the whole set.'],
        ['Stretch', 'Reach toward the pulley with your elbows almost straight, and let the cable draw your shoulder blades forward around your ribs. The lat is longest here.'],
        ['Pull', 'Draw your shoulder blades back first, then pull the handle to your lower belly with your elbows close to your sides. Your elbows finish about level with your back, and your forearms brush the sides of your waist.'],
        ['Avoid', 'Leaning back as you pull, which lets your hips do part of the work. Holding your shoulder blades back at full reach, which shortens the stretch. Letting your elbows flare out, which moves the work toward the upper back.'],
      ],
    },
  },
  exercises: {
    'cable-wide-grip-row': 'seatedRowWide',
    'cable-mid-grip-row': 'seatedRowMid',
    'cable-row': 'seatedRowClose',
  },
};
