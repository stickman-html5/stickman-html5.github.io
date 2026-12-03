#[derive(Clone, Copy)]
pub struct AnchorSpec {
    pub x: f32,
    pub y: f32,
    pub amp_x: f32,
    pub amp_y: f32,
    pub freq: f32,
    pub phase: f32,
}

impl AnchorSpec {
    pub const fn fixed(x: f32, y: f32) -> Self {
        Self {
            x,
            y,
            amp_x: 0.0,
            amp_y: 0.0,
            freq: 0.0,
            phase: 0.0,
        }
    }

    pub const fn moving(x: f32, y: f32, amp_x: f32, amp_y: f32, freq: f32, phase: f32) -> Self {
        Self {
            x,
            y,
            amp_x,
            amp_y,
            freq,
            phase,
        }
    }

    pub fn eval(self, elapsed: f32) -> (f32, f32, bool) {
        let is_moving = self.amp_x != 0.0 || self.amp_y != 0.0;
        if !is_moving {
            return (self.x, self.y, false);
        }
        let t = elapsed * self.freq + self.phase;
        (self.x + self.amp_x * t.sin(), self.y + self.amp_y * t.cos(), true)
    }
}

#[derive(Clone, Copy)]
pub struct PadSpec {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub boost_vy: f32,
}

#[derive(Clone, Copy)]
pub struct BumperSpec {
    pub x: f32,
    pub y: f32,
    pub r: f32,
    pub bounce_speed: f32,
}

#[derive(Clone, Copy)]
pub struct RingSpec {
    pub x: f32,
    pub y: f32,
    pub r: f32,
}

pub struct LevelSpec {
    pub world: u8, // 0 = Sky City, 1 = Neon Factory, 2 = Sunset Canyon
    pub start_x: f32,
    pub start_y: f32,
    pub finish_x: f32,
    pub floor_y: f32,
    pub par_time: f32,
    pub anchors: Vec<AnchorSpec>,
    pub pads: Vec<PadSpec>,
    pub bumpers: Vec<BumperSpec>,
    pub rings: Vec<RingSpec>,
}

pub const LEVEL_COUNT: usize = 30;

/// Deterministically builds 30 progressive courses across 3 themed worlds:
/// - World 0 (Levels 1–10): Sky City (crisp hooks, generous bounce pads, intro rings)
/// - World 1 (Levels 11–20): Neon Factory (moving hooks, orange spring bumpers, speed rings)
/// - World 2 (Levels 21–30): Sunset Canyon (multi-axis moving rings, dense vaults, turbo finales)
pub fn build_all_levels() -> Vec<LevelSpec> {
    let mut out = Vec::with_capacity(LEVEL_COUNT);

    for idx in 0..LEVEL_COUNT {
        let world = (idx / 10) as u8;
        let sub = (idx % 10) as usize; // 0..9 inside world
        let anchor_count = 4 + (idx / 5).min(5); // 4..9 anchors
        let spacing = 395.0 + (world as f32) * 35.0 + ((sub % 4) as f32) * 18.0;

        let mut anchors = Vec::with_capacity(anchor_count);
        let mut pads = Vec::new();
        let mut bumpers = Vec::new();
        let mut rings = Vec::new();

        let mut cursor_x = 340.0_f32;
        for a in 0..anchor_count {
            let wave = (((idx * 3 + a * 5) % 7) as f32 - 3.0) * 11.0;
            let base_y = (128.0 + wave).clamp(95.0, 170.0);

            let anchor = if world == 0 && idx < 5 {
                AnchorSpec::fixed(cursor_x, base_y)
            } else if world == 0 {
                if a % 2 == 1 {
                    AnchorSpec::moving(cursor_x, base_y, 38.0 + (sub as f32) * 3.0, 0.0, 1.9, a as f32)
                } else {
                    AnchorSpec::fixed(cursor_x, base_y)
                }
            } else if world == 1 {
                match a % 3 {
                    1 => AnchorSpec::moving(cursor_x, base_y, 52.0 + (sub as f32) * 2.5, 0.0, 2.2, a as f32 * 0.9),
                    2 => AnchorSpec::moving(cursor_x, base_y, 0.0, 38.0 + (sub as f32) * 1.5, 2.3, a as f32 * 1.3),
                    _ => AnchorSpec::fixed(cursor_x, base_y),
                }
            } else {
                match a % 3 {
                    0 if a > 0 => AnchorSpec::moving(cursor_x, base_y, 58.0, 26.0, 2.45, a as f32 * 0.8),
                    1 => AnchorSpec::moving(cursor_x, base_y, 64.0, -24.0, 2.55, a as f32 * 1.4),
                    _ => AnchorSpec::moving(cursor_x, base_y, 46.0, 34.0, 2.35, a as f32 * 1.9),
                }
            };
            anchors.push(anchor);

            // Bounce pads strategically placed under wide swing gaps
            let place_pad = if world == 0 {
                a % 2 == 0 || (idx < 3 && a + 1 < anchor_count)
            } else {
                (a + idx) % 2 == 0 && a + 1 < anchor_count
            };
            if place_pad {
                let pad_w = (148.0 - (world as f32) * 15.0 - (sub as f32) * 1.4).max(106.0);
                pads.push(PadSpec {
                    x: cursor_x + spacing * 0.34,
                    y: 458.0 + ((a % 2) as f32) * 5.0,
                    w: pad_w,
                    h: 20.0,
                    boost_vy: -(650.0 + (world as f32) * 42.0 + (sub as f32) * 4.0),
                });
            }

            // Orange spring bumpers introduced from Level 4 onward
            if idx >= 3 && a > 0 && a + 1 < anchor_count && ((a + idx) % 2 == 1) {
                let bx = cursor_x + spacing * 0.48;
                let by = 292.0 + (((a + idx) % 3) as f32) * 20.0;
                bumpers.push(BumperSpec {
                    x: bx,
                    y: by,
                    r: 28.0 + ((a % 2) as f32) * 4.0,
                    bounce_speed: 625.0 + (world as f32) * 35.0,
                });
            }

            // Golden speed boost rings hovering at ideal 45-degree launch height
            if a + 1 < anchor_count && (a % 2 == 1 || world >= 1) {
                rings.push(RingSpec {
                    x: cursor_x + spacing * 0.52,
                    y: 215.0 + (((idx + a) % 3) as f32) * 24.0,
                    r: 30.0,
                });
            }

            cursor_x += spacing;
        }

        let finish_x = cursor_x + 120.0;
        let par_time = ((finish_x - 100.0) / (340.0 + (world as f32) * 22.0)).clamp(5.2, 13.5);

        out.push(LevelSpec {
            world,
            start_x: 105.0,
            start_y: 220.0,
            finish_x,
            floor_y: 505.0,
            par_time: (par_time * 10.0).round() / 10.0,
            anchors,
            pads,
            bumpers,
            rings,
        });
    }

    out
}
