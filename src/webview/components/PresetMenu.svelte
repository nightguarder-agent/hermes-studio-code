<script lang="ts">
  import { tick } from "svelte";
  import { type Preset, presetDraft, PRESETS } from "$shared/presets";
  import { chat } from "$lib/chat.svelte";
  import { stepIndex } from "$lib/models";
  import { outsideClick } from "$lib/outside";
  import { post } from "$lib/vscode";

  let { onclose }: { onclose: (why: "pick" | "escape" | "outside") => void } = $props();

  let items: HTMLElement[] = $state([]);

  function pick(preset: Preset): void {
    // Keep any half-written draft: the preset goes in front of it.
    chat.draft = presetDraft(preset, chat.draft);
    // A preset is a fresh session, not a role inside the current transcript.
    post({ type: "newChat" });
    onclose("pick");
    // The textarea gets its new value on the next tick; put the caret after it.
    void tick().then(() => chat.focusComposer(true));
  }

  function onkeydown(e: KeyboardEvent): void {
    const i = items.indexOf(document.activeElement as HTMLElement);
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        items[stepIndex(i, e.key === "ArrowDown" ? 1 : -1, PRESETS.length)]?.focus();
        break;
      case "Home":
      case "End":
        e.preventDefault();
        items[e.key === "Home" ? 0 : PRESETS.length - 1]?.focus();
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation(); // not the composer's Esc-to-stop
        onclose("escape");
        break;
      case "Tab":
        onclose("outside");
        break;
    }
  }
</script>

<div
  role="menu"
  tabindex="-1"
  aria-label="Start with a role"
  class="absolute top-full right-0 z-20 mt-1.5 flex w-72 max-w-[calc(100vw-24px)] flex-col gap-0.5 rounded-[10px] border border-widget-border bg-widget p-1.5 shadow-lg shadow-shadow"
  {onkeydown}
  {@attach outsideClick(() => onclose("outside"))}
  {@attach () => {
    queueMicrotask(() => items[0]?.focus());
  }}
>
  <div class="px-2 pt-1 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
    Start with a role
  </div>
  {#each PRESETS as preset, i (preset.id)}
    <button
      bind:this={items[i]}
      type="button"
      role="menuitem"
      class="flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-hover focus-visible:bg-selected focus-visible:text-selected-fg"
      onclick={() => pick(preset)}
    >
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="text-small font-semibold">{preset.label}</span>
        <span class="text-small opacity-75">{preset.description}</span>
      </span>
    </button>
  {/each}
  <p class="px-2 pt-1 pb-0.5 text-[11px] text-muted">
    Starts a new chat with the model you are on. The role prompt goes in the box.
  </p>
</div>
