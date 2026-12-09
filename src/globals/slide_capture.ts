import { shallowRef } from 'vue';
import type { Slide } from '@/services/slide_service';
import { uploadSlideThumbnail } from '@/services/slide_service';

const queue = new Map<number, Slide>(); // waiting slides, one entry per slide id
const uploaded = new Map<number, { url: string; at: string }>();

// The slide which is currently being captured
export const captureSlide = shallowRef<Slide | null>(null);

// Check wether the thumbnail for a slide is fresh (i.e. up to date with the slide's last update time)
export function isThumbnailFresh(slide: Slide): boolean {
    if (!slide.thumbnail_url || !slide.thumbnail_updated_at) return false;
    return new Date(slide.thumbnail_updated_at) >= new Date(slide.updated_at ?? 0);
}

export function requestThumbnail(slide: Slide) {
    const done = slide.id != null ? uploaded.get(slide.id) : undefined;
    if (done && new Date(done.at) >= new Date(slide.updated_at ?? 0)) {
        slide.thumbnail_url = done.url;
        slide.thumbnail_updated_at = done.at;
        return;
    }
    if (slide.id == null || isThumbnailFresh(slide)) return;
    if (captureSlide.value?.id === slide.id) return; // already being captured
    queue.set(slide.id, slide);
    if (!captureSlide.value) next();
}

function next() {
    const first = queue.values().next();
    if (first.done) {
        captureSlide.value = null;
        return;
    }
    queue.delete(first.value.id!);
    captureSlide.value = first.value;
}

export async function captureFinished(slide: Slide, blob: Blob | null) {
    try {
        if (blob) {
            const { data } = await uploadSlideThumbnail(slide.id!, blob, slide.updated_at ?? '');
            slide.thumbnail_url = data.thumbnail_url;
            slide.thumbnail_updated_at = data.thumbnail_updated_at;
            uploaded.set(slide.id!, { url: data.thumbnail_url, at: data.thumbnail_updated_at });
        }
    } catch (e) {
        console.warn('[thumb] upload failed', slide.id, e);
    } finally {
        next();
    }
}