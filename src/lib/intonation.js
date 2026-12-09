// Montée mélodique des questions.
// Les voix Piper françaises ne montent pas toutes en fin de question : mesuré sur siwis, tom, upmc, la fin d'une question
// est au mieux au niveau médian de la phrase (siwis), parfois plus basse (tom, upmc) — jamais nettement « interrogative ».
// On ajoute donc une glissade de hauteur de +QUESTION_RISE_ST demi-tons sur les ~0,3 dernières secondes sonores du segment
// (relecture à vitesse croissante, interpolation linéaire ; la durée de la fin raccourcit d'environ 10 %).
// Réglable dans le générateur (case « Montée des questions »).

export const QUESTION_RISE_ST = 5;

// Glissade de hauteur de `semitones` sur les `ms` dernières millisecondes de la partie sonore (le silence final est conservé).
export function raiseTail(a, sr, semitones, ms = 320) {
  if (!(semitones > 0)) return a;
  let peak = 0; for (let i = 0; i < a.length; i++) { const m = Math.abs(a[i]); if (m > peak) peak = m; }
  let end = a.length; const thr = 0.06 * peak;
  while (end > 0 && Math.abs(a[end - 1]) < thr) end--;
  const n = Math.min(Math.round(ms * sr / 1000), end);
  if (n < 200) return a;
  const start = end - n, tail = [];
  let pos = 0;
  while (pos < n - 1) {
    const i = Math.floor(pos), f = pos - i;
    tail.push(a[start + i] * (1 - f) + a[start + i + 1] * f);
    const u = Math.min(1, pos / (0.6 * n)), ramp = u * u * (3 - 2 * u);   // 0 -> 1 progressif (smoothstep), plein effet sur les derniers 40 %
    pos += Math.pow(2, (semitones * ramp) / 12);
  }
  const out = new Float32Array(start + tail.length + (a.length - end));
  out.set(a.subarray(0, start), 0); out.set(tail, start); out.set(a.subarray(end), start + tail.length);
  return out;
}

export const questionRise = (a, sr) => raiseTail(a, sr, QUESTION_RISE_ST);

export const isQuestion = (text) => /\?[\s"')\]»”’]*$/u.test(String(text));
