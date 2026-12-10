import { mustGet } from "../../utils/utils";

export interface Popup {
    open(): void;
    close(): void;
    isOpen(): boolean;
}

export interface PopupOptions {
    /** Called when the user presses Escape or clicks the dark background. Decide there whether to close. */
    onDismiss?: () => void;
}

const overlay = mustGet<HTMLDivElement>("#overlay");

/** Shows `element` as a modal over the shared `#overlay`. */
export function createPopup(element: HTMLElement, options: PopupOptions = {}): Popup {
    const isOpen = () => !element.hidden;

    overlay.addEventListener("click", () => {
        if (isOpen()) options.onDismiss?.();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && isOpen()) options.onDismiss?.();
    });

    return {
        isOpen,
        open() {
            overlay.hidden = false;
            element.hidden = false;
        },
        close() {
            element.hidden = true;
            overlay.hidden = true;
        }
    };
}