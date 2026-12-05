"""Phonémiseur créole haïtien (orthographe IPN) -> symboles IPA du jeu espeak "fr" de Piper.
Port exact de src/lib/g2p.js (vérifié identique sur tout le corpus par tests/test_g2p_parity.py)."""
import unicodedata

VOWELS = set("aeèòoiu")
NASAL = "̃"


def _is_v(c):
    return c is not None and c in VOWELS


def creole_to_phonemes(text: str):
    s = unicodedata.normalize("NFC", str(text or "")).lower()
    for a, b in (("à", "a"), ("â", "a"), ("é", "e"), ("ê", "e"), ("ô", "o"), ("ö", "o"), ("î", "i"), ("ï", "i"), ("ù", "ou"), ("ç", "s")):
        s = s.replace(a, b)
    out = []
    ch = list(s)
    n = len(ch)

    def push(*ps):
        for p in ps:
            for cp in p:
                out.append(cp)

    def at(k):
        return ch[k] if 0 <= k < n else None

    i = 0
    while i < n:
        c, c1, c2 = ch[i], at(i + 1), at(i + 2)
        if c in " \n\t":
            if not out or out[-1] != " ":
                push(" ")
            i += 1
            continue
        if c in ",.;:!?-":
            push(c); i += 1; continue
        if c == "'":
            i += 1; continue
        if c.isdigit() and c.isascii():
            i += 1; continue
        if c == "o" and c1 == "u":
            push("u"); i += 2; continue
        if c in ("a", "e", "o", "è", "ò") and c1 == "n":
            nxt = at(i + 2)
            base = {"a": "a", "e": "ɛ", "o": "ɔ", "è": "ɛ", "ò": "ɔ"}[c]
            nasal_base = {"a": "ɑ", "e": "ɛ", "o": "ɔ", "è": "ɛ", "ò": "ɔ"}[c]
            if c in ("è", "ò"):
                push(base); i += 1; continue
            if nxt == "n":
                push("ɛ" if c == "e" else base, "n"); i += 3; continue
            if _is_v(nxt) or nxt in ("y", "w"):
                push("a" if c == "a" else "e" if c == "e" else "o"); i += 1; continue
            push(nasal_base, NASAL); i += 2; continue
        if c == "u" and c1 == "i":
            push("ɥ", "i"); i += 2; continue
        if c == "u":
            push("y"); i += 1; continue
        if c == "a": push("a")
        elif c == "e": push("e")
        elif c == "è": push("ɛ")
        elif c == "ò": push("ɔ")
        elif c == "o": push("o")
        elif c == "i": push("i")
        elif c == "y": push("j")
        elif c == "w": push("w")
        elif c == "c":
            if c1 == "h":
                push("ʃ"); i += 2; continue
            push("k")
        elif c == "t":
            if c1 == "c" and c2 == "h":
                push("t", "ʃ"); i += 3; continue
            push("t")
        elif c == "d":
            if c1 == "j":
                push("d", "ʒ"); i += 2; continue
            push("d")
        elif c == "j": push("ʒ")
        elif c == "g": push("ɡ")
        elif c == "r": push("ʁ")
        elif c == "s": push("s")
        elif c == "z": push("z")
        elif c == "x": push("k", "s")
        elif c == "q": push("k")
        elif c == "h": pass
        elif c == "k": push("k")
        elif c == "l": push("l")
        elif c == "m": push("m")
        elif c == "n": push("n")
        elif c == "p": push("p")
        elif c == "b": push("b")
        elif c == "f": push("f")
        elif c == "v": push("v")
        i += 1
        if at(i) == c and c in "nmlsrtpkbdfgvz" and out:
            i += 1
    return out


def phonemes_to_ids(phonemes, id_map):
    def id_of(k):
        v = id_map.get(k)
        if v is None:
            return None
        return v if isinstance(v, list) else [v]

    ids = []
    bos, eos, pad = id_of("^"), id_of("$"), id_of("_")
    if bos: ids += bos
    for p in phonemes:
        v = id_of(p)
        if not v:
            continue
        ids += v
        if pad: ids += pad
    if eos: ids += eos
    return ids


def creole_to_piper_ids(text, id_map):
    return phonemes_to_ids(creole_to_phonemes(text), id_map)
