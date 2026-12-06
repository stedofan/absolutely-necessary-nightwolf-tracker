import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { associateReply, canNotifyReady, cooldown, COOLDOWN, isHypeReset, markUncertain, parseBotReply, parseCommand, parseIrcMessage, QUEUE_WINDOW, REPLY_WINDOW, type Action, type Pending } from '../core/tracker'

const STORAGE_KEY = 'annt-tracker-v1'
type Status = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'
type Mode = 'live' | 'demo'

export const useTrackerStore = defineStore('tracker', () => {
  const username = ref('')
  const status = ref<Status>('disconnected')
  const mode = ref<Mode>('live')
  const fish = ref(cooldown(null))
  const pack = ref(cooldown(null))
  const stats = ref({ fish: 0, pack: 0, nightcoins: 0 })
  const settings = ref({ sound: false, notifications: false })
  const queue = ref<Action | 'ambiguous' | null>(null)
  const now = ref(Date.now())
  let socket: WebSocket | null = null
  let reconnectTimer: number | undefined
  let pending: Pending[] = []
  const wanted = ref(false)
  let retries = 0
  let demoTimer: number | undefined
  let demoSnapshot: { username: string; fish: typeof fish.value; pack: typeof pack.value; stats: typeof stats.value } | null = null
  const announced = new Set<Action>()
  const seenIds = new Set<string>()
  const revisions: Record<Action, number> = { fish: 0, pack: 0 }

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved && typeof saved === 'object') {
      if (typeof saved.username === 'string') username.value = saved.username
      wanted.value = saved.reconnect === true && /^[a-z0-9_]{1,25}$/i.test(username.value)
      for (const action of ['fish', 'pack'] as const) {
        const state = saved[action]
        if (state && (state.lastAt === null || Number.isFinite(state.lastAt)) && (state.readyAt === null || Number.isFinite(state.readyAt))) {
          ;(action === 'fish' ? fish : pack).value = markUncertain({ lastAt: state.lastAt, readyAt: state.readyAt, lastResult: typeof state.lastResult === 'string' ? state.lastResult : null, uncertain: true })
        }
        if (Number.isFinite(saved.stats?.[action]) && saved.stats[action] >= 0) stats.value[action] = saved.stats[action]
      }
      if (Number.isFinite(saved.stats?.nightcoins) && saved.stats.nightcoins >= 0) stats.value.nightcoins = saved.stats.nightcoins
      settings.value = { sound: saved.settings?.sound === true, notifications: saved.settings?.notifications === true }
    }
  } catch { /* Storage can be unavailable or corrupted. */ }

  watch([username, fish, pack, stats, settings, wanted], () => {
    if (mode.value === 'demo') return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ username: username.value, fish: fish.value, pack: pack.value, stats: stats.value, settings: settings.value, reconnect: wanted.value })) } catch { /* The tracker remains usable without storage. */ }
  }, { deep: true, flush: 'sync' })

  function notify(action: Action) {
    if (settings.value.notifications && 'Notification' in window && Notification.permission === 'granted') new Notification('ANNT', { body: action === 'fish' ? 'Angeln ist wieder bereit.' : 'Das Pack ist wieder bereit.' })
    if (settings.value.sound) {
      try {
        const context = new AudioContext()
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.connect(gain).connect(context.destination)
        gain.gain.value = 0.08
        oscillator.frequency.value = 660
        oscillator.start()
        oscillator.stop(context.currentTime + 0.15)
        oscillator.onended = () => { void context.close() }
      } catch { /* Audio can be blocked by the browser. */ }
    }
  }
  setInterval(() => {
    now.value = Date.now()
    for (const action of ['fish', 'pack'] as const) {
      const state = (action === 'fish' ? fish : pack).value
      if (canNotifyReady(state, now.value) && !announced.has(action)) { announced.add(action); notify(action) }
    }
  }, 1000)

  function handleLine(line: string) {
    if (line.startsWith('PING')) { socket?.send(line.replace(/^PING/, 'PONG')); return }
    if (/^:[^ ]+ 001 /.test(line)) { status.value = 'connected'; retries = 0; socket?.send('JOIN #nightwolf_ger'); return }
    const message = parseIrcMessage(line)
    if (!message) return
    if (message.id) {
      if (seenIds.has(message.id)) return
      seenIds.add(message.id)
      if (seenIds.size > 4096) seenIds.delete(seenIds.values().next().value!)
    }
    const at = Date.now()
    // ponytail: queued commands expire after two hours; use verified queue lifetime if available.
    pending = pending.filter(item => at - (item.queuedAt ?? item.at) <= (item.queuedAt === undefined ? REPLY_WINDOW : QUEUE_WINDOW))
    if (isHypeReset(message.login, message.text)) {
      for (const item of pending) item.beforeReset ??= { at, revision: revisions[item.action] }
      for (const action of ['fish', 'pack'] as const) {
        const target = action === 'fish' ? fish : pack
        if (!target.value.uncertain && target.value.readyAt !== null && target.value.readyAt > at) {
          target.value = { ...target.value, readyAt: at }
          announced.delete(action)
        }
      }
      return
    }
    const command = parseCommand(message.text)
    if (command) {
      if (message.login === username.value.toLowerCase()) revisions[command]++
      pending.push({ username: message.login, action: command, at })
      return
    }
    const reply = parseBotReply(message.login, message.text)
    if (!reply) return
    const index = associateReply(pending, reply, at)
    if (reply.kind === 'queue') {
      const candidates = pending.filter(item => item.username === reply.username)
      for (const item of candidates) item.queuedAt = at
      if (reply.username === username.value.toLowerCase() && candidates.length) queue.value = index >= 0 ? pending[index]!.action : 'ambiguous'
      return
    }
    if (reply.kind === 'cooldown') {
      if (index < 0) return
      const request = pending.splice(index, 1)[0]!
      if (request.username !== username.value.toLowerCase()) return
      const target = request.action === 'fish' ? fish : pack
      const stale = request.beforeReset && request.beforeReset.revision !== revisions[request.action]
      revisions[request.action]++
      if (!stale) target.value = request.beforeReset ? markUncertain(target.value) : { ...target.value, readyAt: at + reply.remaining, uncertain: false }
      if (queue.value === request.action || !pending.some(item => item.username === request.username)) queue.value = null
      if (!stale) announced.delete(request.action)
      return
    }
    if (reply.username !== username.value.toLowerCase()) return
    const request = index >= 0 ? pending.splice(index, 1)[0]! : null
    if (!request) pending = pending.filter(item => item.username !== reply.username || item.action !== reply.action)
    if (queue.value === reply.action || !pending.some(item => item.username === reply.username)) queue.value = null
    const target = reply.action === 'fish' ? fish : pack
    if (reply.kind === 'trash') {
      target.value = { ...target.value, lastResult: reply.result }
      return
    }
    const reset = request?.beforeReset
    const confirmedReset = reset && request && reset.revision === revisions[reply.action] && request.at + COOLDOWN > reset.at
    target.value = { ...(request ? reset ? confirmedReset ? { ...target.value, lastAt: request.at, readyAt: reset.at, uncertain: false } : target.value : cooldown(request.at) : markUncertain(target.value)), lastResult: reply.result }
    revisions[reply.action]++
    stats.value[reply.action]++
    stats.value.nightcoins += reply.coins
    announced.delete(reply.action)
  }

  function openSocket() {
    if (!wanted.value || mode.value !== 'live') return
    status.value = retries ? 'reconnecting' : 'connecting'
    try {
      const current = new WebSocket('wss://irc-ws.chat.twitch.tv:443')
      socket = current
      current.onopen = () => {
        current.send('CAP REQ :twitch.tv/tags')
        current.send(`NICK justinfan${Math.floor(100000 + Math.random() * 900000)}`)
      }
      current.onmessage = event => { if (typeof event.data === 'string') event.data.split(/\r?\n/).forEach(handleLine) }
      current.onerror = () => current.close()
      current.onclose = () => {
        if (socket !== current) return
        socket = null
        pending = []
        invalidateReadiness()
        if (!wanted.value) { status.value = 'disconnected'; return }
        status.value = 'reconnecting'
        reconnectTimer = window.setTimeout(openSocket, Math.min(30_000, 1000 * 2 ** Math.min(retries++, 5)))
      }
    } catch {
      status.value = 'reconnecting'
      reconnectTimer = window.setTimeout(openSocket, 30_000)
    }
  }
  function invalidateReadiness() {
    if (mode.value === 'demo') return
    fish.value = markUncertain(fish.value)
    pack.value = markUncertain(pack.value)
    queue.value = null
    announced.clear()
  }
  function disconnect() {
    wanted.value = false
    clearTimeout(reconnectTimer)
    socket?.close()
    socket = null
    pending = []
    invalidateReadiness()
    status.value = 'disconnected'
  }
  function connect(name: string) {
    disconnect()
    stopDemo()
    const normalized = name.trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z0-9_]{1,25}$/.test(normalized)) return
    if (username.value.toLowerCase() !== normalized) { fish.value = cooldown(null); pack.value = cooldown(null); stats.value = { fish: 0, pack: 0, nightcoins: 0 }; announced.clear() }
    username.value = normalized
    mode.value = 'live'
    wanted.value = true
    retries = 0
    openSocket()
  }
  function startDemo() {
    disconnect()
    stopDemo()
    demoSnapshot = { username: username.value, fish: { ...fish.value }, pack: { ...pack.value }, stats: { ...stats.value } }
    mode.value = 'demo'
    status.value = 'connected'
    username.value ||= 'demo'
    fish.value = cooldown(null)
    pack.value = cooldown(null)
    stats.value = { fish: 0, pack: 0, nightcoins: 0 }
    announced.clear()
    let step = 0
    const simulate = () => {
      const name = username.value
      const action = step % 2 === 0 ? 'fish' : 'pack'
      handleLine(`:${name}!demo@demo PRIVMSG #nightwolf_ger :!${action}`)
      handleLine(`:nightwolf_ger_bot!bot@bot PRIVMSG #nightwolf_ger :${name}, du bist gleich dran (Platz 2 in der Warteschlange).`)
      window.setTimeout(() => {
        if (mode.value !== 'demo') return
        const result = action === 'fish' ? 'fängt: Bachforelle, 4,18 kg (Selten)' : 'zieht Mustang Alpha (Gewöhnlich)'
        handleLine(`:nightwolf_ger_bot!bot@bot PRIVMSG #nightwolf_ger :${name} ${result} und bekommt 148 Nightcoins.`)
      }, 3000)
      step++
    }
    simulate()
    demoTimer = window.setInterval(simulate, 15_000)
  }
  function stopDemo() {
    clearInterval(demoTimer)
    demoTimer = undefined
    if (mode.value === 'demo') {
      if (demoSnapshot) { username.value = demoSnapshot.username; fish.value = demoSnapshot.fish; pack.value = demoSnapshot.pack; stats.value = demoSnapshot.stats }
      demoSnapshot = null
      pending = []
      queue.value = null
      mode.value = 'live'
      status.value = 'disconnected'
      announced.clear()
    }
  }
  function setSound(enabled: boolean) { settings.value.sound = enabled }
  async function setNotifications(enabled: boolean) {
    if (!enabled) { settings.value.notifications = false; return }
    settings.value.notifications = 'Notification' in window && await Notification.requestPermission() === 'granted'
  }
  function resetTimer(action: Action) { (action === 'fish' ? fish : pack).value = cooldown(null); pending = pending.filter(item => item.action !== action); if (queue.value === action) queue.value = null; announced.delete(action) }
  function reset() { resetTimer('fish'); resetTimer('pack'); stats.value = { fish: 0, pack: 0, nightcoins: 0 } }
  if (wanted.value) openSocket()
  return { username, status, mode, fish, pack, stats, settings, queue, now, connect, disconnect, startDemo, stopDemo, setSound, setNotifications, reset, resetTimer }
})
