import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTrackerStore } from '../src/stores/tracker'

class FakeSocket {
  static current: FakeSocket
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() { FakeSocket.current = this }
  send(value: string) { this.sent.push(value) }
  close() { this.onclose?.() }
  receive(id: string, login: string, text: string) {
    this.onmessage?.({ data: `@id=${id} :${login}!user@host PRIVMSG #nightwolf_ger :${text}` })
  }
}

describe('connection restoration', () => {
  let saved: string | null

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(100_000)
    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('WebSocket', FakeSocket)
    saved = null
    vi.stubGlobal('localStorage', {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value },
    })
    setActivePinia(createPinia())
  })
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('reconnects an active session after reload and keeps cooldowns uncertain', () => {
    const first = useTrackerStore()
    first.connect('Stedofan')
    const originalSocket = FakeSocket.current
    originalSocket.receive('1', 'Stedofan', '!fish')
    originalSocket.receive('2', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    setActivePinia(createPinia())
    const restored = useTrackerStore()
    expect(restored.username).toBe('stedofan')
    expect(restored.status).toBe('connecting')
    expect(FakeSocket.current).not.toBe(originalSocket)
    expect(restored.fish.readyAt).toBe(1_900_000)
    expect(restored.fish.uncertain).toBe(true)
    expect(restored.pack.readyAt).toBeNull()
    expect(restored.pack.uncertain).toBe(true)
    FakeSocket.current.onopen?.()
    expect(FakeSocket.current.sent).toHaveLength(2)
    expect(FakeSocket.current.sent[0]).toBe('CAP REQ :twitch.tv/tags')
    expect(FakeSocket.current.sent[1]).toMatch(/^NICK justinfan\d+$/)
    restored.disconnect()
  })

  it('does not reconnect after an explicit disconnect', () => {
    const first = useTrackerStore()
    first.connect('Stedofan')
    first.disconnect()
    const originalSocket = FakeSocket.current
    setActivePinia(createPinia())
    const restored = useTrackerStore()
    expect(restored.username).toBe('stedofan')
    expect(restored.status).toBe('disconnected')
    expect(FakeSocket.current).toBe(originalSocket)
  })

  it('does not reconnect a live session after entering demo mode', () => {
    const first = useTrackerStore()
    first.connect('Stedofan')
    first.startDemo()
    const originalSocket = FakeSocket.current
    setActivePinia(createPinia())
    const restored = useTrackerStore()
    expect(restored.mode).toBe('live')
    expect(restored.username).toBe('stedofan')
    expect(restored.status).toBe('disconnected')
    expect(FakeSocket.current).toBe(originalSocket)
  })

  it.each([
    null,
    '{',
    JSON.stringify({ username: 'stedofan' }),
    JSON.stringify({ username: 'stedofan', reconnect: 'true' }),
    JSON.stringify({ username: 'bad name', reconnect: true }),
    JSON.stringify({ reconnect: true }),
  ])('does not reconnect missing or invalid saved state: %s', value => {
    saved = value
    const originalSocket = FakeSocket.current
    const restored = useTrackerStore()
    expect(restored.status).toBe('disconnected')
    expect(FakeSocket.current).toBe(originalSocket)
  })
})

describe('live IRC events', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(100000)
    vi.stubGlobal('window', globalThis)
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
    setActivePinia(createPinia())
  })
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('handles concurrent queues, late explicit results and duplicate IDs', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.onopen?.()
    expect(ws.sent).toContain('CAP REQ :twitch.tv/tags')
    expect(ws.sent.some(frame => frame.includes('NICK ') && frame.includes('CAP REQ'))).toBe(false)
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    expect(store.queue).toBe('fish')
    ws.receive('3', 'Stedofan', '!pack')
    ws.receive('4', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 2 in der Warteschlange).')
    expect(store.queue).toBe('ambiguous')
    vi.advanceTimersByTime(31000)
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    ws.receive('6', 'nightwolf_ger_bot', 'Stedofan zieht Cutlass Red und bekommt 200 Nightcoins.')
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    expect(store.fish.lastResult).toBe('Karpfen')
    expect(store.pack.lastResult).toBe('Cutlass Red')
    expect(store.fish.readyAt).toBe(1_900_000)
    expect(store.pack.readyAt).toBe(1_900_000)
    expect(store.stats).toEqual({ fish: 1, pack: 1, nightcoins: 300 })
    store.disconnect()
  })

  it('starts cooldowns at matching commands even when queued results arrive out of order', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    vi.advanceTimersByTime(10_000)
    ws.receive('2', 'Stedofan', '!pack')
    ws.receive('3', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.advanceTimersByTime(10_000)
    expect(store.queue).toBe('ambiguous')
    expect(store.fish.readyAt).toBeNull()
    expect(store.pack.readyAt).toBeNull()
    vi.advanceTimersByTime(60_000)
    ws.receive('4', 'nightwolf_ger_bot', 'Stedofan zieht Cutlass Red und bekommt 200 Nightcoins.')
    expect(store.pack.lastAt).toBe(110_000)
    expect(store.pack.readyAt).toBe(1_910_000)
    expect(store.fish.readyAt).toBeNull()
    vi.advanceTimersByTime(10_000)
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan fängt: Äsche, 5,76 kg (Ungewöhnlich) und bekommt 538 Nightcoins.')
    expect(store.fish.lastAt).toBe(100_000)
    expect(store.fish.readyAt).toBe(1_900_000)
    expect(store.fish.lastResult).toBe('Äsche, 5,76 kg (Ungewöhnlich)')
    expect(store.stats).toEqual({ fish: 1, pack: 1, nightcoins: 738 })
    store.disconnect()
  })

  it('records unmatched and ambiguous fish results without inventing cooldowns', () => {
    const store = useTrackerStore()
    store.connect('@Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'nightwolf_ger_bot', 'el_wheatly fängt: Äsche, 5,76 kg (Ungewöhnlich) und bekommt 538 Nightcoins.')
    expect(store.fish.lastResult).toBeNull()
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan fängt: Äsche, 5,76 kg (Ungewöhnlich) und bekommt 538 Nightcoins.')
    expect(store.fish.lastResult).toBe('Äsche, 5,76 kg (Ungewöhnlich)')
    expect(store.fish.readyAt).toBeNull()
    ws.receive('3', 'Stedofan', '!fish')
    ws.receive('4', 'Stedofan', '!fish')
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    expect(store.fish.lastResult).toBe('Karpfen')
    expect(store.fish.readyAt).toBeNull()
    store.disconnect()
  })

  it('records a queued trash result without assuming a cooldown', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.advanceTimersByTime(60_000)
    ws.receive('3', 'nightwolf_ger_bot', 'Stedofan zieht Müll aus dem Wasser: Gummiente. Keine Punkte.')
    expect(store.queue).toBeNull()
    expect(store.fish.lastResult).toBe('Gummiente')
    expect(store.fish.readyAt).toBeNull()
    expect(store.stats).toEqual({ fish: 0, pack: 0, nightcoins: 0 })
    store.disconnect()
  })

  it('only accepts the explicit reset from the trusted bot and ignores duplicate IDs', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    const reset = 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.'
    ws.receive('1', 'stranger', reset)
    ws.receive('2', 'nightwolf_ger_bot', 'Hype Train Stufe 6!')
    expect(store.fish.readyAt).toBeNull()
    expect(store.pack.readyAt).toBeNull()
    ws.receive('3', 'nightwolf_ger_bot', reset)
    expect(store.fish.readyAt).toBeNull()
    expect(store.pack.readyAt).toBeNull()
    ws.receive('4', 'Stedofan', '!fish')
    vi.advanceTimersByTime(1000)
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    ws.receive('3', 'nightwolf_ger_bot', reset)
    expect(store.fish.readyAt).toBe(1_900_000)
    store.disconnect()
    expect(store.fish.uncertain).toBe(true)
    expect(store.pack.uncertain).toBe(true)
  })

  it('preserves queued requests across a reset and applies later commands normally', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.advanceTimersByTime(1000)
    ws.receive('3', 'nightwolf_ger_bot', 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.')
    expect(store.queue).toBe('fish')
    ws.receive('4', 'Stedofan', '!pack')
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 2 in der Warteschlange).')
    ws.receive('6', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    expect(store.fish.lastResult).toBe('Karpfen')
    expect(store.fish.readyAt).toBe(101_000)
    expect(store.fish.uncertain).toBe(false)
    ws.receive('7', 'nightwolf_ger_bot', 'Stedofan zieht Cutlass Red und bekommt 200 Nightcoins.')
    expect(store.pack.readyAt).toBe(1_901_000)
    store.disconnect()
  })

  it('does not apply an actionless pre-reset cooldown reply as current', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.')
    ws.receive('3', 'nightwolf_ger_bot', 'Stedofan, du kannst in 17 Minuten wieder spielen.')
    expect(store.fish.readyAt).toBeNull()
    expect(store.fish.uncertain).toBe(true)
    store.disconnect()
  })

  it('resets only confirmed active cooldowns, not unknown or expired ones', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    const reset = 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.'
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    vi.setSystemTime(101_000)
    ws.receive('3', 'stranger', reset)
    ws.receive('4', 'nightwolf_ger_bot', 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei')
    expect(store.fish.readyAt).toBe(1_900_000)
    ws.receive('5', 'nightwolf_ger_bot', reset)
    expect(store.fish.readyAt).toBe(101_000)
    expect(store.pack.readyAt).toBeNull()
    ws.receive('6', 'Stedofan', '!pack')
    ws.receive('7', 'nightwolf_ger_bot', 'Stedofan zieht Cutlass Red und bekommt 200 Nightcoins.')
    vi.setSystemTime(1_902_000)
    ws.receive('8', 'nightwolf_ger_bot', reset)
    expect(store.fish.readyAt).toBe(101_000)
    expect(store.pack.readyAt).toBe(1_901_000)
    store.disconnect()
  })

  it('does not turn a restored uncertain cooldown into confirmed readiness', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    let ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    store.disconnect()
    store.connect('Stedofan')
    ws = FakeSocket.current
    ws.receive('3', 'nightwolf_ger_bot', 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.')
    expect(store.fish.readyAt).toBe(1_900_000)
    expect(store.fish.uncertain).toBe(true)
    store.disconnect()
  })

  it('does not infer readiness from an expired pending command', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.setSystemTime(1_901_000)
    ws.receive('3', 'nightwolf_ger_bot', 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.')
    ws.receive('4', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    expect(store.fish.readyAt).toBeNull()
    store.disconnect()
  })

  it('does not let a delayed pre-reset result overwrite a newer cooldown', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.setSystemTime(101_000)
    ws.receive('3', 'nightwolf_ger_bot', 'Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.')
    ws.receive('4', 'Stedofan', '!fish')
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    expect(store.fish.readyAt).toBeNull()
    expect(store.fish.uncertain).toBe(true)
    store.disconnect()
  })

  it('keeps repeated fish requests ambiguous despite a duplicate notice', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'Stedofan', '!fish')
    ws.receive('2', 'nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.advanceTimersByTime(1000)
    ws.receive('3', 'Stedofan', '!pack')
    ws.receive('4', 'Stedofan', '!fish')
    ws.receive('5', 'nightwolf_ger_bot', 'Stedofan, deine Angel ist schon im Wasser.')
    ws.receive('6', 'nightwolf_ger_bot', 'Stedofan fängt: Karpfen und bekommt 100 Nightcoins.')
    expect(store.fish.readyAt).toBeNull()
    expect(store.fish.uncertain).toBe(true)
    ws.receive('7', 'nightwolf_ger_bot', 'Stedofan zieht Cutlass Red und bekommt 200 Nightcoins.')
    expect(store.pack.readyAt).toBe(1_901_000)
    store.disconnect()
  })

  it('retains ambiguous duplicate requests without a uniquely queued predecessor', () => {
    const store = useTrackerStore()
    store.connect('HeikoStark')
    const ws = FakeSocket.current
    ws.receive('1', 'HeikoStark', '!pack')
    ws.receive('2', 'HeikoStark', '!pack')
    ws.receive('3', 'nightwolf_ger_bot', 'HeikoStark, du hast schon ein Pack offen. Es kommt gleich dran.')
    ws.receive('4', 'nightwolf_ger_bot', 'HeikoStark zieht Cutlass Red und bekommt 200 Nightcoins.')
    expect(store.pack.readyAt).toBeNull()
    expect(store.pack.uncertain).toBe(true)
    store.disconnect()
  })

  it('keeps repeated pack requests ambiguous despite a duplicate notice', () => {
    const store = useTrackerStore()
    store.connect('HeikoStark')
    const ws = FakeSocket.current
    ws.receive('1', 'HeikoStark', '!pack')
    ws.receive('2', 'nightwolf_ger_bot', 'HeikoStark, du bist gleich dran (Platz 1 in der Warteschlange).')
    vi.advanceTimersByTime(1000)
    ws.receive('3', 'HeikoStark', '!pack')
    ws.receive('4', 'nightwolf_ger_bot', 'HeikoStark, du hast schon ein Pack offen. Es kommt gleich dran.')
    ws.receive('5', 'nightwolf_ger_bot', 'HeikoStark zieht Cutlass Red und bekommt 200 Nightcoins.')
    expect(store.pack.readyAt).toBeNull()
    expect(store.pack.uncertain).toBe(true)
    store.disconnect()
  })

  it('records trash without changing the cooldown or awarding coins', () => {
    const store = useTrackerStore()
    store.connect('Stedofan')
    const ws = FakeSocket.current
    ws.receive('1', 'nightwolf_ger_bot', 'Stedofan zieht Müll aus dem Wasser: Alte Dose. Keine Punkte.')
    expect(store.fish.lastResult).toContain('Alte Dose')
    expect(store.fish.readyAt).toBeNull()
    expect(store.stats.nightcoins).toBe(0)
    expect(store.pack.lastResult).toBeNull()
    store.disconnect()
  })
})
