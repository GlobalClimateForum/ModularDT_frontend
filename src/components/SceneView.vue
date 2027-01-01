<script lang="ts" setup>
import type { Scene } from '@/services/scene_service';
import { computed, ref, watch, onMounted, onBeforeUnmount, toRaw } from 'vue';
import { settings } from '@/globals/settings'
import { useToast } from 'primevue/usetoast';
import { sendModeratorMessage } from '@/services/moderator_service'
import { updateScene, deleteScene } from "@/services/scene_service";
import { useI18n } from 'vue-i18n';
import { scenes } from '@/globals/scenes';
import { useItemDeletion } from '@/generics/deleteItem';

import SlideView from '@/components/SlideView.vue';
import Menu from 'primevue/menu';
import Button from 'primevue/button';
import { backgroundSlideMonitor } from '@/globals/background';

const toast = useToast();
const { onConfirmDeleteItem } = useItemDeletion();
const { t } = useI18n();

const props = withDefaults(defineProps<{
    scene: Scene | null,
    mode: 'flow' | 'row' | 'grid',
    availableModes: ('flow' | 'row' | 'grid')[]
    draggable: boolean
}>(), {
    scene: null,
    mode: 'row',
    draggable: false,
    availableModes: () => ['flow', 'grid']
});

const emit = defineEmits<{
    'edit-scene': [scene: Scene];
    'update:mode': [mode: 'flow' | 'row' | 'grid'];
}>();

const actionMenu = ref<InstanceType<typeof Menu> | null>(null)

const modes = [
    { value: 'flow', icon: 'dynamic_feed', label: 'Flow view' },
    { value: 'grid', icon: 'grid_view', label: 'Grid view' },
    { value: 'row', icon: 'remove', label: 'Row view' },
] as const

const actions = [
    { label: 'Edit scene', icon: 'edit', command: () => props.scene && onEditScene(props.scene) },
    { label: 'Duplicate scene', icon: 'content_copy', command: () => props.scene && onDuplicateEditScene(props.scene) },
    { separator: true },
    { label: 'Delete scene', icon: 'delete', class: 'menu-danger', command: () => props.scene && onDeleteScene(props.scene) },
]
const FLOW_HEIGHT = 340 // header + carousel; leaves room for the 1.3× hover

const currentMode = ref(props.mode)

const otherModes = computed(() => modes.filter(m => m.value !== currentMode.value && props.availableModes.includes(m.value)));

const header = ref<HTMLElement | null>(null)
const carousel = ref<HTMLElement | null>(null)
const headerHeight = ref(0)
const contentHeight = ref(0)
let observer: ResizeObserver | undefined

const gridedSlides = computed(() => {
    const grid = Array(settings.value.number_of_screens).fill(null)

    props.scene?.slides?.forEach(slide => {
        if (slide && slide.position && slide.position <= settings.value.number_of_screens) {
            grid[slide.position - 1] = slide
        }
    })

    return grid
})

const visibleSlots = computed(() => {
    const slots = gridedSlides.value.map((slot, index) => ({ slot, index }))
    return currentMode.value === 'row' ? slots.filter(s => s.slot) : slots
})

const assignedCount = computed(() => gridedSlides.value.filter(Boolean).length)

const columns = computed(() =>
    Math.ceil(Math.sqrt(gridedSlides.value.length || 1))
)

const containerHeight = computed(() => {
    if (currentMode.value === 'flow') return `${FLOW_HEIGHT}px`
    return contentHeight.value ? `${headerHeight.value + contentHeight.value}px` : 'auto'
})

function switchMode(m: 'flow' | 'row' | 'grid') {
    currentMode.value = m
    emit('update:mode', m)
}

// Scene actions

async function onDeleteScene(scene: Scene) {
    const deleted = await onConfirmDeleteItem("scene", deleteScene, scene)
    if (deleted) scenes.value = scenes.value.filter(s => s.id !== scene.id)
}

function onRowEditSaveScene(event: any) {
    const { id, name } = event.newData
    if (name.trim() === event.data.name) {
        toast.add({ severity: 'warn', summary: 'Warning', detail: t('moderator.names_are_identical'), life: 4000 });
    } else if (name.trim() === "") {
        toast.add({ severity: 'error', summary: 'Error', detail: t('moderator.name_is_empty'), life: 4000 });
    } else if (scenes.value.some(s => s.name === name.trim())) {
        toast.add({ severity: 'error', summary: 'Error', detail: t('moderator.scene') + t('moderator.name_already_exists'), life: 4000 });
    } else {
        updateScene(id, { name: name }).then(() => {
            toast.add({ severity: 'success', summary: 'Success', detail: 'Scene updated successfully', life: 3000 });
            sendModeratorMessage({
                event_type: "update",
                command: "update_scene",
                sceneid: id
            })
        }).catch(error => {
            toast.add({ severity: 'error', summary: 'Error', detail: 'Failed to update scene', life: 3000 });
            console.error("Error updating scene:", error)
        })
    }
}

function onEditScene(scene: Scene) {
    emit('edit-scene', { ...scene });
}

function onDuplicateEditScene(scene: Scene) {
    if (scene.id) {
        const new_scene = structuredClone(toRaw(scene))
        new_scene.name = `${scene.name} (${t('moderator.copy')})`
        new_scene.id = undefined
        emit('edit-scene', { ...new_scene });
    }
}

watch(() => props.mode, m => currentMode.value = m)

onMounted(() => {
    // header reports 0 while hidden (row mode), so the sum is always right
    observer = new ResizeObserver(entries => {
        for (const entry of entries) {
            const height = entry.borderBoxSize[0].blockSize
            if (entry.target === header.value) headerHeight.value = height
            else contentHeight.value = height
        }
    })
    if (header.value) observer.observe(header.value)
    if (carousel.value) observer.observe(carousel.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
    <div class="flow-container" :class="`mode-${currentMode}`" :style="{ height: containerHeight }">

        <!-- Header bar (flow + grid mode) -->
        <header v-show="currentMode !== 'row'" ref="header" class="flow-header">
            <span v-if="draggable" class="grab-handle" aria-hidden="true"></span>
            <span class="scene-name">{{ scene?.name }}</span>
            <span class="scene-count">{{ assignedCount }}/{{ gridedSlides.length }}</span>

            <div class="header-controls">
                <Button v-for="m in otherModes" :key="m.value" :aria-label="m.label" size="small" rounded text
                    @click="switchMode(m.value)">
                    <template #icon>
                        <i class="material-symbols-outlined">{{ m.icon }}</i>
                    </template>
                </Button>
            </div>
        </header>

        <!-- Scrollable area holding the monitors -->
        <div class="carousel-viewport">
            <div ref="carousel" :class="`${currentMode}-carousel`"
                :style="{ '--num-slides': visibleSlots.length, '--cols': columns }">

                <div v-for="({ slot, index }, pos) in visibleSlots" :key="index" class="monitor-item"
                    :style="{ '--i': pos, zIndex: visibleSlots.length - pos }">

                    <SlideView class="slide" v-if="slot" :preview="false" :slide="slot" :sections="slot.sections ?? []"
                        :background_slide="backgroundSlideMonitor ?? null"
                        :background_sections="backgroundSlideMonitor?.sections ?? []" :showFrame="false"
                        :thumbnail="true" />

                    <SlideView class="slide" v-else :preview="false" :slide="backgroundSlideMonitor ?? null"
                        :sections="backgroundSlideMonitor?.sections ?? []" :showFrame="false" :background_slide="null"
                        :background_sections="[]"/>

                    <div class="monitor-info">
                        {{ index + 1 }}
                    </div>

                </div>

                <!-- Overlay (row mode) -->
                <div v-if="currentMode === 'row'" class="row-blur-overlay">
                    <div class="scene-meta">
                        <span class="grab-handle" aria-hidden="true"></span>
                        <span class="scene-name">{{ scene?.name }}</span>
                        <span class="scene-count">{{ assignedCount }}/{{ gridedSlides.length }}</span>
                    </div>

                    <div class="row-controls">
                        <Button v-for="m in otherModes" :key="m.value" size="small" rounded text
                            @click="switchMode(m.value)">
                            <template #icon>
                                <i class="material-symbols-outlined">{{ m.icon }}</i>
                            </template>
                        </Button>

                        <Button size="small" rounded text aria-label="Scene actions"
                            @click="actionMenu?.toggle($event)">
                            <template #icon><span class="material-symbols-outlined">more_vert</span></template>
                        </Button>
                        <Menu ref="actionMenu" :model="actions" popup>
                            <template #itemicon="{ item }">
                                <span class="material-symbols-outlined">{{ item.icon }}</span>
                            </template>
                        </Menu>
                    </div>

                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
/* ── Container ─────────────────────────────────────────── */

.flow-container {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    overflow: hidden;
    box-sizing: content-box;
    transition: height 0.3s ease;
    border: 1px solid var(--p-primary-500);
    border-radius: var(--br-medium);
}

.carousel-viewport {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    overflow-x: auto;
    overflow-y: hidden;
    background-color: var(--p-primary-50);
}

/* ── Shared bits ───────────────────────────────────────── */

.grab-handle {
    flex: 0 0 auto;
    width: 10px;
    height: 18px;
    /* currentColor: white on the row overlay, text colour in the header */
    background-image: radial-gradient(circle, currentColor 1.5px, transparent 1.6px);
    background-size: 5px 6px;
    cursor: grab;
    pointer-events: auto;
}

.grab-handle:active {
    cursor: grabbing;
}

.scene-name {
    min-width: 0;
    font-weight: 600;
    font-size: var(--fs-medium);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.scene-count {
    flex: 0 0 auto;
    padding: 2px 8px;
    border-radius: 999px;
    font-family: 'Fira Code', monospace;
    font-size: var(--fs-small);
}

/* ── Monitor tile ──────────────────────────────────────── */

.monitor-item {
    position: relative;
    flex: 0 0 auto;
    width: 320px;
    aspect-ratio: 16 / 9;
    border-radius: var(--br-small);
    overflow: hidden;
    background: rgba(0, 0, 0, 0.1);
    backdrop-filter: blur(20px);
    box-shadow: inset 0 0 12px 2px rgba(0, 0, 0, 0.1), inset 0 0 0 1px rgba(255, 255, 255, 0.1);
    transition: transform 0.3s ease, margin 0.3s ease;
}

.dark-mode .monitor-item {
    box-shadow: var(--shadow-light);
}

.slide {
    width: 100%;
    height: 100%;
}

.monitor-info {
    position: absolute;
    top: 0;
    right: 0;
    left: auto;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 0 0 0 10px;
    background-color: rgba(0, 0, 0, 0.3);
    backdrop-filter: blur(10px);
    box-shadow: var(--shadow);
    color: white !important;
    font-family: 'Fira Code', monospace;
    font-size: var(--font-size-large);
}

.dark-mode .monitor-info {
    color: var(--text-color) !important;
    background-color: rgba(0, 0, 0, 0.5);
}

/* ── Flow mode ─────────────────────────────────────────── */

.flow-header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--space-small);
    padding: var(--space-small);
    border-bottom: 1px solid color-mix(in srgb, var(--p-primary-500) 30%, transparent);
    background: var(--p-primary-500);
    color: white;

    .grab-handle {
        opacity: 0.5;
    }

    .scene-count {
        background: var(--p-primary-100);
        margin-left: auto;
        color: var(--p-primary-600);
    }
}

.header-controls {
    display: flex;
    gap: 4px;
    margin-left: auto;
}

.flow-carousel {
    display: flex;
    align-items: center;
    margin-inline: auto;
    padding: var(--space-medium) var(--space-large);
    padding-inline-end: calc(var(--space-large) + 100px);
    perspective: 1200px;

    .monitor-item {
        transform: rotateY(-25deg);
        transform-origin: center left;
    }

    .monitor-item+.monitor-item {
        margin-left: -140px;
    }

    .monitor-item:hover {
        transform: rotateY(0deg) translateY(var(--space-small)) scale(1.3);
        z-index: 999 !important;
    }
}

/* ── Grid mode ─────────────────────────────────────────── */

.grid-carousel {
    display: grid;
    grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
    gap: var(--space-medium);
    box-sizing: border-box;
    width: 100%;
    max-width: calc(var(--cols, 3) * 320px + 2 * var(--space-large));
    padding: var(--space-large);
    margin-inline: auto;

    .monitor-item {
        width: 100%;
    }
}

/* ── Row mode ──────────────────────────────────────────── */

.row-carousel {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    height: 50px;
    overflow: hidden;

    .monitor-item+.monitor-item {
        margin-left: min(0px, calc((100% - var(--num-slides) * 320px) / (var(--num-slides) - 1)));
    }
}

.row-blur-overlay {
    position: absolute;
    inset: 0;
    z-index: 1000;
    display: flex;
    align-items: center;
    background: linear-gradient(to right,
            color-mix(in srgb, var(--p-primary-500) 40%, transparent) 0%,
            color-mix(in srgb, var(--p-primary-500) 30%, transparent) 50%),
        color-mix(in srgb, var(--p-primary-500) 40%, transparent) 100%;
    pointer-events: none;
}

.scene-meta {
    display: flex;
    align-items: center;
    gap: var(--space-small);
    min-width: 0;
    padding-inline: var(--space-small) var(--space-medium);
    color: white;

    .scene-count {
        background: var(--p-primary-100);
        color: var(--p-primary-500);
    }
}

.row-controls {
    display: flex;
    gap: var(--space-small);
    margin-left: auto;
    padding-inline-end: var(--space-small);
    pointer-events: auto;
}

.row-controls .p-button {
    padding: var(--space-medium);
}

.header-controls,
.row-controls {
    --p-button-text-primary-color: white;
    --p-button-text-primary-hover-background: var(--p-primary-600);
}

.header-controls .material-symbols-outlined,
.row-controls .material-symbols-outlined {
    color: inherit;
}
</style>