<script>
  import Activity from '@lucide/svelte/icons/activity';
  import * as Card from '$lib/components/ui/card/index.js';

  /**
   * The signed-out pages: the wordmark, a centred card and the version.
   * @typedef {Object} Props
   * @property {string} [eyebrow] - Small accent label above the title.
   * @property {string} title
   * @property {string} description
   * @property {string | null} [version]
   * @property {import('svelte').Snippet} children
   */

  /** @type {Props} */
  let { eyebrow, title, description, version, children } = $props();
</script>

<main class="flex min-h-svh flex-col items-center justify-center bg-surface px-4 py-10">
  <div class="flex w-full max-w-[400px] flex-col items-center gap-5">
    <p class="flex items-center gap-2 text-lg font-bold tracking-tight">
      <Activity class="size-5 text-primary" aria-hidden="true" />
      Stamon
    </p>

    <Card.Root class="w-full gap-5 p-6">
      <header class="flex flex-col gap-1">
        {#if eyebrow}
          <p class="text-xs font-bold tracking-[0.08em] text-primary uppercase">{eyebrow}</p>
        {/if}
        <h1 class="text-xl font-bold tracking-[-0.015em]">{title}</h1>
        <p class="text-sm text-muted-foreground">{description}</p>
      </header>
      {@render children()}
    </Card.Root>

    {#if version}
      <p class="font-mono text-xs text-muted-foreground">Stamon v{version.replace(/^v/, '')}</p>
    {/if}
  </div>
</main>
