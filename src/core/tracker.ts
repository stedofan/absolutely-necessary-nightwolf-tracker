export type Action = 'fish' | 'pack'
export interface Pending { username: string; action: Action; at: number; queuedAt?: number; beforeReset?: { at: number; revision: number } }
export type Reply = { username: string; action: Action; kind: 'success'; coins: number; result: string } | { username: string; action: 'fish'; kind: 'trash'; result: string } | { username: string; action: null; kind: 'queue' } | { username: string; action: null; kind: 'cooldown'; remaining: number }
export const COOLDOWN = 30 * 60 * 1000
export const REPLY_WINDOW = 30_000
export const QUEUE_WINDOW = 2 * 60 * 60 * 1000
export interface CooldownState { lastAt: number | null; readyAt: number | null; lastResult: string | null; uncertain: boolean }

export function cooldown(lastAt: number | null): CooldownState {
  return { lastAt, readyAt: lastAt === null ? null : lastAt + COOLDOWN, lastResult: null, uncertain: false }
}

export function markUncertain(state: CooldownState): CooldownState {
  return { ...state, uncertain: true }
}

export function canNotifyReady(state: CooldownState, now: number): boolean {
  return !state.uncertain && state.readyAt !== null && now >= state.readyAt
}

export function parseIrcMessage(line: string): { login: string; text: string; id: string | null } | null {
  const match = /^(?:@([^ ]+) )?:([^! ]+)![^ ]+ PRIVMSG #nightwolf_ger :(.+)$/i.exec(line)
  if (!match) return null
  const id = match[1]?.split(';').find(tag => tag.startsWith('id='))?.slice(3) || null
  return { login: match[2]!.toLowerCase(), text: match[3]!, id }
}

export function parseCommand(text: string): Action | null {
  const match = /^!(fish|pack)\s*$/i.exec(text)
  return match ? match[1]!.toLowerCase() as Action : null
}

export function isHypeReset(login: string, text: string): boolean {
  return login.toLowerCase() === 'nightwolf_ger_bot' && /^Hype Train Stufe \d+! Angeln und Kartenpacks sind für alle sofort wieder frei\.$/.test(text)
}

export function parseBotReply(login: string, text: string, trustedBot = 'nightwolf_ger_bot'): Reply | null {
  if (!trustedBot || login.toLowerCase() !== trustedBot.toLowerCase()) return null
  const trash = /^([a-z0-9_]{1,25}) zieht Müll aus dem Wasser: (.+?)\. Keine Punkte\./i.exec(text)
  if (trash) return { username: trash[1]!.toLowerCase(), action: 'fish', kind: 'trash', result: trash[2]! }
  const success = /^([a-z0-9_]{1,25}) (fängt: |zieht )(.+?) und bekommt ([\d.]+) Nightcoins\./i.exec(text)
  if (success) return { username: success[1]!.toLowerCase(), action: success[2]!.toLowerCase() === 'fängt: ' ? 'fish' : 'pack', kind: 'success', result: success[3]!, coins: Number(success[4]!.replaceAll('.', '')) }
  const remaining = /^([a-z0-9_]{1,25}), du kannst in (\d+) (Minuten?|Sekunden?) wieder spielen\./i.exec(text)
  if (remaining) return { username: remaining[1]!.toLowerCase(), action: null, kind: 'cooldown', remaining: Number(remaining[2]) * (remaining[3]!.toLowerCase().startsWith('minute') ? 60_000 : 1000) }
  const queue = /^([a-z0-9_]{1,25}), du bist gleich dran \(Platz \d+ in der Warteschlange\)\./i.exec(text)
  return queue ? { username: queue[1]!.toLowerCase(), action: null, kind: 'queue' } : null
}

export function associateReply(pending: Pending[], reply: Reply, now: number): number {
  const matches = pending.flatMap((item, index) => item.username === reply.username && (reply.action === null || item.action === reply.action) && now >= item.at && now - (item.queuedAt ?? item.at) <= (item.queuedAt === undefined ? REPLY_WINDOW : QUEUE_WINDOW) ? [index] : [])
  return matches.length === 1 ? matches[0]! : -1
}
