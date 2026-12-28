
export const byteSize = (s: string) => new Blob([s]).size;

// Function to format bytes into a human-readable string
export const formatBytes = (b: number) =>
    b < 1024 ? `${b} B`
        : b < 1024 ** 2 ? `${(b / 1024).toFixed(1)} KB`
            : `${(b / 1024 ** 2).toFixed(1)} MB`;

// Function to get all keys in localStorage that start with 'draft_'
export const draftKeys = () => Object.keys(localStorage).filter(k => k.startsWith('draft_'));
