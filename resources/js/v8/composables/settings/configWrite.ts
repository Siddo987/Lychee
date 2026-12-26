/**
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2017-2018 Tobias Reich
 * Copyright (c) 2018-2026 LycheeOrg.
 */

import type { InjectionKey } from "vue";

export type ConfigWrite = (
	values: { key: string; value: string }[],
	send: () => Promise<App.Http.Resources.Models.ConfigCategoryResource[] | void>,
) => Promise<boolean>;

export const CONFIG_WRITE: InjectionKey<ConfigWrite> = Symbol("configWrite");

// Laravel's Str::trim, which the server's TrimStrings applies: whitespace and the invisible characters Laravel lists.
const TRIMMED =
	"\\s\\0\\u0085\\u00AD\\u034F\\u061C\\u115F\\u1160\\u17B4\\u17B5\\u180E\\u200B-\\u200F\\u2060-\\u2065\\u206A-\\u206F\\u2800\\u3164\\uFFA0\\u{1D159}\\u{1D173}-\\u{1D17A}\\u{E0020}";
const STORED_TRIM = new RegExp(`^[${TRIMMED}]+|[${TRIMMED}]+$`, "gu");

/** A text as the server stores it from a request (FR-139-17). */
export function trimAsStored(value: string): string {
	return value.replace(STORED_TRIM, "");
}
