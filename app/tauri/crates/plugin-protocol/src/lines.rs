//! Reading the control protocol's lines with a bound: neither side ever holds more than `MAX_LINE` of one line,
//! whatever the other writes. A line too long or not UTF-8 is reported and skipped; only the end of the input
//! (or a read error) ends the reading.

use std::io::BufRead;

/// The longest line read: a plug-in's state travels base64 in one line (`GetState`, `SetState`, the `State`
/// event), and big ones (sampled instruments, convolution) reach megabytes.
pub const MAX_LINE: usize = 16 << 20;

#[derive(Debug, PartialEq)]
pub enum Line {
    Text(String),
    /// A line longer than the bound, skipped.
    TooLong,
    NotUtf8,
}

/// Calls `each` with every line of `input` (without its newline) until it returns false or the input ends.
pub fn read_lines(mut input: impl BufRead, max: usize, mut each: impl FnMut(Line) -> bool) {
    let mut line = Vec::new();
    let mut too_long = false;
    loop {
        let (consumed, ended) = match input.fill_buf() {
            Ok([]) => return,
            Ok(buf) => {
                let end = buf.iter().position(|b| *b == b'\n');
                let chunk = &buf[..end.unwrap_or(buf.len())];
                if !too_long && line.len() + chunk.len() <= max {
                    line.extend_from_slice(chunk);
                } else {
                    too_long = true;
                    line = Vec::new();
                }
                (end.map_or(buf.len(), |i| i + 1), end.is_some())
            }
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(_) => return,
        };
        input.consume(consumed);
        if !ended {
            continue;
        }
        let read = match (too_long, String::from_utf8(std::mem::take(&mut line))) {
            (true, _) => Line::TooLong,
            (false, Ok(text)) => Line::Text(text.trim_end_matches('\r').to_owned()),
            (false, Err(_)) => Line::NotUtf8,
        };
        too_long = false;
        if !each(read) {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_too_long_or_not_utf8_is_skipped_and_reading_goes_on() {
        let mut input = b"first\r\n".to_vec();
        input.extend(std::iter::repeat_n(b'x', 100));
        input.extend_from_slice(b"\n\xff\xfe\nlast\nunfinished");
        let mut read = Vec::new();
        read_lines(std::io::BufReader::with_capacity(16, input.as_slice()), 64, |line| {
            read.push(line);
            true
        });
        assert_eq!(read, vec![Line::Text("first".into()), Line::TooLong, Line::NotUtf8, Line::Text("last".into())]);
    }

    #[test]
    fn the_reader_stops_when_asked() {
        let mut count = 0;
        read_lines(b"a\nb\nc\n".as_slice(), 8, |_| {
            count += 1;
            count < 2
        });
        assert_eq!(count, 2);
    }
}
