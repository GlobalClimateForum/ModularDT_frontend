import { settings } from '@/globals/settings'
import { liveSlidesActive, livePresentationState } from '@/globals/live_presentation';
import { sendModeratorMessage } from '@/services/moderator_service'
import { sendHomeMessage } from '@/services/home_service'
import { liveParticipantsSlideshows } from './live_participant_slideshows';

export function stateAsJSON() {
  return ({
    'settings': {
      'number_of_screens': settings.value.number_of_screens,
      'show_screen_id': settings.value.show_screen_id,
      'palette': settings.value.palette,
      'background_monitor_slide': settings.value.background_monitor_slide,
      'background_monitor_slide_on_welcome_screens': settings.value.background_monitor_slide_on_welcome_screens,
      'background_participant_slide': settings.value.background_participant_slide,
      'background_participant_slide_on_welcome_screens': settings.value.background_participant_slide_on_welcome_screens,
      'cs_url': settings.value.cs_url,
      'language': settings.value.language,
      'theme': settings.value.theme,
      'carto_api_key': settings.value.carto_api_key,
      'event_id': settings.value.event_id,
      'dev_mode': settings.value.dev_mode,
      'avatar_style': settings.value.avatar_style,
      'pin_set': settings.value.pin_set,
      'pin_length': settings.value.pin_length
    },
    'presentation': {
      'livePresentationActive': livePresentationState.value.active,
      'liveSlidesActive': liveSlidesActive.value,
      'livePresentation': livePresentationState.value.presentation,
      'current_scene': livePresentationState.value.current_scene
    },    
    live_participants: liveParticipantsSlideshows.value
    // and so on
})
}

export function updateStateForModerator() {
  sendModeratorMessage({
    'event_type': 'update',
    'command': 'update_moderator_state',
    ...stateAsJSON()
  })
}

export function updateStateForHome() {
  sendHomeMessage({
    'event_type': 'update',
    'command': 'update_home_state',
    ...stateAsJSON()
  })
}