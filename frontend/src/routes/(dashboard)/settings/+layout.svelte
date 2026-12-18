<script>
  import { page } from '$app/stores';
  import { PageHeader } from '$lib/components/dashboard/index.js';
  import { cn } from '$lib/utils.js';
  import user from '$lib/store/user.js';
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   */

  /** @type {Props} */
  let { children } = $props();

  let isAdmin = $derived($user?.role === 'admin');
  let tabs = $derived([
    { name: 'Account', href: '/settings/' },
    { name: 'Appearance', href: '/settings/appearance/' },
    ...(isAdmin ? [{ name: 'General', href: '/settings/general/' }] : [])
  ]);
</script>

<!-- Pages keep their content to max-w-3xl too, so a footer can span the width. -->
<div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
  <PageHeader
    label="Management"
    title="Settings"
    description="Your account, how the dashboard looks, and instance defaults."
  />

  <nav class="-mt-1 flex gap-1 overflow-x-auto border-b" aria-label="Settings sections">
    {#each tabs as tab (tab.href)}
      {@const active = $page.url.pathname === tab.href}
      <a
        href={tab.href}
        aria-current={active ? 'page' : undefined}
        class={cn(
          '-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors duration-160 ease-in-out',
          active
            ? 'border-primary font-semibold text-foreground'
            : 'border-transparent text-muted-foreground hover:text-foreground'
        )}
      >
        {tab.name}
      </a>
    {/each}
  </nav>
</div>

<div class="flex flex-1 flex-col">
  {@render children?.()}
</div>
