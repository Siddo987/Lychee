<template>
	<div class="flex flex-col gap-4">
		<!-- Every category stays mounted while the query changes, so a field keeps its edit on screen (FR-139-07). -->
		<Fieldset
			v-for="category in props.configs"
			v-show="shownCategories.has(category.cat)"
			:key="category.cat"
			:legend="tCatName({ key: category.cat, name: category.name })"
			legend-class="text-primary"
		>
			<ConfigGroup
				v-model:hovered-required-keys="hoveredRequiredKeys"
				:configs="category.configs"
				:all-configs="allConfigs"
				:modified="props.modified"
				:visible-keys="visibleKeys"
				:dim-experts="true"
				@filled="filled"
				@reset="reset"
			/>
		</Fieldset>
		<UEmpty v-if="props.matches.length === 0" icon="lucide:search-x" :title="$t('settings.search.no_results')" class="w-full mt-6" />
	</div>
</template>
<script setup lang="ts">
import { computed, ref } from "vue";
import ConfigGroup from "@/v8/components/settings/ConfigGroup.vue";
import Fieldset from "@/v8/components/forms/basic/Fieldset.vue";
import { useTranslation } from "@/composables/useTranslation";

const props = defineProps<{
	configs: App.Http.Resources.Models.ConfigCategoryResource[];
	// The shown matching settings per category, from `filterConfigCategories` (FR-139-02, FR-139-04).
	matches: App.Http.Resources.Models.ConfigCategoryResource[];
	modified: App.Http.Resources.Editable.EditableConfigResource[];
}>();

const emits = defineEmits<{
	filled: [key: string, value: string];
	reset: [key: string];
}>();

const { tCatName } = useTranslation();

const allConfigs = computed(() => props.configs.flatMap((c) => c.configs));
const shownCategories = computed(() => new Set(props.matches.map((c) => c.cat)));
const visibleKeys = computed(() => new Set(props.matches.flatMap((c) => c.configs.map((config) => config.key))));

// One hover state for every group: a required setting may sit in another category (FR-139-03).
const hoveredRequiredKeys = ref<string[]>([]);

function filled(key: string, value: string) {
	emits("filled", key, value);
}

function reset(configKey: string) {
	emits("reset", configKey);
}
</script>
