<script>
  import { CalendarDate } from '@internationalized/date';
  import CalendarIcon from '@lucide/svelte/icons/calendar';
  import { Calendar } from '$lib/components/ui/calendar/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import * as Popover from '$lib/components/ui/popover/index.js';
  import { cn } from '$lib/utils.js';

  /**
   * A date and time in the browser's time zone: a calendar and a time input
   * in a popover, opened from an input-like button.
   * @typedef {Object} Props
   * @property {Date} value
   * @property {string} [id] - The button's id, for a label.
   * @property {Date} [min] - Days before this one can't be picked.
   * @property {boolean} [invalid]
   * @property {string} [class]
   */

  /** @type {Props} */
  let { value = $bindable(), id, min, invalid = false, class: className } = $props();

  const locale = typeof navigator === 'undefined' ? 'en-US' : navigator.language;

  /** @param {Date} date */
  const toCalendarDate = (date) =>
    new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate());

  /** @param {number} n */
  const pad = (n) => String(n).padStart(2, '0');

  // The year only shows outside this one, so the time fits at half width.
  let label = $derived(
    `${value.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: value.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
    })} · ${value.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
  );

  /** @param {import('@internationalized/date').DateValue | undefined} day */
  function setDay(day) {
    if (!day) return;
    value = new Date(day.year, day.month - 1, day.day, value.getHours(), value.getMinutes());
  }

  /** @param {string} time - "HH:mm" */
  function setTime(time) {
    // Clearing the field gives "", which must not turn into an Invalid Date.
    const match = /^(\d{1,2}):(\d{2})/.exec(time);
    if (!match) return;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    value = new Date(value.getFullYear(), value.getMonth(), value.getDate(), hours, minutes);
  }
</script>

<Popover.Root>
  <Popover.Trigger
    {id}
    aria-invalid={invalid || undefined}
    class={cn(
      'flex h-10 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm transition-colors duration-160 ease-in-out hover:bg-surface aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
      className
    )}
  >
    <CalendarIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="truncate tabular-nums">{label}</span>
  </Popover.Trigger>
  <Popover.Content class="w-auto p-0" align="start">
    <Calendar
      type="single"
      value={toCalendarDate(value)}
      onValueChange={setDay}
      preventDeselect
      minValue={min ? toCalendarDate(min) : undefined}
      {locale}
    />
    <div class="flex items-center gap-3 border-t p-3">
      <label for="{id}-time" class="text-sm font-semibold">Time</label>
      <Input
        id="{id}-time"
        type="time"
        step="60"
        class="h-9"
        value="{pad(value.getHours())}:{pad(value.getMinutes())}"
        onchange={(/** @type {Event & { currentTarget: HTMLInputElement }} */ e) =>
          setTime(e.currentTarget.value)}
      />
    </div>
  </Popover.Content>
</Popover.Root>
