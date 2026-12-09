// Réglages de synthèse d'une voix : noise_scale, length_scale, noise_w.
// Les valeurs de base sont CELLES DE LA VOIX (.onnx.json -> inference). Aux réglages par défaut
// (vitesse ×1,00 ; expressivité 50 %) on obtient exactement ces valeurs.
//   length_scale = length_scale de la voix / vitesse   (vitesse ×0,90 -> voix plus lente de 11 %)
//   noise_scale, noise_w = valeur de la voix × (0,3 + 1,4 × expressivité)   (50 % -> ×1,00)
export const MMS_BASE = { noise: 0.667, length: 1, noiseW: 0.8 };
export const EXPR_DEFAULT = 0.5;
export const SPEED_DEFAULT = { fr: 0.9, ht: 1 };

export const voiceBase = (config) => {
  const inf = (config && config.inference) || {};
  return { noise: inf.noise_scale ?? 0.667, length: inf.length_scale ?? 1, noiseW: inf.noise_w ?? 0.8 };
};

export function scalesFor(base, speed = 1, expressivity = EXPR_DEFAULT) {
  const mult = 0.3 + 1.4 * expressivity;
  return { noise: base.noise * mult, length: base.length / Math.max(0.4, speed), noiseW: base.noiseW * mult };
}

export const defaultSpeed = (lang) => SPEED_DEFAULT[lang] ?? 1;
