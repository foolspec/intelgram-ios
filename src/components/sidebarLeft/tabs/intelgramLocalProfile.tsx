import {createMemo, createSignal, For, Show} from 'solid-js';
import {useSuperTab} from '@components/solidJsTabs/superTabProvider';
import {useHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
import Section from '@components/section';
import Row from '@components/rowTsx';
import {InputFieldTsx} from '@components/inputFieldTsx';
import UsernameInputFieldTsx from '@components/usernameInputFieldTsx';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import Button from '@components/buttonTsx';
import styles from './intelgramLocalProfile.module.scss';
import classNames from '@helpers/string/classNames';
import {i18n, type LangPackKey} from '@lib/langPack';
import {isUsernameValid} from '@lib/richTextProcessor/validators';
import rootScope from '@lib/rootScope';
import {bindManagersToSession} from '@lib/accounts/bindManagersToAccount';
import debounce from '@helpers/schedulers/debounce';
import useLocalProfile, {clearLocalProfile, startCloning, stopCloning, updateLocalProfile} from '@stores/localProfile';
import {useDisguiseRevealed} from '@stores/disguise';
import {fileToAvatarDataUrl} from '@lib/intelgram/localPhoto';
import {buildCloneOverride, cloneProfilePhoto} from '@lib/intelgram/localProfileClone';
import type {LocalBadgeOverride, LocalProfileOverride} from '@lib/intelgram/localProfile';
import type {PeerColor} from '@layer';
import type {AppIntelGramLocalProfileTab} from '@components/solidJsTabs/tabs';
import type {UsernameInputField} from '@components/usernameInputField';

type AppIntelGramLocalProfileTabType = typeof AppIntelGramLocalProfileTab;

// * profile colours, in the order `getPeerColorIndexByPeer` numbers them
const PROFILE_COLORS = ['red', 'orange', 'violet', 'green', 'cyan', 'blue', 'pink'] as const;

const BADGE_CHOICES: {value: LocalBadgeOverride | undefined, text: LangPackKey}[] = [
  {value: undefined, text: 'IntelGramLocalProfile.BadgeNone'},
  {value: 'premium', text: 'IntelGramLocalProfile.BadgePremium'},
  {value: 'verified', text: 'IntelGramLocalProfile.BadgeVerified'},
  {value: 'scam', text: 'IntelGramLocalProfile.BadgeScam'},
  {value: 'fake', text: 'IntelGramLocalProfile.BadgeFake'},
  {value: 'direct', text: 'IntelGramLocalProfile.BadgeDirect'}
];

const IntelGramLocalProfileTab = () => {
  const [tab] = useSuperTab<AppIntelGramLocalProfileTabType>();
  const {toastNew} = useHotReloadGuard();
  const managers = bindManagersToSession(rootScope.managers);
  const profile = useLocalProfile();
  const self = createMemo(() => profile.self);

  // * one debounced writer per text field, so a keystroke does not write IndexedDB at once
  const saveSelfDebounced = debounce((patch: LocalProfileOverride): void => {
    void updateLocalProfile({self: patch});
  }, 400, false, true);
  const saveSelf = (patch: LocalProfileOverride): void => void updateLocalProfile({self: patch});

  const [cloneUid, setCloneUid] = createSignal('');
  const [cloningBusy, setCloningBusy] = createSignal(false);

  let photoInput: HTMLInputElement;
  const pickPhoto = () => photoInput?.click();
  const onPhotoPicked = async() => {
    const file = photoInput?.files?.[0];
    if(!file) {
      return;
    }

    const dataUrl = await fileToAvatarDataUrl(file).catch((): undefined => undefined);
    photoInput.value = '';
    if(!dataUrl) {
      toastNew({langPackKey: 'IntelGramLocalProfile.PhotoError'});
      return;
    }

    saveSelf({photoDataUrl: dataUrl, photoHidden: false});
  };

  const cloneByUid = async() => {
    const uid = Number(cloneUid().replace(/\D/g, ''));
    if(!uid || cloningBusy()) {
      return;
    }

    setCloningBusy(true);
    try {
      // * cache-only: a profile I do not already know cannot be cloned (#45).
      // * A `min` peer (partial record) does not count as known.
      const user = await managers.appUsersManager.getUser(uid);
      if(!user || user._ !== 'user' || user.pFlags.min) {
        toastNew({langPackKey: 'IntelGramLocalProfile.CloneProfileUnknown'});
        return;
      }

      // * the cached full peer, when the profile was already opened — bio and
      // * personal channel come along for free; a miss just clones without them
      const full = await managers.appProfileManager.getCachedFullUser(uid).catch((): undefined => undefined);
      const clone = buildCloneOverride(user, full ?? undefined);
      const photoDataUrl = await cloneProfilePhoto(managers, user.id.toPeerId(false), user).catch((): undefined => undefined);
      await startCloning(uid, {
        ...clone,
        ...(photoDataUrl ? {photoDataUrl} : {photoHidden: true})
      });
      toastNew({langPackKey: 'IntelGramLocalProfile.CloneProfileDone'});
    } finally {
      setCloningBusy(false);
    }
  };

  const cleanUsername = (value: string) => value.trim().replace(/^@/, '').replace(/^t\.me\//, '').toLowerCase();

  let usernameField: UsernameInputField;

  return (
    // * IntelGram Disguise — the editors stay out while hidden, even when the
    // * tab is reached straight from Settings search
    <Show when={() => useDisguiseRevealed()}>
    <>
      <Section name="IntelGramLocalProfile.MyProfile" caption="IntelGramLocalProfile.MyProfileCaption">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().nameEnabled !== false}
              onChange={(checked) => saveSelf({nameEnabled: checked})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.FirstName')}</Row.Title>
        </Row>
        <InputFieldTsx
          label="IntelGramLocalProfile.FirstName"
          value={self().firstName ?? ''}
          onRawInput={(value) => saveSelfDebounced({firstName: value || undefined})}
        />
        <InputFieldTsx
          label="IntelGramLocalProfile.LastName"
          value={self().lastName ?? ''}
          onRawInput={(value) => saveSelfDebounced({lastName: value || undefined})}
        />
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().usernameEnabled !== false}
              onChange={(checked) => saveSelf({usernameEnabled: checked})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.Username')}</Row.Title>
        </Row>
        <UsernameInputFieldTsx
          managers={managers}
          instanceRef={(field) => usernameField = field}
          originalValue={self().username ?? ''}
          localOnly
          listenerSetter={tab.listenerSetter}
          invalidText="IntelGramLocalProfile.UsernameInvalid"
          takenText="IntelGramLocalProfile.UsernameInvalid"
          availableText="IntelGramLocalProfile.UsernameAvailable"
          onChange={() => {
            const value = usernameField?.getValue() ?? '';
            if(!value) {
              saveSelf({username: undefined});
            } else if(isUsernameValid(value)) {
              saveSelf({username: value});
            }
          }}
        />
        <InputFieldTsx
          label="IntelGramLocalProfile.ExtraUsernames"
          value={(self().usernames ?? []).join(', ')}
          onRawInput={(value) => saveSelfDebounced({
            usernames: value.split(',').map((username) => username.trim().toLowerCase()).filter((username) => isUsernameValid(username))
          })}
        />
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().bioEnabled !== false}
              onChange={(checked) => saveSelf({bioEnabled: checked})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.Bio')}</Row.Title>
        </Row>
        <InputFieldTsx
          label="IntelGramLocalProfile.Bio"
          value={self().bio ?? ''}
          onRawInput={(value) => saveSelfDebounced({bio: value || undefined})}
        />
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().uidEnabled !== false}
              onChange={(checked) => saveSelf({uidEnabled: checked})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.Uid')}</Row.Title>
        </Row>
        <InputFieldTsx
          label="IntelGramLocalProfile.Uid"
          value={self().uid !== undefined ? '' + self().uid : ''}
          onRawInput={(value) => {
            const digits = value.replace(/\D/g, '');
            saveSelfDebounced({uid: digits ? Number(digits) : undefined});
          }}
        />
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().phoneEnabled !== false}
              onChange={(checked) => saveSelf({phoneEnabled: checked})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.Phone')}</Row.Title>
        </Row>
        <InputFieldTsx
          label="IntelGramLocalProfile.Phone"
          value={self().phoneOverride ?? ''}
          onRawInput={(value) => saveSelfDebounced({phoneOverride: value.trim() || undefined})}
        />
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().photoEnabled !== false}
              onChange={(checked) => saveSelf({photoEnabled: checked})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.Photo')}</Row.Title>
        </Row>
        <Show when={self().photoDataUrl}>
          <div class={styles.photo}>
            <img src={self().photoDataUrl} alt="" />
          </div>
        </Show>
        <div class={styles.buttons}>
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            hidden
            onChange={onPhotoPicked}
          />
          <Button class="btn-primary btn-transparent" onClick={pickPhoto}>
            {i18n('IntelGramLocalProfile.PhotoChoose')}
          </Button>
          <Show when={self().photoDataUrl || self().photoHidden}>
            <Button
              class="btn-primary btn-transparent danger"
              onClick={() => saveSelf({photoDataUrl: undefined, photoHidden: false})}
            >
              {i18n('IntelGramLocalProfile.PhotoRemove')}
            </Button>
          </Show>
          <Show when={!self().photoDataUrl}>
            <Row>
              <Row.CheckboxFieldToggle>
                <CheckboxFieldTsx
                  toggle
                  checked={!!self().photoHidden}
                  onChange={(checked) => saveSelf({photoHidden: checked || undefined})}
                />
              </Row.CheckboxFieldToggle>
              <Row.Title>{i18n('IntelGramLocalProfile.PhotoHide')}</Row.Title>
            </Row>
          </Show>
        </div>
        <Row>
          <Row.Title>{i18n('IntelGramLocalProfile.ProfileColor')}</Row.Title>
          <Row.Subtitle>{i18n('IntelGramLocalProfile.ProfileColorCaption')}</Row.Subtitle>
        </Row>
        <div class={styles.colors}>
          <For each={PROFILE_COLORS}>
            {(colorName, index) => (
              <button
                type="button"
                class={classNames(styles.color, (self().profileColor as PeerColor.peerColor)?.color === index() && styles.active)}
                data-color={colorName}
                aria-label={colorName}
                onClick={() => saveSelf({
                  profileColor: (self().profileColor as PeerColor.peerColor)?.color === index() ? undefined : {_: 'peerColor', color: index()}
                })}
              />
            )}
          </For>
        </div>
      </Section>

      <Section name="IntelGramLocalProfile.Badges" caption="IntelGramLocalProfile.BadgesCaption">
        <Row>
          <Row.CheckboxFieldToggle>
            <CheckboxFieldTsx
              toggle
              checked={self().badgeMode === 'manual'}
              onChange={(checked) => saveSelf({badgeMode: checked ? 'manual' : 'automatic'})}
            />
          </Row.CheckboxFieldToggle>
          <Row.Title>{i18n('IntelGramLocalProfile.BadgeManual')}</Row.Title>
        </Row>
        <Show when={self().badgeMode === 'manual'}>
          <For each={BADGE_CHOICES}>
            {(choice) => (
              <Row>
                <Row.CheckboxFieldToggle>
                  <CheckboxFieldTsx
                    asRadio
                    checked={self().badge === choice.value}
                    onChange={() => saveSelf({badge: choice.value})}
                  />
                </Row.CheckboxFieldToggle>
                <Row.Title>{i18n(choice.text)}</Row.Title>
              </Row>
            )}
          </For>
          <Row>
            <Row.CheckboxFieldToggle>
              <CheckboxFieldTsx
                toggle
                checked={!!self().showVerified}
                onChange={(checked) => saveSelf({showVerified: checked || undefined})}
              />
            </Row.CheckboxFieldToggle>
            <Row.Title>{i18n('IntelGramLocalProfile.ShowVerified')}</Row.Title>
          </Row>
          <InputFieldTsx
            label="IntelGramLocalProfile.EmojiStatusDocId"
            value={self().emojiStatusDocId !== undefined ? '' + self().emojiStatusDocId : ''}
            onRawInput={(value) => {
              const digits = value.replace(/\D/g, '');
              saveSelfDebounced({emojiStatusDocId: digits ? digits : undefined});
            }}
          />
          <InputFieldTsx
            label="IntelGramLocalProfile.OrgVerifyDocId"
            value={self().orgVerifyDocId !== undefined ? '' + self().orgVerifyDocId : ''}
            onRawInput={(value) => {
              const digits = value.replace(/\D/g, '');
              saveSelfDebounced({orgVerifyDocId: digits ? digits : undefined});
            }}
          />
        </Show>
      </Section>

      <Section name="IntelGramLocalProfile.ShowcaseChannel" caption="IntelGramLocalProfile.ShowcaseChannelCaption">
        <InputFieldTsx
          label="IntelGramLocalProfile.ShowcaseChannel"
          value={self().showcaseChannelUsername ?? ''}
          onRawInput={(value) => saveSelfDebounced({showcaseChannelUsername: cleanUsername(value) || undefined})}
        />
      </Section>

      <Section name="IntelGramLocalProfile.Clone" caption="IntelGramLocalProfile.CloneCaption">
        <Show
          when={profile.cloning}
          fallback={
            <>
              <InputFieldTsx
                label="IntelGramLocalProfile.CloneUid"
                value={cloneUid()}
                onRawInput={(value) => setCloneUid(value.replace(/\D/g, ''))}
              />
              <div class={styles.buttons}>
                <Button
                  class="btn-primary btn-transparent"
                  disabled={!cloneUid() || cloningBusy()}
                  onClick={cloneByUid}
                >
                  {i18n('IntelGramLocalProfile.CloneButton')}
                </Button>
              </div>
            </>
          }
        >
          {(cloning) => (
            <div class={styles.buttons}>
              <Button
                class="btn-primary btn-transparent danger"
                onClick={() => void stopCloning()}
              >
                {i18n('IntelGramLocalProfile.StopCloning')}
              </Button>
              <Row.Subtitle>{i18n('IntelGramLocalProfile.CloningAs', ['' + cloning().sourceId])}</Row.Subtitle>
            </div>
          )}
        </Show>
      </Section>

      <Section>
        <div class={styles.buttons}>
          <Button
            class="btn-primary btn-transparent danger"
            onClick={() => void clearLocalProfile()}
          >
            {i18n('IntelGramLocalProfile.ClearAll')}
          </Button>
        </div>
      </Section>
    </>
    </Show>
  );
};

export default IntelGramLocalProfileTab;
