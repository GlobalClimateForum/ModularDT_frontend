<script setup lang="ts">
// Vue-stuff
import { ref, onMounted, computed, onBeforeUnmount } from 'vue';
import Splitter from 'primevue/splitter'
import SplitterPanel from 'primevue/splitterpanel'
import Button from 'primevue/button'
import Message from 'primevue/message';
import { useI18n } from 'vue-i18n';
import { dialogService } from '@/services/dialog_service';
// globals and services
import type { Slide } from '@/services/slide_service'
import type { Scene } from '@/services/scene_service';
import { scenes } from '@/globals/scenes';
import { settings } from '@/globals/settings'
import { createScene, updateScene } from '@/services/scene_service';
import '@/assets/main.css'
import { useItemUpdate } from '@/generics/updateItem'
import { useItemSave } from '@/generics/saveItem'
import { sendModeratorAndHomeMessage } from '@/services/moderator_service'
import { selectedSlideInSceneEditor } from '@/globals/slides'
import { selectedTagsInSceneEditor } from '@/globals/tags'
import { filterLogicSceneEditor, filterLogicSceneEditorKeywords, filterLogicSceneEditorTags, filtersSceneEditor } from '@/globals/filters'
// components
import SlideView from '@/components/SlideView.vue';
import SlideGallery from '@/components/SlideGallery.vue';
import SaveItemLine from './SaveItemLine.vue';

// Define Input Proerties
const props = defineProps({
    inp_scene: {
        type: Object as () => Scene | null,
        required: false,
        default: null
    },
    moderatorClientId: {
        type: String,
        default: ""
    },
    name_edit_enabled: {
        type: Boolean,
        default: true
    }
})

const { t } = useI18n();
const { onConfirmedUpdateItem } = useItemUpdate();
const { onSaveItem } = useItemSave();

const scene = ref<(Slide | null)[]>([]);
const scenename = ref<string>("");
const lockedID = ref<number | null>(null)

const nameExists = computed(() => {
    const name = scenename.value.trim()
    if (!name) return false
    return scenes.value.some(s => s.name === name)
})

onMounted(() => {
    if (props.inp_scene && props.inp_scene.slides) {
        const grid = Array(settings.value.number_of_screens).fill(null)

        props.inp_scene?.slides.forEach(slide => {
            if (slide && slide.position && slide.position <= settings.value.number_of_screens) {
                grid[slide.position - 1] = slide
            }
        })
        scene.value = grid;
    } else {
        scene.value = Array(settings.value.number_of_screens).fill(null);
    }

    if (props.inp_scene) {
        scenename.value = props.inp_scene.name

        if (props.inp_scene.id) {
            lockedID.value = props.inp_scene.id
            sendModeratorAndHomeMessage({
                'event_type': 'lock',
                'command': 'lock_scene',
                'scene_id': lockedID.value,
                'locker_id': props.moderatorClientId
            })
        }
    }
});

onBeforeUnmount(() => {
    if (lockedID.value) {
        sendModeratorAndHomeMessage({
            'event_type': 'unlock',
            'command': 'unlock_scene',
            'scene_id': lockedID.value,
            'locker_id': props.moderatorClientId
        })
    }
})


const handleDragStart = (item) => {
    // Track if needed, but actual drag setup happens in child
};

function onDrop(event: DragEvent, index: number) {
    const slideData = event.dataTransfer?.getData('slide');
    if (!slideData) return;

    const slide: Slide = JSON.parse(slideData);
    scene.value[index] = slide;
}

async function confirmedUpdateScene(id: number) {
    const validSlidesWithPositions = scene.value.map((s, index) => s ? { ...s, position: index + 1 } : null)
        .filter((s): s is (Slide & { position: number }) => s !== null);

    const scene_ = {
        id: id,
        name: scenename.value,
        description: "",
        tags: [],
        slides: validSlidesWithPositions
    };

    const updated = await onConfirmedUpdateItem("scene", updateScene, scene_)
    if (updated) {
        sendModeratorAndHomeMessage({
            event_type: "update",
            command: "update_scene",
            sceneid: id
        })
    }
}

async function saveScene() {
    const validSlidesWithPositions = scene.value.map((s, index) => s ? { ...s, position: index + 1 } : null)
        .filter((s): s is (Slide & { position: number }) => s !== null);

    const scene_ = {
        name: scenename.value,
        description: "",
        tags: props.inp_scene?.tags ?? [],
        slides: validSlidesWithPositions
    };

    const saved = await onSaveItem("scene", createScene, scene_)
    if (saved) {
        sendModeratorAndHomeMessage({
            event_type: "add",
            command: "add_scene",
            sceneid: saved
        })
        lockedID.value = saved
        sendModeratorAndHomeMessage({
            'event_type': 'lock',
            'command': 'lock_scene',
            'scene_id': lockedID.value,
            'locker_id': props.moderatorClientId
        })
    }
}

// Handle saving the scene to the backend
function onSaveScene() {
    if (nameExists.value) {
        confirmedUpdateScene(props.inp_scene!.id!)
    } else {
        saveScene()
    }
}
// Check if there are slides assinged to multiple monitors (duplicates)
function duplicates() {
    const slideIds = scene.value
        .map(s => s?.id)
        .filter(id => id != null);
    return new Set(slideIds).size !== slideIds.length;
}

// Check if there are empty monitors (null slots) in the scene
function emptyScreens() {
    return scene.value.filter(s => s === null).length;
}

const onSendSlideToMultipleMonitors = async (slide: Slide) => {
    const options = Array.from({ length: settings.value.number_of_screens }, (_, i) => i).map(m => ({ id: m, label: `${t('monitor.name')} ${m + 1}` }))
    const selected = await dialogService.openOptionDialog(options, `${t('select_monitors')}`);

    if (selected) {
        for (const monitor of selected) {
            scene.value[monitor.id] = slide;
        }
    }
}
</script>

<template>

    <div class="scene-builder">
        <Splitter :gutter-size="2" class="dashboard">
            <!-- Available Slides -->
            <SplitterPanel :size="25" class="sub-panel">
                <SlideGallery style="height: 100%;" v-model:selectedSlide="selectedSlideInSceneEditor"
                    v-model:filterLogicKeywords="filterLogicSceneEditorKeywords"
                    v-model:filterLogicTags="filterLogicSceneEditorTags"
                    v-model:selectedTags="selectedTagsInSceneEditor" v-model:filters="filtersSceneEditor"
                    v-model:filterLogic="filterLogicSceneEditor" @slide-drag-start="handleDragStart" />
            </SplitterPanel>
            <!-- Scene Builder -->
            <SplitterPanel :size="75" :minSize="15" class="sub-panel">

                <!-- <div class="dashboard-header"> -->
                <div>
                    <SaveItemLine v-model:inp_itemname="scenename" :all_items="ref(scenes)"
                        :name_edit_enabled="name_edit_enabled" :placeholder="$t('moderator.enter_scene_name')"
                        :already_taken_message="$t('moderator.scene') + $t('moderator.name_already_exists')"
                        @save="onSaveScene"></SaveItemLine>
                </div>
                <div class="scenebuilder-header">
                    <h2 class="dashboard_label">{{ $t('moderator.scene') }}</h2>
                    <div class="buttonbox">
                        <div class="dashboard-header-messages">

                            <Message v-if="duplicates()" severity="warn" size="small">
                                {{ $t('moderator.duplicate_slides') }}
                            </Message>
                            <Message severity="warn" v-if="emptyScreens()" size="small">
                                {{ emptyScreens() === 1 ? $t('moderator.empty_screen') : $t('moderator.empty_screens')
                                }}
                            </Message>
                        </div>
                        <Button icon="pi pi-trash" outlined :label="$t('moderator.clear')" @click="scene.fill(null)" />
                        <Button :disabled="selectedSlideInSceneEditor == null" size="small"
                            :label="$t('moderator.send_to_multiple_monitors')"
                            @click="selectedSlideInSceneEditor && onSendSlideToMultipleMonitors(selectedSlideInSceneEditor)">
                            <template #icon>
                                <i class="material-symbols-outlined">queue_play_next</i>
                            </template>
                        </Button>
                    </div>
                </div>

                <div class="monitor_container">

                    <!-- For each slide in the scene, render a monitor item -->
                    <div v-for="(slot, index) in scene" :key="index" class="monitor-item inset-control"
                        @dragover.prevent @drop="onDrop($event, index)">

                        <!-- Monitor Info: Name, Index, and Clear Button -->
                        <div class="monitor-info">
                            <div class="monitor-label-container">
                                <h3 class="monitor-label">
                                    <i class="material-symbols-outlined">desktop_windows</i>
                                    {{ index + 1 }}
                                </h3>
                                <h3 class="assigned-slide-label" v-if="slot">{{ slot.name }}</h3>
                            </div>
                            <Button size="small" text round @click="scene[index] = null">
                                <template #icon>
                                    <i class="material-symbols-outlined">close</i>
                                </template>
                            </Button>
                        </div>

                        <!-- If Slide assigned to Monitor show SlideView component, else show monitor symbol -->
                        <div v-if="slot" class="monitor-preview">
                            <SlideView :preview="false" :slide="slot" :sections="slot.sections ? slot.sections : []"
                                :showFrame="false">
                            </SlideView>
                        </div>
                        <div v-else class="monitor-symbol">
                            <i class="pi pi-desktop"></i>
                        </div>

                    </div>
                </div>
            </SplitterPanel>
        </Splitter>
    </div>


</template>

<style scoped>
.scene-builder {
    height: 100%;
    display: flex;
    flex-direction: column;
}

.scenebuilder-header {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
}

.dashboard-header-messages {
    display: flex;
    flex-direction: row;
    gap: var(--space-small);
    align-items: center;
    margin-left: auto;
}

.monitor_container {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 1rem;
    padding: 1rem;
    flex: 1;
    min-height: 0;
    align-content: start;
    overflow: hidden;
}

.monitor-item {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 200px;
    position: relative;
    overflow: hidden;
}

.monitor-preview {
    width: 100%;
    height: 90%;
    pointer-events: none;
}

.monitor-info {
    background-color: var(--surface);
    position: absolute;
    left: var(--space-small);
    right: var(--space-small);
    bottom: var(--space-small);
    display: flex;
    justify-content: space-between;
    align-items: center;
    height: fit-content;
    border-radius: var(--br-small);
    width: auto;
    box-shadow: var(--shadow-light);
    border: 1px solid var(--p-surface-100);
}

.monitor-label-container {
    display: flex;
    flex-direction: row;
    gap: 1.0rem;
    align-items: center;
}

.monitor-label {
    font-size: var(--fs-medium);
    font-weight: bold;
    color: var(--p-primary-50);
    margin-bottom: 0;
    padding: 0;
    text-transform: uppercase;
}

.assigned-slide-label {
    font-weight: normal;
    font-size: var(--fs-medium);
    color: var(--p-primary-50);
    margin-bottom: 0;
    padding: 0;
}

.monitor-symbol {
    color: var(--p-primary-300);
    margin: 0px;
    padding: 0px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
}

.buttonbox {
    display: flex;
    align-items: center;
    gap: var(--space-small);
    margin-left: auto;
}
</style>