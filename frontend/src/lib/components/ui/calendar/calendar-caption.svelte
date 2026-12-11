<script>
	import { DateFormatter, getLocalTimeZone } from "@internationalized/date";
	import CalendarMonthSelect from "./calendar-month-select.svelte";
	import CalendarYearSelect from "./calendar-year-select.svelte";
	let {
		captionLayout,
		months,
		monthFormat,
		years,
		yearFormat,
		month,
		locale,
		placeholder = $bindable(),
		monthIndex = 0,
	} = $props();

	function formatYear(date) {
		const dateObj = date.toDate(getLocalTimeZone());
		if (typeof yearFormat === "function") return yearFormat(dateObj.getFullYear());
		return new DateFormatter(locale, { year: yearFormat }).format(dateObj);
	}

	function formatMonth(date) {
		const dateObj = date.toDate(getLocalTimeZone());
		if (typeof monthFormat === "function") return monthFormat(dateObj.getMonth() + 1);
		return new DateFormatter(locale, { month: monthFormat }).format(dateObj);
	}
</script>

{#snippet MonthSelect()}
	<CalendarMonthSelect
		{months}
		{monthFormat}
		value={month.month}
		onchange={(e) => {
			const v = Number.parseInt(e.currentTarget.value);
			// The placeholder is the first visible month, so offset back from this one.
			placeholder = month.set({ month: v }).subtract({ months: monthIndex });
		}}
	/>
{/snippet}

{#snippet YearSelect()}
	<CalendarYearSelect
		{years}
		{yearFormat}
		value={month.year}
		onchange={(e) => {
			const v = Number.parseInt(e.currentTarget.value);
			placeholder = month.set({ year: v }).subtract({ months: monthIndex });
		}}
	/>
{/snippet}

{#if captionLayout === "dropdown"}
	{@render MonthSelect()}
	{@render YearSelect()}
{:else if captionLayout === "dropdown-months"}
	{@render MonthSelect()}
	{formatYear(month)}
{:else if captionLayout === "dropdown-years"}
	{formatMonth(month)}
	{@render YearSelect()}
{:else}
	{formatMonth(month)} {formatYear(month)}
{/if}