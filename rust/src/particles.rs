pub const MAX_PARTICLES: usize = 48;

#[derive(Clone, Copy, Default)]
pub struct Particle {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub life: f32,
    pub max_life: f32,
    pub kind: f32,
}

pub struct ParticlePool {
    items: [Particle; MAX_PARTICLES],
    cursor: usize,
    seed: u32,
}

impl ParticlePool {
    pub fn new() -> Self {
        Self {
            items: [Particle::default(); MAX_PARTICLES],
            cursor: 0,
            seed: 0x9E37_79B9,
        }
    }

    pub fn clear(&mut self) {
        for p in self.items.iter_mut() {
            p.life = 0.0;
        }
    }

    fn next_rand(&mut self) -> f32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        ((self.seed >> 8) as f32) / 16_777_216.0
    }

    pub fn spawn_burst(&mut self, x: f32, y: f32, count: usize, speed: f32, kind: f32) {
        for i in 0..count {
            let base_angle = (i as f32 / count.max(1) as f32) * core::f32::consts::TAU;
            let jitter = (self.next_rand() - 0.5) * 0.6;
            let angle = base_angle + jitter;
            let mag = speed * (0.55 + self.next_rand() * 0.6);
            let max_life = 0.38 + self.next_rand() * 0.25;
            let slot = &mut self.items[self.cursor];
            slot.x = x;
            slot.y = y;
            slot.vx = angle.cos() * mag;
            slot.vy = angle.sin() * mag - 40.0;
            slot.max_life = max_life;
            slot.life = max_life;
            slot.kind = kind;
            self.cursor = (self.cursor + 1) % MAX_PARTICLES;
        }
    }

    pub fn step(&mut self, dt: f32) {
        for p in self.items.iter_mut() {
            if p.life <= 0.0 {
                continue;
            }
            p.life = (p.life - dt).max(0.0);
            p.vy += 420.0 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
    }

    pub fn write_flat(&self, out: &mut Vec<f32>) {
        out.clear();
        for p in self.items.iter() {
            if p.life > 0.0 {
                let norm_life = (p.life / p.max_life.max(0.01)).clamp(0.0, 1.0);
                out.push(p.x);
                out.push(p.y);
                out.push(norm_life);
                out.push(p.kind);
            }
        }
    }
}
