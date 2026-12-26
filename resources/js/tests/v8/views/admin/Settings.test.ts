/**
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2017-2018 Tobias Reich
 * Copyright (c) 2018-2026 LycheeOrg.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick, reactive } from "vue";
import Settings from "@/v8/views/admin/Settings.vue";
import ConfigGroup from "@/v8/components/settings/ConfigGroup.vue";
import ConfirmSave from "@/v8/components/settings/ConfirmSave.vue";
import SettingsSearchResults from "@/v8/components/settings/SettingsSearchResults.vue";
import SettingsService from "@/services/settings-service";
import { useLycheeStateStore } from "@/stores/LycheeState";
import { category, config, stubs } from "../../components/settings/settingsStubs";

const toastAdd = vi.fn();
const push = vi.fn();
const route = reactive<{ params: { tab: string | undefined } }>({ params: { tab: "" } });

vi.mock("@/v8/composables/useAppToast", () => ({ useAppToast: () => ({ add: toastAdd }) }));
vi.mock("vue-router", () => ({ useRoute: () => route, useRouter: () => ({ push }) }));
vi.mock("laravel-vue-i18n", () => ({ trans: (key: string) => key, loadLanguageAsync: vi.fn(() => Promise.resolve()) }));
// The colour picker's Vue package imports its stylesheet, which Node cannot load; this one picks a colour on click.
vi.mock("@dayflow/blossom-color-picker-vue", () => ({
	BlossomColorPicker: {
		emits: ["change"],
		template:
			"<button type=\"button\" data-picker @click=\"$emit('change', { hex: '#ff2056', hue: 349, saturation: 50, lightness: 56, originalSaturation: 100, alpha: 100, layer: 'outer' })\" />",
	},
}));
vi.mock("@/services/settings-service", () => ({
	default: {
		getAll: vi.fn(),
		setConfigs: vi.fn(),
		init: vi.fn(),
		getLanguages: vi.fn(),
		getCss: vi.fn(),
		getJs: vi.fn(),
		setCss: vi.fn(),
		setJs: vi.fn(),
	},
}));

/** Fresh config objects on every call, as every `getAll` answer brings. */
function freshConfigs(values: Record<string, string> = {}): App.Http.Resources.Models.ConfigCategoryResource[] {
	const value = (key: string, saved: string) => values[key] ?? saved;
	return [
		category("Gallery", [
			config("site_title", "string", value("site_title", "Lychee"), { documentation: "Title of the gallery" }),
			config("accent_color", "color", value("accent_color", "#00A6F4"), { documentation: "Accent colour of the gallery" }),
			config("gallery_password", "password", "", { documentation: "Password of the gallery", is_set: true }),
		]),
		category(
			"Frame",
			[
				config("mod_frame_enabled", "0|1", value("mod_frame_enabled", "0"), { documentation: "Enable Mod Frame" }),
				config("frame_refresh", "int", value("frame_refresh", "30"), { documentation: "Refresh of the frame", is_expert: true }),
			],
			20,
		),
	];
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const slotStub = { template: "<div><slot /></div>" };
const headerStub = { template: '<header><slot name="left" /><slot /></header>' };
const textareaStub = {
	props: ["modelValue"],
	emits: ["update:modelValue"],
	template: '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
};
// General saves at once and asks the page to reload; its own ids must leave the document while searching.
const generalStub = {
	props: ["configs", "hash"],
	emits: ["refresh"],
	template: '<div data-general><input id="pp_dialog_nsfw_visible" /><button type="button" data-general-save @click="$emit(\'refresh\')" /></div>',
};
const pageStubs = {
	...stubs,
	UHeader: headerStub,
	Header: headerStub,
	UTextarea: textareaStub,
	Textarea: textareaStub,
	RouterLink: slotStub,
	OpenLeftMenu: true,
	LoadingProgress: true,
	General: generalStub,
	AllSettings: { template: "<div data-all-settings />" },
};

let wrapper: VueWrapper | undefined;

async function mountSettings(tab = "", extraStubs: Record<string, unknown> = {}) {
	route.params.tab = tab;
	wrapper = mount(Settings, {
		props: { tab },
		global: { mocks: { $t: (key: string) => key }, stubs: { ...pageStubs, ...extraStubs } },
		attachTo: document.body,
	});
	await flushPromises();
	return wrapper;
}

function searchField(): HTMLInputElement {
	return document.querySelector("input[type='search']") as HTMLInputElement;
}

async function type(input: HTMLInputElement | HTMLTextAreaElement, text: string) {
	input.value = text;
	input.dispatchEvent(new Event("input"));
	await nextTick();
}

async function search(text: string) {
	await type(searchField(), text);
}

function liveRegion(): HTMLElement | null {
	return document.querySelector(".sr-only[role='status']");
}

function isSearching(): boolean {
	return wrapper!.findComponent(SettingsSearchResults).exists();
}

function toolbar() {
	return wrapper!.findComponent(ConfirmSave);
}

function saveButton() {
	return wrapper!.findAll("button").find((b) => b.text() === "settings.all.save");
}

async function clickSave() {
	await saveButton()!.trigger("click");
	await flushPromises();
}

function count(id: string): number {
	return document.querySelectorAll(`#${id}`).length;
}

describe("v8 Settings", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
		vi.mocked(SettingsService.init).mockResolvedValue({ data: { default_old_settings: false, default_expert_settings: false } } as never);
		vi.mocked(SettingsService.getAll).mockImplementation(() => Promise.resolve({ data: freshConfigs() } as never));
		vi.mocked(SettingsService.setConfigs).mockImplementation(() => Promise.resolve({ data: freshConfigs() } as never));
		vi.mocked(SettingsService.getLanguages).mockResolvedValue({ data: ["en"] } as never);
		vi.mocked(SettingsService.getCss).mockResolvedValue({ data: "body {}" } as never);
		vi.mocked(SettingsService.getJs).mockResolvedValue({ data: "" } as never);
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = undefined;
		vi.clearAllMocks();
		vi.useRealTimers();
	});

	describe("search field (FR-139-01, FR-139-08)", () => {
		for (const tab of ["", "Gallery", "CssJs", "all"]) {
			it(`is shown with its accessible name on the tab '${tab}'`, async () => {
				await mountSettings(tab);

				const field = searchField();
				expect(field).not.toBeNull();
				expect(field.getAttribute("aria-label")).toBe("settings.search.placeholder");
				expect(field.getAttribute("placeholder")).toBe("settings.search.placeholder");
				expect(field.getAttribute("icon")).toBe("lucide:search");
			});
		}

		it("shows the results in place of the sidebar and the tab content, without touching the route (FR-139-03, S-139-13)", async () => {
			await mountSettings("Gallery");
			expect(isSearching()).toBe(false);

			await search("frame");

			expect(isSearching()).toBe(true);
			expect(wrapper!.find("nav").isVisible()).toBe(false);
			expect(push).not.toHaveBeenCalled();
			expect(route.params.tab).toBe("Gallery");
		});

		it("treats a whitespace-only query as no search (S-139-07)", async () => {
			await mountSettings("Gallery");

			await search("   ");

			expect(isSearching()).toBe(false);
			expect(wrapper!.find("nav").isVisible()).toBe(true);
		});
	});

	describe("live region (FR-139-05, S-139-06)", () => {
		it("is empty before a query and while matches show, and announces no match", async () => {
			await mountSettings();
			expect(liveRegion()).not.toBeNull();
			expect(liveRegion()!.textContent!.trim()).toBe("");

			await search("frame");
			expect(liveRegion()!.textContent!.trim()).toBe("");

			await search("xyzzy");
			expect(liveRegion()!.textContent!.trim()).toBe("settings.search.no_results");
			expect(wrapper!.findComponent(SettingsSearchResults).element.contains(liveRegion())).toBe(false);
		});
	});

	describe("Escape (FR-139-06, S-139-08)", () => {
		function escape(target: Element, isComposing = false) {
			target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, isComposing }));
		}

		it("clears the query and shows the tab again", async () => {
			await mountSettings("Gallery");
			await search("frame");

			escape(searchField());
			await nextTick();

			expect(searchField().value).toBe("");
			expect(isSearching()).toBe(false);
			expect(wrapper!.find("nav").isVisible()).toBe(true);
		});

		it("does nothing on an empty field", async () => {
			await mountSettings("Gallery");

			escape(searchField());
			await nextTick();

			expect(searchField().value).toBe("");
			expect(isSearching()).toBe(false);
		});

		it("leaves the query alone in a result's control and while an input method composes", async () => {
			await mountSettings("Gallery");
			await search("title");

			escape(document.getElementById("site_title")!);
			escape(searchField(), true);
			await nextTick();

			expect(searchField().value).toBe("title");
			expect(isSearching()).toBe(true);
		});
	});

	describe("toolbar (FR-139-09, S-139-12, S-139-15)", () => {
		for (const tab of ["", "Gallery", "CssJs", "all"]) {
			it(`is expanded with Expert Mode enabled while searching on the tab '${tab}'`, async () => {
				await mountSettings(tab);
				const collapsed = tab === "" || tab === "CssJs";
				expect(toolbar().props("isCollapsed")).toBe(collapsed);

				await search("frame");
				expect(toolbar().props("isCollapsed")).toBe(false);
				expect(toolbar().props("hasExperts")).toBe(true);
				expect(toolbar().props("areAllSettingsEnabled")).toBe(false);

				await search("");
				expect(toolbar().props("isCollapsed")).toBe(collapsed);
				expect(toolbar().props("areAllSettingsEnabled")).toBe(tab === "all");
			});
		}
	});

	describe("Save in the results (FR-139-07, S-139-09)", () => {
		it("stores the edit, keeps the query and reloads", async () => {
			await mountSettings();
			await search("title");
			await type(document.getElementById("site_title") as HTMLInputElement, "Photos");

			await clickSave();

			expect(SettingsService.setConfigs).toHaveBeenCalledWith({ configs: [{ key: "site_title", value: "Photos" }] });
			expect(SettingsService.getAll).toHaveBeenCalledTimes(2);
			expect(searchField().value).toBe("title");
			expect(isSearching()).toBe(true);
		});

		it("keeps the query and the edit when Save fails", async () => {
			vi.mocked(SettingsService.setConfigs).mockRejectedValue({ response: { data: { message: "nope" } } });
			await mountSettings();
			await search("title");
			await type(document.getElementById("site_title") as HTMLInputElement, "Photos");

			await clickSave();

			expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: "error" }));
			expect(searchField().value).toBe("title");
			expect(saveButton()).toBeDefined();
			expect((document.getElementById("site_title") as HTMLInputElement).value).toBe("Photos");
		});
	});

	it("shows the field and the empty state for every query after a failed first load (FR-139-01, S-139-33)", async () => {
		vi.mocked(SettingsService.getAll).mockRejectedValue({ response: { data: { message: "nope" } } });
		await mountSettings();

		expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: "error" }));
		expect(searchField()).not.toBeNull();
		await search("title");

		expect(wrapper!.find("[data-empty]").exists()).toBe(true);
		expect(liveRegion()!.textContent!.trim()).toBe("settings.search.no_results");
	});

	it("keeps a pending edit on screen when a search starts during a reload, and Save sends it (FR-139-10, S-139-19)", async () => {
		await mountSettings("Gallery");
		await type(document.getElementById("site_title") as HTMLInputElement, "Photos");
		route.params.tab = "";
		await flushPromises();
		const reload = deferred<{ data: App.Http.Resources.Models.ConfigCategoryResource[] }>();
		vi.mocked(SettingsService.getAll).mockReturnValueOnce(reload.promise as never);

		await wrapper!.find("[data-general-save]").trigger("click");
		await search("title");
		reload.resolve({ data: freshConfigs() });
		await flushPromises();

		expect((document.getElementById("site_title") as HTMLInputElement).value).toBe("Photos");
		await clickSave();
		expect(SettingsService.setConfigs).toHaveBeenCalledWith({ configs: [{ key: "site_title", value: "Photos" }] });
	});

	describe("tab contents while searching (FR-139-13, S-139-21)", () => {
		it("keeps unsaved CSS of Custom CSS & JS without loading the files again", async () => {
			await mountSettings("CssJs", { CssJs: false });
			const css = () => document.querySelector("textarea") as HTMLTextAreaElement;
			await type(css(), "a { color: red; }");

			await search("frame");
			expect(css().closest("[style*='display: none']")).not.toBeNull();
			await search("");

			expect(css().value).toBe("a { color: red; }");
			expect(SettingsService.getCss).toHaveBeenCalledTimes(1);
		});

		it("unmounts General while searching and mounts it again after", async () => {
			await mountSettings();
			expect(count("pp_dialog_nsfw_visible")).toBe(1);

			await search("frame");
			expect(count("pp_dialog_nsfw_visible")).toBe(0);

			await search("");
			expect(count("pp_dialog_nsfw_visible")).toBe(1);
		});

		it("unmounts a category tab while searching, so each config-key id occurs once", async () => {
			await mountSettings("Gallery");
			expect(wrapper!.findAllComponents(ConfigGroup)).toHaveLength(1);

			await search("title");
			const results = wrapper!.findComponent(SettingsSearchResults).element;
			expect(wrapper!.findAllComponents(ConfigGroup).every((g) => results.contains(g.element))).toBe(true);
			expect(count("site_title")).toBe(1);

			await search("");
			expect(wrapper!.findAllComponents(ConfigGroup)).toHaveLength(1);
			expect(count("site_title")).toBe(1);
		});
	});

	it("drops a colour picked less than 300 ms before a search, so Save sends nothing for it (FR-139-13, S-139-27)", async () => {
		await mountSettings("Gallery");
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

		(document.querySelector("[data-picker]") as HTMLElement).click();
		vi.advanceTimersByTime(100);
		await search("gallery");
		vi.advanceTimersByTime(300);
		await nextTick();

		expect(saveButton()).toBeUndefined();
		const accent = document.getElementById("site_title")!.closest("fieldset.v8-fieldset")!;
		expect((accent.querySelector("input[placeholder='#000000']") as HTMLInputElement).value).toBe("#00A6F4");
		vi.useRealTimers();
		await type(document.getElementById("site_title") as HTMLInputElement, "Photos");
		await clickSave();
		expect(SettingsService.setConfigs).toHaveBeenCalledWith({ configs: [{ key: "site_title", value: "Photos" }] });
	});

	it("sends nothing for a password typed and erased in Old settings style (FR-139-12, S-139-22)", async () => {
		await mountSettings("Gallery");
		useLycheeStateStore().is_old_style = true;
		await nextTick();
		const password = document.getElementById("gallery_password") as HTMLInputElement;
		expect(password.type).toBe("password");

		await type(password, "secret");
		await type(password, "");
		await type(document.getElementById("site_title") as HTMLInputElement, "Photos");
		await clickSave();

		expect(SettingsService.setConfigs).toHaveBeenCalledWith({ configs: [{ key: "site_title", value: "Photos" }] });
	});
});
