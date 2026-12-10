import _limitSymbols from '@helpers/string/limitSymbols';
import {Chat} from '@layer';
import {ReadingManagers} from '@lib/managers';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import I18n from '@lib/langPack';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import type {ActiveAccountNumber} from '@lib/accounts/types';
import {getOtherAccountManagers} from '@lib/getProxiedManagers';
import {appState} from '@stores/appState';

export type GetPeerTitleOptions = {
  peerId: PeerId,
  plainText?: boolean,
  onlyFirstName?: boolean,
  username?: boolean,
  limitSymbols?: number,
  threadId?: number,
  useManagers?: boolean,
  /** The account the peer is of, when the tab may show another: its mirrors know nothing of it then. */
  accountNumber?: ActiveAccountNumber
} & Pick<WrapSomethingOptions, 'managers'>;


async function getTitleIfMonoforum(chat: Chat, managers?: ReadingManagers) {
  if(chat?._ !== 'channel' || !chat?.pFlags?.monoforum || !chat.linked_monoforum_id) return;
  const peerId = chat.linked_monoforum_id.toPeerId();

  const linkedChannel = (managers ? await managers.appChatsManager.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId()));

  return linkedChannel?.title;
}

/** A peer's title as plain text; getPeerTitle wraps it into emoji, and code with no DOM to fill takes this one */
export default async function getPeerTitleText(options: GetPeerTitleOptions): Promise<string> {
  const {
    peerId = rootScope.myId,
    plainText,
    onlyFirstName,
    username,
    limitSymbols,
    threadId,
    accountNumber
  } = options;
  let {managers = rootScope.managers, useManagers} = options;
  const otherAccountManagers = getOtherAccountManagers(accountNumber);
  if(otherAccountManagers) {
    managers = otherAccountManagers;
    useManagers = true;
  }

  // * IntelGram Phase 1: a local profile override wins over the server name,
  // * field by field — a value applies only while its switch is not off.
  // * Only for user peers — channels and groups have no local profile.
  // * Reads the tab's appState directly: this file is imported by the worker
  // * proxy, so it must not pull in the reactive localProfile store — that
  // * would put the store on the page-reload path. The lookup mirrors
  // * `getLocalProfileOverride` in @lib/intelgram/localProfile; an empty
  // * record falls through to the server name below, as no override does.
  if(peerId.isUser()) {
    const localState = appState.localProfile;
    const localOverride = localState ? (peerId === rootScope.myId ? localState.self : localState.peers[peerId]) : undefined;
    if(localOverride) {
      if(username) {
        if(localOverride.username !== undefined && localOverride.usernameEnabled !== false) {
          return '@' + localOverride.username;
        }
        // * no override username: fall through to the server one
      } else if(localOverride.nameEnabled !== false) {
        const localTitle = [
          localOverride.firstName,
          !onlyFirstName && localOverride.lastName
        ].filter(Boolean).join(' ').trim();
        if(localTitle) {
          return limitSymbols !== undefined ? _limitSymbols(localTitle, limitSymbols, limitSymbols) : localTitle;
        }
      }
    }
  }

  let title = '';
  if(peerId.isUser()) {
    const user = useManagers ? await managers.appUsersManager.getUser(peerId.toUserId()) : apiManagerProxy.getUser(peerId.toUserId());
    if(user) {
      if(user.pFlags?.bot_forum_view && threadId) {
        const topic = await managers.dialogsStorage.getForumTopic(peerId, threadId);
        title = topic?.title || '';
      } else if(username) {
        const username = getPeerActiveUsernames(user)[0] || '';
        if(username) title = '@' + username;
      } else {
        if(user.first_name) title += user.first_name;
        if(user.last_name && (!onlyFirstName || !title)) title += ' ' + user.last_name;
      }
    }

    if(!title) title = !user || user.pFlags.deleted ? I18n.format(onlyFirstName ? 'Deleted' : 'HiddenName', true) : getPeerActiveUsernames(user)[0] || '';
    else title = title.trim();
  } else {
    if(threadId) {
      const topic = await managers.dialogsStorage.getForumTopic(peerId, threadId);
      title = topic?.title || '';
    }

    if(!title) {
      const chat = (useManagers ? await managers.appChatsManager.getChat(peerId.toChatId()) : apiManagerProxy.getChat(peerId.toChatId())) as Chat.chat;
      if(username) {
        const username = getPeerActiveUsernames(chat)[0] || '';
        if(username) title = '@' + username;
      } else {
        const monoforumTitle = !plainText ? await getTitleIfMonoforum(chat, useManagers ? managers : undefined) : undefined;

        title = monoforumTitle || chat?.title || '';
      }
    }

    if(onlyFirstName) {
      title = title.split(' ')[0];
    }
  }

  if(limitSymbols !== undefined) {
    title = _limitSymbols(title, limitSymbols, limitSymbols);
  }

  return title;
}
