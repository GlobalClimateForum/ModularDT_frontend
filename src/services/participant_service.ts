import api from "./api";

export interface Participant {
    id: number | undefined;
    name: string;
    seat: number | null;
    interactions: boolean;
}

export const getParticipants = () => api.get("/participants/");
export const getParticipant = (id: number) => api.get(`/participants/${id}/`);
export const updateParticipant = (participant: Participant) => api.put(`/participants/${participant.id}/`, participant);
export const deleteParticipant = (participantId: number) => api.delete(`/participants/${participantId}/`);

export const createParticipant = async (participant: Participant): Promise<{ id: number }> => {
    const response = await api.post<{ id: number }>("/participants/", participant);
    return response.data;
}

export const sendParticipantMessage = (participantId: number, message: any) => api.patch(`/participants/${participantId}/`, message);
export const sendParticipantsMessage = (message: any) => api.patch("/participants/", message);