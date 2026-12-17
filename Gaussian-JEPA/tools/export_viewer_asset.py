#!/usr/bin/env python3
"""Export a real Gaussian asset for the browser; never infer uncertainty from images.

Uses the same xyz/scale normalization, SH-DC appearance and sigma interpolation
as the paper's export_sigma_kit.py / render_sigma_full.py. An existing trusted
sigma_full.pt can be supplied to retain the exact cached paper values.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from plyfile import PlyData


def covariance(scales, quats):
    q = quats / np.linalg.norm(quats, axis=1, keepdims=True)
    w, x, y, z = q.T
    r = np.stack([
        1 - 2 * (y*y + z*z), 2 * (x*y - w*z), 2 * (x*z + w*y),
        2 * (x*y + w*z), 1 - 2 * (x*x + z*z), 2 * (y*z - w*x),
        2 * (x*z - w*y), 2 * (y*z + w*x), 1 - 2 * (x*x + y*y)
    ], axis=1).reshape(-1, 3, 3)
    m = r * scales[:, None, :]
    return m @ m.transpose(0, 2, 1)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--ply', type=Path, required=True)
    p.add_argument('--sigma-dump', type=Path, help='Trusted paper sigma_full.pt cache')
    p.add_argument('--object-id', default='chair_0940')
    p.add_argument('--out', type=Path, required=True)
    a = p.parse_args()
    vertex = PlyData.read(a.ply)['vertex'].data
    xyz = np.stack([vertex[k] for k in ('x', 'y', 'z')], axis=1).astype(np.float64)
    center = xyz.mean(0)
    radius = np.linalg.norm(xyz - center, axis=1).max()
    xyz = (xyz - center) / radius
    scales = np.exp(np.stack([vertex['scale_'+str(i)] for i in range(3)], axis=1)) / radius
    quats = np.stack([vertex['rot_'+str(i)] for i in range(4)], axis=1)
    opacity = 1 / (1 + np.exp(-vertex['opacity'].astype(np.float64)))
    rgb = np.clip(.5 + .28209479177387814 * np.stack([vertex['f_dc_'+str(i)] for i in range(3)], axis=1), 0, 1)
    sigma = np.full(len(xyz), -1., dtype=np.float64)
    sigma_meta = None
    if a.sigma_dump:
        import torch
        cache = torch.load(a.sigma_dump, map_location='cpu', weights_only=False)[a.object_id]
        full = np.asarray(cache['full'])
        if full.shape != (len(xyz), 14) or not np.allclose(full[:, :3], xyz, atol=2e-5):
            raise ValueError('Cached Gaussian positions/order do not match the supplied asset')
        raw = np.asarray(cache['sigma_full']).reshape(-1)
        if len(raw) != len(xyz) or not np.isfinite(raw).all() or (raw < 0).any():
            raise ValueError('Invalid cached uncertainty values')
        lo, hi = np.quantile(raw, [.05, .95])
        sigma = np.clip((raw - lo) / (hi - lo + 1e-9), 0, 1)
        sigma_meta = {'source': cache.get('provenance', {}).get('source', 'paper sigma_full.pt cache'), 'cache_sha256': hashlib.sha256(a.sigma_dump.read_bytes()).hexdigest(), 'quantiles': [float(lo), float(hi)], 'normalization': 'Within-object 5–95% quantiles; same scalar definition as the paper map', 'provenance': cache.get('provenance')}
    cov = covariance(scales, quats)
    rows = np.zeros((len(xyz), 16), dtype='<f4')
    rows[:, :3], rows[:, 3] = xyz, opacity
    rows[:, 4], rows[:, 5], rows[:, 6], rows[:, 7] = cov[:, 0, 0], cov[:, 0, 1], cov[:, 0, 2], cov[:, 1, 1]
    rows[:, 8], rows[:, 9], rows[:, 10], rows[:, 11] = cov[:, 1, 2], cov[:, 2, 2], rgb[:, 0], rgb[:, 1]
    rows[:, 12], rows[:, 13] = rgb[:, 2], sigma
    if not np.isfinite(rows).all():
        raise ValueError('Non-finite exported values')
    a.out.mkdir(parents=True, exist_ok=True)
    filename = a.object_id + '.bin'
    (a.out / filename).write_bytes(rows.tobytes())
    metadata = {'format': 'gaussian-jepa-webgl-v1', 'object_id': a.object_id, 'count': len(rows), 'stride_floats': 16, 'data': filename, 'data_sha256': hashlib.sha256(rows.tobytes()).hexdigest(), 'ply_sha256': hashlib.sha256(a.ply.read_bytes()).hexdigest(), 'appearance': 'SH DC, as in the paper render; no higher-order view-dependent terms', 'geometry': 'All original Gaussians; xyz centered by mean and normalized by maximum radius; covariance from original rotation and scale', 'sigma': sigma_meta, 'camera': {'azimuth': 40, 'elevation': 25, 'distance': 2.7, 'fov': 40}}
    (a.out / (a.object_id + '.json')).write_text(json.dumps(metadata, indent=2) + '\n')
    print(json.dumps({'count': len(rows), 'bytes': rows.nbytes, 'has_sigma': sigma_meta is not None, 'out': str(a.out)}))


if __name__ == '__main__':
    main()
