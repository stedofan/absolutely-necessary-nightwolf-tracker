<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Fish, Package, Settings, ChevronDown, ExternalLink } from 'lucide-vue-next'
import { useTrackerStore } from './stores/tracker'

declare const __APP_VERSION__: string
const appVersion = __APP_VERSION__

const tracker = useTrackerStore()
const username = ref(tracker.username)
const showSettings = ref(false)
const skipOnboarding = ref(false)
const timerHeading = ref<HTMLElement | null>(null)
const showOnboarding = computed(() => !tracker.username && tracker.mode !== 'demo' && !skipOnboarding.value)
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
async function connect() {
  const value = username.value.trim()
  if (!value) return
  const wasOnboarding = showOnboarding.value
  tracker.connect(value)
  if (wasOnboarding && tracker.username) {
    await nextTick()
    timerHeading.value?.focus()
  }
}
</script>

<template>
  <div class="shell">
    <header class="header">
      <a class="brand" href="#main"><span class="brand-icon">N</span><span>ANNT<small>Nightwolf Tracker</small></span></a>
      <div class="header-actions"><span class="connection-status"><span class="dot" :class="{ active: tracker.status === 'connected' }"></span>{{ statusText }}</span><button class="settings-button" type="button" aria-label="Einstellungen" :aria-expanded="showSettings" aria-controls="settings" @click="showSettings = !showSettings"><Settings :size="18" aria-hidden="true" /><span>Einstellungen</span></button></div>
    </header>
    <main id="main" class="main">
      <section v-if="showOnboarding" class="onboarding" aria-labelledby="welcome-title">
        <h1 id="welcome-title">Wie heißt du auf Twitch?</h1>
        <p>Gib deinen Benutzernamen ein, um deine Angel- und Kartenpack-Timer zu sehen.</p>
        <form class="onboarding-form" @submit.prevent="connect">
          <label for="onboarding-username">Twitch-Benutzername</label>
          <input id="onboarding-username" v-model="username" autocomplete="username" placeholder="Dein Twitch-Benutzername" pattern="@?[A-Za-z0-9_]{1,25}" title="1 bis 25 Buchstaben, Zahlen oder Unterstriche" required>
          <p class="onboarding-hint">Nur dein Name – kein Passwort und kein Twitch-Login nötig.</p>
          <button class="primary" type="submit">Timer anzeigen</button>
        </form>
        <div class="onboarding-options"><button class="close" type="button" @click="tracker.startDemo()">Demo ausprobieren</button><button class="close" type="button" @click="skipOnboarding = true">Ohne Verbindung ansehen</button></div>
      </section>
      <div v-else class="intro"><h1 ref="timerHeading" tabindex="-1">Deine Timer</h1><p>Alles im Blick, während du den Stream schaust.</p></div>
      <div v-if="!showOnboarding" class="timers">
        <section class="timer-card" aria-labelledby="fish-title">
          <div class="timer-heading">
            <span class="icon fish"><Fish :size="22" aria-hidden="true" /></span>
            <div><h2 id="fish-title">Angeln</h2><p>Fishing Division</p></div>
          </div>
          <div class="time" :aria-label="`Angel-Timer: ${remaining(tracker.fish.readyAt)}`">{{ remaining(tracker.fish.readyAt) }}</div>
          <p class="state" :class="{ ready: !tracker.fish.uncertain && tracker.fish.readyAt !== null && tracker.fish.readyAt <= tracker.now }"><span class="dot"></span>{{ timerState(tracker.fish.readyAt, tracker.fish.uncertain) }}</p>
          <div class="last-result"><span>Letzter Fang</span><strong>{{ tracker.fish.lastResult || 'Noch kein Fang' }}</strong><small v-if="tracker.fish.lastAt">{{ lastSeen(tracker.fish.lastAt) }}</small></div>
          <a v-if="collectionUsername" class="collection" :href="`https://rebot.einfachriggo.com/kanal/nightwolf_ger/angeln/${collectionUsername}`" target="_blank" rel="noopener noreferrer">Fischsammlung ansehen <ExternalLink :size="14" aria-hidden="true" /></a><span v-else class="collection muted">Für die Sammlung Benutzername eingeben</span>
        </section>
        <section class="timer-card" aria-labelledby="pack-title">
          <div class="timer-heading">
            <span class="icon pack"><Package :size="22" aria-hidden="true" /></span>
            <div class="pack-heading"><h2 id="pack-title">Kartenpack</h2></div>
          </div>
          <div class="time" :aria-label="`Pack-Timer: ${remaining(tracker.pack.readyAt)}`">{{ remaining(tracker.pack.readyAt) }}</div>
          <p class="state" :class="{ ready: !tracker.pack.uncertain && tracker.pack.readyAt !== null && tracker.pack.readyAt <= tracker.now }"><span class="dot"></span>{{ timerState(tracker.pack.readyAt, tracker.pack.uncertain) }}</p>
          <div class="last-result"><span>Letzte Karte</span><strong>{{ tracker.pack.lastResult || 'Noch keine Karte' }}</strong><small v-if="tracker.pack.lastAt">{{ lastSeen(tracker.pack.lastAt) }}</small></div>
          <a v-if="collectionUsername" class="collection" :href="`https://rebot.einfachriggo.com/kanal/nightwolf_ger/kartenpacks/${collectionUsername}`" target="_blank" rel="noopener noreferrer">Kartensammlung ansehen <ExternalLink :size="14" aria-hidden="true" /></a><span v-else class="collection muted">Für die Sammlung Benutzername eingeben</span>
        </section>
      </div>
      <section v-if="!showOnboarding" class="connect" aria-labelledby="connect-title"><div><h2 id="connect-title">Mit dem Stream verbinden</h2><p>Nur mitlesen. Kein Twitch-Login nötig.</p><p v-if="tracker.status === 'reconnecting'" role="status">Verbindung unterbrochen. Ein neuer Versuch läuft; du kannst auch trennen und erneut verbinden.</p></div><form class="connect-form" @submit.prevent="connect"><label class="sr-only" for="username">Twitch-Benutzername</label><input id="username" v-model="username" autocomplete="username" placeholder="Dein Twitch-Benutzername" pattern="@?[A-Za-z0-9_]{1,25}" title="1 bis 25 Buchstaben, Zahlen oder Unterstriche" :disabled="isConnected"><button v-if="!isConnected" class="primary" type="submit" :disabled="!username.trim()">Verbinden</button><button v-else class="secondary" type="button" @click="tracker.mode === 'demo' ? tracker.stopDemo() : tracker.disconnect()">Trennen</button></form></section>
      <section v-if="showSettings" id="settings" class="settings-panel" aria-labelledby="settings-title"><div class="panel-title"><h2 id="settings-title">Einstellungen</h2><button class="close" type="button" @click="showSettings = false">Schließen</button></div><div class="settings-grid"><div><h3>Benachrichtigungen</h3><label class="check"><input type="checkbox" :checked="tracker.settings.sound" @change="tracker.setSound(($event.target as HTMLInputElement).checked)"> Sound</label><label class="check"><input type="checkbox" :checked="tracker.settings.notifications" @change="tracker.setNotifications(($event.target as HTMLInputElement).checked)"> Desktop-Benachrichtigungen</label></div><div><h3>Timer zurücksetzen</h3><div class="button-row"><button class="secondary" type="button" @click="tracker.resetTimer('fish')">Angeln</button><button class="secondary" type="button" @click="tracker.resetTimer('pack')">Kartenpack</button><button class="secondary" type="button" @click="tracker.reset()">Alles zurücksetzen</button></div></div><div><h3>Demo</h3><p>Probiere den Tracker mit simulierten Daten aus.</p><button class="secondary" type="button" @click="tracker.mode === 'demo' ? tracker.stopDemo() : tracker.startDemo()">{{ tracker.mode === 'demo' ? 'Demo beenden' : 'Demo starten' }}</button></div></div></section>
      <details class="details"><summary>Aktivität &amp; Warteschlange <ChevronDown :size="17" aria-hidden="true" /></summary><div class="details-content"><div><span>Fänge</span><strong>{{ tracker.stats.fish }}</strong></div><div><span>Packs</span><strong>{{ tracker.stats.pack }}</strong></div><div><span>Nightcoins erhalten</span><strong>{{ tracker.stats.nightcoins }}</strong></div><p>{{ tracker.queue === 'fish' ? 'Angeln: in der Warteschlange' : tracker.queue === 'pack' ? 'Pack: in der Warteschlange' : tracker.queue === 'ambiguous' ? 'In der Warteschlange · Aktion unbekannt' : 'Warteschlangenstatus unbekannt' }}</p></div></details>
      <footer>ANNT <span>·</span> Für die Nightwolf-Community <span>·</span> Version {{ appVersion }}</footer>
    </main>
  </div>
</template>
