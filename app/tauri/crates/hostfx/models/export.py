# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["inworld-voice-isolation==1.0.0", "torch>=2.4", "onnx>=1.16", "onnxruntime>=1.17", "safetensors", "numpy"]
# ///
"""Exports Inworld's realtime voice isolator as an ONNX graph of one streaming hop, for Host FX's
`voice-isolator` effect (app/tauri/crates/hostfx/src/fx/voice_isolator/). How the two graphs in this
folder were made, and from what: README.md beside this script.

Build-time only: nothing runs it in the app. It needs PyTorch and the `inworld-voice-isolation`
package (Apache-2.0), and writes a graph *without* weights: every learned tensor is an ONNX external
initializer that points into Inworld's own `denoiser_realtime.safetensors` (the file the server downloads
from Hugging Face, checked by its SHA-256), by byte offset. The graph and that file side by side load
as one model in ONNX Runtime, so no converted weights are ever made or shipped.

    uv run app/tauri/crates/hostfx/models/export.py --weights denoiser_realtime.safetensors \
        --scan sequential --out app/tauri/crates/hostfx/models/voice-isolator-cpu.onnx

One run of the graph is one 10 ms hop: the spectrum of the newest 2048-sample frame in, the
decoder's raw output for that frame out, and the stream's state carried by the caller:

- `spectrum` [1, 1025, 2]: the Hann-windowed rFFT of the frame (real, imaginary).
- `rope` [1, 2, 32]: cos and sin of the frame's absolute position (frame count) times each rotary
  frequency; the caller keeps the position, in f64.
- `keys`, `values` [4, 46, 8, CACHE, 64]: the time attention's past, a ring of CACHE frames per
  attention block (keys stored rotated at their own absolute position, so a ring slot needs no
  re-rotation: rotary attention depends only on the difference of positions).
- `past` [1, CACHE]: 0 for a ring slot the frame may see, -1e9 for an empty or too old one.
- `conv` [3, 46, 1024, 3], `ssm` [3, 46, 1024, 16]: the time Mambas' convolution tails and states.

Outputs: `raw` [1, 1025, 4] (complex mask delta and residual per bin, before their bounds: the
caller applies them to the spectrum `lookahead` frames back), `new_keys`/`new_values` [4, 46, 8, 1, 64]
(written into the ring by the caller), and `conv_out`, `ssm_out`.

`--check` compares a few seconds through the graph (in ONNX Runtime, CPU) with the package's own
`Stream` and prints the difference.
"""

import argparse
import json
import math
import pathlib
import struct
import sys

import numpy as np
import torch
from inworld.voice_isolation import isolator
from inworld.voice_isolation import model as modeling

NEG = -1e9


def scan_sequential(decay: torch.Tensor, drive: torch.Tensor) -> torch.Tensor:
    """h[t] = decay[t] * h[t-1] + drive[t] along dim 1 (h[-1] = 0), one band after another: 46
    small steps whose state (64 KB) stays in cache. The CPU's choice: 6 ms a hop where the
    parallel scan streams the whole 3 MB of states several times a level (95 ms)."""
    decays, drives = decay.unbind(1), drive.unbind(1)
    h = drives[0]
    states = [h]
    for t in range(1, len(drives)):
        h = decays[t] * h + drives[t]
        states.append(h)
    return torch.stack(states, 1)


def scan_parallel(decay: torch.Tensor, drive: torch.Tensor) -> torch.Tensor:
    """The same recurrence as a log-step (Hillis-Steele) scan: six levels of a few large
    operations for 46 bands. The GPU's choice: a few dozen wide dispatches rather than
    hundreds of tiny ones."""
    length = decay.shape[1]
    step = 1
    while step < length:
        ones = torch.ones_like(decay[:, :step])
        zeros = torch.zeros_like(drive[:, :step])
        prev_decay = torch.cat((ones, decay[:, :length - step]), dim=1)
        prev_drive = torch.cat((zeros, drive[:, :length - step]), dim=1)
        drive = drive + decay * prev_drive
        decay = decay * prev_decay
        step *= 2
    return drive


SCANS = {'sequential': scan_sequential, 'parallel': scan_parallel}
SCAN = 'sequential'


def mamba_parts(m: modeling.Mamba, u_conv: torch.Tensor, z: torch.Tensor):
    """The selective scan's inputs after the convolution: [rows, frames, channels] each."""
    u = torch.nn.functional.silu(u_conv)
    dt, b, c = torch.split(m.x_proj(u), [m.dt_rank, m.d_state, m.d_state], dim=-1)
    delta = torch.nn.functional.softplus(torch.nn.functional.linear(dt, m.dt_proj.weight) + m.dt_proj.bias)
    a = -torch.exp(m.A_log)
    return u, delta, a, b, c


def mamba_whole(m: modeling.Mamba, x: torch.Tensor) -> torch.Tensor:
    """A Mamba over a whole short sequence (the bands of a frame) from a zero state."""
    frames = x.shape[1]
    u, z = m.in_proj(x).chunk(2, dim=-1)
    conv = torch.nn.functional.conv1d(u.transpose(1, 2), m.conv1d.weight, m.conv1d.bias,
                                      padding=m.conv1d.padding[0], groups=m.conv1d.groups)[..., :frames]
    u, delta, a, b, c = mamba_parts(m, conv.transpose(1, 2), z)
    decay = torch.exp(delta[..., None] * a)
    drive = (delta * u)[..., None] * b[:, :, None, :]
    h = SCANS[SCAN](decay, drive)
    y = (h * c[:, :, None, :]).sum(-1) + u * m.D
    y = y * torch.nn.functional.silu(z)
    return m.out_proj(y)


def mamba_step(m: modeling.Mamba, x: torch.Tensor, tail: torch.Tensor, state: torch.Tensor):
    """A Mamba over one new frame [rows, 1, width] with its carried convolution tail and state."""
    u, z = m.in_proj(x).chunk(2, dim=-1)
    history = torch.cat((tail, u.transpose(1, 2)), dim=-1)  # [rows, inner, conv]
    conv = (history * m.conv1d.weight[:, 0]).sum(-1) + m.conv1d.bias  # [rows, inner]
    u, delta, a, b, c = mamba_parts(m, conv[:, None], z)
    state = torch.exp(delta[:, 0, :, None] * a) * state + (delta[:, 0] * u[:, 0])[..., None] * b[:, 0, None, :]
    y = (state * c[:, 0, None, :]).sum(-1) + u[:, 0] * m.D
    y = y * torch.nn.functional.silu(z[:, 0])
    return m.out_proj(y)[:, None], history[..., 1:], state


def rotate(x: torch.Tensor, cos: torch.Tensor, sin: torch.Tensor) -> torch.Tensor:
    half = x.shape[-1] // 2
    x1, x2 = x[..., :half], x[..., half:]
    return torch.cat((x1 * cos - x2 * sin, x1 * sin + x2 * cos), dim=-1)


def exclusive(output: torch.Tensor, value: torch.Tensor) -> torch.Tensor:
    coefficient = (output * value).sum(-1, keepdim=True) / (value * value).sum(-1, keepdim=True).clamp_min(1e-6)
    return output - coefficient * value


class Step(torch.nn.Module):
    """One hop of the stream: modeling.VoiceIsolatorNetwork at its streaming position, frame by frame."""

    def __init__(self, net: modeling.VoiceIsolatorNetwork):
        super().__init__()
        self.net = net
        config = net.config
        self.edges = net.edges
        widths = [end - start for start, end in self.edges]
        self.inputs, self.outputs = 2 * max(widths), 4 * max(widths)
        bins = self.edges[-1][1]
        gather = torch.full((len(self.edges), self.inputs), 2 * bins, dtype=torch.long)
        valid = torch.zeros(len(self.edges), self.inputs)
        keep = []
        for band, (start, end) in enumerate(self.edges):
            gather[band, :2 * (end - start)] = torch.arange(2 * start, 2 * end)
            valid[band, :2 * (end - start)] = 1.0
            keep.append(band * self.outputs + torch.arange(4 * (end - start)))
        self.register_buffer('gather', gather, persistent=False)
        self.register_buffer('valid', valid, persistent=False)
        self.register_buffer('counts', torch.tensor([2.0 * w for w in widths])[:, None, None], persistent=False)
        self.register_buffer('keep', torch.cat(keep), persistent=False)
        self.lookahead_index = config.lookahead_frames_choices.index(config.lookahead_frames) if config.lookahead_frames_choices else None
        self.heads, self.head_dim = config.num_heads, config.width // config.num_heads

    def stacked(self, tensors, size):
        """Per-band weights padded to the widest band and stacked (ONNX Runtime folds this at load)."""
        return torch.stack([torch.nn.functional.pad(t, [0, 0] * (t.dim() - 1) + [0, size - t.shape[0]]) for t in tensors])

    def encode(self, spectrum: torch.Tensor) -> torch.Tensor:
        """Band tokens [bands, 1, width] of a spectrum [1, bins, 2]."""
        net = self.net
        components = torch.nn.functional.pad(spectrum.reshape(1, -1), (0, 1))
        x = components[:, self.gather].transpose(0, 1)  # [bands, 1, inputs]
        mean = x.sum(-1, keepdim=True) / self.counts
        centered = (x - mean) * self.valid[:, None]
        variance = (centered * centered).sum(-1, keepdim=True) / self.counts
        x = centered * torch.rsqrt(variance + net.encoders[0][0].eps)
        norm_w = self.stacked([e[0].weight for e in net.encoders], self.inputs)
        norm_b = self.stacked([e[0].bias for e in net.encoders], self.inputs)
        x = x * norm_w[:, None] + norm_b[:, None]
        weight = self.stacked([e[1].weight.t() for e in net.encoders], self.inputs)
        bias = torch.stack([e[1].bias for e in net.encoders])[:, None]
        x = torch.matmul(x, weight) + bias
        x = x + net.band_embedding[:, None]
        if self.lookahead_index is not None:
            x = x + net.lookahead_embedding.weight[self.lookahead_index]
        return x

    def decode(self, features: torch.Tensor) -> torch.Tensor:
        """Raw decoder output [1, bins, 4] of features [bands, 1, width]."""
        decoder = self.net.denoise_decoder
        scale, shift = decoder.condition(decoder.controls).chunk(2, dim=-1)
        x = features * (1 + scale) + shift
        heads = decoder.heads
        x = torch.nn.functional.layer_norm(x, (self.net.config.width,), None, None, heads[0][0].eps)
        x = x * torch.stack([h[0].weight for h in heads])[:, None] + torch.stack([h[0].bias for h in heads])[:, None]
        x = torch.matmul(x, torch.stack([h[1].weight.t() for h in heads])) + torch.stack([h[1].bias for h in heads])[:, None]
        x = torch.nn.functional.gelu(x)
        out_w = torch.stack([torch.nn.functional.pad(h[3].weight.t(), (0, self.outputs - h[3].weight.shape[0])) for h in heads])
        out_b = torch.stack([torch.nn.functional.pad(h[3].bias, (0, self.outputs - h[3].bias.shape[0])) for h in heads])[:, None]
        x = torch.matmul(x, out_w) + out_b  # [bands, 1, outputs]
        x = x.transpose(0, 1).reshape(1, -1)[:, self.keep]
        return x.reshape(1, -1, 4)

    def attend(self, block: modeling.DualPathAttention, rows, cos, sin, keys, values, past):
        """One attention block: rows [bands, 1, width]; keys/values [bands, heads, cache, dim]."""
        tb = block.time_transformer
        attn = tb.attn
        bands, _, width = rows.shape
        q, k, v = attn.qkv(tb.norm1(rows)).view(bands, 1, 3, self.heads, self.head_dim).unbind(2)
        q, k, v = (t.transpose(1, 2) for t in (q, k, v))  # [bands, heads, 1, dim]
        q, k = rotate(q, cos, sin), rotate(k, cos, sin)
        scale = 1.0 / math.sqrt(self.head_dim)
        scores = torch.cat((torch.matmul(q, keys.transpose(-1, -2)) + past, (q * k).sum(-1, keepdim=True)), dim=-1) * scale
        weights = torch.softmax(scores, dim=-1)
        out = torch.matmul(weights, torch.cat((values, v), dim=2))
        if attn.exclusive:
            out = exclusive(out, v)
        rows = rows + attn.proj(out.transpose(1, 2).reshape(bands, 1, width))
        rows = rows + tb.ffn(tb.norm2(rows))
        # across the bands of the frame
        bt = block.band_transformer
        x = rows.transpose(0, 1)  # [1, bands, width]
        heads = bt.self_attn.num_heads
        qkv = torch.nn.functional.linear(bt.norm1(x), bt.self_attn.in_proj_weight, bt.self_attn.in_proj_bias)
        bq, bk, bv = qkv.view(1, bands, 3, heads, width // heads).permute(2, 0, 3, 1, 4).unbind(0)
        w = torch.softmax(torch.matmul(bq, bk.transpose(-1, -2)) * (1.0 / math.sqrt(width // heads)), dim=-1)
        o = torch.matmul(w, bv)
        if bt.exclusive:
            o = exclusive(o, bv)
        x = x + bt.self_attn.out_proj(o.transpose(1, 2).reshape(1, bands, width))
        x = x + bt.linear2(torch.nn.functional.gelu(bt.linear1(bt.norm2(x))))
        return x.transpose(0, 1), k, v

    def scan(self, block: modeling.DualPathMamba, rows, tail, state):
        tm = block.time_mamba
        forward, tail, state = mamba_step(tm.forward_blocks, rows, tail, state)
        rows = rows + tm.norm(tm.output_proj(forward + rows))
        x = rows.transpose(0, 1)  # [1, bands, width]
        fm = block.freq_mamba
        fwd = mamba_whole(fm.forward_blocks, x)
        bwd = mamba_whole(fm.backward_blocks, x.flip(1)).flip(1)
        x = x + fm.norm(fm.output_proj(torch.cat((fwd + x, bwd + x), dim=-1)))
        return x.transpose(0, 1), tail, state

    def forward(self, spectrum, rope, keys, values, past, conv, ssm):
        cos, sin = rope[:, 0], rope[:, 1]  # [1, 32]
        rows = self.encode(spectrum)
        new_keys, new_values, tails, states = [], [], [], []
        a = m = 0
        for block in self.net.blocks:
            if isinstance(block, modeling.DualPathAttention):
                rows, k, v = self.attend(block, rows, cos, sin, keys[a], values[a], past)
                new_keys.append(k)
                new_values.append(v)
                a += 1
            else:
                rows, tail, state = self.scan(block, rows, conv[m], ssm[m])
                tails.append(tail)
                states.append(state)
                m += 1
        return self.decode(rows), torch.stack(new_keys), torch.stack(new_values), torch.stack(tails), torch.stack(states)


def counts(net):
    attention = sum(isinstance(b, modeling.DualPathAttention) for b in net.blocks)
    return attention, len(net.blocks) - attention


def example_inputs(net, cache):
    config = net.config
    attention, mambas = counts(net)
    bands, inner = len(net.edges), config.mamba_expand * config.width
    head_dim = config.width // config.num_heads
    return (
        torch.zeros(1, config.n_fft // 2 + 1, 2),
        torch.zeros(1, 2, head_dim // 2),
        torch.zeros(attention, bands, config.num_heads, cache, head_dim),
        torch.zeros(attention, bands, config.num_heads, cache, head_dim),
        torch.full((1, cache), NEG),
        torch.zeros(mambas, bands, inner, config.mamba_conv - 1),
        torch.zeros(mambas, bands, inner, config.mamba_state),
    )


NAMES_IN = ['spectrum', 'rope', 'keys', 'values', 'past', 'conv', 'ssm']
NAMES_OUT = ['raw', 'new_keys', 'new_values', 'conv_out', 'ssm_out']


def safetensors_offsets(path: pathlib.Path) -> dict:
    with open(path, 'rb') as f:
        size = struct.unpack('<Q', f.read(8))[0]
        header = json.loads(f.read(size))
    header.pop('__metadata__', None)
    base = 8 + size
    return {name: (base + t['data_offsets'][0], t['data_offsets'][1] - t['data_offsets'][0], t['dtype'], t['shape']) for name, t in header.items()}


def externalize(model_proto, weights: pathlib.Path):
    """Points every initializer that is one of the checkpoint's tensors, unchanged, into the
    safetensors file; the rest (small constants of the export) stay in the graph."""
    import onnx
    from onnx import numpy_helper
    offsets = safetensors_offsets(weights)
    data = {}
    with safetensors_open(weights) as f:
        for name in offsets:
            data[name] = f.get_tensor(name)
    by_name = {}
    moved = 0
    for init in model_proto.graph.initializer:
        name = init.name[4:] if init.name.startswith('net.') else init.name
        if name in offsets:
            array = numpy_helper.to_array(init)
            if array.dtype == np.float32 and tuple(array.shape) == tuple(offsets[name][3]) and np.array_equal(array, data[name]):
                offset, length, _, _ = offsets[name]
                init.ClearField('raw_data')
                init.ClearField('float_data')
                init.data_location = onnx.TensorProto.EXTERNAL
                del init.external_data[:]
                for key, value in (('location', weights.name), ('offset', str(offset)), ('length', str(length))):
                    entry = init.external_data.add()
                    entry.key, entry.value = key, value
                moved += 1
                by_name[name] = True
    missing = sorted(set(offsets) - set(by_name))
    return moved, missing


def safetensors_open(path):
    import safetensors
    return safetensors.safe_open(str(path), framework='np')


def export(weights: pathlib.Path, out: pathlib.Path, cache: int, opset: int):
    import onnx
    net = isolator.load_model(str(weights)).float().eval()
    step = Step(net).eval()
    args = example_inputs(net, cache)
    out.parent.mkdir(parents=True, exist_ok=True)
    full = out.with_suffix('.full.onnx')
    with torch.no_grad():
        torch.onnx.export(step, args, str(full), input_names=NAMES_IN, output_names=NAMES_OUT, opset_version=opset,
                          do_constant_folding=False, dynamo=False, keep_initializers_as_inputs=False)
    model_proto = onnx.load(str(full), load_external_data=True)
    full.unlink()
    for extra in full.parent.glob(full.name + '*'):
        extra.unlink()
    moved, missing = externalize(model_proto, weights)
    # The doc string names the script where it was written (AI Mixing): kept, so a re-export matches the committed graphs.
    model_proto.doc_string = (f'Inworld voice-isolator-v1-realtime (Apache-2.0), one streaming hop; weights external in {weights.name}; '
                              f'attention cache {cache} frames, {SCAN} band scan; exported by scripts/voice-isolator/export_onnx.py')
    meta = {'cache_frames': cache, 'scan': SCAN, 'lookahead_frames': net.config.lookahead_frames, 'n_fft': net.config.n_fft,
            'hop': net.config.hop_length, 'sample_rate': net.config.sample_rate, 'bands': len(net.edges),
            'attention_window_frames': net.config.attention_window_frames, 'correction_bound': net.config.correction_bound}
    for key, value in meta.items():
        entry = model_proto.metadata_props.add()
        entry.key, entry.value = key, str(value)
    onnx.save(model_proto, str(out))
    print(f'{out}: {out.stat().st_size / 1e6:.2f} MB, {moved} initializers in {weights.name}, {len(model_proto.graph.node)} nodes')
    if missing:
        print(f'not referenced (folded or unused): {missing[:8]}{"..." if len(missing) > 8 else ""} ({len(missing)})')
    return net


class Reference:
    """The caller's side of the graph, as the Rust effect does it: framing, rotary positions, the
    ring, the look-ahead, the bounded correction and the overlap-add."""

    def __init__(self, session, net, cache):
        config = net.config
        self.session, self.cache = session, cache
        self.n_fft, self.hop, self.lookahead = config.n_fft, config.hop_length, config.lookahead_frames
        self.window = torch.hann_window(self.n_fft).double().numpy()
        self.bound = config.correction_bound
        self.window_frames = config.attention_window_frames or 10**9
        inputs = [t.numpy() for t in example_inputs(net, cache)]
        _, _, self.keys, self.values, _, self.conv, self.ssm = inputs
        head_dim = config.width // config.num_heads
        self.inv = 10000.0**(-np.arange(head_dim // 2, dtype=np.float64) / (head_dim // 2))
        self.slot_frame = np.full(cache, -1, dtype=np.int64)
        self.position = 0

    def run(self, frame):
        spectrum = np.fft.rfft(frame * self.window)
        spec = np.stack((spectrum.real, spectrum.imag), -1)[None].astype(np.float32)
        angles = self.position * self.inv
        rope = np.stack((np.cos(angles), np.sin(angles)))[None].astype(np.float32)
        age = self.position - self.slot_frame
        past = np.where((self.slot_frame >= 0) & (age < self.window_frames), 0.0, NEG)[None].astype(np.float32)
        raw, nk, nv, self.conv, self.ssm = self.session.run(None, {'spectrum': spec, 'rope': rope, 'keys': self.keys, 'values': self.values,
                                                                   'past': past, 'conv': self.conv, 'ssm': self.ssm})
        slot = self.position % self.cache
        self.keys[:, :, :, slot] = nk[:, :, :, 0]
        self.values[:, :, :, slot] = nv[:, :, :, 0]
        self.slot_frame[slot] = self.position
        self.position += 1
        return spectrum, raw[0]

    def correction(self, raw, spectrum):
        mask = 2 * np.tanh(raw[:, 0]) + 2j * np.tanh(raw[:, 1])
        comps = np.tanh(raw[:, 2:4])
        norm = np.maximum(np.linalg.norm(comps, axis=-1), 1.0)
        residual = (comps[:, 0] + 1j * comps[:, 1]) / norm * self.bound * np.abs(spectrum)
        return spectrum * mask + residual

    def process(self, audio, front=None):
        """The whole clip, hop by hop; returns the output aligned with the input. `front` zeros come
        first (n_fft // 2 puts the frames on the package's grid, centred on multiples of the hop)."""
        n_fft, hop = self.n_fft, self.hop
        front = n_fft if front is None else front
        pad = np.concatenate((np.zeros(front), audio.astype(np.float64), np.zeros(n_fft + hop * (self.lookahead + 2))))
        ola = np.zeros(len(pad) + n_fft)
        env = np.zeros(len(pad) + n_fft)
        spectra = []
        for j, end in enumerate(range(n_fft, len(pad) + 1, hop)):
            spectrum, raw = self.run(pad[end - n_fft:end])
            spectra.append(spectrum)
            if j >= self.lookahead:
                f = j - self.lookahead
                start = f * hop  # frame f covers pad[f*hop : f*hop+n_fft]
                delta = np.fft.irfft(self.correction(raw, spectra[f]), n=n_fft) * self.window
                ola[start:start + n_fft] += delta
                env[start:start + n_fft] += self.window**2
        delta = ola / np.maximum(env, 1e-11)
        return (pad + delta[:len(pad)])[front:front + len(audio)]


def check(onnx_path: pathlib.Path, net, cache: int, seconds: float):
    import onnxruntime as ort
    from inworld.voice_isolation import streaming
    rng = np.random.default_rng(0)
    n = int(seconds * 48000)
    t = np.arange(n) / 48000
    voice = 0.1 * np.abs(np.sin(np.pi * 3 * t)) * sum(np.sin(2 * np.pi * 150 * h * t) / h for h in range(1, 10))
    audio = (voice + 0.01 * rng.standard_normal(n)).astype(np.float32)
    session = ort.InferenceSession(str(onnx_path), providers=['CPUExecutionProvider'])
    ours = Reference(session, net, cache).process(audio, front=net.config.n_fft // 2)
    stream = streaming.Stream(net, block_frames=1, cache_frames=cache)
    theirs = np.concatenate([stream.push(audio[i:i + 480]) for i in range(0, n, 480)] + [stream.flush(as_numpy=True)])
    best = None
    for lag in range(-2, 3):
        a = ours[4800 + max(lag, 0):n - 4800 + min(lag, 0)]
        b = theirs[4800 - min(lag, 0):n - 4800 - max(lag, 0)]
        err = 10 * np.log10(np.sum(b**2) / max(np.sum((a - b)**2), 1e-20))
        if best is None or err > best[1]:
            best = (lag, err)
    print(f'ours vs the package\'s Stream: {best[1]:.1f} dB SNR at lag {best[0]}')
    return best


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--weights', type=pathlib.Path, required=True)
    parser.add_argument('--out', type=pathlib.Path, required=True)
    parser.add_argument('--cache', type=int, default=48, help='attention ring size in frames (10 ms each): the engine\'s model::CACHE')
    parser.add_argument('--scan', choices=sorted(SCANS), default='sequential', help='the band scan: sequential for CPUs, parallel for GPUs')
    parser.add_argument('--opset', type=int, default=17)
    parser.add_argument('--check', type=float, default=0.0, help='seconds of test signal to compare with the package')
    args = parser.parse_args()
    global SCAN
    SCAN = args.scan
    net = export(args.weights, args.out, args.cache, args.opset)
    if args.check:
        check(args.out, net, args.cache, args.check)


if __name__ == '__main__':
    sys.exit(main())
