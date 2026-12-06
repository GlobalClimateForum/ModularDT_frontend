import { type Ref } from 'vue'
import { type TaggedItemInterface } from '@/generics/interfaceItem'

export function removeTagFromItem<T extends TaggedItemInterface> (items: Ref<T[]>, id: Number, tagToRemove: string) {
  const itemIndex = items.value.findIndex(item => item.id === id);
  if (itemIndex !== -1) {
    const sceneTagIndex = items.value[itemIndex].tags.findIndex(tag => tag.toLowerCase() === tagToRemove.toLowerCase());
    if (sceneTagIndex !== -1) {
      items.value[itemIndex].tags.splice(sceneTagIndex, 1)
    }
  }
}