import { ref } from 'vue';
import { type GlobalParameter, getGlobalParameters } from "@/services/global_parameter_service"

// globale reactive variable
export const globalParameters = ref<GlobalParameter[]>([]);
export const selectedGlobalParameter = ref<GlobalParameter | null>(null);

// Fetch global parameters from the backend and update the reactive variable
export function fetchGlobalParameters() {
    return getGlobalParameters().then(response => {
        globalParameters.value = response.data;
    }).catch(error => {
        console.error("Error fetching global parameters:", error);
    });
}

export function getGlobalParametersAsJSON() {
    const returnObject = globalParameters.value.map(item => [item.id, item.name, item.current_value, item.active])
    return JSON.stringify(returnObject);
}

export function setGlobalParametersFromJSON(data: any) {
    if (!data.global_parameters) return;

    const parsed = (JSON.parse(data.global_parameters) as [[number, string, string, boolean]]).map(
        ([id, name, current_value, active]) => ({id, name, current_value, active})
    )

    for (const p of parsed) {
        const index = globalParameters.value.findIndex((existing) => existing.id === p.id)

        if (index !== -1) {
            globalParameters.value[index].active = p.active
            globalParameters.value[index].current_value = p.current_value
        } /*else {
            globalParameters.value.push(p) // add a new entry
        }*/
    }
}

