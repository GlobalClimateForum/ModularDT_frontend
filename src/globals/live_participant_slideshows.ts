import { ref } from 'vue';
import { slideshows } from '@/globals/slideshows';
import { type Slide } from "@/services/slide_service"
import { sendParticipantMessage } from '@/services/participant_service';

export interface liveParticipantSlideshow {
  participant_seat: number;
  slideshow_id: number;
  current_slide_index: number;
}

// globale reactive variable
export const liveParticipantsSlideshows = ref<liveParticipantSlideshow[]>([]);

// This function returns always the SAME instance
export function useLiveParticipantsSlideshows() {
  return liveParticipantsSlideshows
}

export function updateLiveParticipantsSlideshows(newLiveParticipantSlideshow: liveParticipantSlideshow) {
  const index = liveParticipantsSlideshows.value.findIndex(item => item.participant_seat === newLiveParticipantSlideshow.participant_seat);

  if (index !== -1) {
    liveParticipantsSlideshows.value[index] = newLiveParticipantSlideshow;
  } else {
    liveParticipantsSlideshows.value.push(newLiveParticipantSlideshow);
  }
}

export function removeLiveParticipantsSlideshow(removedLiveParticipantSlideshow: liveParticipantSlideshow) {
  const index = liveParticipantsSlideshows.value.findIndex(item => item.participant_seat === removedLiveParticipantSlideshow.participant_seat);

  if (index !== -1) {
    liveParticipantsSlideshows.value.splice(index, 1);
  }
}

export function updateSlideInLiveParticipantsSlideshows(slide: Slide | undefined) {
  if (!slide) return;

  for (let i = 0; i < liveParticipantsSlideshows.value.length; i++) {
    const slideshow = slideshows.value.find(s => s.id === liveParticipantsSlideshows.value[i].slideshow_id);

    if (slideshow) {
      const slideIndex = slideshow.slides.findIndex(s => s.id === slide.id);
      if (slideIndex !== -1) {
        slideshow.slides[slideIndex] = { ...slide, position: slideshow.slides[slideIndex].position };
        sendParticipantMessage(liveParticipantsSlideshows.value[i].participant_seat, {
          'event_type': 'update',
          'command': 'update_slide',
          'slide': slide
        })
      }
    }
  }
}

export function liveParticipantsSlideshowsFromJSON(data: any) {
  if (!data.live_participants) return;
  liveParticipantsSlideshows.value = data.live_participants.map((item: any) => ({
    participant_seat: item.participant_seat,
    slideshow_id: item.slideshow_id,
    current_slide_index: item.current_slide_index
  }));  
}