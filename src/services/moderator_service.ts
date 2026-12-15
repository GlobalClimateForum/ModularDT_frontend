import api from "./api";
import { sendHomeMessage } from "./home_service";


export const sendModeratorMessage = (message: any) => api.patch(`/moderator/`, message);

export function sendModeratorAndHomeMessage(message: any) {
    sendModeratorMessage(message)
    sendHomeMessage(message)
}

