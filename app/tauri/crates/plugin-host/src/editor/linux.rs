//! The editor window on Linux: a plain X11 window (XWayland too) on a connection of its own, which
//! the plugin embeds its editor in by the window's id. The window manager's close button only hides
//! it, so the plugin's view is removed (`Host::tick`) before the window goes.

use super::ParentWindow;
use std::cell::Cell;
use x11rb::connection::Connection;
use x11rb::properties::{WmSizeHints, WmSizeHintsSpecification};
use x11rb::protocol::xproto::*;
use x11rb::protocol::Event;
use x11rb::rust_connection::RustConnection;
use x11rb::wrapper::ConnectionExt as _;

pub struct EditorWindow {
    conn: RustConnection,
    window: Window,
    screen: Screen,
    atoms: Atoms,
    size: Cell<(u32, u32)>,
    /// False once the user closed it (or the X server went away).
    open: Cell<bool>,
}

struct Atoms {
    protocols: Atom,
    delete_window: Atom,
    active_window: Atom,
    wm_name: Atom,
    utf8: Atom,
}

impl Atoms {
    fn intern(conn: &RustConnection) -> Result<Self, String> {
        let atom = |name: &str| -> Result<Atom, String> { Ok(conn.intern_atom(false, name.as_bytes()).map_err(x_error)?.reply().map_err(x_error)?.atom) };
        Ok(Self {
            protocols: atom("WM_PROTOCOLS")?,
            delete_window: atom("WM_DELETE_WINDOW")?,
            active_window: atom("_NET_ACTIVE_WINDOW")?,
            wm_name: atom("_NET_WM_NAME")?,
            utf8: atom("UTF8_STRING")?,
        })
    }
}

fn x_error(e: impl std::fmt::Display) -> String {
    format!("The X display didn't answer: {e}")
}

impl EditorWindow {
    /// A window of the editor's size, hidden until `show`; returns it and where to embed the editor.
    pub fn open(title: &str, width: u32, height: u32) -> Result<(Self, ParentWindow), String> {
        if std::env::var_os("DISPLAY").is_none_or(|d| d.is_empty()) {
            return Err("Plug-in windows need an X11 display (or XWayland), and DISPLAY isn't set".into());
        }
        let (conn, screen_num) = RustConnection::connect(None).map_err(|e| format!("The X display couldn't be reached: {e}"))?;
        let screen = conn.setup().roots[screen_num].clone();
        let atoms = Atoms::intern(&conn)?;
        let window = conn.generate_id().map_err(x_error)?;
        let (width, height) = (width.max(100), height.max(60));
        let aux = CreateWindowAux::new().background_pixel(screen.black_pixel).event_mask(EventMask::STRUCTURE_NOTIFY);
        conn.create_window(x11rb::COPY_DEPTH_FROM_PARENT, window, screen.root, 0, 0, width as u16, height as u16, 0, WindowClass::INPUT_OUTPUT, x11rb::COPY_FROM_PARENT, &aux).map_err(x_error)?;
        conn.change_property8(PropMode::REPLACE, window, AtomEnum::WM_NAME, AtomEnum::STRING, title.as_bytes()).map_err(x_error)?;
        conn.change_property8(PropMode::REPLACE, window, atoms.wm_name, atoms.utf8, title.as_bytes()).map_err(x_error)?;
        conn.change_property8(PropMode::REPLACE, window, AtomEnum::WM_CLASS, AtomEnum::STRING, b"church-hub-plugin-host\0Church Hub\0").map_err(x_error)?;
        conn.change_property32(PropMode::REPLACE, window, atoms.protocols, AtomEnum::ATOM, &[atoms.delete_window]).map_err(x_error)?;
        let editor = Self { conn, window, screen, atoms, size: Cell::new((width, height)), open: Cell::new(true) };
        editor.set_hints(None)?;
        // The plugin draws on a connection of its own: the window must exist on the server first.
        editor.conn.get_input_focus().map_err(x_error)?.reply().map_err(x_error)?;
        Ok((editor, ParentWindow::X11(window as u64)))
    }

    /// Fixed size (the user can't resize it, as on macOS and Windows) and, once placed, its position.
    fn set_hints(&self, position: Option<(i32, i32)>) -> Result<(), String> {
        let (width, height) = self.size.get();
        let size = (width as i32, height as i32);
        let hints = WmSizeHints {
            position: position.map(|(x, y)| (WmSizeHintsSpecification::ProgramSpecified, x, y)),
            size: Some((WmSizeHintsSpecification::ProgramSpecified, size.0, size.1)),
            min_size: Some(size),
            max_size: Some(size),
            ..WmSizeHints::new()
        };
        hints.set_normal_hints(&self.conn, self.window).map_err(x_error)?;
        Ok(())
    }

    /// Shows it centred, in front of other apps' windows.
    pub fn show(&self) {
        let (width, height) = self.size.get();
        let x = (self.screen.width_in_pixels as i32 - width as i32).max(0) / 2;
        let y = (self.screen.height_in_pixels as i32 - height as i32).max(0) / 2;
        let placed = self.set_hints(Some((x, y))).is_ok() && self.conn.configure_window(self.window, &ConfigureWindowAux::new().x(x).y(y)).is_ok();
        if !placed {
            eprintln!("plugin host: the editor window couldn't be placed");
        }
        self.front();
    }

    pub fn front(&self) {
        let activate = ClientMessageEvent::new(32, self.window, self.atoms.active_window, [2, x11rb::CURRENT_TIME, 0, 0, 0]);
        let shown = self.conn.map_window(self.window).is_ok()
            && self.conn.configure_window(self.window, &ConfigureWindowAux::new().stack_mode(StackMode::ABOVE)).is_ok()
            && self.conn.send_event(false, self.screen.root, EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY, activate).is_ok()
            && self.conn.flush().is_ok();
        if !shown {
            eprintln!("plugin host: the editor window couldn't be shown");
        }
    }

    pub fn resize(&self, width: u32, height: u32) {
        self.size.set((width.max(1), height.max(1)));
        let resized = self.set_hints(None).is_ok() && self.conn.configure_window(self.window, &ConfigureWindowAux::new().width(width.max(1)).height(height.max(1))).is_ok() && self.conn.flush().is_ok();
        if !resized {
            eprintln!("plugin host: the editor window couldn't be resized");
        }
    }

    /// False once the user closed it. Handles the window's X events (called every few ms).
    pub fn is_open(&self) -> bool {
        loop {
            match self.conn.poll_for_event() {
                Ok(Some(Event::ClientMessage(message))) if message.type_ == self.atoms.protocols && message.data.as_data32()[0] == self.atoms.delete_window => {
                    let _ = self.conn.unmap_window(self.window).and_then(|_| self.conn.flush());
                    self.open.set(false);
                }
                Ok(Some(Event::DestroyNotify(_))) => self.open.set(false),
                Ok(Some(_)) => {}
                Ok(None) => break,
                Err(e) => {
                    eprintln!("plugin host: the X display went away: {e}");
                    self.open.set(false);
                    break;
                }
            }
        }
        self.open.get()
    }

    pub fn close(&self) {
        let _ = self.conn.destroy_window(self.window).and_then(|_| self.conn.flush());
    }
}
