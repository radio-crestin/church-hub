//! Where a web page may never go: this computer. Church Hub's server trusts
//! the pages it serves here, so a site that leads its visitors to it would
//! show Church Hub in Church Hub. The server refuses such an address when it
//! is typed (isOwnHost.ts); this refuses the ones a page goes to itself, by
//! how they are written. Where a name leads is the proxy's to check
//! (page_proxy.rs).

use std::net::{IpAddr, Ipv6Addr};
use tauri::Url;
use url::Host;

pub fn is_here(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(v4) => v4.is_loopback() || v4.octets()[0] == 0,
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6 == Ipv6Addr::UNSPECIFIED
                || v6.to_ipv4_mapped().is_some_and(|v4| is_here(v4.into()))
        }
    }
}

fn is_own(address: IpAddr, own_hosts: &[String]) -> bool {
    is_here(address)
        || own_hosts
            .iter()
            .filter_map(|host| host.parse::<IpAddr>().ok())
            // ::ffff:192.168.1.20 is 192.168.1.20.
            .any(|host| host.to_canonical() == address.to_canonical())
}

/// Whether a web page may not go to `url`. `own_hosts`: this computer's
/// addresses on its networks, and its names there.
pub fn is_blocked(url: &Url, own_hosts: &[String]) -> bool {
    match url.scheme() {
        "http" | "https" => {}
        // What pages make themselves, with their own rights.
        "about" | "blob" | "data" => return false,
        _ => return true,
    }
    match url.host() {
        Some(Host::Ipv4(v4)) => is_own(v4.into(), own_hosts),
        Some(Host::Ipv6(v6)) => is_own(v6.into(), own_hosts),
        Some(Host::Domain(name)) => {
            let name = name.trim_end_matches('.').to_ascii_lowercase();
            name == "localhost" || name.ends_with(".localhost") || own_hosts.contains(&name)
        }
        None => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn blocked(url: &str) -> bool {
        is_blocked(
            &url.parse().unwrap(),
            &["192.168.1.20".into(), "church-pc.local".into()],
        )
    }

    #[test]
    fn this_computer_is_blocked_however_it_is_written() {
        for url in [
            "http://localhost:3000/",
            "http://LOCALHOST./",
            "http://app.localhost/",
            "http://127.0.0.1:3000/",
            "http://127.1/",
            "http://2130706433/",
            "http://0.0.0.0:3000/",
            "http://[::1]:3000/",
            "http://[::ffff:127.0.0.1]/",
            "http://[::]/",
            "http://192.168.1.20:3000/",
            "http://[::ffff:192.168.1.20]:3000/",
            "http://Church-PC.local:3000/",
        ] {
            assert!(blocked(url), "{url} is this computer");
        }
    }

    #[test]
    fn files_and_other_programs_are_blocked() {
        for url in ["file:///etc/passwd", "tauri://localhost/", "mailto:a@b.org"] {
            assert!(blocked(url), "{url} is no web page");
        }
    }

    #[test]
    fn the_web_is_open() {
        for url in [
            "https://example.org/",
            "http://192.168.1.21/",
            "https://localhost.example.org/",
            "about:blank",
        ] {
            assert!(!blocked(url), "{url} is a web page");
        }
    }
}
