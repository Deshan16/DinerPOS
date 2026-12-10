/**
 * Queries the DOM for the first element matching `selector` and throws an error if not found.
 *
 * @typeParam T - Expected DOM {@link Element} subtype.
 * @param selector - CSS selector string to query.
 * @returns The matched DOM element cast to `T`.
 * @throws {Error} Throws if no matching element exists in the document.
 */
export function mustGet<T extends Element>(selector: string): T {
	const element = document.querySelector<T>(selector);
	if (!element) throw new Error(`'${selector}' is not found`);
	return element;
}

/**
 * Turns anything thrown (or rejected by a Tauri command) into a message safe to show the user.
 * Tauri commands in this app reject with a plain string.
 */
export function getErrorMessage(error: unknown): string {
	if (typeof error === "string" && error) return error;
	if (error instanceof Error && error.message) return error.message;
	return "Something went wrong. Please try again.";
}

/**
 * Keeps a text box to a money-style number: digits and one dot, at most 2 decimals.
 * Call it from the box's `input` event.
 */
export function inputFilter(input: HTMLInputElement): void {
	const [whole, ...rest] = input.value.replace(/[^\d.]/g, "").split(".");
	const cleaned = rest.length > 0 ? `${whole}.${rest.join("").slice(0, 2)}` : whole;

	if (cleaned !== input.value) input.value = cleaned;
}