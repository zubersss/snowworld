"""The game's film curve, forwards and backwards. Keep in step with src/film.js: exposure, contrast, deep, sat, shadow, light."""
import numpy as np
MID, CONTRAST, DEEP, SAT, SHADOW, LIGHT = .19, 1.2, 1.6, 1.18, np.array([.190, .172, .236]), np.array([1.0, .99, .97]); W = [.3, .59, .11]
_t = np.linspace(0, 1, 4097); _c = _t - _t ** 4 * (1 - _t) * DEEP                                       # the lights drawn apart, and the way back
curve, uncurve = lambda t: np.interp(t, _t, _c), lambda c: np.interp(c, _c, _t)
def show(v): x = (np.maximum(v, 1e-6) / MID) ** CONTRAST; t = curve(x / (x + 1)); l = (t @ W)[..., None]; return SHADOW + (LIGHT - SHADOW) * np.clip(l + (t - l) * SAT, 0, 1)
def light(rgb): t = np.clip((np.asarray(rgb, float) / 255 - SHADOW) / (LIGHT - SHADOW), .001, .985); l = (t @ W)[..., None]; t = uncurve(np.clip(l + (t - l) / SAT, .001, .985)); return (t / (1 - t)) ** (1 / CONTRAST) * MID          # what the scene must give for this colour to appear
