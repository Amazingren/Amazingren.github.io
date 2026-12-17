#!/usr/bin/env python3
"""Attach real context masks and conditional predictions to the 3D display asset."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import torch


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--cache',type=Path,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--object-id',default='chair_0940')
    a=p.parse_args()
    cache=torch.load(a.cache,map_location='cpu',weights_only=False)[a.object_id]
    story=cache['story']; centers=np.asarray(story['centers'])
    meta_path=a.out/(a.object_id+'.json')
    meta=json.loads(meta_path.read_text())
    rows=np.fromfile(a.out/meta['data'],dtype='<f4').reshape(-1,16).copy()
    assert np.allclose(rows[:,:3],cache['full'][:,:3],atol=2e-5)
    xyz=torch.from_numpy(rows[:,:3].copy())
    distance=torch.cdist(xyz,torch.from_numpy(centers))
    assignment=distance.argmin(1).numpy()
    rows[:,14]=assignment
    rows[:,15]=0
    conditional=[]; cases=[]
    for k,case in enumerate(story['cases']):
        hidden=np.asarray(case['hidden'],bool)
        assert int(hidden.sum())==32
        assert [len(block) for block in case['blocks']]==[11,9,7,5]
        visible_members=cache['member'][~hidden].reshape(-1)
        unique_draw=np.unique(visible_members)
        full_indices=np.unique(cache['draw_indices'][unique_draw])
        rows[full_indices,15]+=1<<k
        # Interpolate only actual predictions of hidden tokens. Reference-region
        # membership is nearest FPS center; it is a display partition, not input.
        ids=np.flatnonzero(hidden)
        nearest,where=torch.cdist(xyz,torch.from_numpy(cache['token_centroids'][hidden])).topk(3,largest=False)
        weights=1/(nearest+1e-6)**2;weights/=weights.sum(1,keepdim=True)
        values=(weights*torch.from_numpy(case['variance'][ids])[where]).sum(1).numpy()
        values[~hidden[assignment]]=np.nan
        conditional.append(values)
        tokens=[]
        for token in ids:
            tokens.append({'index':int(token),'mu':float(case['geo_mean_coord0'][token]),'variance_geo':float(case['geo_variance'][token]),'target':float(story['target_geo_coord0'][token]),'variance':float(case['variance'][token]),'error':float(case['error'][token])})
        cases.append({'name':'Mask '+str(k+1),'hidden':hidden.astype(int).tolist(),'blocks':[np.asarray(b).tolist() for b in case['blocks']],'context_unique_gaussians':len(full_indices),'tokens':tokens})
    raw=np.stack(conditional)
    lo,hi=np.quantile(raw[np.isfinite(raw)],[.05,.95])
    normalized=np.where(np.isfinite(raw),np.clip((raw-lo)/(hi-lo+1e-9),0,1),-1).astype('<f4')
    mask_file=a.object_id+'_masks.bin'
    (a.out/mask_file).write_bytes(normalized.tobytes())
    story_out={'cases':cases,'centers':centers.tolist(),'data':mask_file,'data_sha256':hashlib.sha256(normalized.tobytes()).hexdigest(),'quantiles':[float(lo),float(hi)],'selection':'First three masks of seed 0, in sequence; no quality-based selection','color_scale':'One fixed 5–95% scale over hidden reference regions across these three masks','distribution':'One coordinate (index 0) of the 384D learned geo target; mean and variance are actual predictions; dot is the EMA teacher target','geometry':'Full geometry is a reference, not a decoded prediction. Context highlights are the exact union of visible-token members in the 1K draw; reference regions use nearest FPS center.'}
    (a.out/(a.object_id+'_story.json')).write_text(json.dumps(story_out,indent=2,allow_nan=False)+'\n')
    (a.out/meta['data']).write_bytes(rows.tobytes())
    meta['data_sha256']=hashlib.sha256(rows.tobytes()).hexdigest()
    meta['story']={'metadata':a.object_id+'_story.json','data':mask_file,'data_sha256':story_out['data_sha256']}
    meta_path.write_text(json.dumps(meta,indent=2)+'\n')
    print(json.dumps({'cases':len(cases),'bytes':normalized.nbytes,'context_counts':[c['context_unique_gaussians'] for c in cases],'quantiles':[float(lo),float(hi)]}))


if __name__=='__main__':
    main()
