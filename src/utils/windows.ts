import { getAllWebviewWindows, getCurrentWebviewWindow, WebviewWindow } from "@tauri-apps/api/webviewWindow";

/** Opens a page in its own window, or brings it to the front if it is already open. */
export async function openWindow(label: string, url: string, title: string): Promise<void> {
    const existing = await WebviewWindow.getByLabel(label);
    if (existing) {
        await existing.setFocus();
        return;
    }

    const win = new WebviewWindow(label, { url, title, width: 1000, height: 650, center: true });
    win.once("tauri://error", (event) => console.error(`Failed to open ${label}`, event));
}

/** Closes every window except the one this code runs in. Used on logout. */
export async function closeOtherWindows(): Promise<void> {
    const current = getCurrentWebviewWindow().label;
    const windows = await getAllWebviewWindows();

    await Promise.all(windows.filter(win => win.label !== current).map(win => win.close()));
}