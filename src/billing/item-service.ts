import { invoke } from "@tauri-apps/api/core";
import { Item } from "./types/item";

export async function getItems(text: string = ""): Promise<Item[]> {
    return await invoke<Item[]>("get_items", { text });
}