//! scipy.signal.find_peaks (height, distance, prominence) and peak_prominences / peak_widths, same algorithms.

/// Which conditions a peak must meet (None: not checked), as find_peaks' keyword arguments.
#[derive(Debug, Clone, Default)]
pub struct PeakOptions {
    pub height: Option<f64>,
    pub distance: Option<f64>,
    pub prominence: Option<f64>,
}

/// Peaks found and their properties (filled in for the conditions that were checked, else empty).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Peaks {
    pub indices: Vec<usize>,
    pub heights: Vec<f64>,
    pub prominences: Vec<f64>,
    pub left_bases: Vec<usize>,
    pub right_bases: Vec<usize>,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Prominences {
    pub prominences: Vec<f64>,
    pub left_bases: Vec<usize>,
    pub right_bases: Vec<usize>,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Widths {
    pub widths: Vec<f64>,
    pub width_heights: Vec<f64>,
    pub left_ips: Vec<f64>,
    pub right_ips: Vec<f64>,
}

/// Local maxima, flat tops reported at their middle sample (scipy's _local_maxima_1d).
pub fn local_maxima(x: &[f64]) -> Vec<usize> {
    let mut peaks = vec![];
    if x.len() < 3 {
        return peaks;
    }
    let i_max = x.len() - 1;
    let mut i = 1;
    while i < i_max {
        if x[i - 1] < x[i] {
            let mut ahead = i + 1;
            while ahead < i_max && x[ahead] == x[i] {
                ahead += 1;
            }
            if x[ahead] < x[i] {
                peaks.push((i + ahead - 1) / 2);
                i = ahead;
            }
        }
        i += 1;
    }
    peaks
}

/// scipy.signal.find_peaks(x, height=, distance=, prominence=) with scalar minimums.
pub fn find_peaks(x: &[f64], options: &PeakOptions) -> Peaks {
    let mut peaks = Peaks { indices: local_maxima(x), ..Default::default() };
    if let Some(height) = options.height {
        let heights: Vec<f64> = peaks.indices.iter().map(|&i| x[i]).collect();
        let keep: Vec<bool> = heights.iter().map(|&h| height <= h).collect();
        peaks.heights = heights;
        peaks.retain(&keep);
    }
    if let Some(distance) = options.distance {
        let keep = select_by_distance(&peaks.indices, x, distance);
        peaks.retain(&keep);
    }
    if let Some(prominence) = options.prominence {
        let found = peak_prominences(x, &peaks.indices);
        let keep: Vec<bool> = found.prominences.iter().map(|&p| prominence <= p).collect();
        peaks.prominences = found.prominences;
        peaks.left_bases = found.left_bases;
        peaks.right_bases = found.right_bases;
        peaks.retain(&keep);
    }
    peaks
}

impl Peaks {
    fn retain(&mut self, keep: &[bool]) {
        fn filter<T: Copy>(values: &mut Vec<T>, keep: &[bool]) {
            if values.len() == keep.len() {
                *values = values.iter().zip(keep).filter(|(_, &k)| k).map(|(v, _)| *v).collect();
            }
        }
        filter(&mut self.indices, keep);
        filter(&mut self.heights, keep);
        filter(&mut self.prominences, keep);
        filter(&mut self.left_bases, keep);
        filter(&mut self.right_bases, keep);
    }
}

/// scipy's _select_by_peak_distance: drop peaks closer than `distance` to a higher one, highest first.
fn select_by_distance(peaks: &[usize], x: &[f64], distance: f64) -> Vec<bool> {
    let distance = distance.ceil() as usize;
    let mut keep = vec![true; peaks.len()];
    let mut by_priority: Vec<usize> = (0..peaks.len()).collect();
    by_priority.sort_by(|&a, &b| x[peaks[a]].total_cmp(&x[peaks[b]]));
    for &j in by_priority.iter().rev() {
        if !keep[j] {
            continue;
        }
        let mut k = j;
        while k > 0 && peaks[j] - peaks[k - 1] < distance {
            keep[k - 1] = false;
            k -= 1;
        }
        let mut k = j + 1;
        while k < peaks.len() && peaks[k] - peaks[j] < distance {
            keep[k] = false;
            k += 1;
        }
    }
    keep
}

/// scipy.signal.peak_prominences(x, peaks) without a window length.
pub fn peak_prominences(x: &[f64], peaks: &[usize]) -> Prominences {
    let mut out = Prominences::default();
    for &peak in peaks {
        let top = x[peak];
        let (mut left_min, mut left_base) = (top, peak);
        let mut i = peak as isize;
        while i >= 0 && x[i as usize] <= top {
            if x[i as usize] < left_min {
                left_min = x[i as usize];
                left_base = i as usize;
            }
            i -= 1;
        }
        let (mut right_min, mut right_base) = (top, peak);
        let mut i = peak;
        while i < x.len() && x[i] <= top {
            if x[i] < right_min {
                right_min = x[i];
                right_base = i;
            }
            i += 1;
        }
        out.prominences.push(top - left_min.max(right_min));
        out.left_bases.push(left_base);
        out.right_bases.push(right_base);
    }
    out
}

/// scipy.signal.peak_widths(x, peaks, rel_height): width at `rel_height` of each peak's prominence below it,
/// in (interpolated) samples.
pub fn peak_widths(x: &[f64], peaks: &[usize], rel_height: f64) -> Widths {
    let prominence = peak_prominences(x, peaks);
    let mut out = Widths::default();
    for (n, &peak) in peaks.iter().enumerate() {
        let (i_min, i_max) = (prominence.left_bases[n], prominence.right_bases[n]);
        let height = x[peak] - prominence.prominences[n] * rel_height;
        let mut i = peak;
        while i_min < i && height < x[i] {
            i -= 1;
        }
        let mut left = i as f64;
        if x[i] < height {
            left += (height - x[i]) / (x[i + 1] - x[i]);
        }
        let mut i = peak;
        while i < i_max && height < x[i] {
            i += 1;
        }
        let mut right = i as f64;
        if x[i] < height {
            right -= (height - x[i]) / (x[i - 1] - x[i]);
        }
        out.widths.push(right - left);
        out.width_heights.push(height);
        out.left_ips.push(left);
        out.right_ips.push(right);
    }
    out
}
