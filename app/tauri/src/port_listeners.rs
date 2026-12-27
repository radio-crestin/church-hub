//! Linux: which processes listen on a port, read from /proc, as `lsof` isn't
//! on every Linux computer. Only the listeners: a browser with the app's page
//! open is connected to the same port, and must not be closed with them.

use std::collections::HashSet;
use std::fs;

/// The state column of /proc/net/tcp of a socket that listens (TCP_LISTEN).
const LISTENING: &str = "0A";

/// The processes that listen on `port`, as far as this user may see them.
pub fn port_listeners(port: u16) -> Vec<u32> {
    let sockets: HashSet<String> = ["/proc/net/tcp", "/proc/net/tcp6"]
        .iter()
        .filter_map(|table| fs::read_to_string(table).ok())
        .flat_map(|table| listening_sockets(&table, port))
        .map(|inode| format!("socket:[{inode}]"))
        .collect();
    if sockets.is_empty() {
        return Vec::new();
    }
    let processes = fs::read_dir("/proc").into_iter().flatten().flatten();
    processes
        .filter_map(|process| process.file_name().to_str()?.parse().ok())
        .filter(|pid| holds_one_of(*pid, &sockets))
        .collect()
}

/// The inodes of the sockets of a /proc/net/tcp table that listen on `port`.
/// Its columns: sl, local address:port (hex), remote, state, …, inode (10th).
fn listening_sockets(table: &str, port: u16) -> Vec<String> {
    let local_port = format!(":{port:04X}");
    table
        .lines()
        .map(|line| line.split_whitespace().collect::<Vec<_>>())
        .filter(|row| row.len() > 9 && row[1].ends_with(&local_port) && row[3] == LISTENING)
        .map(|row| row[9].to_string())
        .collect()
}

fn holds_one_of(pid: u32, sockets: &HashSet<String>) -> bool {
    let open_files = fs::read_dir(format!("/proc/{pid}/fd"))
        .into_iter()
        .flatten();
    open_files
        .flatten()
        .filter_map(|file| fs::read_link(file.path()).ok())
        .any(|target| target.to_str().is_some_and(|t| sockets.contains(t)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_listener_and_not_its_clients() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        assert_eq!(port_listeners(port), vec![std::process::id()]);

        let client = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
        let client_port = client.local_addr().unwrap().port();
        assert_eq!(port_listeners(client_port), Vec::<u32>::new());

        drop(listener);
        assert_eq!(port_listeners(port), Vec::<u32>::new());
    }
}
