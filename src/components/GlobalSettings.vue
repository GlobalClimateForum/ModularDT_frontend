<script setup lang="ts">
// Vue-stuff
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import { updatePrimaryPalette } from '@primeuix/themes';
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast';
import { useDialog } from 'primevue/usedialog';
import InputText from 'primevue/inputtext';
import InputNumber from 'primevue/inputnumber';
import Select from 'primevue/select'; // In v4 heißt Dropdown jetzt "Select"
import Button from 'primevue/button';
import SelectButton from 'primevue/selectbutton';
import Password from 'primevue/password';
import Textarea from 'primevue/textarea';
import DatePicker from 'primevue/datepicker';
import Checkbox from 'primevue/checkbox';
// globals and services
import { useRouter } from 'vue-router';
import { settings, fetchSettings } from '@/globals/settings'
import { slides, fetchSlides } from '@/globals/slides'
import { updateSettings, isModerator, clearModerator } from "@/services/settings_service";
import { saveEvent, deleteEvent } from "@/services/event_service";
import { getEventOptions, getEventById, type Event, type EventOption } from '@/services/event_service'
import { getSlideThumbnails, getSlideSectionImages, type ThumbnailInfo, type SlideSectionImageInfo } from '@/services/slide_service'
import { useParameterStore } from '@/services/parameterstore_service';
import { styleNames, previewUri, prettyName } from '@/services/avatar_service';
import { sendModeratorAndHomeMessage } from '@/services/moderator_service'
import { byteSize, draftKeys, formatBytes } from '@/utils/storage_utils'
// @ts-ignore: module has no declaration file
import { LANGUAGE_NAMES } from '@/constants/languages.ts'
import palettes from '@/assets/palettes.json'
import '@/assets/main.css'
// components
import ContentServerStatus from '@/components/ContentServerStatus.vue';
import BackendServerStatus from '@/components/BackendServerStatus.vue';

const { availableLocales } = useI18n()
const toast = useToast();
const dialog = useDialog();
const changePasswordComponent = defineAsyncComponent(() => import('@/components/ChangePasswordDialog.vue'));
const router = useRouter();



const showParams = ref(false); // toggle for showing the parameter store in the settings
const drafts = ref({ count: 0, bytes: 0 }); // count and size of drafts in localStorage
const thumbnails = ref<ThumbnailInfo[]>([]); // array of slide thumbnails
const slideSectionImages = ref<SlideSectionImageInfo[]>([]); // array of slide section images

interface StorageRow {
  key: string;
  icon: string;
  label: string;
  meta: string;
  clear?: () => void;
}

const storageInfo = computed(() => {

  const paramStoreSize = byteSize(paramstore.asJSONString.value ?? '');
  const draftsSize = drafts.value.bytes;
  const thumbnailsSize = thumbnails.value.reduce((sum, t) => sum + t.thumbnail_size, 0);

  const paramStoreItems = paramstore.asJSONString.value ? Object.keys(JSON.parse(paramstore.asJSONString.value)).length : 0;
  const draftsItems = drafts.value.count;
  const thumbnailsItems = thumbnails.value.length;

  return {
    paramStore: {
      items: paramStoreItems,
      size: formatBytes(paramStoreSize)
    },
    drafts: {
      items: draftsItems,
      size: formatBytes(draftsSize)
    },
    thumbnails: {
      items: thumbnailsItems,
      size: formatBytes(thumbnailsSize)
    },
    slideSectionImages: {
      items: slideSectionImages.value.length,
      size: formatBytes(slideSectionImages.value.reduce((sum, img) => sum + img.size, 0)),
      used: slideSectionImages.value.filter(img => img.is_used).length,
      unused: slideSectionImages.value.filter(img => !img.is_used).length
    },
    total: {
      items: paramStoreItems + draftsItems + thumbnailsItems + slideSectionImages.value.length,
      size: formatBytes(paramStoreSize + draftsSize + thumbnailsSize + slideSectionImages.value.reduce((sum, img) => sum + img.size, 0))
    }
  };

})

const storageRows = computed<StorageRow[]>(() => [
  {
    key: 'params',
    icon: 'storage',
    label: 'Parameter Store',
    meta: `${storageInfo.value.paramStore.items} items, ${storageInfo.value.paramStore.size}`,
    clear: () => paramstore.empty()
  },
  {
    key: 'drafts',
    icon: 'draft',
    label: 'Slide Drafts',
    meta: `${storageInfo.value.drafts.items} items, ${storageInfo.value.drafts.size}`,
    clear: clearDrafts
  },
  {
    key: 'thumbnails',
    icon: 'image',
    label: 'Slide Thumbnails',
    meta: `${storageInfo.value.thumbnails.items} items, ${storageInfo.value.thumbnails.size}`,
    clear: () => { }
  },
  {
    key: 'Slide Section Images', icon: 'image', label: 'Slide Section Images',
    meta: `${storageInfo.value.slideSectionImages.items} items, ${storageInfo.value.slideSectionImages.size} (${storageInfo.value.slideSectionImages.used} used, ${storageInfo.value.slideSectionImages.unused} unused)`,
    clear: () => { }
  }
]);

function refreshDrafts() {
  const keys = draftKeys();
  drafts.value = {
    count: keys.length,
    bytes: keys.reduce((sum, k) => sum + byteSize(localStorage.getItem(k) ?? ''), 0)
  };
}

function refreshThumbnails() {
  getSlideThumbnails().then(response => {
    const thumbnailsData = response.data;
    thumbnails.value = thumbnailsData;
  }).catch(error => {
    console.error("Error fetching slide thumbnails:", error);
  });
}

function refreshSlideSectionImages() {
  getSlideSectionImages().then(response => {
    const imagesData = response.data;
    slideSectionImages.value = imagesData;
  }).catch(error => {
    console.error("Error fetching slide section images:", error);
  });
}

function clearDrafts() {
  draftKeys().forEach(k => localStorage.removeItem(k));
  refreshDrafts();
  toast.add({ severity: 'success', summary: 'Drafts Cleared', detail: 'All drafts have been cleared.', life: 3000 });
}

const paramstore = useParameterStore()

const availablePalettes = computed(() => {
  return Object.keys(palettes).map(key => ({
    label: key,
    value: key
  }));
});

const themeOptions = [
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
  { label: 'System', value: 'system' }
];

const eventOptions = ref<EventOption[]>([]);
const selectedEvent = ref<Event | null>(null);

// Slide options for the background slide dropdowns; empty value = no background slide
const slideOptions = computed(() => [
  { label: '(none)', value: '-1' },
  ...slides.value.map(slide => ({ label: slide.name, value: slide.id }))
]);

const translatedLocales = computed(() => {
  return availableLocales.map(locale => ({
    label: LANGUAGE_NAMES[locale] || locale,
    value: locale
  }));
});

// save function - todo
const saveSettings = async () => {

  const current_settings = {
    cs_url: settings.value.cs_url,
    number_of_screens: settings.value.number_of_screens,
    show_screen_id: settings.value.show_screen_id,
    background_monitor_slide: settings.value.background_monitor_slide,
    background_monitor_slide_on_welcome_screens: settings.value.background_monitor_slide_on_welcome_screens,
    background_participant_slide: settings.value.background_participant_slide,
    background_participant_slide_on_welcome_screens: settings.value.background_participant_slide_on_welcome_screens,
    language: settings.value.language,
    palette: settings.value.palette,
    theme: settings.value.theme,
    carto_api_key: settings.value.carto_api_key,
    event_id: selectedEvent.value ? selectedEvent.value.id : null,
    dev_mode: settings.value.dev_mode,
    avatar_style: settings.value.avatar_style,
    pin_set: settings.value.pin_set,
    pin_length: settings.value.pin_length
  };

  await updateSettings(current_settings).then(response => {
    toast.add({ severity: 'success', summary: 'Success', detail: 'Settings saved successfully', life: 3000 })
  }).catch(error => {
    console.error("Error saving settings:", error);
    toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to save settings', life: 3000 })
  });
  await fetchSettings()
  await saveEventSettings()
  eventOptions.value = await getEventOptions() as EventOption[];
}

function saveEventSettings() {
  if (!selectedEvent.value?.id) return Promise.resolve();

  const updatedEvent = {
    ...selectedEvent.value,
    name: selectedEvent.value?.name,
    date: selectedEvent.value?.date,
    description: selectedEvent.value?.description
  };

  return saveEvent(updatedEvent as Event).catch(error => {
    console.error("Error saving event settings:", error);
    toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to save event settings', life: 3000 })
  });
}

async function removeEvent(eventID: number) {
  try {
    await deleteEvent(eventID);
    toast.add({ severity: 'success', summary: 'Success', detail: 'Event deleted', life: 3000 });
    eventOptions.value = await getEventOptions() as EventOption[];
    selectedEvent.value = null; // Clear the selected event if it was deleted
  } catch (error) {
    console.error("Error deleting event:", error);
    toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to delete event', life: 3000 });
  }
}

function changePassword() {
  dialog.open(changePasswordComponent, {
    props: {
      header: 'Change Moderator Pin',
      style: { width: '400px' },
      modal: true,
    },
  });
}

function onEventChange(eventID: number) {
  if (eventID) {
    // Fetch the event details
    getEventById(eventID).then(response => {
      selectedEvent.value = response.data; // Write the Event details to the selectedEvent ref
      // update the settings with the selected event ID
      settings.value.event_id = eventID;
    }).catch(error => {
      console.error("Error fetching selected event:", error);
    })
  }
}

function onLogout() {
  clearModerator();
  router.push('/home');
}

function onAddEvent() {
  dialog.open(defineAsyncComponent(() => import('@/components/AddEventDialog.vue')), {
    props: {
      header: 'Add New Event',
      style: { width: '400px' },
      modal: true,
    },
    onClose: async () => {
      eventOptions.value = await getEventOptions();  // refresh dropdown
    }
  });
}

onMounted(async () => {
  refreshDrafts();
  refreshThumbnails();
  refreshSlideSectionImages();
  eventOptions.value = await getEventOptions();
  onEventChange(settings.value.event_id);
  await fetchSlides(); // populate the background slide dropdowns
});

function updateAllSettings() {
  sendModeratorAndHomeMessage({
    'event_type': 'update',
    'command': 'update_settings',
    'settings': {
      'cs_url': settings.value.cs_url,
      'number_of_screens': settings.value.number_of_screens,
      'background_monitor_slide': settings.value.background_monitor_slide,
      'background_monitor_slide_on_welcome_screens': settings.value.background_monitor_slide_on_welcome_screens,
      'show_screen_id': settings.value.show_screen_id,
      'palette': settings.value.palette,
      'theme': settings.value.theme,
      'background_participant_slide': settings.value.background_participant_slide,
      'background_participant_slide_on_welcome_screens': settings.value.background_participant_slide_on_welcome_screens,
      'avatar_style': settings.value.avatar_style,
      'language': settings.value.language,
      'carto_api_key': settings.value.carto_api_key,
      'dev_mode': settings.value.dev_mode
    }
  })
}

const onPaletteChange = ({ value }: { value: string }) => {
  const palette = palettes[value as keyof typeof palettes];
  if (palette) {
    updatePrimaryPalette(palette);
  }
  settings.value.palette = value;
  updateAllSettings()
};

function selectActiveEvent(eventID: number) {
  if (eventID) {
    getEventById(eventID).then(response => {
      selectedEvent.value = response.data;
      settings.value.event_id = eventID;
    }).catch(error => {
      console.error("Error fetching selected event:", error);
    });
  }
}

function copyParameterStoreToClipboard() {
  const paramStoreJSON = paramstore.asJSONString.value;
  navigator.clipboard.writeText(paramStoreJSON).then(() => {
    toast.add({ severity: 'success', summary: 'Copied', detail: 'Parameter Store copied to clipboard.', life: 3000 });
  }).catch(err => {
    console.error('Failed to copy Parameter Store:', err);
    toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to copy Parameter Store.', life: 3000 });
  });
}

</script>

<template>
  <form @submit.prevent="saveSettings" class="settings-form">

    <div class="dashboard-header" style="justify-content: space-between; align-items: center; width: 100%;">
      <h1 class="dashboard_label">
        {{ $t('moderator.settings.global_settings') }}
      </h1>
      <Button type="button" :label="$t('moderator.save')" class="save-btn" @click="saveSettings" />
    </div>

    <div class="settings-container">
      <div class="settings-columns">

        <div class="sub-panel-adaptive">
          <h1 class="dashboard_label">
            {{ $t('moderator.settings.appearance') }}
          </h1>

          <div class="label-container">
            <label>{{ $t('moderator.settings.background_monitor_slide') }}</label>
            <Select v-model="settings.background_monitor_slide" :options="slideOptions" optionLabel="label"
              optionValue="value" fluid @change="updateAllSettings()" />
          </div>

          <div class="labeled-checkbox">
            <Checkbox v-model="settings.background_monitor_slide_on_welcome_screens" binary
              inputId="background_image_on_monitor_welcome_screens-checkbox" @change="updateAllSettings()" />
            <label for="background_image_on_monitor_welcome_screens-checkbox"> {{
              $t('moderator.settings.background_image_on_welcome_screens') }} </label>
          </div>

          <div class="label-container">
            <label>{{ $t('moderator.settings.background_participant_slide') }}</label>
            <Select v-model="settings.background_participant_slide" :options="slideOptions" optionLabel="label"
              optionValue="value" fluid @change="updateAllSettings()" />
          </div>

          <div class="labeled-checkbox">
            <Checkbox v-model="settings.background_participant_slide_on_welcome_screens" binary
              inputId="background_image_on_participant_welcome_screens-checkbox" @change="updateAllSettings()" />
            <label for="background_image_on_participant_welcome_screens-checkbox"> {{
              $t('moderator.settings.background_image_on_welcome_screens') }} </label>
          </div>

          <div class="label-container">
            <label>{{ $t('moderator.settings.palette') }}</label>

            <Select fluid v-model="settings.palette" :options="availablePalettes" optionLabel="label"
              optionValue="value" @change="onPaletteChange">
              <template #option="{ option }">
                <div class="color-option">
                  <div class="palette">
                    <div v-for="(hex, step) in palettes[option.value]" :key="step" class="swatch"
                      :style="{ backgroundColor: hex }">
                    </div>
                  </div>
                  <p>{{ option.value }}</p>
                </div>
              </template>
              <template #value="{ value }">
                <div class="color-option" v-if="value">
                  <div class="palette">
                    <div v-for="(hex, step) in palettes[value]" :key="step" class="swatch"
                      :style="{ backgroundColor: hex }"></div>
                  </div>
                  <p>{{ value }}</p>
                </div>
                <span v-else>{{ $t('moderator.settings.select_palette') }}</span>
              </template>
            </Select>
          </div>

          <div class="label-container">
            <label>{{ $t('moderator.settings.theme') }}</label>
            <SelectButton fluid v-model="settings.theme" :options="themeOptions" optionLabel="label" optionValue="value"
              @change="updateAllSettings()" />
          </div>

          <div class="label-container">
            <label>Avatar Style</label>
            <Select v-model="settings.avatar_style" :options="styleNames" @change="updateAllSettings()" fluid>
              <template #option="{ option }">
                <div class="style-option">
                  <img :src="previewUri(option)" width="28" height="28" />
                  <span>{{ prettyName(option) }}</span>
                </div>
              </template>
              <template #value="{ value }">
                <div class="style-option" v-if="value">
                  <img :src="previewUri(value)" width="24" height="24" />
                  <span>{{ prettyName(value) }}</span>
                </div>
              </template>
            </Select>
          </div>
        </div>

        <div class="sub-panel-adaptive">
          <h1 class="dashboard_label">
            {{ $t('moderator.settings.server') }}
          </h1>

          <div style="display: flex; flex-direction: column; gap: var(--space-medium); width: 100%;">
            <BackendServerStatus />
            <ContentServerStatus />
            <div class="label-container">
              <label for="cs_url">{{ $t('moderator.settings.cs_url') }}</label>
              <InputText id="cs_url" v-model.trim="settings.cs_url" type="text" fluid required
                @update:modelValue="updateAllSettings()" />
            </div>
          </div>
        </div>

        <div class="sub-panel-adaptive">
          <h1 class="dashboard_label">
            {{ $t('moderator.settings.general') }}
          </h1>

          <div class="label-container">
            <label for="language" class="form-label">{{ $t('moderator.settings.language') }}</label>
            <!-- Select-Komponente für das Dropdown-Menü -->
            <Select id="language" v-model="settings.language" :options="translatedLocales" optionLabel="label"
              optionValue="value" @change="updateAllSettings()" fluid />
          </div>

          <div class="label-container">
            <label>CARTO API Key</label>
            <Password v-model="settings.carto_api_key" :feedback="false" toggleMask fluid />
          </div>

          <div
            style="display: flex; flex-direction: row; gap: var(--space-medium); align-items: flex-end; width: 100%;">
            <div class="label-container">
              <label>{{ $t('moderator.settings.moderator_pin') }}</label>
              <Button label="Change" size="small" @click="changePassword">
                <template #icon>
                  <i class="material-symbols-outlined">password</i>
                </template>
              </Button>
            </div>

            <div class="label-container" v-if="isModerator()">
              <label>{{ $t('moderator.settings.moderator_logout') }}</label>
              <Button size="small" label="Logout" @click="onLogout()">
                <template #icon>
                  <i class="material-symbols-outlined">logout</i>
                </template>
              </Button>
            </div>


          </div>

          <div class="label-container">
            <label>Drafts</label>
            <Button label="Clear Drafts" size="small" @click="clearDrafts()">
              <template #icon>
                <i class=" material-symbols-outlined">scan_delete</i>
              </template>
            </Button>
          </div>
        </div>

        <div class="sub-panel-adaptive">
          <h1 class="dashboard_label">Presentation</h1>
          <div class="label-container">
            <label for="number_of_screens" class="form-label">{{ $t('moderator.settings.numberscreens') }}</label>
            <InputNumber id="number_of_screens" v-model="settings.number_of_screens" :min="1" :max="8" placeholder="4"
              fluid @update:modelValue="updateAllSettings()" />
          </div>
          <div class="labeled-checkbox">
            <Checkbox v-model="settings.show_screen_id" binary inputId="show_screen_id-checkbox"
              @change="updateAllSettings()" />
            <label for="show_screen_id-checkbox"> {{ $t('moderator.settings.show_screen_id') }}</label>
          </div>
        </div>

        <div class="sub-panel-adaptive">
          <h1 class="dashboard_label">Local Storage</h1>

          <div class="storage-summary">
            {{ storageInfo.total.items }} items · {{ storageInfo.total.size }}
          </div>

          <div class="storage-list">
            <div v-for="row in storageRows" :key="row.key" class="storage-row">

              <i class="material-symbols-outlined">{{ row.icon }}</i>

              <div class="storage-info">
                <strong>{{ row.label }}</strong>
                <small>{{ row.meta }}</small>
              </div>

              <div class="storage-actions">
                <template v-if="row.key === 'params'">

                  <Button size="small" text aria-label="Toggle content" :aria-expanded="showParams"
                    @click="showParams = !showParams">
                    <template #icon>
                      <i class="material-symbols-outlined">{{ showParams ? 'visibility_off' : 'visibility' }}</i>
                    </template>
                  </Button>

                  <Button size="small" text aria-label="Copy" @click="copyParameterStoreToClipboard()">
                    <template #icon><i class="material-symbols-outlined">content_copy</i></template>
                  </Button>

                </template>

                <Button size="small" outlined :disabled="!row.clear" @click="row.clear?.()" label="Clear">
                  <template #icon><i class="material-symbols-outlined">delete</i></template>
                </Button>
              </div>

              <Textarea v-if="row.key === 'params' && showParams" class="storage-detail"
                :value="paramstore.asJSONString.value" rows="10" readonly fluid />
            </div>
          </div>
        </div>

        <div class="sub-panel-adaptive">
          <h1 class="dashboard_label">Event</h1>

          <div class="label-container">
            <label>Active Event</label>

            <div class="event-list inset-control">
              <div v-for="event in eventOptions" :key="event.value">
                <div class="event-option" @click="selectActiveEvent(event.value)"
                  :class="{ active: settings.event_id === event.value }">
                  <div style="display: flex; align-items: center; gap: var(--space-small);">
                    <div class="event-option-label">
                      {{ event.value === selectedEvent?.id ? selectedEvent.name : event.label }}
                    </div>
                    <div></div>
                  </div>
                  <Button small @click.stop="removeEvent(event.value)">
                    <template #icon>
                      <i class="material-symbols-outlined">delete</i>
                    </template>
                  </Button>
                </div>
              </div>
            </div>

            <Button label="Add Event" fluid size="small" @click="onAddEvent()">
              <template #icon>
                <i class="material-symbols-outlined">event</i>
              </template>
            </Button>
          </div>

          <div class="label-container" v-if="selectedEvent">
            <label>Event Name</label>
            <InputText v-model="selectedEvent.name" fluid />
          </div>

          <div class="label-container" v-if="selectedEvent">
            <label>Date</label>
            <DatePicker v-model="selectedEvent.date" fluid appendTo="body" />
          </div>

          <div class="label-container" v-if="selectedEvent">
            <label>Description</label>
            <Textarea rows="15" v-model="selectedEvent.description" fluid />
          </div>

        </div>

      </div>
    </div>
  </form>

</template>

<style scoped>
#cs_url {
  font-family: 'Fira Code', monospace;
  font-weight: light;
  color: var(--text-color);
}

.color-option {
  display: flex;
  align-items: center;
  gap: var(--space-small);

  p {
    margin: 0;
    font-size: var(--fs-medium);
    font-style: italic;
    text-transform: capitalize;
  }
}

.palette {
  display: flex;
  flex-direction: row;
}

.swatch {
  width: 20px;
  height: 20px;
}

.settings-form {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: 100%;
  min-height: 0;
}

.settings-container {
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--space-small);

  mask-image: linear-gradient(to bottom, black calc(100% - 2.5rem), transparent);
  mask-image: linear-gradient(to top, black calc(100% - 0.5rem), transparent);

  padding-bottom: 2.5rem;
}

.settings-columns {
  columns: 3;
  column-gap: var(--space-large);
}

.settings-columns>.sub-panel-adaptive {
  break-inside: avoid;
  margin-bottom: var(--space-large);
}


.event-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-small);
  max-height: 100px;
  overflow-y: auto;
  width: 100%;
  padding: var(--space-small);
  min-height: 300px;
}

.event-option {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding: var(--space-small);
  background-color: var(--surface);
  border-radius: var(--br-small);
  box-shadow: var(--shadow-light);
  box-sizing: border-box;
}

.event-option:hover {
  cursor: pointer;
  border: 1px solid var(--p-primary-500);
}

.event-option.active {
  border-left: 4px solid var(--p-primary-500);
}

.event-option-label {
  flex: 1;
  word-break: break-word;
  font-size: var(--fs-medium);
  color: var(--p-primary-500);
}


.label-container :deep(.p-password) {
  width: 100%;
}

.style-option {
  display: flex;
  align-items: center;
  gap: var(--space-small);
}

.style-option img {
  border-radius: 4px;
  flex-shrink: 0;
}

.label-button-row {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.storage-summary {
  font-size: var(--fs-medium);
  color: var(--p-primary-500);
  margin: 0px;
  font-family: 'Fira Code', monospace;
  width: 100%;
  text-align: right;
}

.storage-list {
  width: 100%;
}

.storage-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-small);
  padding: var(--space-small) 0;
  border-bottom: 1px solid var(--surface-dark);
}

.storage-row i {
  color: var(--p-primary-500);
}

.storage-info {
  display: flex;
  flex-direction: column;
  color: var(--p-primary-500);
}

.storage-info small {
  font-size: var(--fs-small);
  color: var(--p-primary-500);
}

.storage-actions {
  display: flex;
}

.storage-detail {
  grid-column: 1 / -1;
  font-family: 'Fira Code', monospace;
}
</style>
