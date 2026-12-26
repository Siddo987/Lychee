<template>
	<UTooltip :text="$t('settings.all.reset_tooltip')">
		<!-- A native button, so the reset works by keyboard too (FR-139-12). -->
		<button type="button" class="flex mt-1 rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-primary">
			<UIcon name="lucide:circle-alert" class="text-warning-600" />
			<span class="sr-only">{{ $t("settings.all.reset_tooltip") }}</span>
		</button>
	</UTooltip>
</template>
