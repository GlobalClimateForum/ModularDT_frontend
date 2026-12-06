import { type Ref } from 'vue'
import { type TaggedItemInterface } from '@/generics/interfaceItem'

export function addTagTo<T extends TaggedItemInterface> (items: Ref<T[]>, id: Number, tagToAdd: string) {
  const itemIndex = items.value.findIndex(item => item.id === id);
  if (itemIndex !== -1) {
    const sceneTagIndex = items.value[itemIndex].tags.findIndex(tag => tag.toLowerCase() === tagToAdd.toLowerCase());
    if (sceneTagIndex === -1) {
      items.value[itemIndex].tags.push(tagToAdd)
    }
  }
}