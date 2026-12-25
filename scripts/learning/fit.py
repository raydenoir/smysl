"""Fit CPU projections and a shared binary relevance model, no evaluation inputs."""
import base64
import json
import sys
from pathlib import Path
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier
from threadpoolctl import threadpool_limits

def matrix(rows, target):
    # Supervised multi-label projection, with one column for abstention.
    center = rows.mean(axis=0)
    z = rows - center
    z /= np.maximum(np.linalg.norm(z, axis=1, keepdims=True), 1e-8)
    gram = z.T @ z
    gram.flat[::gram.shape[0]+1] += 1.1
    means = target.T @ z
    weights = np.linalg.solve(gram, means.T).T
    means /= np.maximum(np.linalg.norm(means, axis=1, keepdims=True), 1e-8)
    value = np.vstack((center, weights, means)).astype('<f4')
    return dict(dimension=z.shape[1], data=base64.b64encode(value.tobytes()).decode())

def train_folds(path):
    split = json.loads((path / 'split.json').read_text(encoding='utf-8'))
    folds, target = np.array(split['folds']), np.array(split['targets'], dtype=float)
    x = np.fromfile(path / 'input.f32', dtype='<f4').reshape(len(folds), -1).astype(float)
    projections = [matrix(x[folds != f], target[folds != f]) for f in range(5)]
    projections.append(matrix(x, target))
    return projections

def train_trees(path):
    rows = json.loads((path / 'pairs.json').read_text(encoding='utf-8'))
    x, y = np.array(rows['x']), np.array(rows['y'])
    tree_model = GradientBoostingClassifier(
        loss='log_loss', n_estimators=96, max_depth=3, learning_rate=.075,
        min_samples_leaf=16, max_features=.75, random_state=47,
    ).fit(x,y)
    def export(estimator):
        t = estimator.tree_
        def node(i):
            if t.children_left[i] == -1:
                return [float(t.value[i,0,0] * tree_model.learning_rate)]
            return [int(t.feature[i]), float(t.threshold[i]), int(t.children_left[i]), int(t.children_right[i])]
        return [node(i) for i in range(t.node_count)]
    odds = y.sum() / (len(y)-y.sum())
    return dict(bias=float(np.log(odds)), trees=[export(est[0]) for est in tree_model.estimators_],
                check=tree_model.predict_proba(x[:1000])[:,1].tolist())

if __name__ == '__main__':
    directory = Path(sys.argv[2])
    with threadpool_limits(limits=1):
        output = {'projections':train_folds, 'trees':train_trees}[sys.argv[1]](directory)
    (directory / (sys.argv[1] + '.json')).write_text(json.dumps(output,separators=(',',':')),encoding='utf-8')
