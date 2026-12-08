// Draws the latest frame as one textured quad (two triangles from six
// vertex indices), placed and cropped by the Quad uniform (fit_quad.rs).
// The frame texture is sRGB, so filtering happens in linear light. Scaling
// down averages every texel a pixel covers (no shimmering text); scaling up
// or 1:1 uses Catmull-Rom (sharp, and exact at 1:1).

struct Quad {
    scale: vec2<f32>,
    uv_offset: vec2<f32>,
    uv_scale: vec2<f32>,
    texels_per_pixel: vec2<f32>,
};

@group(0) @binding(0) var frame_texture: texture_2d<f32>;
@group(0) @binding(1) var frame_sampler: sampler;
@group(0) @binding(2) var<uniform> quad: Quad;

struct VertexOut {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) index: u32) -> VertexOut {
    var corners = array<vec2<f32>, 6>(
        vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(0.0, 1.0),
        vec2<f32>(0.0, 1.0), vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0),
    );
    let corner = corners[index];
    var out: VertexOut;
    let clip = vec2<f32>(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0) * quad.scale;
    out.position = vec4<f32>(clip, 0.0, 1.0);
    out.uv = quad.uv_offset + corner * quad.uv_scale;
    return out;
}

fn tap(uv: vec2<f32>) -> vec4<f32> {
    return textureSampleLevel(frame_texture, frame_sampler, uv, 0.0);
}

// Box filter over the pixel's footprint: up to 6x6 bilinear taps.
fn area(uv: vec2<f32>, size: vec2<f32>) -> vec4<f32> {
    let ratio = max(quad.texels_per_pixel, vec2<f32>(1.0));
    let n = min(ceil(ratio), vec2<f32>(6.0));
    let step = ratio / n / size;
    let start = uv - ratio / size * 0.5 + step * 0.5;
    var sum = vec4<f32>(0.0);
    for (var j = 0; j < i32(n.y); j++) {
        for (var i = 0; i < i32(n.x); i++) {
            sum += tap(start + vec2<f32>(f32(i), f32(j)) * step);
        }
    }
    return sum / (n.x * n.y);
}

// Catmull-Rom from 9 bilinear taps (the weights folded into tap positions).
fn catmull_rom(uv: vec2<f32>, size: vec2<f32>) -> vec4<f32> {
    let pos = uv * size;
    let center = floor(pos - 0.5) + 0.5;
    let f = pos - center;
    let w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    let w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    let w3 = f * f * (-0.5 + 0.5 * f);
    let w12 = w1 + w2;
    let p0 = (center - 1.0) / size;
    let p3 = (center + 2.0) / size;
    let p12 = (center + w2 / w12) / size;
    var c = tap(vec2<f32>(p0.x, p0.y)) * w0.x * w0.y;
    c += tap(vec2<f32>(p12.x, p0.y)) * w12.x * w0.y;
    c += tap(vec2<f32>(p3.x, p0.y)) * w3.x * w0.y;
    c += tap(vec2<f32>(p0.x, p12.y)) * w0.x * w12.y;
    c += tap(vec2<f32>(p12.x, p12.y)) * w12.x * w12.y;
    c += tap(vec2<f32>(p3.x, p12.y)) * w3.x * w12.y;
    c += tap(vec2<f32>(p0.x, p3.y)) * w0.x * w3.y;
    c += tap(vec2<f32>(p12.x, p3.y)) * w12.x * w3.y;
    c += tap(vec2<f32>(p3.x, p3.y)) * w3.x * w3.y;
    return clamp(c, vec4<f32>(0.0), vec4<f32>(1.0));
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
    let size = vec2<f32>(textureDimensions(frame_texture));
    var color: vec4<f32>;
    if (max(quad.texels_per_pixel.x, quad.texels_per_pixel.y) > 1.01) {
        color = area(in.uv, size);
    } else {
        color = catmull_rom(in.uv, size);
    }
    return vec4<f32>(color.rgb, 1.0);
}
