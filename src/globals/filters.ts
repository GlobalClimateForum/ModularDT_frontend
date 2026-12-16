import { ref, type Ref, computed } from 'vue';
import { slides } from '@/globals/slides';
import { scenes } from '@/globals/scenes';
import { FilterMatchMode } from '@primevue/core/api'

export type SearchFilters = {
    global: {
        value: string | null
        matchMode: string
    }
}

function createDefaultFilters(): SearchFilters {
    return {
        global: {
            value: null,
            matchMode: FilterMatchMode.CONTAINS,
        },
    }
}

export const filtersSceneEditor = ref(createDefaultFilters())
export const filtersSceneManager = ref(createDefaultFilters())
export const filtersSceneShowEditor = ref(createDefaultFilters())
export const filtersSlideManager = ref(createDefaultFilters())
export const filtersLiveSlides = ref(createDefaultFilters())
export const filtersParticipantSlideshow = ref(createDefaultFilters())
export const filterLogicSceneEditor = ref<'and' | 'or'>('and');
export const filterLogicSceneEditorKeywords = ref<'and' | 'or'>('and');
export const filterLogicSceneEditorTags = ref<'and' | 'or'>('and');
export const filterLogicSceneManager = ref<'and' | 'or'>('and');
export const filterLogicSceneManagerKeywords = ref<'and' | 'or'>('and');
export const filterLogicSceneManagerTags = ref<'and' | 'or'>('and');
export const filterLogicSceneShowEditor = ref<'and' | 'or'>('and');
export const filterLogicSceneShowEditorKeywords = ref<'and' | 'or'>('and');
export const filterLogicSceneShowEditorTags = ref<'and' | 'or'>('and');
export const filterLogicSlideManager = ref<'and' | 'or'>('and');
export const filterLogicSlideManagerKeywords = ref<'and' | 'or'>('and');
export const filterLogicSlideManagerTags = ref<'and' | 'or'>('and');
export const filterLogicLiveSlides = ref<'and' | 'or'>('and');
export const filterLogicLiveSlidesKeywords = ref<'and' | 'or'>('and');
export const filterLogicLiveSlidesTags = ref<'and' | 'or'>('and');
export const filterLogicParticipantSlideshow = ref<'and' | 'or'>('and');
export const filterLogicParticipantSlideshowKeywords = ref<'and' | 'or'>('and');
export const filterLogicParticipantSlideshowTags = ref<'and' | 'or'>('and');


// Todo: full text search instead of slidenames?
export function useFilteredSlides(
    filters: Ref<SearchFilters>,
    selectedTags: Ref<string[]>,
    filterLogic: Ref<'and' | 'or'>,
    filterLogicKeywords: Ref<'and' | 'or'>,
    filterLogicTags: Ref<'and' | 'or'>) {
    return computed(() => {
        const q = filters.value.global.value?.toLowerCase() ?? ''
        const textOkPerSlide = slides.value.map(s => !q || s.name.toLowerCase().includes(q))
        const tagsOkPerSlide = slides.value.map(s => selectedTags.value.length === 0 || selectedTags.value.some(t => s.tags.includes(t)))
        const allOk = (filterLogic.value === 'or') ? textOkPerSlide.map((value, index) => value || tagsOkPerSlide[index] ? 1 : 0) : textOkPerSlide.map((value, index) => value && tagsOkPerSlide[index] ? 1 : 0)
        return slides.value.filter((_, index) => allOk[index]);
    })
}


export function useFilteredScenes(
    filters: Ref<SearchFilters>,
    selectedTags: Ref<string[]>,
    filterLogic: Ref<'and' | 'or'>,
    filterLogicKeywords: Ref<'and' | 'or'>,
    filterLogicTags: Ref<'and' | 'or'>) {
    return computed(() => {
        const q = filters.value.global.value?.toLowerCase() ?? ''
        const textOkPerScene = scenes.value.map(s => !q || s.name.toLowerCase().includes(q))
        const tagsOkPerScene = scenes.value.map(s => selectedTags.value.length === 0 || selectedTags.value.some(t => s.tags.includes(t)))
        const allOk = (filterLogic.value === 'or') ? textOkPerScene.map((value, index) => value || tagsOkPerScene[index] ? 1 : 0) : textOkPerScene.map((value, index) => value && tagsOkPerScene[index] ? 1 : 0)
        return slides.value.filter((_, index) => allOk[index]);
    })
}

