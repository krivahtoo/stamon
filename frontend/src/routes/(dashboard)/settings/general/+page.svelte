<script>
  import { preventDefault } from 'svelte/legacy';

  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';

  import { Input } from '$lib/components/ui/input/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import FormFooter from '$lib/components/service-form/form-footer.svelte';
  import FormSection from '$lib/components/service-form/form-section.svelte';
  import SecondsInput from '$lib/components/service-form/seconds-input.svelte';
  import demo from '$lib/store/demo.js';
  import user from '$lib/store/user.js';
  import { cn } from '$lib/utils.js';
  import DemoCallout from '../demo-callout.svelte';
  import { errorMessage, request, send } from '../request.js';

  /**
   * @typedef {Object} Settings
   * @property {number} log_retention_days
   * @property {number} default_interval
   * @property {number} default_timeout
   * @property {number} default_retry
   * @property {number} default_retry_interval
   */

  /**
   * @typedef {Object} Instance
   * @property {string} version
   * @property {boolean} demo
   * @property {string | null} data_path
   * @property {number} token_minutes
   */

  /** @type {Settings | null} */
  let saved = $state(null);
  /** @type {Settings | null} */
  let form = $state(null);
  /** @type {Instance | null} */
  let instance = $state(null);
  let saving = $state(false);

  let readOnly = $derived($demo || $user?.role !== 'admin');
  let instanceRows = $derived(instance ? rowsOf(instance) : []);
  let changed = $derived(!!form && !!saved && JSON.stringify(form) !== JSON.stringify(saved));

  /** @param {Instance} instance */
  function rowsOf(instance) {
    return [
      { label: 'Version', value: instance.version },
      { label: 'Demo mode', value: instance.demo ? 'On' : 'Off' },
      { label: 'Sign-in lasts', value: `${instance.token_minutes.toLocaleString()} minutes` },
      ...(instance.data_path
        ? [{ label: 'Data directory', value: instance.data_path, mono: true }]
        : [])
    ];
  }

  async function load() {
    try {
      const data = await request('/settings');
      saved = data.settings;
      form = { ...data.settings };
      instance = data.instance;
    } catch (e) {
      toast.error(`Could not load settings: ${errorMessage(e)}`);
    }
  }

  onMount(load);

  async function save() {
    if (!form) return;
    saving = true;
    try {
      /** @type {Settings} */
      const body = {
        log_retention_days: Number(form.log_retention_days),
        default_interval: Number(form.default_interval),
        default_timeout: Number(form.default_timeout),
        default_retry: Number(form.default_retry),
        default_retry_interval: Number(form.default_retry_interval)
      };
      await send('/settings', 'PUT', body);
      toast.success('Settings saved');
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head>
  <title>General settings · Stamon</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
  <DemoCallout />

  {#if form}
    <form id="settings-form" class="flex flex-col gap-6" onsubmit={preventDefault(save)}>
      <FormSection
        number={1}
        title="Data retention"
        description="How long Stamon keeps check history."
      >
        <FormField
          label="Keep history for (days)"
          id="retention"
          hint="Older check results and alerts are removed every hour. Uptime stats use what's kept. Use 0 to keep them forever."
        >
          <div class="relative">
            <Input
              id="retention"
              type="number"
              min="0"
              class="pr-14"
              bind:value={form.log_retention_days}
              disabled={readOnly}
              required
            />
            <span
              class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
            >
              days
            </span>
          </div>
        </FormField>
      </FormSection>

      <FormSection
        number={2}
        title="New service defaults"
        description="Starting values for the New service form. Existing services keep their own."
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <FormField label="Check interval (seconds)" id="interval">
            <SecondsInput
              id="interval"
              min={$demo ? '60' : '1'}
              bind:value={form.default_interval}
              disabled={readOnly}
              required
            />
          </FormField>
          <FormField label="Timeout (seconds)" id="timeout">
            <SecondsInput
              id="timeout"
              min="1"
              bind:value={form.default_timeout}
              disabled={readOnly}
              required
            />
          </FormField>
          <FormField label="Retries before alerting" id="retry">
            <Input
              id="retry"
              type="number"
              min="0"
              bind:value={form.default_retry}
              disabled={readOnly}
              required
            />
          </FormField>
          <FormField label="Retry interval (seconds)" id="retry-interval">
            <SecondsInput
              id="retry-interval"
              min="0"
              bind:value={form.default_retry_interval}
              disabled={readOnly}
              required
            />
          </FormField>
        </div>
      </FormSection>

      {#if instance}
        <FormSection
          number={3}
          title="Instance"
          description="Set with environment variables when Stamon starts."
        >
          <dl class="grid grid-cols-[minmax(0,10rem)_1fr] text-sm">
            {#each instanceRows as row (row.label)}
              <dt class="border-b py-2.5 text-muted-foreground last-of-type:border-0">
                {row.label}
              </dt>
              <dd
                class={cn(
                  'border-b py-2.5 font-semibold last-of-type:border-0',
                  row.mono && 'font-mono text-xs leading-5 font-normal break-all'
                )}
              >
                {row.value}
              </dd>
            {/each}
          </dl>
        </FormSection>
      {/if}
    </form>
  {/if}
</div>

{#if form && !readOnly}
  <FormFooter
    form="settings-form"
    submitLabel="Save"
    disabled={!changed || saving}
    oncancel={() => saved && (form = { ...saved })}
  />
{/if}
