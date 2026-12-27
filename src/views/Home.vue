<script setup lang="ts">
import Card from 'primevue/card'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Checkbox from 'primevue/checkbox'

import { ref, onMounted, onBeforeMount, onUnmounted, computed } from 'vue'
import router from '@/router'
import { useI18n } from 'vue-i18n';
import { settings } from '@/globals/settings'
import { type Event, getEventById } from '@/services/event_service'
import { authorizeModerator } from '@/services/settings_service' // adjust path
import { seatedParticipants } from '@/globals/participants'
import { sendModeratorAndHomeMessage } from '@/services/moderator_service'
import { sendHomeMessage } from '@/services/home_service'
import { avatarUri as buildAvatarUri, makeStyle, type StyleName } from '@/services/avatar_service';
import '@/assets/main.css'
import { useSessionStorage } from '@vueuse/core'
import { useWebsocketService } from '@/services/websocket_service'
import { API_BASE_URL } from '@/config'
import { handleMessage } from '@/services/messaging_service'

const { t } = useI18n();
const event = ref<Event | null>(null)

const selectedRole = ref<string | null>(null)
const pin = ref<any>(null)
const pinError = ref(false)
const selectedMonitors = ref<number[]>([])

const wsService = useWebsocketService()
const channelId = `home/`
const wsUrlHome = new URL('/ws/home/', API_BASE_URL)
const socketUrl = wsUrlHome + ``

const pinOk = useSessionStorage('pin_ok', '0')

const homeClientId = Math.random().toString(36).substring(2, 16)

// Computed Property für "Select All"
const selectAll = computed({
  get() {
    return (
      selectedMonitors.value.length === settings.value.number_of_screens &&
      selectedMonitors.value.length > 0
    );
  },
  set(newVal) {
    if (newVal) {
      selectedMonitors.value = Array.from({ length: settings.value.number_of_screens }, (_, i) => i + 1);
    } else {
      selectedMonitors.value = [];
    }
  },
});

const onMessage = (data: unknown) => {
  handleMessage(data, undefined, homeClientId)
}

onBeforeMount(() => {
  wsService.connect(channelId, socketUrl)
  wsService.on(channelId, 'message', onMessage)
  // request current moderator state from other clients
  sendModeratorAndHomeMessage({
    'event_type': 'request',
    'command': 'request_from_home',
  })
  sendHomeMessage({
    'event_type': 'request',
    'command': 'request_from_home',
    'home_client_id': homeClientId
  })
})

onMounted(() => {
  console.log("Mounted Home.vue")

  if (settings.value.event_id) {
    getEventById(settings.value.event_id).then(response => {
      event.value = response.data;
      console.log("Fetched event details:", response.data);
    }).catch(error => {
      console.error("Error fetching event:", error);
    });
  }
})

// important: close the socket when the component is unmounted to avoid memory leaks
onUnmounted(() => {
  wsService.off(channelId, 'message', onMessage)
  wsService.disconnect(channelId)
})

function avatarUri(seed: string) {
  return buildAvatarUri(makeStyle(settings.value.avatar_style as StyleName), seed);
}

function openMonitorInWindow(i: number) {
  const { href } = router.resolve('/monitor/' + String(i))
  window.open(href, '_blank', 'popup')
}

function openSelectedMonitorsInWindows() {
  let blocked = false
  for (const i of selectedMonitors.value) {
    const { href } = router.resolve('/monitor/' + String(i))
    const win = window.open(href, 'monitor-' + String(i), 'popup')
    if (!win) blocked = true
  }
  if (blocked) {
    alert('Some windows were blocked. Please allow pop-ups for this site.')
  }

  selectedMonitors.value = [];
}

function logout() {
  sessionStorage.removeItem('pin_ok')
  pinOk.value = '0'
  selectedRole.value = null
  pin.value = ''
  router.push('/home')
}

const openParticipantInFullscreen = async (seat) => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
  } catch (err) {
    console.warn('Fullscreen could not have been started:', err);
  }

  router.push('/participant/' + seat)
};


</script>

<template>
  <div class="welcome">

    <Message class="dev-mode-message" v-if="settings.dev_mode" severity="warn">
      <template #default>
        Development Mode is enabled. Authorization is bypassed.
      </template>
      <template #icon>
        <i class="material-symbols-outlined">warning</i>
      </template>
    </Message>

    <h1 v-if="!event" class="welcome-title">{{ $APP_NAME }}</h1>
    <div v-if="event && !selectedRole" class="event-info">
      <p class="event-date">{{ event.date && new Date(event.date).toLocaleDateString() }}</p>
      <h2>{{ event.name }}</h2>

      <p class="event-description">{{ event.description }}</p>
    </div>

    <div class="role_options" v-if="selectedRole === null">


      <Card class="role_option_card " v-if="selectedRole === null"
        @click="selectedRole = 'moderator'; router.push('/moderator')">

        <template #content>
          <div class="role_option_card_content">
            <span class="material-symbols-outlined big-icon">record_voice_over</span>
            <h2>{{ t('moderator.name') }}</h2>
          </div>
        </template>
      </Card>

      <Card class="role_option_card" v-if="selectedRole === null || selectedRole === 'participant'"
        @click="selectedRole = 'participant'">
        <template #content>
          <div class="role_option_card_content">
            <span class="material-symbols-outlined big-icon">person</span>
            <h2>{{ t('participant.name') }}</h2>
          </div>
        </template>
      </Card>

      <Card class="role_option_card" v-if="selectedRole === null || selectedRole === 'monitor'"
        @click="selectedRole = 'monitor'">
        <template #content>
          <div class="role_option_card_content">
            <span class="material-symbols-outlined big-icon">monitor</span>
            <h2>{{ t('monitor.name') }}</h2>
          </div>
        </template>
      </Card>
    </div>

    <Button class="home-btn" v-if="selectedRole !== null" @click="selectedRole = null">
      <i class="material-symbols-outlined">home</i>
    </Button>

    <!-- Participant Menu -->
    <div v-if="selectedRole !== null && selectedRole === 'participant'">
      <p style="text-align: center;">{{ t('participant.who_are_you') }}</p>
      <div class="participant-select-container">
        <div v-for="participant in seatedParticipants" :key="participant.seat" class="participant-option"
          @click="openParticipantInFullscreen(participant.seat)">
          <img :src="avatarUri(participant.name)" width="88" height="88" />
          <span>{{ participant.name }}</span>
        </div>
      </div>
    </div>

    <!-- Monitor Menu  -->
    <div v-if="selectedRole !== null && selectedRole === 'monitor'">

      <!-- <p style="display: flex; flex-direction: column; align-items: center; gap: 0.5rem;">
        <i class="material-symbols-outlined">screenshot_monitor</i>
      </p> -->



      <div class="monitor-select-wrapper">
        <h1>{{ t('open_monitor') }}</h1>
        <!-- <div class="monitor-select-container"> -->
        <div>

          <div v-for="i in settings.number_of_screens">
            <div style="display: flex; flex-direction: row; align-items: center; gap: var(--space-small);">
              <Checkbox v-model="selectedMonitors" :value="i" />
              <span class=" material-symbols-outlined ">monitor</span>
              <span style="align-self: center;">Monitor {{ i }}</span>
            </div>
          </div>

          <div style="display: flex; flex-direction: row; align-items: center; gap: var(--space-small);">
            <Checkbox v-model="selectAll" input-id="select_all" binary />
            <span class=" material-symbols-outlined ">monitor</span> ...
            <span class=" material-symbols-outlined ">monitor</span>
            <span style="align-self: center;">{{ t('select_all') }}</span>
          </div>
        </div>

      </div>

      <div
        style="display: flex; flex-direction: row; gap: var(--space-medium); justify-content: center; margin-top: var(--space-medium);">
        <Button label="Open selected in new window" @click="openSelectedMonitorsInWindows()">
          <template #icon>
            <i class="material-symbols-outlined">open_in_new</i>
          </template>
        </Button>

        <!--        <Button label="Open all in new window" @click="openAllMonitorsInWindows()">
          <template #icon>
            <i class="material-symbols-outlined">move_group</i>
          </template>
        </Button> -->
      </div>


    </div>

  </div>


</template>


<style scoped>
.dev-mode-message {
  position: absolute;
  top: 1rem;
  right: 1rem;
  z-index: 1000;
}

.welcome-title {
  font-size: 3rem;
  color: var(--p-primary-50);
  text-shadow: var(--shadow-medium);
  margin-bottom: var(--space-large);
  text-align: center;

  font-family: 'Gill Sans', 'Gill Sans MT', Calibri, 'Trebuchet MS', sans-serif;
}

.participant-select-container {
  display: flex;
  flex-direction: row;
  gap: var(--space-large);
  flex-wrap: wrap;
  justify-content: center;
  max-width: 500px;
  overflow-y: auto;
  max-height: 500px;
  padding: var(--space-medium);
}

.participant-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-medium);
  font-weight: bold;
}

.participant-option img {
  border-radius: 50%;
  border: 3px solid var(--p-primary-200);
  box-shadow: var(--shadow-light);
}

.participant-option:hover {
  cursor: pointer;
  transform: scale(1.05);
  transition: transform 0.2s ease-in-out;
  box-shadow: var(--shadow-medium);

}

.home-btn {
  position: absolute;
  top: 1rem;
  left: 1rem;
}



.event-info {
  text-align: center;
  color: var(--p-primary-50);
  margin-bottom: 2rem;

  h2 {
    font-size: 2rem;
  }

  .event-description {
    font-size: var(--fs-medium);
    color: var(--p-primary-200);
    max-width: 600px;
  }

  .event-date {
    font-size: var(--fs-large);
    color: var(--p-primary-200);
  }
}

.role_options {
  display: flex;
  flex-direction: row;
  gap: 2rem;
}

.role_option_card {

  background: rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  box-shadow: 0 4px 30px rgba(0, 0, 0, 0.1);
  backdrop-filter: blur(4.3px);
  -webkit-backdrop-filter: blur(4.3px);

  border: 1px solid rgba(255, 255, 255, 0.31);
  width: 20rem;
  height: 15rem;
  transition: transform 0.25s ease, box-shadow 0.25s ease;

  color: var(--p-primary-50);
}

:deep(.p-card-body) {
  padding: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

:deep(.p-card-content) {
  padding: 0;
  height: 100%;
  flex: 1;
}

.role_option_card_content {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  flex: 1;
}

.role_option_card:hover {
  transform: scale(1.05);
  cursor: pointer;
}

.big-icon {
  font-size: 4rem;
}

.monitor_select_label {
  font-size: 1.2rem !important;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: white !important;
}


.monitor-select {
  padding: var(--space-medium);
  border-radius: var(--br-medium);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  gap: var(--space-small);
}

.monitor-select-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-medium);
  margin-bottom: var(--space-large);
}

.monitor-select-container {
  display: flex;
  flex-direction: row;
  gap: var(--space-medium);
  flex-wrap: wrap;
  max-width: 550px;
  overflow-y: auto;
  max-height: 550px;
  padding: var(--space-medium);
}

.monitor-checkbox {
  width: 100%;
  display: flex;
  flex-direction: row;
  align-items: left;
  margin-bottom: var(--space-small);
}

.monitor-action {
  display: flex;
  flex-direction: row;
  gap: var(--space-small);
}

.monitor-action :deep(.p-button) {
  color: var(--text);
}
</style>