<script>
  import { preventDefault } from 'svelte/legacy';

  import { Button } from '$lib/components/ui/button/index.js';
  import { Checkbox } from '$lib/components/ui/checkbox/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import { Switch } from '$lib/components/ui/switch/index.js';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import DateTimePicker from '$lib/components/date-time-picker.svelte';
  import FormField from '$lib/components/service-form/form-field.svelte';

  /**
   * @typedef {import('./maintenance.js').Window} Window
   * @typedef {import('./maintenance.js').Body} Body
   */

  /**
   * @typedef {Object} Props
   * @property {{ id: number, name: string }[]} services
   * @property {(body: Body, editing: Window | null) => Promise<void>} onsave - Throws to keep the dialog open.
   */

  /** @type {Props} */
  let { services, onsave } = $props();

  let open = $state(false);
  let saving = $state(false);
  // Bumped on each open, so a save that outlives its dialog leaves the next one alone.
  let session = 0;
  /** @type {Window | null} */
  let editing = $state(null);
  let form = $state(emptyForm());

  let invalidTimes = $derived(form.ends_at <= form.starts_at);

  function emptyForm() {
    const start = new Date(Date.now() + 3_600_000);
    start.setMinutes(0, 0, 0);
    return {
      title: '',
      description: '',
      starts_at: start,
      ends_at: new Date(start.getTime() + 3_600_000),
      apply_to_all: false,
      /** @type {number[]} */
      service_ids: []
    };
  }

  /**
   * Open the dialog to schedule a window, or to edit one.
   * @param {Window | null} window
   */
  export function show(window) {
    session += 1;
    saving = false;
    editing = window;
    form = window
      ? {
          title: window.title,
          description: window.description ?? '',
          starts_at: new Date(window.starts_at),
          ends_at: new Date(window.ends_at),
          apply_to_all: window.apply_to_all,
          service_ids: [...window.service_ids]
        }
      : emptyForm();
    open = true;
  }

  /**
   * @param {number} id
   * @param {boolean} checked
   */
  function toggleService(id, checked) {
    form.service_ids = checked
      ? [...form.service_ids, id]
      : form.service_ids.filter((s) => s !== id);
  }

  async function save() {
    if (invalidTimes) return;
    const current = session;
    saving = true;
    try {
      await onsave(
        {
          ...form,
          starts_at: form.starts_at.toISOString(),
          ends_at: form.ends_at.toISOString()
        },
        editing
      );
      if (current === session) open = false;
    } catch {
      // The page shows the error, and the dialog stays open to fix it.
    } finally {
      if (current === session) saving = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
    <Dialog.Header>
      <Dialog.Title class="text-lg font-bold">
        {editing ? 'Edit maintenance' : 'Schedule maintenance'}
      </Dialog.Title>
      <Dialog.Description>Times are in your local time zone.</Dialog.Description>
    </Dialog.Header>

    <form id="maintenance-form" class="flex flex-col gap-5 py-2" onsubmit={preventDefault(save)}>
      <FormField label="Title" id="title">
        <Input id="title" bind:value={form.title} placeholder="e.g. Database upgrade" required />
      </FormField>

      <FormField label="Description" id="description" optional hint="Shown on status pages.">
        <Textarea id="description" bind:value={form.description} rows={3} />
      </FormField>

      <div class="flex flex-col gap-1.5">
        <div class="grid gap-4 sm:grid-cols-2">
          <FormField label="Starts" id="starts_at">
            <DateTimePicker id="starts_at" bind:value={form.starts_at} />
          </FormField>
          <FormField label="Ends" id="ends_at">
            <DateTimePicker
              id="ends_at"
              bind:value={form.ends_at}
              min={form.starts_at}
              invalid={invalidTimes}
            />
          </FormField>
        </div>
        {#if invalidTimes}
          <p class="text-xs text-destructive" role="alert">Ends must be after Starts.</p>
        {/if}
      </div>

      <div class="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
        <div class="flex flex-col gap-0.5">
          <Label for="apply_to_all" class="font-semibold">All services</Label>
          <p class="text-xs text-muted-foreground">Pause checks for every service.</p>
        </div>
        <Switch id="apply_to_all" bind:checked={form.apply_to_all} />
      </div>

      {#if !form.apply_to_all}
        <fieldset class="flex min-w-0 flex-col gap-1.5">
          <legend class="mb-1.5 text-sm font-semibold">Services</legend>
          <div class="max-h-48 divide-y overflow-y-auto rounded-lg border">
            {#each services as service (service.id)}
              <div class="flex items-center gap-3 px-3 py-2">
                <Checkbox
                  id={`service-${service.id}`}
                  checked={form.service_ids.includes(service.id)}
                  onCheckedChange={(/** @type {boolean | 'indeterminate'} */ checked) =>
                    toggleService(service.id, checked === true)}
                />
                <Label for={`service-${service.id}`} class="flex-1 truncate font-mono font-normal">
                  {service.name}
                </Label>
              </div>
            {:else}
              <p class="px-3 py-2 text-sm text-muted-foreground">No services yet.</p>
            {/each}
          </div>
        </fieldset>
      {/if}
    </form>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button type="submit" form="maintenance-form" disabled={invalidTimes || saving}>Save</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
