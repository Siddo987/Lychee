/**
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2017-2018 Tobias Reich
 * Copyright (c) 2018-2026 LycheeOrg.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import ConfigGroup from "@/v8/components/settings/ConfigGroup.vue";
import { useLycheeStateStore } from "@/stores/LycheeState";

vi.mock("laravel-vue-i18n", () => ({ trans: (key: string) => key }));
// The colour picker's Vue package imports its stylesheet, which Node cannot load.
vi.mock("@dayflow/blossom-color-picker-vue", () => ({ BlossomColorPicker: { template: "<div />" } }));

type Config = App.Http.Resources.Models.ConfigResource;

function config(key: string, type: string, value: string, extra: Partial<Config> = {}): Config {
	return {
		key,
		type,
		value,
		is_set: false,
		documentation: `Label of ${key}`,
		details: "",
		is_expert: false,
		require_se: false,
		order: null,
		required_keys: [],
		...extra,
	};
}

// Native controls, so that a disabled fieldset disables them as it does the controls Nuxt UI renders.
const switchStub = {
	props: ["modelValue"],
	emits: ["update:modelValue"],
	template: '<button type="button" role="switch" :aria-checked="String(modelValue)" @click="$emit(\'update:modelValue\', !modelValue)" />',
};
const inputStub = {
	props: ["modelValue"],
	emits: ["update:modelValue"],
	template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
};
// Iconify hides its icons from assistive technology.
const iconStub = { props: ["name"], template: '<i aria-hidden="true" :data-icon="name" />' };
const tooltipStub = { template: "<span><slot /></span>" };

const stubs = {
	USwitch: switchStub,
	Switch: switchStub,
	UInput: inputStub,
	Input: inputStub,
	UIcon: iconStub,
	Icon: iconStub,
	UTooltip: tooltipStub,
	Tooltip: tooltipStub,
	UAlert: true,
	Alert: true,
};

const configs = [
	config("email", "string", "admin@example.com"),
	config("version", "string", "080000"),
	config("site_title", "string", "Lychee"),
	config("expert_flag", "0|1", "0", { is_expert: true }),
	config("req_flag", "0|1", "0"),
	config("dep_setting", "string", "x", { required_keys: ["req_flag"] }),
	config("expert_dep", "string", "y", { is_expert: true, required_keys: ["req_flag"] }),
];

let wrapper: VueWrapper | undefined;

function mountGroup(props: Record<string, unknown> = {}) {
	wrapper = mount(ConfigGroup, {
		props: { configs, allConfigs: configs, modified: [], ...props },
		global: { mocks: { $t: (key: string) => key }, stubs },
		attachTo: document.body,
	});
	return wrapper;
}

function row(key: string): HTMLElement {
	const control = document.getElementById(key);
	if (control === null) {
		throw new Error(`no control for ${key}`);
	}
	return control.closest(".relative") as HTMLElement;
}

/** The part of a row that is dimmed: always its last child, after the highlight. */
function rowBody(key: string): HTMLElement {
	return row(key).lastElementChild as HTMLElement;
}

function rowFieldset(key: string): HTMLFieldSetElement {
	const body = rowBody(key);
	expect(body.tagName).toBe("FIELDSET");
	return body as HTMLFieldSetElement;
}

function isHighlighted(key: string): boolean {
	return row(key).querySelector(".animate-pulse") !== null;
}

/** Whether `focus()` moves the focus to the control (jsdom focuses only connected, enabled elements). */
function takesFocus(key: string): boolean {
	(document.activeElement as HTMLElement | null)?.blur();
	const control = document.getElementById(key) as HTMLElement;
	control.focus();
	return document.activeElement === control;
}

describe("ConfigGroup", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = undefined;
	});

	describe("rows of the tab views (pinned before the visibility rule moves)", () => {
		it("never shows email and shows version only in Old settings style (S-139-11)", () => {
			mountGroup();
			expect(document.getElementById("email")).toBeNull();
			expect(document.getElementById("version")).toBeNull();
			expect(document.getElementById("site_title")).not.toBeNull();
			wrapper?.unmount();

			useLycheeStateStore().is_old_style = true;
			mountGroup();
			expect(document.getElementById("email")).toBeNull();
			expect(document.getElementById("version")).not.toBeNull();
		});

		it("hides expert settings while Expert Mode is off", () => {
			mountGroup();
			expect(document.getElementById("expert_flag")).toBeNull();
			wrapper?.unmount();

			useLycheeStateStore().is_expert_mode = true;
			mountGroup();
			expect(document.getElementById("expert_flag")).not.toBeNull();
		});

		it("greys out a row whose required keys are off", () => {
			mountGroup();

			expect(rowBody("dep_setting").className).toContain("opacity-50");
			expect(rowBody("dep_setting").className).toContain("pointer-events-none");
			expect(rowBody("site_title").className).not.toContain("opacity-50");
		});

		it("highlights the required setting while a dimmed row is hovered (S-139-10)", async () => {
			mountGroup();

			row("dep_setting").dispatchEvent(new MouseEvent("mouseenter"));
			await wrapper!.vm.$nextTick();
			expect(isHighlighted("req_flag")).toBe(true);

			row("dep_setting").dispatchEvent(new MouseEvent("mouseleave"));
			await wrapper!.vm.$nextTick();
			expect(isHighlighted("req_flag")).toBe(false);
		});
	});

	describe("rows in a native fieldset (FR-139-04)", () => {
		it("gives the fieldset of a row that is not locked role none, so it is no unnamed group", () => {
			useLycheeStateStore().is_expert_mode = true;
			mountGroup();

			for (const key of ["site_title", "expert_flag", "dep_setting"]) {
				expect(rowFieldset(key).getAttribute("role")).toBe("none");
				expect(rowFieldset(key).disabled).toBe(false);
			}
		});
	});

	describe("visibleKeys (FR-139-07, S-139-14)", () => {
		it("hides rows outside the set without unmounting them", async () => {
			mountGroup({ visibleKeys: new Set(["site_title"]) });
			const hidden = document.getElementById("req_flag");

			expect(row("site_title").style.display).toBe("");
			expect(hidden).not.toBeNull();
			expect(row("req_flag").style.display).toBe("none");

			await wrapper!.setProps({ visibleKeys: new Set(["req_flag"]) });
			expect(document.getElementById("req_flag")).toBe(hidden);
			expect(row("req_flag").style.display).toBe("");
			expect(row("site_title").style.display).toBe("none");
		});

		it("shows every row without the prop", () => {
			mountGroup();

			expect(row("site_title").style.display).toBe("");
			expect(row("req_flag").style.display).toBe("");
		});
	});

	describe("dimExperts (FR-139-04, S-139-12, S-139-17)", () => {
		it("lists expert settings locked while Expert Mode is off", () => {
			mountGroup({ dimExperts: true });
			const fieldset = rowFieldset("expert_flag");

			expect(fieldset.disabled).toBe(true);
			expect(fieldset.hasAttribute("role")).toBe(false);
			expect(fieldset.className).toContain("opacity-50");
			expect(fieldset.className).toContain("pointer-events-none");
		});

		it("keeps the controls of a locked row out of the keyboard, unlike an unlocked one", () => {
			mountGroup({ dimExperts: true });

			expect(takesFocus("req_flag")).toBe(true);
			expect(takesFocus("expert_flag")).toBe(false);
		});

		it("names the reason next to the expert icon, outside any aria-hidden element", () => {
			mountGroup({ dimExperts: true });
			const reason = [...row("expert_flag").querySelectorAll(".sr-only")].find((e) => e.textContent?.trim() === "settings.all.expert_settings");

			expect(reason).toBeDefined();
			expect(reason!.closest("[aria-hidden='true']")).toBeNull();
			expect(row("expert_flag").querySelector("[data-icon='lucide:graduation-cap']")).not.toBeNull();
			expect(row("site_title").querySelector(".sr-only")).toBeNull();
		});

		it("unlocks expert settings once Expert Mode is on", async () => {
			mountGroup({ dimExperts: true });
			useLycheeStateStore().is_expert_mode = true;
			await wrapper!.vm.$nextTick();
			const fieldset = rowFieldset("expert_flag");

			expect(fieldset.disabled).toBe(false);
			expect(fieldset.getAttribute("role")).toBe("none");
			expect(fieldset.className).not.toContain("opacity-50");
			expect(row("expert_flag").querySelector(".sr-only")).toBeNull();
			expect(takesFocus("expert_flag")).toBe(true);
		});

		it("keeps an expert row with unmet required keys greyed out either way", async () => {
			mountGroup({ dimExperts: true });
			useLycheeStateStore().is_expert_mode = true;
			await wrapper!.vm.$nextTick();

			expect(rowFieldset("expert_dep").className).toContain("opacity-50");
			expect(rowFieldset("expert_dep").disabled).toBe(false);
		});
	});

	describe("hoveredRequiredKeys model (FR-139-03, S-139-10)", () => {
		it("highlights the rows whose key is in the bound value", async () => {
			mountGroup({ hoveredRequiredKeys: ["req_flag"], "onUpdate:hoveredRequiredKeys": vi.fn() });

			expect(isHighlighted("req_flag")).toBe(true);
			expect(isHighlighted("site_title")).toBe(false);

			await wrapper!.setProps({ hoveredRequiredKeys: [] });
			expect(isHighlighted("req_flag")).toBe(false);
		});

		it("emits the required keys on enter and none on leave", async () => {
			mountGroup({ hoveredRequiredKeys: [], "onUpdate:hoveredRequiredKeys": vi.fn() });

			row("dep_setting").dispatchEvent(new MouseEvent("mouseenter"));
			row("dep_setting").dispatchEvent(new MouseEvent("mouseleave"));
			await wrapper!.vm.$nextTick();

			expect(wrapper!.emitted("update:hoveredRequiredKeys")).toEqual([[["req_flag"]], [[]]]);
			// The bound value decides: nothing is highlighted until the parent passes the keys back.
			expect(isHighlighted("req_flag")).toBe(false);
		});
	});
});
