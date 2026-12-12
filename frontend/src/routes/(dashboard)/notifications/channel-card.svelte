<script>
  import BellRing from '@lucide/svelte/icons/bell-ring';
  import Mail from '@lucide/svelte/icons/mail';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Send from '@lucide/svelte/icons/send';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Webhook from '@lucide/svelte/icons/webhook';

  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { Switch } from '$lib/components/ui/switch/index.js';
  import { StatusPill } from '$lib/components/dashboard/index.js';
  import { cn } from '$lib/utils.js';
  import { typeLabel, when } from './notifications.js';

  /** @type {Record<string, import('svelte').Component<any>>} */
  const icons = {
    webhook: Webhook,
    slack: MessageSquare,
    discord: MessageCircle,
    telegram: Send,
    ntfy: BellRing,
    email: Mail
  };

  /**
   * @typedef {Object} Props
   * @property {import('./notifications.js').ChannelSummary} channel
   * @property {import('./notifications.js').Delivery} [latest] - Its most recent delivery.
   * @property {string} [target] - Where it sends alerts; only admins get one.
   * @property {boolean} isAdmin
   * @property {(active: boolean) => void} ontoggle
   * @property {() => void} ontest
   * @property {() => void} onedit
   * @property {() => void} ondelete
   */

  /** @type {Props} */
  let { channel, latest, target, isAdmin, ontoggle, ontest, onedit, ondelete } = $props();

  let Icon = $derived(icons[channel.channel_type] ?? Webhook);
</script>

<Card.Root class="gap-0 py-0">
  <div class="flex flex-col gap-3 p-5">
    <div class="flex items-start gap-3">
      <div class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-raised">
        <Icon class="size-5 text-foreground" aria-hidden="true" />
      </div>
      <div class={cn('flex min-w-0 flex-1 flex-col', !channel.active && 'text-muted-foreground')}>
        <span class="truncate font-semibold">{channel.name}</span>
        <span class="text-sm text-muted-foreground">{typeLabel(channel.channel_type)}</span>
      </div>
      {#if isAdmin}
        <Switch
          checked={channel.active}
          onCheckedChange={ontoggle}
          aria-label={`${channel.active ? 'Pause' : 'Resume'} ${channel.name}`}
        />
      {/if}
    </div>

    {#if target}
      <code
        class="w-fit max-w-full truncate rounded-md bg-raised px-2 py-0.5 font-mono text-xs text-muted-foreground"
        title={target}
      >
        {target}
      </code>
    {/if}

    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <Badge variant="secondary"
        >{channel.apply_to_all ? 'All services' : 'Selected services'}</Badge
      >
      {#if !channel.active}
        <StatusPill tone="neutral">Paused</StatusPill>
        <span>No alerts while paused</span>
      {:else if latest}
        <span class={cn(latest.status === 'failed' && 'text-status-down')}>
          Last alert {when(latest.sent_at, { lower: true })} · {latest.status === 'sent'
            ? 'Sent'
            : 'Failed'}
        </span>
      {:else}
        <span>No alerts yet</span>
      {/if}
    </div>
  </div>

  {#if isAdmin}
    <div class="flex items-center gap-2 border-t px-5 py-3">
      <Button variant="outline" size="sm" onclick={ontest}>
        <Send />
        Test
      </Button>
      <Button variant="outline" size="sm" onclick={onedit}>
        <Pencil />
        Edit
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        class="ml-auto text-muted-foreground hover:text-destructive"
        aria-label="Delete {channel.name}"
        onclick={ondelete}
      >
        <Trash2 />
      </Button>
    </div>
  {/if}
</Card.Root>
