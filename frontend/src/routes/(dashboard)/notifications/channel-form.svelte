<script module>
  /**
   * @typedef {Object} EditableChannel
   * @property {number} id
   * @property {string} name
   * @property {boolean} apply_to_all
   * @property {Record<string, any>} config
   */
</script>

<script>
  import { preventDefault } from 'svelte/legacy';

  import { toast } from 'svelte-sonner';

  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as Select from '$lib/components/ui/select/index.js';
  import { Switch } from '$lib/components/ui/switch/index.js';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import { cfetch } from '$lib/utils.js';

  /**
   * @typedef {Object} Props
   * @property {boolean} [open]
   * @property {EditableChannel | null} [channel] - The channel to edit, with its config; `null` to add a new one.
   * @property {() => void} [onsaved] - Called after the channel was saved.
   */

  /** @type {Props} */
  let { open = $bindable(false), channel = null, onsaved = () => {} } = $props();

  const channelTypes = [
    { value: 'webhook', label: 'Webhook' },
    { value: 'slack', label: 'Slack' },
    { value: 'discord', label: 'Discord' },
    { value: 'telegram', label: 'Telegram' },
    { value: 'ntfy', label: 'ntfy' },
    { value: 'email', label: 'Email (SMTP)' }
  ];
  const securityOptions = [
    { value: 'starttls', label: 'STARTTLS' },
    { value: 'tls', label: 'TLS' },
    { value: 'none', label: 'None' }
  ];

  /** Flat form state covering every channel type. */
  /** @param {EditableChannel | null} channel */
  function formFrom(channel) {
    const config = channel?.config ?? {};
    return {
      name: channel?.name ?? '',
      apply_to_all: channel?.apply_to_all ?? false,
      type: config.type ?? '',
      url: config.url ?? '',
      headers: Object.entries(config.headers ?? {})
        .map(([name, value]) => `${name}: ${value}`)
        .join('\n'),
      webhook_url: config.webhook_url ?? '',
      bot_token: config.bot_token ?? '',
      chat_id: config.chat_id ?? '',
      server_url: config.server_url ?? 'https://ntfy.sh',
      topic: config.topic ?? '',
      access_token: config.access_token ?? '',
      host: config.host ?? '',
      port: config.port ?? 587,
      security: config.security ?? 'starttls',
      username: config.username ?? '',
      password: config.password ?? '',
      from: config.from ?? '',
      to: (config.to ?? []).join('\n')
    };
  }

  let form = $state(formFrom(channel));
  // Start from the channel, or a blank form, each time the dialog opens.
  $effect.pre(() => {
    if (open) form = formFrom(channel);
  });

  /**
   * @param {string} text
   * @returns {Record<string, string>}
   */
  function parseHeaders(text) {
    /** @type {Record<string, string>} */
    const headers = {};
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      const split = line.indexOf(':');
      if (split <= 0) throw new Error(`Invalid header line: "${line}"`);
      headers[line.slice(0, split).trim()] = line.slice(split + 1).trim();
    }
    return headers;
  }

  function buildConfig() {
    switch (form.type) {
      case 'webhook':
        return { type: 'webhook', url: form.url, headers: parseHeaders(form.headers) };
      case 'slack':
      case 'discord':
        return { type: form.type, webhook_url: form.webhook_url };
      case 'telegram':
        return { type: 'telegram', bot_token: form.bot_token, chat_id: form.chat_id };
      case 'ntfy':
        return {
          type: 'ntfy',
          server_url: form.server_url,
          topic: form.topic,
          access_token: form.access_token || null
        };
      case 'email':
        return {
          type: 'email',
          host: form.host,
          port: Number(form.port),
          security: form.security,
          username: form.username || null,
          password: form.password || null,
          from: form.from,
          to: form.to
            .split(/[\n,]/)
            .map((/** @type {string} */ v) => v.trim())
            .filter(Boolean)
        };
      default:
        throw new Error('Select a channel type');
    }
  }

  async function save() {
    let config;
    try {
      config = buildConfig();
    } catch (e) {
      toast.error(`${e instanceof Error ? e.message : e}`);
      return;
    }
    const body = { name: form.name, apply_to_all: form.apply_to_all, config };
    const res = await cfetch(channel ? `/channels/${channel.id}` : '/channels', {
      method: channel ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      toast.error(`Error: ${data?.message ?? data?.error ?? res.statusText}`);
      return;
    }
    toast.success(channel ? `Channel "${form.name}" updated` : `Channel "${form.name}" added`);
    open = false;
    onsaved();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
    <Dialog.Header>
      <Dialog.Title class="text-lg font-bold"
        >{channel ? 'Edit channel' : 'Add channel'}</Dialog.Title
      >
      <Dialog.Description>Where Stamon sends alerts.</Dialog.Description>
    </Dialog.Header>
    <form id="channel-form" class="flex flex-col gap-5 py-2" onsubmit={preventDefault(save)}>
      <FormField label="Name" id="channel-name">
        <Input id="channel-name" bind:value={form.name} placeholder="e.g. Ops Slack" required />
      </FormField>
      <FormField label="Type" id="channel-type">
        <Select.Root type="single" bind:value={form.type} required>
          <Select.Trigger class="w-full" id="channel-type">
            {channelTypes.find((o) => o.value === form.type)?.label ?? 'Select a type'}
          </Select.Trigger>
          <Select.Content>
            {#each channelTypes as type (type.value)}
              <Select.Item value={type.value} label={type.label}>{type.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </FormField>

      {#if form.type === 'webhook'}
        <FormField
          label="URL"
          id="url"
          hint="Receives a JSON POST with the service, status, message, title and text."
        >
          <Input
            id="url"
            aria-describedby="url-hint"
            type="url"
            class="font-mono"
            bind:value={form.url}
            placeholder="https://…"
            required
          />
        </FormField>
        <FormField label="Headers" id="headers" optional hint="One per line.">
          <Textarea
            id="headers"
            aria-describedby="headers-hint"
            bind:value={form.headers}
            placeholder="Authorization: Bearer <token>"
            class="font-mono"
          />
        </FormField>
      {:else if form.type === 'slack' || form.type === 'discord'}
        <FormField label="Webhook URL" id="webhook_url">
          <Input
            id="webhook_url"
            type="url"
            class="font-mono"
            bind:value={form.webhook_url}
            placeholder={form.type === 'slack'
              ? 'https://hooks.slack.com/services/…'
              : 'https://discord.com/api/webhooks/…'}
            required
          />
        </FormField>
      {:else if form.type === 'telegram'}
        <FormField label="Bot token" id="bot_token">
          <Input
            id="bot_token"
            class="font-mono"
            bind:value={form.bot_token}
            placeholder="123456:ABC-DEF…"
            required
          />
        </FormField>
        <FormField label="Chat ID" id="chat_id">
          <Input
            id="chat_id"
            class="font-mono"
            bind:value={form.chat_id}
            placeholder="e.g. -1001234567890"
            required
          />
        </FormField>
      {:else if form.type === 'ntfy'}
        <FormField label="Server" id="server_url">
          <Input
            id="server_url"
            type="url"
            class="font-mono"
            bind:value={form.server_url}
            required
          />
        </FormField>
        <FormField label="Topic" id="topic">
          <Input
            id="topic"
            class="font-mono"
            bind:value={form.topic}
            placeholder="stamon-alerts"
            required
          />
        </FormField>
        <FormField
          label="Access token"
          id="access_token"
          optional
          hint="Only for protected topics."
        >
          <Input
            id="access_token"
            aria-describedby="access_token-hint"
            type="password"
            class="font-mono"
            bind:value={form.access_token}
          />
        </FormField>
      {:else if form.type === 'email'}
        <div class="grid grid-cols-3 gap-4">
          <FormField label="SMTP host" id="smtp_host" class="col-span-2">
            <Input
              id="smtp_host"
              class="font-mono"
              bind:value={form.host}
              placeholder="smtp.example.com"
              required
            />
          </FormField>
          <FormField label="Port" id="smtp_port">
            <Input
              id="smtp_port"
              type="number"
              min="1"
              max="65535"
              class="font-mono"
              bind:value={form.port}
            />
          </FormField>
        </div>
        <FormField label="Security" id="security">
          <Select.Root type="single" bind:value={form.security}>
            <Select.Trigger class="w-full" id="security">
              {securityOptions.find((o) => o.value === form.security)?.label ?? 'STARTTLS'}
            </Select.Trigger>
            <Select.Content>
              {#each securityOptions as option (option.value)}
                <Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </FormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <FormField label="Username" id="smtp_username" optional>
            <Input id="smtp_username" bind:value={form.username} autocomplete="off" />
          </FormField>
          <FormField label="Password" id="smtp_password" optional>
            <Input
              id="smtp_password"
              type="password"
              bind:value={form.password}
              autocomplete="new-password"
            />
          </FormField>
        </div>
        <FormField label="From" id="from">
          <Input
            id="from"
            class="font-mono"
            bind:value={form.from}
            placeholder="Stamon <stamon@example.com>"
            required
          />
        </FormField>
        <FormField label="To" id="to" hint="One address per line.">
          <Textarea
            id="to"
            aria-describedby="to-hint"
            bind:value={form.to}
            class="font-mono"
            required
          />
        </FormField>
      {/if}

      <div class="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
        <div class="flex flex-col gap-0.5">
          <Label for="apply_to_all" class="font-semibold">All services</Label>
          <p class="text-xs text-muted-foreground">
            Alert for every service, including ones added later.
          </p>
        </div>
        <Switch id="apply_to_all" bind:checked={form.apply_to_all} />
      </div>
    </form>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button type="submit" form="channel-form">{channel ? 'Save changes' : 'Save channel'}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
