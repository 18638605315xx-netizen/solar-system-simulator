#!/usr/bin/env python3
"""Original procedural Gargantua-style plates for the observatory loading screen.

These images are newly rendered. They are not frames or stills from any film.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "__cursor" / "assets" / "loading"


def fade(t: np.ndarray) -> np.ndarray:
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def hash2(ix: np.ndarray, iy: np.ndarray, seed: float) -> np.ndarray:
    n = np.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123
    return n - np.floor(n)


def value_noise(x: np.ndarray, y: np.ndarray, seed: float) -> np.ndarray:
    x0 = np.floor(x)
    y0 = np.floor(y)
    fx = fade(x - x0)
    fy = fade(y - y0)
    n00 = hash2(x0, y0, seed)
    n10 = hash2(x0 + 1.0, y0, seed)
    n01 = hash2(x0, y0 + 1.0, seed)
    n11 = hash2(x0 + 1.0, y0 + 1.0, seed)
    nx0 = n00 + (n10 - n00) * fx
    nx1 = n01 + (n11 - n01) * fx
    return nx0 + (nx1 - nx0) * fy


def fbm(x: np.ndarray, y: np.ndarray, seed: float, octaves: int = 6) -> np.ndarray:
    total = np.zeros_like(x, dtype=np.float32)
    amp = 0.5
    freq = 1.0
    norm = 0.0
    for i in range(octaves):
        total += amp * value_noise(x * freq, y * freq, seed + i * 19.17)
        norm += amp
        amp *= 0.5
        freq *= 2.03
    return total / norm


def save_webp(path: Path, rgba: np.ndarray, quality: int = 92) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image = Image.fromarray(rgba, mode="RGBA")
    image.save(path, format="WEBP", quality=quality, method=6)
    print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size} bytes) {rgba.shape[1]}x{rgba.shape[0]}")


def save_png(path: Path, rgba: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, mode="RGBA").save(path, format="PNG", optimize=True)
    print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size} bytes) {rgba.shape[1]}x{rgba.shape[0]}")


def render_starfield(width: int, height: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width]
    x = xx.astype(np.float32) / max(width - 1, 1)
    y = yy.astype(np.float32) / max(height - 1, 1)

    nebula_a = fbm(x * 3.1 + 2.1, y * 2.4 - 0.4, 3.2, 7)
    nebula_b = fbm(x * 5.2 - 1.7, y * 3.8 + 1.3, 8.8, 6)
    nebula_c = fbm(x * 1.8 + 6.0, y * 2.9 + 2.8, 14.4, 5)
    dust = fbm(x * 8.4, y * 6.6, 21.0, 5)
    ridge = fbm(x * 2.4 - y * 1.1, y * 1.7 + 3.0, 27.5, 5)

    base = np.zeros((height, width, 3), dtype=np.float32)
    base[..., 0] = 0.028 + 0.040 * nebula_c
    base[..., 1] = 0.030 + 0.034 * nebula_a
    base[..., 2] = 0.070 + 0.090 * nebula_b

    violet = np.clip(nebula_a - 0.38, 0.0, 1.0) ** 1.15
    indigo = np.clip(nebula_b - 0.40, 0.0, 1.0) ** 1.05
    warm = np.clip(nebula_c - 0.58, 0.0, 1.0) ** 1.45
    band = np.clip(ridge - 0.46, 0.0, 1.0) ** 1.25
    base[..., 0] += 0.13 * warm + 0.07 * violet + 0.04 * band
    base[..., 1] += 0.05 * indigo + 0.03 * warm + 0.025 * band
    base[..., 2] += 0.22 * violet + 0.16 * indigo + 0.08 * band

    veil = np.clip(dust - 0.50, 0.0, 1.0)
    base *= 1.0 - 0.22 * veil[..., None]
    base += np.array([0.018, 0.016, 0.030], dtype=np.float32) * (1.0 - 0.4 * veil)[..., None]

    stars = np.zeros((height, width), dtype=np.float32)
    star_count = int(width * height * 0.00135)
    sx = rng.integers(0, width, star_count)
    sy = rng.integers(0, height, star_count)
    brightness = rng.random(star_count) ** 3.1
    stars[sy, sx] = np.maximum(stars[sy, sx], 0.28 + 0.72 * brightness)

    glow = stars.copy()
    glow = (
        glow
        + np.roll(glow, 1, 0) * 0.42
        + np.roll(glow, -1, 0) * 0.42
        + np.roll(glow, 1, 1) * 0.42
        + np.roll(glow, -1, 1) * 0.42
        + np.roll(np.roll(glow, 1, 0), 1, 1) * 0.18
        + np.roll(np.roll(glow, -1, 0), -1, 1) * 0.18
    )
    tint = rng.random((star_count, 3))
    star_rgb = np.zeros_like(base)
    star_rgb[sy, sx, 0] = 0.78 + 0.22 * tint[:, 0]
    star_rgb[sy, sx, 1] = 0.80 + 0.18 * tint[:, 1]
    star_rgb[sy, sx, 2] = 0.90 + 0.10 * tint[:, 2]
    star_rgb = np.maximum(star_rgb, np.roll(star_rgb, 1, 0) * 0.45)
    star_rgb = np.maximum(star_rgb, np.roll(star_rgb, -1, 1) * 0.45)

    rgb = np.clip(base + glow[..., None] * star_rgb * 1.05, 0.0, 1.0)
    # Dark blue/violet field: not pure black, still dark enough for the hole.
    rgb *= 0.86
    rgb += np.array([0.018, 0.020, 0.042], dtype=np.float32)
    alpha = np.full((height, width, 1), 255, dtype=np.uint8)
    out = np.concatenate([(np.clip(rgb, 0, 1) * 255).astype(np.uint8), alpha], axis=2)
    return out


def normalize(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-8)


def render_gargantua(size: int, steps: int = 128) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rs = 1.0
    rin = 2.45
    rout = 12.4
    cam = np.array([0.0, 1.08, -17.8], dtype=np.float32)
    forward = normalize((-cam).reshape(1, 3))[0]
    world_up = np.array([0.0, 1.0, 0.0], dtype=np.float32)
    right = normalize(np.cross(forward, world_up).reshape(1, 3))[0]
    up = np.cross(right, forward)

    yy, xx = np.mgrid[0:size, 0:size]
    u = (xx.astype(np.float32) + 0.5) / size * 2.0 - 1.0
    v = 1.0 - (yy.astype(np.float32) + 0.5) / size * 2.0
    fov = 0.54
    direction = (
        forward.reshape(1, 1, 3)
        + u[..., None] * right.reshape(1, 1, 3) * fov
        + v[..., None] * up.reshape(1, 1, 3) * fov
    )
    vel = normalize(direction)
    pos = np.broadcast_to(cam.reshape(1, 1, 3), (size, size, 3)).copy()

    color = np.zeros((size, size, 3), dtype=np.float32)
    alpha = np.zeros((size, size), dtype=np.float32)
    arc = np.zeros((size, size), dtype=np.float32)
    captured = np.zeros((size, size), dtype=bool)
    escaped = np.zeros((size, size), dtype=bool)
    disk_hits = np.zeros((size, size), dtype=np.int16)
    front_cross = np.zeros((size, size), dtype=np.float32)
    passed_photon = np.zeros((size, size), dtype=bool)

    alive = np.ones((size, size), dtype=bool)
    prev_y = pos[..., 1].copy()

    for step in range(steps):
        r2 = np.sum(pos * pos, axis=-1)
        r = np.sqrt(np.maximum(r2, 1e-8))
        captured |= alive & (r < rs * 1.015)
        escaped |= alive & (r > 28.0) & (np.sum(pos * vel, axis=-1) > 0.0)
        alive &= ~(captured | escaped)
        if not np.any(alive):
            break

        ang = np.cross(pos, vel)
        h2 = np.sum(ang * ang, axis=-1)
        r5 = np.maximum(r2 * r2 * r, 1e-6)
        acc = (-1.5 * rs * h2 / r5)[..., None] * pos
        dt = np.clip(0.085 * r, 0.018, 0.22).astype(np.float32)
        dt = np.where(r < 3.2, np.minimum(dt, 0.045), dt)
        dt = np.where(r < 1.8, np.minimum(dt, 0.022), dt)

        vel = vel + acc * dt[..., None]
        vel = normalize(vel)
        pos = pos + vel * dt[..., None]
        passed_photon |= alive & (r < 1.85)

        y = pos[..., 1]
        crossed = alive & (prev_y * y <= 0.0) & (np.abs(prev_y - y) > 1e-6)
        if np.any(crossed):
            t = prev_y / np.maximum(prev_y - y, 1e-6)
            hit = pos - vel * (dt * (1.0 - t))[..., None]
            rd = np.sqrt(hit[..., 0] ** 2 + hit[..., 2] ** 2)
            on_disk = crossed & (rd >= rin) & (rd <= rout)
            if np.any(on_disk):
                # Soft disk body with turbulent filaments, not hard sine bands.
                n1 = np.sin(rd * 11.0 + hit[..., 0] * 1.7 + hit[..., 2] * 0.6)
                n2 = np.sin(hit[..., 0] * 3.4 - hit[..., 2] * 2.8 + rd * 5.1)
                n3 = np.sin(rd * 23.0 + hit[..., 2] * 4.2)
                turb = 0.62 + 0.22 * n1 + 0.12 * n2 + 0.08 * n3
                radial = np.clip((rout - rd) / (rout - rin), 0.0, 1.0)
                inner = np.clip((rd - rin) / 0.42, 0.0, 1.0)
                temp = np.clip((rin / np.maximum(rd, rin)) ** 0.78, 0.0, 1.55)
                # Doppler beaming: material orbits clockwise as seen from +Y.
                speed = np.clip(0.55 / np.sqrt(np.maximum(rd, rin)), 0.0, 0.62)
                orbit = normalize(np.stack([-hit[..., 2], np.zeros_like(rd), hit[..., 0]], axis=-1))
                los = -vel
                doppler = np.clip(1.0 + 1.55 * speed * np.sum(orbit * los, axis=-1), 0.28, 2.35)
                emit = (0.28 + 1.55 * temp) * turb * inner * (0.28 + 0.72 * radial) * doppler
                lensed = passed_photon & (disk_hits > 0)
                emit *= np.where(disk_hits > 0, np.where(lensed, 0.92, 0.55), 1.0)

                warm = np.stack(
                    [
                        1.00 * emit,
                        0.78 * emit * (0.72 + 0.28 * temp),
                        0.46 * emit * (0.42 + 0.38 * temp),
                    ],
                    axis=-1,
                )
                color += warm * on_disk[..., None]
                edge = np.clip((rout - rd) / 1.6, 0.0, 1.0)
                alpha = np.maximum(alpha, np.where(on_disk, np.clip((0.55 + 0.45 * emit) * edge, 0.0, 1.0), 0.0))
                disk_hits += on_disk.astype(np.int16)

                # Front crossing: first disk hit on the camera side of the hole.
                near = on_disk & (hit[..., 2] < 0.15) & (disk_hits == 1)
                front_cross = np.maximum(front_cross, np.where(near, emit, 0.0))

        prev_y = y

    # Event-horizon shadow and photon ring.
    yy, xx = np.mgrid[0:size, 0:size]
    cx = (size - 1) * 0.5
    cy = (size - 1) * 0.5 + size * 0.012
    px = (xx - cx) / (size * 0.5)
    py = (yy - cy) / (size * 0.5)
    pr = np.sqrt(px * px + py * py)
    shadow_r = 0.205
    shadow = pr <= shadow_r
    # Keep the near-side disk crossing in front of the horizon.
    front_on_shadow = shadow & (front_cross > 0.08) & (py > -0.02)
    color[shadow] = 0.0
    alpha[shadow] = 1.0
    captured |= shadow
    if np.any(front_on_shadow):
        restore = np.clip(front_cross * 1.15, 0.0, 1.6)
        color[..., 0] = np.where(front_on_shadow, restore, color[..., 0])
        color[..., 1] = np.where(front_on_shadow, restore * 0.78, color[..., 1])
        color[..., 2] = np.where(front_on_shadow, restore * 0.46, color[..., 2])

    ring = np.exp(-((pr - shadow_r * 1.07) ** 2) / (2 * (0.0064**2)))
    ring += 0.55 * np.exp(-((pr - shadow_r * 1.16) ** 2) / (2 * (0.014**2)))
    ring_col = np.stack([1.0 * ring, 0.88 * ring, 0.62 * ring], axis=-1)
    color += ring_col * 1.35
    alpha = np.maximum(alpha, np.clip(ring * 1.55, 0.0, 1.0))

    # Soft bloom around the disk.
    luma = color.max(axis=-1)
    bloom = luma.copy()
    for shift, weight in ((1, 0.45), (2, 0.28), (4, 0.16), (8, 0.08)):
        bloom[shift:] += luma[:-shift] * weight
        bloom[:-shift] += luma[shift:] * weight
        bloom[:, shift:] += luma[:, :-shift] * weight
        bloom[:, :-shift] += luma[:, shift:] * weight
    color += bloom[..., None] * np.array([0.10, 0.07, 0.035], dtype=np.float32)
    alpha = np.maximum(alpha, np.clip(bloom * 0.18, 0.0, 0.85))
    alpha[shadow] = 1.0
    color[shadow] = 0.0
    if np.any(front_on_shadow):
        restore = np.clip(front_cross * 1.2, 0.0, 1.7)
        color[..., 0] = np.where(front_on_shadow, np.maximum(color[..., 0], restore), color[..., 0])
        color[..., 1] = np.where(front_on_shadow, np.maximum(color[..., 1], restore * 0.80), color[..., 1])
        color[..., 2] = np.where(front_on_shadow, np.maximum(color[..., 2], restore * 0.48), color[..., 2])

    # Thin lensed underside of the disk, hugging the lower shadow.
    under = np.exp(-((pr - shadow_r * 1.20) ** 2) / (2 * (0.011**2)))
    under *= np.clip((py - shadow_r * 0.08) / (shadow_r * 0.55), 0.0, 1.0)
    under *= np.clip(1.0 - np.abs(px) / (shadow_r * 1.35), 0.0, 1.0)
    color += np.stack([0.95 * under, 0.74 * under, 0.42 * under], axis=-1) * 0.85
    alpha = np.maximum(alpha, np.clip(under * 0.9, 0.0, 1.0))

    luma = color.max(axis=-1)
    # Progress arc: photon ring plus the bright lensed band across the shadow.
    ring_arc = np.clip((ring - 0.06) / 0.62, 0.0, 1.0)
    cross_band = (pr <= shadow_r * 1.02) & (np.abs(py) <= shadow_r * 0.38) & (luma > 0.10)
    # Soften the band so the fill reads as a curved loading arc, not a rectangle.
    band_soft = np.clip(1.0 - np.abs(py) / (shadow_r * 0.42), 0.0, 1.0)
    disk_arc = np.where(cross_band, np.clip(luma * 1.15, 0.0, 1.0) * band_soft, 0.0)
    arc = np.clip(np.maximum(ring_arc, disk_arc), 0.0, 1.0)

    # Fill coordinate: left to right along the middle arc.
    fill = np.clip((px + shadow_r * 1.35) / (shadow_r * 2.7), 0.0, 1.0)
    # Upper half of the ring fills slightly after the leading edge.
    fill = np.clip(fill + 0.06 * np.clip(-py, 0.0, 1.0), 0.0, 1.0)

    rgb = np.clip(color, 0.0, 1.0)
    # Tone-map highlights so the disk stays detailed.
    rgb = rgb / (1.0 + rgb * 0.55)
    rgb = np.clip(rgb * 1.18, 0.0, 1.0)

    plate = np.zeros((size, size, 4), dtype=np.uint8)
    plate[..., :3] = (rgb * 255).astype(np.uint8)
    # Fade the plate at the frame so the disk never reads as a hard rectangle.
    fade_x = np.clip(1.0 - np.maximum(np.abs(px) - 0.78, 0.0) / 0.22, 0.0, 1.0)
    fade_y = np.clip(1.0 - np.maximum(np.abs(py) - 0.72, 0.0) / 0.26, 0.0, 1.0)
    alpha *= fade_x * fade_y
    # Drop isolated bloom noise so the plate stays clean on the starfield.
    alpha = np.where((rgb.max(axis=-1) < 0.035) & (pr > shadow_r * 1.55), 0.0, alpha)
    alpha = np.where((py > 0.30) & (rgb.max(axis=-1) < 0.20), 0.0, alpha)
    plate[..., 3] = (np.clip(alpha, 0.0, 1.0) * 255).astype(np.uint8)

    # Track plate: same hole, central arc dimmed so 0% still reads as Gargantua.
    track = plate.copy()
    dim = np.clip(arc * 0.86, 0.0, 1.0)[..., None]
    track_rgb = track[..., :3].astype(np.float32) / 255.0
    track_rgb = track_rgb * (1.0 - dim) + track_rgb * 0.16 * dim
    track[..., :3] = (np.clip(track_rgb, 0, 1) * 255).astype(np.uint8)

    aux = np.zeros((size, size, 4), dtype=np.uint8)
    aux[..., 0] = (np.clip(arc, 0, 1) * 255).astype(np.uint8)
    aux[..., 1] = (np.clip(fill, 0, 1) * 255).astype(np.uint8)
    aux[..., 2] = (np.clip(luma / (1.0 + luma), 0, 1) * 255).astype(np.uint8)
    aux[..., 3] = 255
    return plate, track, aux


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    if "--plates-only" not in sys.argv:
        save_webp(OUT / "deep-space-4k.webp", render_starfield(3840, 2160, 20261230), quality=90)
        save_webp(OUT / "deep-space-m.webp", render_starfield(1600, 2560, 20261231), quality=90)

    print("rendering gargantua plate…")
    plate, track, aux = render_gargantua(2560, steps=140)
    save_webp(OUT / "gargantua.webp", plate, quality=96)
    save_webp(OUT / "gargantua-track.webp", track, quality=96)
    save_png(OUT / "gargantua-arc.png", aux)
    print("done")


if __name__ == "__main__":
    main()
