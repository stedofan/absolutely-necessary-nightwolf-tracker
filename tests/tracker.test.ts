import { describe, expect, it } from 'vitest'
import { parseIrcMessage, parseCommand, parseBotReply, associateReply, cooldown, markUncertain, canNotifyReady } from '../src/core/tracker'

describe('IRC parsing and conservative attribution', () => {
  it('parses tagged messages and server-supplied login', () => {
    expect(parseIrcMessage('@id=1 :Alice!a@a PRIVMSG #nightwolf_ger :!fish')).toEqual({ login: 'alice', text: '!fish', id: '1' })
    expect(parseIrcMessage('PRIVMSG #nightwolf_ger :fake')).toBeNull()
  })
  it('accepts exact commands', () => {
    expect(parseCommand('!fish')).toBe('fish')
    expect(parseCommand('!pack')).toBe('pack')
    expect(parseCommand('!fish now')).toBeNull()
  })
  it('parses user-provided bot examples only from trusted login', () => {
    const text = 'Stedofan fängt: Bachforelle, 4,18 kg (Selten) und bekommt 523 Nightcoins. Neu im Sammelbuch · 8/20.'
    expect(parseBotReply('stranger', text)).toBeNull()
    expect(parseBotReply('Nightwolf_Ger_Bot', text)).toEqual({ username: 'stedofan', action: 'fish', kind: 'success', coins: 523, result: 'Bachforelle, 4,18 kg (Selten)' })
    expect(parseBotReply('nightwolf_ger_bot', 'Stedofan zieht Mustang Alpha (Gewöhnlich · Normal · Holo · Grade 9,5) und bekommt 148 Nightcoins. Neu im Sammelbuch · 5/257.')).toEqual({ username: 'stedofan', action: 'pack', kind: 'success', coins: 148, result: 'Mustang Alpha (Gewöhnlich · Normal · Holo · Grade 9,5)' })
  })
  it('parses cooldown and queue without inventing an action', () => {
    expect(parseBotReply('nightwolf_ger_bot', 'Stedofan, du kannst in 17 Minuten wieder spielen.')).toEqual({ username: 'stedofan', action: null, kind: 'cooldown', remaining: 1020000 })
    expect(parseBotReply('nightwolf_ger_bot', 'Stedofan, du kannst in 3 Sekunden wieder spielen.')).toEqual({ username: 'stedofan', action: null, kind: 'cooldown', remaining: 3000 })
    expect(parseBotReply('nightwolf_ger_bot', 'Stedofan, du bist gleich dran (Platz 2 in der Warteschlange).')).toEqual({ username: 'stedofan', action: null, kind: 'queue' })
  })
  it('matches only a unique pending command', () => {
    const pending = [{ username: 'alice', action: 'fish' as const, at: 1000 }, { username: 'alice', action: 'pack' as const, at: 1100 }]
    expect(associateReply(pending, { username: 'alice', action: 'fish', kind: 'success', coins: 0, result: 'fish' }, 2000)).toBe(0)
    expect(associateReply(pending, { username: 'alice', action: null, kind: 'queue' }, 2000)).toBe(-1)
    expect(associateReply(pending, { username: 'alice', action: 'fish', kind: 'success', coins: 0, result: 'fish' }, 32000)).toBe(-1)
  })
  it('keeps unknown cooldown distinct from ready', () => {
    expect(cooldown(null)).toEqual({ lastAt: null, readyAt: null, lastResult: null, uncertain: false })
    expect(cooldown(1000)).toEqual({ lastAt: 1000, readyAt: 1801000, lastResult: null, uncertain: false })
  })
  it('preserves restored timestamps as uncertain and never alerts after unobserved time', () => {
    const restored = markUncertain(cooldown(1000))
    expect(restored.readyAt).toBe(1801000)
    expect(restored.uncertain).toBe(true)
    expect(canNotifyReady(restored, 1801001)).toBe(false)
    expect(canNotifyReady(cooldown(1000), 1801001)).toBe(true)
  })
})
