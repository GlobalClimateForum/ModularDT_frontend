import api from "./api";

export const sendHomeMessage = (message: any) => api.patch(`/home/`, message);

