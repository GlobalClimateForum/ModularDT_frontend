<script setup lang="ts">
// Vue-stuff
import { onMounted, onUnmounted, onBeforeMount, ref, computed, Transition, provide, watch } from 'vue';
import Splitter from 'primevue/splitter';
import SplitterPanel from 'primevue/splitterpanel';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import router from '@/router';
import Badge from 'primevue/badge';
import { useI18n } from 'vue-i18n';
// globals and services
import type { Slide } from "@/services/slide_service"
import type { Scene } from "@/services/scene_service"
import { presentations } from '@/globals/presentations';
import { settings, settingsFromJSON } from '@/globals/settings'
import { updateLiveParticipantsSlideshows, liveParticipantsSlideshows, updateSlideInLiveParticipantsSlideshows, liveParticipantsSlideshowsFromJSON } from '@/globals/live_participant_slideshows';
import { startSlideshow } from "@/services/slideshow_service";
import { updateParticipantParameters } from '@/globals/participant_parameters';
import { liveSlidesActive, useWhatYouSeeOnMonitors, livePresentationState, updateLiveSlideById, currentPresentation } from '@/globals/live_presentation';
import { gotoScene, startPresentation, stopPresentation, removeLiveSlideById } from '@/globals/live_presentation';
import { putLiveSlide, removeLiveSlide, removeAllLiveSlides } from '@/globals/live_presentation';
import { useWebsocketService } from '@/services/websocket_service'
import { sendMonitorMessage, sendMonitorsMessage } from "@/services/monitor_service"
import { sendParticipantsMessage } from "@/services/participant_service";
import { sendModeratorMessage } from '@/services/moderator_service'
import { sendHomeMessage } from '@/services/home_service'
import { slideshows } from '@/globals/slideshows';
import { useParameterStore } from '@/services/parameterstore_service';
import { API_BASE_URL } from '@/config'
import { scenes, updateSceneByID, selectedSceneInSceneManager, selectedSceneInSceneShowEditor, removeSlideFromScenesById, getSceneById } from '@/globals/scenes'
import { slides, updateSlideByID, selectedSlideInSlideManager, selectedSlideInLiveSlides, selectedSlideInSceneEditor, selectedSlideInParticipantSlideshow, getSlideById } from '@/globals/slides'
import { participants, seatedParticipants, updateParticipantsByID } from '@/globals/participants'
import { updateStateForModerator, updateStateForHome, stateAsJSON } from '@/globals/global_state';
import '@/assets/main.css'
// components
import SlideManager from '@/components/SlideManager.vue';
import ParticipantsManager from '@/components/ParticipantsManager.vue';
import SlideEditor from '@/components/SlideEditor.vue';
import SceneEditor from '@/components/SceneEditor.vue';
import SceneManager from '@/components/SceneManager.vue';
import SceneShowEditor from '@/components/SceneShowEditor.vue';
import GlobalSettings from '@/components/GlobalSettings.vue';
import PresentationControl from '@/components/SceneShowControl.vue';
import LiveSlides from '@/components/LiveSlides.vue';
import ContentServerStatus from '@/components/ContentServerStatus.vue';
import BackendServerStatus from '@/components/BackendServerStatus.vue';
import LivePariticipants from '@/components/LiveParticipants.vue';
import LiveParameters from '@/components/LiveParameters.vue';
import ParticipantSlideshow from '@/components/ParticipantSlideshow.vue';
import SlideLink from '@/components/SlideLink.vue'
import LivePolling from '@/components/LivePolling.vue';
import { collectAllExistingTags, existingTags } from '@/globals/tags';
import { addTagTo } from '@/generics/addTagToItem';
import { removeTagFromItem } from '@/generics/removeTagFromItem';
import { setGlobalParametersFromJSON } from '@/globals/global_parameters';



const { t } = useI18n();
const wsService = useWebsocketService()

const whatYouSeeOnMonitors = useWhatYouSeeOnMonitors()

const channelId = `moderator/`
const wsUrlMonitor = new URL('/ws/moderator/', API_BASE_URL)
const socketUrl = wsUrlMonitor + ``

const paramStore = useParameterStore()

const currentDashboard = ref<'slides' | 'slidecreate' | 'liveslides' | 'scenes' | 'scenecreate' | 'sceneshow' | 'live' | 'scenecreate' | 'globalsettings' | 'participants' | 'participants_slides' | 'live_participants' | 'parameterchanges' | 'live_parameters' | 'live_polling'>('slides');
const currentSlide = ref<Slide | null>(null);
const currentScene = ref<Scene | null>(null);

const moderator_client_id = Math.random().toString(36).substring(2, 16)

const dashboardViews = {
  slides: SlideManager,
  slidecreate: SlideEditor,
  liveslides: LiveSlides,
  scenes: SceneManager,
  scenecreate: SceneEditor,
  sceneshow: SceneShowEditor,
  live: PresentationControl,
  globalsettings: GlobalSettings,
  participants: ParticipantsManager,
  participants_slides: ParticipantSlideshow,
  live_participants: LivePariticipants,
  live_parameters: LiveParameters,
  live_polling: LivePolling
  //parameterchanges: ParameterChanges
}

const currentView = computed(() => dashboardViews[currentDashboard.value])

const viewProps = computed(() => {
  switch (currentDashboard.value) {
    case 'slidecreate': return { slide: currentSlide.value };
    case 'scenecreate': return { nMonitors: 4, inp_scene: currentScene.value };
    default: return {};
  }
});

const items = computed(() => [
  {
    label: t('moderator.nav.live'),
    items: [
      {
        key: 'liveslides',
        label: t('moderator.nav.slides'),
        materialIcon: 'live_tv',
        command: () => { currentDashboard.value = 'liveslides'; }
      },
      {
        key: 'live',
        label: t('moderator.nav.sceneshow'),
        materialIcon: 'live_tv',
        command: () => { currentDashboard.value = 'live'; }
      },
      {
        key: 'liveparticipants',
        label: t('moderator.nav.participants'),
        materialIcon: 'tune',
        command: () => { currentDashboard.value = 'live_participants'; }
      },
      {
        key: 'liveparameters',
        label: t('moderator.nav.parameters'),
        materialIcon: 'tune',
        command: () => { currentDashboard.value = 'live_parameters'; }
      },
      {
        key: 'livepolling',
        label: "Live-polling",
        materialIcon: 'tune',
        command: () => { currentDashboard.value = 'live_polling'; }
      }
    ],
  },
  {
    label: t('moderator.nav.scenes'),
    items: [
      {
        key: 'scenes',
        label: t('moderator.nav.overview'),
        materialIcon: 'theaters',
        command: () => { currentDashboard.value = 'scenes'; }
      },
      {
        key: 'scenecreate',
        label: t('moderator.nav.editor'),
        materialIcon: 'slide_library',
        command: () => {
          currentScene.value = null;
          currentDashboard.value = 'scenecreate';
        }
      },
      {
        key: 'sceneshow',
        label: t('moderator.nav.sceneshow'),
        materialIcon: 'movie',
        command: () => {
          currentScene.value = null;
          currentDashboard.value = 'sceneshow';
        }
      },
    ],
  },
  {
    label: t('moderator.nav.slides'),
    items: [
      {
        key: 'slides',
        label: t('moderator.nav.overview'),
        materialIcon: "filter",
        command: () => { currentDashboard.value = 'slides'; }
      },
      {
        key: 'slidecreate',
        label: t('moderator.nav.editor'),
        materialIcon: 'code',
        command: () => { currentDashboard.value = 'slidecreate'; }
      },
    ],
  },
  {
    label: t('moderator.nav.participants'),
    items: [
      {
        key: 'participants',
        label: t('moderator.nav.overview'),
        materialIcon: "group",
        command: () => { currentDashboard.value = 'participants'; }
      },
      {
        key: 'participants_slides',
        label: t('moderator.nav.participants_slideshow'),
        materialIcon: "live_tv",
        command: () => { currentDashboard.value = 'participants_slides'; }
      },
    ],
  },
  {
    label: t('moderator.nav.settings'),
    items: [
      {
        key: 'globalsettings',
        label: t('moderator.nav.settings'),
        materialIcon: "settings",
        command: () => { currentDashboard.value = 'globalsettings'; }
      },
    ],
  },
]);

onBeforeMount(() => {
  wsService.connect(channelId, socketUrl)
  wsService.on(channelId, 'message', handleMessage)
  // request current moderator state from other clients
  sendModeratorMessage({
    'event_type': 'request',
    'command': 'request_from_moderator',
    'moderator_client_id': moderator_client_id
  })
  sendHomeMessage({
    'event_type': 'request',
    'command': 'request_from_moderator'
  })
  updateDataForMonitors();
})

onMounted(() => {
  currentDashboard.value = 'slides';
});

// important: close the socket when the component is unmounted to avoid memory leaks
onUnmounted(() => {
  wsService.off(channelId, 'message', handleMessage)
  wsService.disconnect(channelId)
})

const handleMessage = async (data) => {
  console.log("message: ", data)
  try {

    /*if (data.event_type === 'update_participant_parameter' || data.message) {
      updateParticipantParameters(data.parameter_name, data.participant, data.value)
    }*/

    if (data.event_type === 'update' || data.message) {
      if (data.command === 'update_participant_slideshow') {
        updateLiveParticipantsSlideshows({
          participant_seat: Number(data.sender),
          slideshow_id: data.slideshow_id,
          current_slide_index: data.current_slide_index
        });
      }
      if (data.command === 'update_participant_parameter') {
        updateParticipantParameters(data.parameter_name, data.participant, data.value)
      }
      if (data.command === 'update_moderator_state') {
        updateState(data)
      }
      if (data.command === 'update_scene') {
        await updateSceneByID(data.sceneid)
        if (selectedSceneInSceneManager.value?.id === data.sceneid) {
          selectedSceneInSceneManager.value = getSceneById(data.sceneid) ?? null
        }
        if (selectedSceneInSceneShowEditor.value?.id === data.sceneid) {
          selectedSceneInSceneShowEditor.value = getSceneById(data.sceneid) ?? null
        }
      }
      if (data.command === 'update_slide') {
        await updateSlideByID(data.slideid)
        updateLiveSlideById(data.slideid)
        updateSlideInLiveParticipantsSlideshows(getSlideById(data.slideid))
      }
      if (data.command === 'update_sceneshow') {
        gotoScene(data.scene)
      }
      if (data.command === 'update_liveslides') {
        putLiveSlide(data.monitorid, data.slide)
      }
      if (data.command === 'update_settings') {
        settingsFromJSON(data)
        updateDataForMonitors()
        updateDataForParticipants()
        updateStateForHome()
      }
      if (data.command === 'update_participant') {
        updateParticipantsByID(data.participantid)
      }
      if (data.command === 'update_global_parameters') {
        setGlobalParametersFromJSON(data)
      }
    }

    if (data.event_type === 'delete' || data.message) {
      if (data.command === 'delete_scene') {
        scenes.value = scenes.value.filter(s => s.id !== data.sceneid);
        if (selectedSceneInSceneManager.value?.id === data.sceneid) {
          selectedSceneInSceneManager.value = null;
        }
        if (selectedSceneInSceneShowEditor.value?.id === data.sceneid) {
          selectedSceneInSceneShowEditor.value = null;
        }
        existingTags.value = collectAllExistingTags()
      }
      if (data.command === 'delete_slide') {
        slides.value = slides.value.filter(s => s.id !== data.slideid);
        if (selectedSlideInSlideManager.value?.id === data.slideid) {
          selectedSlideInSlideManager.value = null;
        }
        if (selectedSlideInLiveSlides.value?.id === data.slideid) {
          selectedSlideInLiveSlides.value = null;
        }
        if (selectedSlideInSceneEditor.value?.id === data.slideid) {
          selectedSlideInSceneEditor.value = null;
        }
        if (selectedSlideInParticipantSlideshow.value?.id === data.slideid) {
          selectedSlideInParticipantSlideshow.value = null;
        }
        removeSlideFromScenesById(data.slideid)
        removeLiveSlideById(data.slideid)
        updateDataForMonitors()
        existingTags.value = collectAllExistingTags()
      }
      if (data.command === 'delete_participant') {
        participants.value = participants.value.filter(p => p.id !== data.participantid);
      }
    }

    if (data.event_type === 'remove' || data.message) {
      if (data.command === 'remove_liveslide') {
        if (data.slide_index === 'all') {
          removeAllLiveSlides()
        } else {
          removeLiveSlide(data.slide_index)
        }
      } else if (data.command === 'remove_tag_from_slide') {
        removeTagFromItem(slides, data.slideid, data.tag)
        existingTags.value = collectAllExistingTags()
      } else if (data.command === 'remove_tag_from_scene') {
        removeTagFromItem(scenes, data.sceneid, data.tag)
        existingTags.value = collectAllExistingTags()
      }
    }

    if (data.event_type === 'add' || data.message) {
      if (data.command === 'add_scene') {
        updateSceneByID(data.sceneid)
      } else if (data.command === 'add_slide') {
        updateSlideByID(data.slideid)
      } else if (data.command === 'add_participant') {
        updateParticipantsByID(data.participantid)
      } else if (data.command === 'add_tag_to_scene') {
        addTagTo(scenes, data.sceneid, data.tag)
        addTag(data.tag)
      } else if (data.command === 'add_tag_to_slide') {
        addTagTo(slides, data.slideid, data.tag)
        addTag(data.tag)
      }
    }

    if (data.event_type === 'request' || data.message) {
      if (data.command === 'request_from_praticipant') {
        updateDataForParticipant(data.participantid)
      }
      if (data.command === 'request_from_monitor') {
        updateDataForMonitor(data.monitorid)
      }
      if (data.command === 'request_from_moderator') {
        if (data.moderator_client_id != moderator_client_id) {
          //console.log("send modertor status from ", moderator_client_id, " to ", data.moderator_client_id)
          updateStateForModerator()
        }
      }
      if (data.command === 'request_from_home') {
        updateStateForHome()
      }
    }

    if (data.event_type === 'start' || data.message) {
      if (data.command === 'start_scenceshow') {
        startPresentation(data.presentationid)
      }
    }

    if (data.event_type === 'stop' || data.message) {
      if (data.command === 'stop_sceneshow') {
        stopPresentation();
        livePresentationState.value.current_scene = 1;
      }
    }
  } catch (e) {
    console.error('Error processing WebSocket message:', e)
  }
}

function updateParticipantParameter(parameter_name: string, value: string) {
  // This is a Dummy for the Moderator view. In the slide preview the interactive slides
  // for the participant are also rendered. If this function is missing the preview would crash.
  // However, in the moderator view this function does not have to do anything
}

provide('updateParticipantParameter', updateParticipantParameter);
provide('SlideLink', SlideLink)

function parameterStoreAsJSON() {
  return paramStore.asJSONString.value;
}

provide('parameterStoreAsJSON', parameterStoreAsJSON);

// 
function updateDataForMonitor(monitorid: string) {
  sendMonitorMessage(Number(monitorid), {
    'event_type': 'data_update',
    'presentation': {
      'livePresentationActive': livePresentationState.value.active,
      'liveSlidesActive': liveSlidesActive.value,
      'slide': whatYouSeeOnMonitors.value[Number(monitorid) - 1]
    }
  })
}

function updateDataForMonitors() {
  sendMonitorsMessage({
    'event_type': 'update_settings',
    'settings': {
      'number_of_screens': settings.value.number_of_screens,
      'show_screen_id': settings.value.show_screen_id,
      'palette': settings.value.palette,
      'background_monitor_slide': settings.value.background_monitor_slide,
      'background_monitor_slide_on_welcome_screens': settings.value.background_monitor_slide_on_welcome_screens
    }
  })
  for (let i = 1; i <= settings.value.number_of_screens; ++i) {
    updateDataForMonitor(i.toString())
  }
}

function updateDataForParticipant(participantseat: string) {
  //console.log(liveParticipantsSlideshow.value)
  const filteredResult = liveParticipantsSlideshows.value.find((p) => p.participant_seat === Number(participantseat));
  if (filteredResult) {
    const slideshow = slideshows.value.find((s) => s.id === filteredResult.slideshow_id);
    if (slideshow) {
      startSlideshow(slideshow, Number(participantseat));
    }
  }
}

function updateDataForParticipants() {
  sendParticipantsMessage({
    'event_type': 'update',
    'command': 'update_settings',
    ...stateAsJSON()
  })
  for (let participant of seatedParticipants.value) {
    if (participant.seat !== null) {
      updateDataForParticipant(participant.seat.toString())
    }
  }
}

function updateState(data) {
  settingsFromJSON(data)
  liveParticipantsSlideshowsFromJSON(data)
  livePresentationState.value.active = data.presentation.livePresentationActive
  livePresentationState.value.presentation = data.presentation.livePresentation
  if (livePresentationState.value.active) {
    startPresentation(data.presentation.livePresentation, data.presentation.current_scene)
  }
}

function addTag(tagToAdd: string) {
  const tagIndex = existingTags.value.findIndex(tag => tag.toLowerCase() === tagToAdd.toLowerCase());
  if (tagIndex === -1) {
    existingTags.value.push(tagToAdd);
  }
}

function handleSlideEdit(slide: Slide) {
  currentSlide.value = slide
  currentDashboard.value = 'slidecreate';
}

function handleSceneEdit(scene: Scene) {
  currentScene.value = scene
  currentDashboard.value = 'scenecreate';
}

function handleLiveSwitch() {
  currentDashboard.value = 'live'
}

function handleScenes() {
  currentDashboard.value = 'scenes'
}

function handleLiveparticipants() {
  currentDashboard.value = 'live_participants'
}

watch(() => currentView.value, (newView, oldView) => {
  if (oldView === dashboardViews.slidecreate) currentSlide.value = null
})
</script>

<template>
  <Splitter class="main-panel" :gutterSize="0">

    <SplitterPanel :size="15" :minSize="15" class="menu-panel">

      <div class="dashboard-header">
        <div>{{ $t('moderator.nav.dashboard') }}</div>
        <Button @click="router.push('/')" text>
          <template #icon>
            <span style="color: white" class="material-symbols-outlined">home</span>
          </template>
        </Button>
      </div>

      <Menu :model="items" class="panel" style="overflow-y: auto;">
        <template #submenulabel="{ item }">
          <h2 class="group-label">{{ item.label }}</h2>
        </template>
        <template #item="{ item, props }">
          <a :class="{ 'p-menu-item-link': true, 'active-item': currentDashboard === item.key }" v-bind="props.action">
            <span class="material-symbols-outlined">{{ item.materialIcon }}</span>
            <span>{{ item.label }}</span>
          </a>
        </template>
      </Menu>

      <div class="status-panel panel">
        <ul>
          <li class="label-container">
            <label>Content Server</label>
            <ContentServerStatus :size="'small'" />
          </li>
          <li class="label-container">
            <label>Backend Server</label>
            <BackendServerStatus :size="'small'" />
          </li>
        </ul>
        <ul>
          <li class="label-container">
            <label>{{ $t('moderator.presentation') }}</label>
            <div style="display: flex; flex-direction: row; align-items: center; gap: 0.5rem;">
              <Badge :severity="livePresentationState.active ? 'success' : 'danger'"
                style="align-self: center; flex-shrink: 0;" />
              <div v-if="livePresentationState.active">
                <p style="padding: 0; margin: 0; font-weight: 400; font-family: 'Fira Code';
                font-size: var(--fs-small);"> {{presentations.find(p => p.id ===
                  livePresentationState.presentation)?.name}} </p>
              </div>
              <div v-else>
                <p style="padding: 0; margin: 0; font-weight: 400; font-family: 'Fira Code';
                font-size: var(--fs-small); ">{{ t('moderator.presentation_control.no_presentation_showing_short') }}
                </p>
              </div>
            </div>
          </li>
        </ul>
      </div>

    </SplitterPanel>
    <SplitterPanel :size="85" class="fixed">
      <Transition name="fade">
        <component :is="currentView" v-bind="viewProps" :key="currentDashboard" @edit-slide="handleSlideEdit"
          @edit-scene="handleSceneEdit" @live="handleLiveSwitch" @scenes="handleScenes"
          @liveparticipants="handleLiveparticipants" />
      </Transition>
    </SplitterPanel>
  </Splitter>
</template>

<style scoped>
.fixed {
  position: relative;
  overflow: hidden;
}

.fade-leave-active {
  position: absolute;
  inset: 0;
}

.fade-enter-active {
  transition: opacity 220ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.fade-leave-active {
  transition: opacity 140ms ease-in, transform 140ms ease-in;
}

.fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@keyframes main-in {
  from {
    transform: scale(0.99);
    opacity: 0.9;
  }

  to {
    transform: scale(1);
    opacity: 1;
  }
}

.main-panel {
  flex: 1 1 auto;
  min-height: 0;
  border: none;
  padding: var(--space-large);
  gap: var(--space-medium);
  height: 100vh;
  min-height: 100vh;
  background-color: var(--surface-dark);
}

:deep(.p-menu-item-link) {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: var(--space-small);
}

:deep(.p-menu-item[data-p-focused="true"] .p-menu-item-content) {
  background-color: var(--p-primary-600);
  color: var(--p-primary-50);
}

:deep(.p-menu) {
  border: none;
  padding: 0 var(--space-small);
  border-radius: var(--br-medium);
}

:deep(.p-menu-submenu-label) {
  padding: var(--space-small) var(--space-small) 0;
}

:deep(.p-menu-list > li:first-child) .group-label {
  margin-top: 0;
}

.group-label {
  margin: 0;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--p-primary-500);
}

.group-label {
  color: var(--p-primary-500);
  font-size: var(--fs-small) !important;
  font-weight: 600;
  padding: 0;
}

:deep(.p-menu-item-link) .material-symbols-outlined {
  font-size: 20px;
  flex-shrink: 0;
}

.active-item {
  background-color: var(--p-primary-600);
  color: var(--p-primary-50);
}

.dashboard-header {
  background-color: var(--p-primary-500);
  color: white;
  margin-bottom: 0;
  font-weight: bold;

  justify-content: space-between;
  padding: var(--space-small) var(--space-medium);
}

.menu-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-small);
}

.status-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-small);
  background-color: var(--surface);
  padding: var(--space-medium) 0;
  border-radius: var(--br-medium);
}

.status-panel ul {
  list-style: none;
  margin: 0;
  padding-left: var(--space-medium);
  overflow-y: auto;
}
</style>