// globals and services
import { addTagTo } from "@/generics/addTagToItem";
import { removeTagFromItem } from "@/generics/removeTagFromItem";
import { setGlobalParametersFromJSON, globalParameters, selectedGlobalParameter } from "@/globals/global_parameters";
import { stateAsJSON, updateGlobalState } from "@/globals/global_state";
import { liveParticipantsSlideshows, liveParticipantsSlideshowsFromJSON, updateLiveParticipantsSlideshows, updateSlideInLiveParticipantsSlideshows } from "@/globals/live_participant_slideshows";
import { updateLiveSlideById, gotoScene, putLiveSlide, removeLiveSlideById, removeAllLiveSlides, removeLiveSlide, startPresentation, stopPresentation, livePresentationState, liveSlidesActive, whatYouSeeOnMonitors } from "@/globals/live_presentation";
import { updateParticipantParameters } from "@/globals/participant_parameters";
import { updateParticipantsByID, participants, seatedParticipants } from "@/globals/participants";
import { updateSceneByID, selectedSceneInSceneManager, getSceneById, selectedSceneInSceneShowEditor, scenes, removeSlideFromScenesById } from "@/globals/scenes";
import { settings, settingsFromJSON } from "@/globals/settings";
import { updateSlideByID, getSlideById, slides, selectedSlideInSlideManager, selectedSlideInLiveSlides, selectedSlideInSceneEditor, selectedSlideInParticipantSlideshow, selectedSlideInSceneManager } from "@/globals/slides";
import { slideshows } from "@/globals/slideshows";
import { existingTags, collectAllExistingTags } from "@/globals/tags";
import { sendMonitorMessage, sendMonitorsMessage } from "./monitor_service";
import { sendParticipantsMessage } from "./participant_service";
import { startSlideshow } from "./slideshow_service";
import type { GlobalParameter } from "./global_parameter_service";
import { checkModeratorAlive, lockScene, lockSlide, lockSlideshow, setModeratorAlive, unlockScene, unlockSlide, unlockSlideshow } from "@/globals/locks";


export async function handleMessage(data, moderatorClientId?: string, homeClientId?: string) {
    console.log("message: ", data)
    try {

        if (data.event_type === 'update' || data.message) {
            if (data.command === 'update_participant_slideshow') {
                updateLiveParticipantsSlideshows({
                    participant_seat: Number(data.sender),
                    slideshow_id: data.slideshow_id,
                    current_slide_index: data.current_slide_index
                });
            }
            if (data.command === 'update_participant_parameter') {
                updateParticipantParameters(data.parameter_name, data.participant, data.value)
            }
            if (data.command === 'update_global_state') {
                updateState(data)
            }
            if (data.command === 'update_scene') {
                await updateSceneByID(data.sceneid)
                if (selectedSceneInSceneManager.value?.id === data.sceneid) {
                    selectedSceneInSceneManager.value = getSceneById(data.sceneid) ?? null
                }
                if (selectedSceneInSceneShowEditor.value?.id === data.sceneid) {
                    selectedSceneInSceneShowEditor.value = getSceneById(data.sceneid) ?? null
                }
            }
            if (data.command === 'update_slide') {
                await updateSlideByID(data.slideid)
                updateLiveSlideById(data.slideid)
                updateSelectedSlideById(data.slideid)
                updateSlideInLiveParticipantsSlideshows(getSlideById(data.slideid))
            }
            if (data.command === 'update_sceneshow') {
                gotoScene(data.scene)
            }
            if (data.command === 'update_liveslides') {
                putLiveSlide(data.monitorid, data.slide)
            }
            if (data.command === 'update_settings') {
                settingsFromJSON(data)
                updateDataForMonitors(data)
                updateDataForParticipants(data)
                // updateStateForHome()
            }
            if (data.command === 'update_participant') {
                updateParticipantsByID(data.participantid)
            }
            if (data.command === 'update_global_parameters') {
                setGlobalParametersFromJSON(data)
            }
            if (data.command === 'update_global_parameter') {
                // Merge, not replace: the PATCH response only contains {status, id, name}.
                let parameterIndex = globalParameters.value.findIndex(p => p.id === data.global_parameter_id);
                globalParameters.value[parameterIndex].name = data.global_parameter.name
            }
        }

        if (data.event_type === 'delete' || data.message) {
            if (data.command === 'delete_scene') {
                scenes.value = scenes.value.filter(s => s.id !== data.sceneid);
                if (selectedSceneInSceneManager.value?.id === data.sceneid) {
                    selectedSceneInSceneManager.value = null;
                }
                if (selectedSceneInSceneShowEditor.value?.id === data.sceneid) {
                    selectedSceneInSceneShowEditor.value = null;
                }
                existingTags.value = collectAllExistingTags()
            }
            if (data.command === 'delete_slide') {
                slides.value = slides.value.filter(s => s.id !== data.slideid);
                if (selectedSlideInSlideManager.value?.id === data.slideid) {
                    selectedSlideInSlideManager.value = null;
                }
                if (selectedSlideInLiveSlides.value?.id === data.slideid) {
                    selectedSlideInLiveSlides.value = null;
                }
                if (selectedSlideInSceneEditor.value?.id === data.slideid) {
                    selectedSlideInSceneEditor.value = null;
                }
                if (selectedSlideInParticipantSlideshow.value?.id === data.slideid) {
                    selectedSlideInParticipantSlideshow.value = null;
                }
                removeSlideFromScenesById(data.slideid)
                removeLiveSlideById(data.slideid)
                updateDataForMonitors(data)
                existingTags.value = collectAllExistingTags()
            }
            if (data.command === 'delete_participant') {
                participants.value = participants.value.filter(p => p.id !== data.participantid);
            }
            if (data.command === 'delete_participant') {
                participants.value = participants.value.filter(p => p.id !== data.participantid);
            }
            if (data.command === 'delete_global_parameters') {
                globalParameters.value = []
            }
            if (data.command === 'delete_global_parameter') {
                globalParameters.value = globalParameters.value.filter(gp => gp.id !== data.parameter.id);
                if (selectedGlobalParameter.value?.id === data.parameter.id) {
                    selectedGlobalParameter.value = null;
                }
            }
        }

        if (data.event_type === 'remove' || data.message) {
            if (data.command === 'remove_liveslide') {
                if (data.slide_index === 'all') {
                    removeAllLiveSlides()
                } else {
                    removeLiveSlide(data.slide_index)
                }
            } else if (data.command === 'remove_tag_from_slide') {
                removeTagFromItem(slides, data.slideid, data.tag)
                existingTags.value = collectAllExistingTags()
            } else if (data.command === 'remove_tag_from_scene') {
                removeTagFromItem(scenes, data.sceneid, data.tag)
                existingTags.value = collectAllExistingTags()
            }
        }

        if (data.event_type === 'add' || data.message) {
            if (data.command === 'add_scene') {
                updateSceneByID(data.sceneid)
            } else if (data.command === 'add_slide') {
                updateSlideByID(data.slideid)
            } else if (data.command === 'add_participant') {
                updateParticipantsByID(data.participantid)
            } else if (data.command === 'add_tag_to_scene') {
                addTagTo(scenes, data.sceneid, data.tag)
                addTag(data.tag)
            } else if (data.command === 'add_tag_to_slide') {
                addTagTo(slides, data.slideid, data.tag)
                addTag(data.tag)
            } else if (data.command === 'add_global_parameter') {
                globalParameters.value.push(data.parameter as GlobalParameter)
            }
        }

        if (data.event_type === 'request' || data.message) {
            if (data.command === 'request_from_praticipant') {
                updateDataForParticipant(data.participantid)
            }
            if (data.command === 'request_from_monitor') {
                updateDataForMonitor(data.monitorid)
            }
            if (data.command === 'request_from_moderator') {
                if (data.moderator_client_id != null && moderatorClientId != undefined) {
                    if (data.moderator_client_id != moderatorClientId) {
                        //console.log("send modertor status from ", moderatorClientId, " to ", data.moderator_client_id)
                        updateGlobalState()
                    }
                } else {
                    updateGlobalState()
                }
            }
            if (data.command === 'request_from_home') {
                if (data.home_client_id != null && homeClientId != undefined) {
                    if (data.home_client_id != homeClientId) {
                        updateGlobalState()
                    }
                } else {
                    updateGlobalState()
                }
            }
        }

        if (data.event_type === 'start' || data.message) {
            if (data.command === 'start_scenceshow') {
                startPresentation(data.presentationid)
            }
            if (data.command === 'start_moderator') {
                updateDataForMonitors(data)
            }
        }

        if (data.event_type === 'stop' || data.message) {
            if (data.command === 'stop_sceneshow') {
                stopPresentation();
                livePresentationState.value.current_scene = 1;
            }
        }

        if (data.event_type === 'lock' || data.message) {
            if (data.command === 'lock_slide') {
                lockSlide(data.slide_id, data.locker_id)
            }
            if (data.command === 'lock_scene') {
                lockScene(data.scene_id, data.locker_id)
            }
            if (data.command === 'lock_slideshow') {
                lockSlideshow(data.slideshow_id, data.locker_id)
            }
        }

        if (data.event_type === 'unlock' || data.message) {
            if (data.command === 'unlock_slide') {
                unlockSlide(data.slide_id)
            }
            if (data.command === 'unlock_scene') {
                unlockScene(data.scene_id)
            }
            if (data.command === 'unlock_slideshow') {
                unlockSlideshow(data.slideshow_id)
            }
        }

        if (data.event_type === 'report_alive' || data.message) {
            if (data.command === 'report_alive_moderator') {
                setModeratorAlive(data.moderator_id, data.time)
            }
        }

        if (data.event_type === 'check_alive' || data.message) {
            if (data.command === 'check_alive_moderator') {
                checkModeratorAlive()
            }
        }
    } catch (e) {
        console.error('Error processing WebSocket message:', e)
    }
}

// 
function updateDataForMonitor(monitorid: string) {
    sendMonitorMessage(Number(monitorid), {
        'event_type': 'update',
        'command': 'update_presentation_state',
        'presentation': {
            'livePresentationActive': livePresentationState.value.active,
            'liveSlidesActive': liveSlidesActive.value,
            'slide': whatYouSeeOnMonitors.value[Number(monitorid) - 1]
        }
    })
}

function updateDataForMonitors(data) {
    sendMonitorsMessage({
        'event_type': 'update',
        'command': 'update_settings',
        'settings': data.settings
    })
    for (let i = 1; i <= settings.value.number_of_screens; ++i) {
        updateDataForMonitor(i.toString())
    }
}

function updateDataForParticipant(participantseat: string) {
    //console.log(liveParticipantsSlideshow.value)
    const filteredResult = liveParticipantsSlideshows.value.find((p) => p.participant_seat === Number(participantseat));
    if (filteredResult) {
        const slideshow = slideshows.value.find((s) => s.id === filteredResult.slideshow_id);
        if (slideshow) {
            startSlideshow(slideshow, Number(participantseat));
        }
    }
}

function updateDataForParticipants(data) {
    sendParticipantsMessage({
        'event_type': 'update',
        'command': 'update_settings',
        'settings': data.settings
    })
    for (let participant of seatedParticipants.value) {
        if (participant.seat !== null) {
            updateDataForParticipant(participant.seat.toString())
        }
    }
}

function updateState(data) {
    settingsFromJSON(data)
    liveParticipantsSlideshowsFromJSON(data)
    livePresentationState.value.active = data.presentation.livePresentationActive
    livePresentationState.value.presentation = data.presentation.livePresentation
    if (livePresentationState.value.active) {
        startPresentation(data.presentation.livePresentation, data.presentation.current_scene)
    }
}

function addTag(tagToAdd: string) {
    const tagIndex = existingTags.value.findIndex(tag => tag.toLowerCase() === tagToAdd.toLowerCase());
    if (tagIndex === -1) {
        existingTags.value.push(tagToAdd);
    }
}

function updateSelectedSlideById(id: number) {
  const slide = getSlideById(id)

  if (slide && selectedSlideInSlideManager.value?.id === id) {
    selectedSlideInSlideManager.value = slide;
  }
  if (slide && selectedSlideInSceneManager.value?.id === id) {
    selectedSlideInSceneManager.value = slide;
  }
  if (slide && selectedSlideInLiveSlides.value?.id === id) {
    selectedSlideInLiveSlides.value = slide;
  }
  if (slide && selectedSlideInSceneEditor.value?.id === id) {
    selectedSlideInSceneEditor.value = slide;
  }
  if (slide && selectedSlideInParticipantSlideshow.value?.id === id) {
    selectedSlideInParticipantSlideshow.value = slide;
  }
}

