# Trying the app on Linux: a private desk

An agent builds, opens and tries the whole desktop app on a Linux computer without a Mac, a Windows computer or a monitor: in a *desk*, a private desktop with two pretend screens, a pretend sound card and microphone, and its own home folder and keyring. Nothing of it shows or sounds on the computer, and each checkout has its own, so several agents work side by side.

```sh
desk=app/scripts/linux/desk.sh
$desk start                      # or: $desk start gnome   (Wayland, GNOME's own shell and portals)
$desk run <command…>             # anything, inside it
$desk shot both-screens.png      # a picture of both screens, side by side
$desk click 640 360              # one click there; also: $desk key ctrl+shift+n, $desk type "Psalm 23"
$desk film 20 clip.mp4           # 20 seconds of them (x11)
$desk stop                       # ends it and all that runs in it
```

- **Which one**: `x11` (the default) is light; it can be filmed, and `$desk run xdotool …` does all a mouse can. `gnome` is what most people have at church; use it for what only a real desktop offers: keys while another app is in front, the system's questions, sharing a screen on Wayland. It asks what GNOME asks a person: answer with `click`.
- **The screens**: the operator's on the left, the projector on the right, 1920x1080 each (`start x11 1280x720` for others).
- **Two at once** in one checkout: `DESK=second app/scripts/linux/desk.sh start`.
- **No root needed**, once `scripts/setup/linux.sh` has installed its packages (`warning: missing Linux system libraries` names what is not there yet).
- **What it keeps**: its home folder and logs in `$TMPDIR/desk-<checkout>/`, kept from one start to the next. Delete the folder to begin again. The app's saved sign-ins are locked with that desk's keyring: opened in another desk, the same data loses them (made-up ones, so set them up again).

## The app in it

- **Your branch**: the review build (`bun app/scripts/review-build.ts <task>`), which has its own port and data, then `$desk run "<the file it prints>"`.
- **The AppImage**, the file a church installs: only through the update trial below. A plain release build uses port 3000, the installed app's, and doesn't start while another program holds it.
- **An update**: `bun app/scripts/linux/update-trial.ts <task>` builds 0.1.900 and 0.1.901 with a key of its own and serves the second one as the update of the first. With `--wrong-key` the app must refuse it; `--built` serves the last two again.

## Sound

The app sees "Desk speakers" and "Desk microphone", and no real card. It hears on the microphone whatever plays into `desk-voice`:

```sh
$desk run pw-play --target desk-voice speech.wav           # someone speaks
$desk run pw-record --target desk-speakers -P '{ stream.capture.sink = true }' heard.wav   # what the app plays
```

## Camera

A camera is a device of the computer itself, not of the desk. Ask your lead for the pretend one (`v4l2loopback`, `/dev/video10`, with `setfacl -m u:sf-session:rw /dev/video10`), and give it a picture before you open the app, which sees it only while one goes in:

```sh
ffmpeg -re -f lavfi -i testsrc2=size=1280x720:rate=30 -pix_fmt yuv420p -f v4l2 /dev/video10
```

The livestream's Camera source works with it. A website inside the app doesn't find it: Linux lists it as an output there.

## What only another system can show

The Mac and Windows apps, their sound (Core Audio, WASAPI, ASIO), their cameras and their installers: `workflow_dispatch` of `test.yml` or `pr-build.yml` runs them on GitHub's computers.
