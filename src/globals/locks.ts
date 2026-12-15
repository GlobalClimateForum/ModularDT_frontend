import { ref, type Ref } from 'vue'

export interface Lock {
    id: number
    locker: string
}

const slideLocks = ref<Lock[]>([])
const sceneLocks = ref<Lock[]>([])
const presentationLocks = ref<Lock[]>([])
const slideshowLocks = ref<Lock[]>([])

const moderatorsAlive = ref<Map<string, number> > (new Map())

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

function removeAllLocksByLocker(locks: Ref<Lock[]>, lockerid: string) {
    for (let i=0; i<locks.value.length; i++) {
        if (locks.value[i].locker === lockerid) {
            locks.value.splice(i, 1)
            i--
        }
    }
}

export const lockSlide = (slide_id: number, locker_id: string) => lockItem(slideLocks, slide_id, locker_id)
export const unlockSlide = (slide_id: number) => unlockItem(slideLocks, slide_id)
export const slideLocked = (slide_id: number) => itemLocked(slideLocks, slide_id)
export const slideLockedBySomeoneElse = (slide_id: number, locker_id: string) => itemLockedBySomeoneElse(slideLocks, slide_id, locker_id)
export const removeAllSlidesLocksByLocker = (locker_id: string) => removeAllLocksByLocker(slideLocks, locker_id)

export const lockScene = (scene_id: number, locker_id: string) => lockItem(sceneLocks, scene_id, locker_id)
export const unlockScene = (scene_id: number) => unlockItem(sceneLocks, scene_id)
export const sceneLocked = (scene_id: number) => itemLocked(sceneLocks, scene_id)
export const sceneLockedBySomeoneElse = (scene_id: number, locker_id: string) => itemLockedBySomeoneElse(sceneLocks, scene_id, locker_id)
export const removeAllScenesLocksByLocker = (locker_id: string) => removeAllLocksByLocker(sceneLocks, locker_id)

export const lockSlideshow = (slideshow_id: number, locker_id: string) => lockItem(slideshowLocks, slideshow_id, locker_id)
export const unlockSlideshow = (slideshow_id: number) => unlockItem(slideshowLocks, slideshow_id)
export const slideshowLocked = (slideshow_id: number) => itemLocked(slideshowLocks, slideshow_id)
export const slideshowLockedBySomeoneElse = (slideshow_id: number, locker_id: string) => itemLockedBySomeoneElse(slideshowLocks, slideshow_id, locker_id)
export const removeAllSlideshowLocksByLocker = (locker_id: string) => removeAllLocksByLocker(slideshowLocks, locker_id)

export function setModeratorAlive(moderator_id: string, x: number) {
    moderatorsAlive.value.set(moderator_id, x)
}

export function checkModeratorAlive() {
    const now = new Date().getTime()
    for (const [moderator_id, timestamp] of moderatorsAlive.value) {
        // 10000 ms = 10 ms
        if (now - timestamp > 10000) {
            console.log("Moderator ", moderator_id, " died.")
            moderatorsAlive.value.delete(moderator_id)
            removeAllSlidesLocksByLocker(moderator_id)
            removeAllScenesLocksByLocker(moderator_id)
            removeAllSlideshowLocksByLocker(moderator_id)
        }
    }
}


