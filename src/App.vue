<script setup lang="ts">
import { computed, ref } from 'vue'
import { Activity, Coins, Fish, Heart, Hexagon, LayoutDashboard, Package, Radio, Settings, Sparkles } from 'lucide-vue-next'
import { useTrackerStore } from './stores/tracker'

const tracker = useTrackerStore()
const username = ref(tracker.username)
const showSettings = ref(false)
const collectionUsername = computed(() => {
  const name = (tracker.username || username.value).trim().replace(/^@/, '')
  return /^[a-z0-9_]{1,25}$/i.test(name) ? encodeURIComponent(name) : ''
})
const statusText = computed(() => tracker.mode === 'demo' ? 'Demo-Modus' : ({ disconnected: 'Nicht verbunden', connecting: 'Verbinde …', connected: 'Verbunden', reconnecting: 'Verbinde erneut …' })[tracker.status])
const isConnected = computed(() => tracker.status !== 'disconnected')

function remaining(readyAt: number | null) {
  if (readyAt === null) return '--:--:--'
  const seconds = Math.max(0, Math.ceil((readyAt - tracker.now) / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':')
}
function timerState(readyAt: number | null, uncertain: boolean) {
  if (readyAt === null) return 'Warte auf Signal'
  if (uncertain) return 'Geschätzt · nicht bestätigt'
  return readyAt <= tracker.now ? 'Bereit' : 'Cooldown aktiv'
}
function lastSeen(timestamp: number | null) {
  return timestamp === null ? 'Noch kein Eintrag' : new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' }).format(timestamp)
}
function connect() {
  const value = username.value.trim()
  if (value) tracker.connect(value)
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar" aria-label="Hauptnavigation">
      <a class="brand" href="#dashboard" aria-label="ANNT Dashboard">
        <span class="brand-mark" aria-hidden="true"><Hexagon /></span>
        <span><strong>ANNT<span class="brand-dot">.</span></strong><small>NIGHTWOLF TRACKER</small></span>
      </a>
      <div class="nav-caption">ÜBERSICHT</div>
      <nav class="nav-list">
        <a class="nav-item active" href="#dashboard"><LayoutDashboard class="nav-icon" aria-hidden="true" /> Dashboard <span class="nav-current"></span></a>
        <a class="nav-item" href="#fishing"><Fish class="nav-icon" aria-hidden="true" /> Fishing Division</a>
        <a class="nav-item" href="#loot"><Package class="nav-icon" aria-hidden="true" /> Loot Division</a>
        <a class="nav-item" href="#connection"><Radio class="nav-icon" aria-hidden="true" /> Verbindung</a>
      </nav>
      <div class="sidebar-bottom"><Sparkles class="mini-orbit" aria-hidden="true" /><div><strong>Für das Wolfpack.</strong><p>Gebaut für deinen nächsten Einsatz.</p></div></div>
    </aside>

    <div class="workspace" id="dashboard">
      <header class="topbar">
        <div class="breadcrumb"><span>ANNT</span><span class="slash">/</span> Dashboard</div>
        <div class="top-actions"><span class="top-status"><i :class="{ online: tracker.status === 'connected' }"></i>{{ statusText }}</span><button class="icon-button" type="button" aria-label="Einstellungen" :aria-expanded="showSettings" @click="showSettings = !showSettings"><Settings aria-hidden="true" /></button><span class="avatar" aria-hidden="true">W</span></div>
      </header>

      <main class="content">
        <section class="intro"><div><div class="system-label"><span></span> DEIN PERSÖNLICHES COMMAND CENTER</div><h1>Willkommen im <span>Wolfpack.</span></h1><p>Dein Überblick für alles, was im Stream zählt.</p></div><div class="system-tag"><span class="status-dot"></span> SYSTEM ONLINE <span class="tag-divider">/</span> ANNT v1.0</div></section>

        <section v-if="showSettings" class="settings-panel" aria-label="Einstellungen"><div><h2>Einstellungen</h2><p>Lege fest, wie du benachrichtigt werden möchtest.</p></div><label class="toggle-row"><span>Sound</span><input type="checkbox" :checked="tracker.settings.sound" @change="tracker.setSound(($event.target as HTMLInputElement).checked)"></label><label class="toggle-row"><span>Benachrichtigungen</span><input type="checkbox" :checked="tracker.settings.notifications" @change="tracker.setNotifications(($event.target as HTMLInputElement).checked)"></label><button class="text-button" type="button" @click="tracker.resetTimer('fish')">Angel-Timer zurücksetzen</button><button class="text-button" type="button" @click="tracker.resetTimer('pack')">Pack-Timer zurücksetzen</button><button class="text-button" type="button" @click="tracker.reset()">Tracker zurücksetzen</button></section>

        <div class="section-heading"><div><h2>Deine Divisionen</h2><p>Alle Systeme und Cooldowns auf einen Blick.</p></div><span class="section-meta">LIVE-ÜBERSICHT <span>✳</span></span></div>
        <div class="division-grid">
          <section class="division fishing" id="fishing" aria-labelledby="fishing-title"><div class="division-top"><div class="division-icon fish-icon" aria-hidden="true"><Fish /></div><span class="division-index">DIVISION / 01</span><span class="division-badge">FISHING</span></div><h3 id="fishing-title">Fishing Division</h3><p class="division-description">Der nächste große Fang wartet schon.</p><div class="timer-area"><div class="timer-label"><span>ANGEL COOLDOWN</span><span class="timer-state"><i></i>{{ timerState(tracker.fish.readyAt, tracker.fish.uncertain) }}</span></div><div class="timer">{{ remaining(tracker.fish.readyAt) }}</div><div class="timer-units"><span>STUNDEN</span><span>MINUTEN</span><span>SEKUNDEN</span></div><div class="timer-track"><span :class="{ ready: !tracker.fish.uncertain && tracker.fish.readyAt !== null && tracker.fish.readyAt <= tracker.now }"></span></div></div><div class="division-footer"><div><span>LETZTER FANG</span><strong>{{ tracker.fish.lastResult || 'Noch kein Fang' }}</strong><small>{{ lastSeen(tracker.fish.lastAt) }}</small></div><a v-if="collectionUsername" :href="`https://rebot.einfachriggo.com/kanal/nightwolf_ger/angeln/${collectionUsername}`" target="_blank" rel="noopener noreferrer">Zur Sammlung <span aria-hidden="true">↗</span></a><span v-else>Benutzername benötigt</span></div></section>
          <section class="division loot" id="loot" aria-labelledby="loot-title"><div class="division-top"><div class="division-icon loot-icon" aria-hidden="true"><Package /></div><span class="division-index">DIVISION / 02</span><span class="division-badge">LOOT</span></div><h3 id="loot-title">Loot Division</h3><p class="division-description">Deine nächste Karte ist zum Greifen nah.</p><div class="timer-area"><div class="timer-label"><span>PACK COOLDOWN</span><span class="timer-state"><i></i>{{ timerState(tracker.pack.readyAt, tracker.pack.uncertain) }}</span></div><div class="timer">{{ remaining(tracker.pack.readyAt) }}</div><div class="timer-units"><span>STUNDEN</span><span>MINUTEN</span><span>SEKUNDEN</span></div><div class="timer-track"><span :class="{ ready: !tracker.pack.uncertain && tracker.pack.readyAt !== null && tracker.pack.readyAt <= tracker.now }"></span></div></div><div class="division-footer"><div><span>LETZTE KARTE</span><strong>{{ tracker.pack.lastResult || 'Noch keine Karte' }}</strong><small>{{ lastSeen(tracker.pack.lastAt) }}</small></div><a v-if="collectionUsername" :href="`https://rebot.einfachriggo.com/kanal/nightwolf_ger/kartenpacks/${collectionUsername}`" target="_blank" rel="noopener noreferrer">Zur Sammlung <span aria-hidden="true">↗</span></a><span v-else>Benutzername benötigt</span></div></section>
        </div>

        <div class="lower-grid"><section class="mission panel" aria-labelledby="mission-title"><div class="panel-heading"><div><h2 id="mission-title">Mission Control</h2><p>Deine Aktivitäten im Überblick.</p></div><Activity class="panel-symbol" aria-hidden="true" /></div><div class="stats"><div><span class="stat-icon cyan"><Fish aria-hidden="true" /></span><div><span>FÄNGE</span><strong>{{ tracker.stats.fish }}</strong></div></div><div><span class="stat-icon green"><Package aria-hidden="true" /></span><div><span>PACKS</span><strong>{{ tracker.stats.pack }}</strong></div></div><div><span class="stat-icon gold"><Coins aria-hidden="true" /></span><div><span>NIGHTCOINS ERHALTEN</span><strong>{{ tracker.stats.nightcoins }}</strong></div></div></div><div class="mission-foot"><span><i></i> {{ tracker.queue === 'fish' ? 'Angeln: in der Warteschlange' : tracker.queue === 'pack' ? 'Pack: in der Warteschlange' : tracker.queue === 'ambiguous' ? 'In der Warteschlange · Aktion unbekannt' : 'Warteschlangenstatus unbekannt' }}</span><button class="text-button" type="button" @click="tracker.reset()">Zurücksetzen <span aria-hidden="true">↻</span></button></div></section>
          <section class="connection panel" id="connection" aria-labelledby="connection-title"><div class="panel-heading"><div><h2 id="connection-title">Wolfpack Connection</h2><p>Verbinde dich mit dem Stream.</p></div><span class="connection-indicator" :class="{ connected: tracker.status === 'connected' }"><i></i>{{ statusText }}</span></div><form class="connect-form" @submit.prevent="connect"><label for="username">TWITCH BENUTZERNAME</label><div class="input-row"><input id="username" v-model="username" autocomplete="username" placeholder="Dein Twitch-Name" pattern="@?[A-Za-z0-9_]{1,25}" title="1 bis 25 Buchstaben, Zahlen oder Unterstriche" :disabled="isConnected"><button v-if="!isConnected" class="primary-button" type="submit" :disabled="!username.trim()">Verbinden <span aria-hidden="true">→</span></button><button v-else class="secondary-button" type="button" @click="tracker.mode === 'demo' ? tracker.stopDemo() : tracker.disconnect()">Trennen</button></div></form><div class="connection-foot"><span>Kein Stream verfügbar?</span><button class="text-button" type="button" @click="tracker.mode === 'demo' ? tracker.stopDemo() : tracker.startDemo()">{{ tracker.mode === 'demo' ? 'Demo beenden' : 'Demo starten' }} <span aria-hidden="true">↗</span></button></div></section></div>
        <footer class="footer"><span><Sparkles class="footer-mark" aria-hidden="true" /> ANNT <span class="footer-separator">/</span> ABSOLUTELY NECESSARY NIGHTWOLF TRACKER</span><span>MADE FOR THE WOLFPACK <Heart class="heart" aria-hidden="true" /></span></footer>
      </main>
    </div>
  </div>
</template>
