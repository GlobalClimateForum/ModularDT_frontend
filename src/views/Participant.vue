<script lang="ts" setup>
// Vue-stuff
import { ref, computed, onMounted, onUnmounted, provide, type ComputedRef } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n';
import { updatePrimaryPalette } from '@primeuix/themes';
// globals and services
import { settings, settingsFromJSON } from '@/globals/settings'
import { useWebsocketService } from '@/services/websocket_service'
import '@/assets/main.css'
import { API_BASE_URL } from '@/config'
import { participants, updateParticipantsByID } from '@/globals/participants'
import { type Participant } from '@/services/participant_service'
import type { Slide } from "@/services/slide_service"
import { sendModeratorAndHomeMessage } from "@/services/moderator_service";
import { backgroundSlideParticipant } from '@/globals/background';
// components
import SlideView from '@/components/SlideView.vue'
import SlideLink from '@/components/SlideLink.vue'


const route = useRoute()
const currentId = computed(() => route.params.id)
const { t } = useI18n();
const wsService = useWebsocketService()

const channelId = `participant/${currentId.value}/`
const wsUrlParticipant = new URL('/ws/participant/', API_BASE_URL)
const socketUrl = wsUrlParticipant + `${currentId.value}/`

const myParticipant: ComputedRef<Participant | undefined> = computed<Participant | undefined>(() => {
  const participantFound = participants.value.find((p) => p.seat === Number(Array.isArray(currentId.value) ? currentId.value[0] : currentId.value));
  return participantFound
})

const myParticipantName: ComputedRef<string> = computed<string>(() => {
  return myParticipant.value?.name ?? ""
})
provide('myParticipantName', myParticipantName);

const activeParticipant: ComputedRef<boolean> = computed<boolean>(() => {
  return myParticipant.value ? true : false
})
const slideshowActive = ref<Boolean>(false)
const mySlideshow = ref<Slide[] | null>(null);
const myCurrentSlide = ref<Slide | null>(null);
let currentSlideIndex = -1
let mySlideshowId = -1

let stop: (() => void) | undefined

onMounted(async () => {
  //stop = parameterStore.subscribe((c) => parameterChanges.value.push(c))
  wsService.connect(channelId, socketUrl)
  wsService.on(channelId, 'message', handleMessage)
  window.addEventListener('keydown', handleKeyDown)
  sendModeratorAParticipantRequest(`${currentId.value}`)
})

onUnmounted(() => {
  wsService.off(channelId, 'message', handleMessage)
  wsService.disconnect(channelId)
  window.removeEventListener('keydown', handleKeyDown)
})

function updateParticipantParameter(parameter_name: string, value: string) {
  sendModeratorAndHomeMessage({
    event_type: "update",
    command: "update_participant_parameter",
    participant: `${currentId.value}`,
    parameter_name: parameter_name,
    value: value
  })
}

provide('updateParticipantParameter', updateParticipantParameter);

function participantSlideLinkHandler(href: string, event: Event) {
  console.log('Handler für Link:', href);
  const index = mySlideshow.value?.findIndex(slide => slide.name === href)
  if ((index) && (mySlideshow.value)) {
    currentSlideIndex = index
    myCurrentSlide.value = mySlideshow.value[currentSlideIndex]
  }
  event.preventDefault()
}

provide('slideLinkClickHandler', participantSlideLinkHandler)
provide('SlideLink', SlideLink)

function sendModeratorAParticipantRequest(participantid: string) {
  sendModeratorAndHomeMessage({
    event_type: "request",
    command: "request_from_praticipant",
    participantid: participantid
  })
}

function updateSettings(data) {
  settingsFromJSON(data)
}

const handleMessage = async (data) => {
  console.log("got message: ", data)
  try {
    if (data.event_type === 'start_slideshow' || data.message) {
      slideshowActive.value = true
      mySlideshow.value = data.slides
      if ((mySlideshow.value) && (mySlideshow.value.length > 0)) {
        myCurrentSlide.value = mySlideshow.value[0]
        currentSlideIndex = 0
        mySlideshowId = data.slideshow_id
      }
    }
    if (data.event_type === 'stop' || data.message) {
      if (data.command === 'stop_slideshow') {
        slideshowActive.value = false
        myCurrentSlide.value = null
        currentSlideIndex = -1
        mySlideshowId = -1
      }
    }
    if (data.event_type === 'update' || data.message) {
      if (data.command === 'update_settings') {
        updateSettings(data)
      }
      if (data.command === 'update_participant') {
        await updateParticipantsByID(data.participantid)
        if (!activeParticipant.value) {
          slideshowActive.value = false
          myCurrentSlide.value = null
          currentSlideIndex = -1
          mySlideshowId = -1
        }
      }
      if (data.command === 'update_slide') {
        updateSlide(data.slide as Slide)
      }
    }
  } catch (e) {
    console.error('Error processing WebSocket message:', e)
  }
}

function updateSlide(slide: Slide) {
  if (!mySlideshow.value) { return }
  const slideIndex = mySlideshow.value.findIndex(s => s.id === slide.id);
  if (slideIndex !== -1) {
    mySlideshow.value[slideIndex] = slide;
    if (slideIndex === currentSlideIndex) {
      myCurrentSlide.value = mySlideshow.value[currentSlideIndex];
    }
  }
}

function nextSlide() {
  if ((mySlideshow.value) && (currentSlideIndex < mySlideshow.value.length - 1)) {
    currentSlideIndex++;
    myCurrentSlide.value = mySlideshow.value[currentSlideIndex];
    sendModeratorAndHomeMessage({
      event_type: "update",
      command: "update_participant_slideshow",
      sender: `${currentId.value}`,
      slideshow_id: mySlideshowId,
      current_slide_index: currentSlideIndex
    });
  }
}

function previousSlide() {
  if ((mySlideshow.value) && (currentSlideIndex > 0)) {
    currentSlideIndex--;
    myCurrentSlide.value = mySlideshow.value[currentSlideIndex];
    sendModeratorAndHomeMessage({
      event_type: "update",
      command: "update_participant_slideshow",
      sender: `${currentId.value}`,
      slideshow_id: mySlideshowId,
      current_slide_index: currentSlideIndex
    });
  }
}



// 1. keyboard-control
const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'ArrowRight') nextSlide();
  if (event.key === 'ArrowLeft') previousSlide();
};

// 2. touch-control
let touchStartX = 0;
let touchEndX = 0;
const minSwipeDistance = 50; // minimal pixel-distance for interpretation as "swipe"

const handleTouchStart = (event: TouchEvent) => {
  touchStartX = event.changedTouches[0].screenX;
};

const handleTouchEnd = (event: TouchEvent) => {
  touchEndX = event.changedTouches[0].screenX;
  handleSwipe();
};

const handleSwipe = () => {
  const distance = touchEndX - touchStartX;

  // Wenn von rechts nach links gewischt wird (Abstand negativ) -> Nächstes Item
  if (distance < -minSwipeDistance) {
    nextSlide();
  }
  // Wenn von links nach rechts gewischt wird (Abstand positiv) -> Vorheriges Item
  if (distance > minSwipeDistance) {
    previousSlide();
  }
};
</script>

<template>
  <div v-if="(slideshowActive)" class="slideshow-container" @touchstart="handleTouchStart" @touchend="handleTouchEnd">
    <!-- Background slide layer (from global settings), if configured -->
    <div v-if="backgroundSlideParticipant" class="background-slide">
      <SlideView :preview="false" :slide="backgroundSlideParticipant" :showframe="false"
        :sections="backgroundSlideParticipant.sections ?? []" />
    </div>
    <SlideView :preview="false" :slide="myCurrentSlide" :showframe="false"
      :sections="myCurrentSlide?.sections ? myCurrentSlide?.sections : []" class="slide-preview" />
    <div class="controls">
      <button v-if="currentSlideIndex > 0" class="nav-btn prev" @click="previousSlide">◀</button>
      <button v-if="mySlideshow && currentSlideIndex < mySlideshow.length - 1" class="nav-btn next"
        @click="nextSlide">▶</button>
    </div>
  </div>
  <div v-else>
    <div v-if="settings.background_participant_slide_on_welcome_screens && backgroundSlideParticipant"
      class="background-slide">
      <SlideView :preview="false" :slide="backgroundSlideParticipant" :showframe="false"
        :sections="backgroundSlideParticipant.sections ?? []" />
    </div>
    <div class="welcome show-bg-text">
    </div>
    <div class="centered">
      <h2 style="font-size: 2rem;">{{ t('participant.greeting') }} {{ myParticipantName }}</h2>
      <!-- Monitor ID is between 1 and the number of screens -->
      <div v-if="activeParticipant">
        <p>{{ t('participant.waiting') }}</p>
      </div>
      <!-- Monitor ID is 0 or exceeds the number of screens -->
      <div v-else>
        <p>{{ t('participant.invalid') }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.slideshow-container {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  user-select: none;
  /* prevent marking text when swiping */
  touch-action: pan-y;
}

/* Common styles for both buttons (centered in the middle) */
.nav-btn {
  position: absolute;
  top: 50%;
  /* Schiebt die Oberkante des Buttons in die exakte Bildschirmmitte */
  transform: translateY(-50%);
  /* Zieht den Button um die eigene halbe Höhe hoch -> perfekt zentriert */
  z-index: 10;
  /* Stellt sicher, dass die Buttons über dem Inhalt liegen */

  /* nice design (optional) */
  padding: 16px;
  font-size: 24px;
  background-color: rgba(255, 255, 255, 0.7);
  border: none;
  border-radius: 50%;
  cursor: pointer;
  transition: background-color 0.2s;
}

.nav-btn:hover:not(:disabled) {
  background-color: rgba(255, 255, 255, 0.9);
}

.nav-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.slide-preview {
  position: relative;
  z-index: 1;
}

.background-slide {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.prev {
  left: 20px;
  /* Abstand zum linken Rand */
}

.next {
  right: 20px;
  /* Abstand zum rechten Rand */
}

.bg_image {
  position: fixed;
  top: 0;
  left: 0;

  /* Preserve aspet ratio */
  min-width: 100%;
  min-height: 100%;
}
</style>