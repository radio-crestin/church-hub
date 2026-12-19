//! scipy.optimize.minimize(method="Nelder-Mead") with scipy's defaults (non-adaptive coefficients, 5% initial
//! simplex), its stopping rule (xatol and fatol both met, or maxiter iterations) and its update order, so the
//! same objective takes the same steps.

pub struct Options {
    pub xatol: f64,
    pub fatol: f64,
    pub maxiter: usize,
}

impl Default for Options {
    fn default() -> Self {
        Self { xatol: 1e-4, fatol: 1e-4, maxiter: 0 }
    }
}

const RHO: f64 = 1.0;
const CHI: f64 = 2.0;
const PSI: f64 = 0.5;
const SIGMA: f64 = 0.5;
const NONZDELT: f64 = 0.05;
const ZDELT: f64 = 0.00025;

/// The best point found (scipy's result.x) and its value.
pub fn minimize(mut f: impl FnMut(&[f64]) -> f64, x0: &[f64], options: &Options) -> (Vec<f64>, f64) {
    let n = x0.len();
    let maxiter = if options.maxiter == 0 { 200 * n } else { options.maxiter };
    // scipy: with only maxiter given, function evaluations are unlimited; with neither, both are 200 * n.
    let maxfun = if options.maxiter == 0 { 200 * n } else { usize::MAX };
    let mut sim: Vec<Vec<f64>> = vec![x0.to_vec()];
    for k in 0..n {
        let mut y = x0.to_vec();
        y[k] = if y[k] != 0.0 { (1.0 + NONZDELT) * y[k] } else { ZDELT };
        sim.push(y);
    }
    let mut calls = 0usize;
    let mut evaluate = |x: &[f64], calls: &mut usize| {
        *calls += 1;
        f(x)
    };
    let mut fsim: Vec<f64> = sim.iter().map(|x| evaluate(x, &mut calls)).collect();
    sort_simplex(&mut sim, &mut fsim);

    let mut iterations = 1;
    while calls < maxfun && iterations < maxiter {
        let x_spread = sim[1..].iter().flat_map(|x| x.iter().zip(&sim[0]).map(|(a, b)| (a - b).abs())).fold(0.0, f64::max);
        let f_spread = fsim[1..].iter().map(|v| (fsim[0] - v).abs()).fold(0.0, f64::max);
        if x_spread <= options.xatol && f_spread <= options.fatol {
            break;
        }
        let xbar: Vec<f64> = (0..n).map(|j| sim[..n].iter().map(|x| x[j]).sum::<f64>() / n as f64).collect();
        let worst = sim[n].clone();
        let point = |a: f64, b: f64| -> Vec<f64> { xbar.iter().zip(&worst).map(|(m, w)| a * m - b * w).collect() };
        let xr = point(1.0 + RHO, RHO);
        let fxr = evaluate(&xr, &mut calls);
        let mut shrink = false;
        if fxr < fsim[0] {
            let xe = point(1.0 + RHO * CHI, RHO * CHI);
            let fxe = evaluate(&xe, &mut calls);
            if fxe < fxr {
                (sim[n], fsim[n]) = (xe, fxe);
            } else {
                (sim[n], fsim[n]) = (xr, fxr);
            }
        } else if fxr < fsim[n - 1] {
            (sim[n], fsim[n]) = (xr, fxr);
        } else if fxr < fsim[n] {
            // Outside contraction.
            let xc = point(1.0 + PSI * RHO, PSI * RHO);
            let fxc = evaluate(&xc, &mut calls);
            if fxc <= fxr {
                (sim[n], fsim[n]) = (xc, fxc);
            } else {
                shrink = true;
            }
        } else {
            // Inside contraction.
            let xcc: Vec<f64> = xbar.iter().zip(&worst).map(|(m, w)| (1.0 - PSI) * m + PSI * w).collect();
            let fxcc = evaluate(&xcc, &mut calls);
            if fxcc < fsim[n] {
                (sim[n], fsim[n]) = (xcc, fxcc);
            } else {
                shrink = true;
            }
        }
        if shrink {
            for j in 1..=n {
                sim[j] = sim[0].iter().zip(&sim[j]).map(|(b, x)| b + SIGMA * (x - b)).collect();
                fsim[j] = evaluate(&sim[j], &mut calls);
            }
        }
        iterations += 1;
        sort_simplex(&mut sim, &mut fsim);
    }
    let best = fsim.iter().copied().fold(f64::INFINITY, f64::min);
    (sim[0].clone(), best)
}

/// Order the simplex by value, ties kept in place (numpy's argsort on a few elements is an insertion sort).
fn sort_simplex(sim: &mut Vec<Vec<f64>>, fsim: &mut Vec<f64>) {
    let mut order: Vec<usize> = (0..fsim.len()).collect();
    order.sort_by(|&a, &b| fsim[a].total_cmp(&fsim[b]));
    *sim = order.iter().map(|&i| sim[i].clone()).collect();
    *fsim = order.iter().map(|&i| fsim[i]).collect();
}
