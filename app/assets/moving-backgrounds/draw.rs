//! Draws Church Hub's own moving backgrounds (theme-backgrounds/CREDITS.md), one seamless loop each, and pipes them to ffmpeg.
//! draw <outDir> <ids|all> [seconds=20] [threads=4] [stills]
use std::{
    env,
    f32::consts::TAU,
    io::Write,
    process::{Command, Stdio},
    thread,
    time::Instant,
};

type V3 = [f32; 3];
#[derive(Clone, Copy, PartialEq)]
enum Style {
    Silk,
    Bokeh,
    Veils,
    Mist,
    Dust,
    Ribbons,
    Mesh,
    Rays,
    Waves,
}
use Style::*;
struct Scene {
    id: &'static str,
    style: Style,
    c: [&'static str; 5],
    p: [f32; 4],
    seed: u32,
}

const SCENES: &[Scene] = &[
    // Christmas
    Scene {
        id: "golden-lights",
        style: Bokeh,
        c: ["1a0a08", "4a1a12", "c98a3c", "f2c878", "ffd9a0"],
        p: [0.30, 0.34, 0.30, 0.0],
        seed: 11,
    },
    Scene {
        id: "winter-night",
        style: Dust,
        c: ["060b1c", "1d3a70", "9db4e0", "f0cf90", "ffffff"],
        p: [1.0, 0.42, 0.22, 0.0],
        seed: 5,
    },
    Scene {
        id: "evergreen",
        style: Silk,
        c: ["031a13", "0a3a2a", "14613f", "36935f", "8fd090"],
        p: [0.5, 2.4, 0.34, 0.05],
        seed: 21,
    },
    // Easter
    Scene {
        id: "first-light",
        style: Rays,
        c: ["052c4a", "0a6480", "1f9a94", "3fd8b0", "58bff0"],
        p: [-1.6, 0.75, 0.75, 0.0],
        seed: 3,
    },
    Scene {
        id: "fresh-morning",
        style: Mesh,
        c: ["0f8f83", "3fae6a", "1b78c0", "4fb8a0", "1f9ac0"],
        p: [1.6, 0.85, 0.0, 0.0],
        seed: 8,
    },
    Scene {
        id: "spring-folds",
        style: Waves,
        c: ["063a38", "0c6f5c", "2fa468", "8fcf6a", "d8f0a0"],
        p: [0.07, -0.50, 0.26, 0.0],
        seed: 14,
    },
    // Pentecost
    Scene {
        id: "warm-glow",
        style: Mist,
        c: ["2a0705", "7f1a0b", "cf4a18", "f08a34", "ff8a3a"],
        p: [0.75, 0.62, 0.16, -1.1],
        seed: 4,
    },
    Scene {
        id: "flowing-red",
        style: Silk,
        c: ["220408", "6a0d17", "b3261c", "e0602c", "ffa860"],
        p: [-0.45, 2.5, 0.45, 0.07],
        seed: 9,
    },
    Scene {
        id: "warm-wind",
        style: Ribbons,
        c: ["1c0508", "5a1218", "e0602a", "ffc070", "ffffff"],
        p: [0.55, 0.0, 0.0, 0.0],
        seed: 6,
    },
    // Harvest
    Scene {
        id: "honey-light",
        style: Bokeh,
        c: ["1d1405", "6b430c", "d08a22", "e8bd5a", "ffffff"],
        p: [0.42, 0.26, 0.35, 0.0],
        seed: 27,
    },
    Scene {
        id: "golden-folds",
        style: Waves,
        c: ["2c1406", "7d420f", "c4761c", "ee9430", "ffcc78"],
        p: [0.10, 0.42, 0.30, 0.0],
        seed: 12,
    },
    Scene {
        id: "amber-dusk",
        style: Mesh,
        c: ["7a2e10", "b5651a", "8f3418", "c98a24", "4a1d10"],
        p: [1.7, 0.95, 0.0, 0.0],
        seed: 41,
    },
    // Any Sunday
    Scene {
        id: "calm-blue",
        style: Waves,
        c: ["061a3c", "0e4078", "2479b8", "54a8d8", "b0e0ff"],
        p: [0.08, -0.36, 0.30, 0.0],
        seed: 2,
    },
    Scene {
        id: "soft-teal",
        style: Veils,
        c: ["04181f", "0c3a44", "2f9a94", "66c2b0", "4a7fc0"],
        p: [1.5, 0.34, 0.0, 0.0],
        seed: 31,
    },
    Scene {
        id: "quiet-violet",
        style: Mesh,
        c: ["241a4a", "5a4590", "2f3f86", "8f6aa8", "1b2450"],
        p: [1.6, 0.9, 0.0, 0.0],
        seed: 17,
    },
    Scene {
        id: "silver-silk",
        style: Silk,
        c: ["1f2935", "36475a", "5b7086", "93a8ba", "dce8f4"],
        p: [0.35, 2.2, 0.40, 0.05],
        seed: 33,
    },
];

fn pcg(v: u32) -> u32 {
    let s = v.wrapping_mul(747796405).wrapping_add(2891336453);
    let w = ((s >> ((s >> 28) + 4)) ^ s).wrapping_mul(277803737);
    (w >> 22) ^ w
}
fn h1(n: u32) -> f32 {
    pcg(n) as f32 / 4294967295.0
}
fn mix(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}
fn mix3(a: V3, b: V3, t: f32) -> V3 {
    [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}
fn add(c: &mut V3, k: V3, s: f32) {
    for i in 0..3 {
        c[i] += k[i] * s
    }
}
fn sstep(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
fn hex(s: &str) -> V3 {
    let v = u32::from_str_radix(s, 16).unwrap();
    [16, 8, 0].map(|b| (((v >> b) & 255) as f32 / 255.0).powf(2.2))
}
fn orbit(t: f32, ph: f32) -> [f32; 2] {
    let (s, c) = (TAU * (t + ph)).sin_cos();
    [c, s]
}

const N: i32 = 230;
const O: i32 = 20;
const Z: i32 = 6;
struct Ctx {
    t: f32,
    c: [V3; 5],
    p: [f32; 4],
    seed: u32,
    g: Vec<V3>,
}
impl Ctx {
    fn new(s: &Scene) -> Self {
        let mut g = Vec::with_capacity((N * N * Z) as usize);
        for z in 0..Z {
            for y in 0..N {
                for x in 0..N {
                    let n = pcg(((x - O) as u32).wrapping_add(pcg(
                        ((y - O) as u32).wrapping_add(pcg((z as u32).wrapping_add(s.seed)))
                    )));
                    g.push([
                        h1(n) * 2.0 - 1.0,
                        h1(n.wrapping_add(1)) * 2.0 - 1.0,
                        h1(n.wrapping_add(2)) * 2.0 - 1.0,
                    ]);
                }
            }
        }
        Ctx {
            t: 0.0,
            c: s.c.map(hex),
            p: s.p,
            seed: s.seed,
            g,
        }
    }
    /// Gradient noise whose z wraps every `per`: a full turn of z is a perfect loop.
    fn gn(&self, x: f32, y: f32, z: f32, per: i32) -> f32 {
        let (xf, yf, zf) = (x.floor(), y.floor(), z.floor());
        let (fx, fy, fz) = (x - xf, y - yf, z - zf);
        let q = |f: f32| f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        let (u, v, w) = (q(fx), q(fy), q(fz));
        let (xi, yi) = (xf as i32 + O, yf as i32 + O);
        let z0 = (zf as i32).rem_euclid(per);
        let z1 = (z0 + 1) % per;
        let layer = |zz: i32, dz: f32| {
            let b = ((zz * N + yi) * N + xi) as usize;
            let n = N as usize;
            let d = |k: usize, dx: f32, dy: f32| {
                let g = &self.g[k];
                g[0] * dx + g[1] * dy + g[2] * dz
            };
            mix(
                mix(d(b, fx, fy), d(b + 1, fx - 1.0, fy), u),
                mix(d(b + n, fx, fy - 1.0), d(b + n + 1, fx - 1.0, fy - 1.0), u),
                v,
            )
        };
        mix(layer(z0, fz), layer(z1, fz - 1.0), w)
    }
    fn fbm(&self, mut x: f32, mut y: f32, oct: i32, per: i32) -> f32 {
        let (mut a, mut s) = (0.5, 0.0);
        let z = self.t * per as f32;
        for _ in 0..oct {
            s += a * self.gn(x, y, z, per);
            x = x * 2.03 + 17.3;
            y = y * 2.03 + 17.3;
            a *= 0.5
        }
        s
    }
    fn ramp(&self, x: f32) -> V3 {
        let x = x.clamp(0.0, 1.0) * 3.0;
        mix3(
            mix3(
                mix3(self.c[0], self.c[1], sstep(0.0, 1.0, x)),
                self.c[2],
                sstep(1.0, 2.0, x),
            ),
            self.c[3],
            sstep(2.0, 3.0, x),
        )
    }
    fn cloth(&self, x: f32, y: f32) -> f32 {
        let (s, c) = self.p[0].sin_cos();
        let (qx, qy) = (c * x + s * y, c * y - s * x);
        let z = self.t * 2.0;
        let n1 = self.gn(qx * 0.42, qy * 0.50, z, 2);
        let n2 = self.gn(qx * 0.55 + 9.0, qy * 0.8 + 9.0, z, 2);
        let v = (qy + 0.75 * n1 + 0.22 * (qx * 0.9 + TAU * self.t).sin()) * self.p[1];
        0.50 * (v + 2.2 * n2).sin()
            + 0.26 * (v * 1.9 + qx * 0.7 + 2.6 * n1 + 1.3).sin()
            + 0.10 * (v * 3.7 - qx * 0.9 + 3.0 * n2 + 0.4).sin()
    }
    /// Satin: wide soft folds, lit along their crests.
    fn silk(&self, x: f32, y: f32) -> V3 {
        const E: f32 = 0.012;
        let h = self.cloth(x, y);
        let k = self.p[2] / E;
        let (gx, gy) = (
            (h - self.cloth(x + E, y)) * k,
            (h - self.cloth(x, y + E)) * k,
        );
        let l = 1.0 / (gx * gx + gy * gy + 1.0).sqrt();
        let d = (l * (gx * -0.4568 + gy * 0.6294 + 0.6294)).clamp(0.0, 1.0);
        let sp = (l * (gx * -0.2531 + gy * 0.3487 + 0.9026))
            .clamp(0.0, 1.0)
            .powi(18);
        let broad = 0.72 + 0.88 * self.fbm(x * 0.5 + 3.0, y * 0.5 + 3.0, 2, 2);
        let mut c = self.ramp((0.16 + 0.70 * d * d) * broad);
        add(&mut c, self.c[4], sp * self.p[3] * broad);
        c
    }
    /// Lights far out of focus, over a gentle gradient.
    fn bokeh(&self, x: f32, y: f32) -> V3 {
        let glow = (-((x - 0.9).powi(2) + (y + 0.5).powi(2)) * 0.55).exp();
        let mut c = mix3(
            self.c[0],
            self.c[1],
            (glow + 0.35 * self.fbm(x * 0.6, y * 0.6, 2, 2) + 0.12).clamp(0.0, 1.0),
        );
        for i in 0..46u32 {
            let n = (i * 13).wrapping_add(self.seed * 977);
            let d = h1(n + 4);
            let r = mix(0.05, self.p[0], d * d);
            let (bx, by) = ((h1(n) * 2.0 - 1.0) * 2.05, (h1(n + 1) * 2.0 - 1.0) * 1.15);
            let reach = r * 1.4 + 0.15;
            if (x - bx).abs() > reach || (y - by).abs() > reach {
                continue;
            }
            let o = orbit(self.t, h1(n + 2));
            let (ox, oy) = (bx + o[0] * 0.07 * (0.4 + d), by + o[1] * 0.10 * (0.4 + d));
            let s = ((x - ox).powi(2) + (y - oy).powi(2)).sqrt();
            let soft = mix(0.35, 0.12, d);
            let disc = 1.0 - sstep(r * (1.0 - soft), r * (1.0 + soft), s);
            if disc <= 0.0 {
                continue;
            }
            let rim = 0.75 + 0.35 * sstep(0.35, 0.95, s / r);
            let pulse = 0.55
                + 0.45 * (TAU * (self.t * (1.0 + (h1(n + 5) * 2.0).floor()) + h1(n + 6))).sin();
            let side = mix(
                self.p[2],
                1.0,
                sstep(0.35, 1.25, ((ox * 0.62).powi(2) + oy * oy).sqrt()),
            );
            add(
                &mut c,
                mix3(self.c[2], self.c[3], h1(n + 7)),
                disc * rim * pulse * side * self.p[1] * mix(1.0, 0.45, d),
            );
        }
        c
    }
    /// Light veils hanging and swaying.
    fn veils(&self, x: f32, y: f32) -> V3 {
        let mut c = mix3(self.c[0], self.c[1], sstep(1.1, -1.1, y) * 0.8);
        // GLSL's smoothstep with swapped edges, as sstep does it.
        for k in 0..3 {
            let f = k as f32;
            let u = x * 0.75 + f * 3.1;
            let z = self.t * 2.0;
            let base = -0.45
                + 0.33 * f
                + 0.55 * self.gn(u * 0.8, f * 4.0, z, 2)
                + 0.18 * (u * 1.6 + TAU * (self.t + f * 0.33)).sin();
            let d = y - base;
            let fold = 0.55
                + 0.72
                    * self.gn(
                        u * 3.2 + 2.0 * self.gn(u * 0.9, 3.0 + f, z, 2),
                        f * 9.0,
                        self.t * 3.0,
                        3,
                    );
            let body = sstep(-0.75, 0.15, d) * (-d.max(0.0) * self.p[0]).exp();
            add(
                &mut c,
                mix3(
                    self.c[2 + k % 2],
                    self.c[4],
                    (d * 0.9 + 0.15).clamp(0.0, 1.0),
                ),
                body * fold * self.p[1],
            );
        }
        c
    }
    /// Coloured mist, drifting through itself.
    fn mist(&self, x: f32, y: f32) -> V3 {
        let s = self.p[0];
        let o = orbit(self.t, 0.2);
        let (qx, qy) = (
            self.fbm(x * s + o[0] * 0.10, y * s + o[1] * 0.10, 2, 2),
            self.fbm(x * s + 5.2, y * s + 5.2, 2, 2),
        );
        let f = 0.5
            + 1.05
                * self.fbm(
                    x * s * 0.8 + 1.1 * qx + 3.0,
                    y * s * 1.15 + 1.1 * qy + 3.0,
                    3,
                    2,
                );
        let g = 0.5
            + 1.1
                * self.fbm(
                    x * s * 0.6 - 0.9 * qx + 11.0,
                    y * s * 0.6 - 0.9 * qy + 11.0,
                    2,
                    2,
                );
        let mut c = mix3(
            self.ramp(f * self.p[1]),
            self.ramp(f * self.p[1] + 0.30),
            sstep(0.35, 0.85, g),
        );
        add(
            &mut c,
            self.c[4],
            (-((x - self.p[3]).powi(2) + (y - 0.75).powi(2)) * 0.8).exp() * self.p[2] * (0.5 + f),
        );
        c
    }
    /// Fine dust in slow air: it falls a whole number of cells, so it loops.
    fn dust(&self, x: f32, y: f32) -> V3 {
        let g = (-(x * x + (y - 1.35).powi(2)) * 0.55).exp();
        let mut c = mix3(
            self.c[0],
            self.c[1],
            (g + 0.5 * self.fbm(x * 0.7, y * 0.7, 2, 2) + 0.12).clamp(0.0, 1.0),
        );
        let sway = 0.4 * self.fbm(x * 0.8, y * 0.8, 2, 2);
        for l in 0..3u32 {
            let s = 1.9 + l as f32 * 1.5;
            let (qx, qy) = (
                x * s + 0.35 * (TAU * self.t + l as f32 * 2.0).sin() + sway,
                y * s + self.t * self.p[0] * 4.0,
            );
            let (bx, by) = (qx.floor() as i32, qy.floor() as i32);
            for j in -1..=1 {
                for i in -1..=1 {
                    let (cx, cy) = (bx + i, by + j);
                    let n =
                        pcg(((cx + 64) as u32)
                            .wrapping_add(pcg((cy.rem_euclid(4) as u32)
                                .wrapping_add(pcg(l.wrapping_add(self.seed))))));
                    if h1(n.wrapping_add(9)) > 0.42 {
                        continue;
                    }
                    let (dx, dy) = (
                        qx - cx as f32 - h1(n) * 0.8 - 0.1,
                        qy - cy as f32 - h1(n.wrapping_add(1)) * 0.8 - 0.1,
                    );
                    let r = mix(0.04, self.p[2], h1(n.wrapping_add(2)).powi(3));
                    let e = (dx * dx + dy * dy) / (r * r);
                    if e > 12.0 {
                        continue;
                    }
                    let tw = 0.5
                        + 0.5
                            * (TAU
                                * (self.t * (1.0 + (h1(n.wrapping_add(3)) * 3.0).floor())
                                    + h1(n.wrapping_add(4))))
                            .sin();
                    add(
                        &mut c,
                        mix3(self.c[2], self.c[3], h1(n.wrapping_add(5))),
                        (-e).exp() * tw * self.p[1] * (0.35 + 0.65 * h1(n.wrapping_add(6))),
                    );
                }
            }
        }
        c
    }
    /// Bundles of fine glowing lines, like slow wind.
    fn ribbons(&self, x: f32, y: f32) -> V3 {
        let g = 0.5 + 0.7 * self.fbm(x * 0.6, y * 0.6, 2, 2);
        let mut c = mix3(self.c[0], self.c[1], (g * (0.6 - 0.35 * y)).clamp(0.0, 1.0));
        for b in 0..2 {
            let f = b as f32;
            for i in 0..22 {
                let k = i as f32 / 21.0;
                let l = (if b == 0 { -0.50 } else { 0.48 })
                    + 0.27 * (x * 1.05 + TAU * self.t + f * 0.5 + k * 0.9).sin()
                    + 0.11 * (x * 1.9 - TAU * self.t - f * 0.6 + k * 2.3).sin()
                    + (k - 0.5) * (0.36 + 0.24 * (x * 0.8 + f * 1.2 + TAU * self.t).sin());
                let d = (y - l).abs();
                if d > 0.7 {
                    continue;
                }
                let fade = 0.35
                    + 0.65
                        * (0.5 + 0.5 * (x * 0.9 + k * 3.0 + TAU * self.t + f * 2.0).sin()).powi(2);
                add(
                    &mut c,
                    mix3(self.c[2], self.c[3], k),
                    0.0035 / (d + 0.00455) * (-d * 9.0).exp() * fade * self.p[0],
                );
            }
        }
        c
    }
    /// Colours melting into each other.
    fn mesh(&self, x: f32, y: f32) -> V3 {
        let (x, y) = (
            x + 0.35 * self.fbm(x * 0.7, y * 0.7, 2, 2),
            y + 0.35 * self.fbm(x * 0.7 + 3.0, y * 0.7 + 3.0, 2, 2),
        );
        let (mut c, mut w) = ([0.0; 3], 0.0001);
        for i in 0..7u32 {
            let n = (i * 7).wrapping_add(self.seed * 131);
            let o = orbit(self.t, h1(n + 2));
            let s = if h1(n + 3) > 0.5 { 1.0 } else { -1.0 };
            let (ox, oy) = (
                (h1(n) * 2.0 - 1.0) * 1.75 + o[0] * 0.42 * s,
                h1(n + 1) * 2.0 - 1.0 + o[1] * 0.30 * s,
            );
            let a = (-((x - ox).powi(2) + (y - oy).powi(2)) * self.p[0]).exp();
            add(&mut c, self.c[(i % 5) as usize], a);
            w += a;
        }
        c.map(|v| v / w * self.p[1])
    }
    /// Soft light falling in from a corner.
    fn rays(&self, x: f32, y: f32) -> V3 {
        let (dx, dy) = (x - self.p[0], y - 1.7);
        let a = dx.atan2(-dy);
        let l = (dx * dx + dy * dy).sqrt();
        let o = orbit(self.t, 0.0);
        let b = 0.5
            + 0.9 * self.gn(a * 4.0, 1.0, self.t * 2.0, 2)
            + 0.35 * self.gn(a * 8.0, 4.0, self.t * 3.0, 3);
        let b = mix(b, 0.45, sstep(1.2, 0.2, l) * 0.5);
        let fall = (-l * self.p[1]).exp();
        let m = 0.5 + 0.9 * self.fbm(x * 0.8 + o[0] * 0.08, y * 0.8 + o[1] * 0.08, 3, 2);
        let c = mix3(self.c[0], self.c[1], (m * 0.8 + 0.25 * y).clamp(0.0, 1.0));
        let mut c = mix3(c, self.c[2], (fall * 1.5).clamp(0.0, 1.0) * 0.55);
        add(
            &mut c,
            mix3(self.c[3], self.c[4], (l * 0.4).clamp(0.0, 1.0)),
            b.clamp(0.0, 1.6) * fall * self.p[2],
        );
        c
    }
    /// Broad folds, one behind another.
    fn waves(&self, x: f32, y: f32) -> V3 {
        let (s, co) = self.p[1].sin_cos();
        let (x, y) = (co * x + s * y, co * y - s * x);
        let mut c = self.ramp(0.80);
        for i in 0..8 {
            let k = i as f32 / 7.0;
            let dir = if i % 2 == 0 { 1.0 } else { -1.0 };
            let d = 1.25 - 2.35 * k
                + 0.16 * (x * (0.8 + 0.3 * k) + TAU * (self.t * dir + k * 1.7)).sin()
                + 0.24 * self.gn(x * 0.5, i as f32 * 3.7, self.t * 2.0, 2)
                - y;
            let inside = sstep(-0.004, 0.004, d);
            if inside < 1.0 {
                let sh = 1.0 - self.p[2] * (-(-d).max(0.0) * 4.5).exp() * (1.0 - inside);
                c = c.map(|v| v * sh)
            }
            if inside > 0.0 {
                let t = 0.78 - 0.62 * k;
                let mut col = mix3(self.ramp(t + 0.16), self.ramp(t - 0.10), sstep(0.0, 0.6, d));
                add(&mut col, self.c[4], (-d.max(0.0) * 11.0).exp() * self.p[0]);
                c = mix3(c, col, inside);
            }
        }
        c
    }
    fn row(&self, style: Style, j: usize, w: usize, h: usize, out: &mut Vec<u8>) {
        let y = 1.0 - (j as f32 + 0.5) / h as f32 * 2.0;
        let ar = w as f32 / h as f32;
        for i in 0..w {
            let x = ((i as f32 + 0.5) / w as f32 * 2.0 - 1.0) * ar;
            let mut c = match style {
                Silk => self.silk(x, y),
                Bokeh => self.bokeh(x, y),
                Veils => self.veils(x, y),
                Mist => self.mist(x, y),
                Dust => self.dust(x, y),
                Ribbons => self.ribbons(x, y),
                Mesh => self.mesh(x, y),
                Rays => self.rays(x, y),
                Waves => self.waves(x, y),
            }
            .map(|v| v.max(0.0));
            let v = 1.0 - 0.30 * sstep(0.7, 2.1, ((x * 0.85).powi(2) + y * y).sqrt());
            c = c.map(|k| k * v);
            // White words need 4.5:1, a luminance under 0.183: highlights roll off below it.
            let l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
            const CAP: f32 = 0.172;
            const KNEE: f32 = 0.085;
            let k = if l < KNEE {
                1.0
            } else {
                (KNEE + (CAP - KNEE) * (1.0 - (-(l - KNEE) / (CAP - KNEE)).exp())) / l
            };
            for v in c {
                out.extend_from_slice(
                    &(((v * k).clamp(0.0, 1.0).powf(1.0 / 2.2) * 65535.0) as u16).to_le_bytes(),
                )
            }
        }
    }
}

fn main() {
    let a: Vec<String> = env::args().collect();
    let (dir, ids) = (&a[1], &a[2]);
    let secs: usize = a.get(3).map_or(20, |s| s.parse().unwrap());
    let threads: usize = a.get(4).map_or(4, |s| s.parse().unwrap());
    let stills = a.get(5).is_some();
    const FPS: usize = 30;
    std::fs::create_dir_all(dir).unwrap();
    for s in SCENES
        .iter()
        .filter(|s| ids == "all" || ids.split(',').any(|i| i == s.id))
    {
        let t0 = Instant::now();
        let n = if stills { 3 } else { secs * FPS };
        // Soft scenes hold no detail finer than this; ffmpeg enlarges them to 1080p.
        let (w, h) = if matches!(s.style, Bokeh | Dust | Ribbons | Waves) {
            (960, 540)
        } else {
            (640, 360)
        };
        let size = format!("{w}x{h}");
        let out = format!("{dir}/{}.{}", s.id, if stills { "png" } else { "mp4" });
        let mut cmd = Command::new("ffmpeg");
        cmd.args([
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb48le",
            "-s",
            &size,
            "-r",
            "30",
            "-i",
            "-",
        ]);
        if stills {
            cmd.args([
                "-vf",
                "scale=640:360,tile=3x1,format=rgb24",
                "-frames:v",
                "1",
            ]);
        } else {
            cmd.args(["-vf", "scale=1920:1080:flags=bicubic+accurate_rnd+full_chroma_int:sws_dither=ed:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-profile:v", "high", "-level", "4.0", "-preset", "medium", "-threads", "4", "-crf", "20", "-maxrate", "4M", "-bufsize", "8M", "-x264-params", "aq-mode=3:aq-strength=1.1", "-g", "150", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", "-an"]);
        }
        let mut ff = cmd.arg(&out).stdin(Stdio::piped()).spawn().unwrap();
        let mut pipe = ff.stdin.take().unwrap();
        let mut ctxs: Vec<Ctx> = (0..threads).map(|_| Ctx::new(s)).collect();
        let (mut drawing, mut f) = (0.0, 0);
        while f < n {
            let t1 = Instant::now();
            let m = threads.min(n - f);
            let frames: Vec<Vec<u8>> = thread::scope(|sc| {
                ctxs[..m]
                    .iter_mut()
                    .enumerate()
                    .map(|(k, c)| {
                        sc.spawn(move || {
                            c.t = (f + k) as f32 / n as f32;
                            let mut v = Vec::with_capacity(w * h * 6);
                            for j in 0..h {
                                c.row(s.style, j, w, h, &mut v)
                            }
                            v
                        })
                    })
                    .collect::<Vec<_>>()
                    .into_iter()
                    .map(|t| t.join().unwrap())
                    .collect()
            });
            drawing += t1.elapsed().as_secs_f32();
            for v in &frames {
                pipe.write_all(v).unwrap()
            }
            f += m;
        }
        drop(pipe);
        assert!(ff.wait().unwrap().success());
        println!(
            "{} {n} frames {:.1}s (drawing {drawing:.1}s) {} KB",
            s.id,
            t0.elapsed().as_secs_f32(),
            std::fs::metadata(&out).unwrap().len() / 1024
        );
    }
}
