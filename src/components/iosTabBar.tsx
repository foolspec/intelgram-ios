import {createMemo, createSignal, For} from 'solid-js';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import Badge from '@components/badge';
import {IconTsx} from '@components/iconTsx';
import {i18n, I18n, LangPackKey} from '@lib/langPack';
import {APP_TABS} from '@lib/appColumns';
import {useHotReloadGuard} from '@lib/solidjs/hotReloadGuard';
import type {SliderSuperTabConstructable} from '@components/sliderTab';
import useFolders from '@stores/folders';
import styles from '@components/iosTabBar.module.scss';

type IosTabId = 'contacts' | 'calls' | 'chats' | 'settings';

type IosTab = {
  id: IosTabId,
  icon: Icon,
  labelKey: LangPackKey
};

// * the four iOS tabs, in iOS order. Icons are the closest tgico glyphs —
// * there is no SF Symbols font on the web, so the filled/outline pairing
// * iOS uses is approximated by the selected colour alone.
const TABS: IosTab[] = [{
  id: 'contacts',
  icon: 'user',
  labelKey: 'Contacts'
}, {
  id: 'calls',
  icon: 'phone',
  labelKey: 'Calls'
}, {
  id: 'chats',
  icon: 'round_chats_filled',
  labelKey: 'FilterChats'
}, {
  id: 'settings',
  icon: 'settings',
  labelKey: 'Settings'
}];

/**
 * The iOS bottom tab bar — Contacts, Calls, Chats, Settings — shown on
 * handhelds only (the CSS hides it on desktop, and while a chat is open,
 * the way iOS hides the tab bar on a push). It is only a shell: every tab
 * drives the existing navigation — the column slider and its tabs — and the
 * per-tab stacks of native iOS are out of scope for this pass, so switching
 * tabs closes whatever is open inside the left column first.
 */
export default function IosTabBar() {
  const {appSidebarLeft, appImManager, tabs} = useHotReloadGuard();
  const {folderItems} = useFolders();
  const [selectedTab, setSelectedTab] = createSignal<IosTabId>('chats');

  // * the unread count the sidebar's own folder tabs read — the All Chats
  // * folder's unmuted unread count — so the badge never disagrees with the list
  const unreadCount = createMemo(() => folderItems.find((item) => item.id === FOLDER_ID_ALL)?.notifications?.count ?? 0);

  // * a tab of the left slider: back to the chat list first (a chat may be
  // * open over it), then whatever is open inside the column closes the way
  // * the back arrow closes it — a tab with unsaved changes can still refuse,
  // * and then the new tab never opens
  const openLeftTab = (Tab: SliderSuperTabConstructable) => {
    appImManager.selectTab(APP_TABS.CHATLIST);
    void appSidebarLeft.closeTabsBefore(() => {
      const existing = appSidebarLeft.getTab(Tab);
      void (existing || appSidebarLeft.createTab(Tab)).open();
    });
  };

  const onTabClick = (tab: IosTab) => {
    setSelectedTab(tab.id);
    if(tab.id === 'chats') {
      void appSidebarLeft.closeTabsBefore(() => {
        appImManager.selectTab(APP_TABS.CHATLIST);
      });
      return;
    }

    if(tab.id === 'contacts') openLeftTab(tabs.AppContactsTab);
    else if(tab.id === 'calls') openLeftTab(tabs.AppCallsTab);
    else openLeftTab(tabs.AppSettingsTab);
  };

  // * the floating capsule of the current iOS app: the pill bar plus a
  // * separate round Search button, both floating above the bottom edge.
  // * The badge is red, as on iOS — the CSS turns the primary badge red.
  return (
    <div class={styles.wrap}>
      <nav class={styles.bar}>
        <For each={TABS}>
          {(tab) => (
            <button
              type="button"
              class={styles.tab}
              classList={{[styles.selected]: selectedTab() === tab.id}}
              aria-current={selectedTab() === tab.id ? 'page' : undefined}
              onClick={() => onTabClick(tab)}
            >
              <span class={styles.iconWrap}>
                <IconTsx icon={tab.icon} class={styles.icon} />
                {tab.id === 'chats' && (
                  <Badge
                    tag="span"
                    size={20}
                    color="primary"
                    count={unreadCount()}
                    format={(count) => count > 99 ? '99+' : '' + count}
                    class={styles.badge}
                  />
                )}
              </span>
              <span class={styles.label}>{i18n(tab.labelKey)}</span>
            </button>
          )}
        </For>
      </nav>
      <button
        type="button"
        class={styles.searchBtn}
        aria-label={I18n.format('Search', true)}
        onClick={() => {
          // * the search opens as its field takes the focus
          document.querySelector<HTMLElement>('#page-chats .input-search input')?.focus();
        }}
      >
        <IconTsx icon="search" class={styles.searchIcon} />
      </button>
    </div>
  );
}
