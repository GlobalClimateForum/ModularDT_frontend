import { api, uploadApi } from './api';


export async function uploadSlideImage(blob: Blob): Promise<string> {
    const form = new FormData()
    form.append('image', blob, 'image.jpg')
    const { data } = await uploadApi.post<{ path: string }>('/section-images/', form)
    return data.path
}