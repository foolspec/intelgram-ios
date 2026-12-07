/**
 * IntelGram Phase 0 — the string-override skeleton.
 *
 * Later phases rebrand the client by overriding server language-pack strings
 * locally (the app's own name, IntelGram wording in place of Telegram's). The
 * overrides live here, laid over `I18n.strings` on top of whatever pack is
 * applied, so a language switch does not drop them.
 *
 * Nothing overrides anything yet: this is the layer, not the rebrand.
 */
import I18n, {LangPackKey} from '@lib/langPack';
import {hotListen} from '@helpers/hotModule';
import rootScope from '@lib/rootScope';

// * an override a language pack re-apply wipes: `applyLangPack` clears
// * `I18n.strings` and refills it from the pack, so overrides are kept here and
// * laid over it again whenever the language changes. A same-language pack
// * refresh does not fire `language_change` — if an override ever has to survive
// * one, hook the re-apply itself (Phase 1).
const overrides = new Map<LangPackKey, string>();

export function setStringOverride(key: LangPackKey, value: string) {
  overrides.set(key, value);
  I18n.strings.set(key, {
    _: 'langPackString',
    key,
    value
  });
}

export function clearStringOverride(key: LangPackKey) {
  overrides.delete(key);
  I18n.strings.delete(key);
}

export function getStringOverride(key: LangPackKey): string | undefined {
  return overrides.get(key);
}

export function reapplyStringOverrides() {
  overrides.forEach((value, key) => {
    I18n.strings.set(key, {
      _: 'langPackString',
      key,
      value
    });
  });
}

hotListen(import.meta.hot, rootScope, 'language_change', reapplyStringOverrides);
