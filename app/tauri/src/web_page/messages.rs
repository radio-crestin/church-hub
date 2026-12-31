//! What the sidecar and this app tell each other about web pages, as JSON
//! (the server's service/web-pages/shellLink.ts).

use super::section::Section;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Command {
    #[serde(rename_all = "camelCase")]
    Open {
        page: String,
        url: String,
        /// What its picture is sent with.
        token: String,
        /// The projector windows it may lie in, the main screen's first.
        windows: Vec<String>,
        /// The main screen's size, while no projector window is open.
        width: f64,
        height: f64,
        /// This computer's own addresses and names, which it may never go to.
        own_hosts: Vec<String>,
    },
    Close {
        page: String,
    },
    Back {
        page: String,
    },
    Reload {
        page: String,
    },
    Navigate {
        page: String,
        url: String,
    },
    Zoom {
        page: String,
        percent: f64,
    },
    /// The part of it the screens show; none: all of it.
    Section {
        page: String,
        section: Option<Section>,
    },
    Sound {
        page: String,
        on: bool,
    },
    Volume {
        page: String,
        percent: f64,
    },
    Input {
        page: String,
        input: Input,
    },
}

/// One thing a person did on the preview; x and y are parts of the page (0-1).
#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Input {
    Move {
        x: f64,
        y: f64,
    },
    Down {
        x: f64,
        y: f64,
        clicks: u32,
    },
    Up {
        x: f64,
        y: f64,
        clicks: u32,
    },
    Wheel {
        x: f64,
        y: f64,
        dx: f64,
        dy: f64,
    },
    Text {
        text: String,
    },
    Key {
        key: Key,
        shift: bool,
        command: bool,
    },
}

/// The keys that are no text.
#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
pub enum Key {
    Enter,
    Tab,
    Backspace,
    Delete,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    ArrowDown,
    Home,
    End,
    PageUp,
    PageDown,
    SelectAll,
}

/// What a page's web view says went wrong.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Trouble {
    /// Its process ended: there is nothing to show any more.
    Gone,
    /// It was sent somewhere that doesn't load, and stays where it was.
    NotLoaded,
}

/// What changed about a page.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub page: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub can_go_back: Option<bool>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub loaded: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub not_loaded: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub gone: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_the_sidecar_sends() {
        let open = r#"{"type":"open","page":"p","url":"https://a.org/","token":"t","windows":["display-1"],"width":1920,"height":1080,"ownHosts":["10.0.0.2"]}"#;
        assert!(matches!(
            serde_json::from_str(open),
            Ok(Command::Open { own_hosts, .. }) if own_hosts == ["10.0.0.2"]
        ));
        let key = r#"{"type":"input","page":"p","input":{"kind":"key","key":"PageDown","shift":false,"command":false}}"#;
        assert_eq!(
            serde_json::from_str::<Command>(key).unwrap(),
            Command::Input {
                page: "p".into(),
                input: Input::Key {
                    key: Key::PageDown,
                    shift: false,
                    command: false
                }
            }
        );
    }

    #[test]
    fn says_only_what_changed() {
        let report = Report {
            page: "p".into(),
            can_go_back: Some(true),
            ..Report::default()
        };
        assert_eq!(
            serde_json::to_string(&report).unwrap(),
            r#"{"page":"p","canGoBack":true}"#
        );
    }
}
