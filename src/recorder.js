// Enregistreur micro réutilisable (même réglages que le Studio : mono, sans traitement automatique du navigateur).
export function createRecorder({ onLevel } = {}) {
  let stream = null, ctx = null, node = null, src = null, chunks = [], recording = false, rate = 48000;
  async function open() {
    if (stream) return;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    rate = ctx.sampleRate;
    src = ctx.createMediaStreamSource(stream);
    node = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain(); mute.gain.value = 0;
    node.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      onLevel?.(Math.sqrt(s / d.length));
      if (recording) chunks.push(new Float32Array(d));
    };
    src.connect(node); node.connect(mute); mute.connect(ctx.destination);
  }
  return {
    get recording() { return recording; },
    async start() { await open(); if (ctx.state === 'suspended') await ctx.resume(); chunks = []; recording = true; },
    // Retourne { samples, rate } (échantillons bruts au taux du micro)
    stop() {
      recording = false;
      const n = chunks.reduce((a, c) => a + c.length, 0);
      const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      chunks = [];
      return { samples: all, rate };
    },
    close() {
      recording = false;
      try { node?.disconnect(); src?.disconnect(); stream?.getTracks().forEach((tr) => tr.stop()); ctx?.close(); } catch { /* ignore */ }
      stream = ctx = node = src = null;
    },
  };
}
