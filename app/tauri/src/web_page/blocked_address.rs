//! Where a web page may never go: this computer. Church Hub's server trusts
//! the pages it serves here, so a site that leads its visitors to it would
//! show Church Hub in Church Hub. The server refuses such an address when it
//! is typed (isOwnHost.ts); this refuses the ones a page goes to itself.

use std::net::IpAddr;
use tauri::Url;
use url::Host;

fn is_here(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(v4) => v4.is_loopback() || v4.octets()[0] == 0,
        IpAddr::V6(v6) => v6.is_loopback() || v6.is_unspecified(),
    }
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
    let is_own = |address: IpAddr| {
        // An IPv4 address may come written as an IPv6 one: [::ffff:192.168.1.20].
        let address = address.to_canonical();
        let mut own = own_hosts.iter().filter_map(|host| host.parse().ok());
        is_here(address) || own.any(|host: IpAddr| host == address)
    };
    match url.host() {
        Some(Host::Ipv4(v4)) => is_own(v4.into()),
        Some(Host::Ipv6(v6)) => is_own(v6.into()),
        Some(Host::Domain(name)) => {
            let name = name.trim_end_matches('.').to_ascii_lowercase();
            name == "localhost" || name.ends_with(".localhost") || own_hosts.contains(&name)
        }
        None => true,
    }
}

/// The same for the browser's own search for an address (windows.rs), in the
/// form of Chromium's --host-resolver-rules: it finds none of these.
#[cfg(any(windows, test))]
pub fn resolver_rules(own_hosts: &[String]) -> String {
    const HERE: [&str; 7] = [
        "localhost",
        "*.localhost",
        "127.*",
        "0.0.0.0",
        "::",
        "::1",
        "::ffff:*",
    ];
    // What would end a rule, or stand for other sites, is no name of a computer.
    let is_name = |host: &&str| {
        !host.is_empty()
            && host
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || ".:-_".contains(c))
    };
    let own = own_hosts.iter().map(String::as_str).filter(is_name);
    HERE.into_iter()
        .chain(own)
        .map(|host| format!("MAP {host} ~NOTFOUND,MAP {host}. ~NOTFOUND"))
        .collect::<Vec<_>>()
        .join(",")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn blocked(url: &str) -> bool {
        is_blocked(
            &url.parse().unwrap(),
            &["192.168.1.20", "fe80::20", "church-pc.local"].map(String::from),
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
            "http://[fe80::20]:3000/",
            "http://Church-PC.local:3000/",
        ] {
            assert!(blocked(url), "{url} is this computer");
        }
    }

    #[test]
    fn the_browser_finds_none_of_this_computer() {
        let own = ["192.168.1.20", "fe80::1", "church-pc.local"].map(String::from);
        let rules = resolver_rules(&own);
        let rules: Vec<_> = rules.split(',').collect();
        for host in ["localhost", "127.*", "::1"]
            .into_iter()
            .chain(own.iter().map(String::as_str))
        {
            assert!(
                rules.contains(&format!("MAP {host} ~NOTFOUND").as_str()),
                "{host} is found"
            );
        }
    }

    #[test]
    fn no_name_writes_a_rule_or_an_argument_of_its_own() {
        let own = ["", "*", "a,EXCLUDE *", "a\" --no-sandbox"].map(String::from);
        assert_eq!(resolver_rules(&own), resolver_rules(&[]));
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
            "http://[::ffff:192.168.1.21]/",
            "https://localhost.example.org/",
            "about:blank",
        ] {
            assert!(!blocked(url), "{url} is a web page");
        }
    }
}
