"""One softmax per prompt. Trees follow a regularized diagonal Newton step."""
from pathlib import Path
import json
import numpy as np
from sklearn.tree import DecisionTreeRegressor
from threadpoolctl import threadpool_limits

def fit(data, seed, depth, rounds=120):
    x = np.asarray(data['x'], dtype='f')
    y = np.asarray(data['y'], dtype=float)
    start = np.cumsum([0]+data['sizes'][:-1])
    group = np.repeat(np.arange(len(start)), data['sizes'])
    assert np.all(np.add.reduceat(y, start) == 1)
    logits = np.zeros_like(y)
    trees = []
    rng = np.random.default_rng(seed)
    for t in range(rounds):
        exp = np.exp(logits - np.maximum.reduceat(logits, start)[group])
        prob = exp / np.add.reduceat(exp, start)[group]
        grad, hess = y - prob, prob * (1 - prob)
        sample = (rng.random(len(start)) < .85)[group]
        reg = hess + .025
        tree = DecisionTreeRegressor(max_depth=depth, min_samples_leaf=15,
                                     max_features=.55, random_state=seed+t)
        tree.fit(x[sample], (grad/reg)[sample], sample_weight=reg[sample])
        leaves = tree.apply(x)
        shape = tree.tree_.node_count
        def pool(values):
            return np.bincount(leaves[sample], weights=values[sample], minlength=shape)
        step = .105 * np.clip(pool(grad)/(pool(hess) + 1.), -3., 3.)
        logits += step[leaves]
        nodes = tree.tree_
        def export(i):
            if nodes.children_left[i] == -1:
                return [float(step[i])]
            return [int(nodes.feature[i]), float(nodes.threshold[i]),
                    int(nodes.children_left[i]), int(nodes.children_right[i])]
        trees.append([export(i) for i in range(shape)])
    return trees, logits

if __name__ == '__main__':
    path = Path('.cache/sets')
    data = json.loads((path/'train.json').read_text(encoding='utf-8'))
    with threadpool_limits(limits=1):
        models = [fit(data, 61, 3), fit(data, 89, 4)]
    predicted = np.mean([logits for _, logits in models], axis=0)
    trees = [tree for ensemble, _ in models for tree in ensemble]
    for tree in trees:
        for node in tree:
            if len(node) == 1:
                node[0] /= len(models)
    artifact = dict(trees=trees, check=predicted[::13].tolist())
    (path/'trees.json').write_text(json.dumps(artifact, separators=(',',':')),encoding='utf-8')
