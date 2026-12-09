import { invoke } from "@tauri-apps/api/core";
import { mustGet } from "./utils/utils";

const form = mustGet<HTMLFormElement>("#login-form");
const errorDisplay = mustGet<HTMLDivElement>("#login-error");

form.addEventListener("submit", async (event: SubmitEvent) => {
    event.preventDefault();
    
    const formData = new FormData(form);
    
    if (!formData.get("username") || !formData.get("password")) {
        errorDisplay.hidden = false;
        errorDisplay.innerText = "Must enter both username and password to login.";
        return;
    }
    
    const ok = await login(String(formData.get("username")!), String(formData.get("password")!));
    
    if (!ok) {
        errorDisplay.hidden = false;
        errorDisplay.innerText = "Invalid username or password.";
        return;
    }
    
    window.location.href = "/src/billing/page.html";
});

form.addEventListener("input", () => {
    errorDisplay.hidden = true;
});

function login(username: string, password: string): Promise<unknown>  {
    return invoke("login", { username: username, password: password });
}