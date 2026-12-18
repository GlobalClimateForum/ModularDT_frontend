<script lang="ts" setup>

import type { Slide, SlideSection } from '@/services/slide_service'

const props = defineProps<{
    slide: Slide,
    section: SlideSection,
    sectionWidth: number,
    showframe?: boolean,
    preview?: boolean
}>()

const image = computed(() => {
    if (props.section.content_path) {
        // Fetch the image from the backend, using the content_path of the section
        return props.section.content_path
    }
    return null
})


</script>


<template>
    <div class="section-wrapper">
        <img src="">
        <p>
            {{ slide }}
        </p>
        <p>{{ section }}</p>
    </div>
</template>


<style scoped>
.section-wrapper {
    position: relative;
    width: 100%;
    height: 100%;
    background: var(--p-primary-300);

    display: flex;
    flex-direction: column;
    font-size: 30px;
    color: red;
}
</style>