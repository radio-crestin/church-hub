//! What the web pages reach the network through: a SOCKS5 proxy on this
//! computer that refuses this computer itself. A name says nothing of where it
//! leads (127.0.0.1.nip.io), and may lead elsewhere the next time it is asked:
//! so it is looked up here, and the address checked is the one connected to.
//! It sees every request of a page: links, redirects, frames, pictures, calls.

use super::blocked_address::is_here;
use std::io::{Error, ErrorKind, Result};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{copy_bidirectional, AsyncReadExt, AsyncWriteExt};
use tokio::net::{lookup_host, TcpListener, TcpStream};
use tokio::task::JoinSet;
use tokio::time::{sleep, timeout};

/// How long an address has to answer before the next one is tried beside it.
const HEAD_START: Duration = Duration::from_millis(250);

const VERSION: u8 = 5;
const NO_SIGN_IN: u8 = 0;
const CONNECT: u8 = 1;
const IPV4: u8 = 1;
const NAME: u8 = 3;
const IPV6: u8 = 4;
const DONE: u8 = 0;
const NOT_ALLOWED: u8 = 2;
const NOT_REACHED: u8 = 4;

/// Where a page asks to go, as it wrote it.
enum Asked {
    Address(SocketAddr),
    Name(String, u16),
}

/// The proxy, once started.
#[derive(Clone)]
pub struct PageProxy {
    pub port: u16,
    /// Addresses of this computer a page may reach after all, asked for as they
    /// are, never by a name: web-page-check's own site. The app has none.
    pub except: Vec<SocketAddr>,
}

impl PageProxy {
    /// As browsers take it.
    pub fn address(&self) -> String {
        format!("socks5://127.0.0.1:{}", self.port)
    }
}

/// Starts the proxy, for as long as the app runs.
pub fn start(except: Vec<SocketAddr>) -> Result<PageProxy> {
    let listener = std::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
    listener.set_nonblocking(true)?;
    let port = listener.local_addr()?.port();
    let allowed = except.clone().into();
    tauri::async_runtime::spawn(async move {
        match TcpListener::from_std(listener) {
            Ok(listener) => serve(listener, allowed).await,
            Err(e) => println!("[web-page] no proxy: {e}"),
        }
    });
    Ok(PageProxy { port, except })
}

async fn serve(listener: TcpListener, except: Arc<[SocketAddr]>) {
    loop {
        match listener.accept().await {
            Ok((page, _)) => {
                // It ends when either side does: nothing to tell of.
                let except = except.clone();
                tokio::spawn(async move { carry(page, &except).await });
            }
            Err(e) => {
                println!("[web-page] the proxy took no request: {e}");
                sleep(Duration::from_millis(100)).await;
            }
        }
    }
}

/// One connection of a page, from what it asks for to its end.
async fn carry(mut page: TcpStream, except: &[SocketAddr]) -> Result<()> {
    page.set_nodelay(true)?;
    let asked = read_request(&mut page).await?;
    match reach(asked, except).await {
        Ok(mut site) => {
            answer(&mut page, DONE).await?;
            site.set_nodelay(true)?;
            copy_bidirectional(&mut page, &mut site).await?;
            Ok(())
        }
        Err(e) if e.kind() == ErrorKind::PermissionDenied => {
            println!("[web-page] {e}");
            answer(&mut page, NOT_ALLOWED).await
        }
        Err(_) => answer(&mut page, NOT_REACHED).await,
    }
}

async fn read_request(page: &mut TcpStream) -> Result<Asked> {
    if page.read_u8().await? != VERSION {
        return Err(ErrorKind::InvalidData.into());
    }
    let mut ways = vec![0; page.read_u8().await?.into()];
    page.read_exact(&mut ways).await?;
    page.write_all(&[VERSION, NO_SIGN_IN]).await?;

    let [version, command, _, kind] = read_bytes(page).await?;
    if (version, command) != (VERSION, CONNECT) {
        return Err(ErrorKind::InvalidData.into());
    }
    Ok(match kind {
        IPV4 => {
            let address = Ipv4Addr::from(read_bytes::<4>(page).await?);
            Asked::Address((address, page.read_u16().await?).into())
        }
        IPV6 => {
            let address = Ipv6Addr::from(read_bytes::<16>(page).await?);
            Asked::Address((address, page.read_u16().await?).into())
        }
        NAME => {
            let mut name = vec![0; page.read_u8().await?.into()];
            page.read_exact(&mut name).await?;
            let name = String::from_utf8(name).map_err(|_| ErrorKind::InvalidData)?;
            let port = page.read_u16().await?;
            // Chromium writes an address where a name goes.
            match name.parse() {
                Ok(address) => Asked::Address(SocketAddr::new(address, port)),
                Err(_) => Asked::Name(name, port),
            }
        }
        _ => return Err(ErrorKind::InvalidData.into()),
    })
}

async fn read_bytes<const N: usize>(page: &mut TcpStream) -> Result<[u8; N]> {
    let mut bytes = [0; N];
    page.read_exact(&mut bytes).await?;
    Ok(bytes)
}

async fn answer(page: &mut TcpStream, what: u8) -> Result<()> {
    // The address it speaks from is nobody's business: zeros.
    page.write_all(&[VERSION, what, 0, IPV4, 0, 0, 0, 0, 0, 0])
        .await
}

/// A connection to what was asked for, unless that is this computer.
async fn reach(asked: Asked, except: &[SocketAddr]) -> Result<TcpStream> {
    let (name, addresses) = match asked {
        Asked::Address(address) if except.contains(&address) => {
            return TcpStream::connect(address).await;
        }
        Asked::Address(address) => (address.ip().to_string(), vec![address]),
        Asked::Name(name, port) => {
            let found = lookup_host((name.as_str(), port)).await?.collect();
            (name, found)
        }
    };
    let kept_from = || {
        let why = format!("kept from {name}, which is this computer");
        Error::new(ErrorKind::PermissionDenied, why)
    };
    if addresses.iter().any(|address| is_here(plain(address.ip()))) {
        return Err(kept_from());
    }
    let site = connect_first(in_turns(addresses)).await?;
    // Only this computer's own address, on any of its networks, is at both ends.
    if plain(site.peer_addr()?.ip()) == plain(site.local_addr()?.ip()) {
        return Err(kept_from());
    }
    Ok(site)
}

/// ::ffff:192.168.1.20 is 192.168.1.20.
fn plain(address: IpAddr) -> IpAddr {
    address.to_canonical()
}

/// IPv6 and IPv4 by turns, the system's first choice first: a network where one
/// of them leads nowhere costs a moment, not a page.
fn in_turns(addresses: Vec<SocketAddr>) -> Vec<SocketAddr> {
    let first_is_v6 = addresses.first().is_some_and(SocketAddr::is_ipv6);
    let (first, second): (Vec<_>, Vec<_>) = addresses
        .into_iter()
        .partition(|address| address.is_ipv6() == first_is_v6);
    let mut turns: Vec<_> = first.into_iter().enumerate().collect();
    turns.extend(second.into_iter().enumerate());
    turns.sort_by_key(|(turn, _)| *turn);
    turns.into_iter().map(|(_, address)| address).collect()
}

/// The first of `addresses` that answers.
async fn connect_first(addresses: Vec<SocketAddr>) -> Result<TcpStream> {
    let mut waiting = addresses.into_iter();
    let mut tries = JoinSet::new();
    let mut why = Error::from(ErrorKind::NotFound);
    loop {
        if let Some(address) = waiting.next() {
            tries.spawn(TcpStream::connect(address));
        }
        let tried = if waiting.len() == 0 {
            tries.join_next().await
        } else {
            match timeout(HEAD_START, tries.join_next()).await {
                Ok(tried) => tried,
                Err(_) => continue,
            }
        };
        match tried {
            Some(Ok(Ok(site))) => return Ok(site),
            Some(Ok(Err(e))) => why = e,
            Some(Err(e)) => why = e.into(),
            None => return Err(why),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A server on every address of this computer: a page that gets through to
    /// it reads "in".
    fn service() -> u16 {
        let listener = std::net::TcpListener::bind("0.0.0.0:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for mut stream in listener.incoming().flatten() {
                let _ = std::io::Write::write_all(&mut stream, b"in");
            }
        });
        port
    }

    /// What a page is told when it asks the proxy for `kind` and `place`, and
    /// what it can read then.
    async fn ask(except: &[SocketAddr], kind: u8, place: &[u8], port: u16) -> (u8, String) {
        let proxy = start(except.to_vec()).unwrap().port;
        let mut page = TcpStream::connect((Ipv4Addr::LOCALHOST, proxy))
            .await
            .unwrap();
        page.write_all(&[VERSION, 1, NO_SIGN_IN]).await.unwrap();
        assert_eq!(
            read_bytes::<2>(&mut page).await.unwrap(),
            [VERSION, NO_SIGN_IN]
        );
        let mut request = vec![VERSION, CONNECT, 0, kind];
        request.extend(place);
        request.extend(port.to_be_bytes());
        page.write_all(&request).await.unwrap();
        let answer = read_bytes::<10>(&mut page).await.unwrap()[1];
        let mut got = String::new();
        let _ = page.read_to_string(&mut got).await;
        (answer, got)
    }

    async fn ask_name(name: &str, port: u16) -> (u8, String) {
        let mut place = vec![name.len() as u8];
        place.extend(name.as_bytes());
        ask(&[], NAME, &place, port).await
    }

    /// This computer's address on its network, if it is on one.
    fn own_address() -> Option<Ipv4Addr> {
        let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
        // Nothing is sent: the system only chooses the address it would use.
        socket.connect("192.0.2.1:9").ok()?;
        match socket.local_addr().ok()?.ip() {
            IpAddr::V4(address) => Some(address),
            IpAddr::V6(_) => None,
        }
    }

    #[tokio::test]
    async fn no_name_leads_to_this_computer() {
        let port = service();
        for name in ["localhost", "127.0.0.1", "0.0.0.0", "::1"] {
            let told = ask_name(name, port).await;
            assert_eq!(told, (NOT_ALLOWED, String::new()), "{name}");
        }
    }

    #[tokio::test]
    async fn no_address_of_this_computer_is_reached() {
        let port = service();
        let mapped = Ipv4Addr::LOCALHOST.to_ipv6_mapped().octets();
        let refused = (NOT_ALLOWED, String::new());
        assert_eq!(ask(&[], IPV4, &[127, 0, 0, 1], port).await, refused);
        assert_eq!(ask(&[], IPV4, &[127, 8, 8, 8], port).await, refused);
        assert_eq!(ask(&[], IPV4, &[0; 4], port).await, refused);
        assert_eq!(ask(&[], IPV6, &[0; 16], port).await, refused);
        assert_eq!(ask(&[], IPV6, &mapped, port).await, refused);
        // On its network it is known only by the connection it makes.
        if let Some(address) = own_address() {
            let told = ask(&[], IPV4, &address.octets(), port).await;
            assert_eq!(told, refused, "{address}");
            let told = ask_name(&address.to_string(), port).await;
            assert_eq!(told, refused, "{address}, looked up");
        }
    }

    #[tokio::test]
    async fn what_is_let_through_is_carried_whole_and_only_as_itself() {
        let port = service();
        let except = &[(Ipv4Addr::LOCALHOST, port).into()];
        let told = ask(except, IPV4, &[127, 0, 0, 1], port).await;
        assert_eq!(told, (DONE, "in".into()));
        let told = ask(except, NAME, b"\x09127.0.0.1", port).await;
        assert_eq!(told, (DONE, "in".into()), "as Chromium writes it");
        let mut place = vec![9];
        place.extend(b"localhost");
        let told = ask(except, NAME, &place, port).await;
        assert_eq!(told, (NOT_ALLOWED, String::new()));
    }

    #[tokio::test]
    async fn a_name_without_an_address_is_not_reached() {
        let (told, _) = ask_name("nowhere.invalid", 80).await;
        assert_eq!(told, NOT_REACHED);
    }

    #[tokio::test]
    async fn an_address_that_does_not_answer_gives_way_to_the_next() {
        let port = service();
        // TEST-NET-1 (RFC 5737): no computer has it.
        let nobody = SocketAddr::from(([192, 0, 2, 1], port));
        let here = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
        let site = connect_first(vec![nobody, nobody, here]).await.unwrap();
        assert_eq!(site.peer_addr().unwrap(), here);
    }

    #[test]
    fn both_kinds_of_address_get_their_turn() {
        let of = |text: &str| text.parse::<SocketAddr>().unwrap();
        let [a, b, c] = ["[2001:db8::1]:80", "[2001:db8::2]:80", "192.0.2.1:80"].map(of);
        assert_eq!(in_turns(vec![a, b, c]), [a, c, b]);
        assert_eq!(in_turns(vec![c, a, b]), [c, a, b]);
    }
}
