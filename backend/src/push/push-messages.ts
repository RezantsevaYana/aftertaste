import type { WorkSnapshot } from '../social/social-data.js';

/** Which switch in «Уведомления» governs a push. */
export type PushKind = 'advice' | 'companions' | 'friends';

export interface PushMessage {
  title: string;
  body: string;
  /** Opened on click: the notifications page. */
  url: string;
  /** Same tag replaces an older notification about the same thing. */
  tag: string;
}

const NOTIFICATIONS = '/notifications';
// Wording without grammatical gender: the person's name is the title, the event is the body.
const togetherVerbs: Partial<Record<string, string>> = {
  film: 'посмотреть',
  series: 'посмотреть',
  book: 'прочитать',
  song: 'послушать',
  album: 'послушать',
  podcast: 'послушать',
};
const quoted = (work: Pick<WorkSnapshot, 'title'>) => `«${work.title}»`;
function formatDay(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  return new Date(`${value}T12:00:00Z`).toLocaleDateString('ru', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** A new item for the recipient: advice or a «С кем» invitation. */
export function incomingMessage(
  kind: 'recommendation' | 'companion' | 'joint_plan',
  sender: string,
  work: WorkSnapshot & { plannedDate?: string | null },
  id: string,
): { kind: PushKind; message: PushMessage } {
  if (kind === 'recommendation')
    return {
      kind: 'advice',
      message: {
        title: sender,
        body: `Советует ${quoted(work)}`,
        url: NOTIFICATIONS,
        tag: `advice:${id}`,
      },
    };
  if (kind === 'joint_plan') {
    const date = formatDay(work.plannedDate);
    return {
      kind: 'companions',
      message: {
        title: sender,
        body: `Зовёт тебя ${togetherVerbs[work.type] ?? 'сходить'} вместе: ${quoted(work)}${date ? `, ${date}` : ''}`,
        url: NOTIFICATIONS,
        tag: `invitation:${id}`,
      },
    };
  }
  return {
    kind: 'companions',
    message: {
      title: sender,
      body: `Отметка «С кем»: ${quoted(work)}. Добавишь совместное впечатление?`,
      url: NOTIFICATIONS,
      tag: `invitation:${id}`,
    },
  };
}

/** An answer to what the user sent: advice taken, invitation accepted. */
export function answerMessage(
  kind: 'recommendation' | 'companion' | 'joint_plan',
  outcome: string | null,
  recipient: string,
  work: WorkSnapshot,
  id: string,
): { kind: PushKind; message: PushMessage } | null {
  const body =
    kind === 'joint_plan'
      ? outcome === 'accepted' || outcome === 'known'
        ? `Приглашение принято: ${quoted(work)} теперь и в этих планах`
        : null
      : kind === 'companion'
        ? outcome === 'accepted'
          ? `Отметка принята: ${quoted(work)} теперь и в этой коллекции`
          : null
        : outcome === 'accepted'
          ? `Совет принят: ${quoted(work)} теперь в планах`
          : outcome === 'completed'
            ? `По твоему совету: ${quoted(work)} теперь во впечатлениях`
            : outcome === 'known'
              ? `На твой совет: ${quoted(work)} — уже знакомо`
              : null;
  if (!body) return null;
  return {
    kind: kind === 'recommendation' ? 'advice' : 'companions',
    message: { title: recipient, body, url: NOTIFICATIONS, tag: `answer:${id}` },
  };
}

export function friendMessage(
  event: 'request' | 'accepted',
  person: string,
  personId: string,
): { kind: PushKind; message: PushMessage } {
  return {
    kind: 'friends',
    message: {
      title: person,
      body:
        event === 'request'
          ? 'Хочет добавить тебя в друзья'
          : 'Заявка принята — теперь вы друзья',
      url: NOTIFICATIONS,
      tag: `friend:${personId}`,
    },
  };
}
