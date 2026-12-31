<script setup lang="ts">
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import InputText from 'primevue/inputtext';
import { useToast } from 'primevue/usetoast';
import SplitterPanel from 'primevue/splitterpanel';
import Splitter from 'primevue/splitter';
import Button from 'primevue/button';
//import { useConfirm } from "primevue/useconfirm";
import Chip from 'primevue/chip';
import { computed, ref, toRaw } from 'vue';
import { useI18n } from 'vue-i18n';
// globals and services
import { formatDate } from '@/utils/date_utils';
import { getSlideById, slides, selectedSlideInSlideManager } from '@/globals/slides'
import { updateSlide, deleteSlide } from "@/services/slide_service";
import { addTagToSlide, removeTagFromSlide } from "@/services/tag_service";
import { filterLogicSlideManager, filterLogicSlideManagerKeywords, filterLogicSlideManagerTags, filtersSlideManager, useFilteredSlides } from '@/globals/filters';
import { useItemDeletion } from '@/generics/deleteItem'
import { sendModeratorAndHomeMessage } from '@/services/moderator_service'
import type { Slide } from "@/services/slide_service"
import { selectedTagsInSlideManager } from '@/globals/tags';
import { slideLockedBySomeoneElse } from '@/globals/locks';
import { backgroundSlideMonitor, backgroundSlideParticipant } from '@/globals/background';
import '@/assets/main.css'
// components
import SlideView from '@/components/SlideView.vue';
import TagView from '@/components/TagView.vue';
import GenericSearch from '@/components/GenericSearch.vue';
import { settings } from '@/globals/settings';


// Define Input Proerties
const props = defineProps({
    moderatorClientId: {
        type: String,
        default: ""
    }
})

const emit = defineEmits<{ 'edit-slide': [slide: Slide, moderatorClientId: String] }>()


const { onConfirmDeleteItem } = useItemDeletion();
const { t } = useI18n();
const editingRows = ref<Slide[]>([]);
const toast = useToast();
const filteredSlides = useFilteredSlides(filtersSlideManager, selectedTagsInSlideManager, filterLogicSlideManager, filterLogicSlideManagerKeywords, filterLogicSlideManagerTags)
const lockedID = ref<number | null>(null)

/*
const previewBackgroundSlide = computed<Slide | undefined>(() => {
    const slide = selectedSlideInSlideManager.value;
    return slide?.background === 'monitor'
        ? backgroundSlideMonitor.value
        : slide?.background === 'participant'
            ? backgroundSlideParticipant.value
            : undefined
})*/

const previewBackgroundSlide = computed<Slide | null>(() => {
    const slide = selectedSlideInSlideManager.value;
    const id = slide?.background === 'monitor'
        ? settings.value.background_monitor_slide
        : slide?.background === 'participant'
            ? settings.value.background_participant_slide
            : ''
    return id ? slides.value.find(slide => slide.id === id) ?? null : null
})


function onRowEditInit(event: any) {
    sendModeratorAndHomeMessage({
        'event_type': 'lock',
        'command': 'lock_slide',
        'slide_id': event.data.id,
        'locker_id': props.moderatorClientId
    })
    lockedID.value = event.data.id
}

function onRowEditCancel(event: any) {
    sendModeratorAndHomeMessage({
        'event_type': 'unlock',
        'command': 'unlock_slide',
        'slide_id': event.data.id,
        'locker_id': props.moderatorClientId
    })
    lockedID.value = null
}

function onRowEditSaveSlide(event: any) {
    const { id, name } = event.newData
    if (name.trim() === event.data.name) {
        toast.add({ severity: 'warn', summary: 'Warning', detail: t('moderator.names_are_identical'), life: 4000 });
    } else if (name.trim() === "") {
        toast.add({ severity: 'error', summary: 'Error', detail: t('moderator.name_is_empty'), life: 4000 });
    } else if (slides.value.some(s => s.name === name.trim())) {
        toast.add({ severity: 'error', summary: 'Error', detail: t('moderator.slide') + t('moderator.name_already_exists'), life: 4000 });
    } else {
        updateSlide(id, { name: name }, getSlideById(id)?.sections ?? []).then(() => {
            toast.add({ severity: 'success', summary: 'Success', detail: 'Scene updated successfully', life: 3000 });
            sendModeratorAndHomeMessage({
                event_type: "update",
                command: "update_slide",
                slideid: id
            })
        }).catch(error => {
            toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to update scene', life: 3000 });
            console.error("Error updating scene:", error)
        })
    }
    sendModeratorAndHomeMessage({
        'event_type': 'unlock',
        'command': 'unlock_slide',
        'slide_id': event.data.id,
        'locker_id': props.moderatorClientId
    })
    lockedID.value = null
}

function onEditSlide(slide: Slide) {
    emit('edit-slide', { ...slide, sections: slide.sections || [] }, props.moderatorClientId);
}

async function onConfirmDeleteSlide(slide: Slide) {
    const deleted = await onConfirmDeleteItem("slide", deleteSlide, slide)

    if (deleted) {
        sendModeratorAndHomeMessage({
            event_type: "delete",
            command: "delete_slide",
            slideid: slide.id
        })
        if (selectedSlideInSlideManager.value?.id === slide.id) {
            selectedSlideInSlideManager.value = null;
        }
    }
}

function onDuplicateEditSlide(slide: Slide) {
    if (slide.id) {
        const new_slide = structuredClone(toRaw(slide))
        new_slide.name = `${slide.name} (${t('moderator.copy')})`
        new_slide.id = undefined
        emit('edit-slide', { ...new_slide, sections: new_slide.sections || [] }, props.moderatorClientId);
    }
}

function onTagRemoved(removedTag: string) {
    sendModeratorAndHomeMessage({
        event_type: "remove",
        command: "remove_tag_from_slide",
        tag: removedTag,
        sceneid: selectedSlideInSlideManager.value?.id
    })
    if (selectedSlideInSlideManager.value) {
        selectedSlideInSlideManager.value.tags = selectedSlideInSlideManager.value.tags.filter(tag => tag !== removedTag);
    }

    if (selectedSlideInSlideManager.value?.id) {
        removeTagFromSlide(selectedSlideInSlideManager.value.id, removedTag)
    }
}

function onTagAdded(addedTag: string) {
    sendModeratorAndHomeMessage({
        event_type: "add",
        command: "add_tag_to_scene",
        tag: addedTag,
        sceneid: selectedSlideInSlideManager.value?.id
    })

    if (selectedSlideInSlideManager.value) {
        selectedSlideInSlideManager.value.tags = [...selectedSlideInSlideManager.value.tags, addedTag];
    }

    if (selectedSlideInSlideManager.value?.id) {
        addTagToSlide(selectedSlideInSlideManager.value.id, addedTag)
    }
}

// Apply built-in PrimeVue disabled styling or a custom class
const rowClass = (data) => {
    return [{ 'p-disabled': slideLockedBySomeoneElse(data.id, props.moderatorClientId) }];
};
</script>



<template>
    <Splitter class="dashboard" :gutterSize="2" stateKey="slide-manager-splitter" stateStorage="local">

        <SplitterPanel class="sub-panel" :size="35">
            <DataTable v-if="filteredSlides.length > 0" :value="filteredSlides" dataKey="id" scrollable
                scrollHeight="flex" responsiveLayout="scroll" editMode="row" @row-edit-init="onRowEditInit"
                @row-edit-save="onRowEditSaveSlide" @row-edit-cancel="onRowEditCancel" class="slide-table"
                v-model:editingRows="editingRows" v-model:selection="selectedSlideInSlideManager" :rowClass="rowClass"
                selectionMode="single">

                <Column field="name" header="">
                    <template #editor="slotProps">
                        <InputText v-model="slotProps.data.name" />
                    </template>
                    <template #body="slotProps">
                        <div class="slide-info">
                            <span class="slide-id">{{ slotProps.data.id }}</span><br>
                            <span style="font-weight: 600;">{{ slotProps.data.name }}</span><br>
                        </div>
                        <span style="font-size: 0.875rem; color: #64748b;">Updated {{
                            formatDate(slotProps.data.updated_at) }}</span>
                        <!-- <div style="width: 100%; display: flex; flex-wrap: wrap; gap: 0.25rem; margin-top: 0.25rem;">
                            <Tag :severity="slotProps.data.mode === 'interactive' ? 'success' : 'info'">
                                {{ slotProps.data.mode }}
                            </Tag>
                        </div> -->
                        <div class="slide-tags">
                            <Chip v-for="tag in slotProps.data.tags" :key="tag" :label="tag" class="slide-tag" />
                        </div>
                    </template>
                </Column>

                <Column style="width: 10rem" bodyClass="flex justify-content-end white-space-nowrap"
                    editorClass="flex justify-content-end white-space-nowrap">
                    <template #body="slotProps">
                        <Button size="small" rounded text icon="pi pi-code" @click="onEditSlide(slotProps.data)" />
                        <Button size="small" rounded text icon="pi pi-clone"
                            @click="onDuplicateEditSlide(slotProps.data)" />
                        <Button size="small" rounded text icon="pi pi-pencil"
                            @click="(e) => slotProps.editorInitCallback(e)" />
                        <Button size="small" rounded text icon="pi pi-trash"
                            @click="onConfirmDeleteSlide(slotProps.data)" />
                    </template>
                    <template #editor="slotProps">
                        <Button size="small" rounded text icon="pi pi-check"
                            @click="(e) => slotProps.editorSaveCallback(e)" />
                        <Button size="small" rounded text icon="pi pi-times"
                            @click="(e) => slotProps.editorCancelCallback(e)" />
                    </template>
                </Column>

                <template #header>
                    <!-- <Button  label="Test" /> -->
                    <GenericSearch ref="searchComponent" v-model:selectedTags="selectedTagsInSlideManager"
                        v-model:filterLogic="filterLogicSlideManager"
                        v-model:filterLogicTags="filterLogicSlideManagerTags"
                        v-model:filterLogicKeywords="filterLogicSlideManagerKeywords"
                        v-model:filters="filtersSlideManager" />
                </template>
            </DataTable>
        </SplitterPanel>

        <SplitterPanel class="sub-panel">
            <div class="preview-stage" :class="{ 'with-background': !!previewBackgroundSlide }">
                <!-- Background slide layer (from global settings), if selected.
                             Same previewBackground as the content slide so both use the
                             identical bezel reservation and scaling and stay aligned. -->
                <div v-if="previewBackgroundSlide" class="background-slide">
                    <SlideView :preview="true" :slide="previewBackgroundSlide"
                        :sections="previewBackgroundSlide.sections ?? []" :showframe="false"
                        :previewBackground="true" />
                </div>
                <SlideView class="slide-preview" v-if="selectedSlideInSlideManager" :preview="true"
                    :slide="selectedSlideInSlideManager"
                    :sections="selectedSlideInSlideManager.sections ? selectedSlideInSlideManager.sections : []"
                    :showframe="false" :previewBackground="true" />
            </div>


            <TagView v-if="selectedSlideInSlideManager"
                :item="selectedSlideInSlideManager ? selectedSlideInSlideManager : null" :onAddTagApi="addTagToSlide"
                :onRemoveTagApi="removeTagFromSlide" @tagRemoved="onTagRemoved" @tagAdded="onTagAdded" />

            <div v-else class="slide-preview"
                style="display: flex; align-items: center; justify-content: center; flex-direction: column; gap: var(--space-small); color: var(--p-primary-300);">
                <i class="material-symbols-outlined">photo_frame</i>
                <span>Select a slide in the table to view it here</span>
            </div>
        </SplitterPanel>
    </Splitter>
</template>

<style scoped>
.slide-preview {
    flex: 1;
    min-height: 0;
    width: 100%;
    max-height: 500px;
    position: relative;
    z-index: 1;
}


.slide-table {
    flex: 1;
    min-height: 0;
    /* the critical line */
}

.slide-info {
    display: flex;
    flex-direction: row;
    gap: calc(var(--space-small) / 2);

    align-items: center;

    width: 100%;
}

.slide-id {
    font-size: var(--fs-small);
    font-weight: 600;
    font-family: "Fira Code", monospace;
    color: var(--p-primary-400);
}

.marp-output {
    flex: 1;
    width: 100%;
    min-height: 0;
    border-radius: var(--br-medium);
    background: transparent;
    border: 1px solid var(--surface-border, #e2e8f0);
    background-color: var(--surface, #f8fafc);
    margin-top: 0.5rem;
    overflow: hidden;
}

.preview-label {
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-color-secondary, #64748b);
    flex-shrink: 0;
}

.filter-container {
    display: flex;
    align-items: center;
    gap: var(--space-small);
    width: 100%;
    overflow: hidden;
}

:deep(.p-selectbutton) {
    flex-shrink: 0;
}

.search-reset-btn {
    flex-shrink: 0;
    width: 2.5rem;
    color: var(--p-primary-400);
}

.slide-tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-small);
    margin-top: var(--space-small);
    padding-top: var(--space-small);
}

.filter-field {
    flex: 1;
    min-width: 0;
}

.slide-tag {
    font-size: var(--fs-small);
    color: var(--p-primary-800);
    background-color: var(--p-primary-200);
    border-radius: var(--br-large);
    padding: var(--space-small) var(--space-medium);
}

.slide-overlay-container {
    position: relative;
    width: 100%;
    /* or specific width */
    height: 100%;
    /* or specific height */
}

.absolute-slide {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
}


.preview-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
}

/* The content SlideView root carries the opaque 'inset-control' panel style;
   make it see-through when a background slide is shown behind it */
.preview-stage.with-background :deep(.slide-outer) {
    background-color: transparent;
    box-shadow: none;
}

.background-slide {
    position: absolute;
    inset: 0;
    z-index: 0;
    max-height: 500px;
    pointer-events: none;
}


:deep(.p-datatable-header) {
    padding: 0.5em 0em;
    display: flex;
    gap: var(--space-small);
    border-bottom: 2px solid var(--p-primary-200);
    margin-bottom: var(--space-small);
    flex-direction: column;
    align-items: flex-end;
}


:deep(.p-datatable-thead) {
    display: none;
}

:deep(.p-datatable-row-selected) {
    background: var(--p-primary-50);
    color: var(--p-primary-900);
    box-shadow: inset 3px 0 0 var(--p-primary-400);
    font-weight: 500;
}

.rolldown-enter-active,
.rolldown-leave-active {
    transition: all 0.5s ease;
    overflow: hidden;
}

.rolldown-enter-from,
.rolldown-leave-to {
    max-height: 0;
    opacity: 0.0;
}

.rolldown-enter-to,
.rolldown-leave-from {
    max-height: 200px;
    opacity: 1;
}
</style>