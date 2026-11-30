// Tiny forward pass for scikit-learn MLPClassifier weights exported by
// backend/app/ml/trainer.py. Runs in well under 1 ms for our model sizes.

export class MLPModel {
  constructor(doc) {
    this.id = doc.id
    this.name = doc.name
    this.kind = doc.kind
    this.labels = doc.labels
    this.metrics = doc.metrics
    this.inputDim = doc.input_dim
    const w = doc.weights
    this.mean = Float32Array.from(w.mean)
    this.scale = Float32Array.from(w.scale)
    this.outAct = w.out_activation
    // store W as flat row-major Float32Array [in x out]
    this.layers = w.layers.map(({ W, b }) => ({
      nIn: W.length,
      nOut: W[0].length,
      W: Float32Array.from(W.flat()),
      b: Float32Array.from(b),
    }))
  }

  /** @returns {number[]} probabilities aligned with this.labels */
  predict(x) {
    let h = new Float32Array(this.inputDim)
    for (let i = 0; i < this.inputDim; i++) h[i] = ((x[i] ?? 0) - this.mean[i]) / this.scale[i]
    this.layers.forEach((L, li) => {
      const out = new Float32Array(L.nOut)
      for (let j = 0; j < L.nOut; j++) out[j] = L.b[j]
      for (let i = 0; i < L.nIn; i++) {
        const hi = h[i]
        if (hi === 0) continue
        const row = i * L.nOut
        for (let j = 0; j < L.nOut; j++) out[j] += hi * L.W[row + j]
      }
      if (li < this.layers.length - 1) for (let j = 0; j < L.nOut; j++) out[j] = out[j] > 0 ? out[j] : 0
      h = out
    })
    if (this.outAct === 'logistic') {
      const p = 1 / (1 + Math.exp(-h[0]))
      return [1 - p, p]
    }
    const m = Math.max(...h)
    const e = Array.from(h, (v) => Math.exp(v - m))
    const s = e.reduce((a, b) => a + b, 0)
    return e.map((v) => v / s)
  }

  topK(probs, k = 3) {
    return probs
      .map((p, i) => ({ label: this.labels[i], p }))
      .sort((a, b) => b.p - a.p)
      .slice(0, k)
  }
}
