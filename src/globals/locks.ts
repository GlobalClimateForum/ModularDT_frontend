import { ref, type Ref } from 'vue'

export interface Lock {
    id: number
    locker: string
}

const slideLocks = ref<Lock[]>([])
export const sceneLocks = ref<Lock[]>([])
//const presentationLocks = ref<Lock[]>([])
const slideshowLocks = ref<Lock[]>([])

function lockItem(locks: Ref<Lock[]>, item_id: number, locker_id: string) {
    const index = locks.value.findIndex((existing) => existing.id === item_id)
    if (index < 0) {
        locks.value.push({ id: item_id, locker: locker_id })
    }
}

function unlockItem(locks: Ref<Lock[]>, item_id: number) {
    const index = locks.value.findIndex((existing) => existing.id === item_id)
    if (index >= 0) {
        locks.value.splice(index, 1)
    }
}

function itemLocked(locks: Ref<Lock[]>, item_id: number) {
    return locks.value.some(s => s.id === item_id)
}

function itemLockedBySomeoneElse(locks: Ref<Lock[]>, item_id: number, locker_id: string) {
    return locks.value.some(s => (s.id === item_id) && (s.locker !== locker_id))
}

export const lockSlide = (slide_id: number, locker_id: string) => lockItem(slideLocks, slide_id, locker_id)
export const unlockSlide = (slide_id: number) => unlockItem(slideLocks, slide_id)
export const slideLocked = (slide_id: number) => itemLocked(slideLocks, slide_id)

export const lockScene = (scene_id: number, locker_id: string) => lockItem(sceneLocks, scene_id, locker_id)
export const unlockScene = (scene_id: number) => unlockItem(sceneLocks, scene_id)
export const sceneLocked = (scene_id: number) => itemLocked(sceneLocks, scene_id)

export const lockSlideshow = (scene_id: number, locker_id: string) => lockItem(slideshowLocks, scene_id, locker_id)
export const unlockSlideshow = (scene_id: number) => unlockItem(slideshowLocks, scene_id)
export const slideshowLocked = (scene_id: number) => itemLocked(slideshowLocks, scene_id)
export const slideshowLockedBySomeoneElse = (scene_id: number, locker_id: string) => itemLockedBySomeoneElse(slideshowLocks, scene_id, locker_id)

