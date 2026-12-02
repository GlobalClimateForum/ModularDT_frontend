import { ref, computed } from 'vue';
import type { Participant } from "@/services/participant_service"
import { getParticipants, getParticipant } from "@/services/participant_service";

// globale reactive variables
export const participants = ref<Participant[]>([]);
export const seatedParticipants = computed(() => participants.value.filter(p => p.seat !== null));

// Fetch participants from the backend and update the reactive variable
export function fetchParticipants() {
    return getParticipants().then(response => {
        participants.value = response.data.participants;
    }).catch(error => {
        console.error("Error fetching participants:", error);
    });
}

// Fetch participants from the backend and update the reactive variable
export async function asyncFetchParticipants() {
    try {
        const response = await getParticipants()
        participants.value = response.data.participants;
    } catch (error) {
        console.error("Error asynchronous fetching participants:", error);
    }
}

// no fetching
export function updateParticipantsByParticipant(updatedParticipant: Participant) {
    const index = participants.value.findIndex(p => p.id === updatedParticipant.id);
    if (index !== -1) {
        participants.value[index] = updatedParticipant;
    } else {
        participants.value.push(updatedParticipant);
    }
}

// fetch participant by id
export async function updateParticipantsByID(id: number) {
    try {
        const response = await getParticipant(id)
        const participantData = response.data;
        let participantIndexFound = participants.value.findIndex(participant => participant.id === id);

        if (participantIndexFound >= 0) {
            // update existing participant
            participants.value[participantIndexFound] = participantData
        } else {
            // Add new participant
            participants.value.push(participantData);
        }
    }
    catch (error) {
        console.error("Error fetching participant ", id, ":", error);
    }
}

