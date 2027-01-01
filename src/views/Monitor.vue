<script setup lang="ts">
// Vue-stuff
import { useRoute } from 'vue-router'
import { computed, onMounted, onUnmounted, onBeforeMount, ref, provide } from 'vue'
import { useI18n } from 'vue-i18n';
//import { updatePrimaryPalette } from '@primeuix/themes';
// globals and services
import type { Slide, SlideSection } from '@/services/slide_service';
import { settings, settingsFromJSON } from '@/globals/settings'
import { type ParameterChange } from '@/services/parameterstore_service'
import parameterStore from '@/services/parameterstore_service'
import { useWebsocketService } from '@/services/websocket_service'
import { backgroundSlideMonitor } from '@/globals/background';
// import { slides, fetchSlides } from '@/globals/slides'
import { sendModeratorAndHomeMessage } from '@/services/moderator_service'
import { useParameterStore } from '@/services/parameterstore_service';
import '@/assets/main.css'
import { API_BASE_URL } from '@/config'
// components
import SlideView from '@/components/SlideView.vue';

const { t } = useI18n();
const route = useRoute()
const currentId = computed(() => route.params.id)
const currentSlide = ref<Slide | null>(null)

const channelId = `monitor/${currentId.value}/`
const wsUrlMonitor = new URL('/ws/monitor/', API_BASE_URL)
const socketUrl = wsUrlMonitor + `${currentId.value}/`

const wsService = useWebsocketService()

const paramStore = useParameterStore()

let livePresentationActive = ref<Boolean>(false)

// is the monitor ID between 1 and the number of screens?
const activeMonitor = computed(() => {
  const idAsNumber = Number(route.params.id)
  return 1 <= idAsNumber && idAsNumber <= settings.value.number_of_screens
})

function parameterStoreAsJSON() {
  return paramStore.asJSONString.value;
}

provide('parameterStoreAsJSON', parameterStoreAsJSON);


onBeforeMount(() => {
  wsService.connect(channelId, socketUrl)
  wsService.on(channelId, 'message', handleMessage)
  sendModeratorAMonitorRequest(`${currentId.value}`)
})

// important: close the socket when the component is unmounted to avoid memory leaks
onUnmounted(() => {
  wsService.off(channelId, 'message', handleMessage)
  wsService.disconnect(channelId)
})


// -- Parameter Changes --
const parameterChanges = ref<ParameterChange[]>([])
// Subscribe to parameter changes when the component is mounted
onMounted(() => {
  stop = parameterStore.subscribe((c) => parameterChanges.value.push(c))
})
// Function to stop the subscription to parameter changes
let stop: (() => void) | undefined
// Clean up the subscription when the component is unmounted
onUnmounted(() => stop?.())

function updateParticipantParameter(parameter_name: string, value: string) {
  // This is a Dummy for the Monitor view. In the Monitor view the interactive slides
  // for the participant should not appear, but you never know what the user does. 
  // If an interactive slide is displayed and this function is missing the monitor view would crash.
  // However, in the monitor view this function does not have to do anything
}

provide('updateParticipantParameter', updateParticipantParameter);

// The slide to be displayed, which is the currentSlide with the latest parameter changes applied
const displaySlide = computed(() => {
  if (!currentSlide.value) return null
  const lastChange = parameterChanges.value[parameterChanges.value.length - 1]
  const updatedSlide = applyParameterChange(currentSlide.value, lastChange)
  return updatedSlide
})

function getSlideMode(sections: SlideSection[]): string {
  return sections.some(section => section.mode === 'interactive') ? 'interactive' : 'static';
}

function sendModeratorAMonitorRequest(monitorid: string) {
  sendModeratorAndHomeMessage({
    event_type: "request",
    command: "request_from_monitor",
    monitorid: monitorid
  })
}

// Function to apply a parameter change to a slide, returning a new slide object with the updated parameters
function applyParameterChange(slide: Slide, change: ParameterChange | undefined): Slide {
  if (!change) return slide // If no change is provided, return the original slide
  const updatedSections = slide.sections?.map(section => {
    if (section.id !== change.section) return section // If the section ID does not match, return the original section
    const existing = section.parameters?.[change.parameter] // Get the existing parameter value for the section
    const updated = existing && typeof existing === 'object'
      ? { ...existing, default: change.value }
      : change.value
    return {
      ...section,
      parameters: { ...section.parameters, [change.parameter]: updated },
    }
  })
  return { ...slide, sections: updatedSections }
}

function updateSettings(data) {
  settingsFromJSON(data)
}

const handleMessage = (data) => {
  console.debug("got message: ", data)
  try {
    if (data.event_type === 'presentation_start' || data.message) {
      if (1 <= Number(route.params.id) && Number(route.params.id) <= settings.value.number_of_screens) {
        livePresentationActive.value = true
      }
    }

    if (data.event_type === 'presentation_stop' || data.message) {
      if (1 <= Number(route.params.id) && Number(route.params.id) <= settings.value.number_of_screens) {
        livePresentationActive.value = false
      }
    }

    // slide change only affects if the slide to be shown is not currently shown
    if (data.event_type === 'slide_change' || data.message) {
      if (1 <= Number(route.params.id) && Number(route.params.id) <= settings.value.number_of_screens) {
        if (data.slide != "null") {
          if ((currentSlide.value != null && currentSlide.value.id != data.slide.id) || currentSlide.value == null) {
            currentSlide.value = data.slide
          }
        } else {
          currentSlide.value = null
        }
      }
    }

    // slide update only affects if the slide to be updated is currently shown
    if (data.event_type === 'slide_update' || data.message) {
      if (data.slide != "null") {
        if (currentSlide.value != null && currentSlide.value.id == data.slide.id) {
          currentSlide.value = data.slide
        }
      }
    }

    if (data.event_type === 'update' || data.message) {
      if (data.command === 'update_settings' || data.message) {
        updateSettings(data)
      }
      if (data.command === 'update_presentation_state' || data.message) {
        //updateSettings(data)
        livePresentationActive.value = data.presentation.livePresentationActive
        currentSlide.value = data.presentation.slide
      }
    }

  } catch (e) {
    console.error('Error processing WebSocket message:', e)
  }
}
</script>

<template>
  <!-- <div v-if="ready_to_render"> -->
  <div v-if="settings.show_screen_id" class="monitor_ID">
    {{ currentId }}
  </div>
  <div v-if="currentSlide === null" style="position: relative; width: 100vw; height: 100vh; overflow: hidden;">
    <div v-if="!livePresentationActive" class="welcome show-bg-text">
      <div v-if="settings.background_monitor_slide_on_welcome_screens && backgroundSlideMonitor"
        class="background-slide">
        <SlideView :preview="false" :slide="backgroundSlideMonitor" :sections="backgroundSlideMonitor.sections ?? []"
          :background_slide="null" :background_sections="[]" :showframe="false" />
      </div>
      <div class="centered">
        <h2 style="font-size: 2rem;">{{ t('monitor.greeting') }}</h2>
        <!-- Monitor ID is between 1 and the number of screens -->
        <div v-if="activeMonitor">
          <p class="monitor-message">{{ t('monitor.waiting') }}</p>
        </div>
        <!-- Monitor ID is 0 or exceeds the number of screens -->
        <div v-else>
          <p class="monitor-message">{{ t('monitor.invalid') }}</p>
        </div>
      </div>
    </div>
    <div v-else class="welcome show-bg-text">
      <div v-if="backgroundSlideMonitor" class="background-slide">
        <SlideView :preview="false" :slide="backgroundSlideMonitor" :sections="backgroundSlideMonitor.sections ?? []"
          :background_slide="null" :background_sections="[]" :showframe="false" />
      </div>
    </div>
  </div>
  <div v-else style="position: relative; width: 100vw; height: 100vh; overflow: hidden;">
    <!-- Background slide layer (from global settings), if configured -->
    <div v-if="backgroundSlideMonitor" class="background-slide">
      <SlideView :preview="false" :slide="backgroundSlideMonitor" :sections="backgroundSlideMonitor.sections ?? []"
        :background_slide="null" :background_sections="[]" :showframe="false" />
    </div>
    <SlideView class="slide-preview" :preview="false" :slide="displaySlide"
      :sections="displaySlide?.sections ? displaySlide?.sections : []"
      :background_slide="backgroundSlideMonitor ?? null" :background_sections="backgroundSlideMonitor?.sections ?? []"
      :showframe="false" />
  </div>
</template>


<style scoped>
.slideshow {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  min-height: 100vh;
  text-align: center;
}

.monitor_ID {
  /* fixed ignoriert andere Elemente und fixiert es am Bildschirm */
  position: fixed;
  top: 20px;
  left: 20px;

  /*transform: rotateX(10deg); */
  font-size: clamp(3.5rem, 9vw, 8rem);
  font-weight: 600;
  color: white;
  pointer-events: none;
  z-index: 9999;
  /* Hoher z-index, damit es über allem anderen liegt */
  white-space: nowrap;
}

.slide-preview {
  position: relative;
  z-index: 1;
  text-align: left;
  align-self: stretch;
}

.background-slide {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.monitor-message {
  font-size: 150%;
}
</style>