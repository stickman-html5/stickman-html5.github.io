use crate::levels::{build_all_levels, LevelSpec, LEVEL_COUNT};
use crate::particles::ParticlePool;

pub const GRAVITY: f32 = 1050.0;
pub const PLAYER_RADIUS: f32 = 13.0;
pub const MAX_HOOK_DISTANCE: f32 = 450.0;

pub const EVENT_HOOK: u32 = 1 << 0;
pub const EVENT_BOUNCE: u32 = 1 << 1;
pub const EVENT_BUMPER: u32 = 1 << 2;
pub const EVENT_FLIP: u32 = 1 << 3;
pub const EVENT_WIN: u32 = 1 << 4;
pub const EVENT_FELL: u32 = 1 << 5;
pub const EVENT_RING: u32 = 1 << 6;

const TRAIL_CAP: usize = 32;
const TRAJ_POINTS: usize = 8;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GameStatus {
    Playing = 0,
    Won = 1,
    Fell = 2,
}

pub struct StickmanEngine {
    pub levels: Vec<LevelSpec>,
    pub level_idx: usize,
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub hooked_idx: Option<usize>,
    pub rope_len: f32,
    pub spin_angle: f32,
    pub spin_vel: f32,
    pub flips: u32,
    pub air_spin_accum: f32,
    pub combo: u32,
    pub elapsed: f32,
    pub status: GameStatus,
    pub camera_x: f32,
    pub camera_zoom: f32,
    pub screen_shake: f32,
    pub bumper_pulse: [f32; 16],
    pub ring_collected_mask: u32,
    pub trail: Vec<(f32, f32)>,
    pub particles: ParticlePool,
    // Packed export buffers
    pub state_buf: [f32; 23],
    pub anchors_buf: Vec<f32>,
    pub pads_buf: Vec<f32>,
    pub bumpers_buf: Vec<f32>,
    pub rings_buf: Vec<f32>,
    pub trail_buf: Vec<f32>,
    pub trajectory_buf: Vec<f32>,
    pub particles_buf: Vec<f32>,
}

impl StickmanEngine {
    pub fn new() -> Self {
        let mut engine = Self {
            levels: build_all_levels(),
            level_idx: 0,
            x: 105.0,
            y: 220.0,
            vx: 225.0,
            vy: -140.0,
            hooked_idx: None,
            rope_len: 0.0,
            spin_angle: 0.0,
            spin_vel: 0.0,
            flips: 0,
            air_spin_accum: 0.0,
            combo: 0,
            elapsed: 0.0,
            status: GameStatus::Playing,
            camera_x: 0.0,
            camera_zoom: 1.0,
            screen_shake: 0.0,
            bumper_pulse: [0.0; 16],
            ring_collected_mask: 0,
            trail: Vec::with_capacity(TRAIL_CAP),
            particles: ParticlePool::new(),
            state_buf: [0.0; 23],
            anchors_buf: Vec::with_capacity(64),
            pads_buf: Vec::with_capacity(48),
            bumpers_buf: Vec::with_capacity(64),
            rings_buf: Vec::with_capacity(48),
            trail_buf: Vec::with_capacity(TRAIL_CAP * 2),
            trajectory_buf: Vec::with_capacity(TRAJ_POINTS * 2),
            particles_buf: Vec::with_capacity(192),
        };
        engine.init_level(0);
        engine
    }

    pub fn current_level(&self) -> &LevelSpec {
        &self.levels[self.level_idx.min(self.levels.len() - 1)]
    }

    pub fn init_level(&mut self, level_idx: usize) {
        let clamped = level_idx.min(self.levels.len() - 1);
        self.level_idx = clamped;
        let (sx, sy) = {
            let lvl = &self.levels[clamped];
            (lvl.start_x, lvl.start_y)
        };
        self.x = sx;
        self.y = sy;
        self.vx = 225.0;
        self.vy = -140.0;
        self.hooked_idx = None;
        self.rope_len = 0.0;
        self.spin_angle = 0.0;
        self.spin_vel = 0.0;
        self.flips = 0;
        self.air_spin_accum = 0.0;
        self.combo = 0;
        self.elapsed = 0.0;
        self.status = GameStatus::Playing;
        self.camera_x = (sx - 180.0).max(0.0);
        self.camera_zoom = 1.0;
        self.screen_shake = 0.0;
        self.bumper_pulse = [0.0; 16];
        self.ring_collected_mask = 0;
        self.trail.clear();
        self.particles.clear();
        self.sync_buffers();
    }

    pub fn find_nearest_anchor(&self, lvl: &LevelSpec) -> Option<(usize, f32, f32, f32)> {
        let mut best: Option<(usize, f32, f32, f32)> = None;
        for (i, a) in lvl.anchors.iter().enumerate() {
            let (ax, ay, _) = a.eval(self.elapsed);
            if ax + 95.0 < self.x {
                continue;
            }
            let dist = (ax - self.x).hypot(ay - self.y);
            if dist <= MAX_HOOK_DISTANCE && dist > 20.0 {
                if best.map_or(true, |b| dist < b.3) {
                    best = Some((i, ax, ay, dist));
                }
            }
        }
        best
    }

    pub fn step(&mut self, raw_dt: f32, holding: bool, relaxed: bool) -> u32 {
        let clamped_dt = raw_dt.clamp(0.0, 0.05);
        let dt = if relaxed { clamped_dt * 0.75 } else { clamped_dt };

        for p in self.bumper_pulse.iter_mut() {
            *p = (*p - clamped_dt * 4.0).max(0.0);
        }
        self.screen_shake = (self.screen_shake - clamped_dt * 3.5).max(0.0);
        self.particles.step(clamped_dt);

        if self.status != GameStatus::Playing {
            self.sync_buffers();
            return 0;
        }

        let mut events: u32 = 0;
        self.elapsed += dt;

        // Grappling hook latch & release
        if holding && self.hooked_idx.is_none() {
            let found = self.find_nearest_anchor(&self.levels[self.level_idx]);
            if let Some((idx, ax, ay, dist)) = found {
                self.hooked_idx = Some(idx);
                self.rope_len = dist.max(65.0);
                self.air_spin_accum = 0.0;
                self.spin_vel = 0.0;
                self.particles.spawn_burst(ax, ay, 8, 165.0, 1.0);
                events |= EVENT_HOOK;
            }
        } else if !holding && self.hooked_idx.is_some() {
            self.hooked_idx = None;
            let speed = self.vx.hypot(self.vy);
            if speed > 215.0 {
                self.spin_vel = (self.vx * 0.025).clamp(-14.5, 14.5);
            }
        }

        // Integrate velocity & gravity
        self.vy += GRAVITY * dt;
        self.x += self.vx * dt;
        self.y += self.vy * dt;

        if self.y < 18.0 {
            self.y = 18.0;
            if self.vy < 0.0 {
                self.vy *= 0.25;
            }
        }

        // Radial pendulum constraint
        if let Some(idx) = self.hooked_idx {
            let (ax, ay, _) = self.levels[self.level_idx].anchors[idx].eval(self.elapsed);
            let dx = self.x - ax;
            let dy = self.y - ay;
            let dist = dx.hypot(dy);
            if dist > self.rope_len && dist > 1e-4 {
                let nx = dx / dist;
                let ny = dy / dist;
                self.x = ax + nx * self.rope_len;
                self.y = ay + ny * self.rope_len;

                let radial_v = self.vx * nx + self.vy * ny;
                if radial_v > 0.0 {
                    self.vx -= radial_v * nx;
                    self.vy -= radial_v * ny;
                }

                let tx = -ny;
                let ty = nx;
                let forward_tangent = if tx >= 0.0 { (tx, ty) } else { (-tx, -ty) };
                self.vx += forward_tangent.0 * 400.0 * dt;
                self.vy += forward_tangent.1 * 400.0 * dt;
            }
            self.spin_angle *= 0.8;
        } else if self.spin_vel.abs() > 0.1 {
            let d_angle = self.spin_vel * dt;
            self.spin_angle += d_angle;
            self.air_spin_accum += d_angle.abs();
            if self.air_spin_accum >= core::f32::consts::TAU {
                self.air_spin_accum -= core::f32::consts::TAU;
                self.flips += 1;
                self.combo += 1;
                self.vx = (self.vx + 24.0).min(840.0);
                self.particles.spawn_burst(self.x, self.y, 10, 180.0, 2.0);
                events |= EVENT_FLIP;
            }
        }

        // Bounce pads
        let pad_len = self.levels[self.level_idx].pads.len();
        for pi in 0..pad_len {
            let pad = self.levels[self.level_idx].pads[pi];
            if self.vy > 0.0
                && self.x >= pad.x - PLAYER_RADIUS
                && self.x <= pad.x + pad.w + PLAYER_RADIUS
                && self.y + PLAYER_RADIUS >= pad.y
                && self.y - PLAYER_RADIUS <= pad.y + pad.h + 10.0
            {
                self.y = pad.y - PLAYER_RADIUS;
                self.vy = pad.boost_vy;
                self.vx = self.vx.max(265.0);
                self.hooked_idx = None;
                self.spin_vel = (self.vx * 0.022).clamp(6.5, 13.5);
                self.screen_shake = 0.35;
                self.particles.spawn_burst(self.x, pad.y, 12, 220.0, 3.0);
                events |= EVENT_BOUNCE;
            }
        }

        // Circular spring bumpers
        let bumper_len = self.levels[self.level_idx].bumpers.len();
        for bi in 0..bumper_len {
            let b = self.levels[self.level_idx].bumpers[bi];
            let dx = self.x - b.x;
            let dy = self.y - b.y;
            let dist = dx.hypot(dy);
            let min_dist = b.r + PLAYER_RADIUS;
            if dist < min_dist && dist > 1e-4 {
                let nx = dx / dist;
                let ny = dy / dist;
                self.x = b.x + nx * (min_dist + 2.0);
                self.y = b.y + ny * (min_dist + 2.0);
                self.vx = (nx * b.bounce_speed + 150.0).max(210.0);
                self.vy = (ny * b.bounce_speed - 140.0).min(-290.0);
                self.hooked_idx = None;
                self.spin_vel = 9.5;
                self.screen_shake = 0.55;
                if bi < self.bumper_pulse.len() {
                    self.bumper_pulse[bi] = 1.0;
                }
                self.particles.spawn_burst(b.x + nx * b.r, b.y + ny * b.r, 12, 250.0, 4.0);
                events |= EVENT_BUMPER;
            }
        }

        // Golden speed boost rings
        let ring_len = self.levels[self.level_idx].rings.len().min(32);
        for ri in 0..ring_len {
            let bit = 1_u32 << ri;
            if self.ring_collected_mask & bit != 0 {
                continue;
            }
            let ring = self.levels[self.level_idx].rings[ri];
            if (self.x - ring.x).hypot(self.y - ring.y) <= ring.r + PLAYER_RADIUS {
                self.ring_collected_mask |= bit;
                self.vx = (self.vx + 185.0).min(860.0);
                self.vy = self.vy.min(-140.0);
                self.combo += 1;
                self.screen_shake = 0.28;
                self.particles.spawn_burst(ring.x, ring.y, 14, 240.0, 2.0);
                events |= EVENT_RING;
            }
        }

        // Clamp speeds & compute smooth dynamic camera zoom + chase
        self.vx = self.vx.clamp(-240.0, 860.0);
        self.vy = self.vy.clamp(-960.0, 960.0);
        let speed = self.vx.hypot(self.vy);
        let target_zoom = (1.0 - ((speed - 360.0).max(0.0) / 1800.0)).clamp(0.84, 1.0);
        self.camera_zoom += (target_zoom - self.camera_zoom) * (1.0 - (-5.0 * clamped_dt).exp());

        let target_cam_x = (self.x - 245.0).max(0.0);
        self.camera_x += (target_cam_x - self.camera_x) * (1.0 - (-9.0 * clamped_dt).exp());

        self.trail.push((self.x, self.y));
        if self.trail.len() > TRAIL_CAP {
            self.trail.remove(0);
        }

        let (finish_x, floor_y) = {
            let lvl = &self.levels[self.level_idx];
            (lvl.finish_x, lvl.floor_y)
        };
        if self.x >= finish_x {
            self.status = GameStatus::Won;
            self.hooked_idx = None;
            self.particles.spawn_burst(self.x, self.y, 28, 310.0, 5.0);
            events |= EVENT_WIN;
        } else if self.y > floor_y {
            self.status = GameStatus::Fell;
            self.hooked_idx = None;
            self.combo = 0;
            events |= EVENT_FELL;
        }

        self.sync_buffers();
        events
    }

    pub fn sync_buffers(&mut self) {
        let candidate = self.find_nearest_anchor(&self.levels[self.level_idx]);
        let lvl = &self.levels[self.level_idx];

        let (hooked_flag, hook_x, hook_y) = if let Some(idx) = self.hooked_idx {
            let (ax, ay, _) = lvl.anchors[idx].eval(self.elapsed);
            (1.0, ax, ay)
        } else {
            (0.0, 0.0, 0.0)
        };

        let (has_cand, cand_x, cand_y, cand_idx) = if let Some((idx, cx, cy, _)) = candidate {
            (1.0, cx, cy, Some(idx))
        } else {
            (0.0, 0.0, 0.0, None)
        };

        self.state_buf = [
            self.x,
            self.y,
            self.vx,
            self.vy,
            hooked_flag,
            hook_x,
            hook_y,
            self.spin_angle,
            self.spin_vel,
            self.flips as f32,
            self.combo as f32,
            self.elapsed,
            (self.status as u8) as f32,
            self.camera_x,
            lvl.finish_x,
            lvl.floor_y,
            cand_x,
            cand_y,
            has_cand,
            lvl.par_time,
            lvl.world as f32,
            self.screen_shake,
            self.camera_zoom,
        ];

        self.anchors_buf.clear();
        for (i, a) in lvl.anchors.iter().enumerate() {
            let (ax, ay, moving) = a.eval(self.elapsed);
            let is_hooked = if self.hooked_idx == Some(i) { 1.0 } else { 0.0 };
            let is_cand = if self.hooked_idx.is_none() && cand_idx == Some(i) { 1.0 } else { 0.0 };
            self.anchors_buf.extend_from_slice(&[
                ax,
                ay,
                is_hooked,
                is_cand,
                if moving { 1.0 } else { 0.0 },
            ]);
        }

        self.pads_buf.clear();
        for p in lvl.pads.iter() {
            self.pads_buf.extend_from_slice(&[p.x, p.y, p.w, p.h]);
        }

        self.bumpers_buf.clear();
        for (bi, b) in lvl.bumpers.iter().enumerate() {
            let pulse = if bi < self.bumper_pulse.len() { self.bumper_pulse[bi] } else { 0.0 };
            self.bumpers_buf.extend_from_slice(&[b.x, b.y, b.r, pulse]);
        }

        self.rings_buf.clear();
        for (ri, r) in lvl.rings.iter().enumerate() {
            let collected = if ri < 32 && (self.ring_collected_mask & (1_u32 << ri)) != 0 {
                1.0
            } else {
                0.0
            };
            self.rings_buf.extend_from_slice(&[r.x, r.y, r.r, collected]);
        }

        self.trail_buf.clear();
        for &(tx, ty) in self.trail.iter() {
            self.trail_buf.push(tx);
            self.trail_buf.push(ty);
        }

        self.trajectory_buf.clear();
        if self.hooked_idx.is_some() {
            for s in 1..=TRAJ_POINTS {
                let t = (s as f32) * 0.065;
                self.trajectory_buf.push(self.x + self.vx * t);
                self.trajectory_buf.push(self.y + self.vy * t + 0.5 * GRAVITY * t * t);
            }
        }

        self.particles.write_flat(&mut self.particles_buf);
    }

    pub fn level_count() -> usize {
        LEVEL_COUNT
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nearest_anchor_picks_forward_in_range_ring() {
        let engine = StickmanEngine::new();
        let found = engine.find_nearest_anchor(engine.current_level());
        assert!(found.is_some());
        let (idx, ax, _, dist) = found.unwrap();
        assert_eq!(idx, 0);
        assert!(ax > engine.x);
        assert!(dist <= MAX_HOOK_DISTANCE);
    }

    #[test]
    fn radial_pendulum_constraint_preserves_rope_length() {
        let mut engine = StickmanEngine::new();
        let mut latched = false;
        for _ in 0..60 {
            let ev = engine.step(1.0 / 60.0, true, false);
            if ev & EVENT_HOOK != 0 {
                latched = true;
            }
            if let Some(idx) = engine.hooked_idx {
                let (ax, ay, _) = engine.current_level().anchors[idx].eval(engine.elapsed);
                let d = (engine.x - ax).hypot(engine.y - ay);
                assert!(d <= engine.rope_len + 0.5);
            }
        }
        assert!(latched);
    }

    #[test]
    fn bounce_pad_launches_player_upward_and_unhooks() {
        let mut engine = StickmanEngine::new();
        let pad = engine.current_level().pads[0];
        engine.x = pad.x + pad.w * 0.5;
        engine.y = pad.y - 2.0;
        engine.vy = 260.0;
        engine.hooked_idx = Some(0);
        engine.rope_len = 500.0;

        let ev = engine.step(1.0 / 60.0, true, false);
        assert_ne!(ev & EVENT_BOUNCE, 0);
        assert!(engine.vy < -500.0);
        assert!(engine.hooked_idx.is_none());
    }

    #[test]
    fn spring_bumper_and_speed_ring_trigger_boosts() {
        let mut engine = StickmanEngine::new();
        engine.init_level(11); // World 2 level with bumpers & rings
        let bumper = engine.current_level().bumpers[0];
        engine.x = bumper.x - bumper.r * 0.5;
        engine.y = bumper.y;
        let ev = engine.step(1.0 / 60.0, false, false);
        assert_ne!(ev & EVENT_BUMPER, 0);

        let ring = engine.current_level().rings[0];
        engine.x = ring.x;
        engine.y = ring.y;
        engine.vx = 250.0;
        let ev_ring = engine.step(1.0 / 60.0, false, false);
        assert_ne!(ev_ring & EVENT_RING, 0);
        assert!(engine.vx >= 400.0);
    }

    #[test]
    fn moving_anchors_oscillate_in_later_worlds() {
        let mut engine = StickmanEngine::new();
        engine.init_level(14);
        let (x0, y0, is_mov) = engine.current_level().anchors[1].eval(0.0);
        assert!(is_mov);
        let (x1, y1, _) = engine.current_level().anchors[1].eval(0.8);
        assert!((x1 - x0).hypot(y1 - y0) > 10.0);
    }

    #[test]
    fn all_30_levels_across_3_worlds_valid_and_finishable() {
        let mut engine = StickmanEngine::new();
        assert_eq!(engine.levels.len(), 30);
        for (i, lvl) in engine.levels.iter().enumerate() {
            assert_eq!(lvl.world, (i / 10) as u8);
            assert!(lvl.finish_x > lvl.start_x + 1200.0);
            assert!(!lvl.anchors.is_empty());
        }
        engine.init_level(29);
        assert_eq!(engine.current_level().world, 2);
        engine.x = engine.current_level().finish_x - 2.0;
        engine.vx = 400.0;
        engine.vy = 0.0;
        let ev = engine.step(1.0 / 60.0, false, false);
        assert_ne!(ev & EVENT_WIN, 0);
        assert_eq!(engine.status, GameStatus::Won);
    }
}
