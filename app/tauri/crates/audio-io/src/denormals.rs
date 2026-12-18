//! Flush denormals to zero on the audio thread: a decaying reverb or filter tail would otherwise fall into subnormal
//! floats, which the CPU processes up to 100× slower. A register write, no system call.

/// Sets flush-to-zero (and denormals-are-zero on x86) for the calling thread.
// The SSE control register has no other stable accessor on x86.
#[allow(deprecated)]
#[inline]
pub fn flush_to_zero() {
    #[cfg(target_arch = "aarch64")]
    unsafe {
        // FPCR.FZ is bit 24.
        let mut fpcr: u64;
        std::arch::asm!("mrs {}, fpcr", out(reg) fpcr, options(nomem, nostack, preserves_flags));
        if fpcr & (1 << 24) == 0 {
            fpcr |= 1 << 24;
            std::arch::asm!("msr fpcr, {}", in(reg) fpcr, options(nomem, nostack, preserves_flags));
        }
    }
    #[cfg(any(target_arch = "x86_64", target_arch = "x86"))]
    unsafe {
        #[cfg(target_arch = "x86")]
        use std::arch::x86::{_mm_getcsr, _mm_setcsr};
        #[cfg(target_arch = "x86_64")]
        use std::arch::x86_64::{_mm_getcsr, _mm_setcsr};
        // FTZ (bit 15) and DAZ (bit 6).
        let csr = _mm_getcsr();
        if csr & 0x8040 != 0x8040 {
            _mm_setcsr(csr | 0x8040);
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn subnormal_results_become_zero() {
        std::thread::spawn(|| {
            super::flush_to_zero();
            let tiny = std::hint::black_box(f32::MIN_POSITIVE);
            let product = std::hint::black_box(tiny * std::hint::black_box(0.5f32));
            assert_eq!(product, 0.0);
        })
        .join()
        .unwrap();
    }
}
