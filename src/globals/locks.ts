import { ref, type Ref } from 'vue'

export interface Lock {
    id: number
    locker: string
}

const slideLocks = ref<Lock[]>([])

function lockItem(locks: Ref<Lock[]>, item_id: number, locker_id: string) {
    const index = locks.value.findIndex((existing) => existing.id === item_id)
    if (index < 0) {
        slideLocks.value.push({ id: item_id, locker: locker_id })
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

export const lockSlide = (slide_id: number, locker_id: string) => lockItem(slideLocks, slide_id, locker_id)
export const unlockSlide = (slide_id: number) => unlockItem(slideLocks, slide_id)
export const slideLocked = (slide_id: number) => itemLocked(slideLocks, slide_id)



