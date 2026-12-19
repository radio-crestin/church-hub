//! The arguments of a feed's ffmpeg: f32 stereo PCM on stdin, AAC in MPEG-TS out to an SRT listener on this
//! computer only, which OBS (or Church Hub's relay) calls. Wall-clock timestamps and `aresample=async` keep the
//! stream on the PC's clock that OBS plays on, so the card's clock drift is absorbed.

pub fn ffmpeg_args(rate: u32, bitrate_kbps: u32, port: u16) -> Vec<String> {
    let rate = rate.to_string();
    let bitrate = format!("{bitrate_kbps}k");
    let url = format!("srt://127.0.0.1:{port}?mode=listener&latency=120000&pkt_size=1316");
    [
        "-hide_banner",
        "-loglevel",
        "warning",
        "-f",
        "f32le",
        "-ar",
        &rate,
        "-ac",
        "2",
        "-use_wallclock_as_timestamps",
        "1",
        "-i",
        "pipe:0",
        "-af",
        "aresample=async=1000",
        "-ar",
        "48000",
        "-c:a",
        "aac",
        "-b:a",
        &bitrate,
        "-f",
        "mpegts",
        &url,
    ]
    .iter()
    .map(|s| s.to_string())
    .collect()
}
