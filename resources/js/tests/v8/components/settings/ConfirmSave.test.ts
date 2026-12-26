/**
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2017-2018 Tobias Reich
 * Copyright (c) 2018-2026 LycheeOrg.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import ConfirmSave from "@/v8/components/settings/ConfirmSave.vue";
import { stubs } from "./settingsStubs";

vi.mock("laravel-vue-i18n", () => ({ trans: (key: string) => key }));
vi.mock("@/v8/composables/useAppToast", () => ({ useAppToast: () => ({ add: vi.fn() }) }));
vi.mock("@/services/settings-service", () => ({ default: { init: vi.fn(() => new Promise(() => {})) } }));

function saveButton(isSaving?: boolean) {
	const wrapper = mount(ConfirmSave, {
		props: {
			isSaveVisible: true,
			hasExperts: false,
			isCollapsed: false,
			areAllSettingsEnabled: false,
			...(isSaving === undefined ? {} : { isSaving }),
		},
		global: { mocks: { $t: (key: string) => key }, stubs: { ...stubs, RouterLink: true } },
	});
	return wrapper.findAll("button").find((b) => b.text() === "settings.all.save")!;
}

describe("ConfirmSave", () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("shows Save loading and disabled while the page writes (FR-139-18, S-139-30)", () => {
		const button = saveButton(true);

		expect(button.attributes("data-loading")).toBe("true");
		expect(button.attributes("disabled")).toBeDefined();
	});

	it("keeps Save enabled otherwise", () => {
		for (const button of [saveButton(false), saveButton()]) {
			expect(button.attributes("data-loading")).toBeUndefined();
			expect(button.attributes("disabled")).toBeUndefined();
		}
	});
});
