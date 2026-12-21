<script lang="ts" setup>

import type { Slide, SlideSection } from '@/services/slide_service'
import { computed } from 'vue'
import { API_BASE_URL } from '@/config'

const props = defineProps<{
    slide: Slide,
    section: SlideSection,
    sectionWidth: number,
    showframe?: boolean,
    preview?: boolean
}>()

const imageUrl = computed(() =>
    props.section.content_path
        ? new URL(props.section.content_path, API_BASE_URL).href
        : ''
)

</script>


<template>
    <img class="section-image" :src="imageUrl" alt="Slide Image">
</template>


<style scoped>
.section-image {
    width: 100%;
    height: 100%;
    object-fit: cover;
}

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