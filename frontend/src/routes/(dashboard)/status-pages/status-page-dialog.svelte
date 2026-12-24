<script>
  import { preventDefault } from 'svelte/legacy';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';

  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as Popover from '$lib/components/ui/popover/index.js';
  import { Switch } from '$lib/components/ui/switch/index.js';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import { move, slugify } from './status-pages.js';

  /**
   * @typedef {import('./status-pages.js').StatusPage} StatusPage
   * @typedef {Omit<StatusPage, 'id'>} Body
   */

  /**
   * @typedef {Object} Props
   * @property {{ id: number, name: string }[]} services
   * @property {(body: Body, editing: StatusPage | null) => Promise<void>} onsave - Throws to keep the dialog open.
   */

  /** @type {Props} */
  let { services, onsave } = $props();

  let open = $state(false);
  let saving = $state(false);
  /** @type {StatusPage | null} */
  let editing = $state(null);
  /** @type {Body} */
  let form = $state(emptyForm());
  /** Fill the slug from the title until it's edited by hand. */
  let slugTouched = $state(false);

  let pickerOpen = $state(false);
  let query = $state('');

  let names = $derived(new Map(services.map((s) => [s.id, s.name])));
  let available = $derived(
    services.filter(
      (s) =>
        !form.service_ids.includes(s.id) &&
        s.name.toLowerCase().includes(query.trim().toLowerCase())
    )
  );

  /** @returns {Body} */
  function emptyForm() {
    return {
      title: '',
      slug: '',
      description: '',
      published: false,
      domain: '',
      service_ids: []
    };
  }

  /**
   * Open the dialog to create a page, or to edit one.
   * @param {StatusPage | null} page
   */
  export function show(page) {
    editing = page;
    form = page
      ? {
          title: page.title,
          slug: page.slug,
          description: page.description ?? '',
          published: page.published,
          domain: page.domain ?? '',
          service_ids: [...page.service_ids]
        }
      : emptyForm();
    slugTouched = page !== null;
    open = true;
  }

  /** @param {string} title */
  function setTitle(title) {
    form.title = title;
    if (!slugTouched) form.slug = slugify(title);
  }

  /** @param {number} id */
  function addService(id) {
    form.service_ids = [...form.service_ids, id];
    query = '';
    pickerOpen = false;
  }

  /** @param {number} id */
  function removeService(id) {
    form.service_ids = form.service_ids.filter((s) => s !== id);
  }

  async function save() {
    saving = true;
    try {
      await onsave(
        { ...form, domain: form.domain?.trim() || null, service_ids: [...form.service_ids] },
        editing
      );
      open = false;
    } catch {
      // The page shows the error, and the dialog stays open to fix it.
    } finally {
      saving = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
    <Dialog.Header>
      <Dialog.Title class="text-lg font-bold">
        {editing ? 'Edit status page' : 'New status page'}
      </Dialog.Title>
      <Dialog.Description>A public page for the services you choose.</Dialog.Description>
    </Dialog.Header>

    <form id="status-page-form" class="flex flex-col gap-5 py-2" onsubmit={preventDefault(save)}>
      <div class="grid gap-4 sm:grid-cols-2">
        <FormField label="Title" id="title">
          <Input
            id="title"
            value={form.title}
            oninput={(/** @type {Event & { currentTarget: HTMLInputElement }} */ e) =>
              setTitle(e.currentTarget.value)}
            placeholder="e.g. Acme Status"
            required
          />
        </FormField>
        <FormField label="Slug" id="slug">
          <div
            class="flex h-10 items-center rounded-md border border-input bg-background pl-3 focus-within:ring-2 focus-within:ring-ring/50"
          >
            <span class="font-mono text-sm text-muted-foreground">/status/</span>
            <input
              id="slug"
              bind:value={form.slug}
              oninput={() => (slugTouched = true)}
              placeholder="acme"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
              class="h-full min-w-0 flex-1 bg-transparent pr-3 font-mono text-sm outline-none"
            />
          </div>
        </FormField>
      </div>

      <FormField label="Description" id="description" optional>
        <Textarea id="description" bind:value={form.description} rows={2} />
      </FormField>

      <FormField
        label="Custom domain"
        id="domain"
        optional
        hint="Serves the page at the root of its own domain. Point the domain at your reverse proxy first."
      >
        <Input
          id="domain"
          aria-describedby="domain-hint"
          bind:value={form.domain}
          placeholder="status.example.com"
          autocomplete="off"
          spellcheck="false"
          class="font-mono"
        />
      </FormField>

      <div class="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
        <div class="flex flex-col gap-0.5">
          <Label for="published" class="font-semibold">Published</Label>
          <p class="text-xs text-muted-foreground">Only published pages can be visited.</p>
        </div>
        <Switch id="published" bind:checked={form.published} />
      </div>

      <fieldset class="flex min-w-0 flex-col gap-1.5">
        <legend class="mb-1.5 text-sm font-semibold">Services</legend>
        <div class="divide-y rounded-lg border">
          {#each form.service_ids as id, i (id)}
            <div class="flex items-center gap-2 py-1 pr-1 pl-3">
              <span class="w-4 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <span class="min-w-0 flex-1 truncate font-mono text-sm">
                {names.get(id) ?? `#${id}`}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-muted-foreground"
                aria-label="Move {names.get(id)} up"
                disabled={i === 0}
                onclick={() => (form.service_ids = move(form.service_ids, i, -1))}
              >
                <ChevronUp />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-muted-foreground"
                aria-label="Move {names.get(id)} down"
                disabled={i === form.service_ids.length - 1}
                onclick={() => (form.service_ids = move(form.service_ids, i, 1))}
              >
                <ChevronDown />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-muted-foreground hover:text-destructive"
                aria-label="Remove {names.get(id)}"
                onclick={() => removeService(id)}
              >
                <X />
              </Button>
            </div>
          {/each}

          <Popover.Root bind:open={pickerOpen}>
            <Popover.Trigger
              class="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-primary transition-colors duration-160 ease-in-out hover:bg-surface disabled:pointer-events-none disabled:opacity-50"
              disabled={form.service_ids.length === services.length}
            >
              <Plus class="size-4" aria-hidden="true" />
              Add a service
            </Popover.Trigger>
            <Popover.Content class="w-72 p-2" align="start">
              <Input
                type="search"
                placeholder="Find a service"
                aria-label="Find a service"
                class="h-9"
                bind:value={query}
              />
              <ul class="mt-2 max-h-56 overflow-y-auto">
                {#each available as service (service.id)}
                  <li>
                    <button
                      type="button"
                      class="w-full truncate rounded-md px-2 py-1.5 text-left font-mono text-sm hover:bg-surface"
                      onclick={() => addService(service.id)}
                    >
                      {service.name}
                    </button>
                  </li>
                {:else}
                  <li class="px-2 py-1.5 text-sm text-muted-foreground">No services to add.</li>
                {/each}
              </ul>
            </Popover.Content>
          </Popover.Root>
        </div>
        <p class="text-xs text-muted-foreground">Shown in this order.</p>
      </fieldset>
    </form>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button type="submit" form="status-page-form" disabled={saving}>Save page</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
