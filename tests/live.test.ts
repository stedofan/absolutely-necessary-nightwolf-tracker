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
    expect(store.fish.readyAt).toBe(Date.now() + 1800000)
    expect(store.pack.readyAt).toBe(Date.now() + 1800000)
    expect(store.stats).toEqual({ fish: 1, pack: 1, nightcoins: 300 })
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
