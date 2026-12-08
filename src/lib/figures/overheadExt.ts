/**
 * Overhead cable triceps extensions, high and low: standing in a staggered
 * stance facing away from the pulley, leaning forward from the hips, the upper
 * arms raised beside the head and held there while the elbows open.
 *
 * At the stretch the elbows are bent 140 degrees with the hands behind the
 * head and the shoulders flexed close to their limit. The long head of the
 * triceps runs from the shoulder blade, under the shoulder joint, to the
 * elbow, so it is longest with both the shoulder flexed and the elbow bent.
 * The upper arms and shoulder blades hold still, so only the forearms move.
 */
import type { FigureDef, ViewDef } from '../figure3d/figure';
import type { Body } from '../figure3d/body';
import type { V3 } from '../figure3d/math';
import { rad, sub } from '../figure3d/math';
import { bar, cable, floor, pulley, rope } from '../figure3d/equipment';
import type { Group } from './kit';
import { DIM, VIEW, key, mx } from './kit';

interface Setup {
  /** Hip hinge, degrees forward. The back stays flat on top of it. */
  lean: number;
  /**
   * Upper arm angle from hanging in the upper torso's sagittal plane, degrees,
   * before the tilt in that puts the elbow at elbowX. 170 with elbowX 17
   * measures 167 degrees of shoulder elevation in the check.
   */
  armElev: number;
  /** Distance of the elbow from the midline. */
  elbowX: number;
  /** Distance of the hand from the midline at the stretch and at lockout. */
  handX: [number, number];
  /** Elbow flexion at the stretch and at lockout, degrees. */
  elbow: [number, number];
  pulley: V3;
  kind: 'rope' | 'bar';
  /** Stance; STANCE when left out. */
  stance?: Stance;
}

interface Stance {
  /** Hip joints above the floor. */
  floor: number;
  /** Front (left) and back (right) ankle, ahead of the hips. */
  front: number;
  back: number;
  /** Back heel raised off the floor, degrees of foot pitch about the toes. 0 is flat. */
  backHeel: number;
}

/*
 * Arms overhead: the blade rides up and rotates upward 40 degrees, as it does
 * at the top of a pulldown, and holds there for the whole rep.
 */
const SCAP = { x: 2, y: -5, z: 1, rot: 40 };
const SHOULDER_X = DIM.shoulder[0] + SCAP.x;

/*
 * Stance for the low figure: hip joints 90 above the floor, the front
 * (left) ankle 15 ahead of the hips and the back (right) ankle 22 behind.
 * Measured: the back knee bends 6 degrees with the heel flat and the back
 * shin 18 degrees forward of vertical; the front shin is within 2 degrees of
 * vertical with the knee bent 23. The first stances, floor 86 and 87 with
 * the back ankle 30 and 28 behind, bent the back knee about 20 with the back
 * shin about 30 degrees forward over a flat heel, which read as a lunge.
 * Lifting the back heel 10 to 15 degrees raised the ankle and bent the back
 * knee further, 25 to 45. Floor 90 with the back ankle 26 behind straightens
 * the back leg fully and the foot misses the floor.
 */
const STANCE: Stance = { floor: 90, front: 15, back: -22, backHeel: 0 };
const FLOOR = STANCE.floor;

function extension(s: Setup, views: FigureDef['views']): FigureDef {
  // Upper arm, right side, in the upper torso frame: armElev forward and up
  // from hanging, tilted in so the elbow sits at elbowX.
  const ux = (s.elbowX - SHOULDER_X) / DIM.upperArm;
  const th = rad(s.armElev);
  const k = Math.sqrt(1 - ux * ux);
  const u: V3 = [ux, k * Math.cos(th), k * Math.sin(th)];
  // Forearm with the hand at handX and the elbow bent e. Its sideways part is
  // set by the hand's distance from the midline, which on a bar is the grip
  // and stays fixed; the rest turns back from the upper arm until the angle
  // between them is e. The plane the elbow bends in then turns through the
  // rep, which a real upper arm allows by rotating on its own axis: measured
  // from the stretch, 9, 14 and 19 degrees at t = 0.25, 0.5 and 0.75 with
  // the rope, 12, 17 and 21 with the bar.
  const fore = (t: number): V3 => {
    const hx = key(t, [[0, s.handX[0]], [1, s.handX[1]]]);
    const e = rad(key(t, [[0, s.elbow[0]], [1, s.elbow[1]]]));
    const c = (hx - s.elbowX) / DIM.forearm;
    const m = Math.sqrt(1 - c * c);
    const psi = th + Math.acos(Math.max(-1, Math.min(1, (Math.cos(e) - ux * c) / (k * m))));
    return [c, m * Math.cos(psi), m * Math.sin(psi)];
  };
  const st = s.stance ?? STANCE;
  // A raised heel pivots the foot about the toe, so the toe stays on the floor
  // at the same distance ahead of where a flat foot's would be.
  const foot = (x: number, z: number, lift = 0) => {
    const a = rad(lift);
    const dir: V3 = [0, Math.sin(a), Math.cos(a)];
    const len = DIM.heel + DIM.toe;
    const toeZ = z + DIM.toe;
    return {
      foot: { heel: [x, st.floor - len * Math.sin(a), toeZ - len * Math.cos(a)] as V3, dir, up: [0, -Math.cos(a), Math.sin(a)] as V3 },
      pole: [0, 0, 1] as V3,
    };
  };
  const grip = (b: Body) =>
    s.kind === 'rope' ? rope(b.j.handR, b.j.handL, s.pulley) : bar('straight', b.j.handR, b.j.handL, { toward: s.pulley });
  return {
    views,
    pose: (t) => {
      const f = fore(t);
      return {
        pos: [0, 0, 0],
        pelvis: { flex: s.lean },
        scapR: SCAP,
        armR: { dirs: [u, f] },
        armL: { dirs: [mx(u), mx(f)] },
        // Left foot forward, right foot back.
        legR: foot(DIM.hipHalf, st.back, st.backHeel),
        legL: foot(-DIM.hipHalf, st.front),
      };
    },
    equipment: (b) => {
      const g = grip(b);
      return [floor(st.floor), pulley(s.pulley), cable(s.pulley, g.attach), ...g.prims];
    },
    check: {
      muscles: [
        { m: 'tricepsLong', side: 'R' },
        { m: 'tricepsLong', side: 'L' },
        { m: 'tricepsShort', side: 'R' },
        { m: 'tricepsShort', side: 'L' },
      ],
      // A rope pulls each hand along its own strand; a bar pulls both along
      // the cable.
      load: (b) => {
        const g = grip(b);
        return (['handR', 'handL'] as const).map((h) => ({
          at: b.j[h],
          dir: s.kind === 'rope' ? sub(g.attach, b.j[h]) : sub(s.pulley, g.attach),
        }));
      },
      lever: [
        { joint: 'elbowR', end: 'handR' },
        { joint: 'elbowL', end: 'handL' },
      ],
      contacts: (b) => [
        ...(st.backHeel ? [] : [{ name: 'heelR on floor', gap: b.j.heelR[1] - st.floor }]),
        { name: 'toeR on floor', gap: b.j.toeR[1] - st.floor },
        { name: 'heelL on floor', gap: b.j.heelL[1] - st.floor },
        { name: 'toeL on floor', gap: b.j.toeL[1] - st.floor },
      ],
    },
  };
}

/*
 * High stance: a long split, the front ankle 40 ahead of the hips and the
 * back ankle 60 behind, the back heel raised 25 degrees on the ball of the
 * foot, and the hips 80 off the floor. Measured: the back knee straight, the
 * front knee bent 29.
 *
 * It is long because the cable pulls the person backward, more as the weight
 * goes up, while the 65 degree hinge puts the body's weight well forward.
 * Where the ground has to push, against the feet's span front to back, for a
 * 175 lb person (Dempster segment masses) at the stretch, as room behind it /
 * room ahead of it, with no load, 20, 40, 70 and 90 lb on the rope:
 *
 *   this stance, feet 106 long:        73/33  58/48  43/63  18/88   0/106
 *   the low figure's, feet 59 long:    52/7   36/23  19/40  -8/67  -27/86
 *   front 30, back 45, floor 82:       60/21  45/36  29/52   3/78  -14/95
 *   front 35, back 55, floor 82:       69/27  54/42  38/58  12/84   -5/101
 *
 * Mid-rep, where the rope is highest, this stance's room behind runs out at
 * about 85 lb (14 at 70, -4 at 90) and the low figure's at about 55. The
 * short stance tipped forward with no load and backward past about 55 lb,
 * which made the set a balancing act. Shorter long stances bent the back knee
 * 20 to 40 degrees, a held lunge; 65 behind left the back foot unable to reach
 * the floor.
 */
const HIGH_STANCE: Stance = { floor: 80, front: 40, back: -60, backHeel: 25 };

/*
 * High: a rope, the pulley 155 off the floor, about chin height for the 178 cm
 * person standing upright, 75 above the hips, and 100 behind the hips, so the
 * back toes are 58 in front of it. A 65 degree hinge points the upper arms
 * forward and 15 degrees above level (measured 14.8), and puts the head's
 * center 109 off the floor, 46 below the pulley. The pulley is placed against
 * the hips, so the leverage below holds for either stance; it was 165 off the
 * floor with the hips at 90.
 *
 * At the stretch the forearms point back and 23 degrees up, and the cable
 * rises 11 degrees from the rope toward the pulley, so it runs close to the
 * line of the forearms. Measured share of the cable's leverage on the elbow,
 * stretch / peak at t = 0.5 / finish, and how far the cable clears the head
 * at lockout, changing one thing at a time:
 *
 *   as drawn: 18 / 87 / 39 (8.3 clear)
 *   lean 55: 7 / 86 / 46 (12.0)   60: 13 / 87 / 42 (10.2)
 *        70: 23 / 87 / 35 (6.4)
 *   pulley 190 off the floor: 0 / 85 / 50 (14.7)   170: 10 / 87 / 44 (11.2)
 *          140: 26 / 87 / 33 (5.3)   130: 31 / 86 / 29 (3.2)
 *   hips 70 in front of the pulley: 14 / 87 / 41   130: 20 / 87 / 37
 *   hands 20 apart at the stretch: 13 / 94 / 41 (forearms 4.7 from the head)
 *
 * The first version leaned 55 with the hands 20 apart and the hips about 80 in
 * front of the pulley, and there the cable worked to open the elbows at the
 * stretch (share 2, resists -1). With this pulley, the same lean and hands
 * leave the stretch with no load (share 0). Lowering the pulley or leaning
 * farther both load the stretch; leaning keeps the pulley
 * high, where this exercise has it. With the hands 30 apart the forearms pass
 * beside the head and the strands pull partly inward on the hands, which the
 * share leaves out and the sine (48 at the stretch) counts.
 */
const HIGH_PULLEY: V3 = [0, HIGH_STANCE.floor - 155, -100];

/*
 * Low: a short straight bar with the hands 26 apart, the pulley 45 off the
 * floor, about knee height, and 110 behind the hips, so the back heel is 84
 * in front of it. A 15 degree hinge. The pulley sits at knee height so the
 * bar starts near the hands, which makes it easier to get behind the head.
 *
 * Here the cable passes behind the head at lockout, and whatever brings it
 * closer to the head loads the stretch more and the finish less. Stretch /
 * peak at t = 0.5 / finish, and the cable's clearance of the head at lockout,
 * measured with the pulley 15 off the floor and 140 behind the hips, where
 * this figure first stood:
 *
 *   pulley 15 off the floor, 140 behind: 31 / 100 / 38 (5.0 clear)
 *   hips 110 in front of the pulley: 41 / 99 / 30 (0.9)
 *        125: 36 / 99 / 34 (3.0)   155: 26 / 100 / 42 (6.7)
 *   lean 5: 18 / 100 / 47 (9.3)   10: 24 / 100 / 43 (7.2)
 *        20: 37 / 99 / 33 (2.7)   25: 42 / 99 / 29 (0.5)
 *   pulley raised to 45 off the floor: 19 / 100 / 46 (8.7), or
 *        31 / 100 / 38 (4.8) with the hips moved 30 closer, as drawn
 *   hands 30 apart: 33 / 100 / 33 (3.4)
 *
 * At 125, where the hips first stood, the cable cleared the head by 3, 2 to
 * 3 px in the app, and read as touching. 140 left a visible gap and kept the
 * stretch at about a third of the peak (31) and the finish a little over a
 * third (38). Raised to knee height, the pulley keeps those shares with the
 * hips 30 closer, and the cable clears the head by 4.8 (re-measured: 9.4 at
 * the stretch, 10.2 at t = 0.9).
 */
const LOW_PULLEY: V3 = [0, FLOOR - 45, -110];

/*
 * The low figure's Back view, swung 15 degrees toward the person's left.
 * Square from behind, the cable ran straight up the midline and read as the
 * spine, and the pulley ring sat between the feet. Swung, the ring shows
 * beside the back foot and the cable leaves the body toward it. Swung 15
 * toward the right, the staggered legs drew almost on top of each other, and
 * at 25 they crossed.
 */
const BACK_LEFT: ViewDef = {
  label: 'Back',
  cam: { dir: [-0.259, 0, -0.966], up: [0, -1, 0], right: [0.966, 0, -0.259] },
};

export const group: Group = {
  figures: {
    overheadExtHigh: extension(
      {
        lean: 65,
        armElev: 170,
        elbowX: 17,
        handX: [15, 14],
        elbow: [140, 4],
        pulley: HIGH_PULLEY,
        kind: 'rope',
        stance: HIGH_STANCE,
      },
      // Side: the lean, the cable over the head, the forearms' arc. Top:
      // elbow width and the hands coming out from behind the head. With the
      // lean, Top looks down on the upper back, where the blades, which hold
      // still here, drew two grey arcs under the rope's V, so it hides them.
      [VIEW.side, { ...VIEW.top, hide: ['leg', 'scap'] }],
    ),
    overheadExtLow: extension(
      {
        lean: 15,
        armElev: 170,
        elbowX: 17,
        handX: [13, 13],
        elbow: [140, 4],
        pulley: LOW_PULLEY,
        kind: 'bar',
      },
      // Back: elbow width, the grip, and the bar behind the head. Side: the
      // lean, the stance's distance from the pulley, and the cable passing
      // behind the head at lockout.
      [BACK_LEFT, VIEW.side],
    ),
  },
  cues: {
    overheadExtHigh: {
      reach: 'Elbows fully bent with your hands behind your head and your upper arms beside your ears, pointing forward.',
      points: [
        ['Setup', 'Set the pulley at about chin height and clip a rope to it. Face away with your hips about one and a half steps in front of it. Your upper arms point forward beside your head, a little above level.'],
        ['Stance', 'Take a long split stance, with your feet about one and a half steps apart front to back. Bend your front knee about 30 degrees and keep your back leg straight, up on the ball of the foot. Lean forward about 65 degrees from the hips with your back flat. The cable pulls you backward, and more so as the weight goes up. The long stance keeps you balanced up to about 85 lb on the rope.'],
        ['Stretch', 'Bend your elbows fully so your hands go behind your head. The long head of the triceps is longest with the arm raised and the elbow fully bent. Maeo and colleagues found more triceps growth from overhead extensions than from pushdowns.'],
        ['Extend', 'Straighten your elbows, moving only at the elbows. Keep your upper arms still and your elbows a little narrower than your shoulders.'],
        ['Pulley', 'Keep the pulley at about chin height. Higher, the cable lines up with your forearms at the stretch and stops loading it.'],
        ['Avoid', 'Pulling your elbows down to help, which lowers your upper arms and shortens the long head.'],
      ],
    },
    overheadExtLow: {
      reach: 'Elbows fully bent with the bar behind your head and your upper arms up beside your ears.',
      points: [
        ['Setup', 'Set the pulley at about knee height and clip a short straight bar to it. Hold the bar about a hand\'s width in from each end. Face away with your hips about one and a half steps in front of the pulley, feet staggered, and lean forward about 15 degrees from the hips with your back flat. With the pulley at knee height, the bar starts near your hands, which makes it easier to get behind your head.'],
        ['Stretch', 'With your upper arms up beside your head, lower the bar behind your head until your elbows are fully bent. The long head of the triceps is longest here. Maeo and colleagues found more triceps growth from overhead extensions than from pushdowns.'],
        ['Extend', 'Straighten your elbows, moving only at the elbows. Keep your upper arms still and your elbows a little narrower than your shoulders.'],
        ['Distance', 'Stay about one and a half steps from the pulley. Farther back makes the stretch lighter.'],
        ['Avoid', 'Letting your elbows drift forward, which lowers your upper arms and shortens the long head. Leaning forward much more than 15 degrees, which brings the cable into the back of your head.'],
      ],
    },
  },
  exercises: {
    'cable-high-overhead-tricep-extension': 'overheadExtHigh',
    'cable-low-overhead-tricep-extension': 'overheadExtLow',
  },
};
