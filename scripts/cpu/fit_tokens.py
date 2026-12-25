"""Supervised token pooling with one classifier per object and one for rejection."""
from pathlib import Path
import base64
import json
import numpy as np
import torch
from torch.nn import functional as F
from torch import nn
from torch.nn.utils.rnn import pad_sequence
from threadpoolctl import threadpool_limits

torch.set_num_threads(3)
path = Path('.cache/cpu')
split = json.loads((path / 'split.json').read_text(encoding='utf-8'))
folds = torch.tensor(split['folds'])
target = torch.tensor(split['targets'], dtype=torch.float32)
dim = 768
raw = torch.from_numpy(np.fromfile(path / 'tokens.f32', dtype='<f4').reshape(-1, dim))
sizes = torch.tensor(split['lengths'])
heads = target.shape[1]

def train(which):
    torch.manual_seed(9181)
    # Center using the training fold alone. Log-mean-exp rewards local
    # evidence even when the rest of the sentence is about another subject.
    center = raw[which.repeat_interleave(sizes)].mean(0)
    tokens = F.normalize(raw - center).split(split['lengths'])
    layer = nn.Linear(dim, heads)
    nn.init.zeros_(layer.weight)
    nn.init.constant_(layer.bias, -2.0)
    opt = torch.optim.AdamW(layer.parameters(), lr=.12, weight_decay=.022)
    def forward(ids):
        x = pad_sequence([tokens[i] for i in ids], batch_first=True)
        mask = torch.arange(x.size(1))[None,:] >= sizes[ids,None]
        logits = layer(x).masked_fill(mask[:,:,None], -torch.inf)
        return torch.logsumexp(logits, dim=1) - torch.log(sizes[ids,None].float())
    ids = torch.where(which)[0]
    for epoch in range(18):
        for batch in ids[torch.randperm(len(ids))].split(80):
            z = forward(batch)
            loss = F.binary_cross_entropy_with_logits(z, target[batch], pos_weight=torch.full((heads,), 5.))
            opt.zero_grad()
            loss.backward()
            opt.step()
    def pack(a):
        return base64.b64encode(a.detach().numpy().astype('<f4').tobytes()).decode()
    return dict(matrix=pack(torch.cat([center[None,:],layer.weight])), bias=layer.bias.detach().tolist(),
                check=forward(torch.arange(16)).detach().tolist())

with threadpool_limits(limits=3):
    all_models = [train(folds != i) for i in range(6)]
    (path / 'token.json').write_text(json.dumps(all_models), encoding='utf-8')
