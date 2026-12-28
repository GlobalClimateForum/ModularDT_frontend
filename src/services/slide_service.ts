import { slides } from "@/globals/slides";
import { api, marpApi, uploadApi } from "./api";
import { type Rule } from '@/services/rules_service'

export interface Slide {
    id?: number;
    name: string;
    created_at?: string | null;
    updated_at?: string | null;
    tags: string[];
    width: number;
    height: number;
    sections?: SlideSection[];
    mode?: string;
    background?: string;
    thumbnail_url?: string | null;
    thumbnail_updated_at?: string | null;
}

export interface SectionProperties {
    autosize?: boolean;
    bg?: string;
    [key: string]: unknown;   // room to grow without a type change every time
}

export interface SlideSection {
    id?: number | null;
    slide?: number | null;
    view_type: string;
    width_fraction: number;
    content: string;
    content_path: string;
    mode?: 'static' | 'url' | 'interactive' | 'html' | 'vue';
    parameters?: Parameters;
    rules?: Rule[]
    url_pattern?: string;
    properties?: SectionProperties;
}

export interface StringParameter {
    type: 'string'
    description?: string
    default?: string | null
}

export interface BooleanParameter {
    type: 'boolean'
    description?: string
    default?: boolean | null
}

export interface NumberParameter {
    type: 'number'
    description?: string
    range?: { min: number | null, max: number | null }
    default?: number | null
}

export interface SelectParameter {
    type: 'select'
    description?: string
    options: string[]
    default?: string | null
}

export interface LocationValue {
    coord: [number, number]
    zoom: number
}

export interface LocationParameter {
    type: 'location'
    description?: string
    options?: Record<string, LocationValue>
    default?: string | null
}

export type Parameter =
    | StringParameter
    | BooleanParameter
    | NumberParameter
    | SelectParameter
    | LocationParameter

export interface Parameters {
    [key: string]: Parameter
}

export interface SlideSectionType {
    value: string;
    icon: string;
    label: string;
    description: string;
}

export const SlideSectionTypes: SlideSectionType[] = [
    { value: "markdown", icon: "markdown", label: "Markdown", description: "Create a slide section using Markdown MARP flavour." },
    { value: "map", icon: "map", label: "Map", description: "Create an interactive map section." },
    { value: "ipanel", icon: "interactive_space", label: "Interactive Panel", description: "Create an interactive panel section for a defined slide." },
    { value: "vega", icon: "bar_chart", label: "Vega", description: "Create a Vega data visualization section." },
    { value: "image", icon: "image", label: "Image", description: "Create a slide section with a local Image." },
    { value: "custom", icon: "code", label: "Custom", description: "Create a slide section using HTML or Vue." },
    { value: "dynamic", icon: "dynamic_feed", label: "Dynamic", description: "Create a slide section with dynamic content." },
    // { value: "stylesheet", icon: "style", label: "Stylesheet", description: "Create a stylesheet for HTML or Markdown slides." },
];

export interface ThumbnailInfo {
    slide_id: number;
    thumbnail_url: string;
    thumbnail_size: number;
};

export interface SlideSectionImageInfo {
    name: string;
    size: number;
    last_modified: string;
    is_used: boolean;
}

export const getSlideSectionType = (value: string) => {
    const type = SlideSectionTypes.find(type => type.value === value);
    if (!type) {
        return { value: "unknown", icon: "question_mark", label: "Unknown", description: "Unknown section type." };
    }
    return type;
}

export type SlidePayload = Omit<Slide, "id" | "created_at" | "updated_at">;

export const getSlides = async () => await api.get("/slides/")
export const getSlide = (id: number) => api.get(`/slides/${id}/`);

export const getISlides = () => api.get("/slides/interactive/");
export const getIPanels = () => api.get("/slides/ipanels/")
export const getIPSlide = (slide_id: number) => api.get(`/slides/ipanels/${slide_id}/`)

export const getSlideThumbnails = (): Promise<{ data: ThumbnailInfo[] }> => api.get(`/slides/thumbnails/`);
export const getSlideSectionImages = (): Promise<{ data: SlideSectionImageInfo[] }> => api.get(`/section-images/`);

export const saveSlide = async (slide: Omit<Slide, "id" | "created_at" | "updated_at">, sections: Omit<SlideSection, "_key">[]) => {
    const response = await api.post("/slides/", { ...slide, sections });
    return response.data.slide;
}

export const updateSlide = async (id: number, slide: Partial<SlidePayload>, sections: SlideSection[]) => {
    return await api.patch(`/slides/${id}/`, { ...slide, sections });
}

export const deleteSlide = (id: number) => api.delete(`/slides/${id}/`);

export type AspectRatio = "16:9" | "4:3";

export const nearestAspectRatio = (width: number, height: number): AspectRatio => {
    const ratio = width / height;
    return Math.abs(ratio - 4 / 3) <= Math.abs(ratio - 16 / 9) ? "4:3" : "16:9";
};

export const renderSlide = (content: string, width: number, height: number, bgColor: string) => marpApi.post("/render/", { content, width, height, bgColor });

export const validateFilename = (name: string) => api.get(`/slides/filename/${name}/`);
export const renameSlide = (id: number, name: string) => api.patch(`/slides/filename/${id}/${encodeURIComponent(name)}/`);

export const uploadSlideThumbnail = (slideId: number, blob: Blob, sourceUpdatedAt: string) => {
    const formData = new FormData();
    formData.append("thumbnail", blob, `slide-${slideId}.webp`);
    formData.append('source_updated_at', sourceUpdatedAt);
    return uploadApi.post(`/slides/${slideId}/thumbnail/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
    });
}