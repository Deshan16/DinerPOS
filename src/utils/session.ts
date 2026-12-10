import { invoke } from "@tauri-apps/api/core";

/** Matches `CurrentUser` in src-tauri/src/session.rs (the password hash is never sent). */
export interface CurrentUser {
    user_id: number;
    username: string;
    role: string;
}

/** The logged-in user, or `null` when nobody is logged in. */
export function getCurrentUser(): Promise<CurrentUser | null> {
    return invoke<CurrentUser | null>("get_current_user");
}

export function logout(): Promise<void> {
    return invoke<void>("logout");
}