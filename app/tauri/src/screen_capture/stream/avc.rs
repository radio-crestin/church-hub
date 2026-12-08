//! H.264 bitstream plumbing: the decoder configuration record (avcC) the
//! browser's VideoDecoder takes as `description`, and Annex B (start codes,
//! what Media Foundation writes) to AVCC (length prefixes, what avcC promises).

// Annex B is what Media Foundation (Windows) writes; VideoToolbox writes AVCC.
#[cfg(any(windows, test))]
pub use annexb::annexb_to_avcc;

/// The avcC record for one SPS and one PPS (4-byte NAL lengths).
pub fn avcc_config(sps: &[u8], pps: &[u8]) -> Vec<u8> {
    let mut record = vec![1, sps[1], sps[2], sps[3], 0xFF, 0xE1];
    record.extend_from_slice(&(sps.len() as u16).to_be_bytes());
    record.extend_from_slice(sps);
    record.push(1);
    record.extend_from_slice(&(pps.len() as u16).to_be_bytes());
    record.extend_from_slice(pps);
    // High profiles carry the chroma format and bit depths: 4:2:0, 8 bits.
    if matches!(sps[1], 100 | 110 | 122 | 144) {
        record.extend_from_slice(&[0xFC | 1, 0xF8, 0xF8, 0]);
    }
    record
}

#[cfg(any(windows, test))]
mod annexb {
    const NAL_IDR: u8 = 5;
    const NAL_SPS: u8 = 7;
    const NAL_PPS: u8 = 8;
    const NAL_AUD: u8 = 9;

    /// The NAL units of an Annex B stream, without their start codes.
    pub fn annexb_units(stream: &[u8]) -> Vec<&[u8]> {
        let mut starts = Vec::new();
        let mut i = 0;
        while i + 3 <= stream.len() {
            if stream[i] == 0 && stream[i + 1] == 0 && stream[i + 2] == 1 {
                starts.push(i + 3);
                i += 3;
            } else {
                i += 1;
            }
        }
        starts
            .iter()
            .enumerate()
            .map(|(n, &start)| {
                let mut end = starts.get(n + 1).map_or(stream.len(), |next| next - 3);
                // A 4-byte start code's leading zero belongs to no unit.
                while end > start && stream[end - 1] == 0 && n + 1 < starts.len() {
                    end -= 1;
                }
                &stream[start..end]
            })
            .filter(|unit| !unit.is_empty())
            .collect()
    }

    pub struct AvccAccessUnit {
        pub data: Vec<u8>,
        pub sps: Option<Vec<u8>>,
        pub pps: Option<Vec<u8>>,
        /// It holds an IDR slice: a keyframe.
        pub idr: bool,
    }

    /// One Annex B access unit as AVCC, its parameter sets taken out (they go
    /// in the avcC record instead).
    pub fn annexb_to_avcc(stream: &[u8]) -> AvccAccessUnit {
        let mut unit = AvccAccessUnit {
            data: Vec::with_capacity(stream.len()),
            sps: None,
            pps: None,
            idr: false,
        };
        for nal in annexb_units(stream) {
            match nal[0] & 0x1F {
                NAL_SPS => unit.sps = Some(nal.to_vec()),
                NAL_PPS => unit.pps = Some(nal.to_vec()),
                NAL_AUD => {}
                kind => {
                    unit.idr |= kind == NAL_IDR;
                    unit.data
                        .extend_from_slice(&(nal.len() as u32).to_be_bytes());
                    unit.data.extend_from_slice(nal);
                }
            }
        }
        unit
    }
}

#[cfg(test)]
mod tests {
    use super::annexb::annexb_units;
    use super::*;

    const SPS: [u8; 4] = [0x67, 0x64, 0x00, 0x28];
    const PPS: [u8; 2] = [0x68, 0xEE];

    #[test]
    fn builds_the_avcc_record() {
        let record = avcc_config(&SPS, &PPS);
        assert_eq!(&record[..6], &[1, 0x64, 0x00, 0x28, 0xFF, 0xE1]);
        assert_eq!(&record[6..8], &[0, 4]);
        assert_eq!(&record[8..12], &SPS);
        assert_eq!(&record[12..15], &[1, 0, 2]);
        assert_eq!(&record[15..17], &PPS);
        // High profile (0x64): chroma format and bit depths follow.
        assert_eq!(&record[17..], &[0xFD, 0xF8, 0xF8, 0]);
        let baseline = avcc_config(&[0x67, 0x42, 0xC0, 0x1F], &PPS);
        assert_eq!(baseline.len(), 17);
    }

    #[test]
    fn converts_annexb_to_avcc_and_takes_out_parameter_sets() {
        let mut stream = vec![0, 0, 0, 1];
        stream.extend_from_slice(&SPS);
        stream.extend_from_slice(&[0, 0, 1]);
        stream.extend_from_slice(&PPS);
        stream.extend_from_slice(&[0, 0, 0, 1, 0x65, 1, 2, 3]);
        let unit = annexb_to_avcc(&stream);
        assert_eq!(unit.sps.as_deref(), Some(&SPS[..]));
        assert_eq!(unit.pps.as_deref(), Some(&PPS[..]));
        assert_eq!(unit.data, vec![0, 0, 0, 4, 0x65, 1, 2, 3]);
        assert!(unit.idr);
        assert!(!annexb_to_avcc(&[0, 0, 1, 0x41, 7]).idr);
    }

    #[test]
    fn keeps_trailing_zeros_of_the_last_unit() {
        let units = annexb_units(&[0, 0, 1, 0x41, 7, 0, 0, 0, 1, 0x41, 9, 0]);
        assert_eq!(units, vec![&[0x41, 7][..], &[0x41, 9, 0][..]]);
    }
}
