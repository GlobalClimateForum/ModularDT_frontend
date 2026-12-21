<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from 'vue'
import { Cropper } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'
import '@/assets/main.css'
import Button from 'primevue/button'
import axios from 'axios'
import type { Slide, SlideSection } from '@/services/slide_service'
import { uploadSlideImage } from '@/services/image_service'

const props = withDefaults(defineProps<{
    slide: Slide,
    slideSection?: SlideSection,
    slideSections?: SlideSection[],
}>(), {
    slideSections: () => [],
})

const emit = defineEmits<{ sectionUpdated: [changes: Partial<SlideSection>] }>()

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

const fileInput = ref<HTMLInputElement | null>(null)
const imageSrc = ref<string | null>(null)
const fileName = ref('')
const dragging = ref(false)
const cropper = ref<InstanceType<typeof Cropper> | null>(null)
const uploading = ref(false)
const uploadError = ref('')

const sectionExtent = computed(() => {
    const { width, height } = props.slide
    if (props.slideSection) {
        return { width: props.slideSection.width_fraction * width, height }
    }
    if (props.slideSections.length > 0) {
        const total = props.slideSections.reduce((sum, s) => sum + s.width_fraction, 0)
        return { width: total * width, height }
    }
    return { width, height }
})

const stencilSize = computed(() => {
    const { width, height } = sectionExtent.value
    const scale = Math.min(640 / width, 400 / height)
    return { width: width * scale, height: height * scale }
})

function setFile(file?: File) {
    if (!file) return
    if (!TYPES.includes(file.type)) { uploadError.value = 'Use a JPEG, PNG or WebP image'; return }
    if (file.size > MAX_BYTES) { uploadError.value = 'Image is larger than 10 MB'; return }

    uploadError.value = ''
    if (imageSrc.value) URL.revokeObjectURL(imageSrc.value)
    fileName.value = file.name
    imageSrc.value = URL.createObjectURL(file)
}

function onFileInput(e: Event) {
    const input = e.target as HTMLInputElement
    setFile(input.files?.[0])
    input.value = '' // lets you pick the same file again
}

function onDrop(e: DragEvent) {
    dragging.value = false
    setFile(e.dataTransfer?.files[0])
}

onBeforeUnmount(() => {
    if (imageSrc.value) URL.revokeObjectURL(imageSrc.value)
})

async function exportImage() {
    const canvas = cropper.value?.getResult().canvas
    if (!canvas) return

    // Draw the crop onto a canvas of the exact target size
    const out = document.createElement('canvas')
    out.width = Math.round(sectionExtent.value.width)
    out.height = Math.round(sectionExtent.value.height)
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#fff' // JPEG has no transparency
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(canvas, 0, 0, out.width, out.height)

    const blob = await new Promise<Blob | null>(r => out.toBlob(r, 'image/jpeg', 0.92))
    if (!blob) return

    uploading.value = true
    uploadError.value = ''
    try {
        const path = await uploadSlideImage(blob)
        emit('sectionUpdated', { content_path: path })
    } catch (e) {
        uploadError.value = axios.isAxiosError(e)
            ? e.response?.data?.error ?? e.message
            : 'Image upload failed'
    } finally {
        uploading.value = false
    }
}
</script>

<template>
    <div class="editor-container">
        <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onFileInput" />

        <!-- Empty state: one drop area -->
        <div v-if="!imageSrc" class="dropzone" :class="{ dragging }" @click="fileInput?.click()"
            @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
            <i class="material-symbols-outlined">add_photo_alternate</i>
            <span>Drop an image here or <u>browse</u></span>
            <small>JPEG, PNG or WebP, up to 10 MB</small>
        </div>

        <!-- Image chosen: file bar, cropper, action bar -->
        <template v-else>
            <div class="bar">
                <span class="file-name">
                    <i class="material-symbols-outlined">image</i>{{ fileName }}
                </span>
                <div class="header-bar-actions">
                    <Button label="Replace" outlined size="small" @click="fileInput?.click()">
                        <template #icon><i class="material-symbols-outlined">swap_horiz</i></template>
                    </Button>
                    <Button label="set extent" size="small" :loading="uploading" @click="exportImage">
                        <template #icon><i class="material-symbols-outlined">image_arrow_up</i></template>
                    </Button>
                </div>
            </div>

            <Cropper ref="cropper" class="cropper inset-control" :src="imageSrc"
                :key="`${imageSrc}-${sectionExtent.width}x${sectionExtent.height}`" :stencil-props="{
                    aspectRatio: sectionExtent.width / sectionExtent.height,
                    handlers: {}, movable: false, resizable: false
                }" :stencil-size="stencilSize" image-restriction="stencil" />

            <small class="hint">Scroll to zoom, drag to move</small>
        </template>

        <small v-if="uploadError" class="error">{{ uploadError }}</small>
    </div>
</template>

<style>
.editor-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-medium);
    min-height: 0;
    height: 100%;
}

.header-bar-actions {
    display: flex;
    gap: var(--space-small);
}

.dropzone {
    height: 400px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-small);
    border: 1px dashed var(--p-primary-300);
    border-radius: var(--space-medium);
    color: var(--p-text-muted-color);
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
}

.dropzone>* {
    pointer-events: none;
}

/* stops flicker while dragging */
.dropzone:hover,
.dropzone.dragging {
    border-color: var(--p-primary-500);
    background: var(--p-primary-50);
}

.dropzone .material-symbols-outlined {
    font-size: 2.5rem;
    color: var(--p-primary-500);
}

.bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-medium);
}

.file-name {
    display: flex;
    align-items: center;
    gap: var(--space-small);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: "Fira Code", monospace;
    font-size: var(--fs-small);
    color: var(--p-primary-500);

}

.hint {
    color: var(--p-text-muted-color);
}

.error {
    color: var(--p-red-500);
}

.cropper {
    height: 400px;
    width: 100%;
    border: 1px solid var(--p-primary-500);
    border-radius: var(--space-medium);
    overflow: hidden;
    background: var(--p-surface-900);
}

.cropper .vue-advanced-cropper__background {
    background: var(--p-surface-900);
}

.cropper .vue-advanced-cropper__foreground {
    background: transparent;
    backdrop-filter: blur(10px) saturate(0.0) contrast(0.0);
}


.cropper .vue-preview__wrapper {
    border: 2px solid var(--p-primary-500);
    border-radius: var(--br-medium);
    box-shadow: var(--shadow-controls-inset);
}
</style>