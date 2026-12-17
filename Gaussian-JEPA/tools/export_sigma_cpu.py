#!/usr/bin/env python3
"""Single-object display export from the current paper checkpoint, on CPU.

No training, benchmark evaluation or paper-table updates. Reuses the research
model unchanged; builds its default xyz FPS/KNN inputs explicitly in NumPy /
PyTorch, so no CUDA-only grouping extension is needed. Raw outputs stay outside
the public site; export_viewer_asset.py writes the compact display data.
"""
import argparse
import hashlib
import json
import sys
import types
import zlib
from pathlib import Path

import numpy as np
import torch
import yaml
from easydict import EasyDict
from plyfile import PlyData


def fps(xyz, count):
    """Standard farthest-point sampling, starting at point 0, on CPU."""
    distance = np.full(len(xyz), np.inf, dtype=np.float32)
    indices = np.empty(count, dtype=np.int64)
    farthest = 0
    for i in range(count):
        indices[i] = farthest
        d = ((xyz - xyz[farthest]) ** 2).sum(1)
        np.minimum(distance, d, out=distance)
        farthest = int(distance.argmax())
    return indices


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--research-root', type=Path, required=True)
    p.add_argument('--checkpoint', type=Path, required=True)
    p.add_argument('--ply', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--object-id', default='chair_0940')
    p.add_argument('--seed', type=int, default=0)
    a = p.parse_args()
    torch.set_num_threads(4)
    torch.manual_seed(a.seed)
    root = a.research_root.resolve()
    sys.path.insert(0, str(root))
    # Import only the current model, without executing the unrelated historical
    # model registry. The CUDA pointnet2 helpers must never be called here.
    models = types.ModuleType('models'); models.__path__ = [str(root / 'models')]
    sys.modules['models'] = models
    def cuda_only(*args, **kwargs):
        raise RuntimeError('Unexpected CUDA grouping call in the CPU export')
    grouping = types.ModuleType('pointnet2_ops')
    grouping.pointnet2_utils = types.SimpleNamespace(furthest_point_sample=cuda_only, gather_operation=cuda_only)
    sys.modules['pointnet2_ops'] = grouping
    from models.Gaussian_JEPA_ExpPD6X import Gaussian_JEPA_ExpPD6X
    cfg_path = root / 'cfgs/pretrain/pretrain_jepa_pd6x_o2dual.yaml'
    cfg = EasyDict(yaml.safe_load(cfg_path.read_text()))['model']
    cfg.norm_attribute = ['xyz']
    m = Gaussian_JEPA_ExpPD6X(cfg).cpu().eval().requires_grad_(False)
    checkpoint_hash = hashlib.sha256(a.checkpoint.read_bytes()).hexdigest()
    checkpoint = torch.load(a.checkpoint, map_location='cpu', weights_only=False)
    result = m.load_state_dict({k.removeprefix('module.'): v for k, v in checkpoint['base_model'].items()}, strict=True)
    print('Strict checkpoint load:', result, flush=True)
    vertex = PlyData.read(a.ply)['vertex'].data
    xyz = np.stack([vertex[k] for k in ('x', 'y', 'z')], 1).astype(np.float32)
    xyz -= xyz.mean(0)
    radius = np.linalg.norm(xyz, axis=1).max()
    xyz /= radius
    opacity = (1 / (1 + np.exp(-vertex['opacity']))).reshape(-1, 1)
    scales = np.exp(np.stack([vertex['scale_'+str(i)] for i in range(3)], 1)) / radius
    q = np.stack([vertex['rot_'+str(i)] for i in range(4)], 1).astype(np.float32)
    q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
    q *= np.sign(q[:, :1])
    sh = np.stack([vertex['f_dc_'+str(i)] for i in range(3)], 1)
    full = np.concatenate([xyz, opacity, scales, q, sh], 1).astype(np.float32)
    crc = zlib.crc32(a.object_id.encode()) & 0xffffffff
    rng = np.random.RandomState(int(np.random.SeedSequence([0, crc]).generate_state(1, dtype=np.uint32)[0]))
    candidate_indices = rng.choice(len(full), 8192, replace=True)
    candidates = full[candidate_indices]
    draw_indices = candidate_indices[fps(candidates[:, :3], 1024)]
    draw = full[draw_indices]
    centers = torch.from_numpy(draw[fps(draw[:, :3], 64), :3].copy())[None]
    points = torch.from_numpy(draw)[None]
    member = torch.cdist(centers, points[:, :, :3]).topk(32, largest=False).indices
    neighborhood = points[0, member[0]].clone()[None]
    neighborhood[..., :3] -= centers[:, :, None, :]
    acc, count = torch.zeros(1, 64), torch.zeros(1, 64)
    story_cases = []
    # Seed the display's mask sequence independently of model initialization.
    torch.manual_seed(a.seed)
    with torch.inference_mode():
        teacher = m.teacher_encoder.forward_all(neighborhood, centers)
        target_geo = torch.nn.functional.layer_norm(m.teacher_geo_proj(teacher), (teacher.size(-1),))
        target_app = torch.nn.functional.layer_norm(m.teacher_app_proj(teacher), (teacher.size(-1),))
        for d in range(24):
            masks, union = m.mask_sampler(centers, noaug=False)
            case = {'hidden': union[0].numpy(), 'blocks': [np.flatnonzero(mask[0].numpy()) for mask in masks]}
            for key in ['geo_mean_coord0', 'geo_variance', 'variance', 'error']:
                case[key] = np.full(64, np.nan, dtype=np.float32)
            n_context = int((~union[0]).sum())
            context = m.pred_input_proj(m.JEPA_encoder.forward_context(neighborhood, centers, union))
            pos_context = m.predictor_pos_embed(centers[~union].reshape(1, n_context, 3))
            for mask in masks:
                n_hidden = int(mask.sum())
                queries = m.query_token.expand(1, n_hidden, -1)
                positions = torch.cat([pos_context, m.predictor_pos_embed(centers[mask].reshape(1, n_hidden, 3))], 1)
                x = m.predictor(torch.cat([context, queries], 1), positions, n_hidden)
                # Identical scalar to the paper's score_batch / sigma maps:
                # mean of geo/app predicted variances, averaged while hidden.
                var = .5 * (m.pred_geo_logvar(x).clamp(-7, 7).exp() + m.pred_app_logvar(x).clamp(-7, 7).exp())
                acc[mask] += var.reshape(-1)
                count[mask] += 1
                if d < 3:
                    ids = mask[0].numpy()
                    mu_g, mu_a = m.pred_geo_out(x), m.pred_app_out(x)
                    case['geo_mean_coord0'][ids] = mu_g[0, :, 0].numpy()
                    case['geo_variance'][ids] = m.pred_geo_logvar(x).clamp(-7, 7).exp().reshape(-1).numpy()
                    case['variance'][ids] = var.reshape(-1).numpy()
                    error = .5 * ((mu_g-target_geo[mask].reshape(1,n_hidden,-1)).square().mean(-1) + (mu_a-target_app[mask].reshape(1,n_hidden,-1)).square().mean(-1))
                    case['error'][ids] = error.reshape(-1).numpy()
            if d < 3:
                story_cases.append(case)
            print('Mask draw', d + 1, 'minimum per-token hidden count', int(count.min()), flush=True)
            if d + 1 >= 8 and (count >= 2).all():
                break
    if not (count >= 2).all():
        raise RuntimeError('Some tokens lack the required hidden observations')
    sigma_token = (acc / count)[0]
    # Same three-nearest inverse-squared interpolation as export_sigma_kit.py.
    interpolation_centers = points[0, member[0], :3].mean(1)
    distances = torch.cdist(torch.from_numpy(full[:, :3]), interpolation_centers)
    nearest, indices = distances.topk(3, dim=1, largest=False)
    weights = 1 / (nearest + 1e-6) ** 2
    weights /= weights.sum(1, keepdim=True)
    sigma_full = (weights * sigma_token[indices]).sum(1).numpy()
    provenance = {'source': 'Fresh single-object display inference using the paper RCP checkpoint', 'checkpoint_sha256': checkpoint_hash, 'checkpoint_name': 'pd6x_o2dual_s0_rcp/ckpt-epoch-300.pth', 'config_sha256': hashlib.sha256(cfg_path.read_bytes()).hexdigest(), 'object_id': a.object_id, 'mask_seed': a.seed, 'mask_draws': d + 1, 'minimum_hidden_observations': int(count.min()), 'input': '8192 CRC-seeded candidates → 1024 xyz FPS → 64 FPS / 32-neighbor tokens; CPU float32', 'score': 'Mean of geo/app predicted variances, averaged over hidden-block draws, matching paper map score', 'interpolation': 'Three nearest token neighborhood centroids, inverse-squared distance', 'not_a_benchmark': True}
    a.out.mkdir(parents=True, exist_ok=True)
    torch.save({a.object_id: {'full': full, 'draw': draw, 'draw_indices': draw_indices, 'member': member[0].numpy(), 'sigma_token': sigma_token.numpy(), 'sigma_full': sigma_full, 'token_centroids': interpolation_centers.numpy(), 'hidden_count': count[0].numpy(), 'provenance': provenance, 'story': {'centers': centers[0].numpy(), 'target_geo_coord0': target_geo[0,:,0].numpy(), 'cases': story_cases}}}, a.out / 'sigma_full.pt')
    (a.out / 'provenance.json').write_text(json.dumps(provenance, indent=2) + '\n')
    print('Exported real uncertainty:', a.out, 'range', float(sigma_full.min()), float(sigma_full.max()), flush=True)


if __name__ == '__main__':
    main()
