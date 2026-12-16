<script setup lang="ts">
// Vue-stuff
import { ref, computed, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from 'primevue/usetoast';
import type { Scene } from "@/services/scene_service"
import SplitterPanel from 'primevue/splitterpanel';
import Splitter from 'primevue/splitter';
import Button from 'primevue/button';
import draggable from 'vuedraggable';
import Select from 'primevue/select';
import Menu from 'primevue/menu';
import InputText from 'primevue/inputtext';
// globals and services
import { scenes } from '@/globals/scenes';
import { presentations, fetchPresentations } from '@/globals/presentations';
import { updatePresentation, deletePresentation, savePresentation } from "@/services/presentation_service";
import type { Presentation } from "@/services/presentation_service"
import { filterLogicSceneShowEditorKeywords, filterLogicSceneShowEditorTags, useFilteredScenes } from '@/globals/filters';
import { useItemDeletion } from '@/generics/deleteItem'
import { sendModeratorAndHomeMessage } from '@/services/moderator_service'
import { sendStartLivePresentation } from '@/services/live_presentation_service'
import { startPresentation, updateMonitors } from '@/globals/live_presentation';
import { existingTags, selectedTagsInSceneShowEditor, collectAllExistingTags } from '@/globals/tags';
import { filtersSceneShowEditor, filterLogicSceneShowEditor } from "@/globals/filters"
import { formatDate } from '@/utils/date_utils';

import '@/assets/main.css'
// components
import SceneView from '@/components/SceneView.vue';

const { onConfirmDeleteItem } = useItemDeletion();
const { t } = useI18n();
const nameInput = ref<InstanceType<typeof InputText> | null>(null);

//const searchComponent = ref<InstanceType<typeof GenericSearch> | null>(null)

interface SelectedScene {
    id: string;
    uniqueId: string;
    name: string;
    description: string;
}

const filteredScenes = useFilteredScenes(filtersSceneShowEditor, selectedTagsInSceneShowEditor, filterLogicSceneShowEditor, filterLogicSceneShowEditorKeywords, filterLogicSceneShowEditorTags)
const selectedPresentation = ref<Presentation | null>(null);
const presentationName = ref<string>("");
const actionMenu = ref<InstanceType<typeof Menu> | null>(null);
const creatingSceneShow = ref<boolean>(false);

type Mode = 'flow' | 'row' | 'grid'
type Extended = { id: string | number, mode: Mode } | null

const extended = ref<{ av: Extended, sw: Extended }>({ av: null, sw: null })

const toast = useToast();

const presentationActions = [
    { label: 'Play', icon: 'pi pi-play', command: () => onPlayPresentation(selectedPresentation.value!) },
    { separator: true },
    { label: 'Delete', icon: 'pi pi-trash', class: 'menu-danger', command: () => onConfirmedDeletePresentation(selectedPresentation.value!) },
];

const sceneById = computed(() =>
    new Map(scenes.value.map(s => [String(s.id), s]))
)

const selectedOrder = ref<SelectedScene[]>([]);

const emit = defineEmits<{
    'edit-scene': [scene: Scene];
    'live': [];
}>();

function modeOf(list: 'av' | 'sw', id: string | number): Mode {
    const e = extended.value[list]
    return e?.id === id ? e.mode : 'row'
}

function setMode(list: 'av' | 'sw', id: string | number, m: Mode) {
    if (m === 'row') {
        if (extended.value[list]?.id === id) extended.value[list] = null
        return
    }
    extended.value[list] = { id, mode: m }
}


function onRowClick(event: any) {
    const presentation = event.data;

    if (presentation) {
        selectedPresentation.value = presentation;

        if (presentation.scenes) {
            selectedOrder.value = presentation.scenes.map((scene: any) => ({
                id: String(scene.id ?? ''),
                name: scene.name,
                description: scene.description,
                uniqueId: `${scene.id}-init-${Math.random().toString(36).substring(2, 11)}`
            }));
        } else {
            selectedOrder.value = [];
        }
    }
}

// function onTagRemoved(removedTag: string) {
//     if (selectedSceneInSceneShowEditor.value) {
//         selectedSceneInSceneShowEditor.value.tags = selectedSceneInSceneShowEditor.value.tags.filter(tag => tag !== removedTag);
//     }
//     existingTags.value = collectAllExistingTags()
// }

// function onTagAdded(addedTag: string) {
//     if (selectedSceneInSceneShowEditor.value) {
//         selectedSceneInSceneShowEditor.value.tags = [...selectedSceneInSceneShowEditor.value.tags, addedTag];
//     }

//     let index = existingTags.value.findIndex(tag => tag.toLowerCase() === addedTag.toLowerCase());
//     if (index === -1) {
//         existingTags.value.push(addedTag);
//     }
// }

async function onConfirmedDeletePresentation(presentation: Presentation) {
    const deleted = await onConfirmDeleteItem("presentation", deletePresentation, presentation)

    if (deleted) {
        presentations.value = presentations.value.filter(s => s.id !== presentation.id);
        if (selectedPresentation.value?.id === presentation.id) {
            selectedPresentation.value = null;
            selectedOrder.value = [];
        }
    }
}

function cloneScene(scene: Scene): SelectedScene {
    return {
        id: String(scene.id ?? ''),
        name: scene.name,
        description: scene.description,
        uniqueId: `${scene.id}-${Math.random().toString(36).substring(2, 11)}`,
    }
}

async function onAddSceneShow() {
    creatingSceneShow.value = true;
    await nextTick();
    (nameInput.value?.$el as HTMLInputElement | undefined)?.focus();
}

function cancelCreate() {
    creatingSceneShow.value = false;
    presentationName.value = '';
}

// Handle saving the scene to the backend
async function onAddPresentation() {
    const name = presentationName.value.trim()
        || `${t('moderator.presentation_control.new_presentation')} ${presentations.value.length + 1}`;

    if (presentations.value.some(p => p.name === name)) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'A presentation with this name already exists', life: 4000 });
        return;
    }

    try {
        const response = await savePresentation({ name, description: '', scenes: [] });
        toast.add({ severity: 'success', summary: 'Success', detail: 'Presentation created successfully', life: 3000 });
        await fetchPresentations();
        selectedPresentation.value = presentations.value.find(p => p.id === response.data.presentation_id) ?? null;
        selectedOrder.value = [];
        cancelCreate();
    } catch (error) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to create presentation', life: 3000 });
        console.error('Error saving presentation:', error);
    }
}

function onPlayPresentation(presentation: Presentation) {
    if (presentation.id === undefined) {
        console.error("Error starting presentation: no valid presentation id");
        return;
    }
    sendStartLivePresentation()
    startPresentation(presentation.id)
    updateMonitors();
    sendModeratorAndHomeMessage({
        event_type: "start",
        command: "start_scenceshow",
        presentationid: presentation.id
    })
    emit('live')
}

const isSaving = ref(false);

const saveOrderToApi = async () => {
    const presentation = selectedPresentation.value;
    if (!presentation?.id) return;
    isSaving.value = true;
    try {
        // 1. Payload für das Backend vorbereiten
        const scenePayload = selectedOrder.value.map((item, index) => ({
            scene_id: Number(item.id),
            position: index + 1
        }));
        const response = await updatePresentation(presentation.id, { scenes: scenePayload as any });
        fetchPresentations();
        toast.add({ severity: 'success', summary: 'Success', detail: 'Scene order updated successfully', life: 3000 });

    } catch (error) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to update scene order', life: 3000 })
        console.error("Error updating scene order:", error);
    } finally {
        isSaving.value = false;
    }
};

const removeItem = (index: number) => {
    selectedOrder.value.splice(index, 1);
};
</script>

<template>
    <div class="builder-container dashboard">

        <Splitter mode="vertical">

            <SplitterPanel class="sub-panel" :size="30">
                <h1 class="dashboard_label">Available Items</h1>
                <draggable class="scene-list inset-control" :list="filteredScenes" item-key="id"
                    :group="{ name: 'scenes', pull: 'clone', put: false }" :sort="false" :clone="cloneScene"
                    handle=".grab-handle" ghost-class="slot-ghost">
                    <template #item="{ element }">
                        <div class="scene-row">
                            <SceneView @edit-scene="s => emit('edit-scene', s)" :scene="element" :draggable="true"
                                :availableModes="['row', 'grid', 'flow']" :mode="modeOf('av', element.id)"
                                @update:mode="m => setMode('av', element.id, m)" />
                        </div>
                    </template>
                </draggable>

            </SplitterPanel>

            <SplitterPanel class="sub-panel" :size="70">
                <h1 class="dashboard_label">Scene Show</h1>

                <div class="presentation-bar">

                    <Select v-if="!creatingSceneShow" v-model="selectedPresentation" :options="presentations"
                        optionLabel="name" fluid placeholder="Choose a presentation"
                        @change="onRowClick({ data: $event.value })">

                        <template #option="{ option }">
                            <div class="presentation-option">
                                <span>{{ option.name }}</span>
                                <span>{{ formatDate(option.updated_at) }}</span>
                            </div>
                        </template>
                    </Select>

                    <InputText v-else ref="nameInput" v-model="presentationName" fluid
                        placeholder="Enter presentation name" @keydown.enter="onAddPresentation"
                        @keydown.esc="cancelCreate" />

                    <div class="bar-actions">
                        <template v-if="!creatingSceneShow">

                            <Button label="save" :loading="isSaving" :disabled="!selectedPresentation"
                                @click="saveOrderToApi">
                                <template #icon>
                                    <span class="material-symbols-outlined">save</span>
                                </template>
                            </Button>

                            <Button label="New" @click="onAddSceneShow">
                                <template #icon><span class="material-symbols-outlined">add</span></template>
                            </Button>

                            <Button outlined :disabled="!selectedPresentation" aria-label="More actions"
                                @click="actionMenu?.toggle($event)">
                                <template #icon><span class="material-symbols-outlined">more_vert</span></template>
                            </Button>
                        </template>

                        <template v-else>
                            <Button label="Create" @click="onAddPresentation" size="small">
                                <template #icon><span class="material-symbols-outlined">check</span></template>
                            </Button>
                            <Button label="Cancel" outlined @click="cancelCreate" size="small">
                                <template #icon><span class="material-symbols-outlined">close</span></template>
                            </Button>
                        </template>

                        <Menu ref="actionMenu" :model="presentationActions" popup />
                    </div>
                </div>

                <draggable class="show-slots inset-control" v-model="selectedOrder" item-key="uniqueId" group="scenes"
                    handle=".grab-handle" draggable=".show-slot" ghost-class="slot-ghost" :animation="200"
                    :disabled="!selectedPresentation">

                    <template #item="{ element, index }">
                        <div class="show-slot">
                            <span class="slot-number">{{ index + 1 }}</span>

                            <div class="slot-content">
                                <SceneView :scene="sceneById.get(element.id) ?? null" :draggable="true"
                                    @edit-scene="s => emit('edit-scene', s)" :availableModes="['row', 'grid', 'flow']"
                                    :mode="modeOf('sw', element.uniqueId)"
                                    @update:mode="m => setMode('sw', element.uniqueId, m)" />
                            </div>

                            <Button icon="pi pi-times" text rounded size="small" severity="secondary"
                                aria-label="Remove" @click="removeItem(index)" />
                        </div>
                    </template>

                    <template #footer>

                        <div v-if="!selectedPresentation" class="show-slot is-empty">
                            <div class="slot-drop">
                                <div>Create or select a scene show first</div>
                            </div>
                        </div>

                        <div v-else="selectedPresentation" class="show-slot is-empty">
                            <span class="slot-number">{{ selectedOrder.length + 1 }}</span>
                            <div class="slot-drop">
                                <div>Drop a scene here</div>
                            </div>
                        </div>

                    </template>
                </draggable>

            </SplitterPanel>

        </Splitter>
    </div>
</template>

<style scoped>
.builder-container {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
}

.scene-list,
.show-slots {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px;
    overflow-y: auto;
    height: 100%;
}

.show-slot {
    display: flex;
    align-items: center;
    gap: var(--space-small);
}

.slot-number {
    flex: 0 0 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border-radius: var(--br-small);
    background: var(--p-primary-500);
    color: white;
    font-family: 'Fira Code', monospace;
}

.slot-content {
    flex: 1;
    min-width: 0;
}

/* empty "next" slot */
.show-slot.is-empty .slot-number {
    background: transparent;
    border: 1px dashed var(--p-primary-300);
    color: var(--p-primary-400);
}

.slot-drop {
    flex: 1;
    height: 52px;
    display: flex;
    flex-direction: row;
    gap: var(--space-large);
    align-items: center;
    justify-content: space-between;
    padding: 0 var(--space-small);
    border: 1px dashed var(--p-primary-300);
    border-radius: var(--br-medium);
    color: var(--p-primary-400);
}

/* placeholder shown where the row will land */
.slot-ghost {
    opacity: 0.4;
}

.presentation-bar {
    display: flex;
    gap: var(--space-small);
    align-items: center;
}

.bar-actions {
    display: flex;
    flex: 0 0 auto;
    gap: var(--space-small);
    align-items: center;
    margin-left: auto;
}

.presentation-option {
    display: flex;
    flex-direction: row;
    gap: var(--space-small);
    align-items: center;

    :nth-child(1) {
        font-weight: 600;
    }

    :nth-child(2) {
        font-size: var(--fs-small);
        color: var(--text-color-secondary);
    }

}
</style>