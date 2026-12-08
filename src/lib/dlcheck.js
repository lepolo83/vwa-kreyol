// Contrôle d'une réponse de téléchargement de voix : on n'accepte QUE le fichier attendu.
// Tout le reste (403/405/429, page HTML de vérification/captcha, taille incorrecte) devient une VoiceBlockedError
// que l'interface affiche avec un message clair (créole + français) et un bouton « Réessayer ».
export class VoiceBlockedError extends Error {
  constructor(reason) { super('voice-blocked: ' + reason); this.name = 'VoiceBlockedError'; this.blocked = true; this.reason = reason; }
}
export const isBlocked = (e) => !!(e && e.blocked);

// resp : objet de type Response (status, ok, headers.get). expectedType : 'binary' | 'json'.
export function checkResponse(resp) {
  if (!resp.ok) throw new VoiceBlockedError('http ' + resp.status);
  const ct = String((resp.headers && resp.headers.get && resp.headers.get('content-type')) || '').toLowerCase();
  if (ct.includes('text/html')) throw new VoiceBlockedError('html');
  return resp;
}

export function checkSize(size, expected) {
  if (expected != null && size !== expected) throw new VoiceBlockedError(`size ${size} != ${expected}`);
}
