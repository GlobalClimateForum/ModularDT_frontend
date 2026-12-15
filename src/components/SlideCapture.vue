<script lang="ts" setup>
import { ref, watch, nextTick } from 'vue';
import { toCanvas, toPng } from 'html-to-image';
import SlideView from '@/components/SlideView.vue';
import { captureSlide, captureFinished } from '@/globals/slide_capture';
import { provide } from 'vue';

// Frame for capturing the slide, and a preview of the captured image
const frame = ref<HTMLElement | null>(null);
const preview = ref<string | null>(null);

// PLACEHOLDER image for iframes that cannot be captured (e.g. cross-origin)
const PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9" preserveAspectRatio="none">
     <defs><radialGradient id="g" r="0.8">
       <stop offset="0" stop-color="#e4e4e7"/><stop offset="1" stop-color="#a1a1aa"/>
     </radialGradient></defs>
     <rect width="16" height="9" fill="url(#g)"/>
   </svg>`
);

// Provide a flag to indicate that this component is used for slide capture,
// so that SlideView can adjust its behavior accordingly
provide('slideCapture', true);

// Wait for images to load before capturing the slide
async function waitForImages(root: HTMLElement) {
    const imgs = Array.from(root.querySelectorAll('img'));
    await Promise.all(imgs.map(img => (img.complete ? null : img.decode().catch(() => null))));
}

// Wait for iframes to load before capturing the slide
function iframeLoaded(iframe: HTMLIFrameElement, timeout = 3000) {
    const doc = iframe.contentDocument;
    if (doc && doc.readyState === 'complete' && doc.URL !== 'about:blank') return Promise.resolve();
    return new Promise<void>(r => {
        iframe.addEventListener('load', () => r(), { once: true });
        setTimeout(r, timeout);
    });
}

// Convert SVGs to images
function svgsToImages(root: ParentNode) {
    // For each SVG in the parent node, create an image from it and replace the SVG with the image
    root.querySelectorAll('svg').forEach(svg => {

        // skip Marp's SVG (it contains foreignObject) and nested SVGs
        if (svg.querySelector('foreignObject') || svg.parentElement?.closest('svg')) return;

        // Get the width and height of the SVG, clone it, and create an image from it
        const { width, height } = svg.getBoundingClientRect();
        const clone = svg.cloneNode(true) as SVGSVGElement;
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(width));
        clone.setAttribute('height', String(height));

        // Create an image from the SVG and replace the SVG with the image
        const img = document.createElement('img');
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
        img.width = width;
        img.height = height;
        img.className = svg.getAttribute('class') ?? '';
        img.style.cssText = svg.style.cssText;
        svg.replaceWith(img);
    });
}

// Flatten iframes by replacing them with their content, and return a function to restore them
async function flattenIframes(root: HTMLElement) {

    const restore: (() => void)[] = [];

    // For each iframe in the root, wait for it to load, then replace it with its content in a shadow DOM
    for (const iframe of root.querySelectorAll('iframe')) {

        await iframeLoaded(iframe);
        // init a variable to hold the document of the iframe, and skip if it doesn't have a body
        const doc = iframe.contentDocument;
        if (!doc?.body) continue;

        // Create a shadow DOM host for the iframe, and copy the styles and content of the iframe into it
        const host = document.createElement('div');
        host.style.cssText = `width:${iframe.clientWidth}px;height:${iframe.clientHeight}px;overflow:hidden;position:relative`;
        const shadow = host.attachShadow({ mode: 'open' });
        doc.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(el => shadow.appendChild(el.cloneNode(true)));
        shadow.append(...Array.from(doc.body.childNodes, n => n.cloneNode(true)));
        iframe.style.display = 'none';
        iframe.after(host);
        svgsToImages(shadow);
        restore.push(() => { host.remove(); iframe.style.display = ''; });
    }
    await waitForImages(root);
    return () => restore.forEach(fn => fn());
}

watch(captureSlide, async (slide) => {
    if (!slide) return;
    let blob: Blob | null = null;
    try {
        await nextTick();
        await document.fonts.ready;
        await waitForImages(frame.value!);
        await new Promise(r => setTimeout(r, 500));

        const restore = await flattenIframes(frame.value!);
        try {
            const canvas = await toCanvas(frame.value!, {
                width: slide.width,
                height: slide.height,
                canvasWidth: 960,
                canvasHeight: Math.round((960 * slide.height) / slide.width),
                imagePlaceholder: PLACEHOLDER,
            });
            blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/webp', 0.85));
        } finally {
            restore();
        }
    } catch (e) {
        console.warn('[thumb] capture failed', slide.id, e);
    }
    await captureFinished(slide, blob);
});
</script>


<template>
    <div v-if="captureSlide" class="capture-host">
        <div ref="frame" :style="{ width: captureSlide.width + 'px', height: captureSlide.height + 'px' }">
            <SlideView :slide="captureSlide" :sections="captureSlide.sections ?? []" :preview="false" />
        </div>
    </div>

    <!-- <img v-if="preview" :src="preview" class="capture-preview" /> -->
</template>



<style scoped>
.capture-host {
    position: fixed;
    top: 0;
    left: -100000px;
    pointer-events: none;
}

.capture-preview {
    position: fixed;
    top: 0;
    left: 0;
    width: 480px;
    z-index: 9999;
    outline: 4px solid red;
}
</style>
