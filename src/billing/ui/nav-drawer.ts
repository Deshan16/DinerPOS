import { getErrorMessage, mustGet } from "../../utils/utils";
import { getCurrentUser, logout } from "../../utils/session";
import { closeOtherWindows, openWindow } from "../../utils/windows";
import { createPopup } from "./popup";

const drawer = mustGet<HTMLElement>("#drawer");
const menuButton = mustGet<HTMLButtonElement>("#menu_btn");
const closeButton = mustGet<HTMLButtonElement>("#drawerClose");
const logoutButton = mustGet<HTMLButtonElement>("#logoutButton");

const popup = createPopup(drawer, { onDismiss: () => popup.close() });

/**
 * Wires the side menu.
 *
 * To add a page, add one button to `#drawer` in page.html:
 *   <button class="drawer-item" data-label="user" data-url="src/user/page.html" data-title="Users" data-admin-only>Add user</button>
 * `data-label` is the window's unique name, `data-url` the page, `data-title` the window title.
 * `data-admin-only` hides the button from non-admin users. No TypeScript changes are needed.
 */
export function setupNavDrawer(): void {
    menuButton.addEventListener("click", () => popup.open());
    closeButton.addEventListener("click", () => popup.close());
    logoutButton.addEventListener("click", handleLogout);

    // One listener serves every item, including ones added later.
    drawer.addEventListener("click", event => {
        const item = (event.target as HTMLElement).closest<HTMLElement>(".drawer-item");
        if (!item) return;

        const { label, url, title } = item.dataset;
        if (!label || !url) return;

        popup.close();
        openWindow(label, url, title ?? label).catch(error => console.error(`Failed to open ${label}:`, error));
    });

    void applyRoleVisibility();
}

/** Admin-only items stay hidden unless the logged-in user is an admin (the backend checks too). */
async function applyRoleVisibility(): Promise<void> {
    const adminItems = drawer.querySelectorAll<HTMLElement>("[data-admin-only]");
    adminItems.forEach(item => { item.hidden = true; });

    try {
        const user = await getCurrentUser();
        if (user?.role === "admin") adminItems.forEach(item => { item.hidden = false; });
    } catch (error) {
        console.error("Failed to read the current user:", error);
    }
}

async function handleLogout(): Promise<void> {
    try {
        await logout();
        await closeOtherWindows();
        window.location.href = "/";
    } catch (error) {
        console.error("Logout failed:", error);
        alert(getErrorMessage(error));
    }
}