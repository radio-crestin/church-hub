// The hands and eyes of whoever drives the GNOME desk (desk.sh), run once inside its shell. GNOME lets no
// program see or touch another's window without asking, and the app must meet that as on a person's
// computer: so this takes the shell's Eval call for itself, then puts GNOME's checks back on.
;(() => {
  const { Clutter, Gio, GLib, Shell } = imports.gi
  const seat = Clutter.get_default_backend().get_default_seat()
  const pointer = seat.create_virtual_device(
    Clutter.InputDeviceType.POINTER_DEVICE,
  )
  const keyboard = seat.create_virtual_device(
    Clutter.InputDeviceType.KEYBOARD_DEVICE,
  )
  const modifiers = {
    ctrl: 'Control_L',
    shift: 'Shift_L',
    alt: 'Alt_L',
    super: 'Super_L',
  }
  const now = () => GLib.get_monotonic_time()
  const pause = () =>
    new Promise((resume) =>
      GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        resume()
        return GLib.SOURCE_REMOVE
      }),
    )
  const press = async (keys) => {
    for (const key of keys) keyboard.notify_keyval(now(), key, 1)
    await pause()
    for (const key of keys.reverse()) keyboard.notify_keyval(now(), key, 0)
    await pause()
  }

  const hands = {
    async click(at) {
      const [x, y] = at.split(' ').map(Number)
      pointer.notify_absolute_motion(now(), x, y)
      await pause()
      pointer.notify_button(now(), 1, 1)
      await pause()
      pointer.notify_button(now(), 1, 0)
    },
    async key(chord) {
      await press(
        chord.split('+').map((name) => {
          const key = Clutter[`KEY_${modifiers[name] ?? name}`]
          if (key === undefined) throw new Error(`no key named ${name}`)
          return key
        }),
      )
    },
    async type(text) {
      for (const letter of text)
        await press([Clutter.unicode_to_keysym(letter.codePointAt(0))])
    },
    async shot(file) {
      const picture = Gio.File.new_for_path(file)
      const stream = picture.replace(
        null,
        false,
        Gio.FileCreateFlags.NONE,
        null,
      )
      await new Shell.Screenshot().screenshot(true, stream)
      stream.close(null)
    },
  }

  Main.shellDBusService.EvalAsync = async ([order], invocation) => {
    const space = order.indexOf(' ')
    let error = ''
    try {
      await hands[order.slice(0, space)](order.slice(space + 1))
    } catch (e) {
      error = String(e)
    }
    invocation.return_value(new GLib.Variant('(bs)', [error === '', error]))
  }
  global.context.unsafe_mode = false
})()
