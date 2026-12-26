//! iOS hands the link over as it connects the app's scene: it is read there,
//! before tao's own scene delegate.

use std::sync::OnceLock;

use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{msg_send, sel};
use objc2_foundation::{NSSet, NSString, NSUserActivity, NSUserActivityTypeBrowsingWeb, NSURL};

use super::LAUNCH_LINK;

/// `- (void)scene:willConnectToSession:options:`
type ConnectScene = unsafe extern "C-unwind" fn(
    *mut AnyObject,
    Sel,
    *mut AnyObject,
    *mut AnyObject,
    *mut AnyObject,
);

static TAO_CONNECT_SCENE: OnceLock<ConnectScene> = OnceLock::new();

/// Reads the link before tao connects the scene. Called once the event loop
/// is built (tao's scene delegate class exists from then on) and before it
/// runs (iOS connects the scene only then).
pub fn keep_launch_link() {
    let method = AnyClass::get(c"TaoSceneDelegate")
        .and_then(|class| class.instance_method(sel!(scene:willConnectToSession:options:)));
    let Some(method) = method else {
        eprintln!("[launch-link] No scene delegate: a link that starts the app is lost");
        return;
    };
    // Safety: both functions have the method's own signature.
    unsafe {
        TAO_CONNECT_SCENE
            .set(std::mem::transmute::<Imp, ConnectScene>(
                method.implementation(),
            ))
            .ok();
        method.set_implementation(std::mem::transmute::<ConnectScene, Imp>(connect_scene));
    }
}

unsafe extern "C-unwind" fn connect_scene(
    this: *mut AnyObject,
    selector: Sel,
    scene: *mut AnyObject,
    session: *mut AnyObject,
    options: *mut AnyObject,
) {
    let link = unsafe { options.as_ref().and_then(|options| link_in(options)) };
    if let (Some(link), Ok(mut kept)) = (link, LAUNCH_LINK.lock()) {
        *kept = Some(link);
    }
    if let Some(tao) = TAO_CONNECT_SCENE.get() {
        unsafe { tao(this, selector, scene, session, options) };
    }
}

/// The app's own link (`churchhub://`), or the hub's page (a universal link).
/// Both sets are nil when the app is started without one.
unsafe fn link_in(options: &AnyObject) -> Option<String> {
    let contexts: Option<Retained<NSSet>> = unsafe { msg_send![options, URLContexts] };
    let url: Option<Retained<NSURL>> = match contexts.and_then(|all| all.anyObject()) {
        Some(context) => unsafe { msg_send![&*context, URL] },
        None => {
            let activities: Option<Retained<NSSet<NSUserActivity>>> =
                unsafe { msg_send![options, userActivities] };
            let activity = activities?.anyObject()?;
            let page: &NSString = unsafe { NSUserActivityTypeBrowsingWeb };
            if !activity.activityType().isEqualToString(page) {
                return None;
            }
            activity.webpageURL()
        }
    };
    Some(url?.absoluteString()?.to_string())
}
