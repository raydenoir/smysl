"""Learn the scope and role of each anonymized noun in both directions."""
import json
from pathlib import Path
import torch
from torch import nn
from torch.nn.utils.rnn import pad_sequence, pack_padded_sequence, pad_packed_sequence

torch.set_num_threads(2)
torch.manual_seed(101)
folder = Path(".cache/cpu")
data = json.loads((folder / "syntax.json").read_text(encoding="utf-8"))
xs = [torch.tensor(r["x"]) for r in data["rows"]]
ys = [torch.tensor(r["y"]) for r in data["rows"]]
width = len(data["vocabulary"])
gru = nn.GRU(width, 20, bidirectional=True, batch_first=True)
linear = nn.Linear(40, 3)
optimizer = torch.optim.AdamW([*gru.parameters(), *linear.parameters()], lr=.014)

def run(index):
    rows = [xs[i] for i in index]
    x = nn.functional.one_hot(pad_sequence(rows, batch_first=True), width).float()
    packed = pack_padded_sequence(x, [len(t) for t in rows], batch_first=True, enforce_sorted=False)
    output, _ = gru(packed)
    return linear(pad_packed_sequence(output, batch_first=True)[0])

for epoch in range(10):
    for ids in torch.randperm(len(xs)).split(128):
        scores = run(ids)
        y = pad_sequence([ys[i] for i in ids], batch_first=True, padding_value=-1)
        loss = nn.functional.cross_entropy(scores.flatten(0, 1), y.flatten(), ignore_index=-1)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()

def serialize(suffix):
    def get(name):
        return getattr(gru, name + "_l0" + suffix).detach()
    return dict(ih=(get("weight_ih").T + get("bias_ih")).tolist(),
                hh=get("weight_hh").tolist(), bias=get("bias_hh").tolist())

with torch.no_grad():
    check = torch.softmax(run(range(64)), -1)
    model = dict(forward=serialize(""), reverse=serialize("_reverse"), out=linear.weight.tolist(),
                 bias=linear.bias.tolist(), check=[p[:len(x)].tolist() for p, x in zip(check, xs)])
    (folder / "gru.json").write_text(json.dumps(model), encoding="utf-8")
